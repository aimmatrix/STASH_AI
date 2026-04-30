/**
 * lib/importBillingSchedule.ts
 *
 * Shared date helpers used by the bank-statement import flow to compute
 * accurate next-billing dates. Lives in lib/ so the logic is pure and
 * unit-testable without pulling React Native into the test environment.
 *
 * Bug history: every imported subscription used to land on the 1st of next
 * month because the client unconditionally computed
 * `new Date().setMonth(month + 1, 1)` and applied that single value to every
 * row. See bug-101 and the analyze-bank-statement edge function for the
 * server-side counterpart that now returns last_transaction_date /
 * next_due_date instead of null.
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
}

export interface BillingSchedule {
    /** YYYY-MM-DD — what to write to subscriptions.next_billing_date. */
    nextBillingDate: string;
    /** Day of month for subscriptions.billing_day. */
    billingDay: number;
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

/**
 * Roll a date forward by one cycle, preserving the day-of-month for
 * monthly / yearly. Mirrors the helper in the analyze-bank-statement edge
 * function so the client and server agree on what "next due" means.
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
        const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
        next.setFullYear(targetYear, targetMonth, Math.min(desiredDay, lastDay));
        return next;
    }
    // Monthly
    const desiredDay = from.getDate();
    const targetMonth = (from.getMonth() + 1) % 12;
    const targetYear = from.getMonth() === 11 ? from.getFullYear() + 1 : from.getFullYear();
    const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
    next.setFullYear(targetYear, targetMonth, Math.min(desiredDay, lastDay));
    return next;
}

/**
 * Resolve the next billing schedule for a detected subscription. Strict
 * order:
 *
 *   1. server-supplied next_due_date (already rolled forward by edge function)
 *   2. roll last_transaction_date forward by one cycle
 *   3. last-resort fallback — push out by one cycle from `now` (NOT
 *      first-of-next-month; that's the bug we're fixing)
 *
 * Returns { nextBillingDate, billingDay } so the subscriptions row reflects
 * the real day of the month each merchant charges.
 *
 * `now` defaults to `new Date()` but is injectable for deterministic tests.
 */
export function resolveBillingSchedule(
    sub: ImportSubscriptionInput,
    now: Date = new Date(),
): BillingSchedule {
    const cycle: SubscriptionCycle =
        sub.frequency === 'yearly' || sub.frequency === 'annual' ? 'yearly'
        : sub.frequency === 'weekly' ? 'weekly'
        : sub.frequency === 'biweekly' ? 'biweekly'
        : 'monthly';

    // 1. Server already computed it
    if (sub.next_due_date) {
        const parsed = new Date(`${sub.next_due_date}T00:00:00`);
        if (!Number.isNaN(parsed.getTime())) {
            return {
                nextBillingDate: formatLocalDate(parsed),
                billingDay: parsed.getDate(),
            };
        }
    }

    // 2. Roll the last observed transaction forward
    if (sub.last_transaction_date) {
        const lastTx = new Date(`${sub.last_transaction_date}T00:00:00`);
        if (!Number.isNaN(lastTx.getTime())) {
            const rolled = rollForwardByCycle(lastTx, cycle);
            return {
                nextBillingDate: formatLocalDate(rolled),
                billingDay: rolled.getDate(),
            };
        }
    }

    // 3. Last-resort: push from `now` by one cycle. We deliberately avoid
    //    setMonth(+1, 1) here because that would reintroduce the bug — every
    //    sub would land on the 1st of next month.
    const rolled = rollForwardByCycle(now, cycle);
    return {
        nextBillingDate: formatLocalDate(rolled),
        billingDay: rolled.getDate(),
    };
}
