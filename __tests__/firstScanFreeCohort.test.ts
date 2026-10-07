// Pins the first_scan_free email cohort. The definition lives in SQL
// (migration 20261007190000) and the edge function only calls it, so these
// guards read both files: each exclusion the 7 Oct review found missing must
// stay in the function, and the edge function must not grow its own list again.

import { readFileSync } from 'fs';
import { join } from 'path';

const MIGRATION = readFileSync(
    join(__dirname, '..', 'supabase', 'migrations', '20261007190000_first_scan_free_cohort.sql'),
    'utf8',
);
const BACKLOG_MIGRATION = readFileSync(
    join(__dirname, '..', 'supabase', 'migrations', '20260923100500_no_expense_backlog_cohort.sql'),
    'utf8',
);
const ADHOC = readFileSync(join(__dirname, '..', 'supabase', 'functions', 'adhoc-email', 'index.ts'), 'utf8');

// The function body only, without the header comment that mentions the same words.
const FN_BODY = MIGRATION.slice(MIGRATION.indexOf('AS $function$'), MIGRATION.indexOf('$function$;'));

describe('first_scan_free_cohort (SQL)', () => {
    it.each([
        ['anonymous accounts', /NOT coalesce\(u\.is_anonymous, false\)/],
        ['unconfirmed addresses', /u\.email_confirmed_at IS NOT NULL/],
        ['internal accounts', /NOT p\.is_internal/],
        ['lifecycle email opt-out', /coalesce\(np\.notify_lifecycle_email, true\)/],
        ['suppressed addresses', /public\.email_suppressions/],
        ['accounts under the age floor', /u\.created_at <= p_now - make_interval\(days => greatest\(p_min_age_days, 0\)\)/],
        ['stash_pro payers', /rp\.source = 'stash_pro'/],
        ['Pro with no end or a running period', /subscription_current_period_end IS NULL OR p\.subscription_current_period_end > p_now/],
        ['accounts whose free scan is spent', /fau\.action = 'scan_free_lifetime'[\s\S]*< public\.free_scan_cap\(\)/],
    ])('excludes %s', (_label, pattern) => {
        expect(FN_BODY).toMatch(pattern);
    });

    it('uses the same "has logged" predicate as the no-expense backlog', () => {
        const predicate = /public\.is_real_expense\(t\.type, t\.category, t\.is_sample\)\s+OR public\.is_balance_checkin\(t\.merchant, t\.is_sample\)/;
        expect(FN_BODY).toMatch(predicate);
        expect(BACKLOG_MIGRATION).toMatch(predicate);
    });

    it('is callable by the service role only', () => {
        expect(MIGRATION).toMatch(/REVOKE ALL ON FUNCTION public\.first_scan_free_cohort\(timestamptz, integer\) FROM PUBLIC, anon, authenticated;/);
        expect(MIGRATION).toMatch(/GRANT EXECUTE ON FUNCTION public\.first_scan_free_cohort\(timestamptz, integer\) TO service_role;/);
    });
});

describe('adhoc-email first_scan_free campaign', () => {
    const campaign = ADHOC.slice(ADHOC.indexOf('first_scan_free: {'));
    const campaignBlock = campaign.slice(0, campaign.indexOf('\n    },') + 7);

    it('is a marketing campaign with its own once-per-user touch key', () => {
        expect(campaignBlock).toMatch(/touchKey: 'adhoc:first_scan_free:2026-10'/);
        expect(campaignBlock).toMatch(/emailClass: 'marketing'/);
    });

    it('takes its cohort from the SQL function, not a list built in the edge function', () => {
        expect(campaignBlock).toMatch(/resolveCohort: firstScanFreeCohort/);
        expect(ADHOC).toMatch(/\.rpc\('first_scan_free_cohort'/);
        expect(ADHOC).not.toMatch(/pageAll|neverLoggedCohort/);
    });

    it('refuses a cohort long enough to have been cut off by the API row cap', () => {
        expect(ADHOC).toMatch(/ids\.length >= 1000/);
    });

    it('only promises the free scan, not Pro', () => {
        expect(campaignBlock).toMatch(/subject: 'Your first screenshot scan is free'/);
        expect(campaignBlock).not.toMatch(/\bPro\b/);
    });
});
