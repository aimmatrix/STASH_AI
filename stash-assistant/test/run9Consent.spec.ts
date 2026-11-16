// Run 9 task 21.2 (R5): warn before a TrueLayer consent ends, CONSENT_WARN_ENABLED=1. TrueLayer's /data/v1/me gives consent_expires_at
// (read at link and at each sync); with no date the end is estimated as linkedAt + CONSENT_DAYS and the warning says "around"; a bank with
// no linkedAt (linked before this run) gets no estimate. The warning is the existing re-approval ask, REAPPROVE_WARN_DAYS before, once per
// consent, per bank. Every bank call goes through the fake bank (test/support/fakeBank.ts); the real fetch is a spy never called.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, localAt } from '../src/clock';
import { findByRelinkToken } from '../src/brain/linking';
import { bankRequiredRelinkText, bankRequiredTick, reapproving } from '../src/brain/bankRequired';
import { bankStateFrom } from '../src/bank/state';
import { applyConsentEnd, CONSENT_DAYS, consentWarnOn } from '../src/bank/consent';
import { createTrueLayer } from '../src/bank/truelayer';
import { advanceTo } from '../src/scheduler/scheduler';
import * as bc from '../src/copy/banks';
import * as lc from '../src/copy/linking';
import type { BankSync, OutboundMessage, UserState } from '../src/types';
import type { LinkedBank, SyncResult } from '../src/bank/types';
import { bankWorld, fakeBank, TL_REFRESH, type BankWorld } from './support/fakeBank';

const MON = '2026-11-09'; // a Monday
const at = (day: string, hhmm: string) => localAt(day, hhmm).toISOString();
const D = (n: number) => addDays(MON, n);
const DAY_MS = 24 * 60 * 60 * 1000;
const spy = { fetch: vi.fn() };
let realFetch: typeof fetch;
const TOUCHED = ['CONSENT_WARN_ENABLED', 'BANK_REQUIRED', 'MULTI_BANK_ENABLED', 'RELINK_GRACE_DAYS'];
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

const state = (w: BankWorld) => w.store.require(w.userId);
const links = (ms: readonly OutboundMessage[]) => ms.filter((m) => m.text.includes('/link/'));
const setup = new WeakMap<BankWorld, number>();
const asks = (w: BankWorld) => links(state(w).outbox.slice(setup.get(w) ?? 0));
const meCalls = (w: { calls: string[] }) => w.calls.filter((c) => c.endsWith('/data/v1/me')).length;

/** The fake bank's fetch, answering /data/v1/me with `me` (a body, a status to fail with, or a thrown error). */
function withMe(base: typeof fetch, me: () => unknown): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input));
    if (u.pathname === '/data/v1/me') {
      const r = me();
      if (r instanceof Error) throw r;
      if (typeof r === 'number') return new Response(JSON.stringify({ error: 'x' }), { status: r });
      return new Response(JSON.stringify(r), { status: 200 });
    }
    return base(input, init);
  }) as typeof fetch;
}
const ME_BODY = (end: unknown) => ({ results: [{ consent_status: 'Authorised', consent_created_at: '2026-11-01T10:00:00Z', consent_expires_at: end, provider: { display_name: 'MOCK BANK', provider_id: 'mock' } }] });

// ---------------------------------------------------------------------------
describe('the switch', () => {
  it('CONSENT_WARN_ENABLED is on only for exactly "1"', () => {
    for (const v of [undefined, '', '0', 'true', ' 1', '1 ', 'yes']) expect(consentWarnOn({ CONSENT_WARN_ENABLED: v }), String(v)).toBe(false);
    expect(consentWarnOn({ CONSENT_WARN_ENABLED: '1' })).toBe(true);
    expect(CONSENT_DAYS).toBe(90);
  });
});

