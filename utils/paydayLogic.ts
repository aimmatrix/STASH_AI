import * as Calendar from 'expo-calendar';

export type PayFrequency = 'weekly' | 'biweekly' | 'monthly' | 'ondemand';
export type DbPayFrequency = 'weekly' | 'bi_weekly' | 'monthly' | 'irregular' | 'other';

export function toAppPayFrequency(value: string | null | undefined): PayFrequency {
    const normalized = (value || 'monthly').toLowerCase().replace(/[\s-]+/g, '_');

    switch (normalized) {
        case 'weekly':
            return 'weekly';
        case 'biweekly':
        case 'bi_weekly':
            return 'biweekly';
        case 'ondemand':
        case 'on_demand':
        case 'irregular':
        case 'other':
            return 'ondemand';
        case 'monthly':
        default:
            return 'monthly';
    }
}

export function toDbPayFrequency(value: string | null | undefined): DbPayFrequency {
    const normalized = (value || 'monthly').toLowerCase().replace(/[\s-]+/g, '_');

    switch (normalized) {
        case 'weekly':
            return 'weekly';
        case 'biweekly':
        case 'bi_weekly':
            return 'bi_weekly';
        case 'ondemand':
        case 'on_demand':
        case 'irregular':
            return 'irregular';
        case 'other':
            return 'other';
        case 'monthly':
        default:
            return 'monthly';
    }
}

export function getNormalizedMonthly(amount: number, frequency: PayFrequency): number {
    switch (frequency) {
        case 'weekly': return amount * 4.333;
        case 'biweekly': return amount * 2.166;
        case 'monthly': return amount;
        case 'ondemand': return amount;
        default: return amount;
    }
}

// ---- Irregular income detection -------------------------------------------

/** Matches both the app value 'ondemand' and the DB value 'irregular' (case-insensitive). */
export function isIrregularFrequency(freq: string | null | undefined): boolean {
    const f = String(freq ?? '').toLowerCase().trim().replace(/[\s-]+/g, '_');
    return f === 'ondemand' || f === 'on_demand' || f === 'irregular';
}

/** True only when the user has provided a positive monthly_income estimate. */
export function hasIncomeEstimate(profile: { monthly_income?: number | null } | null | undefined): boolean {
    return (profile?.monthly_income ?? 0) > 0;
}

/** True when the user is irregular AND has no estimate — drives stretch-mode UI/math. */
export function shouldUseStretchMode(profile: {
    pay_frequency?: string | null;
    monthly_income?: number | null;
} | null | undefined): boolean {
    return isIrregularFrequency(profile?.pay_frequency) && !hasIncomeEstimate(profile);
}

// ---- Holiday Detection via Device Calendar ----

export async function getHolidayDates(region: string): Promise<Date[]> {
    try {
        const { status } = await Calendar.requestCalendarPermissionsAsync();
        if (status !== 'granted') return [];

        const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
        const holidayCalendars = calendars.filter(c =>
            c.title.toLowerCase().includes('holiday') ||
            c.title.toLowerCase().includes('public') ||
            c.source?.name?.toLowerCase().includes('holiday')
        );

        if (holidayCalendars.length === 0) return [];

        const now = new Date();
        const threeMonthsLater = new Date(now.getFullYear(), now.getMonth() + 3, 0);
        const events = await Calendar.getEventsAsync(
            holidayCalendars.map(c => c.id),
            now,
            threeMonthsLater
        );

        return events.map(e => new Date(e.startDate));
    } catch {
        return [];
    }
}

// ---- Weekend / Holiday Checks ----

export function isWeekend(date: Date): boolean {
    const day = date.getDay();
    return day === 0 || day === 6;
}

export function isHoliday(date: Date, holidays: Date[]): boolean {
    return holidays.some(h =>
        h.getFullYear() === date.getFullYear() &&
        h.getMonth() === date.getMonth() &&
        h.getDate() === date.getDate()
    );
}

export function getNextWorkingDay(date: Date, holidays: Date[]): Date {
    const result = new Date(date);
    while (isWeekend(result) || isHoliday(result, holidays)) {
        result.setDate(result.getDate() + 1);
    }
    return result;
}

// ---- Next Payday Calculation ----

export function calculateNextPayday(payDay: number, workingDaysOnly: boolean, holidays: Date[]): Date {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Walk forward month by month and return the first working-day-adjusted
    // payday that is today or later. Adjusting BEFORE the comparison matters:
    // an intended Saturday payday that has passed can still resolve to a
    // Monday that hasn't — and payday itself should count as "today", not
    // roll over to next month at midnight.
    for (let offset = 0; offset < 24; offset++) {
        const m = today.getMonth() + offset;
        const year = today.getFullYear() + Math.floor(m / 12);
        const payday = getActualPaydayForMonth(payDay, year, m % 12, workingDaysOnly, holidays);
        if (payday.getTime() >= today.getTime()) return payday;
    }
    // Unreachable (next month's payday is always in the future), but keeps TS happy.
    return getActualPaydayForMonth(payDay, today.getFullYear(), today.getMonth() + 1, workingDaysOnly, holidays);
}

// ---- Helpers ----

/** Returns the intended payday date for a given month (before working-day adjustment) */
export function getIntendedPaydayForMonth(payDay: number, year: number, month: number): Date {
    const lastDay = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(payDay, lastDay));
}

/** Returns the actual payday for a given month (after working-day adjustment) */
export function getActualPaydayForMonth(payDay: number, year: number, month: number, workingDaysOnly: boolean, holidays: Date[]): Date {
    const intended = getIntendedPaydayForMonth(payDay, year, month);
    if (workingDaysOnly) {
        return getNextWorkingDay(intended, holidays);
    }
    return intended;
}

/**
 * Parse a date value into a local Date. Date-only strings ('YYYY-MM-DD', as
 * returned by Postgres date columns) parse as UTC midnight via new Date(),
 * which lands on the previous calendar day in timezones behind UTC — build
 * from parts instead so the marked day matches the stored day everywhere.
 */
export function parseLocalDate(value: string): Date {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return new Date(value);
}

/**
 * The next occurrence of a JS weekday (0=Sun … 6=Sat) at local midnight.
 *
 * TODAY counts as the next occurrence when the weekdays match — the same rule
 * the weekly/bi-weekly anchor uses everywhere else (a payday you're standing on
 * must not roll forward a week, or the paycheck is silently skipped).
 */
export function nextDateForWeekday(weekday: number, from: Date = new Date()): Date {
    const base = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    const delta = (((weekday - base.getDay()) % 7) + 7) % 7;
    base.setDate(base.getDate() + delta);
    return base;
}

/** Format a date as YYYY-MM-DD — the key format for calendar day marks. */
export function toDateString(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/** Get ordinal suffix for a number */
export function getOrdinalSuffix(n: number): string {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** Calculate days remaining until a target date */
export function daysUntil(target: Date): number {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const t = new Date(target);
    t.setHours(0, 0, 0, 0);
    return Math.max(0, Math.ceil((t.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
}
