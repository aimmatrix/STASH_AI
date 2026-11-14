// Task 12.1: the category plan engine (src/engine/categoryPlan.ts) and its accuracy check (backtestPlan, scripts/eval-plan.ts).
import { describe, expect, it } from 'vitest';
import {
  BACKTEST_LONG_WEEKS, BACKTEST_WEEKS, CATEGORY_MIN_PAYMENTS, CATEGORY_MIN_WEEKS, EVERYTHING_ELSE, LONG_MIN_WEEKS, MAX_GRADUAL_CUT_PCT,
  PLAN_MIN_WEEKS, PLAN_WEEKS, SELECT_MIN_WEEKS,
  backtestPlan, buildCategoryPlan, categoryPlanFromAnalysis, naiveWeekly, planCategoryOf, spentByPlanCategory,
  type CategoryPlanBuild,
} from '../src/engine/categoryPlan';
import { categoriseAll } from '../src/engine/categorise';
import { matchRefunds } from '../src/engine/refunds';
import { analyse } from '../src/engine/analyse';
import { addDays } from '../src/clock';
import {
  GIG_DRAW_SEEDS, LUMPY_DRAW_SEEDS, PERSONA_DRAW_MONDAYS, evalPlan, evalPlanDraws, formatEvalPlan, summariseDraws,
} from '../scripts/eval-plan';
import { gigWorker, lumpyShopper, thinHistory } from '../src/fixtures/planHistories';
import type { AnswerRule, CurrencyCode, IsoDay, Pence, Txn, TxnType } from '../src/types';

const TODAY: IsoDay = '2026-11-09'; // a Monday: the plan is for 9 to 15 Nov
/** The Monday k full weeks before today's week (k = 1 is last week). */
const mon = (k: number): IsoDay => addDays(TODAY, -7 * k);

let n = 0;
const tx = (date: IsoDay, pounds: number, description: string, extra: Partial<Txn> = {}): Txn => ({
  id: `cp${String(++n).padStart(5, '0')}`, date, amount: -Math.round(pounds * 100), description, type: 'card' as TxnType, ...extra,
});
const prep = (txns: Txn[]): Txn[] => categoriseAll(matchRefunds(txns));
function build(txns: Txn[], weeklyFigure: Pence, o: { currency?: CurrencyCode; obligations?: Set<string>; rules?: AnswerRule[] } = {}): CategoryPlanBuild {
  return buildCategoryPlan({
    txns: prep(txns), obligationTxnIds: o.obligations ?? new Set(), today: TODAY, weeklyFigure, currency: o.currency ?? 'GBP', rules: o.rules,
  });
}
const target = (b: CategoryPlanBuild, category: string): Pence | undefined => b.plan.targets.find((t) => t.category === category)?.weeklyMinor;
const baseline = (b: CategoryPlanBuild, category: string): Pence | undefined => b.baselines.find((t) => t.category === category)?.baselineMinor;
const sum = (b: CategoryPlanBuild): Pence => b.plan.targets.reduce((s, t) => s + t.weeklyMinor, 0);

/** One payment of `pounds[k - 1]` in each of the last weeks (k = 1 is last week), `dayOffset` days after its Monday. A history whose
 *  first payment is not on a Monday starts with a part week (scaled up), so every test history has a Monday payment in it. */
const weeklyAt = (description: string, pounds: number[], dayOffset = 0): Txn[] =>
  pounds.map((p, k) => tx(addDays(mon(k + 1), dayOffset), p, description));

