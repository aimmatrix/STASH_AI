/**
 * Guards for the access-matrix migrations (workstream S2, docs/security/access-matrix-2026-10.md):
 *   20261010151807 anonymous guards on value and social RPCs
 *   20261010151905 anonymous-party trigger on family / split rows
 *   20261010152013 preview functions (trim, rate limit, no anon)
 *   20261010151916 anon-executable RLS helpers, search_path pins, waitlist
 *   20261010151924 bank_connections column grants + realtime column list
 *   20261010153108 follow-up: family / directory guards, goal-membership oracle, pot amount check
 * The text checks always run. The PGlite suite (scripts/audit/access-matrix-smoke.mjs) executes the real SQL
 * under real roles and is skipped unless PGLITE_MODULE is set; REQUIRE_SQL_SMOKE=1 turns that skip into a failure:
 *   npm install --prefix "$SCRATCH" --ignore-scripts @electric-sql/pglite
 *   REQUIRE_SQL_SMOKE=1 PGLITE_MODULE="$SCRATCH/node_modules/@electric-sql/pglite/dist/index.js" \
 *     npx jest __tests__/accessMatrixMigration.test.ts
 * PGlite is NOT a declared dependency; install it outside the repo.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(__dirname, '..');
const MIGRATIONS = [
    '20261010151807_access_matrix_anonymous_guards',
    '20261010151905_access_matrix_reject_anonymous_party',
    '20261010152013_access_matrix_preview_functions',
    '20261010151916_access_matrix_anon_helpers_and_waitlist',
    '20261010151924_access_matrix_bank_connections_columns',
    '20261010153108_access_matrix_followup_guards',
];
const raw = Object.fromEntries(MIGRATIONS.map(name => [name, readFileSync(join(ROOT, 'supabase', 'migrations', `${name}.sql`), 'utf8')]));
const code = (name: string) => raw[name].split('\n').filter(l => !l.trim().startsWith('--')).join('\n');
const allCode = MIGRATIONS.map(code).join('\n');
const ANON_GUARD = "coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)";

describe('access-matrix migrations: how they are applied', () => {
    it('record that they are applied by name, never db push, with a rollback pointer', () => {
        for (const name of MIGRATIONS) {
            expect(raw[name]).toMatch(/APPLIED to production/);
            expect(raw[name]).toContain('apply_migration');
            expect(raw[name]).toContain('never');
            expect(raw[name]).toContain('supabase db push');
            expect(raw[name]).toContain('rollback-access-matrix-2026-10.sql');
            expect(code(name).trim().startsWith('begin;')).toBe(true);
            expect(code(name).trim().endsWith('commit;')).toBe(true);
        }
    });

    it('ships a rollback file with one part per migration', () => {
        const rollback = readFileSync(join(ROOT, 'docs', 'security', 'rollback-access-matrix-2026-10.sql'), 'utf8');
        const parts = [...rollback.matchAll(/^-- ===== part (\d): .*\((\d{14})\) =====$/gm)].map(m => [m[1], m[2]]);
        expect(parts).toEqual(MIGRATIONS.map((name, i) => [String(i + 1), name.slice(0, 14)]));
    });
});

describe('access-matrix migrations: guards', () => {
    it('keeps every SECURITY DEFINER body on a pinned search_path', () => {
        const definers = allCode.match(/security definer[^\n]*(\n[^\n]*){0,3}/gi) ?? [];
        expect(definers.length).toBeGreaterThanOrEqual(34);
        for (const block of definers) expect(block).toMatch(/set search_path/i);
    });

    it('guards the value and social RPCs with the JWT claim claim_web_audit already uses', () => {
        const guards = code(MIGRATIONS[0]);
        for (const fn of ['points_daily_checkin', 'points_first_statement_import', 'create_challenge', 'join_challenge_by_code',
            'create_family_invite', 'join_family', 'send_friend_request', 'respond_to_friend_request', 'send_goal_invite',
            'respond_to_goal_invite', 'join_shared_goal']) {
            const start = guards.toLowerCase().indexOf(`create or replace function public.${fn}(`);
            expect(start).toBeGreaterThan(-1);
            const end = guards.indexOf('$function$;', guards.indexOf('$function$', start + 40));
            expect(guards.slice(start, end)).toContain(ANON_GUARD);
        }
    });

    it('leaves the intentional anonymous scan and money-check paths alone', () => {
        for (const fn of ['consume_free_scan', 'get_free_scan_allowance', 'get_free_tries', 'claim_web_audit', 'get_my_web_audit',
            'create_web_audit', 'free_scan_cap']) {
            expect(allCode).not.toMatch(new RegExp(`function public\\.${fn}\\(`, 'i'));
        }
        expect(code(MIGRATIONS[0])).not.toMatch(/analyze-bank-statement|onboarding_scan_count/);
    });

    it('never grants anything to anon, and never grants an internal function to clients', () => {
        expect(allCode).not.toMatch(/grant [^;]*\bto [^;]*\banon\b/i);
        for (const fn of ['consume_free_try', 'consume_free_scan', 'points_award', 'rate_limit_hit', 'reject_anonymous_party']) {
            expect(allCode).not.toMatch(new RegExp(`grant execute on function public\\.${fn}\\([^)]*\\)[^;]*authenticated`, 'i'));
        }
    });

    it('part 6 guards the ten family functions, the directory lookups and the membership oracle, and refuses negative pot amounts', () => {
        const followup = code(MIGRATIONS[5]);
        for (const fn of ['request_family_link', 'respond_family_link', 'request_family_money', 'send_family_money', 'request_family_monitoring',
            'respond_family_monitoring', 'set_family_chore_task', 'set_family_spending_limit', 'stop_family_monitoring',
            'submit_family_chore_proof', 'search_users_by_prefix', 'find_user_by_username', 'get_member_profiles']) {
            const start = followup.toLowerCase().indexOf(`create or replace function public.${fn}(`);
            expect(start).toBeGreaterThan(-1);
            expect(followup.slice(start, followup.indexOf('$function$;', start + 60))).toContain(ANON_GUARD);
        }
        expect(followup).toMatch(/\) AND \(auth\.uid\(\) IS NULL OR p_user_id = auth\.uid\(\)\);/);
        expect(followup).toMatch(/IF p_amount IS NULL OR p_amount < 0 THEN\s+RAISE EXCEPTION 'Invalid amount';/);
        expect(followup).not.toMatch(/function public\.(reverse_split_payments|adjust_wallet_balance|begin_free_audit|refund_free_try)\(/i);
    });

    it('trims the split preview to creator-only identifiers and returns the bill title/amount to everyone', () => {
        const previews = code(MIGRATIONS[2]);
        expect(previews).toMatch(/case when b\.creator_id = v_caller then b\.creator_id end/);
        expect(previews).toMatch(/case when b\.creator_id = v_caller then b\.payee_contact_name end/);
        expect(previews).toMatch(/case when b\.creator_id = v_caller then b\.payee_bank_account_id end/);
        expect(previews).not.toMatch(/'goal_id', v_goal\.id/);
    });

    it('rate-limits every preview per user and revokes anon on all of them', () => {
        const previews = code(MIGRATIONS[2]);
        for (const bucket of ['split_bill_preview', 'split_bill_open_slots', 'split_bill_items', 'goal_preview', 'referral_lookup',
            'challenge_preview', 'family_invite_preview']) {
            expect(previews).toContain(`rate_limit_hit('${bucket}', v_caller::text, 30, 60)`);
        }
        const revoked = [...previews.matchAll(/revoke execute on function public\.(\w+)\(text\) from public, anon;/g)].map(m => m[1]);
        expect(revoked.sort()).toEqual(['get_challenge_preview', 'get_family_invite_preview', 'get_goal_preview_by_code',
            'get_split_bill_items', 'get_split_bill_open_slots', 'get_split_bill_preview', 'get_user_id_by_referral_code']);
    });

    it('revokes anon on exactly the twelve helpers, retargets the eight TO public policies first, drops the waitlist policy', () => {
        const helpers = code(MIGRATIONS[3]);
        const policy = helpers.indexOf('alter policy');
        const revoke = helpers.indexOf('revoke execute');
        expect(policy).toBeGreaterThan(-1);
        expect(policy).toBeLessThan(revoke);
        expect((helpers.match(/alter policy "split_(item_claims|line_items)_[a-z_]+"\s+on public\.split_(item_claims|line_items)\s+to authenticated;/g) ?? []).length).toBe(8);
        expect((helpers.match(/revoke execute on function [^;]* from public, anon;/g) ?? []).length).toBe(12);
        expect(helpers).toMatch(/drop policy if exists "Allow public insert" on public\.waitlist;/);
        expect(helpers).toMatch(/alter function public\.student_email_key\(text\) set search_path = '';/);
        expect(helpers).toMatch(/alter function public\.student_min_graduation_year\(\) set search_path = '';/);
    });

    it('swaps the table-level bank_connections grant for a column list that leaves the secrets out', () => {
        const bank = code(MIGRATIONS[4]);
        expect(bank).toMatch(/revoke all on table public\.bank_connections from anon, authenticated;/);
        const grant = bank.match(/grant select \(([^)]*)\) on table public\.bank_connections to authenticated;/);
        expect(grant).not.toBeNull();
        const granted = grant![1].split(',').map(c => c.trim());
        expect(granted).toHaveLength(14);
        for (const secret of ['access_token_ciphertext', 'refresh_token_ciphertext', 'token_expires_at', 'last_sync_cursor', 'provider_connection_id']) {
            expect(granted).not.toContain(secret);
        }
        const pub = bank.match(/add table public\.bank_connections \(([^)]*)\)/);
        expect(pub![1].split(',').map(c => c.trim()).sort()).toEqual([...granted].sort());
        // ALTER PUBLICATION ... SET TABLE would replace the whole publication.
        expect(bank).not.toMatch(/set table/i);
    });
});

/** The app must keep reading bank_connections the way the column grant allows. */
function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap(name => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path);
        return /\.tsx?$/.test(name) ? [path] : [];
    });
}
const CLIENT_FILES = ['app', 'components', 'hooks', 'lib', 'context', 'utils', 'constants']
    .flatMap(dir => sourceFiles(join(ROOT, dir)))
    .map(path => ({ file: relative(ROOT, path), text: readFileSync(path, 'utf8') }));

