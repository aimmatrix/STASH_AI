// Task 2.1: spending stays current from the bank. Every call to a bank goes through the injected fake fetch
// (test/support/fakeBank.ts); the real global fetch is replaced by a spy that must never be called.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fastify from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, createRealClock, localAt, toLocalIsoDay } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { completeLink, linkedHistory } from '../src/brain/linking';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { spendToday } from '../src/copy/messages';
import { advanceTo, tickAll } from '../src/scheduler/scheduler';
import { createProviders } from '../src/bank';
import { createMono } from '../src/bank/mono';
import { createTrueLayer } from '../src/bank/truelayer';
import { ConsentError, SyncError } from '../src/bank/types';
import { createVault, KEY_ENV, VaultError } from '../src/bank/vault';
import { completeRelink, MANUAL_MERGE_WINDOW_DAYS, mergeFetched, ON_DEMAND_MIN_MINUTES, syncBank } from '../src/bank/sync';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import type { Deps, OutboundMessage, Txn } from '../src/types';
import { bankWorld, fakeBank, historyAsBankItems, MONO_ACCOUNT, TEST_KEY, TL_REFRESH, TL_ROTATED, type BankItem, type BankWorld } from './support/fakeBank';

const MON = '2026-11-09'; // a Monday
const at = (day: string, hhmm: string) => localAt(day, hhmm).toISOString();
const D = (n: number) => addDays(MON, n);
const spy = { fetch: vi.fn() };
let realFetch: typeof fetch;

beforeEach(() => { realFetch = globalThis.fetch; globalThis.fetch = spy.fetch as unknown as typeof fetch; spy.fetch.mockReset(); });
afterEach(() => { globalThis.fetch = realFetch; });

/** A purchase at the fake bank on `day` (pounds). */
const buy = (id: string, day: string, desc: string, pounds: number, extra: Partial<BankItem> = {}): BankItem => ({
  id, at: `${day}T10:00:00Z`, desc, amount: pounds, type: 'DEBIT', category: 'PURCHASE', ...extra,
});

const say = (w: BankWorld, text: string) => handleInbound(w.deps, { userId: w.userId, text, channel: 'simulator' });
const state = (w: BankWorld) => w.store.require(w.userId);
const spentToday = (w: BankWorld) => refresh(state(w), w.clock.now()).day.spentToday;
const bankTxns = (w: BankWorld) => state(w).txns.filter((t) => t.type !== 'cash_manual');
const outbox = (w: BankWorld) => state(w).outbox;
const links = (ms: OutboundMessage[]) => ms.filter((m) => m.text.includes('/link/'));

/** No test may leave a token in the store file, the logs or a message. */
function expectNoSecrets(w: BankWorld, secrets: string[]) {
  const blob = JSON.stringify(state(w)) + w.logs.join('\n');
  for (const s of secrets) expect(blob, `leaked ${s.slice(0, 8)}…`).not.toContain(s);
}

afterEach(() => { expect(spy.fetch).not.toHaveBeenCalled(); });

// ---------------------------------------------------------------------------
describe('the vault: bank credentials at rest', () => {
  it('seals with AES-256-GCM, the stored value is not the token, and it round-trips', () => {
    const vault = createVault({ [KEY_ENV]: TEST_KEY });
    const stored = vault.seal(TL_REFRESH, 'u_1');
    expect(vault.keyed).toBe(true);
    expect(stored.startsWith('v1.')).toBe(true);
    expect(stored).not.toContain(TL_REFRESH);
    expect(Buffer.from(stored.slice(3), 'base64url').toString('utf8')).not.toContain(TL_REFRESH);
    expect(vault.open(stored, 'u_1')).toBe(TL_REFRESH);
    // A fresh nonce every time: the same token never seals to the same value.
    expect(vault.seal(TL_REFRESH, 'u_1')).not.toBe(stored);
  });

  it('rejects another user, another key and a damaged value', () => {
    const vault = createVault({ [KEY_ENV]: TEST_KEY });
    const stored = vault.seal(TL_REFRESH, 'u_1');
    expect(() => vault.open(stored, 'u_2')).toThrow(VaultError);
    expect(() => createVault({ [KEY_ENV]: 'ff'.repeat(32) }).open(stored, 'u_1')).toThrow(VaultError);
    const raw = Buffer.from(stored.slice(3), 'base64url');
    raw[raw.length - 1] ^= 1;
    expect(() => vault.open(`v1.${raw.toString('base64url')}`, 'u_1')).toThrow(VaultError);
    expect(() => vault.open('v1.AAAA', 'u_1')).toThrow(VaultError);
  });

  it('takes the key as 64 hex characters or as base64', () => {
    const asBase64 = Buffer.from(TEST_KEY, 'hex').toString('base64');
    const stored = createVault({ [KEY_ENV]: asBase64 }).seal('abc', 'u');
    expect(createVault({ [KEY_ENV]: TEST_KEY }).open(stored, 'u')).toBe('abc');
  });

  it('refuses to store a token in clear when the key is missing, outside the simulator and tests', () => {
    const none = createVault({});
    expect(none.keyed).toBe(false);
    expect(none.canStore).toBe(false);
    expect(() => none.seal(TL_REFRESH, 'u_1')).toThrow(/BANK_TOKEN_KEY is not set/);
    // A key of the wrong size is refused too, and the message never repeats it.
    const bad = createVault({ [KEY_ENV]: 'abcd1234' });
    expect(() => bad.seal(TL_REFRESH, 'u_1')).toThrow(/not 32 bytes/);
    try { bad.seal(TL_REFRESH, 'u_1'); } catch (e) { expect(String(e)).not.toContain('abcd1234'); }
  });

  it('keeps a clearly marked plain value only in the simulator (SIMULATOR=1) or a test run', () => {
    const sim = createVault({ SIMULATOR: '1' });
    expect(sim.canStore).toBe(true);
    const stored = sim.seal(TL_REFRESH, 'u_1');
    expect(stored.startsWith('plain.')).toBe(true);
    expect(sim.open(stored, 'u_1')).toBe(TL_REFRESH);
    expect(createVault({ NODE_ENV: 'test' }).canStore).toBe(true);
    expect(createVault({ SIMULATOR: '0' }).canStore).toBe(false);
    // A plain value cannot be read back on a live server.
    expect(() => createVault({}).open(stored, 'u_1')).toThrow(VaultError);
  });
});

