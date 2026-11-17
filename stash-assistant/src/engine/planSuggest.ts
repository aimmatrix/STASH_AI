// Automatic suggestions for a saved category plan (task 12.3): when the plan no longer fits how the person spends, ONE change is
// worked out here and offered as the Sunday review's one prompt (or on "any suggestions"). Nothing here changes a saved plan: a
// suggestion is only applied by brain/planTurn.ts after a plain yes (Stash never changes the plan without a yes).
//
// Ported from the app at 1b789c56:
//  - lib/budgetRestructure.ts (buildRestructureProposal): a proposal grounded in how the person ACTUALLY spends, offered only
//    when it is worth surfacing (`warranted`: "only if we can actually offer a BETTER budget ... don't nag"), its materiality
//    gate `totalAbsDelta >= max(income * 0.12, 60)` (a month) becoming "the change is at least the larger of MATTERS_SHARE of the
//    weekly figure and the per-currency floor SUGGEST_MIN_CHANGE" (a week), and REBALANCE_REASONS becoming the four reasons below
//    (shifted -> over_target / under_target, drift -> repeat_shop, a changed income -> income_or_bills_changed, spareToSavings ->
//    the spare offered to a goal on a lowered target);
//  - lib/budgetRebalanceSnooze.ts: DISMISS_SNOOZE_MS (14 days) and APPLY_SNOOZE_MS (30 days, here 28: four whole weeks, the brief's
//    SUGGEST_SNOOZE_*), "never SHORTENS an existing longer snooze" (snoozeUntil), and isRebalanceSnoozed (suggestionAllowed).
// Changes from the app: weeks, not months; one change at a time (one category and the one that pays for it), not a whole new
// budget, except the rebuild; targets still sum to the plan's weekly figure exactly after every change.
//
// Pure and deterministic: no clock (today and the time are passed in), no I/O, no model. Money is integer minor units.
import type {
  Analysis, AnswerRule, Category, CategoryPlan, CurrencyCode, Goal, IsoDay, IsoTime, Pence, PlanCategory, PlanSuggestion, Txn,
} from '../types';
import { OCCURRENCES_PER_YEAR } from '../types';
import { addDays, weekStartOf } from '../clock';
import { THRESHOLDS } from '../money';
import { categorise } from './categorise';
import { buildCategoryPlan, EVERYTHING_ELSE, planCategoryOf, spentByPlanCategory } from './categoryPlan';
import { detectHabits, HABIT_SHARE_MIN, type Habit } from './habits';
import { planForWeek } from './week';

// ---- tunables ------------------------------------------------------------------------------------------------------------------

/** A no snoozes suggestions for this many days (the app's DISMISS_SNOOZE_MS). */
export const SUGGEST_SNOOZE_NO_DAYS = 14;
/** A yes (an applied suggestion) snoozes them for this many days (the app's APPLY_SNOOZE_MS, 30 days, as four whole weeks). */
export const SUGGEST_SNOOZE_YES_DAYS = 28;
/** The over and under reasons read this many of the latest complete weeks since the plan's own first week. */
export const SUGGEST_LOOK_WEEKS = 4;
/** Over: spent more than its target by at least this share... */
export const OVER_TARGET_SHARE = 0.15;
/** ...in at least this many of the SUGGEST_LOOK_WEEKS weeks. */
export const OVER_TARGET_WEEKS = 3;
/** Under: spent at most (1 - this share) of its target... */
export const UNDER_TARGET_SHARE = 0.25;
/** ...in this many weeks (every one of them). */
export const UNDER_TARGET_WEEKS = 4;
/** A named category pays for a raise only when it ran under its target in at least this many of the weeks. */
export const PAYER_UNDER_WEEKS = 3;
/** The weekly figure moved by this share of the plan's own figure or more: rebuild (see income_or_bills_changed below). */
export const REBUILD_CHANGE_SHARE = 0.1;
/**
 * Run 8, question 179: a suggestion shown and not answered by the next Sunday is snoozed this many days from the day it was offered
 * (as a no would be)...
 */
export const SUGGEST_SNOOZE_IGNORED_DAYS = 14;
/** ...and from the second ignored in a row, this many (an answer sets the count back to 0). */
export const SUGGEST_SNOOZE_IGNORED_AGAIN_DAYS = 28;
/**
 * Run 8, question 180: variable income. A person whose weekly income less bills swung by at least VARIABLE_SWING_SHARE from one week
 * to the next in at least VARIABLE_SWING_WEEKS of the last VARIABLE_LOOK_WEEKS weeks...
 */
export const VARIABLE_SWING_SHARE = 0.1;
export const VARIABLE_SWING_WEEKS = 3;
export const VARIABLE_LOOK_WEEKS = 6;
/** ...is offered a rebuild only when the average over AVERAGE_WEEKS weeks moved by REBUILD_CHANGE_SHARE (now against the plan's own). */
export const AVERAGE_WEEKS = 4;
/** Only when it matters: the change is at least this share of the weekly figure... */
export const MATTERS_SHARE = 0.05;
/**
 * ...and at least this much (per currency, minor units; the money.ts THRESHOLDS pattern, a naira about 1/2,000 of a pound).
 * OWNER QUESTION: £5 / ₦10,000 is a default.
 */
