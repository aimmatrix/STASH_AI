// Task 10.2: the repeat-shop detector (src/engine/habits.ts), ported from the app's __tests__/atlasCheckinDetect.test.ts at
// 1b789c56 (same fixtures, amounts in pence, days as 'YYYY-MM-DD'), plus the assistant's own rules: card payments only, bills and
// subscriptions out, a per-currency floor, and habitMatters.
import { describe, expect, it } from 'vitest';
import {
  HABIT_AMOUNT_TOLERANCE, HABIT_CADENCE_MAD_RATIO, HABIT_MIN_VISITS, HABIT_SHARE_MIN, HABIT_THRESHOLDS, HABIT_WINDOW_DAYS,
  amountsWithinBand, cadenceForMedianGap, detectHabits, habitCadence, habitMatters, type Habit,
} from '../src/engine/habits';
import type { DayState, Txn, TxnType, WeekPlan } from '../src/types';

const AS_OF = '2026-08-16';
let n = 0;
const rows = (description: string, entries: [string, number][], type: TxnType = 'card', category: Txn['category'] = 'Food'): Txn[] =>
  entries.map(([date, pounds]) => { n += 1; return { id: `h${n}`, date, amount: -Math.round(pounds * 100), description, type, category }; });
const detect = (txns: Txn[], o: { currency?: 'GBP' | 'NGN'; obligations?: Set<string>; exclude?: Set<string> } = {}) =>
  detectHabits({ txns, asOf: AS_OF, currency: o.currency ?? 'GBP', obligationTxnIds: o.obligations, excludeShopKeys: o.exclude });

describe('detectHabits: the fortnightly Tesco shop', () => {
  const tesco = rows('TESCO STORES 3492', [
    ['2026-06-06', 14.2], ['2026-06-20', 16.1], ['2026-07-04', 15.35], ['2026-07-18', 13.9], ['2026-08-01', 15.6],
  ]);

  it('finds about £15 at Tesco every other week', () => {
    const [best, ...rest] = detect(tesco);
    expect(rest).toEqual([]);
    expect(best.shopKey).toBe('TESCO');
    expect(best.shop).toBe('Tesco');
    expect(best.cadence).toBe('fortnightly');
    expect(best.visits).toBe(5);
    expect(best.meanMinor).toBe(1503);
    expect(best.monthlyMinor).toBe(2505); // 5 visits / (90/30) months x £15.03
    expect(best.weeklyMinor).toBe(752);   // half the mean: every other week
    expect(best.lastDay).toBe('2026-08-01');
    expect(best.txnIds).toEqual(tesco.map((t) => t.id));
  });

  it('groups store variants as one shop', () => {
    const mixed = [
      ...rows('TESCO STORES 3492', [['2026-06-06', 14.2], ['2026-06-20', 16.1]]),
      ...rows('TESCO EXPRESS', [['2026-07-04', 15.35], ['2026-07-18', 13.9]]),
    ];
    expect(detect(mixed).map((h) => [h.shop, h.visits])).toEqual([['Tesco', 4]]);
  });

  it('money in, bank transfers and own-account moves are never a habit', () => {
    expect(detect(tesco.map((t) => ({ ...t, amount: -t.amount })))).toEqual([]);
    expect(detect(tesco.map((t) => ({ ...t, type: 'faster_payment' as const })))).toEqual([]);
    expect(detect(tesco.map((t) => ({ ...t, type: 'transfer_own' as const })))).toEqual([]);
  });

  it('an unproven card payment (cardProven false: may be a transfer to a person) is never a habit', () => {
    expect(detect(tesco.map((t) => ({ ...t, cardProven: false as const })))).toEqual([]);
  });

  it('a payment the engine set aside as a bill is never a habit', () => {
    expect(detect(tesco, { obligations: new Set(tesco.map((t) => t.id)) })).toEqual([]);
  });

  it('rows older than the 90-day window are ignored', () => {
    const stale = rows('TESCO STORES', [['2026-01-05', 15], ['2026-01-19', 15.5], ['2026-02-02', 14.6], ['2026-02-16', 15.2]]);
    expect(detect(stale)).toEqual([]);
    expect(HABIT_WINDOW_DAYS).toBe(90);
  });

  it('"stop asking about Tesco": an excluded shop key is left out and the next one comes through', () => {
    const waitrose = rows('WAITROSE', [['2026-06-27', 30], ['2026-07-04', 32], ['2026-07-11', 28.5], ['2026-07-18', 31]]);
    expect(detect([...tesco, ...waitrose], { exclude: new Set(['WAITROSE']) }).map((h) => h.shop)).toEqual(['Tesco']);
  });
});

