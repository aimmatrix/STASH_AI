import { roundMoney } from '../constants/Currencies';
import { isUnnamedSpend } from './unnamedSpend';
import { shortAccountName, unwrapEmbeddedAccount } from './accountOptions';
import {
    scheduleFreeTrialEndingReminder,
    scheduleSubscriptionReminder,
} from './subscriptionNotifications';
import { supabase } from './supabase';
import { Analytics } from './analytics';
import { emitDashboardInvalidate } from './offlineEvents';

/** Join the paying bank account so lists and reminders can say "from Monzo". */
export const SUBSCRIPTION_WITH_SOURCE_SELECT =
    '*, source_account:bank_accounts!source_bank_account_id(account_name, card_name)';

/**
 * The name a subscription row is shown under. `merchant` is the display and
 * identity column, but some writers (statement imports, older onboarding
 * flows) only populated `name`, which left blank rows in every list. Never
 * render an empty name: merchant → name → "Subscription".
 */
export function subscriptionDisplayName(row: { merchant?: string | null; name?: string | null }): string {
    const merchant = typeof row.merchant === 'string' ? row.merchant.trim() : '';
    if (merchant) return merchant;
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    return name || 'Subscription';
}

export function hydrateSubscriptionSource(row: Record<string, unknown>): Subscription {
    const source = unwrapEmbeddedAccount(row.source_account);
    // Fill the identity column from `name` only — never the "Subscription"
    // placeholder, which would otherwise flow into auto-billed transaction
    // rows and merchant-keyed matching. Lists render subscriptionDisplayName.
    const merchant = typeof row.merchant === 'string' ? row.merchant.trim() : '';
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    return {
        ...(row as unknown as Subscription),
        merchant: merchant || name || (row.merchant as string),
        source_bank_account_id: (row.source_bank_account_id as string | null | undefined) ?? null,
        source_account_name: shortAccountName(source),
    };
}

export interface DetectedSubscription {
    merchant: string;
    amount: number;
    category: string;
    occurrences: number;
    averageAmount: number;
    lastSeen: string;
    estimatedBillingDay: number;
    suggestedCycle: 'weekly' | 'biweekly' | 'monthly' | 'yearly';
}

export interface Subscription {
    id: string;
    user_id: string;
    merchant: string;
    amount: number;
    category: string;
    billing_day: number;
    cycle: 'weekly' | 'biweekly' | 'monthly' | 'yearly';
    next_billing_date: string;
    is_active: boolean;
    created_at: string;
    is_free_trial?: boolean;
    trial_end_date?: string | null;
    /** True for clearly-flagged first-run SAMPLE subscriptions, auto-removed
     *  once the user has real activity (lib/onboardingSeed.ts). */
    is_sample?: boolean;
    /**
     * ISO 4217 code when the row is priced in its OWN currency (store-billed
     * rows like Stash Pro, fixed by the App Store storefront). NULL/absent =
     * the user's display currency (every manually tracked row).
     */
    currency_code?: string | null;
    // ── BNPL installment plan (subscriptions table) ──────────────────────────
    /** True when this subscription is a finite Buy-Now-Pay-Later plan. */
    is_bnpl?: boolean;
    bnpl_provider?: string | null;
    /** Total number of installments (n). */
    bnpl_installment_count?: number | null;
    /** Installments paid so far (0..n). Plan completes (is_active=false) at n. */
    bnpl_installments_paid?: number;
    /** Total cost of the plan; `amount` is the per-installment charge. */
    bnpl_total_amount?: number | null;
    /** bank_accounts.id the charge is paid from (statement import / scan). */
    source_bank_account_id?: string | null;
    /** Display name of that account — "Monzo", "Revolut" — hydrated client-side. */
    source_account_name?: string | null;
}

/** Options for marking a confirmed subscription as a BNPL installment plan. */
export interface ConfirmSubscriptionBnpl {
    provider?: string | null;
    /** Number of installments (must be >= 1). */
    installmentCount: number;
    /** Total cost across all installments. */
    totalAmount: number;
}

export interface ConfirmSubscriptionTrial {
    isFreeTrial: boolean;
    trialEndDate: Date | null;
}

/**
 * Scans the last 60 days of transactions for recurring payments.
 * Groups by merchant + similar amount, looking for 2+ occurrences.
 * Excludes merchants already in the subscriptions table.
 */
