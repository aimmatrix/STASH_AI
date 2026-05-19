import { supabase } from '../supabase';
import { isCountableSpend, isInternalTransfer } from '../transactionFilters';
import { getManualWalletBalance } from '../wallet';
import { calculateDailySafeToSpend, getPayCycle, type PaydayProfile } from '../../utils/payCycle';
import { shouldUseStretchMode } from '../../utils/paydayLogic';
import type { OutflowTxnLike } from './impulseRules';

export interface SolonSpendContext {
    safeToSpendToday: number;
    recentOutflows: OutflowTxnLike[];
}

type ProfileRow = PaydayProfile & {
    monthly_budget?: number | null;
    monthly_income?: number | null;
    stretch_horizon_days?: number | null;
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
            'monthly_income, monthly_budget, next_payday, pay_day, working_days_only, pay_frequency, stretch_horizon_days',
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

    const [{ data: potsData }, { data: transactions }, walletBalance] =
        await Promise.all([
            supabase.from('pots').select('amount_locked').eq('user_id', userId).neq('goal_type', 'debt_payoff'),
            supabase
                .from('transactions')
                .select('amount, category, created_at')
                .eq('user_id', userId)
                .gte('created_at', transactionStart)
                .order('created_at', { ascending: false }),
            getManualWalletBalance(userId),
        ]);

    const totalLocked =
        potsData?.reduce((sum, pot) => sum + Number(pot.amount_locked || 0), 0) || 0;

    const monthlyBudget = Number(p.monthly_budget) || 0;
    const all = transactions || [];
    const cycleTx = all.filter(t => new Date(t.created_at as string) >= payCycle.cycleStart);

    // Internal transfers (Manual Stash / Goal) are already accounted for via
    // totalLocked / goal current_amount — never count them as cycle spend or
    // outflows. See lib/transactionFilters.ts for the canonical list.
    const totalSpentThisPayCycle = cycleTx
        .filter(t => isCountableSpend({ amount: t.amount, category: t.category }))
        .reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0);

    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const todaySpending = all
        .filter(t => new Date(t.created_at as string) >= today
            && isCountableSpend({ amount: t.amount, category: t.category }))
        .reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0);

    const daysRemaining = payCycle.daysRemaining;
    const isStretchMode = shouldUseStretchMode(p);
    const stretchHorizonDays = Number(p.stretch_horizon_days) || 30;

    const safeToSpendToday = isStretchMode
        ? Math.max(0, (walletBalance - totalLocked) / Math.max(1, stretchHorizonDays))
        : calculateDailySafeToSpend(monthlyBudget, totalSpentThisPayCycle, todaySpending, daysRemaining);

    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const recentOutflows: OutflowTxnLike[] = all
        .filter(t =>
            Number(t.amount) < 0
            && new Date(t.created_at as string) >= weekAgo
            && !isInternalTransfer(t.category as string | null),
        )
        .map(t => ({
            createdAt: new Date(t.created_at as string),
            category: (t.category as string) ?? 'Other',
            amount: Number(t.amount),
        }));

    return { safeToSpendToday, recentOutflows };
}
