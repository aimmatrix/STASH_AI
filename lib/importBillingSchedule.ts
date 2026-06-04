/**
 * lib/importBillingSchedule.ts
 *
 * Shared date helpers used by the bank-statement import flow to compute
 * accurate next-billing dates. Lives in lib/ so the logic is pure and
 * unit-testable without pulling React Native into the test environment.
 *
 * Behaviour (the contract the import flow relies on):
 *   - Every detected subscription is anchored to its REAL day-of-month — the
 *     day the merchant actually charges — derived from the statement.
 *   - The next billing date is the NEXT occurrence of that charge day relative
 *     to TODAY. If the charge day has not yet passed this period it stays in
 *     this period; if it has already passed it rolls to the next period. So on
 *     June 4th a subscription billed on the 7th lands on June 7th, while one
 *     billed on the 1st lands on July 1st.
 *   - The returned date is ALWAYS in the future (> start of today) and ALWAYS
 *     non-null — subscriptions.next_billing_date is NOT NULL in the DB.
 *
 * Bug history: imports used to land every row on the 1st of next month, then
 * (after bug-101) on "last charge + exactly one cycle" — which could be a date
 * already in the past for a stale statement. This module now rolls forward to
 * the next FUTURE occurrence, mirroring lib/subscriptionDetector.getNextBillingDate.
 */

export type SubscriptionCycle = 'weekly' | 'biweekly' | 'monthly' | 'yearly';

export interface ImportSubscriptionInput {
    name: string;
    amount: number;
    frequency?: string | null;
    /** YYYY-MM-DD of the most recent observed statement entry. */
    last_transaction_date?: string | null;
    /** YYYY-MM-DD of the projected next charge (rolled forward by one cycle). */
    next_due_date?: string | null;
    /**
     * Explicit day-of-month the merchant charges on, when the server can supply
     * it directly. Preferred over deriving it from a date string because it
     * survives the PDF-only path where the date hints can both be null.
     */
    billing_day?: number | null;
}

export interface BillingSchedule {
    /** YYYY-MM-DD — what to write to subscriptions.next_billing_date. */
    nextBillingDate: string;
    /** Day of month for subscriptions.billing_day — the REAL charge day. */
    billingDay: number;
    /**
     * True when this period's charge day has already passed (so nextBillingDate
     * was rolled into the next period). Drives the "this charge already went
     * out — is it in your history? include it?" prompt in the import review.
     */
    alreadyPassedThisPeriod: boolean;
    /**
     * YYYY-MM-DD of the most recent charge that already passed this period, or
     * null when nothing has passed. This is the date to log if the user wants
     * the already-occurred charge reflected in their account history.
     */
    lastOccurrenceDate: string | null;
}

/**
 * Format a Date as YYYY-MM-DD using LOCAL components, not UTC. Bank statements
 * are anchored to the user's locale; toISOString().split('T')[0] can drift
 * the day across a date-line boundary.
 */
