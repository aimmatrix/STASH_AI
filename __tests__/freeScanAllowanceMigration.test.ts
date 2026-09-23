/**
 * Static guards for the staged free-scan migration (W9, 20260923100000).
 * The SQL is applied by name through MCP, never from this repo, so the test
 * pins the contract gemini-proxy and lib/scanAllowance.ts code against: one
 * lifetime scan, service-role-only consume/refund, and a self-only read for
 * the app.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const raw = readFileSync(
    join(__dirname, '../supabase/migrations/20260923100000_free_scan_allowance.sql'),
    'utf8',
);
// Executable SQL only: the header quotes live definitions and a runbook probe.
const sql = raw
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .toLowerCase();

function fnBody(name: string): string {
    const start = sql.indexOf(`create or replace function public.${name}(`);
    expect(start).toBeGreaterThan(-1);
    const end = sql.indexOf('$$;', start);
    expect(end).toBeGreaterThan(start);
    return sql.slice(start, end);
}

describe('free scan allowance migration', () => {
    it('caps free scans at one', () => {
        const cap = fnBody('free_scan_cap');
        expect(cap).toMatch(/returns integer\s+language sql\s+immutable/);
        expect(cap).toMatch(/as \$\$\s*select 1\s*$/);
    });

    it('stores the allowance under the lifetime action literal, never reset', () => {
        const consume = fnBody('consume_free_scan');
        expect(consume).toContain(
            "insert into public.free_action_usage (user_id, action, used, reset_at)\n    values (p_user_id, 'scan_free_lifetime', 0, null)\n    on conflict (user_id, action) do nothing;",
        );
        expect(consume).toContain('for update;');
        expect(consume).not.toContain('reset_at =');
        expect(sql.match(/'scan_free_lifetime'/g)?.length).toBeGreaterThanOrEqual(4);
        // No other action literal is written by this migration.
        expect(sql).not.toMatch(/action = '(?!scan_free_lifetime')/);
    });

    it('fails closed on a null id or a missing profile, and qualifies every table', () => {
        const consume = fnBody('consume_free_scan');
        expect(consume).toContain('returns table (allowed boolean, used_count integer, cap_count integer)');
        expect(consume).toMatch(/security definer\s+set search_path = public/);
        expect(consume).toMatch(/if p_user_id is null then\s+return query select false, 0, v_cap;/);
        expect(consume).toMatch(/from public\.profiles pr\s+where pr\.id = p_user_id;\s+if not found then\s+return query select false, 0, v_cap;/);
        expect(consume).toContain('if v_used >= v_cap then');
        expect(consume).not.toMatch(/\bfrom free_action_usage\b|\binto free_action_usage\b|\bupdate free_action_usage\b/);
    });

    it('refunds without going below zero', () => {
        const refund = fnBody('refund_free_scan');
        expect(refund).toContain('returns void');
        expect(refund).toContain('set used = greatest(0, fau.used - 1)');
        expect(refund).toContain("and fau.action = 'scan_free_lifetime'");
    });

    it('lets the app read only its own allowance', () => {
        const get = fnBody('get_free_scan_allowance');
        expect(get).toContain('returns table (used_count integer, cap_count integer, remaining integer)');
        expect(get).toMatch(/language sql\s+stable\s+security definer/);
        expect(get).toContain('auth.uid()');
        expect(get).not.toMatch(/get_free_scan_allowance\(\s*p_/);
        expect(get).toContain('greatest(public.free_scan_cap() - coalesce(fau.used, 0), 0)');
    });

    it('grants consume and refund to service_role only', () => {
        for (const fn of ['consume_free_scan(uuid)', 'refund_free_scan(uuid)']) {
            expect(sql).toContain(`revoke all on function public.${fn} from public, anon, authenticated;`);
            expect(sql).toContain(`grant execute on function public.${fn} to service_role;`);
            const grants = sql.match(new RegExp(`grant execute on function public\\.${fn.replace(/[()]/g, '\\$&')} to ([^;]+);`, 'g')) ?? [];
            expect(grants).toEqual([`grant execute on function public.${fn} to service_role;`]);
        }
    });

    it('grants get_free_scan_allowance to authenticated and revokes it from anon and public', () => {
        expect(sql).toContain('revoke all on function public.get_free_scan_allowance() from public, anon;');
        expect(sql).toContain('grant execute on function public.get_free_scan_allowance() to authenticated;');
        expect(sql).not.toMatch(/grant execute on function public\.get_free_scan_allowance\(\) to [^;]*\banon\b/);
    });

    it('leaves consume_free_action alone', () => {
        expect(sql).not.toContain('consume_free_action');
    });

    it('is staged with a rollback and the anonymous scan probe', () => {
        expect(raw).toMatch(/^-- STAGED 2026-09-23/);
        expect(raw).toContain('DROP FUNCTION IF EXISTS public.consume_free_scan(uuid);');
        expect(raw).toContain('/functions/v1/gemini-proxy');
        expect(raw).toContain('/auth/v1/signup');
        expect(raw).toContain('free_scan_used');
    });
});
