// The category plan (task 12.1): a weekly target per spending category, built from what the person really spends and fitted to
// the weekly figure the engine already makes (engine/budget.ts, which this file never changes). Plus its accuracy check
// (backtestPlan) against the naive "mean of all weeks" plan.
//
// Ported to WEEKS (Monday to Sunday in the person's own zone: the days on Txn are already local) from the app at 1b789c56:
//  - lib/spendingAudit.ts: robustMonthly (the median once there are 3 samples, the mean below that), unknown periods are not
//    £0, a part period scaled by at most MAX_PARTIAL_SCALE = 2.5, a refund that outweighs its own period carried back to the
//    period before it, the one-off spike rule (one payment at least SPIKE_SHARE = 80% of the category and at least
//    SPIKE_TYPICAL_MULTIPLE = 3 times its usual payment goes aside, not into the baseline), MAX_GRADUAL_CUT_PCT = 0.25 and
//    "cut only what the plan needs" (buildBudgetFromAudit's trimPool), the largest-remainder rounding of scaleBucket;
//  - lib/budgetPlan.ts: the statuses (no_history, need_more_history, ready, and over_income here called 'over'), and "when it
//    does not fit, say so instead of inventing a cheaper life" (no targets for an 'over' plan);
//  - supabase/functions/_shared/spendingForecast.ts: level / trend / seasonal, each picked by its own walk-forward backtest
//    error, level by default; the trend's robustness checks; seasonal only with two full cycles. Level here is the median of the
//    last PLAN_WEEKS weeks (the brief: "the last 8 to 12 full weeks, the median"), not of the last 3 months.
//    Rework (orchestrator, 12 Nov): a fourth method, 'long' (the mean of up to LONG_WEEKS known weeks), and the choice is made on
//    rolling-origin errors over weeks before `selectBefore` only, with a noisier method chosen only when it beats the steadier one
//    by EARN_MARGIN (the app's 5% rule for trend, applied to level against long as well).
// Changes from the app, besides months becoming weeks:
//  - the spike rule reads one week: a payment is set aside when it is at least 80% of its category's spending in its week, at
//    least 3 times the category's usual payment, and nothing else in the category comes near it (SPIKE_REPEAT_SHARE), because a
//    weekly window would otherwise call every weekly big shop a spike;
//  - a fortnightly or monthly shop habit (engine/habits.ts detectHabits) is spread across its weeks at its own weekly rate;
//  - a thin category (under CATEGORY_MIN_WEEKS weeks or CATEGORY_MIN_PAYMENTS payments) goes into 'Everything else';
//  - targets are whole units of the currency and sum to the weekly figure exactly; spare money is named (spareMinor) and held
//    in 'Everything else'.
//
// What counts: everyday spending only (engine/filters.ts spendEffect: bills, own-account moves, savings and repayments out;
// matched refunds netted in the week they land). A payment the person called a one-off is left out, as in engine/analyse.ts.
// Pure and deterministic: no clock (today is passed in), no I/O, no model. Money is integer minor units throughout.
import type {
  AnswerRule, Analysis, Category, CategoryPlan, CategoryPlanStatus, CategoryTarget, CurrencyCode, IsoDay, PlanCategory, Pence, Txn,
} from '../types';
import { addDays, diffDays, weekStartOf } from '../clock';
import { THRESHOLDS } from '../money';
import { categorise } from './categorise';
import { everydaySplit, spendEffect } from './filters';
import { detectHabits, type Habit } from './habits';
import { normaliseKey, slugKey } from './normalise';
import { obligationTxnIds } from './analyse';

// ---- tunables ------------------------------------------------------------------------------------------------------------------

/** The baseline reads at most this many of the latest full weeks that have data. */
export const PLAN_WEEKS = 12;
/**
 * Fewer full weeks with data than this: status 'need_more_history' (the chat then says how many more weeks are needed).
 * Run 8, questions 169 and 173 (the owner: "at least 6 weeks"): 6, was 4.
 */
export const PLAN_MIN_WEEKS = 6;
/** The trend and seasonal checks read up to this many weeks back (seasonal needs two full years). */
export const SERIES_MAX_WEEKS = 104;
/** A category with spending in fewer weeks than this (inside the PLAN_WEEKS window) goes into 'Everything else'. */
export const CATEGORY_MIN_WEEKS = 4;
/** ...or with fewer payments than this. */
export const CATEGORY_MIN_PAYMENTS = 3;
/** A part week (the first week of history) is scaled up to a full week by 7 / days seen, never by more than this. */
export const MAX_PART_WEEK_SCALE = 2.5;
/** A first week seen for fewer days than this is unknown (7 / 2.5 = 2.8 days). */
export const MIN_PART_WEEK_DAYS = 3;
/** A spike is at least this share of its category's spending in its week (the app's SPIKE_SHARE)... */
export const SPIKE_SHARE = 0.8;
/** ...at least this many times the category's usual payment (the app's SPIKE_TYPICAL_MULTIPLE)... */
export const SPIKE_TYPICAL_MULTIPLE = 3;
/** ...and no other payment in the category comes to this share of it (a big payment that repeats is spending, not a spike). */
export const SPIKE_REPEAT_SHARE = 0.5;
/** The usual payment is the category's own median payment when it has at least this many other payments; else everyone's. */
const SPIKE_OWN_TYPICAL_MIN = 3;
/** A flexible category is trimmed by at most this share of its baseline in one step (the app's MAX_GRADUAL_CUT_PCT). */
export const MAX_GRADUAL_CUT_PCT = 0.25;
/** ...and never below this percentile of its own recent weeks. */
export const TRIM_FLOOR_PERCENTILE = 0.25;
/** Which categories may be trimmed to fit the weekly figure, tier by tier. Everything else is never trimmed. */
export const TRIM_ORDER: readonly (readonly Category[])[] = [['Entertainment', 'Shopping', 'Other'], ['Food', 'Transport']];
/** 'long' is the mean of up to this many known weeks. */
export const LONG_WEEKS = 52;
/** With too few weeks to choose a method on, 'long' is used from this many known weeks, else level. */
export const LONG_MIN_WEEKS = 12;
/** A method is chosen on at most this many held-out weeks... */
export const SELECT_WEEKS = 12;
/** ...and only when there are at least this many. */
export const SELECT_MIN_WEEKS = 4;
/** A noisier method (level over long, trend over either) is chosen only when its backtest error is under this share of the other's. */
export const EARN_MARGIN = 0.95;
/** backtestPlan scores this many of the latest full weeks by default (eval:plan also scores BACKTEST_MID_WEEKS and BACKTEST_LONG_WEEKS). */
export const BACKTEST_WEEKS = 4;
/** Run 8, question 173: the owner's horizon ("at least 6 weeks"), scored by eval:plan beside 4 and 20. */
export const BACKTEST_MID_WEEKS = 6;
export const BACKTEST_LONG_WEEKS = 20;
/** A category-week is "within" when the forecast is within this share of what was spent. */
export const BACKTEST_WITHIN_SHARE = 0.2;

