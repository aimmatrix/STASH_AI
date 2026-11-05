// lib/weeklySafeToSpend.ts
//
// "Weekly safe to spend": the home hero's headline (2026-10-06). The daily
// engine (lib/safeToSpend.ts) is still the ONLY place that decides how much money
// the user may spend; this file only re-expresses its answer over the rest of the
// calendar week, so the two can never disagree. Pure: no engine import, so the
// engine can import this without a cycle.
//
// THE WEEK. Monday to Sunday, cut short by payday. A payday mid-week starts a new
// cycle with a fresh pool, so that week ends there ("until payday"). For someone paid
// weekly the week is simply the pay cycle.
//
// THE MATHS. A week's allowance is FIXED once the week starts, so the ring has a
// stable "of £X" and money not spent on Monday is still there on Friday (the daily
// figure spreads each unspent day across the whole cycle instead). The engine
// spreads a pool evenly over the days left (a = today's full allowance, pool P =
// a × days). Rewinding that pool to the first day of the week gives the week's rate:
//
//     poolAtWeekStart = P_now + spent since the week began
//                           (+ days the engine ASSUMED were spent at the usual pace)
//     rate            = poolAtWeekStart ÷ (days left in the cycle + days of the week gone)
//     allowance  W    = rate × days in the week
//     left            = W − spent this week − spent today
//
// Tracked subscription / auto-billed charges are NOT spend here: the engine reserved
// them off the top, so posting one moves money from "reserved" to "spent" and leaves
// the pool alone. Stretch mode rolls its horizon instead of shrinking it, so its
// rate is (P_now + spent) ÷ horizon.
//
// CARRY-OVER IS INHERENT. Every week's pool is what is left of the cycle, so last
// week's overspend (or saving) is already inside this week's rate, spread over all
// the days still to come: nothing here remembers last week. `total` (= left +
// spent) does not move while the user spends through the week, so the ring only
// drains; a planned big day inside the week raises it by what the plan moves.
//
// OVER. `left` is signed. Below zero the user has spent more than the week
// allowed; the ring is empty and the hero says how far over, and (budget mode)
// what next week starts at, given that the rest of the pool is then spread over
// the cycle days after this week.

import { calendarDaysBetween } from '../utils/calendarDays';
import { getWeekWindow } from './budgetPeriod';

/** A week is Monday to Sunday. */
export const WEEK_LENGTH_DAYS = 7;

export interface WeekWindow {
    /** First day of the week the figure covers: Monday, or the cycle start if later. */
    weekStart: Date;
    /** Days left in the week INCLUDING today (1–7), cut at payday. */
    daysLeft: number;
    /** True when payday, not Sunday, ends the week. */
    endsAtPayday: boolean;
    /** Calendar days of the pay cycle AFTER this week (0 when the cycle ends with it, null in stretch mode, which has no cycle). */
    cycleDaysAfter: number | null;
}