export const SUGGEST_MIN_CHANGE: Record<CurrencyCode, Pence> = { GBP: 500, NGN: 1_000_000, USD: 600, CAD: 900 };
/** A repeat shop "now" costs what its visits since the plan's basis cost: at least this many of them. */
export const REPEAT_SHOP_RECENT_VISITS = 3;
/** ...and its category went over its target in at least this many of the weeks (else the person already made room for it). */
export const REPEAT_SHOP_OVER_WEEKS = 2;

const unitOf = (currency: CurrencyCode): Pence => THRESHOLDS.round_step[currency];
const upToUnit = (x: number, unit: Pence): Pence => Math.ceil(x / unit - 1e-9) * unit;
const downToUnit = (x: number, unit: Pence): Pence => Math.floor(x / unit + 1e-9) * unit;
function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const m = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
}
const categoryOf = (t: Txn): Category => t.category ?? categorise(t).category;

/**
 * A plan category's limit: its target, less the spare "Everything else" holds (the spare is money not yet spoken for, never part of
 * what everything else is judged against: the brief's "subtract spareMinor when judging Everything else"). brain/planTurn.ts limitOf
 * is the same rule (the engine does not read the brain).
 */
export function planLimit(plan: Pick<CategoryPlan, 'targets' | 'spareMinor'>, category: PlanCategory): Pence {
  const target = plan.targets.find((t) => t.category === category)?.weeklyMinor ?? 0;
  return category === EVERYTHING_ELSE ? target - (plan.spareMinor ?? 0) : target;
}

// ---- snoozes (ported from budgetRebalanceSnooze.ts) ----------------------------------------------------------------------------

/** A suggestion may be offered on `today`: not snoozed (no suggestion before suggestSnoozedUntil) and none offered this week yet. */
export function suggestionAllowed(plan: Pick<CategoryPlan, 'suggestSnoozedUntil' | 'lastSuggestWeek'>, today: IsoDay): boolean {
  if (plan.suggestSnoozedUntil && today < plan.suggestSnoozedUntil) return false;
  return plan.lastSuggestWeek !== weekStartOf(today);
}

/** The snooze after a no or a yes: `days` from today, never shortening a longer snooze already there (the app's snoozeRebalance). */
export function snoozeUntil(existing: IsoDay | undefined, today: IsoDay, days: number): IsoDay {
  const until = addDays(today, Math.max(0, days));
  return existing && existing > until ? existing : until;
}

/** The first Sunday after `day` (a Sunday's own next Sunday is a week on). */
const nextSundayAfter = (day: IsoDay): IsoDay => addDays(weekStartOf(addDays(day, 1)), 6);

/**
 * Run 8, question 179: an offered suggestion (suggestOfferedDay) still unanswered on the first Sunday after it was offered was ignored.
 * Returns the plan's suggestion fields once that is settled: the offer closed, the ignore counted, and suggestions snoozed
 * SUGGEST_SNOOZE_IGNORED_DAYS from the day it was offered (SUGGEST_SNOOZE_IGNORED_AGAIN_DAYS from the second in a row), never
 * shortening a longer snooze. null: nothing to settle yet (no offer waiting, or its next Sunday has not come).
 */
export function settleIgnoredSuggestion(plan: Pick<CategoryPlan, 'suggestOfferedDay' | 'suggestIgnores' | 'suggestSnoozedUntil'>, today: IsoDay):
  { suggestSnoozedUntil: IsoDay; suggestIgnores: number } | null {
  const day = plan.suggestOfferedDay;
  if (!day || today < nextSundayAfter(day)) return null;
  const ignores = Math.max(0, plan.suggestIgnores ?? 0) + 1;
  const days = ignores >= 2 ? SUGGEST_SNOOZE_IGNORED_AGAIN_DAYS : SUGGEST_SNOOZE_IGNORED_DAYS;
  return { suggestSnoozedUntil: snoozeUntil(plan.suggestSnoozedUntil, day, days), suggestIgnores: ignores };
}

// ---- reading the weeks since the plan --------------------------------------------------------------------------------------------