describe('not a habit', () => {
  it('a one-off £60 shop', () => {
    expect(detect(rows('TESCO STORES 3492', [['2026-08-10', 60]]))).toEqual([]);
  });

  it('a one-off £60 shop on top of a fortnightly £15 one does not join it, and is not a habit of its own', () => {
    const txns = rows('TESCO STORES 3492', [['2026-06-20', 16.1], ['2026-07-04', 15.35], ['2026-07-18', 13.9], ['2026-08-01', 15.6], ['2026-08-10', 60]]);
    expect(detect(txns)).toEqual([]); // the £60 breaks the ±25% band: no question about a shop Stash cannot read
  });

  it('Netflix, monthly at the same price', () => {
    expect(detect(rows('NETFLIX.COM', [['2026-05-08', 15.99], ['2026-06-08', 15.99], ['2026-07-08', 15.99], ['2026-08-08', 15.99]], 'card', 'Subscriptions'))).toEqual([]);
  });

  it('Netflix even with a drifting price (the library marks it a subscription)', () => {
    expect(detect(rows('NETFLIX.COM', [['2026-05-08', 15.99], ['2026-06-08', 17.99], ['2026-07-08', 15.99], ['2026-08-08', 17.99]], 'card', 'Other'))).toEqual([]);
  });

  it('an unknown merchant at a fixed price on a clean monthly cycle (a subscription)', () => {
    expect(detect(rows('SOMESAAS LTD', [['2026-05-04', 12], ['2026-06-04', 12], ['2026-07-04', 12], ['2026-08-04', 12]], 'card', 'Other'))).toEqual([]);
  });

  it('an everyday brand\'s own membership (a membership word in the name)', () => {
    expect(detect(rows('DELIVEROO PLUS', [['2026-05-04', 3.49 * 3], ['2026-06-04', 3.49 * 3], ['2026-07-04', 3.49 * 3], ['2026-08-04', 3.49 * 3]]))).toEqual([]);
  });

  it('fewer than 4 visits', () => {
    expect(detect(rows('TESCO', [['2026-06-20', 15.1], ['2026-07-04', 14.8], ['2026-07-18', 15.4]]))).toEqual([]);
  });

  it('unstable amounts (±40% swing)', () => {
    expect(detect(rows('COSTA COFFEE', [['2026-06-06', 9], ['2026-06-20', 21], ['2026-07-04', 8.5], ['2026-07-18', 22]]))).toEqual([]);
  });

  it('a mean under the floor, even with a perfect rhythm', () => {
    expect(detect(rows('GREGGS', [['2026-07-06', 5.4], ['2026-07-13', 5.9], ['2026-07-20', 5.6], ['2026-07-27', 5.75], ['2026-08-03', 5.5]]))).toEqual([]);
  });

  it('erratic visits whose median gap fits no band', () => {
    expect(detect(rows('SOME SHOP', [['2026-07-01', 20], ['2026-07-03', 21], ['2026-07-04', 19.5], ['2026-08-10', 20.5]], 'card', 'Shopping'))).toEqual([]);
  });

  it('a payee shaped like a person is never a shop', () => {
    expect(detect(rows('CORNER DELI', [['2026-07-06', 17], ['2026-07-13', 23], ['2026-07-20', 21], ['2026-07-27', 19]]))).toEqual([]);
  });
});