export const EVERYTHING_ELSE: PlanCategory = 'Everything else';

/** Weeks are numbered from this Monday. */
const EPOCH_MONDAY: IsoDay = '2000-01-03';
const weekIndexOf = (day: IsoDay): number => Math.round(diffDays(EPOCH_MONDAY, weekStartOf(day)) / 7);
const mondayOf = (index: number): IsoDay => addDays(EPOCH_MONDAY, index * 7);

// ---- small maths (ported) ------------------------------------------------------------------------------------------------------

const mean = (values: number[]): number => values.reduce((s, n) => s + n, 0) / Math.max(1, values.length);
/** spendingForecast.ts median: the average of the two middle values of an even list. */
function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const m = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
}
/** spendingAudit.ts robustMonthly: the median from 3 samples, the mean of 1 or 2. */
function robust(values: number[]): number {
  if (values.length === 0) return 0;
  return values.length < 3 ? mean(values) : median(values);
}
/** Linear-interpolated percentile (p in 0..1). */
function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

// ---- the forecast (ported from spendingForecast.ts, months -> weeks) ---------------------------------------------------------

type Point = { x: number; y: number };
export type PlanMethod = 'level' | 'long' | 'trend' | 'seasonal';
const WEEKS_A_YEAR = 52;

function tailContiguous(points: Point[]): Point[] {
  let start = points.length - 1;
  while (start > 0 && points[start].x - points[start - 1].x === 1) start--;
  return points.slice(Math.max(0, start));
}
/**
 * The baseline: the robust middle of the last PLAN_WEEKS weeks with data. Weeks change from the app: a category with weeks of
 * nothing in it (a cinema trip every few weeks) would have a median of £0 and no money for it at all, so its usual week is the
 * median of the weeks it was bought in, times how often a week has it (intermittent demand, Croston's split of size and rate).
 * With spending in every week this is the plain median.
 */
function level(points: Point[]): number {
  const window = points.slice(-PLAN_WEEKS).map((p) => p.y);
  const spent = window.filter((y) => y > 0);
  if (spent.length === window.length) return robust(window);
  return (robust(spent) * spent.length) / Math.max(1, window.length);
}
/** Robust line over recent weeks. A single jump is not a sustained trend. */
function trend(points: Point[], target: number): number | null {
  const continuous = tailContiguous(points);
  const recent = (continuous.length >= 3 ? continuous : points).slice(-6);
  if (recent.length < 3 || recent[recent.length - 1].x !== target - 1 || recent[recent.length - 1].x - recent[0].x > 12) return null;
  // Weeks change from the app: a category with a week of nothing in it is intermittent, and one big week after quiet ones is a
  // jump, not a trend (a £31 week of Health after £0 weeks made a £47 forecast).
  if (recent.some((p) => p.y <= 0)) return null;
  return fitTrend(recent, target) ?? (recent.length > 3 ? fitTrend(recent.slice(-3), target) : null);
}
function fitTrend(recent: Point[], target: number): number | null {
  const y = recent.map((p) => p.y);
  const last = y.slice(-3);
  const lastPoints = recent.slice(-3);
  const differences = last.slice(1).map((v, i) => (v - last[i]) / (lastPoints[i + 1].x - lastPoints[i].x));
  if (Math.max(...last) - Math.min(...last) <= Math.max(0.001, median(last) * 0.01)) return null;
  if (recent.length === 3) {
    if (differences[0] * differences[1] <= 0) return null;
    if (Math.max(...differences.map(Math.abs)) > Math.min(...differences.map(Math.abs)) * 4) return null;
  }
  const slopes: number[] = [];
  for (let i = 0; i < recent.length; i++) {
    for (let j = i + 1; j < recent.length; j++) slopes.push((recent[j].y - recent[i].y) / (recent[j].x - recent[i].x));
  }
  const slope = median(slopes);
  const intercept = median(recent.map((p) => p.y - slope * (p.x - recent[0].x)));
  const average = mean(y);
  const variance = y.reduce((s, v) => s + (v - average) ** 2, 0);
  const residual = recent.reduce((s, p) => s + (p.y - (intercept + slope * (p.x - recent[0].x))) ** 2, 0);
  if (!variance || 1 - residual / variance < 0.75) return null;
  const directionMatches = y.slice(1).filter((v, i) => (v - y[i]) * slope > 0).length;
  if (directionMatches / (y.length - 1) < 0.6) return null;
  // Bound a one-week extrapolation; never compound spending growth.
  return Math.min(Math.max(...y) * 1.5, Math.max(0, intercept + slope * (target - recent[0].x)));
}
/** The same week last year, moved by the robust year-on-year change. */
function seasonal(points: Point[], target: number): number | null {
  const history = new Map(points.map((p) => [p.x, p.y]));
  const previous = history.get(target - WEEKS_A_YEAR);
  if (previous === undefined) return null;
  const changes: number[] = [];
  for (const p of points.slice(-WEEKS_A_YEAR)) {
    const prior = history.get(p.x - WEEKS_A_YEAR);
    if (prior !== undefined) changes.push(p.y - prior);
  }
  return Math.max(0, previous + (changes.length >= 3 ? median(changes) : 0));
}
/**
 * 'long' (rework 12.1, the orchestrator's decision): the mean of up to LONG_WEEKS known weeks (spikes set aside, refunds netted,
 * unknown weeks left out, habits spread: the same series as level). When a person's weeks are steady, the long mean is the most
 * accurate figure there is; a recent change of life is what level is for. Each category's own backtest picks between them.
 */