// ---------------------------------------------------------------------------
describe('TrueLayer /data/v1/me (mocked HTTP only)', () => {
  const cfg = { clientId: 'sandbox-x', clientSecret: 's', redirectUri: 'r', live: false };
  const input = { credential: TL_REFRESH, accounts: [{ id: 'cur', type: 'TRANSACTION', name: 'CURRENT' }], ownNames: [], from: MON, to: D(2), tz: 'Europe/London' as const };
  const fresh = () => fakeBank(() => new Date(at(D(2), '12:00')));

  it('switch on: the link and each sync give back consent_expires_at as consentExpiresAt', async () => {
    setEnv({ CONSENT_WARN_ENABLED: '1' });
    const bank = fresh();
    const f = withMe(bank.fetch, () => ME_BODY('2027-02-07T14:44:40.077Z'));
    const linked = await createTrueLayer(cfg, f).finish({ token: 't', callbackUrl: '', query: { code: 'c' } });
    expect(linked.consentExpiresAt).toBe('2027-02-07T14:44:40.077Z');
    const res = await createTrueLayer(cfg, f).sync(input);
    expect(res.consentExpiresAt).toBe('2027-02-07T14:44:40.077Z');
  });

  it('a failed /me (an error status, a network error, no date, a bad date) never fails the link or the sync: just no date', async () => {
    setEnv({ CONSENT_WARN_ENABLED: '1' });
    for (const me of [() => 500, () => 404, () => new Error('down'), () => ({ results: [] }), () => ME_BODY('soon'), () => ME_BODY(42), () => ({})]) {
      const bank = fresh();
      const f = withMe(bank.fetch, me);
      const linked = await createTrueLayer(cfg, f).finish({ token: 't', callbackUrl: '', query: { code: 'c' } });
      expect(linked.accounts.length).toBeGreaterThan(0);
      expect(linked).not.toHaveProperty('consentExpiresAt');
      const res = await createTrueLayer(cfg, f).sync(input);
      expect(res).not.toHaveProperty('consentExpiresAt');
      expect(res.currency).toBe('GBP');
    }
  });

  it('switch off: /me is never asked for', async () => {
    const bank = fresh();
    const f = withMe(bank.fetch, () => ME_BODY('2027-02-07T14:44:40.077Z'));
    const linked = await createTrueLayer(cfg, f).finish({ token: 't', callbackUrl: '', query: { code: 'c' } });
    const res = await createTrueLayer(cfg, f).sync(input);
    expect(meCalls(bank)).toBe(0);
    expect(linked).not.toHaveProperty('consentExpiresAt');
    expect(res).not.toHaveProperty('consentExpiresAt');
  });
});

