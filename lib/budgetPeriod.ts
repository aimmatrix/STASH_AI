// lib/budgetPeriod.ts
//
// Single source of truth for the "weekly budget" period maths. Pure and free of
// RN/Expo imports so it's jest-testable and shared by the dashboard hook, the
// budget widget, and the edit modal (these used to each inline `monthly / 4`
// and a Sunday-based week, which drifted and reset budgets mid-thought).

/**
 * Annualised monthly→weekly conversion: twelve monthly budgets fund 52 weeks.
 * Dividing by four funds only 48 weeks and overstates the weekly allowance.
 * Saved monthly limits remain unchanged; only their weekly pace is converted.
 */
export const WEEKS_PER_MONTH = 52 / 12;

/** Convert a monthly category limit to its weekly allowance. */
export function weeklyFromMonthly(monthly: number): number {
    if (!Number.isFinite(monthly) || monthly <= 0) return 0;
    return monthly / WEEKS_PER_MONTH;
}

/**
 * Inverse of weeklyFromMonthly for saving a weekly figure as a monthly limit,
 * rounded to pennies: 52/12 is not an integer, so the raw product would store
 * 108.33333333333333 for a £25/wk cap.
 */
export function monthlyFromWeekly(weekly: number): number {
    if (!Number.isFinite(weekly) || weekly <= 0) return 0;
    return Math.round(weekly * WEEKS_PER_MONTH * 100) / 100;
}

export interface WeekWindow {
    /** Local midnight at the start of the week. */
    start: Date;
    /** Local midnight at the start of the NEXT week (exclusive end). */
    end: Date;
    /** Whole days elapsed in the week INCLUDING today (1–7). */
    daysElapsed: number;
    /** Whole days remaining after today (0–6). */
    daysLeft: number;
    /**
     * Fraction of the week elapsed by the end of today (daysElapsed / 7),
     * used to mark "expected spend by now" on a pace bar. 1/7 on the first
     * day, 7/7 on the last.
     */
    dayFraction: number;
}

/**
 * The calendar week containing `now`.
 *
 * @param now           reference instant (defaults to current time)
 * @param weekStartsOn  0=Sun … 6=Sat. Default 1 (Monday) — the app is UK-first
 *                      and most users read a week as Mon–Sun. A Sunday start
 *                      made every bar reset on Sunday with no explanation.
 */
export function getWeekWindow(now: Date = new Date(), weekStartsOn = 1): WeekWindow {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    // How many days back the week-start is from today's weekday.
    const offset = (start.getDay() - weekStartsOn + 7) % 7;
    start.setDate(start.getDate() - offset);

    const end = new Date(start);
    end.setDate(start.getDate() + 7);

    const daysElapsed = offset + 1; // include today
    const daysLeft = 7 - daysElapsed;
    return { start, end, daysElapsed, daysLeft, dayFraction: daysElapsed / 7 };
}

export type BudgetPace = 'under' | 'on' | 'over';

/**
 * Where spending sits relative to where it "should" be this far into the week.
 * `over` = already past the full limit; `on` = past the expected-by-today pace
 * marker (trending to overspend); `under` = comfortably on track.
 */
export function budgetPace(spent: number, limit: number, dayFraction: number): BudgetPace {
    if (limit <= 0) return 'under';
    if (spent > limit) return 'over';
    if (spent > limit * dayFraction) return 'on';
    return 'under';
}