function long(points: Point[]): number {
  return mean(points.slice(-LONG_WEEKS).map((p) => p.y));
}
function candidate(points: Point[], target: number, method: PlanMethod): number | null {
  if (method === 'trend') return trend(points, target);
  if (method === 'seasonal') return seasonal(points, target);
  if (method === 'long') return long(points);
  return level(points);
}
/**
 * Rolling-origin errors: each held-out week is predicted only from the weeks before it. Only weeks before `selectBefore` (a week
 * index) are held out, so a backtest that scores a window can choose the method without seeing any week it is scored on. At most
 * the last SELECT_WEEKS such weeks are used.
 */
function backtestErrors(points: Point[], method: PlanMethod, selectBefore: number, seasonalComparison = false): number[] {
  const errors: number[] = [];
  const usable: number[] = [];
  for (let i = seasonalComparison ? WEEKS_A_YEAR : 3; i < points.length; i++) {
    if (points[i].x >= selectBefore || points[i].x !== points[i - 1].x + 1) continue;
    usable.push(i);
  }
  for (const i of usable.slice(-SELECT_WEEKS)) {
    const before = points.slice(0, i);
    if (seasonalComparison && seasonal(before, points[i].x) === null) continue;
    const predicted = candidate(before, points[i].x, method) ?? level(before);
    errors.push(Math.abs(predicted - points[i].y));
  }
  return errors;
}

/**
 * One category's forecast for the week `target`, the method picked by its own rolling-origin backtest on weeks before
 * `selectBefore`: long, unless level beats it by EARN_MARGIN (12 weeks are noisier than 52, so the noisier figure must earn its
 * place, as the app makes trend do), then trend only when it beats that by the same margin,
 * then seasonal only with two full years. With fewer than SELECT_MIN_WEEKS weeks to choose on: long when there are at least
 * LONG_MIN_WEEKS known weeks, else level.
 */
function forecastWeek(points: Point[], target: number, selectBefore: number): { expected: number; method: PlanMethod } {
  if (points.length === 0) return { expected: 0, method: 'level' };
  const levelErrors = backtestErrors(points, 'level', selectBefore);
  if (levelErrors.length < SELECT_MIN_WEEKS) {
    const method: PlanMethod = points.length >= LONG_MIN_WEEKS ? 'long' : 'level';
    return { expected: Math.max(0, candidate(points, target, method) ?? 0), method };
  }
  const longErrors = backtestErrors(points, 'long', selectBefore);
  let method: PlanMethod = mean(levelErrors) < mean(longErrors) * EARN_MARGIN ? 'level' : 'long';
  let expected = candidate(points, target, method) as number;
  let errors = method === 'long' ? longErrors : levelErrors;
  const trending = trend(points, target);
  const trendErrors = backtestErrors(points, 'trend', selectBefore);
  // The app keeps a falling line clamped to nothing as "unproven" (trendRanOutOfData); a plan cannot give a category with
  // spending last week no money at all, so such a trend is not used.
  const ranOut = trending !== null && trending <= 0 && points[points.length - 1].y > 0;
  if (trending !== null && !ranOut && mean(trendErrors) < mean(errors) * EARN_MARGIN) {
    method = 'trend'; expected = trending; errors = trendErrors;
  }
  const fresh = points[points.length - 1].x === target - 1;
  if (fresh && tailContiguous(points).length >= 2 * WEEKS_A_YEAR) {
    const seasonalExpected = seasonal(points, target);
    const seasonalErrors = backtestErrors(points, 'seasonal', selectBefore, true);
    const comparisonErrors = backtestErrors(points, method, selectBefore, true);
    if (seasonalExpected !== null && seasonalErrors.length >= 6 && mean(seasonalErrors) + 0.001 < mean(comparisonErrors) * 0.85) {
      method = 'seasonal'; expected = seasonalExpected;
    }
  }
  return { expected: Number.isFinite(expected) ? Math.max(0, expected) : 0, method };
}

// ---- the weekly series ---------------------------------------------------------------------------------------------------------

export interface CategoryPlanInput {
  /** Categorised txns with refunds matched (Analysis.txns). Anything dated in today's week or later is not read. */
  txns: readonly Txn[];
  /** Bill and repayment payments (engine/analyse.ts obligationTxnIds): never everyday spending. */
  obligationTxnIds: ReadonlySet<string>;
  /** The person's own local day. The plan is for the week that contains it, built from the full weeks before it. */
  today: IsoDay;
  /** The engine's weekly figure (WeekPlan.budget, not the part-week `available`). Targets sum to it exactly. */
  weeklyFigure: Pence;
  currency: CurrencyCode;
  /** Answer rules: a payment called a one-off is left out (the same rule as engine/analyse.ts). */
  rules?: readonly AnswerRule[];
  /**
   * Methods are chosen only on weeks before this Monday (default: today's week, so every earlier week). backtestPlan passes the
   * first week it scores, so a method is never chosen on a week it is then scored on.
   */
  selectBefore?: IsoDay;
}

/** A payment set aside as a one-off spike: it is not built into the baseline. */
export interface SetAsideSpike { txnId: string; category: Category; amountMinor: Pence; day: IsoDay }
/** A fortnightly or monthly shop habit spread across its weeks. */
export interface SpreadHabit { shopKey: string; shop: string; category: Category; cadence: Habit['cadence']; weeklyMinor: Pence }

