/**
 * __tests__/freeAccessHardeningMigration.test.ts
 *
 * Guards supabase/migrations/20261008150000_free_access_hardening.sql. The text
 * checks always run. The PGlite suite (scripts/audit/free-access-hardening-smoke.mjs)
 * executes the real SQL under real roles and is skipped unless PGLITE_MODULE is
 * set; REQUIRE_SQL_SMOKE=1 turns that skip into a failure:
 *   npm install --prefix "$SCRATCH" --ignore-scripts @electric-sql/pglite
 *   REQUIRE_SQL_SMOKE=1 PGLITE_MODULE="$SCRATCH/node_modules/@electric-sql/pglite/dist/index.js" \
 *     npx jest __tests__/freeAccessHardeningMigration.test.ts
 * Concurrency needs a real server: scripts/audit/free-access-concurrency.mjs.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const sql = readFileSync(join(__dirname, '..', 'supabase', 'migrations', '20261008150000_free_access_hardening.sql'), 'utf8');
const code = sql.split('\n').filter(l => !l.trim().startsWith('--')).join('\n');

describe('free-access hardening migration', () => {
    it('records how it was applied: by name, never db push, with rollback notes', () => {
        expect(sql).toMatch(/APPLIED to inilmwnucqhxdnznlidt/);
        expect(sql).toContain('apply_migration by NAME');
        expect(sql).toContain('never `supabase db push`');
        expect(sql).toContain('Rollback:');
    });

    it('never grants an internal function to clients', () => {
        const internal = ['try_award_referrer_reward', 'record_store_subscription_evidence', 'retention_offer_eligibility',
            'activate_due_creator_gifts', 'creator_code_seats_used', 'decide_creator_promo_review',
            'sweep_pending_referrer_rewards', 'redeem_creator_promo_screened', 'auth_identity_verified'];
        for (const fn of internal) {
            expect(code).not.toMatch(new RegExp(`grant execute on function public\\.${fn}\\([^)]*\\)[^;]*authenticated`));
        }
    });

    it('keeps every SECURITY DEFINER body on a pinned search_path', () => {
        const definers = code.match(/security definer[^\n]*/g) ?? [];
        expect(definers.length).toBeGreaterThan(10);
        for (const line of definers) expect(line).toMatch(/set search_path/);
    });

    it('protects the new gift-start column from client writes', () => {
        expect(code).toMatch(/new\.creator_pro_from := old\.creator_pro_from/);
        expect(code).toMatch(/coalesce\(new\.creator_pro_from, '-infinity'::timestamptz\) <= now\(\)/);
    });
});

const PGLITE_MODULE = process.env.PGLITE_MODULE;
const describeDb = PGLITE_MODULE || process.env.REQUIRE_SQL_SMOKE === '1' ? describe : describe.skip;
describeDb('free-access hardening SQL (PGlite)', () => {
    it('passes the desired-behaviour suite', () => {
        if (!PGLITE_MODULE) {
            throw new Error('REQUIRE_SQL_SMOKE=1 but PGLITE_MODULE is not set, so the migration SQL was never executed.');
        }
        const result = spawnSync(process.execPath, [join(__dirname, '..', 'scripts', 'audit', 'free-access-hardening-smoke.mjs')], {
            encoding: 'utf8', env: { ...process.env, PGLITE_MODULE },
        });
        expect(result.stderr).toBe('');
        expect(result.status).toBe(0);
        expect(result.stdout).toMatch(/\d+ checks passed/);
    }, 120000);
});
