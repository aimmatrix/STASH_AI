// Occurrence projection and the weekly review (PLAN.md section 2, "The Sunday review").
import { addDays, daysInMonth, diffDays } from '../clock';
import { floorToPound, threshold } from '../money';
import type { Cadence, Category, CategoryPlan, Goal, IsoDay, Pence, Txn, WeekPlan, WeekReview } from '../types';
import { spendEffect } from './filters';
import { spentBetween } from './day';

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
 * termly / irregular: nextDue only, when in range.
 */
export function occurrencesBetween(
  o: { cadence: Cadence; nextDue?: IsoDay; dayOfMonth?: number },
  from: IsoDay, to: IsoDay,
): IsoDay[] {
  if (from > to) return [];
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
  categoryPlan?: Pick<CategoryPlan, 'status' | 'targets'>;
}): WeekReview {
  const { plan, txns, obligationTxnIds, usualByCategory, priorStreak, nextPlan, goals } = i;
  const spent = spentBetween(txns, obligationTxnIds, plan.countFrom, plan.weekEnd);
  const left = plan.available - spent;
  const underBudget = spent <= plan.available;

  const byCategory = new Map<Category, Pence>();
  for (const t of txns) {
    if (t.date < plan.countFrom || t.date > plan.weekEnd) continue;
    const effect = spendEffect(t, obligationTxnIds); // a refund takes off the category it came from (REFUND_RULE)
    if (effect === 0) continue;
    const c: Category = t.category ?? 'Other';
    byCategory.set(c, (byCategory.get(c) ?? 0) + effect);
  }
  for (const [c, amount] of byCategory) if (amount <= 0) byCategory.delete(c);
  let topCategory: WeekReview['topCategory'];
  for (const [category, amount] of [...byCategory.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    const usual = usualByCategory[category] ?? 0;
    const target = i.categoryPlan?.status === 'ready' ? i.categoryPlan.targets.find((t) => t.category === category)?.weeklyMinor : undefined;
    topCategory = { category, spent: amount, usual, diff: amount - usual, ...(target !== undefined && target > 0 ? { target } : {}) };
    break;
  }

  const active = goals.filter(g => g.status === 'active');
  const goalProgress = active.map(g => ({ goalId: g.id, name: g.name, saved: g.saved, target: g.target }));
  const offerAmount = floorToPound(left);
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
    next: nextPlan,
    billsNextWeek: nextPlan.billsThisWeek,
    goalProgress,
    ...(leftoverOffer ? { leftoverOffer } : {}),
  };
}