interface Series {
  /** Observed week indices (any txn at all in the week), oldest first, at most SERIES_MAX_WEEKS. */
  weeks: number[];
  /** Per category, its value in each observed week (same order as `weeks`). */
  values: Map<Category, number[]>;
  /** Inside the PLAN_WEEKS window: weeks with a payment and the number of payments, per category. */
  windowWeeksWithSpend: Map<Category, number>;
  windowPayments: Map<Category, number>;
  spikes: SetAsideSpike[];
  spread: SpreadHabit[];
  /** The first day of any txn (before today's week), or undefined when there is none. */
  firstDay?: IsoDay;
}

/** Money-out txns the person called a one-off (engine/analyse.ts withoutOneOffs, which is not exported: kept identical). */
function withoutOneOffs(txns: readonly Txn[], rules: readonly AnswerRule[]): Txn[] {
  const oneOffs = rules.filter((r) => r.meaning === 'one_off' && r.direction !== 'in');
  if (!oneOffs.length) return [...txns];
  const ids = new Set(oneOffs.flatMap((r) => r.txnIds ?? []));
  const keys = new Set(oneOffs.filter((r) => !r.txnIds?.length).map((r) => slugKey(r.key)));
  return txns.filter((t) => t.amount >= 0 || (!ids.has(t.id) && !keys.has(slugKey(normaliseKey(t)))));
}

const categoryOf = (t: Txn): Category => t.category ?? categorise(t).category;

