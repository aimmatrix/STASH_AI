// lib/scanSubscriptionActions.ts
//
// Supabase side of the scan → subscription reconcile flow. The pure decision
// logic lives in lib/subscriptionReconcile.ts; this file performs the writes:
// fetch the user's tracked subscriptions, add one from a scanned charge, or
// auto-correct an existing subscription's billing date.
//
// Reuses the same helpers the manual add/detect flow uses so behaviour stays
// consistent: confirmSubscription (insert + reminder + analytics) and
// getNextCycleDate (cycle-aware next date).

import { supabase } from './supabase';
import { confirmSubscription } from './subscriptionDetector';
import { clampNextBillingDateToFuture } from './subscriptionCycle';
import { scheduleSubscriptionReminder } from './subscriptionNotifications';
import { notifySubscriptionsChanged } from './subscriptionEvents';
import { emitDashboardInvalidate } from './offlineEvents';
import { dayOfMonthFromISO, type ReconcileSubscription } from './subscriptionReconcile';
import type { SubscriptionCycle } from './scanParsing';

/** A scanned row's fields needed to create/reconcile a subscription. */
export interface ScannedSubscriptionRow {
    merchant: string;
    amount: number;
    category: string;
    dateISO: string;
    suggestedCycle: SubscriptionCycle | null;
    /** bank_accounts.id the scanned charge was paid from, when the user picked one. */
    sourceBankAccountId?: string | null;
}

/**
 * Fetch the user's active subscriptions for reconciliation. Throws on a query
 * error so the caller can distinguish "no subscriptions" from "couldn't check"
 * (and skip prompting rather than falsely offering to add ones they may track).
 */
export async function fetchReconcileSubscriptions(userId: string): Promise<ReconcileSubscription[]> {
    const { data, error } = await supabase
        .from('subscriptions')
        .select('id, merchant, amount, billing_day, cycle, next_billing_date')
        .eq('user_id', userId)
        .eq('is_active', true);
    if (error) throw error;
    return (data ?? []) as ReconcileSubscription[];
}

/** Midday-local anchor so cycle math lands on the intended calendar day. */
function chargeAnchor(dateISO: string): Date {
    return new Date(`${dateISO}T12:00:00`);
}

/**
 * Start tracking a subscription from a scanned charge. The scanned charge is
 * treated as this period's payment, so next_billing_date is the following cycle.
 * `nameOverride` sets a distinct merchant/name for the "it's a different one"
 * path, dodging the UNIQUE(user_id, merchant) constraint. Returns false on
 * failure (including a name collision).
 */
export async function addSubscriptionFromScan(
    row: ScannedSubscriptionRow,
    nameOverride?: string,
    cycleOverride?: SubscriptionCycle,
): Promise<boolean> {
    const cycle: SubscriptionCycle = cycleOverride ?? row.suggestedCycle ?? 'monthly';
    const billingDay = dayOfMonthFromISO(row.dateISO);
    const nextBillingDate = clampNextBillingDateToFuture(chargeAnchor(row.dateISO), cycle, billingDay);
    // Keep an insurance/telecom charge in its own category, but never leave a
    // tracked subscription as "Other".
    const category = row.category && row.category !== 'Other' ? row.category : 'Subscriptions';

    const ok = await confirmSubscription(
        (nameOverride ?? row.merchant).trim(),
        row.amount,
        category,
        billingDay,
        cycle,
        nextBillingDate,
        undefined,
        undefined,
        row.sourceBankAccountId,
    );
    if (ok) notifySubscriptionsChanged();
    return ok;
}

/**
 * Auto-correct a tracked subscription's saved billing date to match a scanned
 * charge: realign billing_day + next_billing_date (next cycle after the charge)
 * and reschedule its reminder. Returns false on a write error.
 */
export async function fixSubscriptionDate(
    sub: ReconcileSubscription,
    dateISO: string,
): Promise<boolean> {
    const billingDay = dayOfMonthFromISO(dateISO);
    const nextBillingDate = clampNextBillingDateToFuture(
        chargeAnchor(dateISO),
        sub.cycle,
        billingDay,
    );

    const { error } = await supabase
        .from('subscriptions')
        .update({ billing_day: billingDay, next_billing_date: nextBillingDate.toISOString() })
        .eq('id', sub.id);
    if (error) return false;

    scheduleSubscriptionReminder(sub.id, sub.merchant, sub.amount, nextBillingDate.toISOString())
        .catch(() => { /* reminder is non-critical */ });
    notifySubscriptionsChanged();
    // The billing date decides whether the bill is reserved before payday.
    emitDashboardInvalidate('subscription-date-fixed');
    return true;
}
