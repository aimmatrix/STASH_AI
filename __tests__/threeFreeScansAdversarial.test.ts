/**
 * Adversarial evidence for the "three free scans" change (reviewer file).
 * Part A drives the REAL lib/gemini_v2.ts + lib/userFacingError.ts error path
 * (only the network layer is mocked). Part B executes the migration in PGlite
 * (needs PGLITE_MODULE) to prove behaviours the builders' smoke does not cover.
 * F1-F6 began as failing "DEFECT" tests and now pin the fixes (blocked
 * status, 'expired' outcome, claim only into a newer account, in-flight guest
 * scans not carried).
 */
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: jest.fn() }));
jest.mock('../lib/banking/trueLayer', () => ({ formatBalance: (n: number) => `£${n}` }));
jest.mock('@supabase/supabase-js', () => ({ FunctionsHttpError: class FunctionsHttpError extends Error {} }));
jest.mock('../lib/financialPersonality', () => ({ getAtlasPersonalityContext: jest.fn().mockResolvedValue(null) }));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/supabase', () => {
    const chain: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'gte', 'order']) chain[m] = () => chain;
    chain.limit = async () => ({ data: [], error: null });
    return { supabase: { from: () => chain, rpc: jest.fn(), auth: { getSession: jest.fn() } } };
});
jest.mock('expo-file-system/legacy', () => ({ readAsStringAsync: jest.fn(), deleteAsync: jest.fn(), cacheDirectory: 'file:///c/', EncodingType: { Base64: 'base64' } }));
jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined),
}));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn(async () => ({ isConnected: true })), addEventListener: jest.fn(() => () => {}) }));
jest.mock('../lib/offlineQueue', () => ({ enqueue: jest.fn(), flushQueueSafe: jest.fn(), isPermanentFailure: jest.fn(() => false) }));
jest.mock('../lib/analytics', () => ({ Analytics: { transactionLogged: jest.fn() }, markActivatedOnce: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/referral', () => ({ claimReferrerRewardOnce: jest.fn() }));
jest.mock('../lib/cache/persistentCache', () => ({ buildKey: jest.fn(() => 'k'), invalidate: jest.fn() }));
jest.mock('../lib/subscriptionBilling', () => ({ advanceSubscriptionIfMatch: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundupBatch: jest.fn() }));
jest.mock('../lib/wallet', () => ({ getManualWalletBalance: jest.fn().mockResolvedValue(100) }));

import { spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { invokeAuthedFunction } from '../lib/functionAuth';
import { invokeGeminiProxyRaw } from '../lib/gemini_v2';
import { classifyScanGateError } from '../lib/scanRequest';
import { scanTransactionScreenshotsWithBalance, type PickedScreenshot } from '../lib/scanTransactions';

const invokeMock = invokeAuthedFunction as jest.Mock;
const IMAGES: PickedScreenshot[] = [{ uri: 'file:///c/a.jpg', base64: 'AAAA', mimeType: 'image/jpeg' }];
const REPLY = JSON.stringify({ transactions: [{ merchant: 'Pret', amount: 3.2, direction: 'expense', date: '2026-10-14', category: 'Food', confidence: 0.9 }] });

/** A REAL FunctionsHttpError instance (so the `instanceof` branch runs and the body is read). */
function realHttpError(status: number, body: unknown) {
    const e = new FunctionsHttpError('Edge Function returned a non-2xx status code') as unknown as Record<string, unknown>;
    e.context = { status, clone: () => ({ json: () => Promise.resolve(body) }) };
    return e;
}
async function thrown(p: Promise<unknown>): Promise<Error> {
    try { await p; } catch (e) { return e as Error; }
    throw new Error('expected a throw');
}

describe('A. error mapping through the REAL gemini_v2 / userFacingError path (item 7)', () => {
    beforeEach(() => { invokeMock.mockReset(); jest.spyOn(console, 'warn').mockImplementation(() => {}); });

    // Only the REAL FunctionsHttpError shape is asserted: supabase.functions.invoke
    // always returns that class for non-2xx (invokeAuthedFunction passes it through).
    // A plain object skips the body read in gemini_v2, which is a mock artifact.
    it.each([
        ['real FunctionsHttpError', realHttpError],
    ])('409 free_scan_pending reaches classifyScanGateError as pending (%s)', async (_n, mk) => {
        invokeMock.mockResolvedValue({ data: null, error: mk(409, { error: 'free_scan_pending', code: 'scan_in_progress' }) });
        const err = await thrown(invokeGeminiProxyRaw('scan_transactions', {}));
        expect(classifyScanGateError(err)).toBe('pending');
    });

    it.each([
        ['real FunctionsHttpError', realHttpError],
    ])('409 scan_request_conflict reaches classifyScanGateError as conflict (%s)', async (_n, mk) => {
        invokeMock.mockResolvedValue({ data: null, error: mk(409, { error: 'scan_request_conflict' }) });
        const err = await thrown(invokeGeminiProxyRaw('scan_transactions', {}));
        expect(classifyScanGateError(err)).toBe('conflict');
    });

    it('402 free_scan_used / pro_required reaches classifyScanGateError as exhausted', async () => {
        invokeMock.mockResolvedValue({ data: null, error: realHttpError(402, { error: 'free_scan_used', code: 'pro_required' }) });
        const err = await thrown(invokeGeminiProxyRaw('scan_transactions', {}));
        expect(err.message).toBe('PRO_REQUIRED');
        expect(classifyScanGateError(err)).toBe('exhausted');
    });

    it('503 quota_check_unavailable is NOT a gate failure (never a paywall, never "pending")', async () => {
        invokeMock.mockResolvedValue({ data: null, error: realHttpError(503, { error: 'quota_check_unavailable' }) });
        const err = await thrown(invokeGeminiProxyRaw('scan_transactions', {}));
        expect(classifyScanGateError(err)).toBeNull();
    });

    it('end to end: 409 conflict then success re-sends under a NEW id exactly once', async () => {
        invokeMock
            .mockResolvedValueOnce({ data: null, error: realHttpError(409, { error: 'scan_request_conflict' }) })
            .mockResolvedValueOnce({ data: { result: REPLY, free_scan: { remaining: 2, cap: 3, replay: false } }, error: null });
        const out = await scanTransactionScreenshotsWithBalance('u1', IMAGES, 'GBP', { requestId: '11111111-1111-4111-8111-111111111111' });
        expect(invokeMock).toHaveBeenCalledTimes(2);
        const ids = invokeMock.mock.calls.map((c) => c[1].body.payload.scan_request_id);
        expect(ids[0]).toBe('11111111-1111-4111-8111-111111111111');
        expect(ids[1]).not.toBe(ids[0]);
        expect(out.freeScan).toEqual({ remaining: 2, cap: 3, replay: false });
    });

    it('end to end: a second 409 conflict is surfaced, not looped', async () => {
        invokeMock.mockResolvedValue({ data: null, error: realHttpError(409, { error: 'scan_request_conflict' }) });
        const err = await thrown(scanTransactionScreenshotsWithBalance('u1', IMAGES, 'GBP'));
        expect(invokeMock).toHaveBeenCalledTimes(2);
        expect(classifyScanGateError(err)).toBe('conflict');
    });

    it('a 200 from an old proxy has no free_scan: freeScan is null (client falls back to ceiling + refresh)', async () => {
        invokeMock.mockResolvedValue({ data: { result: REPLY }, error: null });
        const out = await scanTransactionScreenshotsWithBalance('u1', IMAGES, 'GBP');
        expect(out.freeScan).toBeNull();
    });
});

describe('B. proxy source: loop-cap branch (finding F1)', () => {
    const src = readFileSync(join(__dirname, '../supabase/functions/gemini-proxy/index.ts'), 'utf8');
    const branch = src.slice(src.indexOf('if (loopLimited.status === 429)'), src.indexOf('// The limiter itself is unavailable'));

    // F1 (fixed): the 429 branch marks the request row blocked.
    // Without it a same-id retry would be a 'replay', and replays skip the loop limiter
    // (`scanReplay ? null : assertUserRateLimit`), so it runs the model for free.
    it('F1: after the monthly loop cap answers 402 the request id must not stay replayable', () => {
        const settlesOrBlocks = /settleFreeScan|refundFreeScan|block_free_scan_request|status\s*=\s*'blocked'/.test(branch);
        expect(settlesOrBlocks).toBe(true);
    });
});

// ── C. SQL behaviours (PGlite) ───────────────────────────────────────────────
const PGLITE_MODULE = process.env.PGLITE_MODULE;
const describeDb = PGLITE_MODULE ? describe : describe.skip;
const MIGRATION = join(__dirname, '../supabase/migrations/20261014160000_three_free_transaction_scans.sql');
const PREV = join(__dirname, '../supabase/migrations/20260923100000_free_scan_allowance.sql');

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
        action text not null, used integer not null default 0, reset_at timestamptz,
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
const q = async (t, p) => (await db.query(t, p)).rows.map((r) => ({ ...r }));
const consume = async (u, r, h = 'h1') => (await q('select * from public.consume_free_scan_request($1::uuid,$2::uuid,$3)', [u, r, h]))[0];
const settle = async (u, r) => (await q('select public.settle_free_scan_request($1::uuid,$2::uuid) as s', [u, r]))[0].s;
const refund = async (u, r) => (await q('select public.refund_free_scan_request($1::uuid,$2::uuid) as s', [u, r]))[0].s;
const used = async (u) => (await q("select used from public.free_action_usage where user_id=$1 and action='scan_free_lifetime'", [u]))[0]?.used;
const as = async (role, uid) => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [uid ?? '']); if (role) await db.exec('set role ' + role); };
const begin = async (u) => { await as('authenticated', u); try { return (await q('select public.begin_scan_handoff() as t'))[0].t; } finally { await as(null); } };
const claim = async (u, t) => { await as('authenticated', u); try { return (await q('select * from public.claim_scan_handoff($1)', [t]))[0]; } finally { await as(null); } };
const allowance = async (u) => { await as('authenticated', u); const r = await q('select * from public.get_free_scan_allowance()'); await as(null); return r; };
const out = {};
try {
    await db.exec(process.env.STUB_SQL);
    await db.exec(readFileSync(process.env.PREV_MIGRATION_PATH, 'utf8'));
    await db.exec(readFileSync(process.env.MIGRATION_PATH, 'utf8'));
    for (const n of [1,2,3,5,6,7,8,9]) await db.query('insert into auth.users(id) values ($1)', [id(n)]);
    // Account 4 is the guest's own sign-up: created after the guest token.
    await db.query("insert into auth.users(id, created_at) values ($1, now() + interval '1 day')", [id(4)]);
    for (const n of [20,21,22]) await db.query('insert into auth.users(id,is_anonymous) values ($1,true)', [id(n)]);
    for (const n of [1,2,3,4,5,6,7,8,9,20,21,22]) await db.query('insert into public.profiles(id) values ($1)', [id(n)]);

    // F1 evidence: a charged-and-never-settled request (what the loop-cap 402 leaves) replays.
    assert.equal((await consume(id(1), rid(1))).outcome, 'charged');
    out.f1_replay_outcome = (await consume(id(1), rid(1))).outcome;

    // F2: pending lasts exactly the 3 minute window then flips to exhausted.
    for (const n of [2,3]) await consume(id(1), rid(n));
    out.f2_pending_now = (await consume(id(1), rid(9))).outcome;
    await db.query("update public.free_scan_requests set created_at=now()-interval '4 minutes' where user_id=$1", [id(1)]);
    out.f2_after_4min = (await consume(id(1), rid(9))).outcome;

    // F3: replay in flight, first attempt later refunded -> slot back while the replay already ran.
    assert.equal((await consume(id(2), rid(10))).outcome, 'charged');
    out.f3_replay = (await consume(id(2), rid(10))).outcome;
    await refund(id(2), rid(10));
    out.f3_used_after_refund = await used(id(2));

    // F4: a settled scan older than 15 min, retried with the same images. The client
    // (scanTransactionScreenshotsWithBalance) re-mints a new id ONLY on 'conflict',
    // which used to charge a SECOND slot; it now answers 'expired' and stops.
    assert.equal((await consume(id(3), rid(11))).outcome, 'charged');
    await settle(id(3), rid(11));
    await db.query("update public.free_scan_requests set created_at=now()-interval '16 minutes' where user_id=$1", [id(3)]);
    out.f4_same_id = (await consume(id(3), rid(11))).outcome;
    if (out.f4_same_id === 'conflict') out.f4_new_id = (await consume(id(3), rid(12))).outcome;
    out.f4_used = await used(id(3));

    // F5: guest in flight (charged) -> claim -> guest request refunded.
    assert.equal((await consume(id(20), rid(13))).outcome, 'charged');
    const t = await begin(id(20));
    out.f5_claim = await claim(id(4), t);
    await refund(id(20), rid(13));
    out.f5_guest_used_after_refund = await used(id(20));
    out.f5_account_used = await used(id(4));
    out.f5_guest_can_scan_again = (await consume(id(20), rid(14))).outcome;

    // F6: an EXISTING account (login, not sign-up) claims a stranger-guest token -> loses a slot.
    assert.equal((await consume(id(21), rid(15))).outcome, 'charged');
    const t21 = await begin(id(21));
    out.f6_existing_account_claim = await claim(id(5), t21);
    out.f6_existing_account_remaining = (await allowance(id(5)))[0];

    // F7: rollback to cap 1: used 3 -> remaining 0, never negative; consume exhausted; refund keeps >= 0.
    await db.query("insert into public.free_action_usage(user_id,action,used) values ($1,'scan_free_lifetime',3)", [id(6)]);
    await db.exec("create or replace function public.free_scan_cap() returns integer language sql immutable set search_path = '' as $$ select 1 $$;");
    out.f7_remaining = (await allowance(id(6)))[0];
    out.f7_consume = (await consume(id(6), rid(16))).outcome;
    await db.exec("create or replace function public.free_scan_cap() returns integer language sql immutable set search_path = '' as $$ select 3 $$;");

    // F8: existing user used=1 sees exactly 2 left; legacy consume (old proxy) 2 more then stops at 3 total.
    await db.query("insert into public.free_action_usage(user_id,action,used) values ($1,'scan_free_lifetime',1)", [id(7)]);
    out.f8_remaining = (await allowance(id(7)))[0].remaining;
    const l1 = (await q('select * from public.consume_free_scan($1)', [id(7)]))[0].allowed;
    const l2 = (await q('select * from public.consume_free_scan($1)', [id(7)]))[0].allowed;
    const l3 = (await q('select * from public.consume_free_scan($1)', [id(7)]))[0].allowed;
    out.f8_legacy = [l1, l2, l3];
    // legacy + request interleaved at the cap: request path cannot exceed 3.
    out.f8_request_after_legacy = (await consume(id(7), rid(17))).outcome;
    out.f8_used = await used(id(7));

    // F9: refunded request retried while another request took the slot: no double use.
    assert.equal((await consume(id(8), rid(18))).outcome, 'charged');
    await refund(id(8), rid(18));
    for (const n of [19, 20, 21]) await consume(id(8), rid(n));
    out.f9_retry_refunded_id = (await consume(id(8), rid(18))).outcome;
    out.f9_used = await used(id(8));
    console.log('RESULT ' + JSON.stringify(out));
} finally { await db.close(); }
`;

describeDb('C. migration behaviours in PGlite', () => {
    let res: Record<string, any>;
    beforeAll(() => {
        const r = spawnSync(process.execPath, ['--input-type=module', '-e', SMOKE], {
            encoding: 'utf8', timeout: 90_000,
            env: { ...process.env, PGLITE_URL: pathToFileURL(PGLITE_MODULE as string).href, MIGRATION_PATH: MIGRATION, PREV_MIGRATION_PATH: PREV, STUB_SQL },
        });
        if (r.status !== 0) throw new Error(`harness failed\n${r.stdout}\n${r.stderr}`);
        res = JSON.parse((r.stdout.split('RESULT ')[1] ?? '{}').trim());
    }, 120_000);

    it('F1 evidence: a charged request replays (so a 402-after-charge request is re-runnable for free)', () => {
        expect(res.f1_replay_outcome).toBe('replay');
    });
    it('F2: pending lasts at most 3 minutes, then exhausted (not forever)', () => {
        expect(res.f2_pending_now).toBe('pending');
        expect(res.f2_after_4min).toBe('exhausted');
    });
    it('F3 evidence: first attempt refunded after a replay was admitted -> slot returned', () => {
        expect(res.f3_replay).toBe('replay');
        expect(res.f3_used_after_refund).toBe(0);
    });
    // F4 (fixed): one logical scan (same images) must never cost two slots.
    it('F4: >15 min retry of an already-charged scan must not charge a second slot', () => {
        expect(res.f4_same_id).toBe('expired');
        expect(res.f4_used).toBe(1);
    });
    // F5 (fixed): an in-flight guest scan is not carried, and its later refund keeps the guest spent.
    it('F5: guest refund after claim must not leave the account charged / the guest scannable', () => {
        expect(res.f5_guest_can_scan_again).not.toBe('charged');
        expect(res.f5_account_used).toBe(0);
    });
    // F6 (fixed): a claim only carries into an account newer than the guest token.
    it('F6: an existing account signing in on the device must not be charged for a guest preview scan', () => {
        expect(res.f6_existing_account_claim.carried).toBe(0);
    });
    it('F7: rollback to cap 1 -> used 3 reads remaining 0, consume exhausted (never negative)', () => {
        expect(res.f7_remaining).toEqual({ used_count: 3, cap_count: 1, remaining: 0 });
        expect(res.f7_consume).toBe('exhausted');
    });
    it('F8: used=1 -> 2 left; legacy+request paths never exceed the cap of 3', () => {
        expect(res.f8_remaining).toBe(2);
        expect(res.f8_legacy).toEqual([true, true, false]);
        expect(res.f8_used).toBe(3);
        expect(['exhausted', 'pending']).toContain(res.f8_request_after_legacy);
    });
    it('F9: a refunded id retried after another request took the slot is refused, usage stays at cap', () => {
        expect(['exhausted', 'pending']).toContain(res.f9_retry_refunded_id);
        expect(res.f9_used).toBe(3);
    });
});