describe('the weekly baseline', () => {
  it('is the median of the weeks, not the mean: one heavy week does not raise it', () => {
    const txns = weeklyAt('TESCO STORES 3317', [40, 40, 100, 40, 40, 40, 40, 40]);
    const b = build(txns, 10_000);
    expect(b.plan.status).toBe('ready');
    expect(baseline(b, 'Food')).toBe(4000); // the mean would be £47.50
    expect(b.plan.basis).toEqual({ weeks: 8, fromDay: mon(8), toDay: addDays(mon(1), 6) });
  });

  it('reads at most the last PLAN_WEEKS weeks', () => {
    const txns = weeklyAt('TESCO STORES 3317', [...Array(PLAN_WEEKS).fill(40), 90, 90, 90, 90, 90, 90]);
    const b = build(txns, 10_000);
    expect(b.plan.basis.weeks).toBe(PLAN_WEEKS);
    expect(baseline(b, 'Food')).toBe(4000);
  });

  it('a week with no data at all is unknown, not £0', () => {
    const food = weeklyAt('TESCO STORES 3317', [40, 40, 40, 40, 0, 0, 0, 40, 40, 40, 40]).filter((t) => t.amount !== 0);
    const gap = build(food, 10_000);
    expect(gap.plan.basis.weeks).toBe(8);
    expect(baseline(gap, 'Food')).toBe(4000);
    // The same weeks with a pay credit in them are weeks with data and nothing spent on food: those are real zeros.
    const pay = [5, 6, 7].map((k) => tx(addDays(mon(k), 3), -500, 'ACME LTD SALARY', { type: 'bacs' }));
    const zeros = build([...food, ...pay], 10_000);
    expect(zeros.plan.basis.weeks).toBe(11);
    expect(baseline(zeros, 'Food')).toBe(2900); // spent in 8 of 11 weeks: £40 x 8 / 11
  });

  it('a part first week is scaled up to a full week (7 / days seen), and unknown when seen for under 3 days', () => {
    // Run 8 (PLAN_MIN_WEEKS 4 -> 6): six full weeks, so the short history below still makes a plan. Seven weeks are enough for the
    // method to be chosen by backtest, so the figures are picked to give £35 by the median and by the mean alike.
    const full = weeklyAt('TESCO STORES 3317', [30, 40, 30, 40, 30, 40]);
    // History starts on the Thursday of the week before those six: 4 days seen, £20 spent -> £35 for the week.
    const part = build([...full, tx(addDays(mon(7), 3), 20, 'TESCO STORES 3317')], 10_000);
    expect(part.plan.basis.weeks).toBe(7);
    expect(baseline(part, 'Food')).toBe(3500); // [30, 30, 30, 35, 40, 40, 40]; unscaled it would be £30 (median) or £33 (mean)
    // History starts on the Saturday: 2 days seen, too few: the week is unknown.
    const short = build([...full, tx(addDays(mon(7), 5), 20, 'TESCO STORES 3317')], 10_000);
    expect(short.plan.basis.weeks).toBe(6);
    expect(baseline(short, 'Food')).toBe(3500); // [30, 30, 30, 40, 40, 40]
  });

  it('nets refunds in the week they land', () => {
    // Run 8 (PLAN_MIN_WEEKS 4 -> 6): six weeks, three of them with a refund.
    const txns = [
      ...weeklyAt('TESCO STORES 3317', [40, 40, 40, 40, 40, 40]),
      tx(addDays(mon(1), 4), -10, 'TESCO STORES 3317 REFUND', { type: 'refund' }),
      tx(addDays(mon(2), 4), -10, 'TESCO STORES 3317 REFUND', { type: 'refund' }),
      tx(addDays(mon(3), 4), -10, 'TESCO STORES 3317 REFUND', { type: 'refund' }),
    ];
    expect(baseline(build(txns, 10_000), 'Food')).toBe(3500); // [30, 30, 30, 40, 40, 40]
  });

  it('leaves out bills, own-account moves, savings and a payment called a one-off', () => {
    const food = weeklyAt('TESCO STORES 3317', [40, 40, 40, 40, 40, 40]); // run 8: six weeks (PLAN_MIN_WEEKS)
    const rent = [1, 3, 5].map((k) => tx(addDays(mon(k), 0), 700, 'OPENRENT LETTINGS RENT', { type: 'direct_debit' }));
    const moves = [1, 2].map((k) => tx(addDays(mon(k), 2), 200, 'TO MY SAVINGS POT', { type: 'transfer_own' }));
    const currys = tx(addDays(mon(2), 3), 600, 'CURRYS ONLINE');
    const rules: AnswerRule[] = [{ key: 'CURRYS ONLINE', meaning: 'one_off', direction: 'out', txnIds: [currys.id] }];
    const b = build([...food, ...rent, ...moves, currys], 10_000, { obligations: new Set(rent.map((t) => t.id)), rules });
    expect(b.baselines.map((x) => x.category)).toEqual(['Food']);
    expect(baseline(b, 'Food')).toBe(4000);
    expect(b.setAside).toEqual([]); // the one-off was never in: nothing to set aside
  });
});

