/**
 * Guards for 20261102120000_audit_quick_fixes.sql (2 Nov 2026 app audit).
 *
 * - goal_contributions becomes RPC-only for clients: no direct INSERT, and
 *   UPDATE only on sub_goal_id. The client-side half of that contract is the
 *   source scan at the bottom: a new direct insert/upsert/delete, or an update
 *   touching any other column, would start failing with "permission denied"
 *   once the migration is applied.
 * - shared-goal display names never fall back to an email fragment.
 * - the removed challenge and summer crons are unscheduled.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

const ROOT = join(__dirname, '..');
const raw = readFileSync(join(ROOT, 'supabase/migrations/20261102120000_audit_quick_fixes.sql'), 'utf8');
// Executable SQL only: the header explains why.
const sql = raw
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .toLowerCase();

describe('audit quick fixes migration', () => {
    it('makes the shared-goal ledger RPC-only for clients, keeping the sub_goal_id follow-up', () => {
        expect(sql).toContain('revoke insert, update, delete on public.goal_contributions from authenticated;');
        expect(sql).toContain('grant update (sub_goal_id) on public.goal_contributions to authenticated;');
        expect(sql).toContain('drop policy if exists goal_contributions_insert on public.goal_contributions;');
    });

    it('never shows an email fragment as a shared-goal member name', () => {
        expect(sql).not.toMatch(/split_part\(\s*u\.email/);
        expect(sql.match(/'member'/g)).toHaveLength(3);
    });

    it('unschedules the crons for removed features', () => {
        expect(sql).toContain("select cron.unschedule('challenge-daily-eval')");
        expect(sql).toContain("select cron.unschedule('summer-week-close')");
    });
});

describe('client writes to goal_contributions', () => {
    const DIRS = ['app', 'components', 'lib', 'hooks', 'context', 'utils'];

    function sourceFiles(dir: string): string[] {
        return readdirSync(dir).flatMap((name) => {
            const path = join(dir, name);
            if (statSync(path).isDirectory()) return sourceFiles(path);
            return /\.(ts|tsx)$/.test(name) ? [path] : [];
        });
    }

    it('only ever updates sub_goal_id directly; every other write goes through an RPC', () => {
        const offenders: string[] = [];
        let subGoalUpdates = 0;
        for (const file of DIRS.flatMap((d) => sourceFiles(join(ROOT, d)))) {
            const text = readFileSync(file, 'utf8');
            const re = /\.from\(\s*['"]goal_contributions['"]\s*\)\s*\.(\w+)\(([^)]*)\)/g;
            let m: RegExpExecArray | null;
            while ((m = re.exec(text))) {
                const [, method, args] = m;
                if (method === 'select') continue;
                if (method === 'update' && /^\s*\{\s*sub_goal_id\s*:[^,}]*\}\s*$/.test(args)) {
                    subGoalUpdates += 1;
                    continue;
                }
                offenders.push(`${file.slice(ROOT.length + 1)}: .${method}(${args.trim()})`);
            }
        }
        expect(offenders).toEqual([]);
        // The scan must actually see the known follow-ups, or it proves nothing.
        expect(subGoalUpdates).toBeGreaterThanOrEqual(2);
    });
});
