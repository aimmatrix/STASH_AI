// SQL-text checks for the UK-activation lifecycle migrations (W10). They are
// staged, not applied, so these pin the properties a reviewer would otherwise
// have to re-derive by hand before `apply_migration`.

import { readFileSync } from 'fs';
import { join } from 'path';

function migration(name: string): string {
    return readFileSync(join(__dirname, '../supabase/migrations', name), 'utf8');
}

/** SQL with full-line `--` comments removed (the headers quote the old bodies). */
function code(sql: string): string {
    return sql
        .split('\n')
        .filter((line) => !line.trimStart().startsWith('--'))
        .join('\n');
}

/** The dollar-quoted bodies of every function in the file. */
function functionBodies(sql: string): string[] {
    const bodies: string[] = [];
    const re = /AS\s+(\$[a-z_]*\$)([\s\S]*?)\1/gi;
    for (const m of code(sql).matchAll(re)) bodies.push(m[2]);
    return bodies;
}

/** Every relation named after FROM or JOIN (subqueries and EXTRACT(... FROM (...)) are skipped). */
function relations(body: string): string[] {
    const names: string[] = [];
    for (const m of body.matchAll(/\b(?:from|join)\s+([A-Za-z_][A-Za-z0-9_.]*)/gi)) names.push(m[1]);
    return names;
}

const M100300 = migration('20260923100300_lifecycle_activation_real_expense.sql');
const M100400 = migration('20260923100400_lifecycle_messages_email_class.sql');
const M100500 = migration('20260923100500_no_expense_backlog_cohort.sql');

describe('100300 lifecycle cohort: real-expense activation', () => {
    const sql = code(M100300);
    const cohort = sql.slice(sql.indexOf('CREATE FUNCTION public.get_lifecycle_cohort'));

    it('defines is_real_expense exactly as BUILD_SPEC §1', () => {
        expect(sql).toMatch(/CREATE OR REPLACE FUNCTION public\.is_real_expense\(p_type text, p_category text, p_is_sample boolean\)/);
        expect(sql).toMatch(/IMMUTABLE\s+SET search_path = ''/);
        expect(sql).toMatch(/p_type = 'expense'/);
        expect(sql).toMatch(/coalesce\(p_category, ''\) NOT IN \('Initial Setup', 'Adjustment', 'Manual Stash', 'Goal'\)/);
        expect(sql).toMatch(/NOT coalesce\(p_is_sample, false\)/);
        expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.is_real_expense\(text, text, boolean\) TO authenticated, service_role;/);
    });

    it('keeps the live signature and attributes', () => {
        expect(sql).toMatch(/DROP FUNCTION public\.get_lifecycle_cohort\(timestamp with time zone, boolean\);/);
        expect(cohort).toMatch(/p_include_dormant boolean DEFAULT false/);
        expect(cohort).toMatch(/LANGUAGE sql\s+STABLE SECURITY DEFINER\s+SET search_path TO ''/);
    });

    it('returns has_expense as the LAST column', () => {
        const returns = cohort.match(/RETURNS TABLE\(([\s\S]*?)\)\s*LANGUAGE/);
        expect(returns).not.toBeNull();
        const columns = returns![1].split(',').map((c) => c.trim().split(/\s+/)[0]).filter(Boolean);
        expect(columns[columns.length - 1]).toBe('has_expense');
        // Every live column is still there, in the live order.
        expect(columns).toEqual([
            'user_id', 'email', 'language', 'full_name', 'nickname', 'currency_symbol', 'is_pro',
            'has_push', 'activated', 'account_age_hours', 'days_inactive', 'has_expense',
        ]);
    });

    it('bases activation and has_expense on is_real_expense, and counts Atlas messages', () => {
        const body = functionBodies(M100300).find((b) => b.includes('AS has_expense'))!;
        expect(body).toBeDefined();
        expect((body.match(/public\.is_real_expense\(tx\.type, tx\.category, tx\.is_sample\)/g) ?? []).length).toBe(2);
        expect(body).toMatch(/ch\.role = 'user'\s+AND c\.persona = 'atlas'/);
        expect(body).not.toMatch(/atlas_messages_this_month/);
    });

    it('only returns and targets confirmed, non-suppressed email addresses', () => {
        const body = functionBodies(M100300).find((b) => b.includes('AS has_expense'))!;
        expect(body).toMatch(/AND u\.email_confirmed_at IS NOT NULL\s+AND NOT EXISTS \(\s*SELECT 1 FROM public\.email_suppressions s/);
        expect(body).toMatch(/AND u\.email IS NOT NULL\s+AND u\.email_confirmed_at IS NOT NULL/);
    });

    it('re-applies the service-role-only grants', () => {
        expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.get_lifecycle_cohort\(timestamp with time zone, boolean\) FROM PUBLIC, anon, authenticated;/);
        expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.get_lifecycle_cohort\(timestamp with time zone, boolean\) TO service_role;/);
    });

    it('carries the pulled live body in its header as the rollback', () => {
        expect(M100300).toMatch(/-- ─── ROLLBACK: the live definition this replaces/);
        expect(M100300).toMatch(/--             COALESCE\(p\.atlas_messages_this_month, 0\) > 0/);
    });
});

