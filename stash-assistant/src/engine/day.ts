// Daily state (PLAN.md 8.3). Pure: today is always passed in.
import { addDays, diffDays } from '../clock';
import { floorToPound } from '../money';
import type { DayState, IsoDay, Pence, Txn, WeekPlan } from '../types';
import { isDiscretionarySpend } from './filters';

/** Discretionary spend (positive pence) on days from..to inclusive. Empty range is 0. */
export function spentBetween(
  txns: Txn[], obligationTxnIds: ReadonlySet<string>, from: IsoDay, to: IsoDay,
): Pence {
  if (from > to) return 0;
  let total = 0;
  for (const t of txns) {
    if (t.date < from || t.date > to) continue;
    if (isDiscretionarySpend(t, obligationTxnIds)) total += -t.amount;
  }
  return total;
}

export function dayState(i: {
  plan: WeekPlan; txns: Txn[]; obligationTxnIds: ReadonlySet<string>; today: IsoDay;
}): DayState {
  const { plan, txns, obligationTxnIds, today } = i;
  const daysLeft = Math.max(1, diffDays(today, plan.weekEnd) + 1);
  const spentBeforeToday = spentBetween(txns, obligationTxnIds, plan.countFrom, addDays(today, -1));
  const spentToday = today >= plan.countFrom ? spentBetween(txns, obligationTxnIds, today, today) : 0;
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