// ---------------------------------------------------------------------------
describe('encryption at rest, through the real link path', () => {
  it('linking seals the refresh token: the store (and its file) never holds it, and it opens again', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    const bank = state(w).bank!;
    expect(bank.provider).toBe('truelayer');
    expect(bank.credential!.startsWith('v1.')).toBe(true);
    expect(w.deps.bank!.vault.open(bank.credential!, w.userId)).toBe(TL_REFRESH);
    expect(bank.accounts).toEqual([{ id: 'cur', type: 'TRANSACTION', name: 'CURRENT' }]);
    expectNoSecrets(w, [TL_REFRESH]);

    // The JSON store file is the real "at rest": write it and read it back.
    const dir = mkdtempSync(join(tmpdir(), 'bank-rest-'));
    try {
      const file = join(dir, 'state.json');
      const disk = createStore({ file });
      disk.put(structuredClone(state(w)));
      expect(readFileSync(file, 'utf8')).not.toContain(TL_REFRESH);
      expect(readFileSync(file, 'utf8')).toContain('v1.');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  // Production readiness (R6-2, second lock; Builder F): this pinned the old behaviour, a link that read the history once and then could
  // never be read again or ended. Now the link is ended at the bank, nothing of it is kept, and one line brings a fresh link.
  it('with no key outside the simulator the link is ended at the bank, nothing is kept, and a fresh link is sent', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), noKey: true });
    expect(state(w).bank).toBeUndefined();
    expect(state(w).txns.length).toBe(0);
    expect(w.logs.join('\n')).toContain('live sync is off');
    expect(w.bank.calls).toContain('DELETE auth.truelayer-sandbox.com/api/delete'); // the consent ended at TrueLayer
    expect(state(w).outbox.at(-1)!.text).toMatch(/^That bank link didn't finish on my side\. Tap the link to try again:\nhttps:\/\/stash\.test\/link\/[\w-]+$/);
    expectNoSecrets(w, [TL_REFRESH]);
    const calls = w.bank.calls.length;
    w.bank.items.push(buy('new1', MON, 'PRET A MANGER', 5));
    await advanceTo(w.deps, localAt(MON, '13:30'));
    expect(w.bank.calls.length).toBe(calls); // not one request: there is no credential to read the bank with
    expect(bankTxns(w).some((t) => t.id === 'tl_new1')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
describe('the providers read the bank again (mocked HTTP only)', () => {
  const cfg = { clientId: 'sandbox-x', clientSecret: 's', redirectUri: 'r', live: false };
  const input = { credential: TL_REFRESH, accounts: [{ id: 'cur', type: 'TRANSACTION', name: 'CURRENT' }], ownNames: [], from: MON, to: D(2), tz: 'Europe/London' as const };

  it('TrueLayer: refreshes the token, reads booked and pending payments for the window, hands back a rotated token', async () => {
    const bank = fakeBank(() => new Date(at(D(2), '12:00')));
    bank.rotateTo = TL_ROTATED;
    bank.items.push(
      buy('b1', MON, 'TESCO STORES', 12.5),
      buy('b2', D(2), 'PRET', 4),
      buy('old', addDays(MON, -30), 'OLD', 1),
      buy('p1', D(2), 'TFL', 2.4, { pending: true, ref: 'tfl-77' }),
    );
    const res = await createTrueLayer(cfg, bank.fetch).sync(input);
    expect(res.txns.map((t) => [t.id, t.amount, Boolean(t.pending)]).sort()).toEqual([['tl_b1', -1250, false], ['tl_b2', -400, false], ['tl_p1', -240, true]]);
    expect(res.txns.find((t) => t.id === 'tl_p1')!.ref).toBe('tfl-77');
    expect(res.pendingComplete).toBe(true);
    expect(res.credential).toBe(TL_ROTATED);
    expect(res.currency).toBe('GBP');
    const refresh = new URLSearchParams(bank.tokenBodies[0]);
    expect(refresh.get('grant_type')).toBe('refresh_token');
    expect(refresh.get('refresh_token')).toBe(TL_REFRESH);
    expect(bank.calls.every((c) => /truelayer-sandbox\.com/.test(c))).toBe(true);
  });

  it('TrueLayer: invalid_grant, a 401 on the data and sca_exceeded are consent ended; a 500 is only a failed try', async () => {
    const bank = fakeBank(() => new Date(at(D(2), '12:00')));
    const tl = createTrueLayer(cfg, bank.fetch);
    bank.mode = 'revoked';
    await expect(tl.sync(input)).rejects.toBeInstanceOf(ConsentError);
    bank.mode = 'expired';
    await expect(tl.sync(input)).rejects.toBeInstanceOf(ConsentError);
    bank.mode = 'down';
    const err = await tl.sync(input).catch((e) => e);
    expect(err).toBeInstanceOf(SyncError);
    expect(err).not.toBeInstanceOf(ConsentError);
    expect(String(err.message)).not.toContain(TL_REFRESH);
    // A 403 sca_exceeded on the data is the bank asking for a fresh approval.
    const f = (async (input: RequestInfo | URL) => String(input).includes('/connect/token')
      ? new Response(JSON.stringify({ access_token: 'a' }), { status: 200 })
      : new Response(JSON.stringify({ error: 'sca_exceeded' }), { status: 403 })) as typeof fetch;
    await expect(createTrueLayer(cfg, f).sync(input)).rejects.toBeInstanceOf(ConsentError);
    // A bad client secret (401 on the token call) is OUR problem, not the user's consent.
    const bad = (async () => new Response(JSON.stringify({ error: 'invalid_client' }), { status: 401 })) as typeof fetch;
    const e2 = await createTrueLayer(cfg, bad).sync(input).catch((e) => e);
    expect(e2).toBeInstanceOf(SyncError);
  });

  it('TrueLayer: a bank without pending payments still syncs the booked ones (pendingComplete false)', async () => {
    const bank = fakeBank(() => new Date(at(D(2), '12:00')));
    bank.items.push(buy('b1', MON, 'TESCO', 3));
    const inner = bank.fetch;
    const f = (async (u: RequestInfo | URL, i?: RequestInit) => String(u).endsWith('/pending') ? new Response('{}', { status: 501 }) : inner(u, i)) as typeof fetch;
    const res = await createTrueLayer(cfg, f).sync(input);
    expect(res.txns.map((t) => t.id)).toEqual(['tl_b1']);
    expect(res.pendingComplete).toBe(false);
  });

  it('Mono: reads every page, in the date window, as naira', async () => {
    const bank = fakeBank(() => new Date(at(D(2), '12:00')));
    for (let n = 0; n < 130; n++) bank.monoItems.push({ id: `m${n}`, narration: `POS PURCHASE SHOP ${n}`, amount: 100000 + n, type: 'debit', date: `${D(1)}T10:00:00Z` });
    bank.monoItems.push({ id: 'too-old', narration: 'POS PURCHASE OLD', amount: 5, type: 'debit', date: `${addDays(MON, -20)}T10:00:00Z` });
    const res = await createMono({ secretKey: 'test_sk_x', live: false }, bank.fetch).sync({ ...input, credential: MONO_ACCOUNT, accounts: [], tz: 'Africa/Lagos' });
    expect(res.txns).toHaveLength(130);
    expect(new Set(res.txns.map((t) => t.id)).size).toBe(130);
    expect(res.currency).toBe('NGN');
    expect(bank.calls.filter((c) => c.includes('/transactions'))).toHaveLength(2); // two pages
  });

  it('Mono: "reauthorisation required" is consent ended; other failures are not', async () => {
    const bank = fakeBank(() => new Date(at(D(2), '12:00')));
    const mono = createMono({ secretKey: 'test_sk_x', live: false }, bank.fetch);
    const base = { ...input, credential: MONO_ACCOUNT, accounts: [], tz: 'Africa/Lagos' as const };
    bank.mode = 'reauth';
    await expect(mono.sync(base)).rejects.toBeInstanceOf(ConsentError);
    bank.mode = 'down';
    const err = await mono.sync(base).catch((e) => e);
    expect(err).toBeInstanceOf(SyncError);
    expect(String(err.message)).not.toContain(MONO_ACCOUNT);
  });
});

// ---------------------------------------------------------------------------
const tx = (id: string, date: string, amount: number, description: string, extra: Partial<Txn> = {}): Txn => ({ id, date, amount, description, type: 'card', ...extra });
const cash = (id: string, date: string, pence: number, description = 'LUNCH'): Txn => tx(id, date, -pence, description, { type: 'cash_manual' });
const opts = { pendingComplete: true, mergeCash: true };

describe('mergeFetched: de-duplication and merging (pure)', () => {
  it('a payment that was already stored is never added twice, however many overlapping fetches', () => {
    const first = [tx('tl_1', MON, -500, 'PRET'), tx('tl_2', D(1), -700, 'TESCO')];
    const a = mergeFetched([], first, opts);
    expect(a.added.map((t) => t.id)).toEqual(['tl_1', 'tl_2']);
    const stored = [...a.kept, ...a.added];
    const b = mergeFetched(stored, [...first, tx('tl_3', D(1), -100, 'COFFEE')], opts);
    expect(b.added.map((t) => t.id)).toEqual(['tl_3']);
    expect(b.kept).toHaveLength(2);
    // The very same page twice in one batch.
    expect(mergeFetched([], [first[0], first[0]], opts).added).toHaveLength(1);
  });

  it('pending then booked with the SAME id is one payment, updated in place', () => {
    const pending = tx('tl_9', MON, -900, 'CINEMA', { pending: true, category: 'Entertainment' });
    const r = mergeFetched([pending], [tx('tl_9', D(1), -900, 'CINEMA')], opts);
    expect(r.added).toEqual([]);
    expect(r.kept).toHaveLength(1);
    // It keeps the day it was spent; the booking day is kept beside it.
    expect(r.kept[0]).toMatchObject({ id: 'tl_9', date: MON, bookedOn: D(1), category: 'Entertainment' });
    expect(r.kept[0].pending).toBeUndefined();
  });

  it('pending then booked with a DIFFERENT id: matched by the bank reference, then by amount and wording', () => {
    const byRef = mergeFetched([tx('tlp_a', MON, -900, 'CARD PAYMENT', { pending: true, ref: 'r-1' })], [tx('tl_b', D(1), -900, 'CINEMA LTD', { ref: 'r-1' })], opts);
    expect(byRef.kept.map((t) => t.id)).toEqual(['tl_b']);
    expect(byRef.added).toEqual([]);
    const byWords = mergeFetched([tx('tlp_a', MON, -900, 'Cinema Ltd', { pending: true })], [tx('tl_b', D(2), -900, 'CINEMA LTD')], opts);
    expect(byWords.kept.map((t) => t.id)).toEqual(['tl_b']);
    // Another amount that is no hold being settled, other wording, no reference: not the same payment.
    const other = mergeFetched([tx('tlp_a', MON, -900, 'CINEMA', { pending: true })], [tx('tl_b', D(1), -4000, 'TAXI')], { ...opts, pendingComplete: false });
    expect(other.kept.map((t) => t.id)).toEqual(['tlp_a']);
    expect(other.added.map((t) => t.id)).toEqual(['tl_b']);
  });

  it('a pending payment the bank no longer lists is dropped, unless the pending list was incomplete', () => {
    const pending = tx('tlp_a', MON, -900, 'GONE', { pending: true });
    expect(mergeFetched([pending], [], opts).kept).toEqual([]);
    expect(mergeFetched([pending], [], { ...opts, pendingComplete: false }).kept).toHaveLength(1);
    // Still listed: stays, not added again.
    const again = mergeFetched([pending], [pending], opts);
    expect(again.kept).toHaveLength(1);
    expect(again.added).toEqual([]);
    // A pending payment whose booked copy is already stored is not added back.
    expect(mergeFetched([tx('tl_b', MON, -900, 'X', { ref: 'r' })], [tx('tlp_a', MON, -900, 'X', { pending: true, ref: 'r' })], opts).added).toEqual([]);
  });

  it(`a cash log merges into the bank payment of the same amount within ${MANUAL_MERGE_WINDOW_DAYS} days, either side, and the bank payment is the one kept`, () => {
    expect(MANUAL_MERGE_WINDOW_DAYS).toBe(3);
    // Hardening C3 (MON-9) changed this test: under £30 only a day either side merges (£12 at 3 days apart is kept apart, below); £45
    // keeps the 3 days.
    for (const [offset, pence] of [[0, 1200], [1, 1200], [-1, 1200], [3, 4500], [-3, 4500]] as const) {
      const r = mergeFetched([cash('cash_1', D(2), pence)], [tx('tl_1', D(2 + offset), -pence, 'CAFE NERO')], opts);
      expect(r.merged, `offset ${offset}`).toBe(1);
      expect(r.kept).toEqual([]);
      expect(r.added.map((t) => t.id)).toEqual(['tl_1']);
    }
    expect(mergeFetched([cash('cash_1', D(2), 1200)], [tx('tl_1', D(5), -1200, 'CAFE NERO')], opts).merged).toBe(0);
    expect(mergeFetched([cash('cash_1', D(2), 1200)], [tx('tl_1', D(4), -1200, 'CAFE NERO')], opts).merged).toBe(0);
    // Four days apart, another amount, or a pound of difference: kept apart.
    expect(mergeFetched([cash('cash_1', D(2), 1200)], [tx('tl_1', D(6), -1200, 'X')], opts).merged).toBe(0);
    expect(mergeFetched([cash('cash_1', D(2), 1200)], [tx('tl_1', D(2), -1300, 'X')], opts).merged).toBe(0);
    // Money in, or a move between own accounts, is never a cash spend.
    expect(mergeFetched([cash('cash_1', D(2), 1200)], [tx('tl_1', D(2), 1200, 'REFUND')], opts).merged).toBe(0);
    expect(mergeFetched([cash('cash_1', D(2), 1200)], [tx('tl_1', D(2), -1200, 'TO SAVINGS', { type: 'transfer_own' })], opts).merged).toBe(0);
  });

  it('when unsure it keeps both: two payments could be the log, two logs could be the payment, or the payment was here before the log', () => {
    const twoBank = mergeFetched([cash('cash_1', D(2), 1200)], [tx('tl_1', D(2), -1200, 'A'), tx('tl_2', D(3), -1200, 'B')], opts);
    expect(twoBank.merged).toBe(0);
    expect(twoBank.added.map((t) => t.id)).toEqual(['tl_1', 'tl_2']); // both payments kept, neither marked as the log
    expect(twoBank.kept.map((t) => t.id)).toEqual(['cash_1']);
    const twoCash = mergeFetched([cash('cash_1', D(2), 1200), cash('cash_2', D(2), 1200)], [tx('tl_1', D(2), -1200, 'A')], opts);
    expect(twoCash.merged).toBe(0);
    expect(twoCash.added.map((t) => t.cashMatched)).toEqual([undefined]); // the payment is not marked as either log
    expect(twoCash.kept).toHaveLength(2);
    // A payment of the same amount that was already stored competes for the log: not sure which it is.
    const earlier = mergeFetched([cash('cash_1', D(2), 1200), tx('tl_0', D(1), -1200, 'EARLIER')], [tx('tl_1', D(2), -1200, 'NEW')], opts);
    expect(earlier.merged).toBe(0);
    // A payment already stored is never merged into a log made later (it is not "arriving").
    const stored = mergeFetched([cash('cash_1', D(2), 1200), tx('tl_0', D(2), -1200, 'ALREADY')], [], opts);
    expect(stored.merged).toBe(0);
    expect(stored.kept.map((t) => t.id)).toEqual(['cash_1', 'tl_0']);
  });

  it('does not merge when the bank is in another currency', () => {
    expect(mergeFetched([cash('cash_1', D(2), 1200)], [tx('tl_1', D(2), -1200, 'A')], { ...opts, mergeCash: false }).merged).toBe(0);
  });

  it('linking again: payments the new connection gives new ids are matched by day, amount and wording, one for one', () => {
    const stored = [tx('old_1', MON, -500, 'PRET'), tx('old_2', MON, -500, 'PRET'), cash('cash_1', D(1), 800, 'TAXI')];
    const fetched = [tx('new_1', MON, -500, 'Pret'), tx('new_2', MON, -500, 'PRET'), tx('new_3', MON, -500, 'PRET'), tx('new_4', D(2), -100, 'COFFEE')];
    const r = mergeFetched(stored, fetched, { ...opts, contentDedupe: true });
    expect(r.added.map((t) => t.id)).toEqual(['new_3', 'new_4']); // a THIRD identical payment really is new
    expect(r.kept).toHaveLength(3); // nothing removed, the cash log stays
  });
});

// ---------------------------------------------------------------------------
describe('daily sync end to end (virtual clock)', () => {
  it('lands new payments at the 13:00 slot, changes "spent today", and a re-fetch of overlapping days adds nothing', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra: [buy('a1', MON, 'PRET A MANGER', 4.5), buy('a2', MON, 'TESCO STORES 3317', 11.2)] });
    const before = state(w).txns.length;
    expect(spentToday(w)).toBe(0);
    await advanceTo(w.deps, localAt(MON, '13:30'));
    expect(spentToday(w)).toBe(450 + 1120);
    expect(state(w).txns.length).toBe(before + 2);
    expect(state(w).bank!.lastSyncDay).toBe(MON);

    // Next day: the bank repeats yesterday's payments (overlap) and adds one.
    w.bank.items.push(buy('a3', D(1), 'GREGGS', 3));
    await advanceTo(w.deps, localAt(D(1), '13:30'));
    expect(state(w).txns.length).toBe(before + 3);
    expect(new Set(state(w).txns.map((t) => t.id)).size).toBe(state(w).txns.length);
    expect(spentToday(w)).toBe(300);
    expectNoSecrets(w, [TL_REFRESH]);
  });

  it('pending then booked through the adapter: counted once on every day', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    w.bank.items.push(buy('p1', MON, 'CARD PAYMENT TO CINEMA', 9, { pending: true, ref: 'cin-1' }));
    await advanceTo(w.deps, localAt(MON, '13:30'));
    expect(state(w).txns.filter((t) => t.pending)).toHaveLength(1);
    expect(spentToday(w)).toBe(900);

    // Tuesday the bank books it under a new id, a day later.
    w.bank.items = w.bank.items.filter((i) => i.id !== 'p1');
    w.bank.items.push(buy('b1', D(1), 'CINEMA LTD', 9, { ref: 'cin-1' }));
    await advanceTo(w.deps, localAt(D(1), '13:30'));
    const cinema = state(w).txns.filter((t) => t.amount === -900);
    expect(cinema).toHaveLength(1);
    expect(cinema[0]).toMatchObject({ id: 'tl_b1', date: MON, bookedOn: D(1) });
    expect(cinema[0].pending).toBeUndefined();
    expect(spentToday(w)).toBe(0); // it was Monday's spending, counted on Monday only

    // A payment that was pending and then cancelled disappears.
    w.bank.items.push(buy('p2', D(1), 'HOLD AT HOTEL', 80, { pending: true }));
    await advanceTo(w.deps, localAt(D(1), '14:30') );
    expect(state(w).txns.some((t) => t.description === 'HOLD AT HOTEL')).toBe(false); // the 13:00 sync is past: not read yet
    await advanceTo(w.deps, localAt(D(2), '13:30'));
    expect(state(w).txns.some((t) => t.description === 'HOLD AT HOTEL')).toBe(true);
    w.bank.items = w.bank.items.filter((i) => i.id !== 'p2');
    await advanceTo(w.deps, localAt(D(3), '13:30'));
    expect(state(w).txns.some((t) => t.description === 'HOLD AT HOTEL')).toBe(false);
  });

  it('a rotated refresh token replaces the old one (sealed), and the next sync uses it', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    w.bank.rotateTo = TL_ROTATED;
    await advanceTo(w.deps, localAt(MON, '13:30'));
    expect(w.deps.bank!.vault.open(state(w).bank!.credential!, w.userId)).toBe(TL_ROTATED);
    await advanceTo(w.deps, localAt(D(1), '13:30'));
    expect(state(w).bank!.status).toBe('ok');
    expect(w.bank.tokenBodies.map((b) => new URLSearchParams(b).get('refresh_token')).filter(Boolean)).toEqual([TL_REFRESH, TL_ROTATED]);
    expectNoSecrets(w, [TL_REFRESH, TL_ROTATED]);
  });

  it('a bank that is down fails the try quietly: nothing changes, no text, and the next day catches up', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra: [buy('a1', MON, 'PRET', 4), buy('a2', D(1), 'TESCO', 6)] });
    const sent = outbox(w).length;
    w.bank.mode = 'down';
    await advanceTo(w.deps, localAt(MON, '13:30'));
    expect(state(w).bank!.status).toBe('ok');
    expect(state(w).bank!.lastSyncDay).toBe(MON); // still the link day
    expect(spentToday(w)).toBe(0);
    expect(outbox(w).length).toBe(sent);
    w.bank.mode = 'ok';
    await advanceTo(w.deps, localAt(D(1), '13:30'));
    expect(bankTxns(w).filter((t) => t.id === 'tl_a1' || t.id === 'tl_a2')).toHaveLength(2);
    expect(spentToday(w)).toBe(600);
  });
});

