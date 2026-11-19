// The persona feed beside demo banks (src/fixtures/demoBanks.ts, scheduler bankFeed / catchUpFeeds), on a server WITHOUT SIMULATOR: a
// persona person whose banks are all made-up demo ones keeps its daily feed, the current account moves by each day's net and "as of" is
// the feed. A person with any real bank (plaid, truelayer, mono) takes exactly the old path.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bankWorld } from './support/fakeBank';
import { applyDemoFeed, DEMO_CURRENT_ACCOUNT_ID, demoBanksOnly, demoPersonaBanks } from '../src/fixtures/demoBanks';
import { tickUser } from '../src/scheduler/scheduler';
import { onboardUser } from '../src/brain/onboard';
import { refresh } from '../src/brain/context';
import { createStore } from '../src/store/store';
import { createRealClock, londonAt, toLocalIsoDay, addDays } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { balancesOf } from '../src/bank/balances';
import type { BankSync, Deps, UserState } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); });

/** A Sam persona person on the real clock, with the demo account's two banks (as scripts/seed-demo-persona.ts leaves them). */
async function personaWithDemoBanks() {
  vi.stubEnv('MULTI_BANK_ENABLED', '1');
  vi.stubEnv('BALANCE_ENABLED', '1');
  let t = new Date('2026-11-18T09:00:00Z').getTime();
  const store = createStore();
  const clock = createRealClock(() => new Date(t));
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  st.profile.paidAt = clock.now().toISOString();
  const { bank, moreBanks } = demoPersonaBanks(st.txns, toLocalIsoDay(clock.now(), 'Europe/London'), clock.now());
  st.bank = bank;
  st.moreBanks = moreBanks;
  refresh(st, clock.now());
  store.put(st);
  return { store, deps, clock, userId, setNow: (iso: string) => { t = new Date(iso).getTime(); } };
}

describe('the persona feed beside demo banks (no SIMULATOR)', () => {
  const current = (st: UserState) => st.bank!.accounts.find((a) => a.id === DEMO_CURRENT_ACCOUNT_ID)!.balance as number;

  it('keeps landing each day; the current account moves by the day\'s net; "as of" is the feed', async () => {
    const w = await personaWithDemoBanks();
    const st0 = structuredClone(w.store.require(w.userId));
    const tz = 'Europe/London';
    const day0 = toLocalIsoDay(w.clock.now(), tz);
    let prevIds = new Set(st0.txns.map((t) => t.id));
    let prevBal = current(st0);
    // the first tick only marks the day (first sight); then two days at 13:05
    await tickUser(w.deps, w.userId, w.clock.now());
    for (let k = 1; k <= 2; k++) {
      const at = londonAt(addDays(day0, k), '13:05');
      w.setNow(at.toISOString());
      await tickUser(w.deps, w.userId, at);
      const st = w.store.require(w.userId);
      const fresh = st.txns.filter((t) => !prevIds.has(t.id));
      expect(fresh.length, `day ${k}`).toBeGreaterThan(0);
      const net = fresh.filter((t) => t.type !== 'cash_manual').reduce((s, t) => s + t.amount, 0);
      expect(current(st)).toBe(prevBal + net);
      expect(balancesOf(st).oldestAt).toBe(londonAt(addDays(day0, k), '13:05').toISOString());
      prevIds = new Set(st.txns.map((t) => t.id));
      prevBal = current(st);
    }
  });

  it('after a week of downtime the missed days land and "as of" is never older than the last feed', async () => {
    const w = await personaWithDemoBanks();
    const day0 = toLocalIsoDay(w.clock.now(), 'Europe/London');
    await tickUser(w.deps, w.userId, w.clock.now());
    const at1 = londonAt(addDays(day0, 1), '13:05');
    w.setNow(at1.toISOString());
    await tickUser(w.deps, w.userId, at1);
    const before = structuredClone(w.store.require(w.userId));
    const at8 = londonAt(addDays(day0, 8), '10:00'); // before today's 13:00 feed
    w.setNow(at8.toISOString());
    await tickUser(w.deps, w.userId, at8);
    const st = w.store.require(w.userId);
    const fresh = st.txns.filter((t) => !before.txns.some((o) => o.id === t.id));
    expect(new Set(fresh.map((t) => t.date)).size).toBeGreaterThanOrEqual(5);
    expect(current(st)).toBe(current(before) + fresh.reduce((s, t) => s + t.amount, 0));
    expect(balancesOf(st).oldestAt).toBe(londonAt(addDays(day0, 7), '13:00').toISOString());
  });
});

