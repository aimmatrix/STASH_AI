// Daily state (PLAN.md section 2, "The day"). Pure: today is always passed in.
import { addDays, diffDays } from '../clock';
import { floorToPound } from '../money';
import type { DayState, IsoDay, Pence, Txn, WeekPlan } from '../types';
import { spendEffect } from './filters';

/**
 * Discretionary spend (positive pence) on days from..to inclusive, net of refunds (REFUND_RULE). Day by day: each day's spending
 * adds and each day's refunds take off, but the running total never goes below £0, so a refund before any spending is not
 * carried forward and the answer for a day is the same whether it is read alone or inside a week. Empty range is 0.
 */
export function spentBetween(
  txns: Txn[], obligationTxnIds: ReadonlySet<string>, from: IsoDay, to: IsoDay,
): Pence {
  if (from > to) return 0;
  const byDay = new Map<IsoDay, number>();
  for (const t of txns) {
    if (t.date < from || t.date > to) continue;
    const effect = spendEffect(t, obligationTxnIds);
    if (effect !== 0) byDay.set(t.date, (byDay.get(t.date) ?? 0) + effect);
  }
  let total = 0;
  for (const day of [...byDay.keys()].sort()) total = Math.max(0, total + (byDay.get(day) as number));
  return total;
}

export function dayState(i: {
  plan: WeekPlan; txns: Txn[]; obligationTxnIds: ReadonlySet<string>; today: IsoDay;
}): DayState {
  const { plan, txns, obligationTxnIds, today } = i;
  const daysLeft = Math.max(1, diffDays(today, plan.weekEnd) + 1);
  // The week so far and the week through yesterday. A refund landing today that is bigger than today's spending gives the rest
  // back to the week so far, so spentBeforeToday + spentToday is always the week's spending net of refunds.
  const throughToday = today >= plan.countFrom ? spentBetween(txns, obligationTxnIds, plan.countFrom, today) : 0;
  const throughYesterday = spentBetween(txns, obligationTxnIds, plan.countFrom, addDays(today, -1));
  const spentBeforeToday = Math.min(throughYesterday, throughToday);
  const spentToday = throughToday - spentBeforeToday;
  const allowanceToday = Math.max(0, floorToPound((plan.available - spentBeforeToday) / daysLeft));
  return {
    date: today,
    spentBeforeToday,
    spentToday,
    allowanceToday,
    remainingWeek: plan.available - spentBeforeToday - spentToday,
    daysLeftIncludingToday: daysLeft,
    overToday: spentToday > allowanceToday,
    overWeek: spentBeforeToday + spentToday > plan.available,
  };
}

/** What each remaining day gets from tomorrow on; null on the last day of the week. */
export function tomorrowDaily(plan: WeekPlan, day: DayState): { amount: Pence; days: number } | null {
  if (day.date >= plan.weekEnd) return null;
  const days = day.daysLeftIncludingToday - 1;
  if (days < 1) return null;
  const spentThroughToday = day.spentBeforeToday + day.spentToday;
  return { amount: Math.max(0, floorToPound((plan.available - spentThroughToday) / days)), days };
}