describe('the takeaway habit IS a habit', () => {
  it('Deliveroo every other week', () => {
    const [h] = detect(rows('DELIVEROO', [['2026-06-05', 22.4], ['2026-06-19', 26.1], ['2026-07-03', 24.75], ['2026-07-17', 21.9]]));
    expect(h.shop).toBe('Deliveroo');
    expect(h.cadence).toBe('fortnightly');
  });
});

describe('ranking', () => {
  it('by monthly cost, best first', () => {
    const both = [
      ...rows('TESCO', [['2026-06-06', 15], ['2026-06-20', 15.5], ['2026-07-04', 14.6], ['2026-07-18', 15.2]]),
      ...rows('WAITROSE', [['2026-06-27', 30], ['2026-07-04', 32], ['2026-07-11', 28.5], ['2026-07-18', 31], ['2026-07-25', 29.5], ['2026-08-01', 30.5], ['2026-08-08', 31.5]]),
    ];
    const ranked = detect(both);
    expect(ranked.map((h) => [h.shop, h.cadence])).toEqual([['Waitrose', 'weekly'], ['Tesco', 'fortnightly']]);
    expect(ranked[0].monthlyMinor).toBeGreaterThan(ranked[1].monthlyMinor);
  });

  it('nothing in, nothing out', () => {
    expect(detect([])).toEqual([]);
  });
});

describe('boundaries (each gate on its line and one step off)', () => {
  const weekly = (dates: string[]) => rows('CORNER DELI LTD', dates.map((d, i) => [d, [17, 23, 21, 19][i % 4]] as [string, number]));

  it('exactly 4 visits is a habit, 3 is not', () => {
    expect(detect(weekly(['2026-07-06', '2026-07-13', '2026-07-20', '2026-07-27']))).toHaveLength(1);
    expect(detect(weekly(['2026-07-06', '2026-07-13', '2026-07-20']))).toHaveLength(0);
    expect(HABIT_MIN_VISITS).toBe(4);
  });

  it('a mean exactly on the £8 floor is a habit; a penny under is not', () => {
    const at = rows('CORNER DELI LTD', [['2026-07-06', 7], ['2026-07-13', 9], ['2026-07-20', 7.5], ['2026-07-27', 8.5]]);
    const under = rows('CORNER DELI LTD', [['2026-07-06', 6.99], ['2026-07-13', 8.99], ['2026-07-20', 7.49], ['2026-07-27', 8.49]]);
    expect(detect(at).map((h) => h.meanMinor)).toEqual([800]);
    expect(detect(under)).toEqual([]);
  });

  it('exactly ±25% of the mean is inside; one step outside is not', () => {
    expect(amountsWithinBand([75, 125, 75, 125], HABIT_AMOUNT_TOLERANCE)).toBe(true);
    expect(amountsWithinBand([74, 126, 74, 126], HABIT_AMOUNT_TOLERANCE)).toBe(false);
    expect(detect(rows('CORNER DELI LTD', [['2026-07-06', 75], ['2026-07-13', 125], ['2026-07-20', 75], ['2026-07-27', 125]]))).toHaveLength(1);
    expect(detect(rows('CORNER DELI LTD', [['2026-07-06', 74], ['2026-07-13', 126], ['2026-07-20', 74], ['2026-07-27', 126]]))).toHaveLength(0);
  });
});

