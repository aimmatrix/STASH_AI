import { supabase } from './supabase';
import { Subscription } from './subscriptionDetector';
import { scheduleSubscriptionReminder } from './subscriptionNotifications';
import { applyBnplPayment, catchUpBnpl, type BnplAdvance } from './bnpl';
import { notifySubscriptionsChanged } from './subscriptionEvents';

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
 * Calculates the next billing date after a given date.
 */
export function getNextCycleDate(from: Date, cycle: 'weekly' | 'biweekly' | 'monthly' | 'yearly', billingDay: number): Date {
    const next = new Date(from);

    if (cycle === 'weekly') {
        next.setDate(next.getDate() + 7);
    } else if (cycle === 'biweekly') {
        next.setDate(next.getDate() + 14);
    } else if (cycle === 'yearly') {
        next.setFullYear(next.getFullYear() + 1);
    } else {
        // Monthly: same day next month
        const nextMonth = next.getMonth() + 1;
        const nextYear = nextMonth > 11 ? next.getFullYear() + 1 : next.getFullYear();
        const lastDayOfNextMonth = new Date(nextYear, nextMonth % 12 + 1, 0).getDate();
        next.setFullYear(nextYear, nextMonth % 12, Math.min(billingDay, lastDayOfNextMonth));
    }

    return next;
}

/**
 * Runs on app open. Finds all subscriptions whose next_billing_date has
 * arrived, deducts the amount from the wallet balance, inserts a transaction,
 * and advances next_billing_date to the following cycle.
 *
 * Idempotent: checks for an existing transaction today with the same
 * merchant + amount before billing, so double-running is safe.
 */
export async function processSubscriptionBilling(): Promise<BillingResult | null> {
    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return null;

        // Find active subscriptions where billing date has passed
        const endOfToday = new Date();
        endOfToday.setHours(23, 59, 59, 999);

        const { data: dueSubs, error } = await supabase
            .from('subscriptions')
            .select('*')
            .eq('user_id', user.id)
            .eq('is_active', true)
            .neq('merchant', 'Stash AI Pro') // RevenueCat handles Stash Pro billing — never auto-deduct it
            .lte('next_billing_date', endOfToday.toISOString());

        if (error || !dueSubs || dueSubs.length === 0) return null;

        // Get current wallet balance + currency
        const { data: profile } = await supabase
            .from('profiles')
            .select('manual_wallet_balance, wallet_balance, currency_symbol')
            .eq('id', user.id)
            .single();

        let currentBalance =
            Number(profile?.manual_wallet_balance) ||
            Number(profile?.wallet_balance) ||
            0;
        const currencySymbol = profile?.currency_symbol || '£';

        // Today window for idempotency check
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);

        const billed: BilledSubscription[] = [];
        let totalDeducted = 0;

        for (const sub of dueSubs as Subscription[]) {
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

            const amount = Number(sub.amount);

            // --- Idempotency: skip if already billed today ---
            const { data: existingTx } = await supabase
                .from('transactions')
                .select('id')
                .eq('user_id', user.id)
                .eq('merchant', sub.merchant)
                .eq('amount', -amount)
                .gte('created_at', todayStart.toISOString())
                .limit(1);

            if (existingTx && existingTx.length > 0) {
                if (__DEV__) console.log(`[SubBilling] Already billed ${sub.merchant} today, skipping.`);
                // Still advance the next_billing_date if it's stuck in the past
                const nextDate = getNextCycleDate(new Date(sub.next_billing_date), sub.cycle, sub.billing_day);
                await supabase
                    .from('subscriptions')
                    .update({ next_billing_date: nextDate.toISOString() })
                    .eq('id', sub.id);
                continue;
            }

            // --- Insert deduction transaction ---
            const { error: txError } = await supabase.from('transactions').insert({
                user_id: user.id,
                amount: -amount,
                merchant: sub.merchant,
                description: `${sub.merchant} – auto-billed subscription`,
                category: sub.category || 'Subscriptions',
                is_verified: true,
            });

            if (txError) {
                if (__DEV__) console.error(`[SubBilling] Failed to bill ${sub.merchant}:`, txError.message);
                continue; // Skip this subscription, don't deduct balance
            }

            // --- Advance next_billing_date ---
            const nextDate = getNextCycleDate(new Date(sub.next_billing_date), sub.cycle, sub.billing_day);
            await supabase
                .from('subscriptions')
                .update({ next_billing_date: nextDate.toISOString() })
                .eq('id', sub.id);

            // --- Reschedule push reminder for next cycle ---
            scheduleSubscriptionReminder(
                sub.id,
                sub.merchant,
                amount,
                nextDate.toISOString(),
                currencySymbol
            ).catch(() => { /* non-critical */ });

            currentBalance -= amount;
            totalDeducted += amount;
            billed.push({ id: sub.id, merchant: sub.merchant, amount });
        }

        if (billed.length === 0) return null;

        // --- Update wallet balance ---
        await supabase
            .from('profiles')
            .update({
                manual_wallet_balance: currentBalance,
                wallet_balance: currentBalance,
            })
            .eq('id', user.id);

        if (__DEV__) console.log(`[SubBilling] ✅ Billed ${billed.length} subscription(s), total: ${currencySymbol}${totalDeducted.toFixed(2)}`);

        return { billed, totalDeducted, newBalance: currentBalance, currencySymbol };
    } catch (err) {
        if (__DEV__) console.error('[SubBilling] Unexpected error:', err);
        return null;
    }
}

/**
 * When a user manually logs a transaction, check if the merchant matches an
 * active subscription. If it does, advance the subscription's next_billing_date
 * by one cycle so the carousel reflects the payment immediately.
 */
export async function advanceSubscriptionIfMatch(userId: string, merchantName: string): Promise<void> {
    try {
        const { data: subs } = await supabase
            .from('subscriptions')
            .select('*')
            .eq('user_id', userId)
            .eq('is_active', true);

        if (!subs?.length) return;

        const normalized = merchantName.trim().toLowerCase();
        const match = (subs as Subscription[]).find(s => s.merchant.toLowerCase() === normalized);
        if (!match) return;

        const nextDate = getNextCycleDate(
            new Date(match.next_billing_date || new Date()),
            match.cycle,
            match.billing_day,
        );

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
        return adv;
    } catch (err) {
        if (__DEV__) console.warn('[SubBilling] markBnplInstallmentPaid error:', err);
        return null;
    }
}
