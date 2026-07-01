// lib/subscriptionReconcile.ts
//
// Pure decision logic for reconciling a scanned subscription charge against the
// user's tracked subscriptions. Kept free of RN/Supabase imports so jest can
// load it directly (see the expo-modules-core load-crash gotcha) — the DB side
// lives in lib/scanSubscriptionActions.ts.
//
// A scanned charge the scanner flags as a subscription is classified as:
//   - 'add'      → no matching tracked subscription → offer to start tracking it
//   - 'mismatch' → tracked, but the charge date disagrees with the schedule →
//                  ask "wrong saved date" vs "different subscription"
//   - 'match'    → tracked and the date lines up → nothing to ask

import { normalizeMerchant, type SubscriptionCycle } from './scanParsing';

/** The subset of a subscriptions row the reconcile flow needs. */
export interface ReconcileSubscription {
    id: string;
    merchant: string;
    amount: number;
    billing_day: number;
    cycle: SubscriptionCycle;
    next_billing_date: string;
}

export type ReconcileAction = 'add' | 'mismatch' | 'match';

export interface ReconcileResult {
    action: ReconcileAction;
    match: ReconcileSubscription | null;
}

/** Day-of-month (1..31) of a YYYY-MM-DD string, timezone-stable. */
export function dayOfMonthFromISO(dateISO: string): number {
    const d = new Date(`${dateISO}T12:00:00Z`);
    return d.getUTCDate();
}

/** Smallest distance between two points on a wrapped scale (weekday / month). */
function circularDistance(a: number, b: number, period: number): number {
    const diff = Math.abs(a - b) % period;
    return Math.min(diff, period - diff);
}

/**
 * Whether a charge dated `dateISO` is consistent with a subscription's schedule.
 * Monthly/yearly compare day-of-month (±2, with month-boundary wraparound so the
 * 1st and 30th read as close); weekly/biweekly compare the weekday against the
 * subscription's next_billing_date (±1). A subscription with no usable anchor is
 * treated as matching so we never nag on bad data.
 */
export function billingDateMatches(sub: ReconcileSubscription, dateISO: string): boolean {
    const charge = new Date(`${dateISO}T12:00:00Z`);
    if (Number.isNaN(charge.getTime())) return true;

    if (sub.cycle === 'weekly' || sub.cycle === 'biweekly') {
        const anchor = new Date(sub.next_billing_date);
        if (Number.isNaN(anchor.getTime())) return true;
        return circularDistance(charge.getUTCDay(), anchor.getUTCDay(), 7) <= 1;
    }

    const chargeDay = charge.getUTCDate();
    const billingDay = Math.min(Math.max(Math.round(sub.billing_day) || chargeDay, 1), 31);
    return circularDistance(chargeDay, billingDay, 31) <= 2;
}

/** Whether two merchant strings match for subscription reconciliation. */
export function merchantsMatchReconcile(a: string, b: string): boolean {
    const target = normalizeMerchant(a);
    const m = normalizeMerchant(b);
    if (!target || !m) return false;
    if (target === m) return true;
    return m.length >= 4 && target.length >= 4 && (m.includes(target) || target.includes(m));
}

/**
 * Find the tracked subscription matching a scanned merchant, if any. Exact
 * normalized match first, then containment either direction (≥4 chars) so
 * "Netflix" matches "Netflix.com" and "Tesco" matches "Tesco Stores".
 */
export function findMatchingSubscription(
    merchant: string,
    subs: ReconcileSubscription[],
): ReconcileSubscription | null {
    const target = normalizeMerchant(merchant);
    if (!target) return null;

    const exact = subs.find((s) => normalizeMerchant(s.merchant) === target);
    if (exact) return exact;

    return subs.find((s) => merchantsMatchReconcile(merchant, s.merchant)) ?? null;
}

/** Decide what to do with a scanned subscription row. */
export function classifyScannedSubscription(
    scanned: { merchant: string; dateISO: string },
    subs: ReconcileSubscription[],
): ReconcileResult {
    const match = findMatchingSubscription(scanned.merchant, subs);
    if (!match) return { action: 'add', match: null };
    return billingDateMatches(match, scanned.dateISO)
        ? { action: 'match', match }
        : { action: 'mismatch', match };
}