describe('app code and the bank_connections / preview contracts', () => {
    it('no client reads bank_connections with select(*) or an argument-less select, or names a withheld column', () => {
        const star = /from\(\s*['"]bank_connections['"]\s*\)\s*\.\s*select\(\s*(?:['"`]\s*\*\s*['"`]\s*)?(?:,[^)]*)?\)/g;
        const withheld = /\b(access_token_ciphertext|refresh_token_ciphertext|token_expires_at|last_sync_cursor|provider_connection_id)\b/;
        const offenders = CLIENT_FILES.flatMap(({ file, text }) => [
            ...(star.test(text) ? [`${file}: select(*)`] : []),
            ...(withheld.test(text) ? [`${file}: names a withheld column`] : []),
        ]);
        expect(offenders).toEqual([]);
    });

    it('every embedded bank_connections(...) select names its columns', () => {
        const embeds = CLIENT_FILES.flatMap(({ file, text }) =>
            [...text.matchAll(/bank_connections(?:!inner)?\s*\(([^)]*)\)/g)].map(m => ({ file, cols: m[1].trim() })));
        expect(embeds.length).toBeGreaterThan(0);
        for (const e of embeds) {
            expect(e.cols).not.toBe('');
            expect(e.cols).not.toBe('*');
        }
    });

    it('does not read goal_id from the goal preview, and keeps the split-preview creator comparison', () => {
        const joinGoal = CLIENT_FILES.find(f => f.file === 'app/join-goal/[code].tsx')!.text;
        const loadPreview = joinGoal.slice(joinGoal.indexOf('const loadPreview'), joinGoal.indexOf('const handleRetry'));
        expect(loadPreview).not.toMatch(/goal_id/);
        const joinSplit = CLIENT_FILES.find(f => f.file === 'app/join-split/[code].tsx')!.text;
        expect(joinSplit).toMatch(/billRow\.creator_id === uid/);
        expect(joinSplit).toMatch(/creator_id: string \| null/);
    });
});

const PGLITE_MODULE = process.env.PGLITE_MODULE;
const describeDb = PGLITE_MODULE || process.env.REQUIRE_SQL_SMOKE === '1' ? describe : describe.skip;
describeDb('access-matrix SQL (PGlite)', () => {
    it('reproduces each exposure, closes it, and restores the old state from the rollback file', () => {
        if (!PGLITE_MODULE) {
            throw new Error('REQUIRE_SQL_SMOKE=1 but PGLITE_MODULE is not set, so the migration SQL was never executed.');
        }
        const result = spawnSync(process.execPath, [join(ROOT, 'scripts', 'audit', 'access-matrix-smoke.mjs')], {
            encoding: 'utf8', env: { ...process.env, PGLITE_MODULE },
        });
        expect(result.stderr).toBe('');
        expect(result.status).toBe(0);
        expect(result.stdout).toMatch(/\d+ checks passed/);
    }, 180000);
});