export async function detectRecurringPayments(currencyCode = 'GBP'): Promise<DetectedSubscription[]> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    // 1. Fetch last 60 days of negative (spending) transactions
    const sixtyDaysAgo = new Date();
    sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);

    const { data: transactions, error: txError } = await supabase
        .from('transactions')
        .select('merchant, amount, category, created_at')
        .eq('user_id', user.id)
        .lt('amount', 0)
        // Internal transfers (pot moves, goal contributions) must never count
        // as recurring spend. See lib/transactionFilters.ts for the canonical
        // categories — duplicated here as literals since this file isn't a
        // Deno worker context.
        .not('category', 'in', '("Manual Stash","Goal")')
        .gte('created_at', sixtyDaysAgo.toISOString())
        .order('created_at', { ascending: true });

    if (txError || !transactions || transactions.length === 0) {
        if (__DEV__) console.log('[SubDetector] No transactions or error:', txError?.message);
        return [];
    }

    // 2. Fetch existing subscriptions to exclude
    const { data: existingSubs } = await supabase
        .from('subscriptions')
        .select('merchant')
        .eq('user_id', user.id)
        .eq('is_active', true);

    const existingMerchants = new Set(
        (existingSubs || []).filter(s => s.merchant).map(s => s.merchant.toLowerCase().trim())
    );

    // 3. Group transactions by merchant name (case-insensitive)
    const merchantGroups: Record<string, {
        amounts: number[];
        dates: Date[];
        category: string;
        merchant: string;
    }> = {};

    for (const tx of transactions) {
        const merchantName = (tx.merchant || '').trim();
        if (!merchantName) continue;
        // Amount-only spends share their category's name ("Food"): two £5
        // lunches are not a subscription.
        if (isUnnamedSpend(merchantName, tx.category)) continue;

        const key = merchantName.toLowerCase();

        // Skip if already tracked as a subscription
        if (existingMerchants.has(key)) continue;

        if (!merchantGroups[key]) {
            merchantGroups[key] = {
                amounts: [],
                dates: [],
                category: tx.category || 'Other',
                merchant: merchantName,
            };
        }

        merchantGroups[key].amounts.push(Math.abs(Number(tx.amount)));
        merchantGroups[key].dates.push(new Date(tx.created_at));
    }

    // 4. Filter for recurring patterns (2+ occurrences with similar amounts)
    const detected: DetectedSubscription[] = [];

    for (const [_, group] of Object.entries(merchantGroups)) {
        if (group.amounts.length < 2) continue;

        // Check if amounts are similar (within 10% tolerance)
        const avgAmount = group.amounts.reduce((a, b) => a + b, 0) / group.amounts.length;
        const allSimilar = group.amounts.every(
            a => Math.abs(a - avgAmount) / avgAmount < 0.1
        );

        if (!allSimilar) continue;

        // Estimate billing day from the most recent date
        const lastDate = group.dates[group.dates.length - 1];
        const billingDay = lastDate.getDate();

        // Estimate cycle based on average gap
        let suggestedCycle: 'weekly' | 'biweekly' | 'monthly' | 'yearly' = 'monthly';
        if (group.dates.length >= 2) {
            const gaps: number[] = [];
            for (let i = 1; i < group.dates.length; i++) {
                const diffDays = Math.round(
                    (group.dates[i].getTime() - group.dates[i - 1].getTime()) / (1000 * 60 * 60 * 24)
                );
                gaps.push(diffDays);
            }
            const avgGap = gaps.reduce((a, b) => a + b, 0) / gaps.length;

            if (avgGap <= 10) suggestedCycle = 'weekly';
            else if (avgGap <= 20) suggestedCycle = 'biweekly';
            else suggestedCycle = 'monthly';
        }

        detected.push({
            merchant: group.merchant,
            amount: roundMoney(avgAmount, currencyCode),
            category: group.category,
            occurrences: group.amounts.length,
            averageAmount: roundMoney(avgAmount, currencyCode),
            lastSeen: lastDate.toISOString(),
            estimatedBillingDay: billingDay,
            suggestedCycle,
        });
    }

    if (__DEV__) console.log(`[SubDetector] Found ${detected.length} potential subscriptions`);
    return detected;
}

/**
 * Adds a confirmed subscription to the subscriptions table.
 *
 * When `trial.isFreeTrial` is true and `trial.trialEndDate` is set, the
 * subscription is stored with `is_free_trial = true` and a 3d + 1d
 * "trial ending soon" reminder pair is scheduled. The trial end date also
 * becomes the next billing date so the regular billing reminders fire on the
 * conversion day.
 */