export interface PlanSuggestInput {
  /** The saved plan (status 'ready', the account's currency: brain/planTurn.ts reviewPlanOf). Never changed here. */
  plan: CategoryPlan;
  /** Categorised txns with refunds matched (Analysis.txns). */
  txns: readonly Txn[];
  /** Bill and repayment payments (engine/analyse.ts obligationTxnIds): never everyday spending. */
  obligationTxnIds: ReadonlySet<string>;
  /** Answer rules (a payment called a one-off is left out, as everywhere else). */
  rules?: readonly AnswerRule[];
  /** The person's own local day. A week counts once its Sunday is today or earlier (the Sunday review counts its own week). */
  today: IsoDay;
  /** The engine's full weekly figure now (WeekPlan.budget). */
  weeklyFigure: Pence;
  /** Active goals: a lowered target offers its spare to the first one (as the leftover offer does). */
  goals?: readonly Goal[];
  /** When the suggestion is made (PlanSuggestion.at). */
  at: IsoTime;
  /**
   * Run 8, question 177: this week's weekly income and bills (WeekPlan.incomeWeekly, obligationsWeekly). With these and the plan's own
   * saved figures, the rebuild reason compares income less bills, like with like: a new goal alone never triggers it.
   */
  incomeWeeklyMinor?: Pence;
  billsWeeklyMinor?: Pence;
  /**
   * Run 8, question 180: the person's ACTUAL income less bills in the calendar week starting a Monday, from the payments themselves
   * (actualIncomeLessBills), or null when that week cannot be read. Absent: everyone is read as having a steady income.
   */
  incomeLessBillsWeek?: (monday: IsoDay) => Pence | null;
  /**
   * Run 8 task 18.2 (PLAN_AUTO_ENABLED=1 only, the Sunday review): categories resting after an undone automatic change. A raise or a cut
   * that moves money from or to one of them is passed over and the next candidate is tried. Absent: exactly as before.
   */
  skipCategories?: ReadonlySet<PlanCategory>;
}

/** Run 8 task 18.2: does this candidate move money from or to a category the caller asked to pass over (skipCategories)? */
function skipped(i: PlanSuggestInput, d: Pick<PlanSuggestion, 'reason' | 'category' | 'fromCategory'>): boolean {
  return !!i.skipCategories && i.skipCategories.size > 0 && autoCategories(d).some((c) => i.skipCategories!.has(c));
}

interface WeekRead {
  monday: IsoDay;
  /** Any txn at all in the week: a week with none is unknown (not £0), so it is neither over nor under. */
  known: boolean;
  /** The plan as it stood for that week's figure (engine/week.ts planForWeek). */
  plan: CategoryPlan;
  spent: Map<PlanCategory, Pence>;
}

/**
 * The latest SUGGEST_LOOK_WEEKS complete weeks (Monday to Sunday, the Sunday today or earlier), never before the plan's own first
 * week (the week it was built in), oldest first. Each is judged against the plan scaled to its figure: this week's figure now for the
 * current week, the plan's own figure for the weeks before it (no earlier week's figure is kept; a figure that moved by
 * REBUILD_CHANGE_SHARE or more is the rebuild reason instead).
 */
function weeksSincePlan(i: PlanSuggestInput): WeekRead[] {
  const first = weekStartOf(i.plan.builtDay);
  const thisWeek = weekStartOf(i.today);
  let monday = addDays(thisWeek, 6) <= i.today ? thisWeek : addDays(thisWeek, -7);
  const out: WeekRead[] = [];
  for (let k = 0; k < SUGGEST_LOOK_WEEKS && monday >= first; k++, monday = addDays(monday, -7)) {
    const sunday = addDays(monday, 6);
    const figure = monday === thisWeek ? i.weeklyFigure : i.plan.weeklyFigure;
    const scaled = planForWeek(i.plan, figure);
    const known = !!scaled && i.txns.some((t) => t.date >= monday && t.date <= sunday);
    const plan = scaled ?? i.plan;
    const spent = known ? spentByPlanCategory(plan, i.txns, i.obligationTxnIds, monday, sunday, i.rules ?? []) : new Map<PlanCategory, Pence>();
    out.unshift({ monday, known, plan, spent });
  }
  return out;
}

/** One category's weeks: its limit and what was spent, known weeks with a limit only. */
function cells(weeks: readonly WeekRead[], category: PlanCategory): { limit: Pence; spent: Pence }[] {
  return weeks
    .filter((w) => w.known)
    .map((w) => ({ limit: planLimit(w.plan, category), spent: w.spent.get(category) ?? 0 }))
    .filter((c) => c.limit > 0);
}

const isOver = (c: { limit: Pence; spent: Pence }, share: number): boolean => c.spent * 100 > c.limit * Math.round(100 * (1 + share));
const isUnder = (c: { limit: Pence; spent: Pence }): boolean => c.spent * 100 <= c.limit * Math.round(100 * (1 - UNDER_TARGET_SHARE));

/** Only when it matters (the app's materiality gate, in weeks): the larger of MATTERS_SHARE of the weekly figure and the floor. */
export function mattersMin(weeklyFigure: Pence, currency: CurrencyCode): Pence {
  return Math.max(Math.ceil(Math.max(0, weeklyFigure) * MATTERS_SHARE), SUGGEST_MIN_CHANGE[currency]);
}

/**
 * Who pays for a raise of `raise` to `category`: the named category (not "Everything else", not the raised one) that ran under its
 * limit in at least PAYER_UNDER_WEEKS weeks and whose usual unused part (the median over the known weeks) covers the whole raise,
 * the largest such first (ties by name). None: everything else pays, up to its spare plus its own usual unused part; the raise is
 * then cut to what it can give (whole units). Everything else cannot pay for itself.
 * Returns the payer (undefined = everything else) and the raise it can pay, or null when nothing can.
 */
