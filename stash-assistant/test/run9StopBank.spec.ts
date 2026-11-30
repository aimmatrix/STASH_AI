// Run 9 task 21.3 (R3): STOP keeps the bank, but stops reading it, STOP_BANK_ENABLED=1. STOP stays instant; its one confirmation gains a
// line when a bank is linked. While stopped nothing reads the bank; START reads the missed days silently. REMOVE BANK and its REMOVE answer
// work while stopped (with MULTI_BANK_ENABLED=1). Stopped for STOPPED_DISCONNECT_DAYS: every bank revoked, credentials dropped, payments
// kept, silently; START then asks them to link again. Every bank call goes through the fake bank; the real fetch is a spy never called.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, localAt } from '../src/clock';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { findByRelinkToken } from '../src/brain/linking';
import { banksOf } from '../src/bank/banks';
import { STOPPED_DISCONNECT_DAYS, stopBankOn } from '../src/bank/stopped';
import { advanceTo } from '../src/scheduler/scheduler';
import * as bc from '../src/copy/banks';
import { optedBackIn, optedOut } from '../src/copy/replies';
import type { OutboundMessage } from '../src/types';
import { bankWorld, type BankItem, type BankWorld } from './support/fakeBank';

const MON = '2026-11-09'; // a Monday
const at = (day: string, hhmm: string) => localAt(day, hhmm).toISOString();
const D = (n: number) => addDays(MON, n);
const spy = { fetch: vi.fn() };
let realFetch: typeof fetch;
const TOUCHED = ['STOP_BANK_ENABLED', 'MULTI_BANK_ENABLED', 'BANK_REQUIRED', 'CONSENT_WARN_ENABLED'];
let saved: Record<string, string | undefined> = {};
const setEnv = (vars: Record<string, string | undefined>) => {
  for (const [k, v] of Object.entries(vars)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
};
beforeEach(() => {
  realFetch = globalThis.fetch; globalThis.fetch = spy.fetch as unknown as typeof fetch; spy.fetch.mockReset();
  saved = Object.fromEntries(TOUCHED.map((k) => [k, process.env[k]]));
  setEnv(Object.fromEntries(TOUCHED.map((k) => [k, undefined])));
});
afterEach(() => {
  globalThis.fetch = realFetch;
  setEnv(saved);
  expect(spy.fetch).not.toHaveBeenCalled();
});

const buy = (id: string, day: string, desc: string, pounds: number): BankItem => ({ id, at: `${day}T10:00:00Z`, desc, amount: pounds, type: 'DEBIT', category: 'PURCHASE' });
const state = (w: BankWorld) => w.store.require(w.userId);
const say = (w: BankWorld, text: string) => handleInbound(w.deps, { userId: w.userId, text, channel: 'simulator' });
const texts = (ms: readonly OutboundMessage[]) => ms.map((m) => m.text);
const reads = (w: BankWorld) => w.bank.calls.filter((c) => /\/transactions/.test(c)).length;
const revokes = (w: BankWorld) => w.bank.calls.filter((c) => c.startsWith('DELETE') && c.endsWith('/api/delete')).length;
const world = () => bankWorld({ clock: 'virtual', start: at(MON, '09:00') });

// ---------------------------------------------------------------------------
describe('the switch', () => {
  it('STOP_BANK_ENABLED is on only for exactly "1"; STOPPED_DISCONNECT_DAYS is 30', () => {
    for (const v of [undefined, '', '0', 'true', ' 1', '1 ', 'yes']) expect(stopBankOn({ STOP_BANK_ENABLED: v }), String(v)).toBe(false);
    expect(stopBankOn({ STOP_BANK_ENABLED: '1' })).toBe(true);
    expect(STOPPED_DISCONNECT_DAYS).toBe(30);
  });
});

// ---------------------------------------------------------------------------
describe('the STOP confirmation', () => {
  it('a bank linked: it gains the bank line (REMOVE BANK with several banks on)', async () => {
    setEnv({ STOP_BANK_ENABLED: '1', MULTI_BANK_ENABLED: '1' });
    const w = await world();
    const out = await say(w, 'STOP');
    expect(texts(out)).toEqual([`${optedOut()}\n${bc.stopBankLine()}`]);
    expect(out[0].kind).toBe('optout');
    expect(out[0].text).toContain('Reply REMOVE BANK to disconnect it, or DELETE MY DATA to erase everything.');
    expect(state(w).bank!.credential).toBeDefined(); // STOP is instant and keeps the bank
  });

  it('MULTI_BANK_ENABLED unset (no REMOVE BANK command): the line names only DELETE MY DATA', async () => {
    setEnv({ STOP_BANK_ENABLED: '1' });
    const w = await world();
    expect(texts(await say(w, 'stop'))).toEqual([`${optedOut()}\n${bc.stopBankLineNoRemove()}`]);
  });

  it('no bank linked: the confirmation as before', async () => {
    setEnv({ STOP_BANK_ENABLED: '1', MULTI_BANK_ENABLED: '1' });
    const w = await world();
    const { userId } = await onboardUser(w.deps, { name: 'Ana', phone: '+447700900456', personaId: 'bank', consent: true, email: 'ana@example.com' });
    const out = await handleInbound(w.deps, { userId, text: 'STOP', channel: 'simulator' });
    expect(texts(out)).toEqual([optedOut()]);
  });

  it('switch off: the confirmation as before', async () => {
    setEnv({ MULTI_BANK_ENABLED: '1' });
    const w = await world();
    expect(texts(await say(w, 'STOP'))).toEqual([optedOut()]);
  });

  it('STOP clears every bank\'s owed reconnect text, not only the first', async () => {
    setEnv({ STOP_BANK_ENABLED: '1', MULTI_BANK_ENABLED: '1' });
    const w = await world();
    const s = state(w);
    s.bank!.status = 'needs_relink';
    s.bank!.relinkOwed = true;
    s.moreBanks = [{ ...s.bank!, id: 'b_two', institution: 'Other', relinkOwed: true, accounts: [{ id: 'x2', type: 'TRANSACTION', name: 'Other Current' }] }];
    w.store.put(s);
    await say(w, 'STOP');
    expect(banksOf(state(w)).map((b) => b.relinkOwed)).toEqual([false, false]);
  });
});

// ---------------------------------------------------------------------------
describe('while stopped: no bank read; START reads the missed days silently', () => {
  it('nothing reads the bank while stopped; START lands the missed days with no note, then the 13:00 read carries on', async () => {
    setEnv({ STOP_BANK_ENABLED: '1' });
    const w = await world();
    await say(w, 'STOP');
    const before = reads(w);
    const refreshes = w.bank.refreshes();
    w.bank.items.push(buy('s1', D(1), 'PRET A MANGER', 5), buy('s2', D(2), 'TESCO STORES 2041', 22), buy('s3', D(3), 'BOOTS 114', 7));
    await advanceTo(w.deps, localAt(D(4), '09:00'));
    expect(reads(w)).toBe(before);
    expect(w.bank.refreshes()).toBe(refreshes);
    expect(state(w).txns.some((t) => t.id === 'tl_s1')).toBe(false);

    const outBefore = state(w).outbox.length;
    const out = await say(w, 'START');
    expect(texts(out)).toEqual([optedBackIn()]);
    const ids = state(w).txns.map((t) => t.id);
    for (const id of ['tl_s1', 'tl_s2', 'tl_s3']) expect(ids).toContain(id);
    expect(state(w).outbox.length).toBe(outBefore + 1); // only START's one line: no note, no question about the old days
    expect(state(w).bank!.lastSyncDay).toBe(D(4));

    w.bank.items.push(buy('s4', D(5), 'GREGGS', 3));
    await advanceTo(w.deps, localAt(D(5), '13:30'));
    expect(state(w).txns.some((t) => t.id === 'tl_s4')).toBe(true);
  });

  it('switch off: a stopped person\'s bank is still read at 13:00 (as before)', async () => {
    const w = await world();
    await say(w, 'STOP');
    const before = reads(w);
    w.bank.items.push(buy('s1', D(1), 'PRET A MANGER', 5));
    await advanceTo(w.deps, localAt(D(2), '23:00'));
    expect(reads(w)).toBeGreaterThan(before);
    expect(state(w).txns.some((t) => t.id === 'tl_s1')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
describe('REMOVE BANK while stopped (MULTI_BANK_ENABLED=1)', () => {
  it('"remove bank" asks, a bare REMOVE disconnects: revoked, the record gone, the payments kept; replies go to the stopped number', async () => {
    setEnv({ STOP_BANK_ENABLED: '1', MULTI_BANK_ENABLED: '1' });
    const w = await world();
    await say(w, 'STOP');
    const paid = state(w).txns.filter((t) => t.type !== 'cash_manual').length;
    const ask = await say(w, 'REMOVE BANK');
    expect(ask).toHaveLength(1);
    expect(ask[0].kind).toBe('optout');
    expect(ask[0].text).toBe(bc.removeAsk('MOCK BANK'));
    const done = await say(w, 'REMOVE');
    expect(done).toHaveLength(1);
    expect(done[0].kind).toBe('optout');
    expect(done[0].text).toMatch(/^Done, MOCK BANK is disconnected\./);
    expect(revokes(w)).toBe(1);
    expect(banksOf(state(w))).toHaveLength(0);
    expect(state(w).txns.filter((t) => t.type !== 'cash_manual')).toHaveLength(paid);
    expect(state(w).profile.stopped).toBe(true);
  });

  it('a wrong word cancels; "my banks" and any other text still get nothing while stopped', async () => {
    setEnv({ STOP_BANK_ENABLED: '1', MULTI_BANK_ENABLED: '1' });
    const w = await world();
    await say(w, 'STOP');
    await say(w, 'remove bank');
    expect(await say(w, 'yes but wait')).toHaveLength(0);
    expect(await say(w, 'REMOVE')).toHaveLength(0);
    expect(banksOf(state(w))).toHaveLength(1);
    // (30 Nov 2026: a plain yes to "Reply REMOVE" confirms, stopped or not.)
    await say(w, 'remove bank');
    expect((await say(w, 'yep'))[0].text).toContain('disconnected');
    expect(banksOf(state(w))).toHaveLength(0);
    expect(await say(w, 'my banks')).toHaveLength(0);
    expect(await say(w, 'add a bank')).toHaveLength(0);
    expect(await say(w, 'what can I spend today')).toHaveLength(0);
  });

  it('the last bank with BANK_REQUIRED=1 while stopped: removed, and no link is sent', async () => {
    setEnv({ STOP_BANK_ENABLED: '1', MULTI_BANK_ENABLED: '1', BANK_REQUIRED: '1' });
    const w = await world();
    await say(w, 'STOP');
    await say(w, 'remove bank');
    const done = await say(w, 'REMOVE');
    expect(done[0].text).not.toContain('/link/');
  });

  it('switch off: "remove bank" while stopped gets nothing (as before)', async () => {
    setEnv({ MULTI_BANK_ENABLED: '1' });
    const w = await world();
    await say(w, 'STOP');
    expect(await say(w, 'remove bank')).toHaveLength(0);
    expect(await say(w, 'REMOVE')).toHaveLength(0);
    expect(banksOf(state(w))).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
describe(`stopped for ${STOPPED_DISCONNECT_DAYS} days`, () => {
  it('every bank is revoked and its credential dropped, silently; payments stay; START asks them to link again with the link', async () => {
    setEnv({ STOP_BANK_ENABLED: '1' });
    const w = await world();
    await say(w, 'STOP');
    const paid = state(w).txns.filter((t) => t.type !== 'cash_manual').map((t) => t.id).sort();
    const outBefore = state(w).outbox.length;
    await advanceTo(w.deps, localAt(D(29), '23:00'));
    expect(state(w).bank!.credential).toBeDefined();
    expect(revokes(w)).toBe(0);
    await advanceTo(w.deps, localAt(D(30), '23:00'));
    const b = state(w).bank!;
    expect(b.credential).toBeUndefined();
    expect(b.status).toBe('needs_relink');
    expect(b.relinkToken).toBeUndefined();
    expect(b.stoppedDisconnectedAt).toBeDefined();
    expect(revokes(w)).toBe(1);
    expect(state(w).txns.filter((t) => t.type !== 'cash_manual').map((t) => t.id).sort()).toEqual(paid);
    expect(state(w).outbox.length).toBe(outBefore); // silent
    expect(w.logs.join('\n')).not.toMatch(/rt-secret/);

    const out = await say(w, 'START');
    expect(out).toHaveLength(1);
    const token = state(w).bank!.relinkToken!;
    expect(token).toBeTruthy();
    expect(out[0].text).toBe(`${optedBackIn()}\n${bc.startRelinkLine(`https://stash.test/link/${token}`)}`);
    expect(findByRelinkToken(w.deps, token)?.profile.userId).toBe(w.userId);
    expect(state(w).bank!.stoppedDisconnectedAt).toBeUndefined();
  });

  it('START on day 31 before the ticker ran: disconnected then, and asked to link again', async () => {
    setEnv({ STOP_BANK_ENABLED: '1' });
    const w = await world();
    await say(w, 'STOP');
    const s = state(w);
    s.profile.stoppedAt = at(D(-31), '09:00');
    w.store.put(s);
    const out = await say(w, 'START');
    expect(revokes(w)).toBe(1);
    expect(out[0].text).toContain('Your bank was disconnected while you were stopped.');
    expect(state(w).bank!.credential).toBeUndefined();
  });

  it('switch off: nothing is disconnected however long they are stopped (as before)', async () => {
    const w = await world();
    await say(w, 'STOP');
    await advanceTo(w.deps, localAt(D(31), '23:00'));
    expect(state(w).bank!.credential).toBeDefined();
    expect(revokes(w)).toBe(0);
    expect(texts(await say(w, 'START'))).toEqual([optedBackIn()]);
  });
});