export function formatLocalDate(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/** Midnight (local) of the given date — strips the time component. */
function startOfDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Last day-of-month for the given year/month (month is 0-based). */
function lastDayOfMonth(year: number, month: number): number {
    return new Date(year, month + 1, 0).getDate();
}

/**
 * Roll a date forward by one cycle, preserving the day-of-month for
 * monthly / yearly (clamped to the target month's length so Jan 31 → Feb 28).
 * Mirrors the helper in the analyze-bank-statement edge function so the client
 * and server agree on what "next due" means.
 */
export function rollForwardByCycle(from: Date, cycle: SubscriptionCycle): Date {
    const next = new Date(from);
    if (cycle === 'weekly') {
        next.setDate(next.getDate() + 7);
        return next;
    }
    if (cycle === 'biweekly') {
        next.setDate(next.getDate() + 14);
        return next;
    }
    if (cycle === 'yearly') {
        const desiredDay = from.getDate();
        const targetMonth = from.getMonth();
        const targetYear = from.getFullYear() + 1;
        const lastDay = lastDayOfMonth(targetYear, targetMonth);
        next.setFullYear(targetYear, targetMonth, Math.min(desiredDay, lastDay));
        return next;
    }
    // Monthly
    const desiredDay = from.getDate();
    const targetMonth = (from.getMonth() + 1) % 12;
    const targetYear = from.getMonth() === 11 ? from.getFullYear() + 1 : from.getFullYear();
    const lastDay = lastDayOfMonth(targetYear, targetMonth);
    next.setFullYear(targetYear, targetMonth, Math.min(desiredDay, lastDay));
    return next;
}

/**
 * Place `dayOfMonth` inside the given year/month, clamped to the month's length
 * (e.g. day 31 in a 30-day month → 30, in February → 28/29). The canonical
 * billing day is kept separately; only the placed Date is clamped.
 */
function placeInMonth(dayOfMonth: number, year: number, month: number): Date {
    const day = Math.min(Math.max(1, Math.round(dayOfMonth)), lastDayOfMonth(year, month));
    return new Date(year, month, day);
}

function parseLocalDate(value?: string | null): Date | null {
    if (!value) return null;
    const parsed = new Date(`${value}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function cycleFromFrequency(frequency?: string | null): SubscriptionCycle {
    return frequency === 'yearly' || frequency === 'annual' ? 'yearly'
        : frequency === 'weekly' ? 'weekly'
        : frequency === 'biweekly' ? 'biweekly'
        : 'monthly';
}

/** The fallback used when no real charge day can be recovered: push one cycle
 *  out from `now`. Never lands everything on the 1st. */
function fallbackSchedule(cycle: SubscriptionCycle, now: Date): BillingSchedule {
    const rolled = rollForwardByCycle(now, cycle);
    return {
        nextBillingDate: formatLocalDate(rolled),
        billingDay: rolled.getDate(),
        alreadyPassedThisPeriod: false,
        lastOccurrenceDate: null,
    };
}

/**
 * Resolve the next billing schedule for a detected subscription, relative to
 * `now`. The result is always the NEXT occurrence of the merchant's real charge
 * day: if this period's charge day has not yet passed it stays in this period,
 * otherwise it rolls to the next period (and `alreadyPassedThisPeriod` is set so
 * the UI can ask whether the just-passed charge is already in history).
 *
 * Anchoring order for the real charge day:
 *   1. a real statement charge date — last_transaction_date, else next_due_date
 *   2. an explicit billing_day supplied by the server
 *   3. neither → last-resort: push one cycle out from `now`
 *
 * Always returns a non-null `nextBillingDate` in the future (subscriptions
 * .next_billing_date is NOT NULL). `now` is injectable for deterministic tests.
 */
export function resolveBillingSchedule(
    sub: ImportSubscriptionInput,
    now: Date = new Date(),
): BillingSchedule {
    const cycle = cycleFromFrequency(sub.frequency);
    const today = startOfDay(now);
    const anchorDate = parseLocalDate(sub.last_transaction_date) ?? parseLocalDate(sub.next_due_date);

    // Weekly / biweekly: roll the real anchor date forward by whole cycles until
    // it is in the future. Period-passed semantics don't apply to short cycles.
    if (cycle === 'weekly' || cycle === 'biweekly') {
        if (!anchorDate) return fallbackSchedule(cycle, now);
        let cursor = startOfDay(anchorDate);
        let guard = 0;
        while (cursor.getTime() <= today.getTime() && guard < 600) {
            cursor = rollForwardByCycle(cursor, cycle);
            guard += 1;
        }
        return {
            nextBillingDate: formatLocalDate(cursor),
            billingDay: anchorDate.getDate(),
            alreadyPassedThisPeriod: false,
            lastOccurrenceDate: null,
        };
    }

    // Monthly / yearly: anchor on the real charge day (and month, for yearly).
    let billingDay: number;
    let anchorMonth = today.getMonth();
    if (anchorDate) {
        billingDay = anchorDate.getDate();
        anchorMonth = anchorDate.getMonth();
    } else if (sub.billing_day && sub.billing_day >= 1 && sub.billing_day <= 31) {
        // A bare day-of-month carries no month, so it can't place a YEARLY
        // charge — don't fabricate the import month as the anniversary; fall
        // back to one year out from today instead.
        if (cycle === 'yearly') return fallbackSchedule(cycle, now);
        billingDay = Math.round(sub.billing_day);
    } else {
        return fallbackSchedule(cycle, now);
    }

    if (cycle === 'yearly') {
        const thisYear = placeInMonth(billingDay, today.getFullYear(), anchorMonth);
        if (thisYear.getTime() <= today.getTime()) {
            const nextYear = placeInMonth(billingDay, today.getFullYear() + 1, anchorMonth);
            return {
                nextBillingDate: formatLocalDate(nextYear),
                billingDay,
                alreadyPassedThisPeriod: true,
                lastOccurrenceDate: formatLocalDate(thisYear),
            };
        }
        return {
            nextBillingDate: formatLocalDate(thisYear),
            billingDay,
            alreadyPassedThisPeriod: false,
            lastOccurrenceDate: null,
        };
    }

    // Monthly
    const thisMonth = placeInMonth(billingDay, today.getFullYear(), today.getMonth());
    if (thisMonth.getTime() <= today.getTime()) {
        // This month's charge day already passed → next month.
        const nm = today.getMonth() === 11 ? 0 : today.getMonth() + 1;
        const ny = today.getMonth() === 11 ? today.getFullYear() + 1 : today.getFullYear();
        const nextMonth = placeInMonth(billingDay, ny, nm);
        return {
            nextBillingDate: formatLocalDate(nextMonth),
            billingDay,
            alreadyPassedThisPeriod: true,
            lastOccurrenceDate: formatLocalDate(thisMonth),
        };
    }
    return {
        nextBillingDate: formatLocalDate(thisMonth),
        billingDay,
        alreadyPassedThisPeriod: false,
        lastOccurrenceDate: null,
    };
}
