/**
 * Guards for the staged free-scan migration (W9, 20260923100000).
 * The SQL is applied by name through MCP, never from this repo, so the test
 * pins the contract gemini-proxy and lib/scanAllowance.ts code against: one
 * lifetime scan, service-role-only consume/refund, and a self-only read for
 * the app. The text guards always run; the PGlite smoke at the bottom
 * executes the SQL when PGLITE_MODULE is set.
 */
import { spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';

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

    it('reports no free scan for an account consume_free_scan would refuse (no profiles row)', () => {
        const get = fnBody('get_free_scan_allowance');
        expect(get).toMatch(/left join public\.profiles pr\s+on pr\.id = me\.uid/);
        expect(get).toMatch(/when pr\.id is null then 0/);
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

    it('makes the executed PGlite smoke a pre-apply step that cannot pass on a skip', () => {
        const pre = raw.indexOf('-- ── Before applying: execute this file in PGlite');
        expect(pre).toBeGreaterThan(-1);
        expect(pre).toBeLessThan(raw.indexOf('-- ── Verify after applying'));
        expect(raw).toContain('--   REQUIRE_SQL_SMOKE=1 \\');
        expect(raw).toContain('npx jest __tests__/freeScanAllowanceMigration.test.ts');
    });

    it('explains why the no-profile allowance row does not add up', () => {
        // (used 0, cap 1, remaining 0): consume_free_scan refuses that account.
        expect(raw).toContain('used_count + remaining <> cap_count');
        expect(raw).toContain('lib/scanAllowance.ts reads only remaining and');
    });
});

/**
 * Executes the migration in PGlite (synthetic Postgres, never Supabase) and
 * checks the behaviour the text guards above cannot: fail-closed branches,
 * one lifetime scan, the refund floor, the caller-keyed read, and EXECUTE
 * grants per role. PGlite is not a dependency, so this follows the repo's
 * smoke-script precedent (scripts/audit/*-smoke.mjs) and runs when
 * PGLITE_MODULE points at an install:
 *   npm install --prefix <scratch> --ignore-scripts @electric-sql/pglite
 *   PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js \
 *     npx jest __tests__/freeScanAllowanceMigration.test.ts
 * It runs in a child node process because PGlite is ESM + WASM.
 * A plain `npx jest` skips it. REQUIRE_SQL_SMOKE=1 (the migration header's
 * pre-apply step) makes a missing PGLITE_MODULE a FAILURE instead of a skip,
 * so the SQL cannot be "verified" without actually being executed.
 */
const PGLITE_MODULE = process.env.PGLITE_MODULE;
const SQL_SMOKE_REQUIRED = process.env.REQUIRE_SQL_SMOKE === '1';
const describeDb = PGLITE_MODULE || SQL_SMOKE_REQUIRED ? describe : describe.skip;

// Mirrors the live shapes the migration touches (pulled 2026-09-23).
const STUB_SQL = `
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable
        as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create table public.profiles(id uuid primary key references auth.users(id), is_pro boolean default false);
    create table public.free_action_usage(
        user_id uuid not null references auth.users(id) on delete cascade,
        action text not null,
        used integer not null default 0,
        reset_at timestamptz,
        primary key (user_id, action));
    alter table public.free_action_usage enable row level security;
    revoke all on public.free_action_usage from public, anon, authenticated;
`;

// Plain ESM run with `node --input-type=module`; inputs arrive through env.
const SMOKE = `
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { PGlite } = await import(process.env.PGLITE_URL);
const db = new PGlite();
const A = '00000000-0000-4000-8000-00000000000a'; // profile, scans
const B = '00000000-0000-4000-8000-00000000000b'; // profile, never scans
const C = '00000000-0000-4000-8000-00000000000c'; // auth user with NO profiles row
const q = async (text, params) => (await db.query(text, params)).rows.map((r) => ({ ...r }));
const consume = async (id) => (await q('select * from public.consume_free_scan($1::uuid)', [id]))[0];
const refund = (id) => q('select public.refund_free_scan($1::uuid)', [id]);
const ledger = (id) => q("select used, reset_at from public.free_action_usage where user_id = $1 and action = 'scan_free_lifetime'", [id]);
const allowanceAs = async (id) => {
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id ?? '']);
    return q('select * from public.get_free_scan_allowance()');
};
const denied = /permission denied for function/;
try {
    await db.exec(process.env.STUB_SQL);
    await db.exec(readFileSync(process.env.MIGRATION_PATH, 'utf8'));
    for (const id of [A, B, C]) await db.query('insert into auth.users(id) values ($1)', [id]);
    for (const id of [A, B]) await db.query('insert into public.profiles(id) values ($1)', [id]);

    assert.equal((await q('select public.free_scan_cap() as cap'))[0].cap, 1);

    // Fail closed: null id, and an account with no profiles row; no ledger row.
    assert.deepEqual(await consume(null), { allowed: false, used_count: 0, cap_count: 1 });
    assert.deepEqual(await consume(C), { allowed: false, used_count: 0, cap_count: 1 });
    assert.deepEqual(await ledger(C), []);

    // One lifetime scan, stored with reset_at NULL.
    assert.deepEqual(await consume(A), { allowed: true, used_count: 1, cap_count: 1 });
    assert.deepEqual(await consume(A), { allowed: false, used_count: 1, cap_count: 1 });
    assert.deepEqual(await ledger(A), [{ used: 1, reset_at: null }]);

    // Refund hands it back, never goes below zero, and is a no-op with no row.
    await refund(A);
    await refund(A);
    assert.deepEqual(await ledger(A), [{ used: 0, reset_at: null }]);
    await refund(B);
    await refund(null);
    assert.deepEqual(await ledger(B), []);
    assert.deepEqual(await consume(A), { allowed: true, used_count: 1, cap_count: 1 });

    // The app's read is keyed on the caller and agrees with consume on C.
    await db.exec('set role authenticated');
    assert.deepEqual(await allowanceAs(A), [{ used_count: 1, cap_count: 1, remaining: 0 }]);
    assert.deepEqual(await allowanceAs(B), [{ used_count: 0, cap_count: 1, remaining: 1 }]);
    assert.deepEqual(await allowanceAs(C), [{ used_count: 0, cap_count: 1, remaining: 0 }]);
    assert.deepEqual(await allowanceAs(null), []);
    assert.equal((await q('select public.free_scan_cap() as cap'))[0].cap, 1);
    await assert.rejects(consume(B), denied);
    await assert.rejects(refund(A), denied);
    await db.exec('reset role');

    // anon can call none of them.
    await db.exec('set role anon');
    for (const text of [
        'select * from public.consume_free_scan(null)',
        'select public.refund_free_scan(null)',
        'select * from public.get_free_scan_allowance()',
        'select public.free_scan_cap()',
    ]) await assert.rejects(q(text), denied, text);
    await db.exec('reset role');

    // service_role (gemini-proxy) can consume and refund.
    await db.exec('set role service_role');
    assert.deepEqual(await consume(B), { allowed: true, used_count: 1, cap_count: 1 });
    await refund(B);
    await db.exec('reset role');
    assert.deepEqual(await ledger(B), [{ used: 0, reset_at: null }]);

    // Nothing else was created or redefined.
    assert.equal((await q("select to_regprocedure('public.consume_free_action(uuid,text,integer)') as f"))[0].f, null);
    console.log('PASS free-scan migration smoke');
} finally {
    await db.close();
}
`;

describeDb('free scan allowance migration (PGlite smoke)', () => {
    it('executes and behaves as specified', () => {
        if (!PGLITE_MODULE) {
            throw new Error(
                'REQUIRE_SQL_SMOKE=1 but PGLITE_MODULE is not set, so the migration SQL was never executed. '
                + 'Install PGlite to a scratch dir (npm install --prefix <scratch> --ignore-scripts @electric-sql/pglite) '
                + 'and set PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js.',
            );
        }
        const res = spawnSync(process.execPath, ['--input-type=module', '-e', SMOKE], {
            encoding: 'utf8',
            timeout: 90_000,
            env: {
                ...process.env,
                PGLITE_URL: pathToFileURL(PGLITE_MODULE as string).href,
                MIGRATION_PATH: join(__dirname, '../supabase/migrations/20260923100000_free_scan_allowance.sql'),
                STUB_SQL,
            },
        });
        if (res.status !== 0) {
            throw new Error(`smoke failed (exit ${res.status})\n${res.stdout}\n${res.stderr}`);
        }
        expect(res.stdout).toContain('PASS free-scan migration smoke');
    }, 120_000);
});
