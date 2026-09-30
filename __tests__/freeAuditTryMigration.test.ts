/**
 * Guards for the staged free-audit-try migration (20260929120000).
 * The SQL is applied by name through MCP, never from this repo, so the test
 * pins the contract gemini-proxy and the app code against: one lifetime
 * 'audit_free_lifetime' try through the existing consume_free_try /
 * refund_free_try pair (not redefined here) and a third get_free_tries column.
 * The text guards always run; the PGlite smoke at the bottom executes the
 * SQL (free_tries.sql first, then this file) when PGLITE_MODULE is set.
 */
import { spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';

const MIGRATION_PATH = join(__dirname, '../supabase/migrations/20260929120000_free_audit_try.sql');
const BASE_MIGRATION_PATH = join(__dirname, '../supabase/migrations/20260928224618_free_tries.sql');
const raw = readFileSync(MIGRATION_PATH, 'utf8');
// Executable SQL only: the header holds the runbook and rollback.
const sql = raw
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .toLowerCase();

function fnBody(name: string, keyword = 'create or replace function'): string {
    const start = sql.indexOf(`${keyword} public.${name}(`);
    expect(start).toBeGreaterThan(-1);
    const end = sql.indexOf('$$;', start);
    expect(end).toBeGreaterThan(start);
    return sql.slice(start, end);
}

function onlyGrants(fn: string): string[] {
    const escaped = fn.replace(/[()]/g, '\\$&');
    return sql.match(new RegExp(`grant execute on function public\\.${escaped} to ([^;]+);`, 'g')) ?? [];
}

describe('free audit try migration: free_try_cap', () => {
    it('gives one try for the nearby and audit lifetime actions and zero for anything else', () => {
        const cap = fnBody('free_try_cap');
        expect(cap).toMatch(/free_try_cap\(p_action text\)\s+returns integer\s+language sql\s+immutable\s+set search_path = ''/);
        expect(cap).toMatch(
            /select case p_action\s+when 'nearby_free_lifetime' then 1\s+when 'audit_free_lifetime' then 1\s+else 0\s+end\s*$/,
        );
        expect(cap).not.toContain('scan_free_lifetime');
        expect(cap).not.toContain("'chat'");
    });

    it('re-issues the exact revoke and grant lines', () => {
        expect(sql).toContain('revoke all on function public.free_try_cap(text) from public, anon;');
        expect(onlyGrants('free_try_cap(text)')).toEqual([
            'grant execute on function public.free_try_cap(text) to authenticated, service_role;',
        ]);
    });

    it('does not redefine consume/refund (they dispatch on free_try_cap) or touch the other meters', () => {
        for (const fn of [
            'consume_free_try', 'refund_free_try', 'consume_free_action', 'consume_free_scan', 'refund_free_scan',
            'free_scan_cap', 'consume_solon_call', 'has_active_solon_grant',
        ]) {
            expect(sql).not.toMatch(new RegExp(`create (?:or replace )?function public\\.${fn}\\(`));
        }
        expect(sql).not.toContain("'scan_free_lifetime'");
        expect(sql).not.toContain("'chat'");
        // free_try_cap is replaced in place, the three free_audit_results functions are new;
        // get_free_tries is dropped and created.
        expect(sql.match(/create or replace function /g)?.length).toBe(4);
        expect(sql.match(/\bdrop function\b/g)?.length).toBe(1);
        expect(sql).not.toMatch(/\bdrop table\b/);
    });
});

describe('free audit try migration: free_audit_results (review finding A)', () => {
    it('is one row per user, cascades with the auth user, and only knows pending and done', () => {
        const t = sql.slice(sql.indexOf('create table if not exists public.free_audit_results'), sql.indexOf(');', sql.indexOf('create table if not exists public.free_audit_results')));
        expect(t).toContain('user_id    uuid primary key references auth.users(id) on delete cascade');
        expect(t).toContain("status     text not null check (status in ('pending', 'done'))");
        expect(t).toContain('result     jsonb,');
        expect(t).toContain('created_at timestamptz not null default now()');
        expect(t).toContain('updated_at timestamptz not null default now()');
        // a done row always carries its result
        expect(t).toContain("check (status <> 'done' or result is not null)");
    });

    it('has RLS on, no policy, and no client grant: service_role only', () => {
        expect(sql).toContain('alter table public.free_audit_results enable row level security;');
        expect(sql).toContain('revoke all on table public.free_audit_results from public, anon, authenticated;');
        expect(sql).toContain('grant all on table public.free_audit_results to service_role;');
        expect(sql).not.toMatch(/create policy/);
        expect(sql).not.toMatch(/grant [^;]*on table public\.free_audit_results to [^;]*\b(authenticated|anon|public)\b/);
    });

    it.each([
        ['begin_free_audit(uuid, integer)'],
        ['finish_free_audit(uuid, jsonb)'],
        ['abort_free_audit(uuid)'],
    ])('%s is security definer with an empty search_path, service_role only', (sig) => {
        const name = sig.slice(0, sig.indexOf('('));
        const body = fnBody(name);
        expect(body).toMatch(/language plpgsql\s+security definer\s+set search_path = ''/);
        expect(sql).toContain(`revoke all on function public.${sig} from public, anon, authenticated;`);
        expect(onlyGrants(sig)).toEqual([`grant execute on function public.${sig} to service_role;`]);
    });

    it('begin spends the try in the SAME transaction that records the reservation, only when there is no row', () => {
        const body = fnBody('begin_free_audit');
        expect(body).toContain('for update');
        const consume = body.indexOf("public.consume_free_try(p_user_id, 'audit_free_lifetime')");
        const insert = body.indexOf("insert into public.free_audit_results (user_id, status)");
        expect(consume).toBeGreaterThan(body.indexOf('if found then'));
        expect(insert).toBeGreaterThan(consume);
        // a done or fresh pending row returns BEFORE any consume; a stale one is resumed without one
        expect(body.slice(0, consume).match(/consume_free_try/g)).toBeNull();
        expect(body.match(/consume_free_try/g)).toHaveLength(1);
        for (const outcome of ['replay', 'in_progress', 'resumed', 'used', 'started']) {
            expect(body).toContain(`'${outcome}'::text`);
        }
    });

    it('P3: finish returns the STORED result (jsonb), so a retry can never show different words than a replay', () => {
        expect(sql).toMatch(/create or replace function public\.finish_free_audit\(p_user_id uuid, p_result jsonb\)\s+returns jsonb/);
        const body = fnBody('finish_free_audit');
        // read AFTER the upsert and the ledger raise, from the done row only
        expect(body).toMatch(/select r\.result into v_stored\s+from public\.free_audit_results r\s+where r\.user_id = p_user_id\s+and r\.status = 'done';\s+return v_stored;/);
        expect(body.indexOf('select r.result into v_stored')).toBeGreaterThan(body.indexOf('greatest(fau.used, 1)'));
    });

    it('finish is idempotent: an already-done row is never overwritten', () => {
        const body = fnBody('finish_free_audit');
        expect(body).toContain('on conflict (user_id) do update');
        expect(body).toContain("where r.status <> 'done'");
    });

    it('finish also raises the ledger to used >= 1, idempotently (a stored audit is a spent try)', () => {
        const body = fnBody('finish_free_audit');
        expect(body).toContain("insert into public.free_action_usage as fau (user_id, action, used, reset_at)");
        expect(body).toContain("values (p_user_id, 'audit_free_lifetime', 1, null)");
        expect(body).toContain('on conflict (user_id, action) do update');
        expect(body).toContain('set used = greatest(fau.used, 1)');
        // after the row upsert, and after the null guard (nothing to store = nothing spent)
        expect(body.indexOf('greatest(fau.used, 1)')).toBeGreaterThan(body.indexOf("where r.status <> 'done'"));
        expect(body.indexOf('if p_user_id is null or p_result is null')).toBeLessThan(body.indexOf('free_action_usage'));
    });

    it('abort deletes only a pending row and refunds only when it deleted one', () => {
        const body = fnBody('abort_free_audit');
        expect(body).toContain("and r.status = 'pending'");
        expect(body.indexOf('if not found then')).toBeLessThan(body.indexOf("public.refund_free_try(p_user_id, 'audit_free_lifetime')"));
    });
});

describe('free audit try migration: get_free_tries', () => {
    it('drops the old two-column function before creating the three-column one', () => {
        const drop = sql.indexOf('drop function if exists public.get_free_tries();');
        const create = sql.indexOf('create function public.get_free_tries()');
        expect(drop).toBeGreaterThan(-1);
        expect(create).toBeGreaterThan(drop);
    });

    it('returns three columns, old ones first and unchanged', () => {
        const get = fnBody('get_free_tries', 'create function');
        expect(get).toContain(
            'returns table (nearby_remaining integer, statement_scan_remaining integer, audit_remaining integer)',
        );
        expect(get).toMatch(/language sql\s+stable\s+security definer\s+set search_path = ''/);
        expect(get).toContain('from (select auth.uid() as uid) me');
        expect(get).toContain('where me.uid is not null');
        expect(get).not.toMatch(/get_free_tries\(\s*p_/);
        expect(get).toContain("greatest(public.free_try_cap('nearby_free_lifetime') - coalesce(fau.used, 0), 0)");
        expect(get).toContain('greatest(1 - coalesce(pr.onboarding_scan_count, 0), 0)');
    });

    it('reads the audit try from its own ledger row and is 0 without a profile', () => {
        const get = fnBody('get_free_tries', 'create function');
        expect(get).toContain("greatest(public.free_try_cap('audit_free_lifetime') - coalesce(fau_audit.used, 0), 0)");
        expect(get).toMatch(
            /left join public\.free_action_usage fau_audit\s+on fau_audit\.user_id = me\.uid\s+and fau_audit\.action = 'audit_free_lifetime'/,
        );
        expect(get.match(/when pr\.id is null then 0/g)?.length).toBe(3);
    });

    it('still mirrors FREE_STATEMENT_SCANS in analyze-bank-statement/freeScan.ts', () => {
        const edge = readFileSync(
            join(__dirname, '../supabase/functions/analyze-bank-statement/freeScan.ts'),
            'utf8',
        );
        const m = edge.match(/export const FREE_STATEMENT_SCANS\s*=\s*(\d+)\s*;/);
        expect(m).not.toBeNull();
        const sqlCap = fnBody('get_free_tries', 'create function')
            .match(/greatest\((\d+) - coalesce\(pr\.onboarding_scan_count, 0\), 0\)/);
        expect(sqlCap).not.toBeNull();
        expect(Number(sqlCap![1])).toBe(Number(m![1]));
    });

    it('grants get_free_tries to authenticated and revokes it from anon and public, as before', () => {
        expect(sql).toContain('revoke all on function public.get_free_tries() from public, anon;');
        expect(onlyGrants('get_free_tries()')).toEqual([
            'grant execute on function public.get_free_tries() to authenticated;',
        ]);
    });
});

describe('free audit try migration: header', () => {
    it('is marked applied to prod on 2026-09-30, applied by name, with order, verification SQL and a rollback', () => {
        expect(raw).toMatch(/^-- APPLIED 2026-09-30 to prod/);
        expect(raw).not.toMatch(/STAGED/);
        expect(raw).not.toMatch(/NOT applied/);
        expect(raw).toContain('MCP apply_migration (name: free_audit_try)');
        expect(raw).toContain('never\n-- `supabase db push`');
        expect(raw).toContain('20260928224618_free_tries.sql');
        expect(raw).toContain('THIS migration, then deploy gemini-proxy');
        expect(raw).toContain('backward compatible');
        expect(raw).toContain('-- ── Verify after applying (read-only)');
        expect(raw).toContain("DELETE FROM public.free_action_usage WHERE action = 'audit_free_lifetime';");
        expect(raw).toContain('DROP FUNCTION IF EXISTS public.get_free_tries();');
    });

    it('documents the durable record: why, verify (RLS, grants, count) and rollback (functions, then table)', () => {
        expect(raw).toContain('3. public.free_audit_results: a DURABLE server record');
        expect(raw).toContain('select count(*) from public.free_audit_results;');
        expect(raw).toContain('relrowsecurity = true');
        expect(raw).toContain("'begin_free_audit','finish_free_audit','abort_free_audit'");
        const dropFns = raw.indexOf('DROP FUNCTION IF EXISTS public.abort_free_audit(uuid);');
        const dropTable = raw.indexOf('DROP TABLE IF EXISTS public.free_audit_results;');
        expect(dropFns).toBeGreaterThan(-1);
        expect(dropTable).toBeGreaterThan(dropFns);
        expect(raw).toContain('answers 503 quota_check_unavailable');
    });

    it('makes the executed PGlite smoke a pre-apply step that cannot pass on a skip', () => {
        const pre = raw.indexOf('-- ── Before applying: execute this file in PGlite');
        expect(pre).toBeGreaterThan(-1);
        expect(pre).toBeLessThan(raw.indexOf('-- ── Verify after applying'));
        expect(raw).toContain('--   REQUIRE_SQL_SMOKE=1 \\');
        expect(raw).toContain('npx jest __tests__/freeAuditTryMigration.test.ts');
    });
});

/**
 * Executes free_tries.sql and then this migration in PGlite (synthetic
 * Postgres, never Supabase). PGlite is not a dependency; this runs when
 * PGLITE_MODULE points at an install:
 *   npm install --prefix <scratch> --ignore-scripts @electric-sql/pglite
 *   PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js \
 *     npx jest __tests__/freeAuditTryMigration.test.ts
 * It runs in a child node process because PGlite is ESM + WASM. A plain
 * `npx jest` skips it; REQUIRE_SQL_SMOKE=1 makes a missing PGLITE_MODULE a
 * FAILURE instead of a skip.
 */
const PGLITE_MODULE = process.env.PGLITE_MODULE;
const SQL_SMOKE_REQUIRED = process.env.REQUIRE_SQL_SMOKE === '1';
const describeDb = PGLITE_MODULE || SQL_SMOKE_REQUIRED ? describe : describe.skip;

// Mirrors the live shapes both migrations touch.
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

const SMOKE = `
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { PGlite } = await import(process.env.PGLITE_URL);
const db = new PGlite();
const A = '00000000-0000-4000-8000-00000000000a'; // profile, spends the audit try
const B = '00000000-0000-4000-8000-00000000000b'; // profile, fresh
const C = '00000000-0000-4000-8000-00000000000c'; // auth user with NO profiles row
const AUDIT = 'audit_free_lifetime';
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
    await db.exec(readFileSync(process.env.BASE_MIGRATION_PATH, 'utf8'));
    for (const id of [A, B, C]) await db.query('insert into auth.users(id) values ($1)', [id]);
    for (const id of [A, B]) await db.query('insert into public.profiles(id) values ($1)', [id]);

    // Before the new migration the audit action has no cap: fail closed.
    assert.deepEqual(await consume(A, AUDIT), { allowed: false, used_count: 0, cap_count: 0 });
    assert.deepEqual(await ledger(A, AUDIT), []);

    await db.exec(readFileSync(process.env.MIGRATION_PATH, 'utf8'));

    // ── free_try_cap ───────────────────────────────────────────────────────
    assert.deepEqual(
        await q("select public.free_try_cap('audit_free_lifetime') as a, public.free_try_cap('nearby_free_lifetime') as n, public.free_try_cap('scan_free_lifetime') as s, public.free_try_cap('chat') as c, public.free_try_cap('ai_insights') as i, public.free_try_cap(null) as z"),
        [{ a: 1, n: 1, s: 0, c: 0, i: 0, z: 0 }],
    );

    // ── consume / refund on the audit action ───────────────────────────────
    assert.deepEqual(await consume(A, AUDIT), { allowed: true, used_count: 1, cap_count: 1 });
    assert.deepEqual(await consume(A, AUDIT), { allowed: false, used_count: 1, cap_count: 1 });
    assert.deepEqual(await ledger(A, AUDIT), [{ used: 1, reset_at: null }]);
    assert.deepEqual(await consume(C, AUDIT), { allowed: false, used_count: 0, cap_count: 1 }); // no profile
    assert.deepEqual(await ledger(C, AUDIT), []);
    assert.deepEqual(await consume(null, AUDIT), { allowed: false, used_count: 0, cap_count: 1 });

    // The audit try and the nearby try are independent ledger rows.
    assert.deepEqual(await consume(A, NEARBY), { allowed: true, used_count: 1, cap_count: 1 });
    await refund(A, NEARBY);
    assert.deepEqual(await ledger(A, NEARBY), [{ used: 0, reset_at: null }]);
    assert.deepEqual(await ledger(A, AUDIT), [{ used: 1, reset_at: null }]);

    // Refund restores the audit try, never below zero, no-op without a row.
    await refund(A, AUDIT);
    assert.deepEqual(await ledger(A, AUDIT), [{ used: 0, reset_at: null }]);
    await refund(A, AUDIT);
    assert.deepEqual(await ledger(A, AUDIT), [{ used: 0, reset_at: null }]);
    await refund(B, AUDIT);
    assert.deepEqual(await ledger(B, AUDIT), []);
    assert.deepEqual(await consume(A, AUDIT), { allowed: true, used_count: 1, cap_count: 1 });

    // Still cannot spend or refund what this path does not own.
    for (const action of ['scan_free_lifetime', 'chat', 'ai_insights']) {
        assert.deepEqual(await consume(A, action), { allowed: false, used_count: 0, cap_count: 0 }, action);
    }
    await db.query("insert into public.free_action_usage(user_id, action, used, reset_at) values ($1, 'scan_free_lifetime', 1, null)", [A]);
    await refund(A, 'scan_free_lifetime');
    assert.deepEqual(await ledger(A, 'scan_free_lifetime'), [{ used: 1, reset_at: null }]);

    // ── get_free_tries: three named columns ────────────────────────────────
    await db.exec('set role authenticated');
    assert.deepEqual(await triesAs(B), [{ nearby_remaining: 1, statement_scan_remaining: 1, audit_remaining: 1 }]); // fresh
    assert.deepEqual(await triesAs(A), [{ nearby_remaining: 1, statement_scan_remaining: 1, audit_remaining: 0 }]); // audit spent
    assert.deepEqual(await triesAs(C), [{ nearby_remaining: 0, statement_scan_remaining: 0, audit_remaining: 0 }]); // no profile
    assert.deepEqual(await triesAs(null), []);                                                                        // signed out
    assert.deepEqual(
        Object.keys((await triesAs(B))[0]),
        ['nearby_remaining', 'statement_scan_remaining', 'audit_remaining'],
    );
    for (const text of [
        "select * from public.consume_free_try(null, 'audit_free_lifetime')",
        "select public.refund_free_try(null, 'audit_free_lifetime')",
    ]) await assert.rejects(q(text), denied, text);
    await db.exec('reset role');

    await db.query('update public.profiles set onboarding_scan_count = 3 where id = $1', [B]);
    await db.exec('set role authenticated');
    assert.deepEqual(await triesAs(B), [{ nearby_remaining: 1, statement_scan_remaining: 0, audit_remaining: 1 }]); // old column semantics kept
    await db.exec('reset role');

    // anon can call none of them.
    await db.exec('set role anon');
    for (const text of [
        "select * from public.consume_free_try(null, 'audit_free_lifetime')",
        "select public.refund_free_try(null, 'audit_free_lifetime')",
        'select * from public.get_free_tries()',
        "select public.free_try_cap('audit_free_lifetime')",
    ]) await assert.rejects(q(text), denied, text);
    await db.exec('reset role');

    // service_role (the edge function) can consume and refund the audit try.
    await db.exec('set role service_role');
    assert.deepEqual(await consume(B, AUDIT), { allowed: true, used_count: 1, cap_count: 1 });
    await refund(B, AUDIT);
    await db.exec('reset role');
    assert.deepEqual(await ledger(B, AUDIT), [{ used: 0, reset_at: null }]);

    // Exactly one get_free_tries overload survived the drop + create.
    assert.equal((await q("select count(*)::int as n from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'get_free_tries'"))[0].n, 1);

    // ── free_audit_results: the durable record (review finding A) ───────────
    const D = '00000000-0000-4000-8000-00000000000d'; // profile, the failure -> refund -> retry path
    const E = '00000000-0000-4000-8000-00000000000e'; // profile, cascade
    for (const id of [D, E]) await db.query('insert into auth.users(id) values ($1)', [id]);
    for (const id of [D, E]) await db.query('insert into public.profiles(id) values ($1)', [id]);
    const begin = async (id, stale) => (await q('select * from public.begin_free_audit($1::uuid, $2::int)', [id, stale ?? 180]))[0];
    const finish = (id, result) => q('select public.finish_free_audit($1::uuid, $2::jsonb)', [id, result === null ? null : JSON.stringify(result)]);
    const abort = async (id) => (await q('select public.abort_free_audit($1::uuid) as refunded', [id]))[0].refunded;
    const rowOf = (id) => q('select status, result from public.free_audit_results where user_id = $1', [id]);
    const audit1 = { score: 62, grade: 'Steady', headline: 'Food leads', insights: [{ id: 'insight_1', title: 'Food', summary: 'x' }] };

    // Spent before this table existed (legacy / manual), never recorded: 402 material, nothing created.
    assert.deepEqual(await ledger(A, AUDIT), [{ used: 1, reset_at: null }]);
    assert.deepEqual(await begin(A), { outcome: 'used', audit_result: null });
    assert.deepEqual(await rowOf(A), []);
    assert.deepEqual(await ledger(A, AUDIT), [{ used: 1, reset_at: null }]);

    // No profile / no user id: fail closed, no row.
    assert.deepEqual(await begin(C), { outcome: 'used', audit_result: null });
    assert.deepEqual(await begin(null), { outcome: 'used', audit_result: null });
    assert.deepEqual(await rowOf(C), []);
    assert.deepEqual(await ledger(C, AUDIT), []);

    // First request: spends the try AND records the reservation together.
    await refund(B, AUDIT); // B's ledger is 0 here
    assert.deepEqual(await ledger(B, AUDIT), [{ used: 0, reset_at: null }]);
    assert.deepEqual(await begin(B), { outcome: 'started', audit_result: null });
    assert.deepEqual(await ledger(B, AUDIT), [{ used: 1, reset_at: null }]);
    assert.deepEqual(await rowOf(B), [{ status: 'pending', result: null }]);
    // A second request while it is fresh: in progress, never a second spend.
    assert.deepEqual(await begin(B), { outcome: 'in_progress', audit_result: null });
    assert.deepEqual(await ledger(B, AUDIT), [{ used: 1, reset_at: null }]);

    // The request died: after the stale window the next one resumes it WITHOUT spending again.
    await db.query("update public.free_audit_results set updated_at = now() - interval '10 minutes' where user_id = $1", [B]);
    assert.deepEqual(await begin(B, 180), { outcome: 'resumed', audit_result: null });
    assert.deepEqual(await ledger(B, AUDIT), [{ used: 1, reset_at: null }]);
    assert.equal((await q("select (updated_at > now() - interval '1 minute') as fresh from public.free_audit_results where user_id = $1", [B]))[0].fresh, true);
    assert.deepEqual(await begin(B, 180), { outcome: 'in_progress', audit_result: null }); // taken over: fresh again

    // Success stores the validated reply; every later request replays it and never spends.
    // updated_at is the COMPLETION time (the replay returns it as free_audit_saved_at): the
    // pending -> done transition stamps it, so a slow generation is dated when it finished.
    await db.query("update public.free_audit_results set updated_at = now() - interval '1 hour' where user_id = $1", [B]);
    const different = { score: 1, grade: 'Other', headline: 'Different', insights: [] };
    // finish RETURNS the stored result: on the pending -> done transition that is the reply just written.
    assert.deepEqual(await finish(B, audit1), [{ finish_free_audit: audit1 }]);
    assert.deepEqual(await rowOf(B), [{ status: 'done', result: audit1 }]);
    assert.equal((await q("select (updated_at > now() - interval '1 minute') as fresh from public.free_audit_results where user_id = $1", [B]))[0].fresh, true);
    // ...and a later retry of finish (or any replay) never moves it, so the date a restored audit shows is stable.
    await db.query("update public.free_audit_results set updated_at = now() - interval '2 days' where user_id = $1", [B]);
    // ...and on an already-done row it returns the FIRST audit, not the caller's words (what a replay shows).
    assert.deepEqual(await finish(B, different), [{ finish_free_audit: audit1 }]);
    await begin(B);
    assert.equal((await q("select (updated_at < now() - interval '1 day') as unmoved from public.free_audit_results where user_id = $1", [B]))[0].unmoved, true);
    // finish is IDEMPOTENT: re-calling it on a done row (the edge function retries after
    // an ambiguous failure) is a no-op success; the first stored audit is kept, even
    // if the retry carries a different reply.
    assert.deepEqual(await finish(B, audit1), [{ finish_free_audit: audit1 }]);
    assert.deepEqual(await finish(B, different), [{ finish_free_audit: audit1 }]);
    assert.deepEqual(await rowOf(B), [{ status: 'done', result: audit1 }]);
    assert.deepEqual(await begin(B), { outcome: 'replay', audit_result: audit1 });
    assert.deepEqual(await begin(B), { outcome: 'replay', audit_result: audit1 });
    assert.deepEqual(await ledger(B, AUDIT), [{ used: 1, reset_at: null }]);
    // A stored audit is never aborted or refunded, even by a late failure path.
    assert.equal(await abort(B), false);
    assert.deepEqual(await rowOf(B), [{ status: 'done', result: audit1 }]);
    assert.deepEqual(await ledger(B, AUDIT), [{ used: 1, reset_at: null }]);
    // ...and a replay works even after the ledger row is gone or reset (the record is the source of truth).
    await db.query('update public.free_action_usage set used = 0 where user_id = $1 and action = $2', [B, AUDIT]);
    assert.deepEqual(await begin(B), { outcome: 'replay', audit_result: audit1 });
    await db.query('update public.free_action_usage set used = 1 where user_id = $1 and action = $2', [B, AUDIT]);

    // Failure path: abort deletes the reservation and hands the try back, once.
    assert.deepEqual(await begin(D), { outcome: 'started', audit_result: null });
    assert.deepEqual(await ledger(D, AUDIT), [{ used: 1, reset_at: null }]);
    assert.equal(await abort(D), true);
    assert.deepEqual(await rowOf(D), []);
    assert.deepEqual(await ledger(D, AUDIT), [{ used: 0, reset_at: null }]);
    assert.equal(await abort(D), false);                       // no double refund
    assert.deepEqual(await ledger(D, AUDIT), [{ used: 0, reset_at: null }]);
    assert.equal(await abort(null), false);
    // ...so the retry starts clean and can succeed.
    assert.deepEqual(await begin(D), { outcome: 'started', audit_result: null });
    await finish(D, audit1);
    assert.deepEqual(await begin(D), { outcome: 'replay', audit_result: audit1 });

    // The begin/stale-takeover/abort/finish hole: a stored audit must never coexist with a refunded try.
    // G: request 1 begins (spends), goes stale; request 2 resumes it and aborts (row deleted, try refunded);
    // request 1's slow finish then writes a FRESH done row. The ledger must read used = 1, and no second begin may spend.
    const G = '00000000-0000-4000-8000-00000000000f';
    await db.query('insert into auth.users(id) values ($1)', [G]);
    await db.query('insert into public.profiles(id) values ($1)', [G]);
    assert.deepEqual(await begin(G), { outcome: 'started', audit_result: null });
    await db.query("update public.free_audit_results set updated_at = now() - interval '10 minutes' where user_id = $1", [G]);
    assert.deepEqual(await begin(G, 180), { outcome: 'resumed', audit_result: null });
    assert.equal(await abort(G), true);
    assert.deepEqual(await rowOf(G), []);
    assert.deepEqual(await ledger(G, AUDIT), [{ used: 0, reset_at: null }]);
    await finish(G, audit1);                                              // request 1's late finish: a fresh done row
    assert.deepEqual(await rowOf(G), [{ status: 'done', result: audit1 }]);
    assert.deepEqual(await ledger(G, AUDIT), [{ used: 1, reset_at: null }]);   // healed: the stored audit is a spent try
    assert.deepEqual(await begin(G), { outcome: 'replay', audit_result: audit1 });
    assert.deepEqual(await ledger(G, AUDIT), [{ used: 1, reset_at: null }]);
    // a direct finish with NO prior row and NO ledger row (H) creates both, and never lowers a higher count
    const H = '00000000-0000-4000-8000-000000000010';
    await db.query('insert into auth.users(id) values ($1)', [H]);
    await db.query('insert into public.profiles(id) values ($1)', [H]);
    assert.deepEqual(await ledger(H, AUDIT), []);
    await finish(H, audit1);
    assert.deepEqual(await rowOf(H), [{ status: 'done', result: audit1 }]);
    assert.deepEqual(await ledger(H, AUDIT), [{ used: 1, reset_at: null }]);
    assert.deepEqual(await begin(H), { outcome: 'replay', audit_result: audit1 });
    await db.query('update public.free_action_usage set used = 5 where user_id = $1 and action = $2', [H, AUDIT]);
    await finish(H, audit1);                                              // idempotent: greatest(), never lowers
    assert.deepEqual(await ledger(H, AUDIT), [{ used: 5, reset_at: null }]);
    // and the normal path is unchanged: pending -> done leaves the ledger at exactly 1
    const I = '00000000-0000-4000-8000-000000000011';
    await db.query('insert into auth.users(id) values ($1)', [I]);
    await db.query('insert into public.profiles(id) values ($1)', [I]);
    assert.deepEqual(await begin(I), { outcome: 'started', audit_result: null });
    await finish(I, audit1);
    assert.deepEqual(await ledger(I, AUDIT), [{ used: 1, reset_at: null }]);

    // finish with nothing to store is a no-op; the table rejects a bad status or a done row without a result.
    assert.deepEqual(await finish(E, null), [{ finish_free_audit: null }]);
    assert.deepEqual(await finish(null, audit1), [{ finish_free_audit: null }]);
    assert.deepEqual(await rowOf(E), []);
    await assert.rejects(db.query("insert into public.free_audit_results(user_id, status) values ($1, 'bogus')", [E]), /check constraint/);
    await assert.rejects(db.query("insert into public.free_audit_results(user_id, status) values ($1, 'done')", [E]), /check constraint/);
    await assert.rejects(db.query("insert into public.free_audit_results(user_id, status, result) values ($1, 'pending', null), ($1, 'pending', null)", [E]), /duplicate key|unique/);

    // ── RLS on, no policy, no client grant ─────────────────────────────────
    assert.deepEqual(
        await q("select c.relrowsecurity, (select count(*)::int from pg_policies p where p.schemaname = 'public' and p.tablename = 'free_audit_results') as policies from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'free_audit_results'"),
        [{ relrowsecurity: true, policies: 0 }],
    );
    const deniedTable = /permission denied for table free_audit_results/;
    for (const role of ['authenticated', 'anon']) {
        await db.exec('set role ' + role);
        for (const text of [
            'select * from public.free_audit_results',
            "insert into public.free_audit_results(user_id, status) values ('" + E + "', 'pending')",
            "update public.free_audit_results set status = 'pending' where user_id = '" + B + "'",
            "delete from public.free_audit_results where user_id = '" + B + "'",
        ]) await assert.rejects(q(text), deniedTable, role + ': ' + text);
        for (const text of [
            "select * from public.begin_free_audit('" + B + "'::uuid, 180)",
            "select public.finish_free_audit('" + B + "'::uuid, '{}'::jsonb)",
            "select public.abort_free_audit('" + B + "'::uuid)",
        ]) await assert.rejects(q(text), denied, role + ': ' + text);
        await db.exec('reset role');
    }
    // service_role (the edge function) can use the table and all three functions.
    await db.exec('set role service_role');
    assert.equal((await q('select count(*)::int as n from public.free_audit_results'))[0].n, 5); // B, D, G, H and I
    assert.deepEqual(await begin(B), { outcome: 'replay', audit_result: audit1 });
    assert.deepEqual(await begin(E), { outcome: 'started', audit_result: null });
    assert.equal(await abort(E), true);
    await db.exec('reset role');
    assert.deepEqual(await ledger(E, AUDIT), [{ used: 0, reset_at: null }]);

    // The record goes with the auth user (on delete cascade).
    await db.query('delete from public.profiles where id = $1', [D]);
    await db.query('delete from auth.users where id = $1', [D]);
    assert.deepEqual(await rowOf(D), []);
    assert.deepEqual(await ledger(D, AUDIT), []);

    console.log('PASS free-audit-try migration smoke');
} finally {
    await db.close();
}
`;

describeDb('free audit try migration (PGlite smoke)', () => {
    it('executes on top of free_tries.sql and behaves as specified', () => {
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
                BASE_MIGRATION_PATH,
                STUB_SQL,
            },
        });
        if (res.status !== 0) {
            throw new Error(`smoke failed (exit ${res.status})\n${res.stdout}\n${res.stderr}`);
        }
        expect(res.stdout).toContain('PASS free-audit-try migration smoke');
    }, 120_000);
});