describe('a one-off spike is set aside, not built in', () => {
  const argos = weeklyAt('ARGOS', [10, 10, 10, 10, 10, 10, 10, 10]);
  const sofa = tx(addDays(mon(3), 5), 400, 'IKEA LTD');

  it('one payment of at least 80% of its category that week and 3 times its usual payment', () => {
    const b = build([...argos, sofa], 10_000);
    expect(b.setAside).toEqual([{ txnId: sofa.id, category: 'Shopping', amountMinor: 40000, day: sofa.date }]);
    expect(baseline(b, 'Shopping')).toBe(1000);
  });

  it('its refund is set aside with it (never netted from another week)', () => {
    const refund = tx(addDays(mon(1), 2), -400, 'IKEA LTD REFUND', { type: 'refund' });
    const b = build([...argos, sofa, refund], 10_000);
    expect(b.setAside.map((s) => s.txnId)).toEqual([sofa.id]);
    expect(baseline(b, 'Shopping')).toBe(1000);
  });

  it('a big payment that repeats (the weekly big shop) is spending, not a spike', () => {
    const shop = weeklyAt('TESCO STORES 3317', [82, 79, 85, 80, 84, 78]);
    const coffee = weeklyAt('COSTA COFFEE', [3, 3, 3, 3, 3, 3], 3);
    const b = build([...shop, ...coffee], 10_000);
    expect(b.setAside).toEqual([]);
    expect(baseline(b, 'Food')).toBe(8400); // median of the six weeks (£81 + £3 .. )
  });
});

describe('a fortnightly habit is spread across its weeks', () => {
  // 11 weeks: a Tesco shop of about £80 every other Saturday (6 visits) and two £4 coffees every week.
  const shops = [1, 3, 5, 7, 9, 11].map((k, i) => tx(addDays(mon(k), 5), [76, 84, 79, 85, 81, 77][i], 'TESCO STORES 3317'));
  const coffees = Array.from({ length: 11 }, (_, k) => [tx(addDays(mon(k + 1), 0), 4, 'COSTA COFFEE'), tx(addDays(mon(k + 1), 4), 4, 'COSTA COFFEE')]).flat();

  it('so a big-shop week and a calm week read as two usual weeks', () => {
    const b = build([...shops, ...coffees], 20_000);
    expect(b.spread).toEqual([{ shopKey: 'TESCO', shop: 'Tesco', category: 'Food', cadence: 'fortnightly', weeklyMinor: 4017 }]);
    // Every week is £8 of coffee plus half a shop. Without the spread the median of 6 shop weeks and 5 calm ones is a shop week.
    expect(baseline(b, 'Food')).toBe(4800);
  });
});

describe('thin categories go into Everything else', () => {
  it(`under ${CATEGORY_MIN_WEEKS} weeks or under ${CATEGORY_MIN_PAYMENTS} payments`, () => {
    const food = weeklyAt('TESCO STORES 3317', [40, 40, 40, 40, 40, 40]);
    const boots = [1, 3, 5].map((k) => tx(addDays(mon(k), 2), 12, 'BOOTS')); // 3 weeks
    const odeon = [tx(addDays(mon(2), 5), 15, 'ODEON CINEMAS'), tx(addDays(mon(4), 5), 15, 'ODEON CINEMAS')]; // 2 payments
    const b = build([...food, ...boots, ...odeon], 10_000);
    expect(b.baselines.map((x) => x.category)).toEqual(['Food', EVERYTHING_ELSE]);
    expect(b.baselines[1].members).toEqual(['Entertainment', 'Health']);
    expect(b.plan.targets.map((t) => t.category)).toEqual(['Food', EVERYTHING_ELSE]);
    expect(planCategoryOf(b.plan, 'Health')).toBe(EVERYTHING_ELSE);
    expect(planCategoryOf(b.plan, 'Food')).toBe('Food');
  });
});