// ---------------------------------------------------------------------------
describe('expired or revoked consent: one re-link text, then sync stops until they link again', () => {
  it('invalid_grant at the 13:00 slot: marked, one re-link text that day, no repeats, no more calls to the bank', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    w.bank.mode = 'revoked';
    const before = outbox(w).length;
    await advanceTo(w.deps, localAt(MON, '13:30'));
    const bank = state(w).bank!;
    expect(bank.status).toBe('needs_relink');
    const sent = outbox(w).slice(before);
    expect(sent.map((m) => m.kind)).toEqual(['link']);
    expect(sent[0].text).toContain(`https://stash.test/link/${bank.relinkToken}`);
    expect(bank.relinkOwed).toBe(false);
    expect(bank.relinkSentAt).toBeDefined();
    expect(state(w).flags.lastProactiveDay).toBe(MON); // it IS the day's one proactive message

    // Eight more days: never texted again, never asked the bank again.
    const asked = w.bank.calls.length;
    await advanceTo(w.deps, localAt(D(8), '23:00'));
    expect(links(outbox(w).slice(before))).toHaveLength(1);
    expect(w.bank.calls.length).toBe(asked);
    expectNoSecrets(w, [TL_REFRESH]);
  });

  it('a 401 on the data call is the same; the text respects the daily rule (the day was used, so it goes the next allowed day, once)', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    w.bank.mode = 'expired';
    state(w).flags.lastProactiveDay = MON; // the day's message has gone
    w.store.put(state(w));
    const before = outbox(w).length;
    await advanceTo(w.deps, localAt(MON, '23:00'));
    expect(state(w).bank!.status).toBe('needs_relink');
    expect(links(outbox(w).slice(before))).toHaveLength(0);
    expect(state(w).bank!.relinkOwed).toBe(true);
    await advanceTo(w.deps, localAt(D(1), '09:00'));
    expect(links(outbox(w).slice(before))).toHaveLength(1);
    expect(state(w).bank!.relinkOwed).toBe(false);
    await advanceTo(w.deps, localAt(D(5), '23:00'));
    expect(links(outbox(w).slice(before))).toHaveLength(1);
  });

  it('found out in quiet hours (an on-demand read at 22:00): nothing is sent then, the text goes first thing', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '22:00') });
    w.bank.mode = 'revoked';
    const before = outbox(w).length;
    w.setNow(at(MON, '22:30'));
    const reply = await say(w, 'what did I spend today?');
    expect(reply).toHaveLength(1);
    expect(state(w).bank!.status).toBe('needs_relink');
    expect(links(outbox(w).slice(before))).toHaveLength(0);
    await advanceTo(w.deps, localAt(D(1), '07:59'));
    expect(links(outbox(w).slice(before))).toHaveLength(0);
    await advanceTo(w.deps, localAt(D(1), '08:05'));
    const texts = links(outbox(w).slice(before));
    expect(texts).toHaveLength(1);
    expect(texts[0].at).toBe(at(D(1), '08:00'));
  });

  it('asking for the link in the chat sends it, and the unprompted text is no longer owed', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    w.bank.mode = 'revoked';
    state(w).flags.lastProactiveDay = MON;
    await advanceTo(w.deps, localAt(MON, '13:30'));
    expect(state(w).bank!.relinkOwed).toBe(true);
    const reply = await say(w, 'reconnect');
    expect(reply).toHaveLength(1);
    expect(reply[0].text).toContain(`/link/${state(w).bank!.relinkToken}`);
    expect(state(w).bank!.relinkOwed).toBe(false);
    await advanceTo(w.deps, localAt(D(3), '23:00'));
    expect(outbox(w).filter((m) => m.text.includes(state(w).bank!.relinkToken!))).toHaveLength(1); // only the one they asked for
  });

  it('Mono "reauthorisation required" is handled the same way for a Nigerian user', async () => {
    const t = at(MON, '09:00');
    const store = createStore();
    const clock = createClock(t);
    const bank = fakeBank(() => clock.now());
    const env = { MONO_SECRET_KEY: 'test_sk_x', BANK_TOKEN_KEY: TEST_KEY };
    const deps: Deps = {
      store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test',
      bank: { providers: createProviders(env, bank.fetch, () => clock.now()), vault: createVault(env) },
    };
    const { userId } = await onboardUser(deps, { name: 'Ada', phone: '+2348012345678', personaId: 'bank', consent: true, email: 'ada@example.com' });
    await completeLink(deps, store.require(userId), {
      provider: 'mono', institution: 'GTBank', currency: 'NGN', txns: [],
      accounts: [{ id: MONO_ACCOUNT, name: 'ADA', type: 'ACCOUNT', currency: 'NGN', balance: 0, used: true }], credential: MONO_ACCOUNT,
    });
    const s = store.require(userId);
    s.onboarding!.step = 'done';
    s.profile.paidAt = t;
    expect(s.bank!.credential).not.toContain(MONO_ACCOUNT);
    bank.monoItems.push({ id: 'm1', narration: 'POS PURCHASE SHOPRITE LEKKI', amount: 250000, type: 'debit', date: `${MON}T11:00:00Z` });
    await advanceTo(deps, localAt(MON, '13:30', 'Africa/Lagos'));
    expect(store.require(userId).txns.map((x) => x.id)).toEqual(['mono_m1']);
    bank.mode = 'reauth';
    bank.monoItems.push({ id: 'm2', narration: 'POS PURCHASE SPAR', amount: 90000, type: 'debit', date: `${D(1)}T11:00:00Z` });
    const before = store.require(userId).outbox.length;
    await advanceTo(deps, localAt(D(1), '13:30', 'Africa/Lagos'));
    expect(store.require(userId).bank!.status).toBe('needs_relink');
    const sent = store.require(userId).outbox.slice(before);
    expect(sent.map((m) => m.kind)).toEqual(['link']);
    expect(store.require(userId).txns.map((x) => x.id)).toEqual(['mono_m1']);
    expect(JSON.stringify(store.require(userId))).not.toContain(MONO_ACCOUNT);
  });
});

