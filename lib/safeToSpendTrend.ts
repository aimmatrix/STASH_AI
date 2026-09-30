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
// Unlogged days (2026-09-29): a quiet run only counts as "not logged" once it
// reaches 3 days, so on the day it reaches 3 today's figure drops by the whole
// run at once while a naive yesterday (which had not seen the 3rd day yet) had
// not assumed any of it — an arrow that says "down" purely because a threshold
// was crossed. Yesterday is therefore derived with TODAY's unlogged days forced
// in (forceUnloggedDays), so both sides assume the same days.

import {
    deriveSafeToSpend,
    trackedChargeTxnsForDay,
    type SafeToSpendInputs,
    type SafeToSpendResult,
} from './safeToSpend';

export { allowanceTrend } from './allowanceTrend';

export function deriveYesterdayAllowance(
    inputs: SafeToSpendInputs,
    today: Pick<SafeToSpendResult, 'isStretchMode' | 'payCycle' | 'startOfDayLiquid'>
        & Partial<Pick<SafeToSpendResult, 'unloggedDayNumbers'>>,
    now: Date,
): number | undefined {
    // Stretch mode has no cycle to compare across.
    if (today.isStretchMode) return undefined;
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
    return yesterday.dailyAllowance;
}
