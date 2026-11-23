// Occurrence projection and the weekly review (PLAN.md section 2, "The Sunday review").
import { addDays, daysInMonth, diffDays } from '../clock';
import { floorToPound, threshold, THRESHOLDS } from '../money';
import type { Cadence, Category, CategoryPlan, CategoryTarget, Goal, IsoDay, Pence, PlanCategory, Txn, WeekPlan, WeekReview } from '../types';
import { everydaySplit } from './filters';
import { spentBetween } from './day';
import { semiMonthlyBetween } from './cadence';

const DAY_STEP: Partial<Record<Cadence, number>> = { weekly: 7, fortnightly: 14, four_weekly: 28 };
const MONTH_STEP: Partial<Record<Cadence, number>> = { monthly: 1, quarterly: 3, yearly: 12 };

function ymd(day: IsoDay): [number, number, number] {
  const [y, m, d] = day.split('-').map(Number);
  return [y, m, d];
}

/**
 * Project an obligation's due dates within [from, to] (inclusive) by stepping from
 * nextDue by its cadence, forwards and backwards. Month-based cadences keep the
 * day-of-month (dayOfMonth, else nextDue's day) clamped to the month's length.
 * semi_monthly (R4-2): both pay dates of each month when daysOfMonth is known, else nextDue only.
 * termly / irregular: nextDue only, when in range.
 */
export function occurrencesBetween(
  o: { cadence: Cadence; nextDue?: IsoDay; dayOfMonth?: number; daysOfMonth?: [number, number] },
  from: IsoDay, to: IsoDay,
): IsoDay[] {
  if (from > to) return [];
  if (o.cadence === 'semi_monthly' && o.daysOfMonth) return semiMonthlyBetween(o.daysOfMonth, from, to);
  const dayStep = DAY_STEP[o.cadence];
  if (dayStep !== undefined) {
    if (!o.nextDue) return [];
    const k = Math.ceil(diffDays(o.nextDue, from) / dayStep);
    const out: IsoDay[] = [];
    for (let d = addDays(o.nextDue, k * dayStep); d <= to; d = addDays(d, dayStep)) {
      if (d >= from) out.push(d);
    }
    return out;
  }
  const monthStep = MONTH_STEP[o.cadence];
  if (monthStep !== undefined) {
    let dom = o.dayOfMonth;
    let anchorIdx: number | undefined;
    if (o.nextDue) {
      const [y, m, d] = ymd(o.nextDue);
      anchorIdx = y * 12 + (m - 1);
      dom = dom ?? d;
    }
    if (dom === undefined) return [];
    const [fy, fm] = ymd(from);
    const [ty, tm] = ymd(to);
    const fromIdx = fy * 12 + (fm - 1);
    const toIdx = ty * 12 + (tm - 1);
    // Without a nextDue only plain monthly can be anchored (every month).
    if (anchorIdx === undefined) {
      if (monthStep !== 1) return [];
      anchorIdx = fromIdx;
    }
    const out: IsoDay[] = [];
    // First index >= fromIdx on the anchor's grid (works for negative offsets too).
    let idx = anchorIdx + Math.ceil((fromIdx - anchorIdx) / monthStep) * monthStep;
    for (; idx <= toIdx; idx += monthStep) {
      const year = Math.floor(idx / 12);
      const month = (idx % 12) + 1;
      const day = Math.min(dom, daysInMonth(year, month));
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (iso >= from && iso <= to) out.push(iso);
    }
    return out;
  }
  return o.nextDue && o.nextDue >= from && o.nextDue <= to ? [o.nextDue] : [];
}

/**
 * Task 12.2 rework: a saved category plan for one week whose figure is `weekFigure` (WeekPlan.available: a part week, or a later week
 * with a different figure). Each named target is scaled by weekFigure / plan.weeklyFigure and floored to whole units; "Everything else"
 * takes the rest, so the targets still sum to `weekFigure` exactly. Its own part is scaled the same way and whatever is left over (the
 * scaled spare plus the rounding) is the week's spare. The same week figure returns the plan unchanged. undefined when there is no
 * figure to scale to (this week's figure or the plan's is 0, or the plan is not 'ready'): the callers then say what they said before.
 */
