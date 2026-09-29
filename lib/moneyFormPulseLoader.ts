// lib/moneyFormPulseLoader.ts — IO loader for the Money Profile screen's
// "Today" pulse and "Your goals" momentum cards. The fetch pattern here is a
// close analog of lib/solon/loadSpendContext.ts (same profile/pots/
// transactions/wallet/subscriptions fetch feeding deriveSafeToSpend), except
// it returns the raw todaySpending/dailyAllowance/currencyCode instead of the
// collapsed safeToSpend figure — those raw numbers are what
// lib/moneyFormPulse.ts's computeDayPulse() needs.

import { supabase } from './supabase';
import { getManualWalletBalance } from './wallet';
import { deriveSafeToSpend } from './safeToSpend';
import { loadGoalReserveInputs } from './goalReserveLoader';
import { getPayCycle, type PaydayProfile } from '../utils/payCycle';
import type { Goal } from './goals';

export interface DayPulseInputsResult {
    todaySpending: number;
    /** The daily allowance AFTER the priority-weighted target reservation. */
    dailyAllowance: number;
    /** What dated targets already hold back per day. Add it to dailyAllowance
     *  to recover the PRE-reservation allowance — which is what the
     *  create-target flow must judge a brand-new target against
     *  (lib/targetReserveNotice.ts). */
    goalReservePerDay: number;
    /**
     * False when the user opted out of reserving for targets (sts_reserve_basis).
     * Nothing is held back then (goalReservePerDay is 0), so no surface may claim
     * a reservation.
     */
    reserveForTargets: boolean;
    /** profile.currency_code — the home currency used to score/label goals. */
    currencyCode: string | null;
}

type ProfileRow = PaydayProfile & {
    monthly_budget?: number | null;
    monthly_income?: number | null;
    stretch_horizon_days?: number | null;
    currency_code?: string | null;
};

/**
 * Fetches profile, wallet, locked funds, and recent spending to derive the
 * Money Profile "Today" card's day-score inputs — the same figures the
 * dashboard's safe-to-spend ring uses (lib/safeToSpend.ts), so the Money
 * Profile's Today card never disagrees with the safe-to-spend ring. Analog
 * of lib/solon/loadSpendContext.ts's loadSolonSpendContext().
 */
export async function loadDayPulseInputs(userId: string): Promise<DayPulseInputsResult | null> {
    const now = new Date();

    const { data: profile, error: profileErr } = await supabase
        .from('profiles')
        .select(
            'monthly_income, monthly_budget, next_payday, pay_day, working_days_only, pay_frequency, stretch_horizon_days, currency_code',
        )
        .eq('id', userId)
        .single();

    if (profileErr || !profile) {
        console.warn('[moneyFormPulseLoader] loadDayPulseInputs profile failed', profileErr?.message ?? '');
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
            // reserve — same fetch as the dashboard/Solon so the Today card's
            // allowance never disagrees with what the user sees elsewhere.
            supabase
                .from('subscriptions')
                .select('amount, cycle, billing_day, next_billing_date, is_active, is_sample, currency_code, is_bnpl, bnpl_installment_count, bnpl_installments_paid')
                .eq('user_id', userId)
                .eq('is_active', true),
        ]);

    const totalLocked =
        potsData?.reduce((sum, pot) => sum + Number(pot.amount_locked || 0), 0) || 0;

    const all = transactions || [];

    // Same single source of truth (lib/safeToSpend.ts) as the dashboard and
    // Solon so the Today card's score never disagrees with what the user
    // sees elsewhere in the app.
    const goalReserveInputs = await loadGoalReserveInputs(userId);
    const result = deriveSafeToSpend({
        profile: p,
        transactions: all,
        totalLocked,
        walletBalance,
        now,
        homeCurrency: p.currency_code,
        // Priority-weighted target reservation — the same goals and
        // priorities the dashboard reserves for (lib/goalReserveLoader.ts),
        // so this surface can never quote a different daily figure.
        goals: goalReserveInputs.goals,
        goalPriorityPrefs: goalReserveInputs.prefs,
        reserveForTargets: goalReserveInputs.reserveForTargets,
        subscriptions: activeSubsRows ?? [],
    });

    return {
        todaySpending: result.todaySpending,
        dailyAllowance: result.dailyAllowance,
        goalReservePerDay: result.goalReservePerDay,
        reserveForTargets: goalReserveInputs.reserveForTargets !== false,
        currencyCode: p.currency_code ?? null,
    };
}

/**
 * Shape returned by loadGoalsForMomentum() — mirrors lib/moneyFormPulse.ts's
 * internal (unexported) MomentumGoal alias exactly, since that file is
 * frozen/already-tested and not touched here.
 */
export type MomentumGoalRow = Pick<
    Goal,
    'name' | 'emoji' | 'target_amount' | 'current_amount' | 'is_top_goal' | 'completed_at' | 'currency_code'
>;

/**
 * Active goals for the "Your goals" momentum card. Deliberately has NO
 * `.eq('user_id', ...)` filter — the goals_select RLS policy already returns
 * owned AND shared goals, and filtering client-side by user_id would wrongly
 * drop goals the user was invited into (known repo gotcha — see
 * project_goal_queries_shared_membership memory).
 */
export async function loadGoalsForMomentum(): Promise<MomentumGoalRow[]> {
    const { data, error } = await supabase
        .from('goals')
        .select('name, emoji, target_amount, current_amount, is_top_goal, completed_at, currency_code');

    if (error || !data) return [];
    return data as MomentumGoalRow[];
}