function payerFor(weeks: readonly WeekRead[], plan: CategoryPlan, category: PlanCategory, raise: Pence, unit: Pence):
  { from?: PlanCategory; amount: Pence } | null {
  const named = plan.targets
    .filter((t) => t.category !== EVERYTHING_ELSE && t.category !== category)
    .map((t) => {
      const cs = cells(weeks, t.category);
      const under = cs.filter((c) => c.spent < c.limit).length;
      const unused = downToUnit(median(cs.map((c) => Math.max(0, c.limit - c.spent))), unit);
      return { category: t.category, under, unused, target: t.weeklyMinor };
    })
    .filter((p) => p.under >= PAYER_UNDER_WEEKS && p.unused >= raise && p.target >= raise)
    .sort((a, b) => b.unused - a.unused || a.category.localeCompare(b.category));
  if (named.length > 0) return { from: named[0].category, amount: raise };
  if (category === EVERYTHING_ELSE) return null;
  const ee = plan.targets.find((t) => t.category === EVERYTHING_ELSE);
  if (!ee) return null;
  const own = cells(weeks, EVERYTHING_ELSE);
  const ownUnused = own.length ? Math.max(0, median(own.map((c) => c.limit - c.spent))) : 0;
  const room = Math.min(ee.weeklyMinor, downToUnit((plan.spareMinor ?? 0) + ownUnused, unit));
  const amount = Math.min(raise, room);
  return amount > 0 ? { amount } : null;
}

type Draft = Omit<PlanSuggestion, 'id' | 'currency' | 'weekStart' | 'at'>;

/** A raise of a plan category (over_target, repeat_shop), paid for by payerFor, in the saved plan's terms. */
function raiseOf(i: PlanSuggestInput, weeks: readonly WeekRead[], category: PlanCategory, raise: Pence, reason: Draft['reason'], shop?: string): Draft | null {
  const unit = unitOf(i.plan.currency);
  const pay = payerFor(weeks, i.plan, category, raise, unit);
  if (!pay || pay.amount < mattersMin(i.weeklyFigure, i.plan.currency)) return null;
  const old = planLimit(i.plan, category);
  return {
    reason, category, ...(pay.from ? { fromCategory: pay.from } : {}), ...(shop ? { shop } : {}),
    oldTargetMinor: old, newTargetMinor: old + pay.amount, changeMinor: pay.amount,
  };
}

// ---- the four reasons ------------------------------------------------------------------------------------------------------------

/** True when `now` moved from `before` by REBUILD_CHANGE_SHARE of `before` or more (both above nothing). */
function movedEnough(before: number, now: number): boolean {
  if (!(before > 0) || !(now > 0)) return false;
  return Math.abs(now - before) * 100 >= before * Math.round(100 * REBUILD_CHANGE_SHARE);
}

/** The Monday of the latest full calendar week on or before `day` (its own week when `day` is a Sunday, else the week before). */
export function lastFullWeek(day: IsoDay): IsoDay {
  const monday = weekStartOf(day);
  return addDays(monday, 6) <= day ? monday : addDays(monday, -7);
}

/** The figures of `count` calendar weeks ending with the latest full week on or before `end`, oldest first (null: not readable). */
function weeksBack(at: (monday: IsoDay) => Pence | null, end: IsoDay, count: number): (Pence | null)[] {
  const last = lastFullWeek(end);
  const out: (Pence | null)[] = [];
  for (let k = count - 1; k >= 0; k--) {
    const v = at(addDays(last, -7 * k));
    out.push(v !== null && Number.isFinite(v) ? v : null);
  }
  return out;
}

/**
 * Run 8, question 180: the person's ACTUAL income less bills per calendar week (Monday to Sunday), from the payments, not the engine's
 * smoothed weekly estimate. Counted income streams add, counted bills take off.
 *  - A weekly or irregular payment counts whole in its own calendar week (a good week and a slow week stay what they were).
 *  - A fortnightly, monthly or longer one is spread day by day over its own period, each day carrying the latest such payment made on or
 *    before it (so a steady monthly salary or rent reads the same every week, a pay rise shows from the day it lands, and a payment a
 *    few days late is never read as a swing).
 * A week is readable only from the first week every item that was already running when the history starts is fully in (a history
 * that starts mid-month is not a swing); an item that starts later adds nothing before its first payment (review round 2). Before that,
 * or with nothing counted, null. Pure.
 */
