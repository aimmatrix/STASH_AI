/**
 * Guards + PGlite smoke for 20261014160000_three_free_transaction_scans.sql.
 * The SQL is applied by name through MCP, never from this repo. Text guards
 * always run; the PGlite smoke executes the SQL when PGLITE_MODULE is set
 * (REQUIRE_SQL_SMOKE=1 turns a missing module into a failure, not a skip):
 *   npm install --prefix <scratch> --ignore-scripts @electric-sql/pglite
 *   REQUIRE_SQL_SMOKE=1 PGLITE_MODULE=<scratch>/node_modules/@electric-sql/pglite/dist/index.js \
 *     npx jest __tests__/threeFreeScansMigration.test.ts
 * PGlite is a single connection, so true simultaneous callers cannot be run;
 * the last-slot race is covered by the row-lock text guard (usage row locked
 * FIRST, `for update`) plus sequential correctness.
 */
import { spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';

const MIGRATION = join(__dirname, '../supabase/migrations/20261014160000_three_free_transaction_scans.sql');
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

describe('three free transaction scans migration (text guards)', () => {
    it('sets the caps: account 3, guest 1, per-user helper', () => {
        expect(fnBody('free_scan_cap')).toMatch(/returns integer\s+language sql\s+immutable[\s\S]*select 3\s*$/);
        expect(fnBody('free_scan_guest_cap')).toMatch(/immutable[\s\S]*select 1\s*$/);
        const capFor = fnBody('free_scan_cap_for');
        expect(capFor).toContain('stable');
        expect(capFor).toMatch(/security definer\s+set search_path = ''/);
        expect(capFor).toContain('is_anonymous');
        expect(capFor).toContain('return 0;');
    });

    it('keeps the legacy functions and signatures, now per-user cap', () => {
        expect(fnBody('consume_free_scan')).toContain('public.free_scan_cap_for(p_user_id)');
        expect(fnBody('consume_free_scan')).toContain('returns table (allowed boolean, used_count integer, cap_count integer)');
        const get = fnBody('get_free_scan_allowance');
        expect(get).toContain('returns table (used_count integer, cap_count integer, remaining integer)');
        expect(get).toContain('public.free_scan_cap_for(me.uid)');
        expect(get).toContain('when pr.id is null then 0');
        expect(sql).not.toContain('function public.refund_free_scan(');
    });

    it('locks the usage row before the request row, and never resets', () => {
        const c = fnBody('consume_free_scan_request');
        const usageLock = c.indexOf('from public.free_action_usage fau');
        const reqLock = c.indexOf('from public.free_scan_requests r');
        expect(usageLock).toBeGreaterThan(-1);
        expect(reqLock).toBeGreaterThan(usageLock);
        expect(c.slice(usageLock, reqLock)).toContain('for update');
        expect(c.slice(reqLock)).toContain('for update');
        expect(sql).not.toContain('reset_at =');
        expect(sql).not.toContain('consume_free_action');
    });

    it('refunds exactly once: only a charged row flips and the counter drops in the same function', () => {
        const r = fnBody('refund_free_scan_request');
        expect(r).toMatch(/set status = 'refunded'[\s\S]*and r\.status = 'charged';\s+if found then[\s\S]*greatest\(0, fau\.used - 1\)/);
        expect(r.indexOf('for update')).toBeLessThan(r.indexOf("set status = 'refunded'"));
    });

    it('grants service functions to service_role only; no anon anywhere', () => {
        for (const fn of [
            'free_scan_guest_cap()',
            'free_scan_cap_for(uuid)',
            'consume_free_scan(uuid)',
            'consume_free_scan_request(uuid, uuid, text)',
            'settle_free_scan_request(uuid, uuid)',
            'refund_free_scan_request(uuid, uuid)',
        ]) {
            expect(sql).toContain(`revoke all on function public.${fn} from public, anon, authenticated;`);
            expect(sql).toContain(`grant execute on function public.${fn} to service_role;`);
        }
        for (const fn of ['begin_scan_handoff()', 'claim_scan_handoff(text)']) {
            expect(sql).toContain(`revoke all on function public.${fn} from public, anon;`);
            expect(sql).toContain(`grant execute on function public.${fn} to authenticated;`);
        }
        expect(sql).not.toMatch(/grant [^;]*\bto [^;]*\banon\b/);
        expect(sql).toContain('revoke all on function public.get_free_scan_allowance() from public, anon;');
        expect(sql).toContain('grant execute on function public.get_free_scan_allowance() to authenticated;');
    });

    it('creates service-only tables with RLS and no policies', () => {
        for (const t of ['free_scan_requests', 'scan_usage_handoffs']) {
            expect(sql).toContain(`alter table public.${t} enable row level security;`);
            expect(sql).toContain(`revoke all on table public.${t} from public, anon, authenticated;`);
        }
        expect(sql).not.toContain('create policy');
        expect(sql).toContain("check (status in ('charged', 'done', 'refunded', 'blocked'))");
        expect(sql).toContain('primary key (user_id, request_id)');
        expect(sql).toContain('(user_id, status, created_at)');
    });

    it('handoff identity comes from auth.uid(), tokens hashed with schema-qualified pgcrypto', () => {
        const begin = fnBody('begin_scan_handoff');
        const claim = fnBody('claim_scan_handoff');
        expect(begin).toContain('auth.uid()');
        expect(begin).not.toMatch(/begin_scan_handoff\(\s*\w/);
        expect(begin).toContain("extensions.gen_random_bytes(32)");
        expect(begin).toContain("extensions.digest(v_token, 'sha256')");
        expect(claim).toContain('auth.uid()');
        expect(claim).toContain("extensions.digest(p_token, 'sha256')");
        expect(claim).toContain('v_caller_used, least(v_cap, v_caller_used + v_guest_used)');
        expect(claim).toContain('v_caller_created < v_token_created');
        expect(sql).not.toMatch(/(?<!extensions\.)\bdigest\(|(?<!extensions\.)\bgen_random_bytes\(/);
    });

    it('documents order, smoke command, verify and rollback', () => {
        expect(raw).toMatch(/^-- STAGED 2026-10-14/);
        expect(raw).toContain('apply_migration');
        expect(raw).toContain('never `supabase db push`');
        expect(raw).toContain('apply this migration FIRST, then deploy gemini-proxy');
        expect(raw).toContain('REQUIRE_SQL_SMOKE=1');
        expect(raw).toContain('Verify after applying');
        expect(raw).toContain('-- ── Rollback');
        expect(raw).toContain('never negative');
    });
});

const PGLITE_MODULE = process.env.PGLITE_MODULE;
const SQL_SMOKE_REQUIRED = process.env.REQUIRE_SQL_SMOKE === '1';
const describeDb = PGLITE_MODULE || SQL_SMOKE_REQUIRED ? describe : describe.skip;

// Live shapes the migration touches. pgcrypto is stubbed (Supabase keeps it in
// the `extensions` schema); the stubs exist ONLY in this harness.
const STUB_SQL = `
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, is_anonymous boolean not null default false, created_at timestamptz not null default now());
    create function auth.uid() returns uuid language sql stable
        as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create schema extensions;
    create function extensions.digest(t text, a text) returns bytea language sql immutable
        as $$ select decode(md5(t) || md5(reverse(t)), 'hex') $$;
    create function extensions.gen_random_bytes(n int) returns bytea language sql volatile
        as $$ select decode(md5(random()::text || clock_timestamp()::text) || md5(random()::text), 'hex') $$;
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

const SMOKE = `
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { PGlite } = await import(process.env.PGLITE_URL);
const db = new PGlite();
const id = (n) => '00000000-0000-4000-8000-0000000000' + String(n).padStart(2, '0');
const rid = (n) => '11111111-1111-4111-8111-0000000000' + String(n).padStart(2, '0');
const q = async (text, params) => (await db.query(text, params)).rows.map((r) => ({ ...r }));
const consume = async (u, r, h = 'h1') => (await q('select * from public.consume_free_scan_request($1::uuid,$2::uuid,$3)', [u, r, h]))[0];
const settle = async (u, r) => (await q('select public.settle_free_scan_request($1::uuid,$2::uuid) as s', [u, r]))[0].s;
const refund = async (u, r) => (await q('select public.refund_free_scan_request($1::uuid,$2::uuid) as s', [u, r]))[0].s;
const used = async (u) => (await q("select used from public.free_action_usage where user_id=$1 and action='scan_free_lifetime'", [u]))[0]?.used;
const as = async (role, uid) => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [uid ?? '']); if (role) await db.exec('set role ' + role); };
const allowance = async (u) => { await as('authenticated', u); const r = await q('select * from public.get_free_scan_allowance()'); await as(null); return r; };
const begin = async (u) => { await as('authenticated', u); try { return (await q('select public.begin_scan_handoff() as t'))[0].t; } finally { await as(null); } };
const claim = async (u, t) => { await as('authenticated', u); try { return (await q('select * from public.claim_scan_handoff($1)', [t]))[0]; } finally { await as(null); } };
const denied = /permission denied for function/;
try {
    await db.exec(process.env.STUB_SQL);
    // Prod state first (cap 1, legacy functions), then this migration on top.
    await db.exec(readFileSync(process.env.PREV_MIGRATION_PATH, 'utf8'));
    await db.exec(readFileSync(process.env.MIGRATION_PATH, 'utf8'));
    // ids: 1 fresh account, 2 guest, 3 legacy used=1, 4 legacy used=3, 5 no profile, 6 other account, 17 refund account,
    //      8 account used 2, 9 account used 3, 10 third guest, 11 account for expiry, 12 guest for expiry, 13 other guest, 14 account
    // Durable accounts are modelled as signed up AFTER the guest tokens below
    // (a claim only carries into an account newer than the token).
    for (const n of [1,3,4,5,6,8,9,11,14,17]) await db.query("insert into auth.users(id, created_at) values ($1, now() + interval '1 day')", [id(n)]);
    for (const n of [2,10,12,13]) await db.query('insert into auth.users(id,is_anonymous) values ($1,true)', [id(n)]);
    for (const n of [1,2,3,4,6,8,9,10,11,12,13,14,17]) await db.query('insert into public.profiles(id) values ($1)', [id(n)]);

    // Existing usage from the one-scan era.
    await db.query("insert into public.free_action_usage(user_id,action,used) values ($1,'scan_free_lifetime',1),($2,'scan_free_lifetime',3),($3,'scan_free_lifetime',2),($4,'scan_free_lifetime',3)", [id(3), id(4), id(8), id(9)]);

    // Caps.
    assert.equal((await q('select public.free_scan_cap() as c'))[0].c, 3);
    assert.equal((await q('select public.free_scan_guest_cap() as c'))[0].c, 1);
    assert.deepEqual(await q('select public.free_scan_cap_for($1) a, public.free_scan_cap_for($2) b, public.free_scan_cap_for(null) c, public.free_scan_cap_for($3) d', [id(1), id(2), id(99)]), [{ a: 3, b: 1, c: 0, d: 0 }]);

    // Allowance after migration: used 1 -> 2 left, used 3 -> 0, fresh -> 3, anonymous -> 1, no profile -> 0.
    assert.deepEqual(await allowance(id(3)), [{ used_count: 1, cap_count: 3, remaining: 2 }]);
    assert.deepEqual(await allowance(id(4)), [{ used_count: 3, cap_count: 3, remaining: 0 }]);
    assert.deepEqual(await allowance(id(1)), [{ used_count: 0, cap_count: 3, remaining: 3 }]);
    assert.deepEqual(await allowance(id(2)), [{ used_count: 0, cap_count: 1, remaining: 1 }]);
    assert.deepEqual(await allowance(id(5)), [{ used_count: 0, cap_count: 3, remaining: 0 }]);

    // Legacy consume still works with the new cap (old proxy builds).
    assert.deepEqual((await q('select * from public.consume_free_scan($1)', [id(3)]))[0], { allowed: true, used_count: 2, cap_count: 3 });
    await q('select public.refund_free_scan($1)', [id(3)]);
    assert.equal(await used(id(3)), 1);

    // Fresh account: 3 -> 2 -> 1 -> 0 then exhausted.
    assert.deepEqual(await consume(id(1), rid(1)), { outcome: 'charged', used_count: 1, cap_count: 3 });
    assert.deepEqual(await consume(id(1), rid(2)), { outcome: 'charged', used_count: 2, cap_count: 3 });
    assert.deepEqual(await consume(id(1), rid(3)), { outcome: 'charged', used_count: 3, cap_count: 3 });
    // Last slot held by a recent charged request of this user: pending, not paywall.
    assert.equal((await consume(id(1), rid(4))).outcome, 'pending');
    // Settle everything: now it is really gone.
    for (const n of [1, 2, 3]) assert.equal(await settle(id(1), rid(n)), 'done');
    assert.deepEqual(await consume(id(1), rid(4)), { outcome: 'exhausted', used_count: 3, cap_count: 3 });
    // A pending/exhausted answer never creates a request row.
    assert.equal((await q('select count(*)::int c from public.free_scan_requests where user_id=$1', [id(1)]))[0].c, 3);

    // Pending expires after 3 minutes -> exhausted.
    await db.query("update public.free_scan_requests set status='charged', created_at=now()-interval '4 minutes' where user_id=$1 and request_id=$2", [id(1), rid(3)]);
    assert.equal((await consume(id(1), rid(5))).outcome, 'exhausted');

    // Anonymous: cap 1.
    assert.equal((await consume(id(2), rid(10))).outcome, 'charged');
    assert.equal(await settle(id(2), rid(10)), 'done');
    assert.equal((await consume(id(2), rid(11))).outcome, 'exhausted');

    // Replay: not charged again, bounded at 2; expired beyond / after the window; conflict on a different hash.
    assert.deepEqual(await consume(id(3), rid(20)), { outcome: 'charged', used_count: 2, cap_count: 3 });
    assert.deepEqual(await consume(id(3), rid(20)), { outcome: 'replay', used_count: 2, cap_count: 3 });
    assert.deepEqual(await consume(id(3), rid(20)), { outcome: 'replay', used_count: 2, cap_count: 3 });
    // Same images past the replay budget: 'expired', never a second charge.
    assert.equal((await consume(id(3), rid(20))).outcome, 'expired');
    assert.equal(await used(id(3)), 2);
    assert.equal((await consume(id(3), rid(21))).outcome, 'charged');
    assert.equal((await consume(id(3), rid(21), 'OTHER')).outcome, 'conflict');
    await settle(id(3), rid(21));
    await db.query("update public.free_scan_requests set created_at=now()-interval '16 minutes' where user_id=$1 and request_id=$2", [id(3), rid(21)]);
    assert.equal((await consume(id(3), rid(21))).outcome, 'expired');
    assert.equal(await used(id(3)), 3);

    // Replay of a settled request still replays (status done).
    assert.equal((await consume(id(6), rid(30))).outcome, 'charged');
    assert.equal(await settle(id(6), rid(30)), 'done');
    assert.equal((await consume(id(6), rid(30))).outcome, 'replay');
    assert.equal(await settle(id(6), rid(30)), 'done');
    assert.equal(await settle(id(6), rid(99)), 'missing');

    // Refund exactly once; retry with the same id re-charges.
    assert.equal((await consume(id(17), rid(40))).outcome, 'charged');
    assert.equal(await used(id(17)), 1);
    assert.equal(await refund(id(17), rid(40)), 'refunded');
    assert.equal(await refund(id(17), rid(40)), 'refunded'); // already refunded: no-op, status echoed
    assert.equal(await used(id(17)), 0);
    assert.equal(await refund(id(17), rid(41)), 'missing');
    assert.equal(await settle(id(17), rid(40)), 'refunded'); // cannot settle a refunded request
    assert.deepEqual(await consume(id(17), rid(40)), { outcome: 'charged', used_count: 1, cap_count: 3 });
    assert.equal(await used(id(17)), 1);
    assert.equal(await settle(id(17), rid(40)), 'done');
    assert.equal(await refund(id(17), rid(40)), 'done'); // a settled scan is never refunded
    assert.equal(await used(id(17)), 1);
    // Refunded id with a DIFFERENT payload is a conflict, not a free retry.
    assert.equal((await consume(id(17), rid(42))).outcome, 'charged');
    await refund(id(17), rid(42));
    assert.equal((await consume(id(17), rid(42), 'OTHER')).outcome, 'conflict');

    // Refunded retry with no free slot: exhausted/pending, row stays refunded.
    assert.equal((await consume(id(4), rid(50))).outcome, 'exhausted');
    assert.equal((await consume(id(9), rid(51))).outcome, 'exhausted');

    // Last slot, two requests back to back: exactly one charge (sequential stand-in for the row lock).
    assert.equal((await consume(id(8), rid(60))).outcome, 'charged');
    const loser = await consume(id(8), rid(61));
    assert.ok(['pending', 'exhausted'].includes(loser.outcome));
    assert.equal(await used(id(8)), 3);
    await refund(id(8), rid(60)); // winner fails -> slot is free again for the loser
    assert.equal((await consume(id(8), rid(61))).outcome, 'charged');

    // Denied: no profile, null input, empty hash. Nothing written.
    assert.equal((await consume(id(5), rid(70))).outcome, 'denied');
    assert.equal((await consume(null, rid(70))).outcome, 'denied');
    assert.equal((await consume(id(1), null)).outcome, 'denied');
    assert.equal((await consume(id(1), rid(70), '')).outcome, 'denied');
    assert.equal(await used(id(5)), undefined);

    // ── Guest carry-forward ──
    // Guest used 1 -> claim on a new account -> remaining 2.
    assert.equal((await consume(id(10), rid(80))).outcome, 'charged');
    await settle(id(10), rid(80));
    const tok = await begin(id(10));
    assert.match(tok, /^[0-9a-f]{64}$/);
    const stored = await q('select token_hash from public.scan_usage_handoffs where anon_user_id=$1', [id(10)]);
    assert.notEqual(stored[0].token_hash, tok); // only a hash is stored
    const tok2 = await begin(id(10)); // re-issue replaces the unclaimed token
    assert.notEqual(tok2, tok);
    assert.equal((await claim(id(14), tok)).outcome, 'invalid');
    assert.deepEqual(await claim(id(14), tok2), { outcome: 'claimed', carried: 1, remaining: 2 });
    assert.equal(await used(id(14)), 1);
    assert.equal(await used(id(10)), 1); // guest id can never scan again
    // Claim twice by the same account: no change.
    assert.deepEqual(await claim(id(14), tok2), { outcome: 'already_claimed', carried: 0, remaining: 2 });
    assert.equal(await used(id(14)), 1);
    // Second account: claimed_elsewhere.
    assert.equal((await claim(id(6), tok2)).outcome, 'claimed_elsewhere');
    // Claimed handoff cannot be re-issued.
    assert.equal(await begin(id(10)), null);

    // Existing account used 2 + guest 1 -> 3 (capped), remaining 0.
    await db.query("insert into public.free_action_usage(user_id,action,used) values ($1,'scan_free_lifetime',1)", [id(13)]);
    const t13 = await begin(id(13));
    assert.deepEqual(await claim(id(8), t13), { outcome: 'claimed', carried: 0, remaining: 0 });
    // (id 8 is at 3 after the loser re-charge above; use fresh numbers for the 2+1 case below)
    await db.query("update public.free_action_usage set used=2 where user_id=$1", [id(9)]);
    await db.query("insert into public.free_action_usage(user_id,action,used) values ($1,'scan_free_lifetime',1)", [id(12)]);
    const t12 = await begin(id(12));
    assert.deepEqual(await claim(id(9), t12), { outcome: 'claimed', carried: 1, remaining: 0 });
    assert.equal(await used(id(9)), 3);

    // Existing account at 3 + guest 0 stays 3 (never lowered).
    await db.query("update public.free_action_usage set used=3 where user_id=$1", [id(4)]);
    await db.query("insert into auth.users(id,is_anonymous) values ($1,true)", [id(15)]);
    await db.query("insert into public.profiles(id) values ($1)", [id(15)]);
    const t15 = await begin(id(15));
    assert.deepEqual(await claim(id(4), t15), { outcome: 'claimed', carried: 0, remaining: 0 });
    assert.equal(await used(id(4)), 3);

    // Anonymous caller cannot claim; non-anonymous cannot begin; anon (role) cannot call; null token invalid.
    await db.query("insert into auth.users(id,is_anonymous) values ($1,true)", [id(16)]);
    const t16 = await begin(id(16));
    assert.equal((await claim(id(2), t16)).outcome, 'not_allowed');
    assert.equal(await begin(id(14)), null);
    assert.equal(await begin(null), null);
    assert.equal((await claim(id(6), null)).outcome, 'invalid');
    assert.equal((await claim(null, t16)).outcome, 'not_allowed');
    await as('anon');
    await assert.rejects(q('select public.begin_scan_handoff()'), denied);
    await assert.rejects(q("select * from public.claim_scan_handoff('x')"), denied);
    await as(null);

    // Expired handoff -> expired, nothing changes.
    await db.query("update public.scan_usage_handoffs set expires_at=now()-interval '1 day' where anon_user_id=$1", [id(16)]);
    const before = await used(id(11));
    assert.equal((await claim(id(11), t16)).outcome, 'expired');
    assert.equal(await used(id(11)), before);

    // Loop-cap block: a charged row marked blocked never replays, never reads as
    // pending for another request, and its slot stays spent.
    await db.query('insert into auth.users(id) values ($1)', [id(30)]);
    await db.query('insert into public.profiles(id) values ($1)', [id(30)]);
    assert.equal((await consume(id(30), rid(60))).outcome, 'charged');
    assert.equal((await q('select public.block_free_scan_request($1::uuid,$2::uuid) as s', [id(30), rid(60)]))[0].s, 'blocked');
    assert.equal((await consume(id(30), rid(60))).outcome, 'exhausted');
    assert.equal(await refund(id(30), rid(60)), 'blocked');
    assert.equal(await used(id(30)), 1);
    await db.query("update public.free_action_usage set used=3 where user_id=$1 and action='scan_free_lifetime'", [id(30)]);
    assert.equal((await consume(id(30), rid(61))).outcome, 'exhausted'); // not 'pending'

    // An account that existed BEFORE the guest token never takes the guest's
    // scans (someone else signing in on the same device); a newer one still can.
    await db.query("insert into auth.users(id,is_anonymous) values ($1,true)", [id(31)]);
    await db.query('insert into public.profiles(id) values ($1)', [id(31)]);
    await db.query("insert into auth.users(id, created_at) values ($1, now() - interval '1 day')", [id(32)]);
    await db.query("insert into auth.users(id, created_at) values ($1, now() + interval '1 day')", [id(33)]);
    const t31 = await begin(id(31));
    assert.equal((await consume(id(31), rid(62))).outcome, 'charged');
    await settle(id(31), rid(62));
    assert.equal((await claim(id(32), t31)).outcome, 'not_allowed');
    assert.equal(await used(id(32)) ?? 0, 0);
    assert.deepEqual(await claim(id(33), t31), { outcome: 'claimed', carried: 1, remaining: 2 });

    // A guest scan still in flight is not carried; refunding it after the
    // claim neither charges the account nor lets the guest scan again.
    await db.query("insert into auth.users(id,is_anonymous) values ($1,true)", [id(34)]);
    await db.query('insert into public.profiles(id) values ($1)', [id(34)]);
    await db.query("insert into auth.users(id, created_at) values ($1, now() + interval '1 day')", [id(35)]);
    const t34 = await begin(id(34));
    assert.equal((await consume(id(34), rid(63))).outcome, 'charged');
    assert.deepEqual(await claim(id(35), t34), { outcome: 'claimed', carried: 0, remaining: 3 });
    assert.equal(await refund(id(34), rid(63)), 'refunded');
    assert.equal(await used(id(34)), 1);
    assert.equal((await consume(id(34), rid(64))).outcome, 'exhausted');

    // Grants: authenticated and anon cannot call service functions or read the tables.
    await as('authenticated', id(1));
    for (const text of [
        "select * from public.consume_free_scan_request(null,null,'x')",
        'select public.settle_free_scan_request(null,null)',
        'select public.refund_free_scan_request(null,null)',
        'select * from public.consume_free_scan(null)',
        'select public.free_scan_cap_for(null)',
    ]) await assert.rejects(q(text), denied, text);
    await assert.rejects(q('select * from public.free_scan_requests'), /permission denied for table/);
    await assert.rejects(q('select * from public.scan_usage_handoffs'), /permission denied for table/);
    await as('anon');
    for (const text of [
        "select * from public.consume_free_scan_request(null,null,'x')",
        'select * from public.get_free_scan_allowance()',
        'select public.free_scan_cap_for(null)',
    ]) await assert.rejects(q(text), denied, text);
    await as('service_role');
    assert.equal((await consume(id(6), rid(30))).outcome, 'replay'); // service_role is the caller the proxy uses
    await as(null);
    console.log('PASS three-free-scans migration smoke');
} finally {
    await db.close();
}
`;

describeDb('three free scans migration (PGlite smoke)', () => {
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
                PREV_MIGRATION_PATH: join(__dirname, '../supabase/migrations/20260923100000_free_scan_allowance.sql'),
                STUB_SQL,
            },
        });
        if (res.status !== 0) {
            throw new Error(`smoke failed (exit ${res.status})\n${res.stdout}\n${res.stderr}`);
        }
        expect(res.stdout).toContain('PASS three-free-scans migration smoke');
    }, 120_000);
});