// ---------------------------------------------------------------------------
describe('the FIRST link keeps cash logs typed before it, and merges them like the sync does', () => {
  // The chat cannot log cash at the link steps today (it nudges them to link), so the logs are put in the store as logSpend makes
  // them: the guard is for any state that holds cash logs when the first link lands (an import, an older save, a future flow).
  const logBeforeLink = (logs: [string, number][], items: BankItem[]) => async (deps: Deps, userId: string, bank: { items: BankItem[] }) => {
    bank.items.push(...items); // at the bank already: the link's 12 months bring them in
    const state = deps.store.require(userId);
    logs.forEach(([what, pence], n) => state.txns.push({ id: `cash_pre_${n}`, date: MON, amount: -pence, description: what.toUpperCase(), type: 'cash_manual', category: 'Food' }));
    deps.store.put(state);
  };

  it('a log that matches one imported payment is merged into it; a log that matches none stays; nothing is doubled', async () => {
    const w = await bankWorld({
      clock: 'virtual', start: at(MON, '09:00'),
      beforeLink: logBeforeLink([['lunch', 1200], ['haircut', 800]], [buy('l1', D(-1), 'PRET A MANGER', 12)]),
    });
    const s = state(w);
    expect(s.txns.filter((t) => t.type === 'cash_manual').map((t) => [t.id, t.amount])).toEqual([['cash_pre_1', -800]]);
    expect(s.txns.filter((t) => t.amount === -1200 && t.date >= D(-3)).map((t) => [t.id, t.cashMatched])).toEqual([['tl_l1', true]]);
    const ids = s.txns.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(bankTxns(w)).toHaveLength(historyAsBankItems('sam', MON).length + 1);
  });

  it('linkedHistory: with no cash logs it is exactly the bank history; in another currency the logs stay but are not merged', () => {
    const imported: Txn[] = [{ id: 'tl_1', date: D(-1), amount: -1200, description: 'PRET', type: 'card' }, { id: 'tl_1', date: D(-1), amount: -1200, description: 'PRET', type: 'card' }];
    const plain = linkedHistory([{ id: 'old', date: D(-2), amount: -500, description: 'X', type: 'card' }], imported, { mergeCash: true, today: MON });
    expect(plain.txns).toBe(imported); // untouched (the demo and simulator flows)
    expect(plain.cash).toEqual([]);
    const log: Txn = { id: 'c', date: MON, amount: -1200, description: 'LUNCH', type: 'cash_manual' };
    const other = linkedHistory([log], imported.slice(0, 1), { mergeCash: false, today: MON });
    expect(other.cash).toEqual([log]);
    expect(other.txns.map((t) => t.cashMatched)).toEqual([undefined]);
  });

  it('two imported payments that could be the log: both kept, the log kept', async () => {
    const w = await bankWorld({
      clock: 'virtual', start: at(MON, '09:00'),
      beforeLink: logBeforeLink([['lunch', 700]], [buy('m1', D(-1), 'LEON', 7), buy('m2', D(-1), 'GREGGS', 7)]),
    });
    const s = state(w);
    expect(s.txns.filter((t) => t.amount === -700 && t.date >= D(-1)).map((t) => t.id).sort()).toEqual(['cash_pre_0', 'tl_m1', 'tl_m2']);
    expect(s.bank).not.toHaveProperty('ambiguousMerges'); // task 4.4: the count was never read, so it is gone
  });
});

