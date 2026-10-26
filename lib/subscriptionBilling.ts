import { supabase } from './supabase';
import { accessBlocks } from './access/accessGateRegistry';
import { noteReturnAction } from './access/accessNotes';
import { hydrateSubscriptionSource, SUBSCRIPTION_WITH_SOURCE_SELECT, Subscription } from './subscriptionDetector';
import { scheduleSubscriptionReminder } from './subscriptionNotifications';
import { applyBnplPayment, catchUpBnpl, type BnplAdvance } from './bnpl';
import { notifySubscriptionsChanged } from './subscriptionEvents';
import { todayIso } from './plan/planMath';
import { findMatchingSubscription, merchantsMatchReconcile, type ReconcileSubscription } from './subscriptionReconcile';
import {
    getNextCycleDate,
    shouldSkipAdvanceForCharge,
} from './subscriptionCycle';

export { clampNextBillingDateToFuture, getNextCycleDate, shouldSkipAdvanceForCharge } from './subscriptionCycle';
export type { SubscriptionCycle } from './subscriptionCycle';

export interface BilledSubscription {
    id: string;
    merchant: string;
    amount: number;
}

export interface BillingResult {
    billed: BilledSubscription[];
    totalDeducted: number;
    newBalance: number;
    currencySymbol: string;
}

/**
 * Runs on app open. Finds all subscriptions whose next_billing_date has
 * arrived, deducts the amount from the wallet balance, inserts a transaction,
 * and advances next_billing_date to the following cycle.
 *
 * The RPC locks the account and expected billing occurrence. Ledger, wallet
 * and next date commit together; another device cannot charge the same cycle.
 */
export async function processSubscriptionBilling(): Promise<BillingResult | null> {
    // Seven-day access pilot: auto-posting a due bill adds a ledger row, which
    // the server refuses for a member without access (the RPC rolls back whole).
    // Skip quietly instead of failing on every app open; reminders are untouched.
    if (accessBlocks('coreWrite')) return null;
    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return null;

        // Find active subscriptions where billing date has passed
        const endOfToday = new Date();
        endOfToday.setHours(23, 59, 59, 999);

        const { data: dueSubs, error } = await supabase
            .from('subscriptions')
            .select(SUBSCRIPTION_WITH_SOURCE_SELECT)
            .eq('user_id', user.id)
            .eq('is_active', true)
            .neq('merchant', 'Stash AI Pro') // RevenueCat handles Stash Pro billing — never auto-deduct it
            .lte('next_billing_date', endOfToday.toISOString());

        if (error || !dueSubs || dueSubs.length === 0) return null;

        // Get current wallet balance + currency
        const { data: profile } = await supabase
            .from('profiles')
            .select('manual_wallet_balance, wallet_balance, currency_symbol, currency_code')
            .eq('id', user.id)
            .single();

        let currentBalance =
            Number(profile?.manual_wallet_balance ?? profile?.wallet_balance ?? 0);
        const currencySymbol = profile?.currency_symbol || '£';

        // Today window for idempotency check
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);

        const billed: BilledSubscription[] = [];
        let totalDeducted = 0;

        for (const sub of (dueSubs as Record<string, unknown>[]).map(hydrateSubscriptionSource)) {
            // --- BNPL installment plans: tracked, never wallet-billed ---
            // Advance the installment counter for every due date that has passed
            // (catch-up after the app was closed) and deactivate the plan once the
            // final installment lands so it leaves the subscriptions list.
            if (sub.is_bnpl && sub.bnpl_installment_count && sub.bnpl_installment_count > 0) {
                const adv = catchUpBnpl(
                    {
                        paid: sub.bnpl_installments_paid ?? 0,
                        count: sub.bnpl_installment_count,
                        nextDueISO: sub.next_billing_date,
                        cycle: sub.cycle,
                        billingDay: sub.billing_day,
                    },
                    new Date().toISOString(),
                );
                if (adv.installmentsBilled > 0) {
                    await supabase
                        .from('subscriptions')
                        .update({
                            bnpl_installments_paid: adv.paid,
                            next_billing_date: adv.nextBillingISO,
                            is_active: adv.isActive,
                        })
                        .eq('id', sub.id);
                    if (adv.isComplete) await cleanupBnplRecurringRow(user.id, sub.merchant);
                    // Tell the subscriptions carousel to refetch so the advanced
                    // progress (or a now-completed plan) shows without an app restart.
                    notifySubscriptionsChanged();
                }
                continue;
            }

            if (sub.is_sample || sub.source_bank_account_id ||
                (sub.currency_code && sub.currency_code !== (profile?.currency_code ?? 'GBP'))) continue;
            const amount = Number(sub.amount);

            // --- Idempotency: skip if already billed today (fuzzy merchant match) ---
            // Deliberately fuzzy AND amount-exact: a scanner/manual row for the
            // same real-world charge ("SPOTIFY UK" vs "Spotify") must count as
            // billed, so we can't require auto-bill shape. Accepted collateral:
            // an unrelated same-day, same-amount, name-overlapping one-off
            // suppresses this cycle's auto-bill (rare; next cycle unaffected).
            const { data: existingTx } = await supabase
                .from('transactions')
                .select('id, merchant, amount')
                .is('bank_account_id', null)
                .eq('user_id', user.id)
                .eq('amount', -amount)
                .gte('created_at', todayStart.toISOString())
                .limit(50);

            const matching = (existingTx ?? []).find((tx) =>
                merchantsMatchReconcile(tx.merchant ?? '', sub.merchant));
            const { data: result, error: billingError } = await supabase.rpc('bill_subscription', {
                p_subscription_id: sub.id, p_expected_due: sub.next_billing_date.slice(0, 10),
                p_today: todayIso(), p_matching_transaction: matching?.id ?? null,
            });
            if (billingError) throw billingError;
            if (!result) continue; // Another device already processed it, or it is tracked elsewhere.
            currentBalance = Number(result.new_balance);
            notifySubscriptionsChanged();
            scheduleSubscriptionReminder(sub.id, sub.merchant, amount, result.next_billing_date,
                currencySymbol, sub.source_account_name).catch(() => { /* non-critical */ });
            if (Number(result.amount) > 0) {
                totalDeducted += Number(result.amount);
                billed.push({ id: sub.id, merchant: sub.merchant, amount: Number(result.amount) });
            }
        }
        if (billed.length === 0) return null;

        if (__DEV__) console.log(`[SubBilling] ✅ Billed ${billed.length} subscription(s), total: ${currencySymbol}${totalDeducted.toFixed(2)}`);

        return { billed, totalDeducted, newBalance: currentBalance, currencySymbol };
    } catch (err) {
        if (__DEV__) console.error('[SubBilling] Unexpected error:', err);
        return null;
    }
}