describe('a real bank takes exactly the old path', () => {
  /** A persona person (so a wrongly-taken persona path WOULD land days) with a real TrueLayer bank, optionally a demo bank beside it. */
  async function realBank(o: { withDemo?: boolean } = {}) {
    vi.stubEnv('MULTI_BANK_ENABLED', '1');
    vi.stubEnv('BALANCE_ENABLED', '1');
    const w = await bankWorld({ clock: 'real', start: '2026-11-18T09:00:00Z' });
    const st = w.store.require(w.userId);
    st.profile.personaId = 'sam';
    if (o.withDemo) {
      st.moreBanks = [{ provider: 'demo', id: 'bdemo_x', institution: 'Oakbridge Bank', status: 'ok', ownNames: [], balanceAt: '2026-11-18T09:00:00.000Z',
        accounts: [{ id: 'acc_x', type: 'TRANSACTION', name: 'Current Account', balance: 50000, currency: 'GBP' }] }];
    }
    w.store.put(st);
    return w;
  }

  it.each([['truelayer alone', false], ['truelayer beside a demo bank', true]])('%s: the bank is synced, no persona day lands, demo balances untouched', async (_n, withDemo) => {
    const w = await realBank({ withDemo });
    expect(demoBanksOnly(w.store.require(w.userId))).toBe(false);
    const day0 = toLocalIsoDay(w.clock.now(), 'Europe/London');
    await tickUser(w.deps, w.userId, w.clock.now());
    const callsBefore = w.bank.calls.length;
    const before = structuredClone(w.store.require(w.userId));
    const at = londonAt(addDays(day0, 1), '13:05');
    w.setNow(at.toISOString());
    await tickUser(w.deps, w.userId, at);
    const st = w.store.require(w.userId);
    expect(w.bank.calls.length).toBeGreaterThan(callsBefore); // the real sync ran
    expect(st.txns.filter((t) => t.id.startsWith('sam-'))).toEqual([]); // no persona day
    expect(st.moreBanks ?? []).toEqual(before.moreBanks ?? []);
    // a week away: no catch-up of persona days either
    const at8 = londonAt(addDays(day0, 8), '10:00');
    w.setNow(at8.toISOString());
    await tickUser(w.deps, w.userId, at8);
    expect(w.store.require(w.userId).txns.filter((t) => t.id.startsWith('sam-'))).toEqual([]);
  });

  it.each(['plaid', 'truelayer', 'mono'] as const)('demoBanksOnly is false with any %s bank, and applyDemoFeed changes nothing', (provider) => {
    const demo: BankSync = { provider: 'demo', id: 'd', status: 'ok', ownNames: [], accounts: [{ id: 'a', type: 'TRANSACTION', name: 'C', balance: 100, currency: 'GBP' }], balanceAt: '2026-11-01T00:00:00.000Z' };
    const real: BankSync = { provider, id: 'r', status: 'ok', ownNames: [], accounts: [{ id: 'b', type: 'TRANSACTION', name: 'C', balance: 100, currency: 'GBP' }], balanceAt: '2026-11-01T00:00:00.000Z' };
    for (const [bank, more] of [[real, []], [demo, [real]], [real, [demo]]] as [BankSync, BankSync[]][]) {
      const st = { bank: structuredClone(bank), moreBanks: structuredClone(more) } as unknown as UserState;
      const was = JSON.stringify(st);
      expect(demoBanksOnly(st)).toBe(false);
      expect(applyDemoFeed(st, [{ id: 't', date: '2026-11-02', amount: -500, description: 'X', type: 'card' } as never], new Date('2026-11-02T13:00:00Z'))).toBe(false);
      expect(JSON.stringify(st)).toBe(was);
    }
    // a demo record that somehow holds a credential is not a demo bank
    expect(demoBanksOnly({ bank: { ...demo, credential: 'x' } } as unknown as UserState)).toBe(false);
    expect(demoBanksOnly({} as UserState)).toBe(false);
  });
});