describe('the method: chosen per category by its own rolling-origin backtest', () => {
  /** A steady category: weekly amounts that wander around £40 with no change of life. */
  const wobble = (weeks: number) => Array.from({ length: weeks }, (_, k) => [44, 36, 41, 39, 47, 33, 40, 42, 38, 45, 35, 40][k % 12]);

  it('steady weeks: long (the mean of up to 52 known weeks), because level does not beat it by EARN_MARGIN', () => {
    const b = build(weeklyAt('TESCO STORES 3317', wobble(30)), 20_000);
    expect(b.baselines[0]).toMatchObject({ category: 'Food', method: 'long', baselineMinor: 4000 });
  });

  it('a change of life: level earns its place (the last 12 weeks, not the year before)', () => {
    const b = build(weeklyAt('TESCO STORES 3317', [...Array(PLAN_WEEKS).fill(40), ...Array(20).fill(90)]), 20_000);
    expect(b.baselines[0]).toMatchObject({ method: 'level', baselineMinor: 4000 });
  });

  it(`too few weeks to choose on: long from ${LONG_MIN_WEEKS} known weeks, else level`, () => {
    const early = (weeks: number) => buildCategoryPlan({
      txns: prep(weeklyAt('TESCO STORES 3317', wobble(weeks))), obligationTxnIds: new Set(), today: TODAY, weeklyFigure: 20_000,
      currency: 'GBP', selectBefore: mon(weeks - 2), // only the oldest two weeks may be held out: under SELECT_MIN_WEEKS
    }).baselines[0].method;
    expect(early(LONG_MIN_WEEKS)).toBe('long');
    expect(early(LONG_MIN_WEEKS - 1)).toBe('level');
    expect(SELECT_MIN_WEEKS).toBeGreaterThan(2);
  });

  it('a steady rise is a trend', () => {
    const b = build(weeklyAt('TESCO STORES 3317', [55, 50, 45, 40, 35, 30, 25, 20]), 20_000);
    expect(b.baselines[0]).toMatchObject({ category: 'Food', method: 'trend', baselineMinor: 6000 });
  });
  it('a category with empty weeks is never a trend (one big week after quiet ones is a jump)', () => {
    const rising = [40, 35, 30, 25, 20, 15, 10, 5]; // newest first
    const steady = weeklyAt('TESCO STORES 3317', Array(8).fill(40));
    expect(build([...steady, ...weeklyAt('BOOTS', rising, 2)], 20_000).baselines.find((x) => x.category === 'Health')?.method).toBe('trend');
    const gappy = weeklyAt('BOOTS', [40, 35, 0, 25, 20, 15, 10, 5], 2).filter((t) => t.amount !== 0);
    expect(build([...steady, ...gappy], 20_000).baselines.find((x) => x.category === 'Health')?.method).not.toBe('trend');
  });
  it('a falling line that runs out to nothing is not used', () => {
    const b = build(weeklyAt('TESCO STORES 3317', [2, 10, 20, 30, 40, 50, 60, 70]), 20_000);
    expect(b.baselines[0].method).not.toBe('trend');
    expect(b.baselines[0].baselineMinor).toBeGreaterThan(0);
  });
});

