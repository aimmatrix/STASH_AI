/**
 * lib/plan/planMath.ts
 *
 * The whole of the student "weekly plan" arithmetic. Pure: no React, no React
 * Native, no storage, no clock unless one is passed in — so the sim, the tests
 * and the screens all agree on the number.
 *
 * Dates are LOCAL CALENDAR DATES (YYYY-MM-DD), never timestamps. `new Date(iso)`
 * on a bare date string parses as UTC midnight, which is the previous day for
 * every negative-offset user and drifts the week count for everyone else; every
 * parse here goes through parseLocalDate (`${iso}T00:00:00`).
 */

import {
    PLAN_TARGET_DAYS,
    type PlanMathInput,
    type PlanPayment,
    type PlanResult,
} from '../../components/onboarding/plan/types';
import { planDate } from '../plannedCashflows';

import { calendarDaysBetweenKeys } from '../../utils/calendarDays';
import { currencyMinorUnitFactor } from '../../constants/Currencies';

function parseLocalDate(iso: string): Date {
    return new Date(`${iso}T00:00:00`);
}

function formatLocalDate(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/** Today as YYYY-MM-DD in the device's own calendar. */
export function todayIso(now: Date = new Date()): string {
    return formatLocalDate(now);
}

/** Calendar-safe date arithmetic: setDate() handles month/year/DST rollover. */
export function addDaysIso(iso: string, n: number): string {
    const d = parseLocalDate(iso);
    d.setDate(d.getDate() + n);
    return formatLocalDate(d);
}

/** Whole calendar days from `a` to `b` (negative when b is before a). */
export function daysBetweenIso(a: string, b: string): number {
    return calendarDaysBetweenKeys(a, b);
}

/** "5 October" — day and month, no year, no leading zero. */
export function formatDayMonth(iso: string, locale = 'en-GB'): string {
    return formatDate(iso, locale, { day: 'numeric', month: 'long' });
}

/** "Friday 30 October" — the weekday first, still no year. */
export function formatWeekdayDayMonth(iso: string, locale = 'en-GB'): string {
    return formatDate(iso, locale, { weekday: 'long', day: 'numeric', month: 'long' });
}

function formatDate(iso: string, locale: string, options: Intl.DateTimeFormatOptions): string {
    const d = parseLocalDate(iso);
    if (Number.isNaN(d.getTime())) return iso;
    try {
        return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, options).format(d);
    } catch {
        return iso;
    }
}

/** "4 weeks" when the period divides evenly, otherwise "26 days". */
export function periodLabel(result: PlanResult): string {
    if (result.days > 0 && result.days % 7 === 0) {
        const weeks = result.days / 7;
        return `${weeks} ${weeks === 1 ? 'week' : 'weeks'}`;
    }
    return `${result.days} ${result.days === 1 ? 'day' : 'days'}`;
}

/** The "I'm not sure" answer: today + 28 days. */
export function targetEndDate(today: string): string {
    return addDaysIso(today, PLAN_TARGET_DAYS);
}

function isInPeriod(due: string, endDate: string): boolean {
    return due <= endDate; // Unpaid overdue commitments remain reserved.
}

/** Spendable amount for the next seven days, or the shorter remaining period.
 * Use integer pennies and round DOWN; a weekly equivalent must never offer
 * money beyond the plan's end or beyond the cash left after commitments. */
export function planSpendingAmount(available: number, days: number): number {
    if (!Number.isFinite(available) || !Number.isFinite(days) || days <= 0) return 0;
    return Math.floor(Math.max(0, Math.round(available * 100)) * Math.min(7, days) / (days * 100));
}

export function computePlan(input: PlanMathInput): PlanResult {
    const { today, balance, endDate, payments, paymentsMode } = input;
    // The currency's minor unit (OMR keeps its baisa). Without a code every
    // amount stays in pennies, exactly as before.
    const minor = currencyMinorUnitFactor(input.currencyCode ?? '');

    // A same-day or past end date would divide by zero (or go negative); one
    // day is the smallest honest period and keeps `weekly` finite.
    const rawDays = daysBetweenIso(today, endDate);
    const days = Number.isFinite(rawDays) ? Math.max(1, rawDays) : 1;
    const weeks = days / 7;

    const validPayment = (p: PlanPayment) => !!planDate(p.due) && Number.isFinite(p.amount) && p.amount >= 0;
    const invalidInputs = !planDate(today) || !planDate(endDate) ||
        !Number.isFinite(input.protectedAmount ?? 0) || (input.protectedAmount ?? 0) < 0 ||
        (paymentsMode === 'added' && payments.some(p => !validPayment(p)));
    const paymentsInPeriod: PlanPayment[] = payments.filter(validPayment)
        .filter((p) => isInPeriod(p.due, endDate))
        .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));

    const dueMinor = paymentsInPeriod.reduce((sum, p) => sum + Math.round(p.amount * minor), 0);
    const dueInPeriod = dueMinor / minor;

    // 'none' and 'later' both subtract nothing; only 'later' has to SAY so.
    const dueCounted = paymentsMode === 'added' && paymentsInPeriod.length > 0 ? dueInPeriod : 0;
    const beforeBills = paymentsMode === 'later';
    const nextPayment = dueCounted > 0 ? paymentsInPeriod[0] : null;

    if (balance === null || !Number.isFinite(balance) || invalidInputs) {
        return {
            kind: 'missing',
            days,
            weeks,
            paymentsInPeriod,
            dueInPeriod,
            dueCounted,
            beforeBills,
            left: null,
            weekly: null,
            daily: null,
            shortBy: 0,
            nextPayment,
        };
    }

    const askedMinor = Math.round(Math.max(0, input.protectedAmount ?? 0) * minor);
    const afterBillsMinor = Math.round(balance * minor) - Math.round(dueCounted * minor);
    // Shrink-to-fit (Home): the kept-aside money takes only what the bills leave.
    const protectedMinor = input.shrinkProtected ? Math.min(askedMinor, Math.max(0, afterBillsMinor)) : askedMinor;
    const leftMinor = afterBillsMinor - protectedMinor;
    const left = leftMinor / minor;
    const protectedCovered = protectedMinor / minor;

    if (left < 0) {
        return {
            kind: 'shortfall',
            days,
            weeks,
            paymentsInPeriod,
            dueInPeriod,
            dueCounted,
            beforeBills,
            left,
            protectedCovered,
            weekly: null,
            daily: null,
            shortBy: -left,
            nextPayment,
        };
    }

    return {
        kind: 'estimate',
        days,
        weeks,
        paymentsInPeriod,
        dueInPeriod,
        dueCounted,
        beforeBills,
        left,
        protectedCovered,
        // floor, never round: a rounded-up weekly number runs the student out
        // of money before the date they told us about.
        weekly: planSpendingAmount(left, days),
        // Same rule, over the same days as the Home plan card, to the hundredth:
        // every money label shows two decimals, so a 3-decimal currency's daily
        // is floored there too and is never shown rounded up. (Identical to the
        // old penny rule for every 2-decimal currency.)
        daily: Math.floor((leftMinor * 100) / (minor * days)) / 100,
        shortBy: 0,
        nextPayment,
    };
}