export function actualIncomeLessBills(a: Pick<Analysis, 'txns' | 'incomes' | 'obligations'>): (monday: IsoDay) => Pence | null {
  const byId = new Map(a.txns.map((t) => [t.id, t]));
  const historyFrom = a.txns.reduce<IsoDay | undefined>((m, t) => (!m || t.date < m ? t.date : m), undefined);
  const whole = new Map<IsoDay, number>();
  const spread: { pays: { date: IsoDay; amount: number }[]; period: number }[] = [];
  let from: IsoDay | undefined;
  let started: IsoDay | undefined;
  const take = (ids: readonly string[], cadence: Analysis['incomes'][number]['cadence'], sign: 1 | -1, wanted: (t: Txn) => boolean) => {
    const pays = ids.map((id) => byId.get(id)).filter((t): t is Txn => !!t && wanted(t))
      .map((t) => ({ date: t.date, amount: sign * Math.abs(t.amount) })).sort((x, y) => x.date.localeCompare(y.date));
    if (pays.length === 0) return;
    let fullFrom: IsoDay;
    let period: number;
    if (cadence === 'weekly' || cadence === 'irregular') {
      for (const p of pays) whole.set(weekStartOf(p.date), (whole.get(weekStartOf(p.date)) ?? 0) + p.amount);
      fullFrom = weekStartOf(pays[0].date);
      period = cadence === 'weekly' ? 7 : 31;
    } else {
      period = Math.max(7, Math.round(365 / OCCURRENCES_PER_YEAR[cadence]));
      spread.push({ pays, period });
      fullFrom = weekStartOf(addDays(pays[0].date, 6));
    }
    if (!started || fullFrom < started) started = fullFrom;
    // Review round 2: an item whose first payment comes within one of its periods (and a few days) of the history's first day was most
    // likely already running before the history starts, so the weeks before it is fully in are not readable. An item that starts
    // later is new (a Klarna plan, a new job): it adds nothing before its first payment and never makes earlier weeks unreadable.
    const running = !!historyFrom && pays[0].date <= addDays(historyFrom, period + 3);
    if (running && (!from || fullFrom > from)) from = fullFrom;
  };
  for (const s of a.incomes) if (s.counted) take(s.txnIds, s.cadence, 1, (t) => t.amount > 0);
  for (const o of a.obligations) if (o.counted) take(o.txnIds, o.cadence, -1, (t) => t.amount < 0);
  return (monday) => {
    const readableFrom = from ?? started;
    if (!readableFrom || monday < readableFrom) return null;
    let v = whole.get(monday) ?? 0;
    for (const item of spread) {
      for (let d = 0; d < 7; d++) {
        const day = addDays(monday, d);
        let latest: number | undefined;
        for (const p of item.pays) { if (p.date <= day) latest = p.amount; else break; }
        if (latest !== undefined) v += latest / item.period;
      }
    }
    return Math.round(v);
  };
}

/**
 * Run 8, question 180: the actual weekly income less bills (actualIncomeLessBills) swung by VARIABLE_SWING_SHARE or more from one
 * calendar week to the next in at least VARIABLE_SWING_WEEKS of the last VARIABLE_LOOK_WEEKS weeks (the full weeks up to `today`; a
 * week that cannot be read, or one at nothing or less, is not a swing).
 */
export function variableIncome(at: (monday: IsoDay) => Pence | null, today: IsoDay): boolean {
  const f = weeksBack(at, today, VARIABLE_LOOK_WEEKS + 1);
  let swings = 0;
  for (let n = 1; n < f.length; n++) {
    const a = f[n - 1];
    const b = f[n];
    if (a === null || b === null || !(a > 0)) continue;
    if (Math.abs(b - a) * 100 >= a * Math.round(100 * VARIABLE_SWING_SHARE)) swings += 1;
  }
  return swings >= VARIABLE_SWING_WEEKS;
}

/** The mean actual income less bills over the AVERAGE_WEEKS full weeks up to `end` (the weeks that can be read), or null with none. */
export function averageIncomeLessBills(at: (monday: IsoDay) => Pence | null, end: IsoDay): number | null {
  const known = weeksBack(at, end, AVERAGE_WEEKS).filter((v): v is Pence => v !== null);
  return known.length ? known.reduce((s, v) => s + v, 0) / known.length : null;
}

/**
 * The weekly income or the bills changed by REBUILD_CHANGE_SHARE or more: offered as a rebuild from the spending. The rebuild must
 * itself be a ready plan, and the weekly figure must have moved by at least mattersMin (the offer names it); oldTargetMinor /
 * newTargetMinor hold the plan's weekly figure and the figure now.
 * Run 8, question 177: a plan that kept its income and bills (incomeWeeklyMinor, billsWeeklyMinor) compares income less bills then
 * and now, like with like, so a new goal alone never triggers it. Question 180: for a person whose income less bills swings
 * (variableIncome, on the actual weekly figures), the actual 4-week average now is compared with the actual 4-week average up to the
 * day the plan was built instead.
 * A plan saved before run 8 (no income or bills kept) is compared through the weekly figure, as before.
 */
function rebuildReason(i: PlanSuggestInput): Draft | null {
  const before = i.plan.weeklyFigure;
  const now = i.weeklyFigure;
  if (!(before > 0) || !(now > 0)) return null;
  const change = Math.abs(now - before);
  const kept = i.plan.incomeWeeklyMinor !== undefined && i.plan.billsWeeklyMinor !== undefined;
  const known = i.incomeWeeklyMinor !== undefined && i.billsWeeklyMinor !== undefined;
  if (kept && known) {
    let then: number = (i.plan.incomeWeeklyMinor as Pence) - (i.plan.billsWeeklyMinor as Pence);
    let current: number = (i.incomeWeeklyMinor as Pence) - (i.billsWeeklyMinor as Pence);
    if (i.incomeLessBillsWeek && variableIncome(i.incomeLessBillsWeek, i.today)) {
      // Review round 2: a "then" (or "now") average that cannot be read falls back to the saved (or this week's) income less bills,
      // so a plan older than the payments' readable weeks still gets its rebuild.
      then = averageIncomeLessBills(i.incomeLessBillsWeek, i.plan.builtDay) ?? then;
      current = averageIncomeLessBills(i.incomeLessBillsWeek, i.today) ?? current;
    }
    if (!movedEnough(then, current)) return null;
  } else if (!movedEnough(before, now)) {
    return null;
  }
  if (change < mattersMin(now, i.plan.currency)) return null;
  const rebuilt = buildCategoryPlan({
    txns: i.txns, obligationTxnIds: i.obligationTxnIds, today: i.today, weeklyFigure: now, currency: i.plan.currency, rules: i.rules,
  }).plan;
  if (rebuilt.status !== 'ready' || rebuilt.targets.length === 0) return null;
  return { reason: 'income_or_bills_changed', oldTargetMinor: before, newTargetMinor: now, changeMinor: change };
}

