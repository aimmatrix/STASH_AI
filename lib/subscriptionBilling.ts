import { supabase } from './supabase';
import { Subscription } from './subscriptionDetector';
import { scheduleSubscriptionReminder } from './subscriptionNotifications';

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