// ---------------------------------------------------------------------------
describe('linking again keeps their cash logs and adds nothing twice', () => {
  async function app(w: BankWorld) {
    const server = fastify();
    await server.register(formbody);
    registerLinkRoutes(server, { deps: w.deps, providers: w.deps.bank!.providers, env: w.env, baseUrl: 'https://stash.test' });
    return server;
  }

  it('the re-link page goes to the bank, the way back merges: cash log stays, payments by id are not doubled, syncing resumes', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra: [buy('a1', MON, 'PRET A MANGER', 4.5)] });
    await advanceTo(w.deps, localAt(MON, '13:30'));
    await say(w, 'spent £8 cash on a haircut');
    const cashLog = state(w).txns.find((t) => t.type === 'cash_manual')!;
    expect(cashLog.amount).toBe(-800);
    w.bank.mode = 'revoked';
    await advanceTo(w.deps, localAt(D(1), '13:30'));
    const token = state(w).bank!.relinkToken!;
    const idsBefore = state(w).txns.map((t) => t.id).sort();

    const server = await app(w);
    const go = await server.inject({ method: 'GET', url: `/link/${token}` });
    expect(go.statusCode).toBe(302);
    expect(String(go.headers.location)).toContain(`state=${token}`);
    expect(String(go.headers.location)).toContain('auth.truelayer-sandbox.com');

    w.bank.mode = 'ok';
    w.bank.refreshToken = TL_ROTATED; // a new connection has a new refresh token
    w.bank.items.push(buy('a2', MON, 'GREGGS', 3)); // happened while the link was down
    const back = await server.inject({ method: 'GET', url: `/link/${token}/back?code=fresh&state=${token}` });
    expect(back.statusCode).toBe(200);
    expect(back.body).toContain('Bank linked again');

    const after = state(w);
    expect(after.bank!.status).toBe('ok');
    expect(after.bank!.relinkToken).toBeUndefined();
    expect(after.bank!.relinkOwed).toBeFalsy();
    expect(w.deps.bank!.vault.open(after.bank!.credential!, w.userId)).toBe(TL_ROTATED);
    expect(after.txns.find((t) => t.id === cashLog.id)).toMatchObject({ amount: -800, type: 'cash_manual' });
    const ids = after.txns.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    // 12 months re-read: the only new payment is the one that really is new.
    expect(ids.filter((id) => !idsBefore.includes(id))).toEqual(['tl_a2']);
    expect(after.outbox.at(-1)!.text).toContain("You're linked again");

    // The used link cannot be replayed, and the daily sync works again.
    expect((await server.inject({ method: 'GET', url: `/link/${token}/back?code=x&state=${token}` })).statusCode).toBe(404);
    w.bank.items.push(buy('a3', D(2), 'COSTA', 3.2));
    await advanceTo(w.deps, localAt(D(2), '13:30'));
    expect(state(w).txns.some((t) => t.id === 'tl_a3')).toBe(true);
    expectNoSecrets(w, [TL_REFRESH, TL_ROTATED]);
  });

  it('a new connection that gives the same payments NEW ids still adds nothing twice (same day, amount and wording)', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra: [buy('a1', MON, 'PRET A MANGER', 4.5), buy('a1b', MON, 'PRET A MANGER', 4.5)] });
    await advanceTo(w.deps, localAt(MON, '13:30'));
    await say(w, 'spent £8 cash on a haircut');
    const count = state(w).txns.length;
    w.bank.mode = 'revoked';
    await advanceTo(w.deps, localAt(D(1), '13:30'));
    // The bank hands out fresh ids for every payment on the new connection.
    w.bank.items = w.bank.items.map((i) => ({ ...i, id: `n-${i.id}` }));
    w.bank.mode = 'ok';
    const server = await app(w);
    const token = state(w).bank!.relinkToken!;
    await server.inject({ method: 'GET', url: `/link/${token}` });
    await server.inject({ method: 'GET', url: `/link/${token}/back?code=fresh&state=${token}` });
    expect(state(w).txns.length).toBe(count);
    expect(state(w).txns.filter((t) => t.type === 'cash_manual')).toHaveLength(1);
    expect(state(w).txns.filter((t) => t.date === MON && t.amount === -450)).toHaveLength(2);
  });

  it('a bank in another currency is refused with a plain reason, and the link stays valid', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    w.bank.mode = 'revoked';
    await advanceTo(w.deps, localAt(MON, '13:30'));
    const bank = state(w).bank!;
    const token = bank.relinkToken!;
    await expect(completeRelink(w.deps, state(w), {
      provider: 'truelayer', institution: 'X', currency: 'NGN', txns: [], accounts: [], credential: 'x',
    })).rejects.toThrow(/same currency/);
    expect(state(w).bank!.status).toBe('needs_relink');
    expect(state(w).bank!.relinkToken).toBe(token);
  });
});

