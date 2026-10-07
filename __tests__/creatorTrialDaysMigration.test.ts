/**
 * __tests__/creatorTrialDaysMigration.test.ts
 *
 * Guards supabase/migrations/20261007235900_creator_trial_days.sql. The text
 * checks always run. The PGlite rehearsal (scripts/audit/creator-trial-days-smoke.mjs)
 * runs the real SQL and is skipped unless PGLITE_MODULE is set; REQUIRE_SQL_SMOKE=1
 * turns that skip into a failure, so a green run cannot mean "never executed":
 *   npm install --prefix "$SCRATCH" --ignore-scripts @electric-sql/pglite
 *   REQUIRE_SQL_SMOKE=1 PGLITE_MODULE="$SCRATCH/node_modules/@electric-sql/pglite/dist/index.js" \
 *     npx jest __tests__/creatorTrialDaysMigration.test.ts
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const FILE = '20261007235900_creator_trial_days.sql';
const sql = readFileSync(join(__dirname, '..', 'supabase', 'migrations', FILE), 'utf8');
const code = sql.split('\n').filter(l => !l.trim().startsWith('--')).join('\n');

describe('creator trial_days migration', () => {
    it('is applied by name, never db push, and says how to roll back', () => {
        expect(sql).toContain('creator_trial_days');
        expect(sql).toContain('never `supabase db push`');
        expect(sql).toContain('Rollback:');
    });

    it('adds a nullable column, so every existing code keeps its month', () => {
        expect(code).toMatch(/add column if not exists trial_days integer;/);
        expect(code).not.toMatch(/trial_days integer\s+not null/i);
    });

    it('constrains it to renewing, plural-day, non-Play trials', () => {
        expect(code).toMatch(/creator_trial_days_valid/);
        expect(code).toMatch(/offer_mode = 'renewing_trial' and trial_days between 2 and 366 and play_trial_verified is not true/);
    });

    it('holds a receipt to the claimed code\'s own window and keeps the month for everything else', () => {
        expect(code).toMatch(/v_claim\.offer_mode = 'renewing_trial' and v_code\.trial_days is not null/);
        expect(code).toMatch(/make_interval\(days => v_code\.trial_days\) - interval '2 hours'/);
        expect(code).toMatch(/make_interval\(days => v_code\.trial_days\) \+ interval '2 hours'/);
        expect(code).toMatch(/interval '27 days 22 hours'/);
        expect(code).toMatch(/interval '31 days 2 hours'/);
        // The cheap sanity check stays before the claim row is locked.
        expect(code.indexOf("interval '22 hours'")).toBeGreaterThan(-1);
        expect(code.indexOf("interval '22 hours'")).toBeLessThan(code.indexOf('creator_promo_redemptions where user_id = p_user_id for update'));
    });

    it('still skips the window for flagged sandbox events only', () => {
        expect(code.match(/not coalesce\(p_sandbox, false\)/g)?.length).toBe(2);
    });

    it('passes trial_days through issue and my_creator_promo', () => {
        expect(code).toMatch(/gift_enabled, gift_days, trial_days\)/);
        expect(code).toMatch(/\(p_options->>'trial_days'\)::integer/);
        expect(code).toMatch(/'trial_days', c\.trial_days\)/);
    });

    it('keeps every function SECURITY DEFINER with an empty search path', () => {
        expect(code.match(/SECURITY DEFINER/g)?.length).toBe(3);
        expect(code.match(/SET search_path TO ''/g)?.length).toBe(3);
    });
});

const PGLITE_MODULE = process.env.PGLITE_MODULE;
const SQL_SMOKE_REQUIRED = process.env.REQUIRE_SQL_SMOKE === '1';
const describeDb = PGLITE_MODULE || SQL_SMOKE_REQUIRED ? describe : describe.skip;

describeDb('creator trial_days migration (PGlite smoke)', () => {
    it('executes and behaves as specified', () => {
        if (!PGLITE_MODULE) {
            throw new Error('REQUIRE_SQL_SMOKE=1 but PGLITE_MODULE is not set, so the migration SQL was never executed.');
        }
        const result = spawnSync(process.execPath, [join(__dirname, '..', 'scripts', 'audit', 'creator-trial-days-smoke.mjs')], {
            encoding: 'utf8', env: { ...process.env, PGLITE_MODULE },
        });
        expect(result.stderr + result.stdout).toContain('PASS: trial_days');
        expect(result.status).toBe(0);
    }, 120_000);
});