describe('fitting to the weekly figure', () => {
  // One payment a week per category, values chosen so each has room above its 25th percentile.
  const history = [
    ...weeklyAt('TESCO STORES 3317', [100, 40, 100, 160, 50, 100, 150, 100]),
    ...weeklyAt('TFL TRAVEL CH', [30, 10, 30, 50, 12, 30, 45, 30], 2),
    ...weeklyAt('ODEON CINEMAS', [40, 10, 40, 60, 10, 50, 60, 20], 4),
    ...weeklyAt('ARGOS', [30, 8, 30, 45, 9, 30, 40, 30], 5),
    ...weeklyAt('BOOTS', [10, 10, 10, 10, 10, 10, 10, 10], 6),
  ];
  const usual = build(history, 1_000_000);
  const room = (category: string) => {
    const b = usual.baselines.find((x) => x.category === category)!;
    const lowest = Math.max(b.floorMinor, Math.ceil((b.baselineMinor * (1 - MAX_GRADUAL_CUT_PCT)) / 100) * 100);
    return b.baselineMinor - lowest;
  };
  const tier1 = room('Entertainment') + room('Shopping');
  const tier2 = room('Food') + room('Transport');

  it('under it: targets are the baselines and the spare is named, held in Everything else', () => {
    const b = build(history, usual.usualWeekMinor + 2_345);
    expect(b.plan.status).toBe('ready');
    expect(b.plan.spareMinor).toBe(2_345);
    expect(target(b, EVERYTHING_ELSE)).toBe(2_345);
    expect(target(b, 'Food')).toBe(baseline(usual, 'Food'));
    expect(sum(b)).toBe(usual.usualWeekMinor + 2_345);
  });

  it('exactly at it: no spare, no Everything else', () => {
    const b = build(history, usual.usualWeekMinor);
    expect(b.plan.spareMinor).toBeUndefined();
    expect(b.plan.targets.some((t) => t.category === EVERYTHING_ELSE)).toBe(false);
    expect(sum(b)).toBe(usual.usualWeekMinor);
  });

  it('a little over: Entertainment, Shopping and Other give way first, only as much as needed', () => {
    expect(tier1).toBeGreaterThan(500);
    const b = build(history, usual.usualWeekMinor - 500);
    expect(b.plan.status).toBe('ready');
    expect(b.trims.map((t) => t.category).every((c) => ['Entertainment', 'Shopping', 'Other'].includes(c))).toBe(true);
    expect(b.trims.reduce((s, t) => s + t.fromMinor - t.toMinor, 0)).toBe(500);
    expect(target(b, 'Food')).toBe(baseline(usual, 'Food'));
    expect(target(b, 'Health')).toBe(baseline(usual, 'Health')); // never trimmed
    expect(sum(b)).toBe(usual.usualWeekMinor - 500);
  });

  it('more over: then Food and Transport, each by at most 25% and never below its 25th-percentile week', () => {
    expect(tier2).toBeGreaterThan(300);
    const b = build(history, usual.usualWeekMinor - tier1 - 300);
    expect(b.plan.status).toBe('ready');
    for (const t of b.trims) {
      const base = usual.baselines.find((x) => x.category === t.category)!;
      expect(t.toMinor).toBeGreaterThanOrEqual(base.floorMinor);
      expect(t.toMinor).toBeGreaterThanOrEqual(base.baselineMinor * (1 - MAX_GRADUAL_CUT_PCT));
    }
    expect(b.trims.filter((t) => t.category === 'Food' || t.category === 'Transport').reduce((s, t) => s + t.fromMinor - t.toMinor, 0)).toBe(300);
    expect(sum(b)).toBe(usual.usualWeekMinor - tier1 - 300);
  });

  it('still over: status over, said plainly, no targets invented', () => {
    const b = build(history, usual.usualWeekMinor - tier1 - tier2 - 100);
    expect(b.plan.status).toBe('over');
    expect(b.plan.targets).toEqual([]);
    expect(b.overByMinor).toBe(100);
    expect(b.usualWeekMinor).toBe(usual.usualWeekMinor);
  });

  it('a week of nothing (a shortfall week) with spending is over', () => {
    const b = build(history, 0);
    expect(b.plan.status).toBe('over');
    expect(b.overByMinor).toBe(usual.usualWeekMinor - tier1 - tier2);
  });

  it('targets sum to the weekly figure exactly, none below zero, at every figure (GBP and NGN)', () => {
    const ngn = history.map((t) => ({ ...t, amount: t.amount * 2000 }));
    for (const [txns, currency, scale] of [[history, 'GBP', 1], [ngn, 'NGN', 2000]] as const) {
      const u = buildCategoryPlan({ txns: prep([...txns]), obligationTxnIds: new Set(), today: TODAY, weeklyFigure: 1e12, currency }).usualWeekMinor;
      for (const w of [u, u + 1, u + 99, u + 12_345 * scale, u - 1, u - 250 * scale, u - 1_001 * scale, u - 1_999 * scale, 2 * u, 37]) {
        const b = buildCategoryPlan({ txns: prep([...txns]), obligationTxnIds: new Set(), today: TODAY, weeklyFigure: w, currency });
        if (b.plan.status === 'ready') {
          expect(sum(b), `${currency} ${w}`).toBe(w);
          for (const t of b.plan.targets) expect(t.weeklyMinor).toBeGreaterThan(0);
          // Whole units, apart from the spare (which holds any part unit of the figure).
          for (const t of b.plan.targets) if (t.category !== EVERYTHING_ELSE) expect(t.weeklyMinor % 100).toBe(0);
        } else {
          expect(b.plan.status).toBe('over');
          expect(b.plan.targets).toEqual([]);
          expect(b.overByMinor).toBeGreaterThan(0);
        }
      }
    }
  });

  it('is deterministic: the same input gives the same plan, in any order', () => {
    const a = build(history, usual.usualWeekMinor - 700);
    const again = build(history, usual.usualWeekMinor - 700);
    const reversed = build([...history].reverse(), usual.usualWeekMinor - 700);
    expect(again).toEqual(a);
    expect(reversed).toEqual(a);
  });
});

describe('statuses', () => {
  it('no_history: nothing at all, or no everyday spending', () => {
    expect(build([], 20_000).plan).toMatchObject({ status: 'no_history', targets: [], weeklyFigure: 20_000, builtDay: TODAY });
    const rent = [1, 2, 3, 4, 5].map((k) => tx(addDays(mon(k), 0), 700, 'OPENRENT LETTINGS RENT', { type: 'direct_debit' }));
    expect(build(rent, 20_000, { obligations: new Set(rent.map((t) => t.id)) }).plan.status).toBe('no_history');
  });
  it(`need_more_history: under ${PLAN_MIN_WEEKS} full weeks, and how many more`, () => {
    const b = build(weeklyAt('TESCO STORES 3317', [40, 40, 40]), 20_000);
    expect(b.plan.status).toBe('need_more_history');
    expect(b.weeksNeeded).toBe(PLAN_MIN_WEEKS - 3);
    expect(b.plan.targets).toEqual([]);
  });
  it('this week and later are never read', () => {
    const past = weeklyAt('TESCO STORES 3317', [40, 40, 40, 40]);
    const now = [tx(TODAY, 500, 'TESCO STORES 3317'), tx(addDays(TODAY, 3), 500, 'TESCO STORES 3317')];
    expect(build([...past, ...now], 20_000)).toEqual(build(past, 20_000));
  });
});

