// Production readiness build (23 Nov 2026), Builder B, P2: answers and copy (reviews/04 R4-7, R4-8, R4-10; reviews/07 R7-10, R7-12;
// reviews/08 R8-5).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat } from './support/chat';
import { refresh } from '../src/brain/context';
import { averageCompareReply, runwayAskReply } from '../src/brain/dataAnswers';
import { _test as more } from '../src/brain/moreAnswers';
import { addDays, londonAt } from '../src/clock';
import { withCurrency } from '../src/money';
import * as lc from '../src/copy/linking';
import { nothingOwed } from '../src/copy/remind';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import type { Deps, IsoDay, Obligation, Snapshot, Txn } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const card = (id: string, date: IsoDay, pence: number): Txn => ({ id, date, amount: -pence, description: 'TESCO STORES 1234', type: 'card', category: 'Food' });

describe('R4-7: "this month against my average" stops each earlier month at its own end', () => {
  it('on 31 Mar, February\'s "same days" are 1 to 28 Feb, never 1 to 3 March', async () => {
    const w = await chat({ persona: 'sam' });
    const s = w.s();
    const txns: Txn[] = [];
    for (let d = '2026-12-01' as IsoDay, i = 0; d <= '2027-03-31'; d = addDays(d, 1), i++) txns.push(card(`t${i}`, d, 1000));
    // A big first three days of March: they belong to March only.
    txns.push(card('m1', '2027-03-01', 30000), card('m2', '2027-03-02', 30000), card('m3', '2027-03-03', 30000));
    s.txns = txns;
    w.store.put(s);
    w.clock.set(londonAt('2027-03-31', '12:00').toISOString());
    const snap = refresh(w.s(), w.clock.now());
    const r = averageCompareReply('how does this month compare to my average', w.s(), snap);
    expect(r).not.toBeNull();
    // Dec, Jan and Feb, each up to its own end within the 30-day span: £310, £310, £280 -> about £300 on average.
    expect(r!.text.replace(/[*_]/g, '')).toMatch(/£300\b/);
  });
});

describe('R4-8: the bills total is what the week sets aside', () => {
  const ob = (o: Partial<Obligation>): Obligation => ({
    id: o.label ?? 'x', key: (o.label ?? 'X').toUpperCase(), label: 'X', kind: 'bill', category: 'Bills', cadence: 'monthly', amount: 10000,
    weeklyEquivalent: Math.round((10000 * 12) / 52), txnIds: [], confidence: 0.9, status: 'assumed', counted: true, reasons: [], nextDue: '2026-12-01', ...o,
  });
  it('a bill Stash stopped counting is listed but not added, and the reply says so', async () => {
    const w = await chat();
    const snap = { today: '2026-11-23', analysis: { obligations: [
      ob({ label: 'Rent', amount: 85000, weeklyEquivalent: Math.round((85000 * 12) / 52) }),
      ob({ label: 'Sky', amount: 6000, weeklyEquivalent: Math.round((6000 * 12) / 52), counted: false, status: 'needs_answer', nextDue: undefined }),
    ] } } as unknown as Snapshot;
    const r = more.allBillsReply('list my bills', w.s(), snap)!;
    expect(r.text).toContain('Your 1 regular bill comes to about £850 a month.');
    expect(r.text).toContain("Not in that total: Sky. I haven't seen it go out lately.");
    expect(r.text).toContain('Sky');
  });
});

describe('R4-10: "Louisa\'s account" is a current account, not an ISA', () => {
  it('the runway answer counts it', async () => {
    const w = await chat({ switches: ['RUNWAY_ENABLED', 'BALANCE_ENABLED'] });
    const s = w.s();
    s.bank = { provider: 'plaid', ownNames: [], status: 'ok', balanceAt: w.clock.now().toISOString(), accounts: [
      { id: 'a1', name: "Louisa's account", balance: 42000, currency: 'GBP', type: 'depository' },
      { id: 'a2', name: 'Easy Saver', balance: 900000, currency: 'GBP', type: 'depository' },
    ] } as never;
    w.store.put(s);
    const snap = refresh(w.s(), w.clock.now());
    const r = runwayAskReply('how long will my money last', w.s(), snap);
    expect(r?.text).toContain("You've £420 in your current account.");
  });
});

describe('R7-10 and R7-12: sign-up words', () => {
  async function signUpFrom(phone: string) {
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test' };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone, personaId: 'bank', consent: true, email: 'sam@example.com' });
    const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
    return { store, say, s: () => store.require(userId) };
  }

  it('the first message ends with how to stop', async () => {
    const w = await signUpFrom('+447700900123');
    expect(w.s().outbox[0].text.split('\n').at(-1)).toBe('You get 7 days free, no card needed, and you can text STOP any time to stop.');
  });

  it('another country at the country question is told once that only these work, then asked again', async () => {
    const w = await signUpFrom('+353871234567');
    expect(w.s().onboarding!.step).toBe('country');
    expect(await w.say('Ireland')).toEqual([lc.countryNotYet()]);
    expect(await w.say('ireland')).toEqual([lc.askCountry()]);
    expect(lc.countryNotYet()).toMatch(/^Stash only works with banks in the UK or Nigeria for now\./);
  });
});

describe('R8-5: remind copy uses the person\'s own currency', () => {
  it('pounds as before, naira for a naira user', () => {
    expect(withCurrency('GBP', () => nothingOwed('Jay', true))).toContain('"request £20 from Jay"');
    const ng = withCurrency('NGN', () => nothingOwed('Jay', false));
    expect(ng).not.toContain('£');
    expect(ng).toContain('₦');
    expect(withCurrency('NGN', () => lc.goalStill())).not.toContain('£');
    expect(withCurrency('GBP', () => lc.goalStill())).toBe(lc.GOAL_STILL);
  });
});
