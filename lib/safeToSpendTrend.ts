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
import { isForeignLinkedTxn } from './transactionFilters';
import { lastWeekResult, weekWindow, type LastWeekResult } from './weeklySafeToSpend';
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

type TrendToday = Pick<SafeToSpendResult, 'isStretchMode' | 'payCycle' | 'startOfDayLiquid'>
    & Partial<Pick<SafeToSpendResult, 'unloggedDayNumbers' | 'plannedToday' | 'plansAhead'>>;

export function deriveYesterdayAllowance(inputs: SafeToSpendInputs, today: TrendToday, now: Date): number | undefined {
    // Stretch mode has no cycle to compare across.
    if (today.isStretchMode) return undefined;
    // Every remaining day today is planned: today has no ordinary day, so there is no like-for-like
    // figure and no arrow (see hasOrdinaryDay).
    if (!hasOrdinaryDay(today, now)) return undefined;
    return yesterdayAllowanceFrom(deriveYesterday(inputs, today, now), today, now);
}

/**
 * The arrow's yesterday side from an already-derived yesterday (deriveYesterday), so the
 * dashboard derives yesterday once for both the arrow and the Monday result line.
 */
export function yesterdayAllowanceFrom(yesterday: SafeToSpendResult | undefined, today: TrendToday, now: Date): number | undefined {
    // Stretch mode has no cycle to compare across: no arrow (its Monday line still uses yesterday).
    if (!yesterday || today.isStretchMode || !hasOrdinaryDay(today, now)) return undefined;
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterdayEnd = new Date(todayStart.getTime() - 1);
    // Every day yesterday could have been was planned: no ordinary day to compare (hasOrdinaryDay).
    if (!hasOrdinaryDay(yesterday, yesterdayEnd)) return undefined;
    // Plan-neutral on both sides (see the Plans note above). Equal to dailyAllowance
    // when no plan applies, so every no-plan user's arrow is exactly what it was.
    return ordinaryDayAllowance(yesterday, yesterdayEnd);
}

/**
 * How last week ended, for the Monday line (lib/weeklySafeToSpend.ts lastWeekResult).
 * `yesterday` is deriveYesterday's result: inside it Sunday is "today", and the engine
 * only assumes the usual pace for unlogged days BEFORE today, so an unlogged Sunday would
 * still hold its whole allowance and every non-logger would read "You kept £29". Today's
 * result knows Sunday went unlogged, so Sunday's assumed pace is taken off here.
 */
export function lastWeekFromYesterday(
    today: Pick<SafeToSpendResult, 'weekly' | 'assumedUnloggedSpend' | 'unloggedDayNumbers' | 'isStretchMode'>,
    yesterday: Pick<SafeToSpendResult, 'weekly'> | undefined,
    now: Date,
): LastWeekResult | null {
    const week = yesterday?.weekly;
    if (!week) return null;
    // Stretch mode assumes nothing for unlogged days, so a week with nothing logged would
    // read as its whole allowance kept. Say nothing unless something was spent against it.
    if (today.isStretchMode && !(week.spent > 0)) return null;
    const unlogged = today.unloggedDayNumbers ?? [];
    const sundayNum = localDayNumber(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    const pace = unlogged.length > 0 ? (Number(today.assumedUnloggedSpend) || 0) / unlogged.length : 0;
    const assumedSunday = unlogged.includes(sundayNum) ? pace : 0;
    return lastWeekResult(today.weekly, { ...week, left: week.left - assumedSunday });
}

/** Money that came IN today (income, refunds, transfers in): positive home-currency rows. */
function inflowToday(inputs: SafeToSpendInputs, now: Date): number {
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return (inputs.transactions ?? []).reduce((sum, t) => {
        const amount = Number(t.amount);
        const when = new Date(t.created_at);
        if (!(amount > 0) || when < todayStart || when > now || isForeignLinkedTxn(t, inputs.homeCurrency)) return sum;
        return sum + amount;
    }, 0);
}

/** localDayNumber of the first day of the week a result's own "today" falls in. */
export function weekStartDayOf(result: Pick<SafeToSpendResult, 'isStretchMode' | 'payCycle'>, at: Date): number {
    return localDayNumber(weekWindow(at, result.isStretchMode ? null : result.payCycle).weekStart);
}

/** Last week's first day (Monday, or the cycle start if later), seen from today. */
export function lastWeekStart(yesterday: Pick<SafeToSpendResult, 'isStretchMode' | 'payCycle'>, now: Date): Date {
    const sunday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, -1);
    return weekWindow(sunday, yesterday.isStretchMode ? null : yesterday.payCycle).weekStart;
}

