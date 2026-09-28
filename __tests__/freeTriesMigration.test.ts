/**
 * Guards for the staged free-tries migration (U1, 20260928224618).
 * The SQL is applied by name through MCP, never from this repo, so the test
 * pins the contract the edge functions and the app code against: one
 * lifetime 'nearby_free_lifetime' try with service-role-only consume/refund,
 * and a self-only read for the app. Independent of the Solon file
 * (20260928224937, __tests__/solonFreeCallLifetimeMigration.test.ts). The
 * text guards always run; the PGlite smoke at the bottom executes the SQL
 * when PGLITE_MODULE is set.
 */
import { spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';

const MIGRATION_PATH = join(__dirname, '../supabase/migrations/20260928224618_free_tries.sql');
const raw = readFileSync(MIGRATION_PATH, 'utf8');
// Executable SQL only: the header holds the runbook and rollback.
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

function onlyGrants(fn: string): string[] {
    const escaped = fn.replace(/[()]/g, '\\$&');
    return sql.match(new RegExp(`grant execute on function public\\.${escaped} to ([^;]+);`, 'g')) ?? [];
}

describe('free tries migration: generic lifetime tries', () => {
    it('gives one try for nearby_free_lifetime and zero for any other action', () => {
        const cap = fnBody('free_try_cap');
        expect(cap).toMatch(/free_try_cap\(p_action text\)\s+returns integer\s+language sql\s+immutable\s+set search_path = ''/);
        expect(cap).toMatch(/select case p_action\s+when 'nearby_free_lifetime' then 1\s+else 0\s+end\s*$/);
        expect(cap).not.toContain('scan_free_lifetime');
        expect(sql).toContain('revoke all on function public.free_try_cap(text) from public, anon;');
        expect(onlyGrants('free_try_cap(text)')).toEqual([
            'grant execute on function public.free_try_cap(text) to authenticated, service_role;',
        ]);
    });

    it('fails closed on null input, a zero-cap action, or a missing profile', () => {
        const consume = fnBody('consume_free_try');
        expect(consume).toContain('returns table (allowed boolean, used_count integer, cap_count integer)');
        expect(consume).toMatch(/security definer\s+set search_path = public/);
        expect(consume).toContain('v_cap  integer := public.free_try_cap(p_action);');
        expect(consume).toMatch(/if p_user_id is null or p_action is null or v_cap <= 0 then\s+return query select false, 0, v_cap;/);
        expect(consume).toMatch(/from public\.profiles pr\s+where pr\.id = p_user_id;\s+if not found then\s+return query select false, 0, v_cap;/);
        expect(consume).toContain('if v_used >= v_cap then');
        // No Pro bypass: the caller decides Pro.
        expect(consume).not.toContain('is_pro');
        expect(consume).not.toMatch(/\bfrom free_action_usage\b|\binto free_action_usage\b|\bupdate free_action_usage\b/);
    });

    it('stores the try with reset_at NULL, never reset, under a row lock', () => {
        const consume = fnBody('consume_free_try');
        expect(consume).toContain(
            "insert into public.free_action_usage (user_id, action, used, reset_at)\n    values (p_user_id, p_action, 0, null)\n    on conflict (user_id, action) do nothing;",
        );
        expect(consume).toContain('for update;');
        expect(consume).not.toContain('reset_at =');
        // The only action literal this migration names is the nearby try.
        expect(sql).not.toMatch(/action = '(?!nearby_free_lifetime')/);
        expect(sql).not.toContain("'scan_free_lifetime'");
        expect(sql).not.toContain("'chat'");
    });

    it('refunds without going below zero, and only for an action with a cap', () => {
        const refund = fnBody('refund_free_try');
        expect(refund).toContain('returns void');
        expect(refund).toContain('public.free_try_cap(p_action) <= 0');
        expect(refund).toContain('set used = greatest(0, fau.used - 1)');
        expect(refund).toContain('and fau.action = p_action;');
    });

    it('grants consume and refund to service_role only', () => {
        for (const fn of ['consume_free_try(uuid, text)', 'refund_free_try(uuid, text)']) {
            expect(sql).toContain(`revoke all on function public.${fn} from public, anon, authenticated;`);
            expect(onlyGrants(fn)).toEqual([`grant execute on function public.${fn} to service_role;`]);
        }
    });

    it('leaves the existing meters and the Solon functions alone', () => {
        for (const fn of [
            'consume_free_action', 'consume_free_scan', 'refund_free_scan', 'free_scan_cap',
            'get_free_scan_allowance', 'consume_solon_call', 'has_active_solon_grant', 'solon_free_call',
        ]) {
            expect(sql).not.toContain(fn);
        }
        expect(sql.match(/create or replace function /g)?.length).toBe(4);
    });
});