/**
 * True when `now` is plausibly the moment the subscription's charge would
 * land — i.e. on or after (next_billing_date - graceDays). Used to decide
 * whether a matched transaction is the real subscription charge (advance the
 * cycle) versus an unrelated off-cycle purchase at the same merchant (leave
 * next_billing_date alone).
 *
 * Callers must handle null/invalid `nextBillingDate` themselves — this
 * function assumes a valid Date.
 */
export function isWithinBillingWindow(nextBillingDate: Date, now: Date, graceDays: number = 3): boolean {
    const windowStart = new Date(nextBillingDate);
    windowStart.setDate(windowStart.getDate() - graceDays);
    return now.getTime() >= windowStart.getTime();
}

/**
 * When a user manually logs a transaction, check if the merchant matches an
 * active subscription. If it does, and the payment is plausibly the actual
 * subscription charge (due within `graceDays` or already overdue), advance
 * the subscription's next_billing_date so the carousel reflects the payment
 * immediately. Off-cycle purchases at the same merchant (e.g. a gift card
 * bought mid-cycle) are left alone so the real charge isn't skipped later by
 * processSubscriptionBilling.
 *
 * If next_billing_date is missing/invalid we can't judge proximity, so we
 * keep the previous behavior and advance once.
 */
export async function advanceSubscriptionIfMatch(
    userId: string,
    merchantName: string,
    chargeDateISO?: string,
): Promise<void> {
    try {
        const { data: subs } = await supabase
            .from('subscriptions')
            .select('*')
            .eq('user_id', userId)
            .eq('is_active', true);

        if (!subs?.length) return;

        const match = findMatchingSubscription(merchantName, subs as ReconcileSubscription[]);
        if (!match) return;

        if (chargeDateISO && shouldSkipAdvanceForCharge(match, chargeDateISO)) {
            if (__DEV__) console.log(`[SubBilling] ${match.merchant} already advanced for ${chargeDateISO}, skipping.`);
            return;
        }

        const now = new Date();
        const parsedDueDate = match.next_billing_date ? new Date(match.next_billing_date) : null;
        const hasValidDueDate = !!parsedDueDate && !isNaN(parsedDueDate.getTime());

        if (hasValidDueDate && !isWithinBillingWindow(parsedDueDate as Date, now)) {
            if (__DEV__) {
                console.log(
                    `[SubBilling] Skipped advancing ${match.merchant}: not due yet (next_billing_date ${
                        (parsedDueDate as Date).toDateString()
                    }, now ${now.toDateString()})`
                );
            }
            return;
        }

        let nextDate: Date;
        if (hasValidDueDate) {
            // Always advance at least one cycle — the user just logged the
            // charge (possibly a few days early, within the grace window), so
            // leaving next_billing_date unchanged would let the auto-biller
            // charge the same cycle again. Then keep advancing while the
            // result is still in the past (catch-up after long app absence).
            nextDate = getNextCycleDate(parsedDueDate as Date, match.cycle, match.billing_day);
            let iterations = 1;
            const MAX_ITERATIONS = 24;
            while (nextDate.getTime() <= now.getTime() && iterations < MAX_ITERATIONS) {
                nextDate = getNextCycleDate(nextDate, match.cycle, match.billing_day);
                iterations++;
            }
        } else {
            // No valid due date to judge proximity against — keep prior
            // behavior and advance once from "now".
            nextDate = getNextCycleDate(now, match.cycle, match.billing_day);
        }

        await supabase
            .from('subscriptions')
            .update({ next_billing_date: nextDate.toISOString() })
            .eq('id', match.id);

        if (__DEV__) console.log(`[SubBilling] Advanced ${match.merchant} next billing to ${nextDate.toDateString()}`);
    } catch (err) {
        if (__DEV__) console.warn('[SubBilling] advanceSubscriptionIfMatch error:', err);
    }
}