describe('100300 and 100500: every relation is schema-qualified', () => {
    it.each([
        ['100300', M100300],
        ['100500', M100500],
    ])('%s qualifies every relation with public. or auth.', (_name, sql) => {
        const bodies = functionBodies(sql);
        expect(bodies.length).toBeGreaterThan(0);
        const names = bodies.flatMap(relations);
        expect(names.length).toBeGreaterThan(0);
        for (const name of names) expect(name).toMatch(/^(public|auth)\./);
    });
});

describe('100500 no-expense backlog cohort', () => {
    const sql = code(M100500);

    it('is a service-role-only, stable, security-definer SQL function with an empty search_path', () => {
        expect(sql).toMatch(/CREATE OR REPLACE FUNCTION public\.get_no_expense_backlog\(p_now timestamptz\)\s+RETURNS TABLE\(user_id uuid\)/);
        expect(sql).toMatch(/LANGUAGE sql\s+STABLE SECURITY DEFINER\s+SET search_path TO ''/);
        expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.get_no_expense_backlog\(timestamptz\) FROM PUBLIC, anon, authenticated;/);
        expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.get_no_expense_backlog\(timestamptz\) TO service_role;/);
    });

    it('joins public.user_notification_prefs and honours the lifecycle email opt-out', () => {
        expect(sql).toMatch(/LEFT JOIN public\.user_notification_prefs np ON np\.user_id = p\.id/);
        expect(sql).toMatch(/coalesce\(np\.notify_lifecycle_email, true\)/);
    });

    it('applies every eligibility rule', () => {
        expect(sql).toMatch(/NOT coalesce\(u\.is_anonymous, false\)/);
        expect(sql).toMatch(/u\.email IS NOT NULL/);
        expect(sql).toMatch(/u\.email_confirmed_at IS NOT NULL/);
        expect(sql).toMatch(/NOT p\.is_internal/);
        expect(sql).toMatch(/public\.email_suppressions s\s+WHERE s\.email = lower\(u\.email::text\)/);
        expect(sql).toMatch(/u\.created_at <= p_now - interval '18 days'/);
        expect(sql).toMatch(/public\.is_real_expense\(t\.type, t\.category, t\.is_sample\)/);
        expect(sql).toMatch(/ORDER BY p\.id/);
    });
});

describe('100400 lifecycle_messages email class', () => {
    const sql = code(M100400);

    it('adds the four columns additively, with a guarded CHECK', () => {
        for (const col of ['email_class text', 'provider_message_id text', 'opened_at timestamptz', 'clicked_at timestamptz']) {
            expect(sql).toContain(`ADD COLUMN IF NOT EXISTS ${col}`);
        }
        expect(sql).toMatch(/IF NOT EXISTS \(\s*SELECT 1 FROM pg_constraint/);
        expect(sql).toMatch(/CHECK \(email_class IS NULL OR email_class IN \('marketing', 'transactional'\)\)/);
    });

    it('adds the cap index and the partial provider-id index', () => {
        expect(sql).toMatch(/ON public\.lifecycle_messages \(user_id, channel, sent_at DESC\)/);
        expect(sql).toMatch(/ON public\.lifecycle_messages \(provider_message_id\)\s+WHERE provider_message_id IS NOT NULL/);
    });

    it('never drops or rewrites existing data beyond the email_class backfill', () => {
        expect(sql).not.toMatch(/\bDROP (TABLE|COLUMN)\b/i);
        expect(sql).not.toMatch(/\bDELETE FROM\b/i);
        expect((sql.match(/\bUPDATE public\./g) ?? []).length).toBe(1);
    });
});
