import { supabase } from '../supabase';
import { isCountableSpend, isForeignLinkedTxn } from '../transactionFilters';
import { getManualWalletBalance } from '../wallet';
import { deriveSafeToSpend } from '../safeToSpend';
import { getPayCycle, type PaydayProfile } from '../../utils/payCycle';
import type { OutflowTxnLike } from './impulseRules';

export interface SolonSpendContext {
    safeToSpendToday: number;
    recentOutflows: OutflowTxnLike[];
    /** Profile currency — lets callers exclude foreign-currency rows and format pushes. */
    homeCurrency: string | null;
}

type ProfileRow = PaydayProfile & {
    monthly_budget?: number | null;
    monthly_income?: number | null;
    stretch_horizon_days?: number | null;
    currency_code?: string | null;
};

/**
 * Fetches profile, wallet, locked funds, and recent spending to mirror
 * dashboard safe-to-spend for Solon pre-check / reactive rules.
 */
export async function loadSolonSpendContext(userId: string): Promise<SolonSpendContext | null> {
    const now = new Date();

    const { data: profile, error: profileErr } = await supabase
        .from('profiles')
        .select(
            'monthly_income, monthly_budget, next_payday, pay_day, working_days_only, pay_frequency, stretch_horizon_days, currency_code',
        )
        .eq('id', userId)
        .single();

    if (profileErr || !profile) {
        console.warn('[solon] loadSolonSpendContext profile failed', profileErr?.message ?? '');
        return null;
    }

    const p = profile as ProfileRow;
    const payCycle = getPayCycle(p, now);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const transactionStart = new Date(
        Math.min(startOfMonth.getTime(), payCycle.cycleStart.getTime()),
    ).toISOString();

    const [{ data: potsData }, { data: transactions }, walletBalance, { data: activeSubsRows }] =
        await Promise.all([
            supabase.from('pots').select('amount_locked').eq('user_id', userId).neq('goal_type', 'debt_payoff'),
            supabase
                .from('transactions')
                // currency_code + bank_account_id let deriveSafeToSpend drop
                // foreign-currency linked-account spend (see homeCurrency).
                .select('amount, category, created_at, currency_code, bank_account_id')
                .eq('user_id', userId)
                .gte('created_at', transactionStart)
                .order('created_at', { ascending: false }),
            getManualWalletBalance(userId),
            // Active subscriptions feed deriveSafeToSpend's upcoming-bill
            // reserve — same fetch as the dashboard so Solon's rules fire on
            // the same reserved figure the user sees.
            supabase
                .from('subscriptions')
                .select('amount, cycle, billing_day, next_billing_date, is_active, is_sample, currency_code, is_bnpl, bnpl_installment_count, bnpl_installments_paid')
                .eq('user_id', userId)
                .eq('is_active', true),
        ]);

    const totalLocked =
        potsData?.reduce((sum, pot) => sum + Number(pot.amount_locked || 0), 0) || 0;

    const all = transactions || [];

    // Daily safe-to-spend — THE single source of truth (lib/safeToSpend.ts),
    // identical to the dashboard and the Atlas context builders so Solon's
    // pre-check / reactive rules never disagree with what the user sees.
    const safeToSpendToday = deriveSafeToSpend({
        profile: p,
        transactions: all,
        totalLocked,
        walletBalance,
        now,
        homeCurrency: p.currency_code,
        subscriptions: activeSubsRows ?? [],
    }).safeToSpend;

    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    // isCountableSpend excludes internal transfers AND manual balance
    // Adjustment rows, so a reconciliation never shows up as an "outflow".
    // Foreign-currency linked rows are excluded for the same reason
    // deriveSafeToSpend drops them: a €50 charge is NOT £50, and velocity/
    // amount rules compare these against a home-currency safe-to-spend.
    const recentOutflows: OutflowTxnLike[] = all
        .filter(t =>
            isCountableSpend({ amount: t.amount, category: t.category })
            && !isForeignLinkedTxn(t, p.currency_code)
            && new Date(t.created_at as string) >= weekAgo,
        )
        .map(t => ({
            createdAt: new Date(t.created_at as string),
            category: (t.category as string) ?? 'Other',
            amount: Number(t.amount),
        }));

    return { safeToSpendToday, recentOutflows, homeCurrency: p.currency_code ?? null };
}
