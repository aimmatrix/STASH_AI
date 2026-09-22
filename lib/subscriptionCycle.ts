// lib/subscriptionCycle.ts
//
// Pure subscription billing-cycle math — no Supabase/RN imports so jest can
// load it directly alongside lib/subscriptionReconcile.ts.

import type { ReconcileSubscription } from './subscriptionReconcile';

export type SubscriptionCycle = 'weekly' | 'biweekly' | 'monthly' | 'yearly';

/**
 * Calculates the next billing date after a given date.
 */
export function getNextCycleDate(from: Date, cycle: SubscriptionCycle, billingDay: number): Date {
    const next = new Date(from);

    if (cycle === 'weekly') {
        next.setDate(next.getDate() + 7);
    } else if (cycle === 'biweekly') {
        next.setDate(next.getDate() + 14);
    } else if (cycle === 'yearly') {
        const nextYear = next.getFullYear() + 1;
        const month = next.getMonth();
        const lastDayOfMonth = new Date(nextYear, month + 1, 0).getDate();
        next.setFullYear(nextYear, month, Math.min(billingDay, lastDayOfMonth));
    } else {
        const nextMonth = next.getMonth() + 1;
        const nextYear = nextMonth > 11 ? next.getFullYear() + 1 : next.getFullYear();
        const lastDayOfNextMonth = new Date(nextYear, nextMonth % 12 + 1, 0).getDate();
        next.setFullYear(nextYear, nextMonth % 12, Math.min(billingDay, lastDayOfNextMonth));
    }

    return next;
}

/**
 * Advance next_billing_date until it is strictly after end-of-today.
 * Guards against stale scanned charges feeding processSubscriptionBilling.
 */
export function clampNextBillingDateToFuture(
    from: Date,
    cycle: SubscriptionCycle,
    billingDay: number,
    now: Date = new Date(),
): Date {
    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);

    let next = getNextCycleDate(from, cycle, billingDay);
    let iterations = 0;
    while (next.getTime() <= endOfToday.getTime() && iterations < 400) {
        next = getNextCycleDate(next, cycle, billingDay);
        iterations += 1;
    }
    return next;
}

/** Skip auto-advance when next_billing_date already moved past this charge's cycle. */
export function shouldSkipAdvanceForCharge(
    sub: Pick<ReconcileSubscription, 'next_billing_date' | 'cycle' | 'billing_day'>,
    chargeDateISO: string,
): boolean {
    const expectedNext = getNextCycleDate(
        new Date(`${chargeDateISO}T12:00:00`),
        sub.cycle,
        sub.billing_day,
    );
    const currentNext = new Date(sub.next_billing_date);
    if (Number.isNaN(currentNext.getTime())) return false;
    return currentNext.getTime() > expectedNext.getTime();
}