describe('naira', () => {
  it('a naira plan: whole naira, sums exactly', () => {
    // tx() takes major units: 18_000 is ₦18,000 (1,800,000 kobo).
    const txns = [
      ...weeklyAt('POS SHOPRITE LEKKI', [18_000, 22_000, 20_000, 19_500, 21_000, 20_500]).map((t) => ({ ...t, category: 'Food' as const })),
      ...weeklyAt('BOLT RIDE LAGOS', [6_000, 7_500, 6_500, 7_000, 8_000, 6_000], 2),
    ];
    const b = build(txns, 3_500_000 + 37, { currency: 'NGN' });
    expect(b.plan.status).toBe('ready');
    expect(b.plan.currency).toBe('NGN');
    expect(target(b, 'Food')).toBe(2_025_000); // ₦20,250
    expect(target(b, 'Transport')).toBe(675_000); // ₦6,750
    expect(b.plan.spareMinor).toBe(800_037);
    expect(sum(b)).toBe(3_500_037);
  });
});

describe('reading a plan', () => {
  it('spentByPlanCategory: everyday spending per plan category, the rest under Everything else, never below nothing', () => {
    const food = weeklyAt('TESCO STORES 3317', [40, 40, 40, 40, 40, 40]); // run 8: six weeks (PLAN_MIN_WEEKS)
    const b = build(food, 10_000);
    const week = [
      tx(TODAY, 12, 'TESCO STORES 3317'), tx(TODAY, 9, 'BOOTS'), tx(addDays(TODAY, 1), -20, 'BOOTS REFUND', { type: 'refund' }),
      tx(addDays(TODAY, 1), 30, 'BOOTS'), tx(addDays(TODAY, 2), 100, 'TO MY SAVINGS POT', { type: 'transfer_own' }),
    ];
    const spent = spentByPlanCategory(b.plan, prep(week), new Set(), TODAY, addDays(TODAY, 6));
    expect([...spent.entries()]).toEqual([['Food', 1200], [EVERYTHING_ELSE, 1900]]);
  });

  it('categoryPlanFromAnalysis reads an Analysis (its bills out)', () => {
    const txns = [
      ...weeklyAt('TESCO STORES 3317', [40, 41, 39, 40, 42, 38, 40, 40]),
      ...[1, 5].map((k) => tx(addDays(mon(k), 0), 15, 'VODAFONE LTD', { type: 'direct_debit' })),
    ];
    const a = analyse({ txns, asOf: TODAY });
    const b = categoryPlanFromAnalysis(a, { weeklyFigure: 10_000, currency: 'GBP' });
    expect(b.plan.status).toBe('ready');
    expect(b.baselines.map((x) => x.category)).toEqual(['Food']);
  });
});