// ---------------------------------------------------------------------------
describe('manual logs and bank payments, through the chat and the sync', () => {
  it('"I spent 12 on lunch" and the same £12 arriving from the bank count once', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra: [buy('l1', MON, 'LEON RESTAURANTS', 12)] });
    await advanceTo(w.deps, localAt(MON, '12:00'));
    await say(w, 'I spent £12 on lunch');
    expect(spentToday(w)).toBe(1200);
    await advanceTo(w.deps, localAt(MON, '13:30'));
    expect(spentToday(w)).toBe(1200); // not 2400
    expect(state(w).txns.filter((t) => t.amount === -1200)).toHaveLength(1);
    expect(state(w).txns.filter((t) => t.amount === -1200)[0].id).toBe('tl_l1'); // the bank payment is the one kept
    expect(state(w).txns.some((t) => t.type === 'cash_manual')).toBe(false);
  });

  it('the bank date a day later: logged Monday evening, booked Tuesday, merged on Tuesday\'s sync', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra: [buy('l1', D(1), 'LEON RESTAURANTS', 12)] });
    await advanceTo(w.deps, localAt(MON, '19:00'));
    await say(w, 'I spent £12 on dinner');
    const recent = (t: Txn) => t.amount === -1200 && t.date >= MON;
    expect(state(w).txns.filter(recent)).toHaveLength(1);
    await advanceTo(w.deps, localAt(D(1), '13:30'));
    const lunch = state(w).txns.filter(recent);
    expect(lunch).toHaveLength(1);
    expect(lunch[0]).toMatchObject({ id: 'tl_l1', date: D(1) });
    expect(state(w).bank).not.toHaveProperty('ambiguousMerges');
  });

  it('two bank payments of £12 and one log: both kept, nothing merged', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra: [buy('l1', D(1), 'LEON', 12), buy('l2', D(1), 'PRET', 12)] });
    await say(w, 'I spent £12 on lunch');
    await advanceTo(w.deps, localAt(D(1), '13:30'));
    expect(state(w).txns.filter((t) => t.amount === -1200)).toHaveLength(3);
    expect(state(w).txns.filter((t) => t.type === 'cash_manual')).toHaveLength(1);
    expect(state(w).bank).not.toHaveProperty('ambiguousMerges');
  });

  it('a log of another amount is left alone', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra: [buy('l1', MON, 'LEON', 12.5)] });
    await say(w, 'I spent £12 on lunch');
    await advanceTo(w.deps, localAt(MON, '13:30'));
    expect(state(w).txns.filter((t) => t.type === 'cash_manual')).toHaveLength(1);
    expect(spentToday(w)).toBe(1200 + 1250);
  });
});

