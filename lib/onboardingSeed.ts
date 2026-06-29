// First-run SAMPLE data (PMF activation, 2026-06-29).
//
// Seeds a few clearly-flagged sample SUBSCRIPTIONS at onboarding so the billing
// calendar isn't empty on day one and Atlas is aware of some recurring costs —
// then auto-removes them once the user has any REAL activity.
//
// Why subscriptions only (not sample expense transactions): `transactions` has
// an INSERT-only balance trigger, so seeded expenses would reduce the wallet
// balance and deleting them on cleanup would NOT reverse it — corrupting the
// user's real balance. Subscriptions have no balance trigger, so they are
// balance-safe to seed and to delete. The affordability verdict deliberately
// still reads the user's REAL money (it is driven by the budget + the
// `obligations` table, not subscriptions), so the aha stays honest.
//
// Every function is best-effort and never throws — sample data must never block
// onboarding or the dashboard.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

const SEED_GUARD_PREFIX = '@stashai:sample_subs_seeded_v1:';
const CLEAR_GUARD_PREFIX = '@stashai:sample_subs_cleared_v1:';

interface SampleSub {
    name: string;
    merchant: string;
    amount: number;
    category: string;
    daysUntilBilling: number;
}

// Modest, relatable recurring costs. Amounts stay small so they read as a normal
// person's subscriptions rather than a luxury persona.
const SAMPLE_SUBSCRIPTIONS: SampleSub[] = [
    { name: 'Netflix', merchant: 'Netflix', amount: 12.99, category: 'Entertainment', daysUntilBilling: 6 },
    { name: 'Spotify', merchant: 'Spotify', amount: 11.99, category: 'Entertainment', daysUntilBilling: 9 },
    { name: 'PureGym', merchant: 'PureGym', amount: 24.99, category: 'Health', daysUntilBilling: 13 },
];

/** YYYY-MM-DD for the `date`-typed next_billing_date column. */
function billingDate(daysAhead: number): string {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    return d.toISOString().slice(0, 10);
}

/**
 * Seed the sample subscriptions. Idempotent (AsyncStorage guard per user) and
 * never seeds over a user who already has any subscription. Never throws.
 */
export async function seedSampleSubscriptions(userId: string): Promise<void> {
    if (!userId) return;
    const guardKey = SEED_GUARD_PREFIX + userId;
    try {
        if (await AsyncStorage.getItem(guardKey)) return;
        // Never seed over a user who already has real subscriptions.
        const { data: existing } = await supabase
            .from('subscriptions')
            .select('id')
            .eq('user_id', userId)
            .limit(1);
        if (existing && existing.length > 0) {
            await AsyncStorage.setItem(guardKey, new Date().toISOString());
            return;
        }
        const rows = SAMPLE_SUBSCRIPTIONS.map(s => ({
            user_id: userId,
            name: s.name,
            merchant: s.merchant,
            amount: s.amount,
            category: s.category,
            cycle: 'monthly',
            billing_cycle: 'monthly',
            next_billing_date: billingDate(s.daysUntilBilling),
            is_active: true,
            is_sample: true,
        }));
        await supabase.from('subscriptions').insert(rows);
        await AsyncStorage.setItem(guardKey, new Date().toISOString());
    } catch {
        // best-effort — never block onboarding
    }
}

/**
 * Remove the seeded sample subscriptions once the user has REAL activity:
 * any real (non-sample) subscription, or any logged EXPENSE transaction.
 *
 * NB: we key off an `expense` transaction, NOT "any transaction" — onboarding
 * always inserts a "Starting Balance" *income* row, so checking for any
 * transaction would clear the samples on the very first dashboard load. Runs
 * cheaply on dashboard focus; the cleared guard stops repeat work. Never throws.
 */
export async function clearSampleSubscriptionsIfReal(userId: string): Promise<void> {
    if (!userId) return;
    const clearedKey = CLEAR_GUARD_PREFIX + userId;
    try {
        if (await AsyncStorage.getItem(clearedKey)) return;
        const [realSubsRes, expenseRes] = await Promise.all([
            supabase
                .from('subscriptions')
                .select('id')
                .eq('user_id', userId)
                .eq('is_sample', false)
                .limit(1),
            supabase
                .from('transactions')
                .select('id')
                .eq('user_id', userId)
                .eq('type', 'expense')
                .eq('is_sample', false)
                .limit(1),
        ]);
        const hasReal =
            (realSubsRes.data && realSubsRes.data.length > 0) ||
            (expenseRes.data && expenseRes.data.length > 0);
        if (!hasReal) return;
        await supabase
            .from('subscriptions')
            .delete()
            .eq('user_id', userId)
            .eq('is_sample', true);
        await AsyncStorage.setItem(clearedKey, new Date().toISOString());
    } catch {
        // best-effort
    }
}
