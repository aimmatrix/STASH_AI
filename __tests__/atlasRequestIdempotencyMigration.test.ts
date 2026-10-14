/**
 * Guards + PGlite smoke for 20261014204055_atlas_request_idempotency.sql.
 * The SQL is applied by name through MCP, never from this repo. Text guards
 * always run; the PGlite smoke executes the SQL when PGLITE_MODULE is set
 * (REQUIRE_SQL_SMOKE=1 turns a missing module into a failure, not a skip):
 *   npm install --prefix <scratch> --ignore-scripts @electric-sql/pglite
 *   REQUIRE_SQL_SMOKE=1 PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js \
 *     npx jest __tests__/atlasRequestIdempotencyMigration.test.ts
 * PGlite is a single connection, so truly simultaneous callers cannot be run;
 * the race is covered by the lock-order text guard (profile row locked FIRST,
 * `for update`) plus sequential correctness.
 */
import { spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';

const MIGRATION = join(__dirname, '../supabase/migrations/20261014204055_atlas_request_idempotency.sql');
const raw = readFileSync(MIGRATION, 'utf8');
const sql = raw
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .toLowerCase();

function fnBody(name: string): string {
    const start = sql.indexOf(`create or replace function public.${name}(`);
    expect(start).toBeGreaterThan(-1);
    const end = sql.indexOf('\n$$;', start);
    expect(end).toBeGreaterThan(start);
    return sql.slice(start, end);
}

describe('atlas request idempotency migration (text guards)', () => {
    it('is additive: never redefines the live quota functions', () => {
        expect(sql).not.toContain('function public.consume_atlas_message(');
        expect(sql).not.toContain('function public.refund_atlas_message(');
        expect(sql).not.toContain('alter table public.profiles');
        expect(sql).not.toMatch(/drop (table|function) (?!if exists public\.(atlas_message_requests|consume_atlas_message_request|refund_atlas_message_request))/);
    });

    it('reuses consume_atlas_message for the actual charge (one source of truth for the 5 / 24 h window)', () => {
        const c = fnBody('consume_atlas_message_request');
        expect(c).toContain('public.consume_atlas_message(p_user_id)');
        expect(c).toContain('returns table (outcome text, allowed boolean, used integer, msg_limit integer, reset_at timestamptz)');
        for (const outcome of ['charged', 'replay', 'conflict', 'expired', 'exhausted', 'unmetered', 'denied']) {
            expect(c).toContain(`'${outcome}'::text`);
        }
    });

    it('locks the profile row before the request row (same order as the refund)', () => {
        const c = fnBody('consume_atlas_message_request');
        const profileLock = c.indexOf('from public.profiles pr where pr.id = p_user_id for update');
        const reqLock = c.indexOf('from public.atlas_message_requests r');
        expect(profileLock).toBeGreaterThan(-1);
        expect(reqLock).toBeGreaterThan(profileLock);
        expect(c.slice(reqLock)).toContain('for update');
        const r = fnBody('refund_atlas_message_request');
        expect(r.indexOf('for update')).toBeGreaterThan(-1);
        expect(r.indexOf('for update')).toBeLessThan(r.indexOf("set status = 'refunded'"));
    });

    it('bounds the replay window (15 minutes) and budget, and hashes conflicts', () => {
        const c = fnBody('consume_atlas_message_request');
        expect(c).toContain("v_created > now() - interval '15 minutes' and v_replays < 5");
        expect(c).toContain('v_hash <> p_payload_hash');
    });

    it('never stores a ledger row for Pro, a missing profile or an exhausted quota', () => {
        const c = fnBody('consume_atlas_message_request');
        expect(c).toContain('v_limit > 1000');
        expect(c.indexOf("'exhausted'::text")).toBeLessThan(c.indexOf('insert into public.atlas_message_requests'));
        expect(c.indexOf("'unmetered'::text, true, coalesce(v_used, 0)")).toBeLessThan(c.indexOf('insert into public.atlas_message_requests'));
    });

    it('refunds exactly once: only a charged row flips, and the legacy refund runs in the same function', () => {
        const r = fnBody('refund_atlas_message_request');
        expect(r).toMatch(/set status = 'refunded'[\s\S]*and r\.status = 'charged';\s+if found then\s+[\s\S]*perform public\.refund_atlas_message\(p_user_id\);\s+return 'refunded';/);
    });

    it('grants the functions to service_role only; no anon / authenticated / PUBLIC', () => {
        for (const fn of ['consume_atlas_message_request(uuid, uuid, text)', 'refund_atlas_message_request(uuid, uuid)']) {
            expect(sql).toContain(`revoke all on function public.${fn} from public, anon, authenticated;`);
            expect(sql).toContain(`grant execute on function public.${fn} to service_role;`);
        }
        expect(sql).not.toMatch(/grant [^;]*\bto [^;]*\b(anon|authenticated)\b/);
    });

    it('creates a service-only table with RLS and no policies', () => {
        expect(sql).toContain('alter table public.atlas_message_requests enable row level security;');
        expect(sql).toContain('revoke all on table public.atlas_message_requests from public, anon, authenticated;');
        expect(sql).toContain('grant select, insert, update, delete on table public.atlas_message_requests to service_role;');
        expect(sql).not.toContain('create policy');
        expect(sql).toContain("check (status in ('charged', 'refunded'))");
        expect(sql).toContain('primary key (user_id, request_id)');
        expect(sql).toContain('references auth.users(id) on delete cascade');
    });

    it('every function pins its search_path', () => {
        for (const fn of ['consume_atlas_message_request', 'refund_atlas_message_request']) {
            expect(fnBody(fn)).toMatch(/security definer\s+set search_path = public/);
        }
    });

    it('documents order, smoke command, verify and rollback', () => {
        expect(raw).toMatch(/^-- APPLIED 2026-10-14 as version 20261014204055/);
        expect(raw).toContain('apply_migration');
        expect(raw).toContain('never `supabase db push`');
        expect(raw).toContain('apply this migration FIRST, then deploy gemini-proxy');
        expect(raw).toContain('REQUIRE_SQL_SMOKE=1');
        expect(raw).toContain('Verify after applying');
        expect(raw).toContain('-- ── Rollback');
        expect(raw).toContain('drop function if exists public.consume_atlas_message_request(uuid, uuid, text);');
    });
});

const PGLITE_MODULE = process.env.PGLITE_MODULE;
const SQL_SMOKE_REQUIRED = process.env.REQUIRE_SQL_SMOKE === '1';
const describeDb = PGLITE_MODULE || SQL_SMOKE_REQUIRED ? describe : describe.skip;

// The live shapes the migration touches. consume_atlas_message and
// refund_atlas_message are copied VERBATIM from the live database
// (pg_get_functiondef, 2026-10-14); the migration never redefines them.
const STUB_SQL = `
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, is_anonymous boolean not null default false);
    create table public.profiles(
        id uuid primary key references auth.users(id),
        is_pro boolean default false,
        atlas_messages_this_month integer default 0,
        atlas_messages_reset_at timestamptz);

    CREATE OR REPLACE FUNCTION public.consume_atlas_message(p_user_id uuid)
     RETURNS TABLE(allowed boolean, used integer, msg_limit integer, reset_at timestamp with time zone)
     LANGUAGE plpgsql
     SECURITY DEFINER
     SET search_path TO 'public'
    AS $function$
    DECLARE
        v_is_pro boolean;
        v_count  integer;
        v_reset  timestamptz;
        v_now    timestamptz := now();
        v_limit  constant integer  := 5;
        v_window constant interval := interval '24 hours';
    BEGIN
        IF p_user_id IS NULL THEN
            RETURN QUERY SELECT true, 0, v_limit, NULL::timestamptz;
            RETURN;
        END IF;
        SELECT COALESCE(is_pro, false),
               COALESCE(atlas_messages_this_month, 0),
               atlas_messages_reset_at
          INTO v_is_pro, v_count, v_reset
        FROM profiles
        WHERE id = p_user_id
        FOR UPDATE;
        IF NOT FOUND THEN
            RETURN QUERY SELECT true, 0, v_limit, NULL::timestamptz;
            RETURN;
        END IF;
        IF v_is_pro THEN
            RETURN QUERY SELECT true, 0, 2147483647, NULL::timestamptz;
            RETURN;
        END IF;
        IF v_reset IS NULL OR v_now >= v_reset THEN
            UPDATE profiles
            SET atlas_messages_this_month = 1,
                atlas_messages_reset_at   = v_now + v_window
            WHERE id = p_user_id;
            RETURN QUERY SELECT true, 1, v_limit, v_now + v_window;
            RETURN;
        END IF;
        IF v_count >= v_limit THEN
            RETURN QUERY SELECT false, v_count, v_limit, v_reset;
            RETURN;
        END IF;
        UPDATE profiles
        SET atlas_messages_this_month = v_count + 1
        WHERE id = p_user_id;
        RETURN QUERY SELECT true, v_count + 1, v_limit, v_reset;
    END;
    $function$;
    revoke all on function public.consume_atlas_message(uuid) from public, anon, authenticated;
    grant execute on function public.consume_atlas_message(uuid) to service_role;

    CREATE OR REPLACE FUNCTION public.refund_atlas_message(p_user_id uuid)
     RETURNS TABLE(refunded boolean, used integer)
     LANGUAGE plpgsql
     SECURITY DEFINER
     SET search_path TO 'public'
    AS $function$
    declare
        v_count integer;
        v_reset timestamptz;
    begin
        if p_user_id is null then
            return query select false, 0; return;
        end if;
        select coalesce(atlas_messages_this_month, 0), atlas_messages_reset_at
          into v_count, v_reset
          from profiles where id = p_user_id for update;
        if not found or v_count <= 0 or v_reset is null or now() >= v_reset then
            return query select false, coalesce(v_count, 0); return;
        end if;
        update profiles set atlas_messages_this_month = v_count - 1 where id = p_user_id;
        return query select true, v_count - 1;
    end;
    $function$;
    revoke all on function public.refund_atlas_message(uuid) from public, anon, authenticated;
    grant execute on function public.refund_atlas_message(uuid) to service_role;
`;

const SMOKE = `
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { PGlite } = await import(process.env.PGLITE_URL);
const db = new PGlite();
const id = (n) => '00000000-0000-4000-8000-0000000000' + String(n).padStart(2, '0');
const rid = (n) => '22222222-2222-4222-8222-0000000000' + String(n).padStart(2, '0');
const q = async (text, params) => (await db.query(text, params)).rows.map((r) => ({ ...r }));
const consume = async (u, r, h = 'h1') => (await q('select * from public.consume_atlas_message_request($1::uuid,$2::uuid,$3)', [u, r, h]))[0];
const refund = async (u, r) => (await q('select public.refund_atlas_message_request($1::uuid,$2::uuid) as s', [u, r]))[0].s;
const legacy = async (u) => (await q('select * from public.consume_atlas_message($1::uuid)', [u]))[0];
const legacyRefund = async (u) => (await q('select * from public.refund_atlas_message($1::uuid)', [u]))[0];
const counter = async (u) => (await q('select atlas_messages_this_month as c from public.profiles where id=$1', [u]))[0].c;
const rows = async (u) => q('select request_id, status, replays from public.atlas_message_requests where user_id=$1 order by request_id', [u]);
const backdate = (u, r, mins) => db.query("update public.atlas_message_requests set created_at = now() - make_interval(mins => $3) where user_id=$1 and request_id=$2", [u, r, mins]);
const as = async (role) => { await db.exec('reset role'); if (role) await db.exec('set role ' + role); };
const denied = /permission denied for (function|table)/;
try {
    await db.exec(process.env.STUB_SQL);
    await db.exec(readFileSync(process.env.MIGRATION_PATH, 'utf8'));
    // ids: 1 free A, 2 free B (expiry/budget), 3 free C (exhausted), 4 Pro, 5 no profile, 6 legacy, 7 window rollover, 8 refund-retry
    for (const n of [1,2,3,4,5,6,7,8]) await db.query('insert into auth.users(id) values ($1)', [id(n)]);
    for (const n of [1,2,3,4,6,7,8]) await db.query('insert into public.profiles(id, is_pro) values ($1, $2)', [id(n), n === 4]);

    // 1. First send is charged: the live counter moves by exactly one, the answer has the live shape.
    let r = await consume(id(1), rid(1), 'h1');
    assert.equal(r.outcome, 'charged');
    assert.equal(r.allowed, true); assert.equal(r.used, 1); assert.equal(r.msg_limit, 5);
    assert.ok(r.reset_at);
    assert.equal(await counter(id(1)), 1);
    assert.deepEqual(await rows(id(1)), [{ request_id: rid(1), status: 'charged', replays: 0 }]);

    // 2. Tap-to-retry of the same message (same id + hash): replay, NOT charged.
    r = await consume(id(1), rid(1), 'h1');
    assert.equal(r.outcome, 'replay'); assert.equal(r.allowed, true); assert.equal(r.used, 1);
    assert.equal(await counter(id(1)), 1);
    r = await consume(id(1), rid(1), 'h1');
    assert.equal(r.outcome, 'replay');
    assert.equal(await counter(id(1)), 1);
    assert.deepEqual(await rows(id(1)), [{ request_id: rid(1), status: 'charged', replays: 2 }]);

    // 3. A different message under the same id is a conflict and charges nothing.
    r = await consume(id(1), rid(1), 'h-other');
    assert.equal(r.outcome, 'conflict'); assert.equal(r.allowed, false);
    assert.equal(await counter(id(1)), 1);

    // 4. A new id for a new message charges a new slot.
    r = await consume(id(1), rid(2), 'h2');
    assert.equal(r.outcome, 'charged'); assert.equal(r.used, 2);
    assert.equal(await counter(id(1)), 2);

    // 5. Refund exactly once: the row flips and the live counter drops once.
    assert.equal(await refund(id(1), rid(2)), 'refunded');
    assert.equal(await counter(id(1)), 1);
    assert.equal(await refund(id(1), rid(2)), 'refunded');   // already refunded: status echo
    assert.equal(await counter(id(1)), 1);                   // ...and nothing handed back twice
    assert.equal(await refund(id(1), rid(99)), 'missing');
    assert.equal(await counter(id(1)), 1);
    assert.deepEqual((await rows(id(1))).map((x) => x.status), ['charged', 'refunded']);

    // 6. A refunded request retried with the SAME id and message is a new charge attempt on that row.
    r = await consume(id(1), rid(2), 'h2');
    assert.equal(r.outcome, 'charged'); assert.equal(r.used, 2);
    assert.equal(await counter(id(1)), 2);
    assert.deepEqual(await rows(id(1)), [
        { request_id: rid(1), status: 'charged', replays: 2 },
        { request_id: rid(2), status: 'charged', replays: 0 },   // reset by the new charge attempt
    ]);
    // ...and a refunded id with a DIFFERENT message is a conflict, not a charge.
    assert.equal(await refund(id(1), rid(2)), 'refunded');
    assert.equal((await consume(id(1), rid(2), 'h-different')).outcome, 'conflict');
    assert.equal(await counter(id(1)), 1);

    // 7. Expired window: same id + message past 15 minutes is never charged again;
    //    only a NEW id charges a new slot.
    assert.equal((await consume(id(2), rid(10), 'h1')).outcome, 'charged');
    assert.equal(await counter(id(2)), 1);
    await backdate(id(2), rid(10), 20);
    r = await consume(id(2), rid(10), 'h1');
    assert.equal(r.outcome, 'expired'); assert.equal(r.allowed, false);
    assert.equal(await counter(id(2)), 1);
    r = await consume(id(2), rid(11), 'h1');
    assert.equal(r.outcome, 'charged'); assert.equal(r.used, 2);
    assert.equal(await counter(id(2)), 2);

    // 8. Replay budget: five replays, the sixth is expired (still never a second charge).
    assert.equal((await consume(id(2), rid(12), 'hb')).outcome, 'charged');
    for (let i = 0; i < 5; i++) assert.equal((await consume(id(2), rid(12), 'hb')).outcome, 'replay');
    assert.equal((await consume(id(2), rid(12), 'hb')).outcome, 'expired');
    assert.equal(await counter(id(2)), 3);

    // 9. Quota exhausted still blocks: allowed false with the live used / limit / reset_at, no row stored.
    for (let i = 0; i < 5; i++) await consume(id(3), rid(20 + i), 'h' + i);
    assert.equal(await counter(id(3)), 5);
    r = await consume(id(3), rid(30), 'h-new');
    assert.equal(r.outcome, 'exhausted'); assert.equal(r.allowed, false);
    assert.equal(r.used, 5); assert.equal(r.msg_limit, 5); assert.ok(r.reset_at);
    assert.equal(await counter(id(3)), 5);
    assert.equal((await rows(id(3))).length, 5);
    // A replay of an already-counted message still goes through at the cap (it is not a new charge).
    assert.equal((await consume(id(3), rid(24), 'h4')).outcome, 'replay');
    assert.equal(await counter(id(3)), 5);
    // Refunding one frees exactly one slot for a new message.
    assert.equal(await refund(id(3), rid(24)), 'refunded');
    assert.equal(await counter(id(3)), 4);
    assert.equal((await consume(id(3), rid(31), 'h-after')).outcome, 'charged');
    assert.equal(await counter(id(3)), 5);

    // 10. Pro and a missing profile: unmetered, nothing counted, no ledger row.
    r = await consume(id(4), rid(40), 'h1');
    assert.equal(r.outcome, 'unmetered'); assert.equal(r.allowed, true); assert.equal(r.used, 0); assert.equal(r.msg_limit, 2147483647);
    assert.equal((await rows(id(4))).length, 0);
    r = await consume(id(5), rid(41), 'h1');
    assert.equal(r.outcome, 'unmetered'); assert.equal(r.allowed, true); assert.equal(r.used, 0);
    assert.equal((await rows(id(5))).length, 0);
    assert.equal(await refund(id(4), rid(40)), 'missing');

    // 11. Bad arguments are denied, never charged.
    for (const args of [[null, rid(50), 'h'], [id(6), null, 'h'], [id(6), rid(50), null], [id(6), rid(50), '']]) {
        r = (await q('select * from public.consume_atlas_message_request($1::uuid,$2::uuid,$3)', args))[0];
        assert.equal(r.outcome, 'denied'); assert.equal(r.allowed, false);
    }
    assert.equal(await counter(id(6)), 0);
    assert.equal(await refund(null, rid(1)), 'missing');

    // 12. The legacy path is untouched: every call charges, the legacy refund still works, no ledger row.
    assert.deepEqual([await legacy(id(6)), await legacy(id(6))].map((x) => [x.allowed, x.used]), [[true, 1], [true, 2]]);
    assert.equal(await counter(id(6)), 2);
    assert.equal((await legacyRefund(id(6))).refunded, true);
    assert.equal(await counter(id(6)), 1);
    assert.equal((await rows(id(6))).length, 0);

    // 13. A window that lapses between charge and refund: the row still flips once, the counter is not
    //     driven down in a window the user no longer has (the legacy refund's own rule).
    assert.equal((await consume(id(7), rid(60), 'h1')).outcome, 'charged');
    await db.query("update public.profiles set atlas_messages_reset_at = now() - interval '1 minute' where id=$1", [id(7)]);
    assert.equal(await refund(id(7), rid(60)), 'refunded');
    assert.equal(await counter(id(7)), 1);
    // The next send under a NEW window charges from 1 again.
    r = await consume(id(7), rid(61), 'h2');
    assert.equal(r.outcome, 'charged'); assert.equal(r.used, 1);

    // 14. Cascade: deleting the auth user removes its ledger rows.
    assert.equal((await consume(id(8), rid(70), 'h1')).outcome, 'charged');
    await db.query('delete from public.profiles where id=$1', [id(8)]);
    await db.query('delete from auth.users where id=$1', [id(8)]);
    assert.equal((await rows(id(8))).length, 0);

    // 15. Privileges: service_role only. The table is RLS-on with no policies.
    await as('authenticated');
    for (const text of [
        "select * from public.consume_atlas_message_request(null,null,'x')",
        'select public.refund_atlas_message_request(null,null)',
        'select * from public.atlas_message_requests',
    ]) await assert.rejects(q(text), denied, text);
    await as('anon');
    for (const text of [
        "select * from public.consume_atlas_message_request(null,null,'x')",
        'select public.refund_atlas_message_request(null,null)',
        'select * from public.atlas_message_requests',
    ]) await assert.rejects(q(text), denied, text);
    await as('service_role');
    assert.equal((await consume(id(1), rid(1), 'h1')).outcome, 'replay'); // the caller the proxy uses
    assert.ok((await q('select count(*)::int as n from public.atlas_message_requests'))[0].n > 0);
    await as(null);
    const rls = await q("select relrowsecurity as on from pg_class where relname='atlas_message_requests'");
    assert.equal(rls[0].on, true);
    assert.equal((await q("select count(*)::int as n from pg_policies where tablename='atlas_message_requests'"))[0].n, 0);
    console.log('PASS atlas-request-idempotency migration smoke');
} finally {
    await db.close();
}
`;

describeDb('atlas request idempotency migration (PGlite smoke)', () => {
    it('executes and behaves as specified', () => {
        if (!PGLITE_MODULE) {
            throw new Error(
                'REQUIRE_SQL_SMOKE=1 but PGLITE_MODULE is not set, so the migration SQL was never executed. '
                + 'Install PGlite to a scratch dir and set PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js.',
            );
        }
        const res = spawnSync(process.execPath, ['--input-type=module', '-e', SMOKE], {
            encoding: 'utf8',
            timeout: 90_000,
            env: {
                ...process.env,
                PGLITE_URL: pathToFileURL(PGLITE_MODULE as string).href,
                MIGRATION_PATH: MIGRATION,
                STUB_SQL,
            },
        });
        if (res.status !== 0) {
            throw new Error(`smoke failed (exit ${res.status})\n${res.stdout}\n${res.stderr}`);
        }
        expect(res.stdout).toContain('PASS atlas-request-idempotency migration smoke');
    }, 120_000);
});