// ---------------------------------------------------------------------------
describe('old days arrive late: they land silently', () => {
  it('a payment dated days ago that the bank only shows now adds no message, no alert and no held text', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    await advanceTo(w.deps, localAt(D(4), '11:00'));
    const sent = outbox(w).length;
    const flags = structuredClone(state(w).flags);
    // A huge payment from Tuesday (the bank was slow) and a credit from Wednesday only show on Friday.
    w.bank.items.push(
      buy('late1', D(1), 'SOFA WORLD', 4000),
      { id: 'late2', at: `${D(2)}T09:00:00Z`, desc: 'ACME LTD SALARY', amount: 900, type: 'CREDIT', category: 'CREDIT' },
    );
    await advanceTo(w.deps, localAt(D(4), '13:30'));
    expect(state(w).txns.some((t) => t.id === 'tl_late1')).toBe(true);
    expect(state(w).txns.some((t) => t.id === 'tl_late2')).toBe(true);
    const newMessages = outbox(w).slice(sent);
    expect(newMessages.filter((m) => ['over_alert', 'income_landed', 'question'].includes(m.kind))).toEqual([]);
    expect(state(w).flags.heldPay ?? []).toEqual([]);
    expect(state(w).flags.overAlertDay).toBe(flags.overAlertDay);
    expect(state(w).flags.heldOverAlert).toBeFalsy();
  });

  it('a payment dated TODAY still goes through the usual rules (an over-budget alert)', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra: [buy('big', MON, 'SOFA WORLD', 4000)] });
    const sent = outbox(w).length;
    await advanceTo(w.deps, localAt(MON, '13:30'));
    expect(outbox(w).slice(sent).map((m) => m.kind)).toContain('over_alert');
  });

  it('real clock after three days of downtime: the missed days land silently, today\'s payment is treated as new', async () => {
    const w = await bankWorld({ clock: 'real', start: at(MON, '09:00'), extra: [buy('d1', D(1), 'TESCO', 20), buy('d2', D(2), 'TESCO', 21), buy('d3', D(3), 'TESCO', 22)] });
    w.setNow(at(MON, '09:05'));
    await tickAll(w.deps, w.clock.now()); // first sight of the user
    const sent = outbox(w).length;
    w.setNow(at(D(3), '14:00')); // the service was down since Monday
    await tickAll(w.deps, w.clock.now());
    expect(bankTxns(w).filter((t) => ['tl_d1', 'tl_d2', 'tl_d3'].includes(t.id))).toHaveLength(3);
    expect(outbox(w).slice(sent).filter((m) => ['over_alert', 'income_landed', 'question'].includes(m.kind))).toEqual([]);
    expect(spentToday(w)).toBe(2200);
  });
});