export function planForWeek<P extends Pick<CategoryPlan, 'status' | 'targets' | 'weeklyFigure' | 'spareMinor' | 'currency'>>(
  plan: P, weekFigure: Pence,
): P | undefined {
  if (plan.status !== 'ready' || plan.targets.length === 0) return undefined;
  if (!Number.isFinite(weekFigure) || weekFigure <= 0 || !(plan.weeklyFigure > 0)) return undefined;
  if (weekFigure === plan.weeklyFigure) return plan;
  const unit = THRESHOLDS.round_step[plan.currency];
  const scale = (p: Pence): Pence => Math.max(0, Math.floor((p * weekFigure) / plan.weeklyFigure / unit) * unit);
  const spare = plan.spareMinor ?? 0;
  const targets: CategoryTarget[] = [];
  let named = 0;
  for (const t of plan.targets) {
    if (t.category === EVERYTHING_ELSE) continue;
    const w = scale(t.weeklyMinor);
    named += w;
    if (w > 0) targets.push({ ...t, weeklyMinor: w });
  }
  const ee = plan.targets.find((t) => t.category === EVERYTHING_ELSE);
  const eeOwn = ee ? scale(ee.weeklyMinor - spare) : 0;
  const eeTotal = weekFigure - named;
  const { spareMinor: _old, ...rest } = plan;
  if (eeTotal <= 0) return { ...rest, weeklyFigure: weekFigure, targets } as P;
  targets.push({ ...(ee ?? { category: EVERYTHING_ELSE }), weeklyMinor: eeTotal });
  const newSpare = eeTotal - eeOwn;
  return { ...rest, weeklyFigure: weekFigure, targets, ...(newSpare > 0 ? { spareMinor: newSpare } : {}) } as P;
}

/** categoryPlan.ts EVERYTHING_ELSE (not imported: categoryPlan.ts reads the engine this file is part of). */
const EVERYTHING_ELSE: PlanCategory = 'Everything else';

/** Everything the Sunday review message needs, from deterministic inputs. */
export function weekReview(i: {
  plan: WeekPlan; txns: Txn[]; obligationTxnIds: ReadonlySet<string>;
  usualByCategory: Partial<Record<Category, Pence>>; priorStreak: number;
  nextPlan: WeekPlan; goals: Goal[];
  /**
   * Task 12.2: the saved category plan, only when it is on (brain/planTurn.ts reviewPlanOf). The top category then carries its own
   * weekly target, so the review's category line compares with it. A category without a target of its own (it sits in "Everything
   * else") keeps the usual comparison. Absent: exactly as before.
   */
  categoryPlan?: Pick<CategoryPlan, 'status' | 'targets' | 'weeklyFigure' | 'spareMinor' | 'currency'>;
}): WeekReview {
  const { plan, txns, obligationTxnIds, usualByCategory, priorStreak, nextPlan, goals } = i;
  const spent = spentBetween(txns, obligationTxnIds, plan.countFrom, plan.weekEnd);
  const left = plan.available - spent;
  const underBudget = spent <= plan.available;

  // Review fix 3 (finding 2): the one split the breakdown and the model's facts use (engine/filters.ts everydaySplit): a refund of a
  // purchase made this week is taken off that purchase's kind; money back for something bought BEFORE this week is its own figure
  // (moneyBack), never netted into a kind, so the top kind here is the breakdown's top kind with the same figure.
  const split = everydaySplit(txns, obligationTxnIds, plan.countFrom, plan.weekEnd);
  const byCategory = split.byCat;
  let topCategory: WeekReview['topCategory'];
  for (const [category, amount] of [...byCategory.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    const usual = usualByCategory[category] ?? 0;
    // Rework 12.2: the targets scaled to THIS week's figure (a part week, or a week whose figure is not the one the plan was built on).
    const scaled = i.categoryPlan ? planForWeek(i.categoryPlan, plan.available) : undefined;
    const target = scaled?.targets.find((t) => t.category === category)?.weeklyMinor;
    topCategory = { category, spent: amount, usual, diff: amount - usual, ...(target !== undefined && target > 0 ? { target } : {}) };
    break;
  }

  const active = goals.filter(g => g.status === 'active');
  const goalProgress = active.map(g => ({ goalId: g.id, name: g.name, saved: g.saved, target: g.target }));
  // Merge M3 (MR1b F2): never more than the goal still needs: the offer names the amount that fits (whole pounds), so "1" moves exactly
  // what was offered and the goal is never saved past its target.
  const room = active.length > 0 ? Math.max(0, active[0].target - active[0].saved) : 0;
  const offerAmount = Math.min(floorToPound(left), floorToPound(room));
  const leftoverOffer = underBudget && offerAmount >= threshold('leftover_min') && active.length > 0
    ? { amount: offerAmount, goalId: active[0].id, goalName: active[0].name }
    : undefined;

  return {
    weekStart: plan.weekStart,
    weekEnd: plan.weekEnd,
    budget: plan.available,
    spent,
    left,
    underBudget,
    streak: underBudget ? priorStreak + 1 : 0,
    ...(topCategory ? { topCategory } : {}),
    ...(split.back > 0 ? { moneyBack: split.back } : {}),
    next: nextPlan,
    billsNextWeek: nextPlan.billsThisWeek,
    goalProgress,
    ...(leftoverOffer ? { leftoverOffer } : {}),
  };
}
