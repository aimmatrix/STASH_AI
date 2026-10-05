// lib/safeToSpendTrend.ts
//
// Yesterday's daily allowance, derived like-for-like for the hero's trend
// arrow (audit B7, 2026-09-29).
//
// The old arrow compared today's figure (cash-capped, goal hold applied) with a
// yesterday recomputed by the bare calculateDailySafeToSpend (neither) — a
// permanent red arrow for anyone with a goal. Now BOTH sides come from
// deriveSafeToSpend with identical inputs, differing only in the clock:
//
//   • `now` = the last instant of yesterday, and the transaction set is cut at
//     that instant, so "today" inside the derivation IS yesterday;
//   • liquidCash = today's start-of-day cash, which is yesterday's end of day.
//
// Approximations (documented, accepted): subscriptions and goals are read as
// they are NOW. A bill that posted yesterday is folded into yesterday's spend
// by the engine's own charge-day smoothing (sumTrackedSubscriptionCharges), so
// the reserve→spend handoff does not fake a move; a goal changed today shifts
// today's hold and yesterday's identically. What remains is a real movement:
// spending pace, a new bill, a new goal.
//
// B6 (2026-09-29): a bill that posts TODAY is the exception the paragraph above
// misses. Its subscription row is read as NOW — next_billing_date already
// advanced past it, so yesterday's reserve no longer holds it — yet the charge
// transaction is cut at yesterdayEnd, so it is neither reserved nor spent
// yesterday and yesterday's figure reads a whole bill too HIGH (an arrow that
// says "down" on every bill day; 5,079 sim checks). Yesterday truly had it
// reserved. So the tracked charges that posted TODAY are kept in yesterday's
// transaction set: inside the yesterday derivation they land in "today's"
// spend, are recognised as tracked, and fold into spend-before-today — exactly
// what the reserve held back.
//
// Plans (2026-10-01): a planned day moves money BETWEEN days, so the plan-aware
// `dailyAllowance` jumps up on the planned day and sits a little lower on the days
// that pay for it — an arrow that read "up" on the night out and "down" the morning
// after, from the plan alone. Both sides of the arrow are therefore PLAN-NEUTRAL
// (ordinaryDayAllowance below: what an ORDINARY, unplanned day reads), yesterday's
// here and today's from the dashboard (`trendAllowance`), so a plan never fakes a
// trend and a real movement still shows.
//
// Why not simply `allowanceWithoutPlans`? That is the pool BEFORE the plan is spread,
// and the pool genuinely falls once the planned money is spent: a user who spends
// exactly what they planned (£80 on a £30 day) would still see "down" the next
// morning (27.83 against 30), the plan itself faking the trend. What an ordinary day
// reads after the spread does not move when they spend as planned (27.83 against
// 27.83), moves down only if they overspent the plan and up only if they underspent
// it. With no plan in the window the two are identical, so a user without plans sees
// exactly the arrow they always did.
//
// Unlogged days (2026-09-29): a quiet run only counts as "not logged" once it
// reaches 3 days, so on the day it reaches 3 today's figure drops by the whole
// run at once while a naive yesterday (which had not seen the 3rd day yet) had
// not assumed any of it — an arrow that says "down" purely because a threshold
// was crossed. Yesterday is therefore derived with TODAY's unlogged days forced
// in (forceUnloggedDays), so both sides assume the same days.

import { localDayNumber } from '../utils/calendarDays';
import {
    deriveSafeToSpend,
    plannedDaysInWindow,
    spreadPlannedPool,
    trackedChargeTxnsForDay,
    type SafeToSpendInputs,
    type SafeToSpendResult,
} from './safeToSpend';

export { allowanceTrend } from './allowanceTrend';

/**
 * What an ORDINARY (unplanned) day reads in `result`, with every planned day in its
 * window taken out of the picture: the plan-less pool spread over the unplanned days
 * (the same arithmetic the engine and the comeback offer use). Equals
 * `allowanceWithoutPlans` when no plan falls in the window. `now` is the instant the
 * result was derived at.
 */