/** The category a habit's visits are counted under (the most common one; ties by name), as categoryPlan.ts spreads it. */
export function habitCategory(h: Habit, byId: ReadonlyMap<string, Txn>): Category {
  const counts = new Map<Category, number>();
  for (const id of h.txnIds) {
    const t = byId.get(id);
    if (t) counts.set(categoryOf(t), (counts.get(categoryOf(t)) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? 'Other';
}

/**
 * A repeat shop (engine/habits.ts) that now costs at least HABIT_SHARE_MIN of the weekly figure in a week, more than it did when the
 * plan was built (its weekly cost from its visits since the plan's basis, against the habit as found at the basis's last day; none
 * then is nothing), and whose category (with a target of its own) went over in at least REPEAT_SHOP_OVER_WEEKS weeks: raise that
 * category by the rise, never by more than the category's usual overrun in those weeks. The biggest raise first (ties by shop key).
 */
function repeatShopReason(i: PlanSuggestInput, weeks: readonly WeekRead[]): Draft | null {
  if (weeks.length < SUGGEST_LOOK_WEEKS || !(i.weeklyFigure > 0)) return null;
  const unit = unitOf(i.plan.currency);
  const basisDay = i.plan.basis.toDay;
  const now = detectHabits({ txns: i.txns, asOf: i.today, currency: i.plan.currency, obligationTxnIds: i.obligationTxnIds });
  if (now.length === 0) return null;
  const then = new Map(detectHabits({
    txns: i.txns.filter((t) => t.date <= basisDay), asOf: basisDay, currency: i.plan.currency, obligationTxnIds: i.obligationTxnIds,
  }).map((h) => [h.shopKey, h]));
  const byId = new Map(i.txns.map((t) => [t.id, t]));
  const rises: { h: Habit; category: PlanCategory; rise: Pence }[] = [];
  for (const h of now) {
    const recent = h.txnIds.map((id) => byId.get(id)).filter((t): t is Txn => !!t && t.date > basisDay);
    if (recent.length < REPEAT_SHOP_RECENT_VISITS) continue;
    const mean = recent.reduce((s, t) => s - t.amount, 0) / recent.length;
    const weekly = h.cadence === 'weekly' ? mean : h.cadence === 'fortnightly' ? mean / 2 : (mean * 12) / 52;
    if (weekly < HABIT_SHARE_MIN * i.weeklyFigure) continue;
    const rise = weekly - (then.get(h.shopKey)?.weeklyMinor ?? 0);
    if (rise <= 0) continue;
    const category = planCategoryOf(i.plan, habitCategory(h, byId));
    if (category === EVERYTHING_ELSE) continue; // no target of its own to raise
    const overs = cells(weeks, category).filter((c) => c.spent > c.limit);
    if (overs.length < REPEAT_SHOP_OVER_WEEKS) continue;
    // Never more than the category really ran over by (its usual overrun): the plan may already hold part of the shop.
    const overrun = upToUnit(median(overs.map((c) => c.spent - c.limit)), unit);
    rises.push({ h, category, rise: Math.min(upToUnit(rise, unit), overrun) });
  }
  rises.sort((a, b) => b.rise - a.rise || a.h.shopKey.localeCompare(b.h.shopKey));
  for (const r of rises) {
    const d = raiseOf(i, weeks, r.category, r.rise, 'repeat_shop', r.h.shop);
    if (d && !skipped(i, d)) return d;
  }
  return null;
}

/**
 * A category over its (week-scaled) limit by OVER_TARGET_SHARE or more in at least OVER_TARGET_WEEKS of the SUGGEST_LOOK_WEEKS
 * weeks: raise it by its usual overrun (the median of those weeks' overruns, up to whole units), paid for by payerFor. The biggest
 * raise first (ties by name).
 */
function overReason(i: PlanSuggestInput, weeks: readonly WeekRead[]): Draft | null {
  if (weeks.length < SUGGEST_LOOK_WEEKS) return null;
  const unit = unitOf(i.plan.currency);
  const raises = i.plan.targets
    .map((t) => {
      const overs = cells(weeks, t.category).filter((c) => isOver(c, OVER_TARGET_SHARE));
      return { category: t.category, overs, raise: upToUnit(median(overs.map((c) => c.spent - c.limit)), unit) };
    })
    .filter((r) => r.overs.length >= OVER_TARGET_WEEKS && r.raise > 0)
    .sort((a, b) => b.raise - a.raise || a.category.localeCompare(b.category));
  for (const r of raises) {
    const d = raiseOf(i, weeks, r.category, r.raise, 'over_target');
    if (d && !skipped(i, d)) return d;
  }
  return null;
}

/**
 * A category under its (week-scaled) limit by UNDER_TARGET_SHARE or more in every one of UNDER_TARGET_WEEKS known weeks: lower it to
 * its highest of those weeks (the cut is the smallest unused part, down to whole units), the cut becoming spare in everything else.
 * Only the plan changes; no money moves. The spare is offered to the first active goal by name (the words only). The biggest cut first.
 */
function underReason(i: PlanSuggestInput, weeks: readonly WeekRead[]): Draft | null {
  if (weeks.length < UNDER_TARGET_WEEKS) return null;
  const unit = unitOf(i.plan.currency);
  const min = mattersMin(i.weeklyFigure, i.plan.currency);
  const goal = (i.goals ?? []).find((g) => g.status === 'active');
  const cuts = i.plan.targets
    .map((t) => {
      const cs = cells(weeks, t.category);
      const ok = cs.length >= UNDER_TARGET_WEEKS && cs.every(isUnder);
      const cut = ok ? downToUnit(Math.min(...cs.map((c) => c.limit - c.spent)), unit) : 0;
      return { category: t.category, cut: Math.min(cut, planLimit(i.plan, t.category)) };
    })
    .filter((c) => c.cut > 0 && c.cut >= min && !skipped(i, { reason: 'under_target', category: c.category }))
    .sort((a, b) => b.cut - a.cut || a.category.localeCompare(b.category));
  const c = cuts[0];
  if (!c) return null;
  const old = planLimit(i.plan, c.category);
  return {
    reason: 'under_target', category: c.category, ...(goal ? { goalId: goal.id } : {}),
    oldTargetMinor: old, newTargetMinor: old - c.cut, changeMinor: c.cut,
  };
}

/**
 * The one suggestion for the plan now, or null. Reasons in order: the weekly figure moved (rebuild), a repeat shop that now costs
 * more, a category over its target, a category under it. Each passes the "only when it matters" gate (mattersMin) or is not offered.
 * Snoozes and the one-a-week rule are the caller's (suggestionAllowed): this only says what, if anything, is worth changing.
 */
export function suggestPlanChange(i: PlanSuggestInput): PlanSuggestion | null {
  const plan = i.plan;
  if (plan.status !== 'ready' || plan.targets.length === 0 || !(plan.weeklyFigure > 0)) return null;
  const weeks = weeksSincePlan(i);
  const draft = rebuildReason(i) ?? repeatShopReason(i, weeks) ?? overReason(i, weeks) ?? underReason(i, weeks);
  if (!draft) return null;
  const weekStart = weekStartOf(i.today);
  return {
    id: `${weekStart}:${draft.reason}:${draft.category ?? 'week'}`,
    ...draft, currency: plan.currency, weekStart, at: i.at,
  };
}

// ---- applying a suggestion (after a yes) -----------------------------------------------------------------------------------------

/** Targets in the read-back order (named first as they were, everything else last), none at nothing; the spare only inside EE. */
function tidy(plan: CategoryPlan): CategoryPlan {
  const named = plan.targets.filter((t) => t.category !== EVERYTHING_ELSE && t.weeklyMinor > 0);
  const ee = plan.targets.find((t) => t.category === EVERYTHING_ELSE && t.weeklyMinor > 0);
  const { spareMinor, ...rest } = plan;
  const spare = ee ? Math.min(ee.weeklyMinor, Math.max(0, spareMinor ?? 0)) : 0;
  return { ...rest, targets: [...named, ...(ee ? [ee] : [])], ...(spare > 0 ? { spareMinor: spare } : {}) };
}

/**
 * The saved plan with a raise or a lowered target applied, or null when it no longer applies (the plan changed since it was offered:
 * the category's limit is not the one offered, the payer cannot give it, or the sum would not hold). Never a rebuild (the brain
 * rebuilds from the engine). The result's targets sum to the plan's weekly figure exactly and none is below nothing.
 */
export function applyPlanSuggestion(plan: CategoryPlan, s: PlanSuggestion): CategoryPlan | null {
  if (plan.status !== 'ready' || plan.currency !== s.currency || !s.category || s.reason === 'income_or_bills_changed') return null;
  const change = s.changeMinor;
  if (!(change > 0) || planLimit(plan, s.category) !== s.oldTargetMinor) return null;
  const p = structuredClone(plan);
  const find = (c: PlanCategory) => p.targets.find((t) => t.category === c);
  const target = find(s.category);
  if (!target) return null;
  if (s.reason === 'under_target') {
    if (change > planLimit(p, s.category)) return null;
    if (s.category !== EVERYTHING_ELSE) {
      target.weeklyMinor -= change;
      const ee = find(EVERYTHING_ELSE) ?? (p.targets.push({ category: EVERYTHING_ELSE, weeklyMinor: 0, baselineMinor: 0 }), find(EVERYTHING_ELSE)!);
      ee.weeklyMinor += change;
    }
    p.spareMinor = (p.spareMinor ?? 0) + change;
  } else {
    target.weeklyMinor += change;
    if (s.fromCategory) {
      const from = find(s.fromCategory);
      if (!from || s.fromCategory === EVERYTHING_ELSE || from.weeklyMinor < change) return null;
      from.weeklyMinor -= change;
    } else {
      const ee = find(EVERYTHING_ELSE);
      if (!ee || s.category === EVERYTHING_ELSE || ee.weeklyMinor < change) return null;
      ee.weeklyMinor -= change;
      p.spareMinor = Math.max(0, (p.spareMinor ?? 0) - change);
    }
  }
  const out = tidy(p);
  const sum = out.targets.reduce((n, t) => n + t.weeklyMinor, 0);
  if (sum !== out.weeklyFigure || out.targets.some((t) => t.weeklyMinor < 0)) return null;
  return out;
}

// ---- run 8, task 18.2: small changes made without asking (PLAN_AUTO_ENABLED) ---------------------------------------------------------
// The owner's answer to question 165: a small change may be made at the Sunday review with a notice. "Small": it only moves money between
// two categories of the plan (the weekly figure and the targets' total stay exactly as they are) and it is at most the larger of
// AUTO_MAX_SHARE of the week and AUTO_MAX_CHANGE. A rebuild (income_or_bills_changed) is never small: it always asks.

/** A small change is at most this share of the plan's weekly figure... */
export const AUTO_MAX_SHARE = 0.1;
/** ...or this much (per currency, minor units), whichever is larger. */
export const AUTO_MAX_CHANGE: Record<CurrencyCode, Pence> = { GBP: 1000, NGN: 2_000_000, USD: 1250, CAD: 1750 };
/** "undo" puts an automatic change back within this many days of it. */
export const AUTO_UNDO_DAYS = 7;
/** An undone automatic change stops automatic changes to its two categories for this many days. */
export const AUTO_BLOCK_DAYS = 28;
/** At most one automatic change in this many days (one a week). */
export const AUTO_EVERY_DAYS = 7;

/** The largest change made without asking: the larger of AUTO_MAX_SHARE of the weekly figure (down to the minor unit) and the floor. */
export function autoMaxChange(weeklyFigure: Pence, currency: CurrencyCode): Pence {
  return Math.max(Math.floor(Math.max(0, weeklyFigure) * AUTO_MAX_SHARE), AUTO_MAX_CHANGE[currency]);
}

/** The two categories a suggestion moves money between: [from, to]. A rebuild moves none ([]). */
export function autoCategories(s: Pick<PlanSuggestion, 'reason' | 'category' | 'fromCategory'>): PlanCategory[] {
  if (s.reason === 'income_or_bills_changed' || !s.category) return [];
  if (s.reason === 'under_target') return [s.category, EVERYTHING_ELSE];
  return [s.fromCategory ?? EVERYTHING_ELSE, s.category];
}

/**
 * The plan with a SMALL suggestion applied, or null when it is not small (it then asks, as before): a rebuild, a change over
 * autoMaxChange, one that moves nothing between two different categories, or one whose result changes the weekly figure or the targets'
 * total (applyPlanSuggestion already refuses that; checked again here: the total NEVER changes without a yes).
 */
export function smallPlanChange(plan: CategoryPlan, s: PlanSuggestion): CategoryPlan | null {
  const cats = autoCategories(s);
  if (cats.length !== 2 || cats[0] === cats[1]) return null;
  if (!(s.changeMinor > 0) || s.changeMinor > autoMaxChange(plan.weeklyFigure, plan.currency)) return null;
  const after = applyPlanSuggestion(plan, s);
  if (!after) return null;
  const total = (p: CategoryPlan) => p.targets.reduce((n, t) => n + t.weeklyMinor, 0);
  if (after.weeklyFigure !== plan.weeklyFigure || total(after) !== total(plan) || total(after) !== after.weeklyFigure) return null;
  return after;
}

/** A category is blocked on `today` (an undone automatic change touched it in the last AUTO_BLOCK_DAYS days). */
export function autoBlocked(blockedUntil: Partial<Record<PlanCategory, IsoDay>> | undefined, category: PlanCategory, today: IsoDay): boolean {
  const until = blockedUntil?.[category];
  return !!until && today < until;
}

/**
 * May an automatic change touching `categories` be made on `today`? Not when the person said "stop changing my budget" (off), not within
 * AUTO_EVERY_DAYS of the last one (one a week, undone or not), and not when either category is blocked by an undo.
 */
export function autoChangeAllowed(
  auto: { off?: boolean; last?: { day: IsoDay }; blockedUntil?: Partial<Record<PlanCategory, IsoDay>> } | undefined,
  categories: readonly PlanCategory[], today: IsoDay,
): boolean {
  if (auto?.off) return false;
  if (auto?.last && auto.last.day > addDays(today, -AUTO_EVERY_DAYS)) return false;
  return !categories.some((c) => autoBlocked(auto?.blockedUntil, c, today));
}
