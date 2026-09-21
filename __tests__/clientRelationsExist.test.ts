/**
 * Guard: every `supabase.from('<relation>')` in the app points at a relation
 * that actually exists.
 *
 * Regression for 2026-09-21: app/goal-chat/[id].tsx read sub-goal context from
 * `.from('sub_goals')`. There is no `sub_goals` relation — sub-goals are `goals`
 * rows with `parent_goal_id` set (migration 20260516000000 only ALTERs `goals`).
 * PostgREST returned an error, the result was destructured into
 * `(res.data ?? []) as ...`, and the group-chat prompt silently lost its
 * SUB-GOALS block for as long as the code existed. Nothing crashed, nothing
 * logged, and the unit test for the prompt builder passed `subGoals: []` in
 * every case, so neither layer could catch it.
 *
 * Detection rule: a relation that really exists is referenced all over the
 * migrations (ALTER TABLE, RLS policies, indexes, FK references, queries) —
 * the lowest real relation in this repo has 16 such references. A phantom one
 * has zero. Storage buckets (`supabase.storage.from('avatars')`) are not
 * database relations and are excluded.
 *
 * Source-scan test: the failure only reproduces against the live schema, which
 * jest cannot reach.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');
const SCAN_DIRS = ['app', 'components', 'lib', 'hooks', 'contexts', 'services'];
const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations');

function walk(dir: string, out: string[] = []): string[] {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === 'node_modules' || entry.name === '__tests__') continue;
            walk(full, out);
        } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
            out.push(full);
        }
    }
    return out;
}

/** Relation names read by PostgREST — storage buckets stripped out first. */
function relationsIn(src: string): string[] {
    const withoutStorage = src.replace(/\.storage\s*\.from\(\s*['"][a-z0-9_-]+['"]\s*\)/g, '.storage.from()');
    const names: string[] = [];
    const re = /\.from\(\s*['"]([a-z0-9_]+)['"]\s*\)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(withoutStorage))) names.push(m[1]);
    return names;
}

/** Any DDL/DML mention of the relation across the migration history. */
function migrationReferences(sql: string, relation: string): number {
    const r = relation.replace(/[^a-z0-9_]/g, '');
    const re = new RegExp(
        [
            `create\\s+(table|(or\\s+replace\\s+)?view|materialized\\s+view)(\\s+if\\s+not\\s+exists)?\\s+(public\\.)?${r}\\b`,
            `alter\\s+table(\\s+if\\s+exists)?(\\s+only)?\\s+(public\\.)?${r}\\b`,
            `on\\s+(public\\.)?${r}\\b`,
            `references\\s+(public\\.)?${r}\\b`,
            `from\\s+(public\\.)?${r}\\b`,
            `(insert\\s+into|update)\\s+(public\\.)?${r}\\b`,
        ].join('|'),
        'gi',
    );
    return (sql.match(re) ?? []).length;
}

describe('every client relation exists in the schema', () => {
    const files = SCAN_DIRS.flatMap(d => walk(path.join(ROOT, d)));
    const migrationSql = fs
        .readdirSync(MIGRATIONS_DIR)
        .filter(f => f.endsWith('.sql'))
        .map(f => fs.readFileSync(path.join(MIGRATIONS_DIR, f), 'utf8'))
        .join('\n');

    it('scans a non-trivial surface', () => {
        expect(files.length).toBeGreaterThan(50);
        expect(migrationSql.length).toBeGreaterThan(100_000);
    });

    it('no .from() targets a relation the migrations have never heard of', () => {
        const seen = new Map<string, string[]>();
        for (const file of files) {
            for (const relation of relationsIn(fs.readFileSync(file, 'utf8'))) {
                const where = seen.get(relation) ?? [];
                where.push(path.relative(ROOT, file));
                seen.set(relation, where);
            }
        }
        expect(seen.size).toBeGreaterThan(40);

        const phantom = [...seen.entries()]
            .filter(([relation]) => migrationReferences(migrationSql, relation) === 0)
            .map(([relation, where]) => `${relation} (queried in ${[...new Set(where)].join(', ')})`);
        expect(phantom).toEqual([]);
    });

    it('goal chat reads sub-goals through get_sub_goal_progress, like the sub-goal UI', () => {
        const src = fs.readFileSync(path.join(ROOT, 'app', 'goal-chat', '[id].tsx'), 'utf8');
        expect(src).toContain("supabase.rpc('get_sub_goal_progress', { p_parent_goal_id: goalId })");
        expect(relationsIn(src)).not.toContain('sub_goals');
    });
});
