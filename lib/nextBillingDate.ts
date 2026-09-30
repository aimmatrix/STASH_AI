// lib/nextBillingDate.ts
//
// The one calculation of a subscription's next billing date. Pure (no
// Supabase), so both the save path (confirmSubscription in
// lib/subscriptionDetector.ts) and the confirm sheet's "Next payment" preview
// use it and can never disagree. Note the rule: a date at or before `now` is
// advanced, so on the billing day itself the answer is NEXT month.

export function getNextBillingDate(
    billingDay: number,
    cycle: 'weekly' | 'biweekly' | 'monthly' | 'yearly',
    now: Date = new Date(),
): Date {

    if (cycle === 'weekly') {
        // Next occurrence of the same weekday
        const target = new Date(now);
        target.setDate(target.getDate() + 7);
        return target;
    }

    if (cycle === 'biweekly') {
        const target = new Date(now);
        target.setDate(target.getDate() + 14);
        return target;
    }

    if (cycle === 'yearly') {
        // Same day + month, next year (or this year if not yet passed)
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();
        const lastDay = new Date(currentYear, currentMonth + 1, 0).getDate();
        const clampedDay = Math.min(billingDay, lastDay);
        let target = new Date(currentYear, currentMonth, clampedDay);
        if (target <= now) {
            target = new Date(currentYear + 1, currentMonth, clampedDay);
        }
        return target;
    }

    // Monthly: next occurrence of `billingDay`
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    const lastDay = new Date(currentYear, currentMonth + 1, 0).getDate();
    const clampedDay = Math.min(billingDay, lastDay);

    let target = new Date(currentYear, currentMonth, clampedDay);
    if (target <= now) {
        const nextMonth = currentMonth + 1;
        const nextYear = nextMonth > 11 ? currentYear + 1 : currentYear;
        const nextLastDay = new Date(nextYear, (nextMonth % 12) + 1, 0).getDate();
        target = new Date(nextYear, nextMonth % 12, Math.min(billingDay, nextLastDay));
    }

    return target;
}