/** localDayNumber of lastWeekStart. */
export function lastWeekStartDay(yesterday: Pick<SafeToSpendResult, 'isStretchMode' | 'payCycle'>, now: Date): number {
    return localDayNumber(lastWeekStart(yesterday, now));
}

/** True on the first day of a week, the only day the Monday line says anything. */
export function isFirstDayOfWeek(today: Pick<SafeToSpendResult, 'weekly'>): boolean {
    const week = today.weekly;
    return !!week && week.weekDays != null && week.weekDays === week.daysLeft;
}

/**
 * The Monday line, end to end (review 2026-10-28 P2s). `yesterday` is the dashboard's one
 * deriveYesterday, reused when it can be. Two things it gets wrong as a statement of fact:
 *
 *   • It reads yesterday's cash as today's start of day, so money that arrived today
 *     (Monday's income, a refund) would raise last week's allowance and what it "kept".
 *     Yesterday is then derived again with that money taken back out. A balance typed in
 *     by hand leaves no row, so it is not seen here (an accepted approximation).
 *   • `historyFrom` is where the caller's transaction read starts. Last week (Monday, or
 *     the cycle start if later, to Sunday) must lie inside it, or the spend that is
 *     missing reads as money kept: say nothing rather than guess. The dashboard reads
 *     those missing days first (lib/safeToSpendInputs.ts loadLastWeekResult), so this
 *     only bites when that read fails.
 *
 * `recordedTotal` is last week's allowance as the dashboard last showed it during that week
 * (lib/weekAllowanceRecord.ts). When there is one it is the allowance, and only the spending
 * comes from the reconstruction, so nothing that changed today (a balance typed in by hand,
 * a new bill) can move the result. Without one (the week was never seen, or on another
 * device) the reconstruction above stands.
 */
export function deriveLastWeekResult(
    inputs: SafeToSpendInputs,
    today: TrendToday & Pick<SafeToSpendResult, 'weekly' | 'assumedUnloggedSpend' | 'unloggedDayNumbers'>,
    now: Date,
    yesterday: SafeToSpendResult | undefined,
    historyFrom?: Date | null,
    recordedTotal?: number | null,
): LastWeekResult | null {
    if (!yesterday?.weekly) return null;
    // Only the first day of a week says anything: skip the extra work on the others.
    if (!isFirstDayOfWeek(today)) return null;
    if (historyFrom && lastWeekStartDay(yesterday, now) < localDayNumber(historyFrom)) return null;
    if (recordedTotal != null && Number.isFinite(recordedTotal) && recordedTotal >= 0 && !yesterday.weekly.noAllowance) {
        const recorded = { ...yesterday.weekly, left: recordedTotal - yesterday.weekly.spent };
        return lastWeekFromYesterday(today, { weekly: recorded }, now);
    }
    const arrived = inflowToday(inputs, now);
    const basis = arrived > 0 && today.startOfDayLiquid != null
        ? deriveYesterday(inputs, { ...today, startOfDayLiquid: Math.max(0, today.startOfDayLiquid - arrived) }, now)
        : yesterday;
    return lastWeekFromYesterday(today, basis, now);
}

/**
 * The whole engine result for yesterday, like-for-like with today (see the header).
 * On a Monday its `weekly` is how last week ended (lib/weeklySafeToSpend.ts lastWeekResult).
 * undefined when yesterday was in the previous pay cycle (stretch mode has no pay cycle,
 * so it always has a yesterday; the arrow ignores it there, the Monday line does not).
 */
export function deriveYesterday(inputs: SafeToSpendInputs, today: TrendToday, now: Date): SafeToSpendResult | undefined {
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterdayEnd = new Date(todayStart.getTime() - 1);
    // Yesterday belonged to the previous pay cycle: no like-for-like figure.
    if (!today.isStretchMode && yesterdayEnd < today.payCycle.cycleStart) return undefined;

    const allTxns = inputs.transactions ?? [];
    // Tracked subscription charges that posted today (see B6 above).
    const postedToday = new Set(trackedChargeTxnsForDay(allTxns, inputs.subscriptions, inputs.homeCurrency, now));
    return deriveSafeToSpend({
        ...inputs,
        now: yesterdayEnd,
        // The engine ignores rows dated after its own "today", so today's posted bills are
        // stamped at yesterday's last instant: inside this derivation they are that day's spend.
        transactions: allTxns.flatMap(t => postedToday.has(t)
            ? [{ ...t, created_at: yesterdayEnd }]
            : new Date(t.created_at) <= yesterdayEnd ? [t] : []),
        liquidCash: today.startOfDayLiquid,
        // Like-for-like: the days today assumes were unlogged, yesterday assumes too.
        forceUnloggedDays: [...(inputs.forceUnloggedDays ?? []), ...(today.unloggedDayNumbers ?? [])],
    });
}