describe('free tries migration: get_free_tries', () => {
    it('reads only the caller, keyed on auth.uid()', () => {
        const get = fnBody('get_free_tries');
        expect(get).toContain('get_free_tries()\nreturns table (nearby_remaining integer, statement_scan_remaining integer)');
        expect(get).toMatch(/language sql\s+stable\s+security definer\s+set search_path = ''/);
        expect(get).toContain('from (select auth.uid() as uid) me');
        expect(get).toContain('where me.uid is not null');
        expect(get).not.toMatch(/get_free_tries\(\s*p_/);
    });

    it('reports 0 for both when there is no profiles row', () => {
        const get = fnBody('get_free_tries');
        expect(get).toMatch(/left join public\.profiles pr\s+on pr\.id = me\.uid/);
        expect(get.match(/when pr\.id is null then 0/g)?.length).toBe(2);
        expect(get).toContain("greatest(public.free_try_cap('nearby_free_lifetime') - coalesce(fau.used, 0), 0)");
        expect(get).toContain('greatest(1 - coalesce(pr.onboarding_scan_count, 0), 0)');
    });

    it('mirrors FREE_STATEMENT_SCANS in analyze-bank-statement/freeScan.ts', () => {
        expect(raw).toContain('FREE_STATEMENT_SCANS = 1');
        const edge = readFileSync(
            join(__dirname, '../supabase/functions/analyze-bank-statement/freeScan.ts'),
            'utf8',
        );
        const m = edge.match(/export const FREE_STATEMENT_SCANS\s*=\s*(\d+)\s*;/);
        expect(m).not.toBeNull();
        const sqlCap = fnBody('get_free_tries').match(/greatest\((\d+) - coalesce\(pr\.onboarding_scan_count, 0\), 0\)/);
        expect(sqlCap).not.toBeNull();
        expect(Number(sqlCap![1])).toBe(Number(m![1]));
    });

    it('grants get_free_tries to authenticated and revokes it from anon and public', () => {
        expect(sql).toContain('revoke all on function public.get_free_tries() from public, anon;');
        expect(onlyGrants('get_free_tries()')).toEqual([
            'grant execute on function public.get_free_tries() to authenticated;',
        ]);
    });
});

describe('free tries migration: header', () => {
    it('is staged, applied by name, independent, with verification SQL and a rollback', () => {
        expect(raw).toMatch(/^-- APPLIED 2026-09-28 to prod/);
        expect(raw).toContain('MCP apply_migration (name: free_tries)');
        expect(raw).toContain('never\n-- `supabase db push`');
        expect(raw).toContain('INDEPENDENT of\n-- 20260928224937_solon_free_call_lifetime.sql');
        expect(raw).toContain('-- ── Verify after applying (read-only)');
        expect(raw).toContain('DROP FUNCTION IF EXISTS public.consume_free_try(uuid, text);');
        expect(raw).toContain("DELETE FROM public.free_action_usage WHERE action = 'nearby_free_lifetime';");
    });

    it('makes the executed PGlite smoke a pre-apply step that cannot pass on a skip', () => {
        const pre = raw.indexOf('-- ── Before applying: execute this file in PGlite');
        expect(pre).toBeGreaterThan(-1);
        expect(pre).toBeLessThan(raw.indexOf('-- ── Verify after applying'));
        expect(raw).toContain('--   REQUIRE_SQL_SMOKE=1 \\');
        expect(raw).toContain('npx jest __tests__/freeTriesMigration.test.ts');
    });
});

/**
 * Executes the migration in PGlite (synthetic Postgres, never Supabase) and
 * checks the behaviour the text guards above cannot. PGlite is not a
 * dependency; this runs when PGLITE_MODULE points at an install:
 *   npm install --prefix <scratch> --ignore-scripts @electric-sql/pglite
 *   PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js \
 *     npx jest __tests__/freeTriesMigration.test.ts
 * It runs in a child node process because PGlite is ESM + WASM.
 * A plain `npx jest` skips it. REQUIRE_SQL_SMOKE=1 (the migration header's
 * pre-apply step) makes a missing PGLITE_MODULE a FAILURE instead of a skip.
 */
const PGLITE_MODULE = process.env.PGLITE_MODULE;
const SQL_SMOKE_REQUIRED = process.env.REQUIRE_SQL_SMOKE === '1';
const describeDb = PGLITE_MODULE || SQL_SMOKE_REQUIRED ? describe : describe.skip;

// Mirrors the live shapes the migration touches. No Solon columns: this file
// must apply without the Solon migration.
const STUB_SQL = `
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable
        as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create table public.profiles(
        id uuid primary key references auth.users(id),
        is_pro boolean default false,
        onboarding_scan_count integer default 0);
    create table public.free_action_usage(
        user_id uuid not null references auth.users(id) on delete cascade,
        action text not null,
        used integer not null default 0,
        reset_at timestamptz,
        primary key (user_id, action));
    alter table public.free_action_usage enable row level security;
    revoke all on public.free_action_usage from public, anon, authenticated;
    revoke all on public.profiles from public, anon, authenticated;
`;

// Plain ESM run with `node --input-type=module`; inputs arrive through env.
const SMOKE = `
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { PGlite } = await import(process.env.PGLITE_URL);
const db = new PGlite();
const A = '00000000-0000-4000-8000-00000000000a'; // profile, spends its try
const B = '00000000-0000-4000-8000-00000000000b'; // profile, fresh
const C = '00000000-0000-4000-8000-00000000000c'; // auth user with NO profiles row
const NEARBY = 'nearby_free_lifetime';
const q = async (text, params) => (await db.query(text, params)).rows.map((r) => ({ ...r }));
const consume = async (id, action) => (await q('select * from public.consume_free_try($1::uuid, $2::text)', [id, action]))[0];
const refund = (id, action) => q('select public.refund_free_try($1::uuid, $2::text)', [id, action]);
const ledger = (id, action) => q('select used, reset_at from public.free_action_usage where user_id = $1 and action = $2', [id, action]);
const triesAs = async (id) => {
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id ?? '']);
    return q('select * from public.get_free_tries()');
};
const denied = /permission denied for function/;
try {
    await db.exec(process.env.STUB_SQL);
    await db.exec(readFileSync(process.env.MIGRATION_PATH, 'utf8'));
    for (const id of [A, B, C]) await db.query('insert into auth.users(id) values ($1)', [id]);
    for (const id of [A, B]) await db.query('insert into public.profiles(id) values ($1)', [id]);

    // ── free_try_cap ───────────────────────────────────────────────────────
    assert.deepEqual(
        await q("select public.free_try_cap('nearby_free_lifetime') as n, public.free_try_cap('scan_free_lifetime') as s, public.free_try_cap('chat') as c, public.free_try_cap(null) as z"),
        [{ n: 1, s: 0, c: 0, z: 0 }],
    );

    // ── consume_free_try / refund_free_try ─────────────────────────────────
    // Fail closed: null id, null action, unknown/zero-cap actions, no profile.
    assert.deepEqual(await consume(null, NEARBY), { allowed: false, used_count: 0, cap_count: 1 });
    assert.deepEqual(await consume(A, null), { allowed: false, used_count: 0, cap_count: 0 });
    for (const action of ['scan_free_lifetime', 'chat', 'made_up']) {
        assert.deepEqual(await consume(A, action), { allowed: false, used_count: 0, cap_count: 0 }, action);
        assert.deepEqual(await ledger(A, action), [], action);
    }
    assert.deepEqual(await consume(C, NEARBY), { allowed: false, used_count: 0, cap_count: 1 });
    assert.deepEqual(await ledger(C, NEARBY), []);

    // One lifetime try, stored with reset_at NULL; the second is denied.
    assert.deepEqual(await consume(A, NEARBY), { allowed: true, used_count: 1, cap_count: 1 });
    assert.deepEqual(await consume(A, NEARBY), { allowed: false, used_count: 1, cap_count: 1 });
    assert.deepEqual(await ledger(A, NEARBY), [{ used: 1, reset_at: null }]);

    // Refund restores it, never goes below zero, no-op without a row.
    await refund(A, NEARBY);
    assert.deepEqual(await ledger(A, NEARBY), [{ used: 0, reset_at: null }]);
    await refund(A, NEARBY);
    assert.deepEqual(await ledger(A, NEARBY), [{ used: 0, reset_at: null }]);
    await refund(B, NEARBY);
    await refund(null, NEARBY);
    await refund(A, null);
    assert.deepEqual(await ledger(B, NEARBY), []);
    assert.deepEqual(await consume(A, NEARBY), { allowed: true, used_count: 1, cap_count: 1 });

    // Refund can never hand back a try this path does not own.
    await db.query("insert into public.free_action_usage(user_id, action, used, reset_at) values ($1, 'scan_free_lifetime', 1, null)", [A]);
    await refund(A, 'scan_free_lifetime');
    assert.deepEqual(await ledger(A, 'scan_free_lifetime'), [{ used: 1, reset_at: null }]);

    // ── get_free_tries ─────────────────────────────────────────────────────
    await db.exec('set role authenticated');
    assert.deepEqual(await triesAs(B), [{ nearby_remaining: 1, statement_scan_remaining: 1 }]);   // fresh
    assert.deepEqual(await triesAs(A), [{ nearby_remaining: 0, statement_scan_remaining: 1 }]);   // nearby spent
    assert.deepEqual(await triesAs(C), [{ nearby_remaining: 0, statement_scan_remaining: 0 }]);   // no profile
    assert.deepEqual(await triesAs(null), []);                                                     // signed out
    assert.equal((await q("select public.free_try_cap('nearby_free_lifetime') as cap"))[0].cap, 1);
    for (const text of [
        "select * from public.consume_free_try(null, 'nearby_free_lifetime')",
        "select public.refund_free_try(null, 'nearby_free_lifetime')",
    ]) await assert.rejects(q(text), denied, text);
    await db.exec('reset role');

    await db.query('update public.profiles set onboarding_scan_count = 1 where id = $1', [A]);
    await db.query('update public.profiles set onboarding_scan_count = 3 where id = $1', [B]);
    await db.exec('set role authenticated');
    assert.deepEqual(await triesAs(A), [{ nearby_remaining: 0, statement_scan_remaining: 0 }]);   // statement scan spent
    assert.deepEqual(await triesAs(B), [{ nearby_remaining: 1, statement_scan_remaining: 0 }]);   // over the cap: 0, never negative
    await db.exec('reset role');

    // anon can call none of them.
    await db.exec('set role anon');
    for (const text of [
        "select * from public.consume_free_try(null, 'nearby_free_lifetime')",
        "select public.refund_free_try(null, 'nearby_free_lifetime')",
        'select * from public.get_free_tries()',
        "select public.free_try_cap('nearby_free_lifetime')",
    ]) await assert.rejects(q(text), denied, text);
    await db.exec('reset role');

    // service_role (the edge functions) can consume and refund.
    await db.exec('set role service_role');
    assert.deepEqual(await consume(B, NEARBY), { allowed: true, used_count: 1, cap_count: 1 });
    await refund(B, NEARBY);
    await db.exec('reset role');
    assert.deepEqual(await ledger(B, NEARBY), [{ used: 0, reset_at: null }]);

    // Nothing else was created or redefined.
    for (const sig of [
        'public.consume_free_action(uuid,text,integer)',
        'public.consume_free_scan(uuid)',
        'public.consume_solon_call(uuid)',
        'public.has_active_solon_grant(uuid)',
    ]) assert.equal((await q('select to_regprocedure($1) as f', [sig]))[0].f, null, sig);
    console.log('PASS free-tries migration smoke');
} finally {
    await db.close();
}
`;

describeDb('free tries migration (PGlite smoke)', () => {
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
                MIGRATION_PATH,
                STUB_SQL,
            },
        });
        if (res.status !== 0) {
            throw new Error(`smoke failed (exit ${res.status})\n${res.stdout}\n${res.stderr}`);
        }
        expect(res.stdout).toContain('PASS free-tries migration smoke');
    }, 120_000);
});