/** The most common category among a habit's visits (ties: alphabetical), so its spread lands where its visits were. */
function habitCategory(ids: readonly string[], byId: ReadonlyMap<string, Txn>): Category {
  const counts = new Map<Category, number>();
  for (const id of ids) {
    const t = byId.get(id);
    if (t) counts.set(categoryOf(t), (counts.get(categoryOf(t)) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? 'Other';
}

function buildSeries(i: CategoryPlanInput): Series {
  const thisWeek = weekStartOf(i.today);
  const thisIndex = weekIndexOf(thisWeek);
  const before = i.txns.filter((t) => t.date < thisWeek);
  const firstDay = before.reduce<IsoDay | undefined>((m, t) => (!m || t.date < m ? t.date : m), undefined);
  const empty: Series = {
    weeks: [], values: new Map(), windowWeeksWithSpend: new Map(), windowPayments: new Map(), spikes: [], spread: [],
  };
  if (!firstDay) return empty;

  // A week with no data at all is unknown (not £0). The first week of history may be a part week: scaled up to a full week by at
  // most MAX_PART_WEEK_SCALE, and unknown when it was seen for fewer than MIN_PART_WEEK_DAYS days.
  const firstIndex = weekIndexOf(firstDay);
  const seenDaysFirst = diffDays(firstDay, addDays(mondayOf(firstIndex), 6)) + 1;
  const observed = new Set<number>();
  for (const t of before) observed.add(weekIndexOf(t.date));
  if (seenDaysFirst < MIN_PART_WEEK_DAYS) observed.delete(firstIndex);
  const weeks = [...observed].filter((w) => w >= thisIndex - SERIES_MAX_WEEKS && w < thisIndex).sort((a, b) => a - b);
  if (weeks.length === 0) return { ...empty, firstDay };
  const firstScale = seenDaysFirst < 7 ? Math.min(MAX_PART_WEEK_SCALE, 7 / seenDaysFirst) : 1;
  const pos = new Map(weeks.map((w, n) => [w, n]));
  const windowStart = weeks[Math.max(0, weeks.length - PLAN_WEEKS)];

  const txns = withoutOneOffs(before, i.rules ?? []).filter((t) => pos.has(weekIndexOf(t.date)));
  const byId = new Map(txns.map((t) => [t.id, t]));

  // Fortnightly and monthly shop habits are spread across their weeks at their own weekly rate (engine/habits.ts weeklyMinor), so
  // a big shop every other week does not read as one calm week and one bad one. A weekly habit needs no spreading.
  const habits = detectHabits({ txns, asOf: addDays(thisWeek, -1), currency: i.currency, obligationTxnIds: i.obligationTxnIds })
    .filter((h) => h.cadence !== 'weekly');
  const visitCategory = new Map<string, Category>(); // a habit visit -> the category its spread is added to
  const spread: SpreadHabit[] = [];
  const habitAdds: { category: Category; from: number; to: number; weekly: number }[] = [];
  for (const h of habits) {
    const visits = h.txnIds.filter((id) => byId.has(id));
    if (visits.length === 0) continue;
    const category = habitCategory(visits, byId);
    for (const id of visits) visitCategory.set(id, category);
    const periodDays = h.cadence === 'fortnightly' ? 14 : Math.round((7 * WEEKS_A_YEAR) / 12);
    const firstVisit = visits.map((id) => (byId.get(id) as Txn).date).sort()[0];
    habitAdds.push({ category, from: weekIndexOf(firstVisit), to: weekIndexOf(addDays(h.lastDay, periodDays - 1)), weekly: h.weeklyMinor });
    spread.push({ shopKey: h.shopKey, shop: h.shop, category, cadence: h.cadence, weeklyMinor: h.weeklyMinor });
  }

  // Everyday payments and refunds, per category and week (habit visits are carried by their spread instead).
  type Pay = { t: Txn; category: Category; week: number; amount: number };
  const payments: Pay[] = [];
  const credits: Pay[] = [];
  for (const t of txns) {
    if (visitCategory.has(t.id)) continue;
    const category = categoryOf(t);
    const effect = spendEffect({ ...t, category }, i.obligationTxnIds); // a refund takes off what it was bought under (REFUND_RULE)
    if (effect === 0) continue;
    // Both lists hold positive amounts: a payment adds to its week, a refund takes off it.
    (effect > 0 ? payments : credits).push({ t, category, week: weekIndexOf(t.date), amount: Math.abs(effect) });
  }

  // The one-off spike rule. The usual payment is the category's own median (without the candidate) when it has enough other
  // payments, else everyone's median payment (the app's `typical`).
  const everyone = median(payments.map((p) => p.amount));
  const byCategory = new Map<Category, Pay[]>();
  for (const p of payments) {
    const list = byCategory.get(p.category);
    if (list) list.push(p); else byCategory.set(p.category, [p]);
  }
  const spikeIds = new Set<string>();
  const spikes: SetAsideSpike[] = [];
  for (const [category, list] of byCategory) {
    const weekTotals = new Map<number, number>();
    for (const p of list) weekTotals.set(p.week, (weekTotals.get(p.week) ?? 0) + p.amount);
    // The biggest payment: only it can have no other payment near it (SPIKE_REPEAT_SHARE <= 1), so it is the one candidate.
    const p = list.reduce((a, b) => (b.amount > a.amount || (b.amount === a.amount && b.t.id < a.t.id) ? b : a));
    const others = list.filter((o) => o !== p);
    if (p.amount < (weekTotals.get(p.week) as number) * SPIKE_SHARE) continue;
    if (others.some((o) => o.amount >= p.amount * SPIKE_REPEAT_SHARE)) continue;
    const usual = others.length >= SPIKE_OWN_TYPICAL_MIN ? median(others.map((o) => o.amount)) : everyone;
    if (p.amount < usual * SPIKE_TYPICAL_MULTIPLE) continue;
    spikeIds.add(p.t.id);
    spikes.push({ txnId: p.t.id, category, amountMinor: p.amount, day: p.t.date });
  }
  spikes.sort((a, b) => a.day.localeCompare(b.day) || a.txnId.localeCompare(b.txnId));

  // Nets per week. A refund of a payment set aside is set aside with it (never netted twice).
  const nets = new Map<Category, number[]>();
  const netsOf = (c: Category): number[] => {
    let v = nets.get(c);
    if (!v) { v = weeks.map(() => 0); nets.set(c, v); }
    return v;
  };
  for (const p of payments) if (!spikeIds.has(p.t.id)) netsOf(p.category)[pos.get(p.week) as number] += p.amount;
  for (const c of credits) if (!(c.t.refundOf && spikeIds.has(c.t.refundOf))) netsOf(c.category)[pos.get(c.week) as number] -= c.amount;
  for (const a of habitAdds) netsOf(a.category);

  const windowWeeksWithSpend = new Map<Category, number>();
  const windowPayments = new Map<Category, number>();
  const seenWeek = new Map<Category, Set<number>>();
  const countPayment = (category: Category, week: number) => {
    if (week < windowStart) return;
    windowPayments.set(category, (windowPayments.get(category) ?? 0) + 1);
    const s = seenWeek.get(category) ?? new Set<number>();
    s.add(week);
    seenWeek.set(category, s);
  };
  for (const p of payments) if (!spikeIds.has(p.t.id)) countPayment(p.category, p.week);
  for (const [id, category] of visitCategory) countPayment(category, weekIndexOf((byId.get(id) as Txn).date));
  for (const [c, s] of seenWeek) windowWeeksWithSpend.set(c, s.size);

  // A refund that outweighs its own week is carried back to the week before it (before any part week is scaled), never below
  // nothing; then the part week is scaled; then the habits' weekly rates are added (a rate is already a full week).
  const values = new Map<Category, number[]>();
  for (const [category, v] of nets) {
    const row = [...v];
    for (let n = row.length - 1; n >= 1; n--) if (row[n] < 0) { row[n - 1] += row[n]; row[n] = 0; }
    row[0] = Math.max(0, row[0]);
    if (weeks[0] === firstIndex && firstScale !== 1) row[0] *= firstScale;
    for (const a of habitAdds) {
      if (a.category !== category) continue;
      for (let n = 0; n < weeks.length; n++) if (weeks[n] >= a.from && weeks[n] <= a.to) row[n] += a.weekly;
    }
    values.set(category, row);
  }
  return { weeks, values, windowWeeksWithSpend, windowPayments, spikes, spread, firstDay };
}

// ---- the plan ------------------------------------------------------------------------------------------------------------------

/** One plan category before it is fitted to the weekly figure. */
export interface CategoryBaseline {
  category: PlanCategory;
  /** The forecast of a usual week, in whole units of the currency. */
  baselineMinor: Pence;
  method: PlanMethod;
  /** Its 25th-percentile week inside the window: a trim never goes below it. */
  floorMinor: Pence;
  /** For 'Everything else': the thin categories it holds. */
  members?: Category[];
  weeksWithSpend: number;
  payments: number;
}

/** A flexible category trimmed to fit the weekly figure. */
export interface PlanTrim { category: Category; fromMinor: Pence; toMinor: Pence }

export interface CategoryPlanBuild {
  /** What 12.2 saves after a yes. Targets only when status is 'ready'; they then sum to weeklyFigure exactly. */
  plan: CategoryPlan;
  /** Every plan category before fitting, biggest first, 'Everything else' last. */
  baselines: CategoryBaseline[];
  /** The sum of the baselines: a usual week of everyday spending. */
  usualWeekMinor: Pence;
  /** Status 'over': how far a usual week is over the weekly figure even after the trims (else 0). Said plainly, never hidden. */
  overByMinor: Pence;
  /** The trims made (status 'ready') or the most that could be made (status 'over'). */
  trims: PlanTrim[];
  /** One-off spikes left out of the baselines. */
  setAside: SetAsideSpike[];
  /** Shop habits spread across their weeks. */
  spread: SpreadHabit[];
  /** Status 'need_more_history': how many more full weeks of data are needed (else 0). */
  weeksNeeded: number;
}

const unitOf = (currency: CurrencyCode): Pence => THRESHOLDS.round_step[currency];
const toUnit = (x: number, unit: Pence): Pence => Math.round(x / unit) * unit;
const upToUnit = (x: number, unit: Pence): Pence => Math.ceil(x / unit - 1e-9) * unit;

/** Plan categories in their shown order: biggest first, then by name; 'Everything else' last. */
function byShownOrder<T extends { category: PlanCategory }>(amount: (x: T) => number) {
  return (a: T, b: T): number => {
    if (a.category === EVERYTHING_ELSE) return 1;
    if (b.category === EVERYTHING_ELSE) return -1;
    return amount(b) - amount(a) || a.category.localeCompare(b.category);
  };
}

/** The plan's categories and their baselines (no fitting). Shared by buildCategoryPlan and backtestPlan. */
function baselinesOf(series: Series, target: number, selectBefore: number, unit: Pence): CategoryBaseline[] {
  const named: CategoryBaseline[] = [];
  const thin: Category[] = [];
  const windowOf = (row: number[]) => row.slice(-PLAN_WEEKS);
  const categories = [...series.values.keys()].sort((a, b) => a.localeCompare(b));
  for (const category of categories) {
    const row = series.values.get(category) as number[];
    const weeksWithSpend = series.windowWeeksWithSpend.get(category) ?? 0;
    const payments = series.windowPayments.get(category) ?? 0;
    if (weeksWithSpend < CATEGORY_MIN_WEEKS || payments < CATEGORY_MIN_PAYMENTS) { thin.push(category); continue; }
    const f = forecastWeek(series.weeks.map((x, n) => ({ x, y: row[n] })), target, selectBefore);
    const baselineMinor = toUnit(f.expected, unit);
    // A category whose usual week rounds to nothing has no target of its own.
    if (baselineMinor <= 0) { thin.push(category); continue; }
    const floorMinor = Math.min(baselineMinor, upToUnit(percentile(windowOf(row), TRIM_FLOOR_PERCENTILE), unit));
    named.push({ category, baselineMinor, method: f.method, floorMinor, weeksWithSpend, payments });
  }
  if (thin.length) {
    const sum = series.weeks.map((_, n) => thin.reduce((s, c) => s + (series.values.get(c) as number[])[n], 0));
    const f = forecastWeek(series.weeks.map((x, n) => ({ x, y: sum[n] })), target, selectBefore);
    const baselineMinor = toUnit(f.expected, unit);
    if (baselineMinor > 0) {
      named.push({
        category: EVERYTHING_ELSE, baselineMinor, method: f.method,
        floorMinor: Math.min(baselineMinor, upToUnit(percentile(windowOf(sum), TRIM_FLOOR_PERCENTILE), unit)),
        members: thin,
        weeksWithSpend: thin.reduce((s, c) => Math.max(s, series.windowWeeksWithSpend.get(c) ?? 0), 0),
        payments: thin.reduce((s, c) => s + (series.windowPayments.get(c) ?? 0), 0),
      });
    }
  }
  return named.sort(byShownOrder((x) => x.baselineMinor));
}

/**
 * Split `units` whole units across `rooms` (each in whole units) in proportion, never past a room: floor, then the largest
 * remainders (ties by category name). Deterministic. Assumes units <= sum(rooms).
 */
function allocateUnits(rooms: { category: Category; units: number }[], units: number): Map<Category, number> {
  const total = rooms.reduce((s, r) => s + r.units, 0);
  const out = new Map<Category, number>();
  if (units <= 0 || total <= 0) return out;
  const lines = rooms.map((r) => {
    const raw = (units * r.units) / total;
    return { category: r.category, room: r.units, take: Math.min(r.units, Math.floor(raw)), fraction: raw - Math.floor(raw) };
  });
  let left = units - lines.reduce((s, l) => s + l.take, 0);
  const order = [...lines].sort((a, b) => b.fraction - a.fraction || a.category.localeCompare(b.category));
  while (left > 0) {
    let moved = false;
    for (const l of order) {
      if (left <= 0) break;
      if (l.take < l.room) { l.take += 1; left -= 1; moved = true; }
    }
    if (!moved) break;
  }
  for (const l of lines) if (l.take > 0) out.set(l.category, l.take);
  return out;
}

/**
 * Build the category plan for the week containing `today`.
 *  - no everyday spending in any week with data: 'no_history';
 *  - fewer than PLAN_MIN_WEEKS full weeks with data: 'need_more_history' (weeksNeeded says how many more);
 *  - a usual week at or under the weekly figure: 'ready', the spare named (spareMinor) and held in 'Everything else';
 *  - over it: flexible categories trimmed (TRIM_ORDER, at most MAX_GRADUAL_CUT_PCT each, never below their floor), only as much
 *    as needed; still over: 'over', with no targets (nothing invented) and overByMinor said plainly.
 * In a 'ready' plan the targets are whole units (bar any part unit of the weekly figure, which is spare), none below zero, and
 * they sum to weeklyFigure exactly.
 */
export function buildCategoryPlan(i: CategoryPlanInput): CategoryPlanBuild {
  const unit = unitOf(i.currency);
  const thisWeek = weekStartOf(i.today);
  const target = weekIndexOf(thisWeek);
  const series = buildSeries(i);
  const window = series.weeks.slice(-PLAN_WEEKS);
  const basis = window.length
    ? { weeks: window.length, fromDay: mondayOf(window[0]), toDay: addDays(mondayOf(window[window.length - 1]), 6) }
    : { weeks: 0, fromDay: addDays(thisWeek, -1), toDay: addDays(thisWeek, -1) };
  const weeklyFigure = Number.isFinite(i.weeklyFigure) ? Math.max(0, Math.round(i.weeklyFigure)) : 0;
  const shell = (status: CategoryPlanStatus): CategoryPlan => ({
    status, currency: i.currency, weeklyFigure, targets: [], builtDay: i.today, basis,
  });
  const result = (plan: CategoryPlan, extra: Partial<CategoryPlanBuild> = {}): CategoryPlanBuild => ({
    plan, baselines: [], usualWeekMinor: 0, overByMinor: 0, trims: [], setAside: series.spikes, spread: series.spread, weeksNeeded: 0,
    ...extra,
  });

  const windowSpend = [...series.values.values()].some((row) => row.slice(-PLAN_WEEKS).some((v) => v > 0));
  if (window.length === 0 || !windowSpend) return result(shell('no_history'));
  if (window.length < PLAN_MIN_WEEKS) {
    return result(shell('need_more_history'), { weeksNeeded: PLAN_MIN_WEEKS - window.length });
  }

  const selectBefore = Math.min(target, weekIndexOf(i.selectBefore ?? thisWeek));
  const baselines = baselinesOf(series, target, selectBefore, unit);
  const usualWeekMinor = baselines.reduce((s, b) => s + b.baselineMinor, 0);
  const amounts = new Map<PlanCategory, Pence>(baselines.map((b) => [b.category, b.baselineMinor]));

  // Over the weekly figure: trim flexible categories, tier by tier, only as much as needed, in whole units.
  const trims: PlanTrim[] = [];
  let excessUnits = usualWeekMinor > weeklyFigure ? Math.ceil((usualWeekMinor - weeklyFigure) / unit - 1e-9) : 0;
  for (const tier of TRIM_ORDER) {
    if (excessUnits <= 0) break;
    const rooms = baselines
      .filter((b) => b.category !== EVERYTHING_ELSE && tier.includes(b.category as Category))
      .map((b) => {
        const lowest = Math.max(b.floorMinor, upToUnit(b.baselineMinor * (1 - MAX_GRADUAL_CUT_PCT), unit));
        return { category: b.category as Category, units: Math.max(0, Math.floor((b.baselineMinor - lowest) / unit)) };
      })
      .filter((r) => r.units > 0);
    const roomUnits = rooms.reduce((s, r) => s + r.units, 0);
    const take = Math.min(excessUnits, roomUnits);
    for (const [category, units] of allocateUnits(rooms, take)) {
      const from = amounts.get(category) as Pence;
      amounts.set(category, from - units * unit);
      trims.push({ category, fromMinor: from, toMinor: from - units * unit });
    }
    excessUnits -= take;
  }
  trims.sort((a, b) => a.category.localeCompare(b.category));
  const fitted = [...amounts.values()].reduce((s, n) => s + n, 0);

  if (fitted > weeklyFigure) {
    return result(shell('over'), { baselines, usualWeekMinor, overByMinor: fitted - weeklyFigure, trims });
  }

  // At or under: what is left is spare, named, and held in 'Everything else' so the targets sum to the weekly figure exactly.
  const spareMinor = weeklyFigure - fitted;
  if (spareMinor > 0) amounts.set(EVERYTHING_ELSE, (amounts.get(EVERYTHING_ELSE) ?? 0) + spareMinor);
  const baselineOf = new Map(baselines.map((b) => [b.category, b]));
  const targets: CategoryTarget[] = [...amounts.entries()]
    .filter(([, weeklyMinor]) => weeklyMinor > 0)
    .map(([category, weeklyMinor]): CategoryTarget => {
      const b = baselineOf.get(category);
      return { category, weeklyMinor, baselineMinor: b?.baselineMinor ?? 0, method: b?.method ?? 'level' };
    })
    .sort(byShownOrder((x) => x.weeklyMinor));
  const plan: CategoryPlan = { ...shell('ready'), targets, ...(spareMinor > 0 ? { spareMinor } : {}) };
  return result(plan, { baselines, usualWeekMinor, trims });
}

/** buildCategoryPlan from an engine Analysis (its txns, bill payments and rules). `today` defaults to the analysis day. */
export function categoryPlanFromAnalysis(
  a: Analysis, o: { weeklyFigure: Pence; currency: CurrencyCode; today?: IsoDay },
): CategoryPlanBuild {
  return buildCategoryPlan({
    txns: a.txns, obligationTxnIds: obligationTxnIds(a), today: o.today ?? a.asOf, weeklyFigure: o.weeklyFigure,
    currency: o.currency, rules: a.rules,
  });
}

// ---- reading a plan (for the chat and the suggestions) --------------------------------------------------------------------------

/** The plan category a spending category is counted under: its own when it has a target, else 'Everything else'. */
export function planCategoryOf(plan: Pick<CategoryPlan, 'targets'>, category: Category): PlanCategory {
  return plan.targets.some((t) => t.category === category) ? category : EVERYTHING_ELSE;
}

/**
 * Everyday spending per plan category over [from, to] (inclusive days), never below nothing. Review fix 4 (H5): the one rule
 * (engine/filters.ts everydaySplit), the same the breakdown, the weekly review and the code answers use: a refund of a purchase made in
 * the range is taken off that purchase's kind; money back for something bought BEFORE the range is not (spentAndBackByPlanCategory
 * gives it as its own figure). Before, "how much on shopping this week" said £0 (a refund of an October purchase taken off this week's
 * shopping) while the breakdown said "Shopping £40 • Money back -£45".
 */
export function spentByPlanCategory(
  plan: Pick<CategoryPlan, 'targets'>, txns: readonly Txn[], obligationIds: ReadonlySet<string>, from: IsoDay, to: IsoDay,
  rules: readonly AnswerRule[] = [],
): Map<PlanCategory, Pence> {
  return spentAndBackByPlanCategory(plan, txns, obligationIds, from, to, rules).spent;
}

/** spentByPlanCategory, and the money back per plan category for things bought before the range. */
export function spentAndBackByPlanCategory(
  plan: Pick<CategoryPlan, 'targets'>, txns: readonly Txn[], obligationIds: ReadonlySet<string>, from: IsoDay, to: IsoDay,
  rules: readonly AnswerRule[] = [],
): { spent: Map<PlanCategory, Pence>; back: Map<PlanCategory, Pence> } {
  const split = everydaySplit(withoutOneOffs(txns, rules).map((t) => (t.category ? t : { ...t, category: categoryOf(t) })), obligationIds, from, to);
  const spent = new Map<PlanCategory, Pence>();
  const back = new Map<PlanCategory, Pence>();
  for (const [c, v] of split.byCat) { const k = planCategoryOf(plan, c); spent.set(k, (spent.get(k) ?? 0) + v); }
  for (const [c, v] of split.backByCat) { const k = planCategoryOf(plan, c); back.set(k, (back.get(k) ?? 0) + v); }
  return { spent, back };
}

// ---- the accuracy check ----------------------------------------------------------------------------------------------------------

export interface BacktestCell { category: PlanCategory; predictedMinor: Pence; actualMinor: Pence; errorMinor: Pence }
export interface BacktestWeek {
  weekStart: IsoDay;
  /** The plan's status when built from the weeks before this one. Only 'ready' or 'over' weeks are scored. */
  status: CategoryPlanStatus;
  scored: boolean;
  engine: BacktestCell[];
  naive: BacktestCell[];
}
export interface BacktestScore {
  /** Category-weeks scored. */
  cells: number;
  /** The median absolute error per category-week, in minor units (null with nothing scored). */
  medianErrorMinor: Pence | null;
  /** The share of category-weeks within BACKTEST_WITHIN_SHARE of what was spent (null with nothing scored). */
  withinShare: number | null;
}
export interface PlanBacktest {
  weeks: BacktestWeek[];
  /** How many of the weeks were scored. */
  scoredWeeks: number;
  engine: BacktestScore;
  naive: BacktestScore;
}

/**
 * The naive plan: per category, all everyday spending from the first day of history to `before`, divided by the weeks that
 * span (days / 7). Spikes in, gaps counted as nothing, no habit spreading, no median. The yardstick, never used for a plan.
 */
export function naiveWeekly(
  txns: readonly Txn[], obligationIds: ReadonlySet<string>, before: IsoDay, rules: readonly AnswerRule[] = [],
): Map<Category, number> {
  const prior = withoutOneOffs(txns, rules).filter((t) => t.date < before);
  const first = prior.reduce<IsoDay | undefined>((m, t) => (!m || t.date < m ? t.date : m), undefined);
  const out = new Map<Category, number>();
  if (!first) return out;
  const weeks = Math.max(1, diffDays(first, before)) / 7;
  for (const t of prior) {
    const category = categoryOf(t);
    const effect = spendEffect({ ...t, category }, obligationIds);
    if (effect !== 0) out.set(category, (out.get(category) ?? 0) + effect);
  }
  for (const [c, total] of out) out.set(c, Math.max(0, total / weeks));
  return out;
}

function scoreOf(cells: BacktestCell[]): BacktestScore {
  if (cells.length === 0) return { cells: 0, medianErrorMinor: null, withinShare: null };
  const within = cells.filter((c) => c.errorMinor <= BACKTEST_WITHIN_SHARE * c.actualMinor).length;
  return { cells: cells.length, medianErrorMinor: Math.round(median(cells.map((c) => c.errorMinor))), withinShare: within / cells.length };
}

/**
 * For each of the last `weeks` full weeks before today's: build the plan from the weeks before it (txns before its Monday only,
 * habits found again at that point), and compare each plan category's baseline (its forecast of a usual week, before fitting to
 * the weekly figure) with what was spent that week; the naive plan is scored on the same category-weeks. A week with no data, or
 * one where the plan would not be ready (no or too little history), is not scored. Methods are chosen only on weeks before the
 * first week scored (rolling origin), so no score is measured on a week that chose the method.
 */
export function backtestPlan(i: Omit<CategoryPlanInput, 'weeklyFigure'> & { weeks?: number }): PlanBacktest {
  const unit = unitOf(i.currency);
  const thisWeek = weekStartOf(i.today);
  const out: BacktestWeek[] = [];
  const allEngine: BacktestCell[] = [];
  const allNaive: BacktestCell[] = [];
  const scoreWeeks = i.weeks ?? BACKTEST_WEEKS;
  // No peeking: every build chooses its methods only on weeks before the first week scored.
  const selectBefore = addDays(thisWeek, -7 * scoreWeeks);
  for (let k = scoreWeeks; k >= 1; k--) {
    const weekStart = addDays(thisWeek, -7 * k);
    const weekEnd = addDays(weekStart, 6);
    const prior = i.txns.filter((t) => t.date < weekStart);
    // Status with an unlimited weekly figure: the backtest scores the forecast, not the fit.
    const build = buildCategoryPlan({ ...i, txns: prior, today: weekStart, weeklyFigure: Number.MAX_SAFE_INTEGER, selectBefore });
    const hasData = i.txns.some((t) => t.date >= weekStart && t.date <= weekEnd);
    const scored = hasData && (build.plan.status === 'ready' || build.plan.status === 'over');
    const week: BacktestWeek = { weekStart, status: build.plan.status, scored, engine: [], naive: [] };
    out.push(week);
    if (!scored) continue;

    const groups = new Set<PlanCategory>(build.baselines.map((b) => b.category));
    const groupOf = (c: Category): PlanCategory => (groups.has(c) ? c : EVERYTHING_ELSE);
    const actual = spentByPlanCategory(
      { targets: build.baselines.filter((b) => b.category !== EVERYTHING_ELSE).map((b) => ({ category: b.category, weeklyMinor: 0 })) },
      i.txns, i.obligationTxnIds, weekStart, weekEnd, i.rules ?? [],
    );
    const naiveByGroup = new Map<PlanCategory, number>();
    for (const [c, v] of naiveWeekly(i.txns, i.obligationTxnIds, weekStart, i.rules ?? [])) {
      naiveByGroup.set(groupOf(c), (naiveByGroup.get(groupOf(c)) ?? 0) + v);
    }
    const scoredGroups = new Set<PlanCategory>(groups);
    if ((actual.get(EVERYTHING_ELSE) ?? 0) > 0) scoredGroups.add(EVERYTHING_ELSE);
    const baselineOf = new Map(build.baselines.map((b) => [b.category, b.baselineMinor]));
    for (const category of [...scoredGroups].sort((a, b) => a.localeCompare(b))) {
      const actualMinor = actual.get(category) ?? 0;
      const e = baselineOf.get(category) ?? 0;
      const n = toUnit(naiveByGroup.get(category) ?? 0, unit);
      week.engine.push({ category, predictedMinor: e, actualMinor, errorMinor: Math.abs(e - actualMinor) });
      week.naive.push({ category, predictedMinor: n, actualMinor, errorMinor: Math.abs(n - actualMinor) });
    }
    allEngine.push(...week.engine);
    allNaive.push(...week.naive);
  }
  return { weeks: out, scoredWeeks: out.filter((w) => w.scored).length, engine: scoreOf(allEngine), naive: scoreOf(allNaive) };
}