/**
 * Delete the loose `recurring_payments` BNPL shadow row (kept only for the
 * obligations "BNPL" badge) once an installment plan completes, so the plan
 * disappears from every surface — matched by name since there is no FK.
 */
async function cleanupBnplRecurringRow(userId: string, merchant: string): Promise<void> {
    try {
        await supabase
            .from('recurring_payments')
            .delete()
            .eq('user_id', userId)
            .eq('is_bnpl', true)
            .eq('name', merchant);
    } catch (err) {
        if (__DEV__) console.warn('[SubBilling] cleanupBnplRecurringRow error:', err);
    }
}

/**
 * Manual "Mark paid": records ONE BNPL installment as paid, advances the due
 * date, and — when the final installment is reached — deactivates the plan
 * (is_active=false) and removes its obligations shadow row. Returns the new
 * plan state so the caller can update UI optimistically, or null on failure.
 */
export async function markBnplInstallmentPaid(sub: Subscription): Promise<BnplAdvance | null> {
    if (!sub.is_bnpl || !sub.bnpl_installment_count || sub.bnpl_installment_count <= 0) return null;
    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return null;

        const adv = applyBnplPayment({
            paid: sub.bnpl_installments_paid ?? 0,
            count: sub.bnpl_installment_count,
            nextDueISO: sub.next_billing_date,
            cycle: sub.cycle,
            billingDay: sub.billing_day,
        });

        const { error } = await supabase
            .from('subscriptions')
            .update({
                bnpl_installments_paid: adv.paid,
                next_billing_date: adv.nextBillingISO,
                is_active: adv.isActive,
            })
            .eq('id', sub.id);
        if (error) return null;

        if (adv.isComplete) await cleanupBnplRecurringRow(user.id, sub.merchant);
        // A bill marked paid is a completed money action (meaningful return, EXPERIMENT.md).
        noteReturnAction(user.id, 'bill_reviewed');
        return adv;
    } catch (err) {
        if (__DEV__) console.warn('[SubBilling] markBnplInstallmentPaid error:', err);
        return null;
    }
}