// ---------------------------------------------------------------------------
describe('on demand: "what did I spend today"', () => {
  it('reads the bank again first, not more often than the minimum gap, and lands quietly', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra: [buy('n1', MON, 'PRET A MANGER', 6, { appearsAt: at(MON, '10:00') })] });
    const asked = () => w.bank.calls.filter((c) => c.endsWith('/connect/token')).length;
    const base = asked();
    w.setNow(at(MON, '09:30'));
    const first = await say(w, 'what did I spend today?');
    expect(asked()).toBe(base + 1);
    expect(spentToday(w)).toBe(0);

    w.setNow(at(MON, '10:12')); // the payment is at the bank now
    const sent = outbox(w).length;
    const reply = await say(w, 'what did I spend today?');
    expect(asked()).toBe(base + 2);
    expect(spentToday(w)).toBe(600);
    expect(reply[0].text).toBe(spendToday({ day: refresh(state(w), w.clock.now()).day }));
    expect(reply[0].text).not.toBe(first[0].text);
    expect(outbox(w).slice(sent).map((m) => m.kind)).toEqual(['reply']); // the figure is the reply: no separate alert

    w.setNow(at(MON, '10:15'));
    await say(w, 'what did I spend today?');
    expect(asked()).toBe(base + 2); // 3 minutes later: not read again
    expect(ON_DEMAND_MIN_MINUTES).toBe(10);
    w.setNow(at(MON, '10:30'));
    await say(w, 'what did I spend today?');
    expect(asked()).toBe(base + 3);
  });

  it('syncBank is the one function: a user with no bank link is skipped, and a failure never breaks the reply', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    expect((await syncBank(w.deps, 'nobody', w.clock.now())).status).toBe('skipped');
    w.bank.mode = 'down';
    w.setNow(at(MON, '11:00'));
    const reply = await say(w, 'what did I spend today?');
    expect(reply).toHaveLength(1);
    expect(state(w).bank!.status).toBe('ok');
  });
});

// ---------------------------------------------------------------------------
describe('a two-week run: the daily sync moves "spent today" and the Sunday review; the real clock tells the same story', () => {
  const DAYS = 14;
  const paid = (k: number) => [450 + 25 * k, 1120 + 40 * (k % 4)];
  const ledger = (): BankItem[] => Array.from({ length: DAYS }, (_, k) => [
    buy(`k${k}a`, D(k), 'PRET A MANGER', paid(k)[0] / 100),
    buy(`k${k}b`, D(k), 'TESCO STORES 3317', paid(k)[1] / 100),
  ]).flat();

  const runs: Record<string, ReturnType<typeof doRun>> = {};
  const run = (clock: 'virtual' | 'real') => (runs[clock] ??= doRun(clock));
  async function doRun(clock: 'virtual' | 'real') {
    const w = await bankWorld({ clock, start: at(MON, '09:00'), extra: ledger() });
    const perDay: number[] = [];
    const sundays: string[] = [];
    if (clock === 'virtual') {
      for (let k = 0; k < DAYS; k++) {
        await advanceTo(w.deps, localAt(D(k), '13:30'));
        perDay.push(spentToday(w));
      }
      await advanceTo(w.deps, localAt(D(DAYS - 1), '23:00'));
    } else {
      w.setNow(at(MON, '09:00'));
      await tickAll(w.deps, w.clock.now());
      for (let k = 0; k < DAYS; k++) {
        for (const hhmm of ['08:00', '08:30', '13:00', '13:30', '18:00', '20:30']) {
          if (k === 0 && hhmm < '09:00') continue;
          w.setNow(localAt(D(k), hhmm).toISOString());
          await tickAll(w.deps, w.clock.now());
          if (hhmm === '13:30') perDay.push(spentToday(w));
        }
      }
    }
    for (const m of outbox(w)) if (m.kind === 'weekly_review') sundays.push(m.text);
    return { w, perDay, sundays };
  }

  it('virtual clock: each day\'s sync changes spent today to that day\'s payments; two Sunday reviews cover the weeks', async () => {
    const { w, perDay, sundays } = await run('virtual');
    expect(perDay).toEqual(Array.from({ length: DAYS }, (_, k) => paid(k)[0] + paid(k)[1]));
    expect(new Set(perDay).size).toBeGreaterThan(8); // it really moved day by day
    expect(sundays).toHaveLength(2);
    expect(bankTxns(w).filter((t) => /^tl_k/.test(t.id))).toHaveLength(DAYS * 2);
    expect(state(w).bank!.lastSyncDay).toBe(D(DAYS - 1));
    expectNoSecrets(w, [TL_REFRESH]);
  });

  it('CLOCK_MODE=real with the ticker gives the same per-day totals, the same Sunday review texts and the same payments', async () => {
    const virtual = await run('virtual');
    const real = await run('real');
    expect(real.perDay).toEqual(virtual.perDay);
    expect(real.sundays).toEqual(virtual.sundays);
    const ids = (w: BankWorld) => bankTxns(w).map((t) => t.id).sort();
    expect(ids(real.w)).toEqual(ids(virtual.w));
    const week = (w: BankWorld) => refresh(state(w), localAt(D(DAYS - 1), '23:00'));
    expect(week(real.w).day.spentBeforeToday).toBe(week(virtual.w).day.spentBeforeToday);
    expectNoSecrets(real.w, [TL_REFRESH]);
  });
});

// ---------------------------------------------------------------------------
describe('no live calls', () => {
  it('the injected fetch is the only network path: the global fetch is never touched, and the only hosts asked are the banks\'', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra: [buy('a1', MON, 'PRET', 4)] });
    await advanceTo(w.deps, localAt(MON, '13:30'));
    w.bank.mode = 'revoked';
    await advanceTo(w.deps, localAt(D(1), '13:30'));
    expect(w.bank.calls.length).toBeGreaterThan(5);
    for (const c of w.bank.calls) expect(c).toMatch(/ (auth|api)\.truelayer-sandbox\.com\//);
    expect(spy.fetch).not.toHaveBeenCalled();
  });
});
