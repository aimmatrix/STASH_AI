/**
 * Guard: the client must never upsert-with-merge into public.profiles.
 *
 * Regression for 2026-09-17: "Something went wrong — we couldn't save that"
 * on every income save. Migration 20260906120000_lockdown_anon_rpc_grants
 * revoked UPDATE (id, ...) from `authenticated`, leaving column-level UPDATE
 * that excludes the primary key. PostgREST expands `.upsert(row, { onConflict })`
 * into `ON CONFLICT (id) DO UPDATE SET ... id = EXCLUDED.id`, so Postgres
 * rejects EVERY client upsert on profiles with 42501 "permission denied for
 * table profiles" — even when the row exists and every other column is
 * granted. The 2026-09-07 profile redesign switched the income save from
 * `.update().eq('id')` to `.upsert()` the day after that migration landed.
 *
 * Rule: writes to profiles from the app use `.update(payload).eq('id', ...)`.
 * The only permitted upsert is an insert-only `ignoreDuplicates: true`
 * (ON CONFLICT DO NOTHING), which needs no UPDATE privilege at all.
 *
 * Source-scan test: the failure only reproduces against the live grants,
 * which jest cannot reach.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');
// `context/` (singular) is where AuthContext lives; `contexts` never existed,
// so the auth provider's profile writes went unscanned until 2026-09-23.
const SCAN_DIRS = ['app', 'components', 'lib', 'hooks', 'context', 'services'];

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

/** Every `.from('profiles')` call chain up to its terminating `;`. */
function profileChains(src: string): string[] {
    const chains: string[] = [];
    const re = /\.from\(\s*['"]profiles['"]\s*\)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(src))) {
        const end = src.indexOf(';', m.index);
        chains.push(src.slice(m.index, end === -1 ? src.length : end));
    }
    return chains;
}

describe('client writes to public.profiles never upsert-with-merge', () => {
    const files = SCAN_DIRS.flatMap(d => walk(path.join(ROOT, d)));

    it('scans a non-trivial surface', () => {
        expect(files.length).toBeGreaterThan(50);
    });

    it('every .from("profiles").upsert() is insert-only (ignoreDuplicates: true)', () => {
        const offenders: string[] = [];
        for (const file of files) {
            const src = fs.readFileSync(file, 'utf8');
            for (const chain of profileChains(src)) {
                if (!/\.upsert\(/.test(chain)) continue;
                if (/ignoreDuplicates\s*:\s*true/.test(chain)) continue;
                offenders.push(`${path.relative(ROOT, file)}: ${chain.replace(/\s+/g, ' ').slice(0, 120)}`);
            }
        }
        expect(offenders).toEqual([]);
    });

    it('the income screen saves with update().eq("id", user.id)', () => {
        const src = fs.readFileSync(path.join(ROOT, 'app', 'profile', 'income.tsx'), 'utf8');
        const save = profileChains(src).find(c => /\.update\(payload\)/.test(c));
        expect(save).toBeDefined();
        expect(save).toContain(".eq('id', user.id)");
        expect(save).not.toContain('.upsert(');
    });
});