function startOfLocalDay(d: Date): Date {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * The week `now` falls in. `cycle` is the pay cycle (budget mode); omit it in
 * stretch mode, where there is no payday to cut the week at.
 */
export function weekWindow(
    now: Date,
    cycle?: { cycleStart: Date; nextPayday: Date; daysRemaining: number; cadence?: string } | null,
): WeekWindow {
    const today = startOfLocalDay(now);
    // The same Monday-start week the budget bars use (lib/budgetPeriod.ts).
    const week = getWeekWindow(today);
    const monday = week.start;
    const daysToSunday = week.daysLeft + 1; // incl. today, 1–7
    if (!cycle) {
        return { weekStart: monday, daysLeft: daysToSunday, endsAtPayday: false, cycleDaysAfter: null };
    }
    const cycleDays = Math.max(1, cycle.daysRemaining);
    const cycleStart = startOfLocalDay(cycle.cycleStart);
    // Paid weekly, the week IS the pay cycle: Monday–Sunday cut at a Friday payday would
    // leave two part-weeks, each with its own fresh pool.
    if (cycle.cadence === 'weekly') {
        return { weekStart: cycleStart, daysLeft: cycleDays, endsAtPayday: true, cycleDaysAfter: 0 };
    }
    const weekStart = monday < cycleStart ? cycleStart : monday;
    const endsAtPayday = cycleDays <= daysToSunday;
    const daysLeft = Math.max(1, Math.min(daysToSunday, cycleDays));
    return { weekStart, daysLeft, endsAtPayday, cycleDaysAfter: Math.max(0, cycleDays - daysLeft) };
}

/** Days from `weekStart` up to (not including) today: how many days of this week are behind us. */
export function weekDaysElapsed(weekStart: Date, now: Date): number {
    return Math.max(0, calendarDaysBetween(startOfLocalDay(weekStart), startOfLocalDay(now)));
}

export interface WeeklySafeToSpend {
    /** Money left for this week, SIGNED: below zero = over. */
    left: number;
    /** Spend counted against the week so far (logged, assumed, and today's). */
    spent: number;
    /** The week's allowance: left + spent. The ring's denominator, fixed for the week. */
    total: number;
    /** Ring fill, 0–1 (0 when over or when there is no allowance). */
    progress: number;
    /** Days left in the week including today. */
    daysLeft: number;
    /** Days the week's allowance covers: the days already gone plus daysLeft. Absent on a
     *  figure cached before it existed (the ring's colour then reads as it used to). */
    weekDays?: number;
    /** True when payday, not Sunday, ends the week. */
    endsAtPayday: boolean;
    /** left ÷ daysLeft, never negative: the quiet "about £X a day" line. */
    perDay: number;
    /** Budget mode, over this week: where next week's allowance starts once the
     *  rest of the pool is spread over the cycle days after it. null otherwise. */
    nextWeek: number | null;
    /** The pool is empty or unfunded (budget used up, no cash, no budget): the hero
     *  shows the same zero reasons the daily figure does. */
    noAllowance: boolean;
    /** What is left of the pool after today's spend, and the cycle days after this
     *  week: kept so a spend made while offline can be added without re-running
     *  the engine. */
    poolLeft: number;
    cycleDaysAfter: number | null;
}

const PENNY = 0.005;

/**
 * Build the weekly figure from the engine's pool.
 *
 * `poolNow` is the pool at the START of today (allowance × days it is spread over,
 * before plans); `spreadDays` those days (the cycle's days left, or the stretch
 * horizon). `elapsed` is how many days of this week are already behind us.
 */
export function buildWeeklyFigure(opts: {
    poolNow: number;
    spreadDays: number;
    /** Stretch mode: the horizon rolls instead of shrinking as the week passes. */
    rolling?: boolean;
    /**
     * A stretch counting down to a fixed date. It has no start date and its cash is already NET of
     * everything spent earlier in the week, so the week is forward-looking only: the rate is the pool
     * over the days to the end date, the week's allowance is that rate over the days left in the week
     * (plus what was already spent this week, so `total` is what the week has held in all), and `left`
     * is exactly daily x days left less today's spend. Rewinding the pool to Monday would add days the
     * stretch never had to fund (a £10 day read £61.25 for a Wednesday's five days instead of £50).
     * `elapsed` still describes the calendar week (weekDays, the Monday line's gate); it just does not
     * size the allowance.
     */
    forward?: boolean;
    elapsed: number;
    todaySpending: number;
    /** Logged discretionary spend earlier this week. */
    spentBeforeToday: number;
    /** Spend the engine ASSUMED on unlogged days earlier this week. */
    assumedBeforeToday?: number;
    window: Pick<WeekWindow, 'daysLeft' | 'endsAtPayday' | 'cycleDaysAfter'>;
    /** What planned days move inside the REST of this week (Σ planned − Σ flat); 0 without plans. */
    planDelta?: number;
    /** Planned amounts for days of this week ALREADY GONE. Their spend is in
     *  spentBeforeToday, so the week must also keep what they were allowed (each
     *  replaces one ordinary day), or a user who spent exactly the plan reads "over". */
    pastPlanned?: readonly number[];
}): WeeklySafeToSpend {
    const { window: win } = opts;
    const pool = Math.max(0, Number(opts.poolNow) || 0);
    const days = Math.max(1, Math.round(opts.spreadDays));
    const elapsed = Math.max(0, Math.round(opts.elapsed));
    const today = Math.max(0, Number(opts.todaySpending) || 0);
    const logged = Math.max(0, Number(opts.spentBeforeToday) || 0);
    const assumed = opts.rolling ? 0 : Math.max(0, Number(opts.assumedBeforeToday) || 0);
    const noAllowance = pool < PENNY;

    const forward = !!opts.forward && !opts.rolling;
    const rate = forward
        ? pool / days
        : opts.rolling
            ? (pool + logged) / days
            : (pool + logged + assumed) / (days + elapsed);
    const pastPlanned = opts.rolling ? [] : (opts.pastPlanned ?? []).filter(a => Number.isFinite(a) && a >= 0);
    // A plan funds its day evenly from every other day of the cycle (spreadPlannedPool),
    // and the rewound rate already counts the planned spend as ordinary. So the week only
    // keeps the share of each premium (planned − rate) that days AFTER this week paid
    // for; the share its own days paid is already inside the rate. Without this a big
    // day in the cycle's last week raised the week above the money there is (review
    // 2026-10-28 P1).
    const daysAfter = Math.max(0, Number(win.cycleDaysAfter) || 0);
    const otherDays = Math.max(1, days + elapsed - pastPlanned.length);
    const fundedFromLater = Math.min(1, daysAfter / otherDays);
    const pastPlanDelta = pastPlanned.reduce((sum, a) => sum + (a - rate), 0) * fundedFromLater;
    const allowed = (forward ? rate * win.daysLeft + logged : rate * (elapsed + win.daysLeft))
        + (Number(opts.planDelta) || 0) + pastPlanDelta;
    const spent = logged + assumed + today;
    const poolLeft = Math.max(0, pool - today);

    // With no pool there is no week to be "over": the spend belongs to the zero
    // reason ("Budget used up…"), not to a negative headline. And the week can never
    // offer more than the pool still holds.
    return shapeWeekly({
        left: noAllowance ? 0 : Math.min(allowed - spent, poolLeft),
        spent,
        noAllowance,
        daysLeft: win.daysLeft,
        weekDays: elapsed + win.daysLeft,
        endsAtPayday: win.endsAtPayday,
        poolLeft,
        cycleDaysAfter: opts.rolling ? null : win.cycleDaysAfter,
    });
}

/** Everything derived from the primitives, so building and adding a spend agree. */
function shapeWeekly(p: {
    left: number; spent: number; noAllowance: boolean; daysLeft: number; weekDays?: number; endsAtPayday: boolean;
    poolLeft: number; cycleDaysAfter: number | null;
}): WeeklySafeToSpend {
    const left = Math.abs(p.left) < PENNY ? 0 : p.left;
    const total = p.noAllowance ? 0 : Math.max(0, left + p.spent);
    const progress = left <= 0 || total <= 0 ? 0 : Math.min(1, left / total);
    const perDay = left > 0 ? left / Math.max(1, p.daysLeft) : 0;

    // Over: nothing more is spent this week, so the pool that is left is spread over
    // the cycle days after it, and next week is the first (up to) 7 of them.
    const after = p.cycleDaysAfter;
    const nextWeek = left < 0 && !p.noAllowance && after != null && after > 0
        ? (p.poolLeft / after) * Math.min(WEEK_LENGTH_DAYS, after)
        : null;

    return {
        left,
        spent: p.spent,
        total,
        progress,
        daysLeft: p.daysLeft,
        ...(p.weekDays != null ? { weekDays: p.weekDays } : {}),
        endsAtPayday: p.endsAtPayday,
        perDay,
        nextWeek,
        noAllowance: p.noAllowance,
        poolLeft: p.poolLeft,
        cycleDaysAfter: p.cycleDaysAfter,
    };
}

/**
 * What an on-pace week would have left right now: the allowance's share of the days
 * still to come (total × days left ÷ days in the week). The ring's COLOUR compares `left`
 * with this, not with the whole allowance, so a user spending evenly stays calm all week
 * (audit 2026-10-28: judged against the whole week, an on-pace Saturday read amber every
 * week). On the week's first day the two are the same, and the pace base is never above
 * the total, so the colour can only be calmer than before, never harsher. The ring's FILL
 * still drains against the whole allowance.
 */
export function weekPaceBase(week: Pick<WeeklySafeToSpend, 'total' | 'daysLeft' | 'weekDays'>): number {
    const span = Number(week.weekDays);
    if (!Number.isFinite(span) || span <= 0) return week.total;
    return week.total * Math.min(1, Math.max(1, week.daysLeft) / span);
}

/** The shortest week the Monday line speaks about. */
const MIN_LAST_WEEK_DAYS = 4;

/** How last week ended, said once on the first day of the next one. */
export interface LastWeekResult {
    status: 'kept' | 'over';
    /** How much was kept, or how far over it went: always positive. */
    amount: number;
}

/**
 * The Monday line (audit 2026-10-28 P1): on the first day of a Monday–Sunday week, how the
 * week before ended. `lastWeek` is the engine's weekly figure at the last instant of
 * yesterday (lib/safeToSpendTrend.ts deriveYesterday), so its `left` is that week's whole
 * allowance less everything spent against it. What was kept is not lost: it stays in the
 * pool and is spread over the rest of the cycle, which is why this week can be higher.
 *
 * null when today is not the first day of a week, when last week ended at payday (a new
 * cycle starts afresh, so nothing carries), when it had no allowance, and when it ended
 * within one unit of the currency either way (nothing worth saying).
 */
export function lastWeekResult(
    thisWeek: Pick<WeeklySafeToSpend, 'daysLeft' | 'weekDays'> | null | undefined,
    lastWeek: Pick<WeeklySafeToSpend, 'left' | 'daysLeft' | 'endsAtPayday' | 'noAllowance' | 'weekDays'> | null | undefined,
): LastWeekResult | null {
    if (!thisWeek || !lastWeek || lastWeek.noAllowance) return null;
    if (thisWeek.weekDays == null || thisWeek.weekDays !== thisWeek.daysLeft) return null;
    if (lastWeek.endsAtPayday || lastWeek.daysLeft !== 1) return null;
    // A stub of a week (a cycle that began on Saturday or Sunday) is not what anyone
    // means by "last week": say nothing unless it covered at least four days.
    if (lastWeek.weekDays != null && lastWeek.weekDays < MIN_LAST_WEEK_DAYS) return null;
    const left = Number(lastWeek.left);
    if (!Number.isFinite(left)) return null;
    if (left >= 1) return { status: 'kept', amount: left };
    if (left <= -1) return { status: 'over', amount: -left };
    return null;
}

/**
 * The same week after `amount` more is spent today (an expense queued offline, not
 * yet on the server). Left falls and spent rises by the same amount, so the total,
 * and with it the ring's scale, does not move: the ring only drains.
 */
export function addWeeklySpend(week: WeeklySafeToSpend, amount: number): WeeklySafeToSpend {
    const extra = Number(amount);
    if (!Number.isFinite(extra) || extra <= 0 || week.noAllowance) return week;
    return shapeWeekly({
        ...week,
        left: week.left - extra,
        spent: week.spent + extra,
        poolLeft: Math.max(0, week.poolLeft - extra),
    });
}

/**
 * The week as the AI sees it (Atlas, Solon, the Whisper card): plain numbers in the home
 * currency, so each surface formats them itself. null when there is no allowance at all
 * (the daily zero reasons already say why), never a fake £0.
 */
export interface WeeklyAiFigures {
    /** What is left this week, never negative: how far over is `over`. */
    left: number;
    /** The week's allowance ("of £X"). */
    allowance: number;
    /** What has gone against it so far. */
    spent: number;
    daysLeft: number;
    /** left ÷ days left (0 when nothing is left). */
    averagePerDay: number;
    ends: 'sunday' | 'payday';
    status: 'left' | 'nothing_left' | 'over';
    /** How far over the week the user is (> 0 only when status is 'over'). */
    over: number;
    /** Where next week starts, once over and the cycle continues. */
    nextWeekStartsAt: number | null;
}

export function weeklyAiFigures(week: WeeklySafeToSpend | null | undefined): WeeklyAiFigures | null {
    if (!week || week.noAllowance || !Number.isFinite(week.left)) return null;
    return {
        left: Math.max(0, week.left),
        allowance: week.total,
        spent: week.spent,
        daysLeft: week.daysLeft,
        averagePerDay: week.perDay,
        ends: week.endsAtPayday ? 'payday' : 'sunday',
        status: week.left < 0 ? 'over' : week.left === 0 ? 'nothing_left' : 'left',
        over: week.left < 0 ? -week.left : 0,
        nextWeekStartsAt: week.left < 0 ? week.nextWeek : null,
    };
}

/** The week in one plain sentence fragment for a model's context text (not for display). */
export function weeklyAiLine(week: WeeklyAiFigures, money: (amount: number) => string): string {
    const until = week.ends === 'payday' ? 'payday' : 'Sunday';
    if (week.status === 'over') {
        const next = week.nextWeekStartsAt != null ? `; next week starts at ${money(week.nextWeekStartsAt)}` : '';
        return `${money(week.over)} OVER this week's ${money(week.allowance)} allowance${next}`;
    }
    if (week.status === 'nothing_left') return `nothing left of this week's ${money(week.allowance)} allowance`;
    const tail = week.daysLeft > 1
        ? `, about ${money(week.averagePerDay)} a day until ${until}`
        : `, and today is the last day ${week.ends === 'payday' ? 'before payday' : 'of the week'}`;
    return `${money(week.left)} left of this week's ${money(week.allowance)} allowance${tail}`;
}

/**
 * The week the home hero headlines, as the Atlas model payload carries it (lib/gemini_v2.ts).
 * Amounts are formatted like every other money field; `status` says in words whether anything
 * is left, so the model never has to infer "over" from a number. Left OUT when unknown
 * (null / no allowance), never a fake £0.
 */
export function weeklyPayload(week: WeeklyAiFigures | null | undefined, currencySymbol: string, decimals: number): Record<string, unknown> {
    if (!week) return {};
    const money = (n: number) => `${currencySymbol}${Math.max(0, n).toFixed(decimals)}`;
    return {
        safe_to_spend_week: {
            left: money(week.left),
            of: money(week.allowance),
            spent: money(week.spent),
            status: week.status,
            days_left: week.daysLeft,
            ends: week.ends === 'payday' ? 'payday' : 'Sunday',
            ...(week.status === 'left' && week.daysLeft > 1 ? { average_per_day: money(week.averagePerDay) } : {}),
            ...(week.status === 'over' ? { over_by: money(week.over) } : {}),
            ...(week.status === 'over' && week.nextWeekStartsAt != null ? { next_week_starts_at: money(week.nextWeekStartsAt) } : {}),
        },
    };
}

/**
 * A current account's page in weekly mode (owner request 2026-10-06: every account
 * page says the week, with its allowance, exactly the way the budget page does).
 *
 * The account's pool is its balance: the same money the page used to spread evenly
 * over the days left (lib/accountPagerPages.ts accountPageFigure). It goes through
 * buildWeeklyFigure, the budget week's own maths, with the account's own spend:
 *
 *     pool at the start of today = balance + spent from it today
 *     rate      = (that pool + spent from it earlier this week) ÷ (days left + days of the week gone)
 *     allowance = rate × days in the week          ← "of £X/week", fixed for the week
 *     left      = allowance − spent from it this week
 *
 * So an account that spends nothing reads its whole share of the week, and one that
 * has spent sees the same draining ring, "Over this week" and "Next week starts at"
 * as the budget page. All in the ACCOUNT's own currency.
 *
 * The spend comes from the dashboard (hooks/useDashboardData.ts: the account's
 * countable spending since the week began). A page cached before it existed has none:
 * its week is then simply its share of the balance, of that same share.
 *
 * null for anything that is not money spread over days: a card's credit, a savings
 * balance, an overdrawn account (its page shows the real signed balance), the budget
 * page, or a page cached before spreadDays existed.
 */
export interface AccountWeekPage {
    kind?: string;
    accountType?: string;
    amount: number;
    balanceMajor?: number;
    isNegativeBalance?: boolean;
    spreadDays?: number;
    /** The account's countable spend this week before today, today, and how many days of the week are gone. */
    weekSpentBefore?: number;
    weekSpentToday?: number;
    weekElapsed?: number;
}

/**
 * A plan account's week (the onboarding plan, hooks/usePlanWeek.ts) on the budget week's
 * own maths, so the onboarding reveal, Home and the budget hero all say the week.
 *
 * The plan spreads `left` (the wallet less protected money and counted bills, after
 * today's spend) evenly over `days` (today up to the day before payday). Its week is
 * Monday to Sunday, cut at payday, and starts no earlier than the day the plan was
 * saved, so a plan made on a Wednesday has a five-day first week, not two days it never had:
 *
 *     pool at the start of today = left + spent today
 *     rate      = (that pool + spent earlier this week) ÷ (days + days of the week gone)
 *     allowance = rate × days in the week
 *     left      = allowance − spent this week
 *
 * The week's spend is the wallet's since Monday (useDashboardData `mainWeekSpend`). A plan
 * saved mid-week on an account that already logged spend that week counts it too; a new
 * account has none.
 *
 * null when there is nothing to spread (no plan figure, a shortfall) or the week's spend
 * was not read (a dashboard snapshot cached before it existed): Home keeps the daily figure.
 */
export function planWeekFigure(opts: {
    left: number | null | undefined;
    days: number | null | undefined;
    /** When the plan was saved (ISO): its first week starts that day. */
    savedAt?: string | null;
    now: Date;
    /** The wallet's countable spend since Monday: before today, and today. */
    weekSpend: { before: number; today: number } | null | undefined;
}): WeeklySafeToSpend | null {
    if (opts.left == null || !opts.weekSpend) return null;
    const left = Number(opts.left);
    const days = Math.round(Number(opts.days));
    if (!Number.isFinite(left) || left < 0 || !Number.isFinite(days) || days < 1) return null;
    const today = startOfLocalDay(opts.now);
    const saved = opts.savedAt ? new Date(opts.savedAt) : null;
    const savedDay = saved && Number.isFinite(saved.getTime()) ? startOfLocalDay(saved) : null;
    const win = weekWindow(opts.now, {
        // Before Monday (or unknown) leaves the week starting on Monday.
        cycleStart: savedDay && savedDay <= today ? savedDay : new Date(0),
        nextPayday: new Date(today.getFullYear(), today.getMonth(), today.getDate() + days),
        daysRemaining: days,
    });
    const spentToday = Math.max(0, Number(opts.weekSpend.today) || 0);
    return buildWeeklyFigure({
        poolNow: left + spentToday,
        spreadDays: days,
        elapsed: weekDaysElapsed(win.weekStart, opts.now),
        todaySpending: spentToday,
        spentBeforeToday: Math.max(0, Number(opts.weekSpend.before) || 0),
        window: win,
    });
}

export function accountWeekFigure(
    page: AccountWeekPage,
    week: Pick<WeeklySafeToSpend, 'daysLeft' | 'endsAtPayday' | 'cycleDaysAfter'>,
): WeeklySafeToSpend | null {
    if (page.kind !== 'account' || page.isNegativeBalance) return null;
    if (page.accountType === 'CREDIT_CARD' || page.accountType === 'SAVINGS') return null;
    const spread = Math.round(Number(page.spreadDays));
    if (!Number.isFinite(spread) || spread < 1) return null;
    const daysLeft = Math.max(1, Math.min(Math.round(week.daysLeft) || 1, spread));
    const balance = Number.isFinite(Number(page.balanceMajor))
        ? Number(page.balanceMajor)
        : (Number(page.amount) || 0) * spread;
    const today = Math.max(0, Number(page.weekSpentToday) || 0);
    // Stretch mode has no pay cycle (cycleDaysAfter null): its horizon rolls.
    const rolling = week.cycleDaysAfter == null;
    return buildWeeklyFigure({
        poolNow: Math.max(0, balance) + today,
        spreadDays: spread,
        rolling,
        elapsed: Math.max(0, Number(page.weekElapsed) || 0),
        todaySpending: today,
        spentBeforeToday: Math.max(0, Number(page.weekSpentBefore) || 0),
        window: { daysLeft, endsAtPayday: week.endsAtPayday, cycleDaysAfter: rolling ? null : Math.max(0, spread - daysLeft) },
    });
}