export async function confirmSubscription(
    merchant: string,
    amount: number,
    category: string,
    billingDay: number,
    cycle: 'weekly' | 'biweekly' | 'monthly' | 'yearly',
    nextBillingDateOverride?: Date,
    trial?: ConfirmSubscriptionTrial,
    bnpl?: ConfirmSubscriptionBnpl,
    sourceBankAccountId?: string | null,
): Promise<boolean> {
    // A blank name renders as an empty row in every subscriptions list —
    // refuse it here so no caller can write one.
    merchant = (merchant ?? '').trim();
    if (!merchant) return false;

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    const trialActive = !!(trial?.isFreeTrial && trial.trialEndDate);

    // When the user marked this as a free trial, the trial-end date IS the
    // first paid charge date — anchor next_billing_date there so the regular
    // 48h/24h billing reminders coincide with the conversion event.
    const nextBillingDate = trialActive
        ? trial!.trialEndDate!
        : (nextBillingDateOverride || getNextBillingDate(billingDay, cycle));

    // BNPL: store the finite installment plan on the subscription itself so it
    // shows progress in the subscriptions list and auto-removes (is_active=false)
    // when the last installment is paid. `amount` is the per-installment charge.
    const bnplCount = bnpl && bnpl.installmentCount > 0 ? Math.floor(bnpl.installmentCount) : null;
    const bnplCols = bnplCount
        ? {
            is_bnpl: true,
            bnpl_provider: bnpl!.provider?.trim() || null,
            bnpl_installment_count: bnplCount,
            bnpl_installments_paid: 0,
            bnpl_total_amount: bnpl!.totalAmount > 0 ? bnpl!.totalAmount : amount * bnplCount,
        }
        : {};

    const { data: insertedData, error } = await supabase
        .from('subscriptions')
        .insert({
            user_id: user.id,
            name: merchant,
            merchant,
            amount,
            category,
            billing_day: billingDay,
            cycle,
            next_billing_date: nextBillingDate.toISOString(),
            is_active: true,
            is_free_trial: trialActive,
            trial_end_date: trialActive ? trial!.trialEndDate!.toISOString() : null,
            ...(sourceBankAccountId ? { source_bank_account_id: sourceBankAccountId } : {}),
            ...bnplCols,
        })
        .select('id')
        .single();

    if (error) {
        if (__DEV__) console.error('[SubDetector] Insert error:', error.message);
        return false;
    }

    if (__DEV__) console.log(`[SubDetector] ✅ Subscription confirmed: ${merchant}${trialActive ? ' (free trial)' : ''}`);

    Analytics.subscriptionDetected();
    // A new bill joins the reserve, so today's figure moves.
    emitDashboardInvalidate('subscription-added');

    // Schedule notification 48h before billing
    if (insertedData?.id) {
        let accountName: string | null = null;
        if (sourceBankAccountId) {
            const { data: sourceAccount } = await supabase
                .from('bank_accounts')
                .select('account_name, card_name')
                .eq('id', sourceBankAccountId)
                .maybeSingle();
            accountName = shortAccountName(sourceAccount);
        }

        // Reminder copy must quote the user's real currency, not a literal '$'.
        const { data: profileRow } = await supabase
            .from('profiles')
            .select('currency_symbol')
            .eq('id', user.id)
            .maybeSingle();
        const currencySymbol = profileRow?.currency_symbol || '$';

        await scheduleSubscriptionReminder(
            insertedData.id,
            merchant,
            amount,
            nextBillingDate.toISOString(),
            currencySymbol,
            accountName,
        );

        if (trialActive) {
            await scheduleFreeTrialEndingReminder(
                insertedData.id,
                merchant,
                amount,
                trial!.trialEndDate!.toISOString(),
                currencySymbol,
                accountName,
            );
        }
    }

    return true;
}

/**
 * Returns all active subscriptions due within the next N days.
 */
export async function getUpcomingSubscriptions(withinDays: number = 7): Promise<Subscription[]> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + withinDays);

    const { data, error } = await supabase
        .from('subscriptions')
        .select(SUBSCRIPTION_WITH_SOURCE_SELECT)
        .eq('user_id', user.id)
        .eq('is_active', true)
        .lte('next_billing_date', futureDate.toISOString())
        .gte('next_billing_date', new Date().toISOString());

    if (error) {
        if (__DEV__) console.error('[SubDetector] Fetch upcoming error:', error.message);
        return [];
    }

    return ((data || []) as Record<string, unknown>[]).map(hydrateSubscriptionSource);
}

/**
 * Calculate the total amount of subscriptions due within N days.
 */
export async function getUpcomingSubscriptionTotal(withinDays: number = 7): Promise<number> {
    const upcoming = await getUpcomingSubscriptions(withinDays);
    return upcoming.reduce((sum, sub) => sum + Number(sub.amount), 0);
}

function getNextBillingDate(billingDay: number, cycle: 'weekly' | 'biweekly' | 'monthly' | 'yearly'): Date {
    const now = new Date();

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