// ---------------------------------------------------------------------------
describe('what the bank record keeps', () => {
  const now = new Date(at(MON, '09:00'));
  const o = { userId: 'u_x', today: MON, now };
  const linked = (extra: Partial<LinkedBank> = {}): LinkedBank => ({ provider: 'truelayer', institution: 'Mock', currency: 'GBP', accounts: [], txns: [], ...extra });

  it('the provider date is kept as given, with the link time; no estimate', () => {
    setEnv({ CONSENT_WARN_ENABLED: '1' });
    const rec = bankStateFrom(linked({ consentExpiresAt: '2027-02-01T00:00:00Z' }), o)!;
    expect(rec.consentExpiresAt).toBe('2027-02-01T00:00:00.000Z');
    expect(rec.consentEstimated).toBeUndefined();
    expect(rec.linkedAt).toBe(now.toISOString());
  });

  it('no provider date: linkedAt + 90 days, estimated', () => {
    setEnv({ CONSENT_WARN_ENABLED: '1' });
    const rec = bankStateFrom(linked(), o)!;
    expect(rec.consentExpiresAt).toBe(new Date(now.getTime() + 90 * DAY_MS).toISOString());
    expect(rec.consentEstimated).toBe(true);
  });

  it('Mono and Plaid are never estimated (only TrueLayer, the UK 90-day rule)', () => {
    setEnv({ CONSENT_WARN_ENABLED: '1' });
    expect(bankStateFrom(linked({ provider: 'mono', currency: 'NGN' }), o)).not.toHaveProperty('consentExpiresAt');
    expect(bankStateFrom(linked({ provider: 'plaid' }), o)).not.toHaveProperty('consentExpiresAt');
  });

  it('switch off: the record is exactly as before (no link time, no date unless BANK_REQUIRED=1 with a provider date)', () => {
    expect(bankStateFrom(linked(), o)).not.toHaveProperty('linkedAt');
    expect(bankStateFrom(linked(), o)).not.toHaveProperty('consentExpiresAt');
    expect(bankStateFrom(linked({ consentExpiresAt: '2027-02-01T00:00:00Z' }), o)).not.toHaveProperty('consentExpiresAt');
    setEnv({ BANK_REQUIRED: '1' });
    const rec = bankStateFrom(linked(), o)!;
    expect(rec).not.toHaveProperty('consentExpiresAt');
    expect(rec).not.toHaveProperty('consentEstimated');
  });

  it('a bank linked before this run (no linkedAt): no estimate', () => {
    setEnv({ CONSENT_WARN_ENABLED: '1' });
    const b = { provider: 'truelayer', status: 'ok', accounts: [], ownNames: [] } as BankSync;
    expect(applyConsentEnd(b, undefined)).toBe(false);
    expect(b).not.toHaveProperty('consentExpiresAt');
  });

  it('a real date replaces an estimate; a later real date is a new consent (its ask may go again); the same date changes nothing', () => {
    setEnv({ CONSENT_WARN_ENABLED: '1' });
    const b = { provider: 'truelayer', status: 'ok', accounts: [], ownNames: [], linkedAt: at(MON, '09:00') } as BankSync;
    applyConsentEnd(b, undefined);
    expect(b.consentEstimated).toBe(true);
    b.reapproveAskedAt = at(D(80), '13:00');
    expect(applyConsentEnd(b, '2027-02-10T00:00:00Z')).toBe(true);
    expect(b.consentEstimated).toBeUndefined();
    expect(b.reapproveAskedAt).toBeDefined(); // asked from the estimate: once per consent, so it is not asked again for the same one
    expect(applyConsentEnd(b, '2027-02-10T00:00:00.000Z')).toBe(false);
    expect(applyConsentEnd(b, '2027-05-10T00:00:00Z')).toBe(true);
    expect(b.reapproveAskedAt).toBeUndefined();
    setEnv({ CONSENT_WARN_ENABLED: undefined });
    expect(applyConsentEnd(b, '2027-08-10T00:00:00Z')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
describe('the warning (fake clock, the fake bank has no /me: the date is estimated)', () => {
  /** Linked Monday; then the link time is moved back so the estimated end is D(10) (a Thursday), and the next read estimates again. */
  async function nearEnd(o: { linkedAt?: string | null } = {}): Promise<BankWorld> {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    setup.set(w, state(w).outbox.length);
    const s = state(w);
    delete s.bank!.consentExpiresAt;
    delete s.bank!.consentEstimated;
    if (o.linkedAt === null) delete s.bank!.linkedAt;
    else s.bank!.linkedAt = o.linkedAt ?? new Date(new Date(at(D(10), '12:00')).getTime() - 90 * DAY_MS).toISOString();
    w.store.put(s);
    return w;
  }

  it('switch on, BANK_REQUIRED unset: one ask "around" the day, REAPPROVE_WARN_DAYS before; the link page takes it; once', async () => {
    setEnv({ CONSENT_WARN_ENABLED: '1' });
    const w = await nearEnd();
    await advanceTo(w.deps, localAt(D(2), '23:00'));
    expect(state(w).bank!.consentEstimated).toBe(true);
    expect(asks(w)).toHaveLength(0);
    await advanceTo(w.deps, localAt(D(3), '23:00'));
    const sent = asks(w);
    expect(sent).toHaveLength(1);
    const token = state(w).bank!.relinkToken!;
    expect(sent[0].text).toBe(bc.reapproveAskAround(`https://stash.test/link/${token}`, D(10)));
    expect(sent[0].text).toContain('around Thu 19 Nov');
    expect(findByRelinkToken(w.deps, token)?.profile.userId).toBe(w.userId);
    await advanceTo(w.deps, localAt(D(9), '23:00'));
    expect(asks(w)).toHaveLength(1); // once per consent
    expect(state(w).bank!.status).toBe('ok');
    expect(meCalls(w.bank)).toBeGreaterThan(0); // asked at each read (the fake bank does not serve it: no date, so the estimate)
  });

  it('the provider\'s own date at a sync: kept, and the ask says "by" the day (a bank linked before this run too)', async () => {
    setEnv({ CONSENT_WARN_ENABLED: '1' });
    const w = await nearEnd({ linkedAt: null });
    const tl = w.deps.bank!.providers.truelayer;
    const orig = tl.sync.bind(tl);
    tl.sync = async (i): Promise<SyncResult> => ({ ...(await orig(i)), consentExpiresAt: '2026-11-19T12:00:00.000Z' });
    await advanceTo(w.deps, localAt(D(3), '23:00'));
    expect(state(w).bank!.consentExpiresAt).toBe('2026-11-19T12:00:00.000Z');
    expect(state(w).bank!.consentEstimated).toBeUndefined();
    const sent = asks(w);
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toBe(lc.reapproveAsk(`https://stash.test/link/${state(w).bank!.relinkToken}`, D(10)));
  });

  it('a bank linked before this run (no linkedAt) and no provider date: no estimate, no warning', async () => {
    setEnv({ CONSENT_WARN_ENABLED: '1' });
    const w = await nearEnd({ linkedAt: null });
    await advanceTo(w.deps, localAt(D(12), '23:00'));
    expect(state(w).bank).not.toHaveProperty('consentExpiresAt');
    expect(asks(w)).toHaveLength(0);
  });

  it('switch off: no /me call, no estimate, no warning (as before)', async () => {
    const w = await nearEnd();
    await advanceTo(w.deps, localAt(D(12), '23:00'));
    expect(meCalls(w.bank)).toBe(0);
    expect(state(w).bank).not.toHaveProperty('consentExpiresAt');
    expect(asks(w)).toHaveLength(0);
  });

  it('switch off at link: the record has no link time (exactly as before)', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    expect(state(w).bank).not.toHaveProperty('linkedAt');
    expect(state(w).bank).not.toHaveProperty('consentExpiresAt');
    expect(meCalls(w.bank)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
describe('several banks (MULTI_BANK_ENABLED=1): each bank its own warning', () => {
  it('both banks near their end are each asked for, once; the second one\'s text is its own', () => {
    setEnv({ CONSENT_WARN_ENABLED: '1', MULTI_BANK_ENABLED: '1' });
    const now = localAt(D(3), '13:00');
    const rec = (id: string, end: string, estimated: boolean): BankSync => ({
      id, provider: 'truelayer', status: 'ok', accounts: [], ownNames: [], consentExpiresAt: end, ...(estimated ? { consentEstimated: true as const } : {}),
    });
    const s = {
      profile: { tz: 'Europe/London' }, txns: [],
      bank: rec('b1', at(D(10), '12:00'), false), moreBanks: [rec('b2', at(D(9), '12:00'), true), rec('b3', at(D(40), '12:00'), true)],
    } as unknown as UserState;
    expect(bankRequiredTick(s, now)).toBe(true);
    expect(s.bank!.reapproveAskedAt).toBeDefined();
    expect(s.moreBanks![0].reapproveAskedAt).toBeDefined();
    expect(s.moreBanks![1].reapproveAskedAt).toBeUndefined(); // 37 days away
    expect(reapproving(s.moreBanks![0])).toBe(true);
    expect(bankRequiredRelinkText(s, now, 'U', process.env, s.moreBanks![0])).toBe(bc.reapproveAskAround('U', D(9)));
    expect(bankRequiredRelinkText(s, now, 'U', process.env, s.bank)).toBe(lc.reapproveAsk('U', D(10)));
    // Asked once: the next tick asks nothing more of them.
    const asked = [s.bank!.reapproveAskedAt, s.moreBanks![0].reapproveAskedAt];
    expect(bankRequiredTick(s, localAt(D(4), '13:00'))).toBe(false);
    expect([s.bank!.reapproveAskedAt, s.moreBanks![0].reapproveAskedAt]).toEqual(asked);
  });

  it('switch off (BANK_REQUIRED unset): nothing is asked, even with a date on file', () => {
    setEnv({ MULTI_BANK_ENABLED: '1' });
    const s = { profile: { tz: 'Europe/London' }, txns: [], bank: { id: 'b1', provider: 'truelayer', status: 'ok', accounts: [], ownNames: [], consentExpiresAt: at(D(5), '12:00') } } as unknown as UserState;
    expect(bankRequiredTick(s, localAt(D(3), '13:00'))).toBe(false);
    expect(s.bank!.reapproveAskedAt).toBeUndefined();
  });
});