describe('backtestPlan', () => {
  it('scores the last 4 weeks, each built only from the weeks before it', () => {
    const txns = prep(weeklyAt('TESCO STORES 3317', Array(12).fill(40)));
    const bt = backtestPlan({ txns, obligationTxnIds: new Set(), today: TODAY, currency: 'GBP' });
    expect(bt.weeks.map((w) => w.weekStart)).toEqual([mon(4), mon(3), mon(2), mon(1)]);
    expect(bt.weeks.every((w) => w.scored)).toBe(true);
    expect(bt.engine).toEqual({ cells: BACKTEST_WEEKS, medianErrorMinor: 0, withinShare: 1 });
    expect(bt.naive).toEqual({ cells: BACKTEST_WEEKS, medianErrorMinor: 0, withinShare: 1 });
  });

  it('does not score a week the plan could not be built for', () => {
    // Run 8 (PLAN_MIN_WEEKS 4 -> 6): eight weeks, so the last two scored weeks have six or more before them.
    const txns = prep(weeklyAt('TESCO STORES 3317', [40, 40, 40, 40, 40, 40, 40, 40]));
    const bt = backtestPlan({ txns, obligationTxnIds: new Set(), today: TODAY, currency: 'GBP' });
    expect(bt.weeks.map((w) => [w.status, w.scored])).toEqual([
      ['need_more_history', false], ['need_more_history', false], ['ready', true], ['ready', true],
    ]);
  });

  it('no peeking: each scored week is built from the weeks before it, its methods chosen only on weeks before the window', () => {
    const txns = prep([
      ...weeklyAt('TESCO STORES 3317', Array.from({ length: 30 }, (_, k) => (k < 10 ? 30 : 50) + (k % 3) * 4)),
      ...weeklyAt('ODEON CINEMAS', Array.from({ length: 30 }, (_, k) => (k % 2 ? 0 : 12 + (k % 5))), 4).filter((t) => t.amount !== 0),
    ]);
    const common = { txns, obligationTxnIds: new Set<string>(), today: TODAY, currency: 'GBP' as const };
    const bt = backtestPlan({ ...common, weeks: 6 });
    for (const w of bt.weeks) {
      const by = buildCategoryPlan({ ...common, txns: txns.filter((t) => t.date < w.weekStart), today: w.weekStart, weeklyFigure: 1e12, selectBefore: mon(6) });
      expect(w.engine.map((c) => [c.category, c.predictedMinor])).toEqual(
        by.baselines.map((b) => [b.category, b.baselineMinor]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
      );
    }
    expect(bt.scoredWeeks).toBe(6);
  });

  it('naiveWeekly is the mean of all weeks (a spike in, a gap as nothing)', () => {
    const txns = prep([tx(mon(4), 40, 'TESCO STORES 3317'), tx(mon(1), 40, 'TESCO STORES 3317'), tx(mon(1), 400, 'IKEA LTD')]);
    const naive = naiveWeekly(txns, new Set(), TODAY);
    expect(naive.get('Food')).toBeCloseTo(2000); // £80 over 4 weeks
    expect(naive.get('Shopping')).toBeCloseTo(10_000);
  });
});

describe('the fixtures', () => {
  it('are deterministic', () => {
    for (const f of [lumpyShopper, gigWorker, thinHistory]) expect(f.history()).toEqual(f.history());
  });
  it('the thin history needs PLAN_MIN_WEEKS less its three weeks (run 8: 6 - 3 = 3 more)', () => {
    const row = evalPlan().find((r) => r.id === 'thin')!;
    expect(row.build.plan.status).toBe('need_more_history');
    expect(row.build.plan.basis.weeks).toBe(3);
    expect(row.build.weeksNeeded).toBe(PLAN_MIN_WEEKS - 3);
    expect(row.build.weeksNeeded).toBe(3);
  });
});

describe('npm run eval:plan: the engine against the naive plan (the numbers are held here)', () => {
  const rows = evalPlan();
  const score = (b: (typeof rows)[number]['short']) => ({
    weeks: b.scoredWeeks, cells: b.engine.cells, engine: b.engine.medianErrorMinor, naive: b.naive.medianErrorMinor,
    engineWithin: b.engine.withinShare === null ? null : Math.round(b.engine.withinShare * 100),
    naiveWithin: b.naive.withinShare === null ? null : Math.round(b.naive.withinShare * 100),
  });
  const table = Object.fromEntries(rows.map((r) => [r.id, { status: r.build.plan.status, w4: score(r.short), w20: score(r.long) }]));

  it('holds the table (4 and 20 weeks)', () => {
    expect(table).toEqual({
      sam: { status: 'ready', w4: { weeks: 4, cells: 24, engine: 1232, naive: 1232, engineWithin: 4, naiveWithin: 4 }, w20: { weeks: 20, cells: 120, engine: 1001, naive: 1000, engineWithin: 15, naiveWithin: 13 } },
      priya: { status: 'ready', w4: { weeks: 4, cells: 22, engine: 598, naive: 598, engineWithin: 32, naiveWithin: 36 }, w20: { weeks: 20, cells: 118, engine: 605, naive: 632, engineWithin: 14, naiveWithin: 16 } },
      jay: { status: 'ready', w4: { weeks: 4, cells: 24, engine: 850, naive: 839, engineWithin: 25, naiveWithin: 29 }, w20: { weeks: 20, cells: 120, engine: 900, naive: 900, engineWithin: 23, naiveWithin: 24 } },
      alex: { status: 'ready', w4: { weeks: 4, cells: 24, engine: 3060, naive: 2519, engineWithin: 4, naiveWithin: 4 }, w20: { weeks: 20, cells: 120, engine: 2147, naive: 2200, engineWithin: 16, naiveWithin: 17 } },
      lumpy: { status: 'ready', w4: { weeks: 4, cells: 16, engine: 1595, naive: 2185, engineWithin: 0, naiveWithin: 13 }, w20: { weeks: 17, cells: 68, engine: 2233, naive: 2453, engineWithin: 22, naiveWithin: 21 } },
      gig: { status: 'over', w4: { weeks: 4, cells: 20, engine: 584950, naive: 584950, engineWithin: 20, naiveWithin: 20 }, w20: { weeks: 20, cells: 99, engine: 512100, naive: 546900, engineWithin: 28, naiveWithin: 29 } },
      thin: { status: 'need_more_history', w4: { weeks: 0, cells: 0, engine: null, naive: null, engineWithin: null, naiveWithin: null }, w20: { weeks: 0, cells: 0, engine: null, naive: null, engineWithin: null, naiveWithin: null } },
    });
  });

  // One table is one draw. On these synthetic people a 4-week window is noise and a single 20-week window is luck either way
  // (task 12.1 review: the default draws happened to look good), so the claims are checked over many draws below.
  it('runs twice to the same table', () => {
    expect(formatEvalPlan(evalPlan())).toBe(formatEvalPlan(rows));
  });
});

describe('npm run eval:plan, many draws: what holds on every draw, and the honest 20-week numbers', () => {
  const draws = evalPlanDraws();
  const lumpy = draws.filter((d) => d.fixture === 'lumpy');
  const summary = Object.fromEntries(summariseDraws(draws).map((s) => [s.fixture, {
    draws: s.draws, median: Number(s.medianRatio.toFixed(3)), worst: Number(s.worstRatio.toFixed(3)), best: Number(s.bestRatio.toFixed(3)),
    atOrUnder: Math.round(s.atOrUnderShare * 100),
  }]));

  it('draws: the lumpy shopper on 13 seeds, the gig worker on 9, the demo people on 7 Mondays ending 9 Nov', () => {
    expect(PERSONA_DRAW_MONDAYS).toEqual(['2026-09-28', '2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09']);
    expect(lumpy.length).toBe(1 + LUMPY_DRAW_SEEDS.length);
    expect(draws.filter((d) => d.fixture === 'gig').length).toBe(1 + GIG_DRAW_SEEDS.length);
    expect(draws.length).toBe(4 * 7 + 13 + 9);
  });

  it('(a) the lumpy shopper, the next 4 weeks: the engine\'s median error is under the naive plan\'s on every draw', () => {
    for (const d of lumpy) expect(d.engine4 as number, d.draw).toBeLessThan(d.naive4 as number);
  });

  it('(b) the lumpy shopper, Shopping (its one-off spike set aside): the engine\'s error is under the naive plan\'s on every draw', () => {
    for (const d of lumpy) {
      expect(d.shopping4!.engine, `${d.draw}, 4 weeks`).toBeLessThan(d.shopping4!.naive);
      expect(d.shopping20!.engineMean, `${d.draw}, 20 weeks, mean error`).toBeLessThan(d.shopping20!.naiveMean);
    }
    // Over 20 weeks by MEDIAN error Shopping is under naive on only 8 of 13 draws: not claimed.
    expect(lumpy.filter((d) => d.shopping20!.engine < d.shopping20!.naive).length).toBe(8);
  });

  it('(c) the 20-week engine / naive ratio across draws: the honest numbers', () => {
    expect(summary).toEqual({
      sam: { draws: 7, median: 1.084, worst: 1.113, best: 1.001, atOrUnder: 0 },
      priya: { draws: 7, median: 0.901, worst: 0.957, best: 0.846, atOrUnder: 100 },
      jay: { draws: 7, median: 1, worst: 1.041, best: 1, atOrUnder: 86 },
      alex: { draws: 7, median: 1.024, worst: 1.077, best: 0.976, atOrUnder: 43 },
      lumpy: { draws: 13, median: 1.036, worst: 1.134, best: 0.869, atOrUnder: 23 },
      gig: { draws: 9, median: 0.998, worst: 1.085, best: 0.936, atOrUnder: 67 },
      all: { draws: 50, median: 1, worst: 1.134, best: 0.846, atOrUnder: 50 },
    });
  });

  it('(c) the median ratio across draws is at most 1.05 on every fixture where that is true; sam is not (1.08), so it is not required', () => {
    for (const id of ['priya', 'jay', 'alex', 'lumpy', 'gig']) expect(summary[id].median, id).toBeLessThanOrEqual(1.05);
    expect(summary.sam.median).toBeGreaterThan(1.05); // held honestly: the long-run mean is a little better for sam
  });
});