describe('per-currency floor', () => {
  it('naira: a ₦30,000 fortnightly shop is a habit, a ₦12,000 one is under the floor (about 2,000 x the pound)', () => {
    const big = rows('SPAR', [['2026-06-06', 28_400], ['2026-06-20', 32_200], ['2026-07-04', 30_700], ['2026-07-18', 27_800], ['2026-08-01', 31_200]]);
    const small = rows('SPAR', [['2026-06-06', 11_400], ['2026-06-20', 12_900], ['2026-07-04', 12_300], ['2026-07-18', 11_100], ['2026-08-01', 12_500]]);
    expect(detect(big, { currency: 'NGN' }).map((h) => h.cadence)).toEqual(['fortnightly']);
    expect(detect(small, { currency: 'NGN' })).toEqual([]);
    expect(HABIT_THRESHOLDS.mean_min.NGN).toBe(HABIT_THRESHOLDS.mean_min.GBP * 2000);
  });
});

describe('cadence helpers', () => {
  it('maps median gaps onto rhythms, with no monthly fallback', () => {
    expect(cadenceForMedianGap(7)).toBe('weekly');
    expect(cadenceForMedianGap(14)).toBe('fortnightly');
    expect(cadenceForMedianGap(30)).toBe('monthly');
    for (const g of [3, 21, 365]) expect(cadenceForMedianGap(g)).toBeNull();
  });

  it('tolerates human drift but not chaos', () => {
    expect(habitCadence(['2026-07-01', '2026-07-15', '2026-07-28', '2026-08-12'])).toBe('fortnightly');
    expect(habitCadence(['2026-07-01', '2026-07-02', '2026-07-03', '2026-08-20'])).toBeNull();
    expect(habitCadence(['2026-07-01'])).toBeNull();
    expect(HABIT_CADENCE_MAD_RATIO).toBe(0.5);
  });
});

describe('habitMatters', () => {
  const habit: Habit = {
    shopKey: 'TESCO', shop: 'Tesco', cadence: 'fortnightly', visits: 5, meanMinor: 1500, monthlyMinor: 2500, weeklyMinor: 750,
    lastDay: '2026-11-09', txnIds: ['v'],
  };
  const visit: Txn = { id: 'v', date: '2026-11-09', amount: -1520, description: 'TESCO STORES 3492', type: 'card', category: 'Food' };
  const plan = (budget: number, tight = false) => ({ budget, tight } as unknown as WeekPlan);
  const day = (o: Partial<DayState> = {}) => ({ overToday: false, overWeek: false, ...o } as DayState);
  const base = { habit, visit, today: '2026-11-09' };

  it('a £7.50-a-week habit against a calm £230 week does not matter', () => {
    expect(habitMatters({ ...base, plan: plan(23000), day: day() })).toBeNull();
  });

  it('at least 10% of the weekly figure matters (on the line and a penny under)', () => {
    expect(HABIT_SHARE_MIN).toBe(0.1);
    expect(habitMatters({ ...base, plan: plan(7500), day: day() })).toBe('share');
    expect(habitMatters({ ...base, plan: plan(7501), day: day() })).toBeNull();
  });

  it('the visit took the day over', () => {
    expect(habitMatters({ ...base, plan: plan(23000), day: day({ overToday: true }) })).toBe('day_over');
    // An older visit landing late does not make today's over day about it.
    expect(habitMatters({ ...base, visit: { ...visit, date: '2026-11-08' }, plan: plan(23000), day: day({ overToday: true }) })).toBeNull();
  });

  it('the week is over, or tight', () => {
    expect(habitMatters({ ...base, plan: plan(23000), day: day({ overWeek: true }) })).toBe('week_over');
    expect(habitMatters({ ...base, plan: plan(23000, true), day: day() })).toBe('week_tight');
  });

  it('the category-over hook (Phase 12) counts only when it says true', () => {
    expect(habitMatters({ ...base, plan: plan(23000), day: day(), categoryOverTarget: true })).toBe('category_over');
    expect(habitMatters({ ...base, plan: plan(23000), day: day(), categoryOverTarget: false })).toBeNull();
  });

  it('a week of nothing is not a "share" (a share of £0 says nothing)', () => {
    expect(habitMatters({ ...base, plan: plan(0), day: day() })).toBeNull();
  });
});
