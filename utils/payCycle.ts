import { isIrregularFrequency, toAppPayFrequency } from './paydayLogic';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface PaydayProfile {
    next_payday?: string | Date | null;
    pay_day?: number | string | null;
    working_days_only?: boolean | null;
    pay_frequency?: string | null;
}

/** Which cycle math produced this window. 'monthly' also covers the synthetic
 *  calendar-month cycle used for irregular users and the legacy fallback for
 *  weekly/biweekly users with no next_payday anchor — consumers prorating a
 *  monthly budget must key off THIS, never off pay_frequency alone. */
export type PayCadence = 'monthly' | 'weekly' | 'biweekly';

export interface PayCycle {
    cycleStart: Date;
    nextPayday: Date;
    daysRemaining: number;
    cadence: PayCadence;
}

function startOfLocalDay(value: Date): Date {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function parseDateOnly(value: string | Date | null | undefined): Date | null {
    if (!value) return null;
    if (value instanceof Date) return startOfLocalDay(value);

    const dateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (dateOnly) {
        const [, year, month, day] = dateOnly;
        return new Date(Number(year), Number(month) - 1, Number(day));
    }

    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : startOfLocalDay(parsed);
}

function normalizePayDay(value: PaydayProfile['pay_day']): number | null {
    const day = Number(value);
    if (!Number.isFinite(day)) return null;
    return Math.min(31, Math.max(1, Math.floor(day)));
}

function lastDayOfMonth(year: number, month: number): number {
    return new Date(year, month + 1, 0).getDate();
}

function moveToNextWorkingDay(date: Date): Date {
    const result = new Date(date);
    while (result.getDay() === 0 || result.getDay() === 6) {
        result.setDate(result.getDate() + 1);
    }
    return result;
}

function paydayForMonth(year: number, month: number, payDay: number, workingDaysOnly: boolean): Date {
    const intended = new Date(year, month, Math.min(payDay, lastDayOfMonth(year, month)));
    return workingDaysOnly ? moveToNextWorkingDay(intended) : intended;
}

function addMonths(year: number, month: number, offset: number): { year: number; month: number } {
    const date = new Date(year, month + offset, 1);
    return { year: date.getFullYear(), month: date.getMonth() };
}

export function daysUntilPayday(fromDate: Date, nextPayday: Date): number {
    const from = startOfLocalDay(fromDate);
    const payday = startOfLocalDay(nextPayday);
    return Math.max(1, Math.ceil((payday.getTime() - from.getTime()) / MS_PER_DAY));
}

// Default monthly payday assumed when the user has not configured one.
// Matches the default in app/(tabs)/profile.tsx (25) and is the most common
// UK monthly payday. The previous fallback (1st-of-next-month) caused
// safe-to-spend to collapse to `monthlyBudget / 1` on the last day of every
// month — see the regression tests in __tests__/payCycle.test.ts.
const DEFAULT_MONTHLY_PAY_DAY = 25;

export function getPayCycle(profile: PaydayProfile | null | undefined, now = new Date()): PayCycle {
    const today = startOfLocalDay(now);

    // Irregular users have no scheduled payday. Use a synthetic calendar-month
    // cycle (1st → 1st of next month) so daily safe-to-spend math still works
    // for those who provide a monthly estimate. Stretch-mode users (no estimate)
    // bypass cycle math entirely at the call site.
    if (isIrregularFrequency(profile?.pay_frequency)) {
        const cycleStart = new Date(today.getFullYear(), today.getMonth(), 1);
        const nextPayday = new Date(today.getFullYear(), today.getMonth() + 1, 1);
        return {
            cycleStart,
            nextPayday,
            daysRemaining: daysUntilPayday(today, nextPayday),
            cadence: 'monthly',
        };
    }

    // Weekly / bi-weekly users cycle on a 7/14-day cadence anchored on their
    // next_payday date (captured as a real date at onboarding). A stale anchor
    // rolls forward in whole steps so the weekday cadence is preserved. No
    // anchor (legacy rows saved before this existed) falls through to the
    // monthly day-of-month math below — the pre-2026-07 behaviour.
    const appFrequency = toAppPayFrequency(profile?.pay_frequency);
    if (appFrequency === 'weekly' || appFrequency === 'biweekly') {
        const anchor = parseDateOnly(profile?.next_payday);
        if (anchor) {
            const stepDays = appFrequency === 'weekly' ? 7 : 14;
            let next = anchor;
            // <= : payday IS the first day of the NEW cycle. Leaving
            // next === today in place kept the user in the dying cycle with
            // daysRemaining=1 all payday (the audit-F10 "payday collapse").
            while (next <= today) {
                next = new Date(next.getFullYear(), next.getMonth(), next.getDate() + stepDays);
            }
            // Shift only the DISPLAYED payday off weekends; the cadence keeps
            // rolling from the unshifted anchor so it can never creep forward.
            const nextPayday = profile?.working_days_only === true ? moveToNextWorkingDay(next) : next;
            // Previous payday starts the cycle. Clamp to today so an anchor set
            // more than one step ahead still keeps today inside the window.
            let cycleStart = new Date(next.getFullYear(), next.getMonth(), next.getDate() - stepDays);
            if (cycleStart > today) cycleStart = today;
            return {
                cycleStart,
                nextPayday,
                daysRemaining: daysUntilPayday(today, nextPayday),
                cadence: appFrequency,
            };
        }
    }

    const configuredNextPayday = parseDateOnly(profile?.next_payday);
    const configuredPayDay = normalizePayDay(profile?.pay_day);
    const workingDaysOnly = profile?.working_days_only === true;

    const payDay = configuredPayDay ?? configuredNextPayday?.getDate() ?? DEFAULT_MONTHLY_PAY_DAY;
    let nextPayday = configuredNextPayday;

    // <= : when today IS payday, a new cycle starts today — nextPayday rolls to
    // the following month and cycleStart resolves to today's payday below.
    // Keeping nextPayday === today left the user in the old cycle with
    // daysRemaining=1, so safe-to-spend collapsed to the whole remaining
    // budget in one day every payday (audit F10).
    if (!nextPayday || nextPayday <= today) {
        nextPayday = paydayForMonth(today.getFullYear(), today.getMonth(), payDay, workingDaysOnly);
        while (nextPayday <= today) {
            const next = addMonths(nextPayday.getFullYear(), nextPayday.getMonth(), 1);
            nextPayday = paydayForMonth(next.year, next.month, payDay, workingDaysOnly);
        }
    }

    const previous = addMonths(nextPayday.getFullYear(), nextPayday.getMonth(), -1);
    let cycleStart = paydayForMonth(previous.year, previous.month, payDay, workingDaysOnly);

    if (cycleStart >= nextPayday) {
        const fallback = addMonths(previous.year, previous.month, -1);
        cycleStart = paydayForMonth(fallback.year, fallback.month, payDay, workingDaysOnly);
    }

    return {
        cycleStart,
        nextPayday,
        daysRemaining: daysUntilPayday(today, nextPayday),
        cadence: 'monthly',
    };
}

/**
 * The share of a MONTHLY budget that one pay cycle of the given cadence
 * spreads. Divisors mirror utils/paydayLogic.getNormalizedMonthly's
 * multipliers (weekly ×4.333, biweekly ×2.166) so income normalization and
 * budget proration can never disagree. Key off `PayCycle.cadence` — NOT
 * pay_frequency — so a weekly user with no next_payday anchor (legacy
 * monthly-fallback cycle) keeps the full monthly figure their month-long
 * window needs.
 */
export function cycleBudgetFromMonthly(monthlyBudget: number, cadence: PayCadence): number {
    if (cadence === 'weekly') return monthlyBudget / 4.333;
    if (cadence === 'biweekly') return monthlyBudget / 2.166;
    return monthlyBudget;
}

/**
 * Today's FULL daily allowance, before subtracting anything spent today:
 * what's left of the budget (excluding today's spending, minus any committed
 * upcoming bills still due this cycle) spread across the remaining days of the
 * pay cycle. This is the denominator the safe-to-spend ring drains against —
 * NOT monthlyBudget / days, which ignores everything already spent earlier in
 * the cycle.
 *
 * `upcomingBills` is the sum of known committed charges (subscriptions/BNPL)
 * due between today and the next payday. They are reserved OFF the top before
 * spreading, so the daily figure never offers money that a bill will claim
 * later in the cycle. Defaults to 0 (legacy behaviour).
 */
export function calculateDailyAllowance(
    monthlyBudget: number,
    totalSpentInCycle: number,
    todaySpending: number,
    daysRemaining: number,
    upcomingBills = 0,
): number {
    const spentBeforeToday = Math.max(0, totalSpentInCycle - todaySpending);
    const remainingBeforeToday = monthlyBudget - spentBeforeToday - Math.max(0, upcomingBills);

    if (remainingBeforeToday <= 0) return 0;

    return remainingBeforeToday / Math.max(1, daysRemaining);
}

export function calculateDailySafeToSpend(
    monthlyBudget: number,
    totalSpentInCycle: number,
    todaySpending: number,
    daysRemaining: number,
    upcomingBills = 0,
): number {
    const dailyAllowance = calculateDailyAllowance(monthlyBudget, totalSpentInCycle, todaySpending, daysRemaining, upcomingBills);
    if (dailyAllowance <= 0) return 0;
    return Math.max(0, dailyAllowance - todaySpending);
}