export function ordinaryDayAllowance(
    result: Pick<SafeToSpendResult, 'allowanceWithoutPlans' | 'payCycle' | 'plannedToday' | 'plansAhead'>,
    now: Date,
): number {
    const plans = [...(result.plannedToday ? [result.plannedToday] : []), ...(result.plansAhead ?? [])];
    if (plans.length === 0) return result.allowanceWithoutPlans;
    const days = Math.max(1, result.payCycle.daysRemaining);
    const todayNum = localDayNumber(now);
    const inWindow = plannedDaysInWindow(plans, todayNum, days);
    if (inWindow.length === 0) return result.allowanceWithoutPlans;
    return spreadPlannedPool(result.allowanceWithoutPlans * days, days, inWindow, todayNum).shared;
}

/**
 * Is there an ORDINARY (unplanned) day left in `result`'s window? False when every remaining
 * day is planned (the planned LAST day of the cycle is the usual case): ordinaryDayAllowance is
 * then 0 only because no ordinary day exists, and an arrow comparing that 0 with yesterday's real
 * figure would read a red "down" on the very day the user is on plan. There is nothing
 * like-for-like to compare, so deriveYesterdayAllowance returns no figure and the hero shows no arrow.
 */
export function hasOrdinaryDay(
    result: Pick<SafeToSpendResult, 'payCycle'> & Partial<Pick<SafeToSpendResult, 'plannedToday' | 'plansAhead'>>,
    now: Date,
): boolean {
    const plans = [...(result.plannedToday ? [result.plannedToday] : []), ...(result.plansAhead ?? [])];
    if (plans.length === 0) return true;
    const days = Math.max(1, result.payCycle.daysRemaining);
    return plannedDaysInWindow(plans, localDayNumber(now), days).length < days;
}

export function deriveYesterdayAllowance(
    inputs: SafeToSpendInputs,
    today: Pick<SafeToSpendResult, 'isStretchMode' | 'payCycle' | 'startOfDayLiquid'>
        & Partial<Pick<SafeToSpendResult, 'unloggedDayNumbers' | 'plannedToday' | 'plansAhead'>>,
    now: Date,
): number | undefined {
    // Stretch mode has no cycle to compare across.
    if (today.isStretchMode) return undefined;
    // Every remaining day today is planned: today has no ordinary day, so there is no like-for-like
    // figure and no arrow (see hasOrdinaryDay).
    if (!hasOrdinaryDay(today, now)) return undefined;
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterdayEnd = new Date(todayStart.getTime() - 1);
    // Yesterday belonged to the previous pay cycle: no like-for-like figure.
    if (yesterdayEnd < today.payCycle.cycleStart) return undefined;

    const allTxns = inputs.transactions ?? [];
    // Tracked subscription charges that posted today (see B6 above).
    const postedToday = new Set(trackedChargeTxnsForDay(allTxns, inputs.subscriptions, inputs.homeCurrency, now));
    const yesterday = deriveSafeToSpend({
        ...inputs,
        now: yesterdayEnd,
        transactions: allTxns.filter(t => new Date(t.created_at) <= yesterdayEnd || postedToday.has(t)),
        liquidCash: today.startOfDayLiquid,
        // Like-for-like: the days today assumes were unlogged, yesterday assumes too.
        forceUnloggedDays: [...(inputs.forceUnloggedDays ?? []), ...(today.unloggedDayNumbers ?? [])],
    });
    // Every day yesterday could have been was planned: no ordinary day to compare (hasOrdinaryDay).
    if (!hasOrdinaryDay(yesterday, yesterdayEnd)) return undefined;
    // Plan-neutral on both sides (see the Plans note above). Equal to dailyAllowance
    // when no plan applies, so every no-plan user's arrow is exactly what it was.
    return ordinaryDayAllowance(yesterday, yesterdayEnd);
}
