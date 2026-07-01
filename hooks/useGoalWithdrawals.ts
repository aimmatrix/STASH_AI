import { useCallback, useEffect, useState } from 'react';
import { Analytics } from '../lib/analytics';
import { supabase } from '../lib/supabase';

function amountBucket(amount: number): string {
    if (amount < 10) return 'under_10';
    if (amount < 50) return '10_49';
    if (amount < 100) return '50_99';
    if (amount < 500) return '100_499';
    return '500_plus';
}

/**
 * Contribution row scoped to the viewer (their own saves against a goal).
 * Mirrors the shape returned by a direct SELECT from goal_contributions
 * filtered by contributor_id = auth.uid().
 */
export interface PersonalGoalContribution {
    id: string;
    goal_id: string;
    contributor_id: string;
    amount: number;
    withdrawn_amount: number;
    fully_withdrawn_at: string | null;
    note: string | null;
    source_amount?: number | null;
    source_currency?: string | null;
    exchange_rate?: number | null;
    created_at: string;
}

interface WithdrawResult {
    success: boolean;
    refunded_amount?: number;
    new_total?: number;
    error?: string;
    message?: string;
    refunded_source_amount?: number;
    refunded_source_currency?: string;
    /**
     * Newly created goal_contributions.id for save operations. Exposed so the
     * caller can issue the sub_goal_id earmark follow-up UPDATE (Phase 02 D-18).
     */
    contribution_id?: string;
}

export interface GoalWithdrawal {
    id: string;
    goal_id: string;
    withdrawer_id: string;
    contribution_id: string;
    amount: number;
    source_amount: number;
    source_currency: string | null;
    exchange_rate: number | null;
    created_at: string;
}

/**
 * Personal-goal withdrawals + per-contribution undo.
 *
 * Implements spec sections 1.1 / 1.2 on the client side:
 *  • `saveToGoal` — backwards-compatible replacement for the inline
 *    add-savings flow. Writes via `add_personal_goal_savings` RPC so the
 *    deposit is reversible. Still writes the wallet transaction client-side
 *    to preserve the balance-trigger contract (that's the existing pattern
 *    in hooks/useGoals.ts::addSavings).
 *  • `withdrawFree` — free-amount FIFO withdraw across the viewer's own
 *    contributions for this goal, oldest-first. Each slice uses the frozen
 *    rate from the original contribution row.
 *  • `undoContribution` — single-row undo. Refunds the full remaining slice
 *    for the given contribution id.
 *  • Subscribes to `goal_contributions` realtime so the per-row list stays
 *    in sync when another device writes a save/withdraw.
 */
export function useGoalWithdrawals(goalId: string | null | undefined) {
    const [contributions, setContributions] = useState<PersonalGoalContribution[]>([]);
    const [withdrawals, setWithdrawals] = useState<GoalWithdrawal[]>([]);
    const [loading, setLoading] = useState(false);
    const [viewerId, setViewerId] = useState<string | null>(null);

    const fetchContributions = useCallback(async () => {
        if (!goalId) {
            setContributions([]);
            setWithdrawals([]);
            return;
        }
        setLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                setContributions([]);
                setWithdrawals([]);
                setViewerId(null);
                return;
            }
            setViewerId(user.id);

            const [{ data, error }, withdrawalRes] = await Promise.all([
                supabase
                .from('goal_contributions')
                    .select('id, goal_id, contributor_id, amount, withdrawn_amount, fully_withdrawn_at, note, source_amount, source_currency, exchange_rate, created_at')
                .eq('goal_id', goalId)
                .eq('contributor_id', user.id)
                    .order('created_at', { ascending: true }),
                supabase
                    .from('goal_withdrawals')
                    .select('id, goal_id, withdrawer_id, contribution_id, amount, source_amount, source_currency, exchange_rate, created_at')
                    .eq('goal_id', goalId)
                    .eq('withdrawer_id', user.id)
                    .order('created_at', { ascending: false }),
            ]);

            if (error) {
                console.error('[goal-withdraw-failed] fetch contributions', error);
            }
            if (withdrawalRes.error) {
                console.error('[goal-withdraw-failed] fetch withdrawals', withdrawalRes.error);
            }

            setContributions(
                (data || []).map((row) => ({
                    id: row.id,
                    goal_id: row.goal_id,
                    contributor_id: row.contributor_id,
                    amount: Number(row.amount) || 0,
                    withdrawn_amount: Number(row.withdrawn_amount) || 0,
                    fully_withdrawn_at: row.fully_withdrawn_at,
                    note: row.note,
                    source_amount: row.source_amount == null ? null : Number(row.source_amount),
                    source_currency: row.source_currency,
                    exchange_rate: row.exchange_rate == null ? null : Number(row.exchange_rate),
                    created_at: row.created_at,
                })),
            );
            setWithdrawals(
                (withdrawalRes.data || []).map((row) => ({
                    id: row.id,
                    goal_id: row.goal_id,
                    withdrawer_id: row.withdrawer_id,
                    contribution_id: row.contribution_id,
                    amount: Number(row.amount) || 0,
                    source_amount: Number(row.source_amount) || 0,
                    source_currency: row.source_currency,
                    exchange_rate: row.exchange_rate == null ? null : Number(row.exchange_rate),
                    created_at: row.created_at,
                })),
            );
        } finally {
            setLoading(false);
        }
    }, [goalId]);

    useEffect(() => {
        fetchContributions();
    }, [fetchContributions]);

    // Realtime backstop: pick up writes from other devices and, crucially,
    // any writes the RPCs make that aren't reflected in local state yet.
    useEffect(() => {
        if (!goalId || !viewerId) return;

        const channel = supabase
            .channel(`goal-withdrawals-${goalId}-${viewerId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'goal_contributions', filter: `goal_id=eq.${goalId}` },
                () => fetchContributions(),
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'goal_withdrawals', filter: `goal_id=eq.${goalId}` },
                () => fetchContributions(),
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [goalId, viewerId, fetchContributions]);

    /**
     * Add a reversible save to a personal goal.
     *
     * Two-step write (mirrors the existing useGoals.addSavings pattern so
     * the wallet balance trigger still fires on the user's own profile):
     *   1. RPC `add_personal_goal_savings` — bumps current_amount + inserts a
     *      goal_contributions row in one transaction.
     *   2. Client INSERT into `transactions` — feeds the balance trigger so
     *      safe-to-spend updates. If this step fails we surface the error
     *      but don't roll back the goal (the contribution row is still the
     *      source of truth for undo).
     */
    const saveToGoal = useCallback(
        async (
            goalIdArg: string,
            amount: number,
            meta: { name: string; emoji?: string },
        ): Promise<WithdrawResult> => {
            if (!goalIdArg || !amount || amount <= 0) {
                return { success: false, error: 'invalid_amount' };
            }

            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return { success: false, error: 'not_authenticated' };

            const { data, error } = await supabase.rpc('add_personal_goal_savings', {
                p_goal_id: goalIdArg,
                p_amount: amount,
            });

            if (error || !data?.success) {
                console.error('[goal-withdraw-failed] add_personal_goal_savings', error || data);
                return {
                    success: false,
                    error: data?.error || error?.message || 'rpc_failed',
                    message: data?.message,
                };
            }

            // bug-164: destructure { error } on every Supabase write and log.
            // Wallet transaction failure is non-fatal: the contribution row is
            // still the source of truth for undo, but we let the caller know
            // via the returned boolean.
            const { error: txError } = await supabase.from('transactions').insert({
                user_id: user.id,
                amount: -Math.abs(amount),
                type: 'expense', // money leaving the wallet into the goal → debit balance
                merchant: `Saved to ${meta.name || 'Goal'}`,
                category: 'Goal',
                created_at: new Date().toISOString(),
            });

            if (txError) {
                console.error('[goal-withdraw-failed] transaction insert after save', txError);
            }

            await fetchContributions();
            Analytics.goalSavingsAdded({
                is_shared: false,
                source: 'custom',
                amount_bucket: amountBucket(amount),
            });

            return {
                success: true,
                new_total: Number(data.new_total) || 0,
                contribution_id: typeof data.contribution_id === 'string'
                    ? data.contribution_id
                    : undefined,
            };
        },
        [fetchContributions],
    );

    /**
     * Free-amount withdraw. FIFO-slices across caller's own contributions
     * oldest-first and writes a positive `transactions` row for the refund.
     */
    const withdrawFree = useCallback(
        async (
            goalIdArg: string,
            amount: number,
            meta: { name: string },
        ): Promise<WithdrawResult> => {
            if (!goalIdArg || !amount || amount <= 0) {
                return { success: false, error: 'invalid_amount' };
            }

            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return { success: false, error: 'not_authenticated' };

            const { data, error } = await supabase.rpc('withdraw_personal_goal', {
                p_goal_id: goalIdArg,
                p_amount: amount,
                p_contribution_id: null,
            });

            if (error || !data?.success) {
                console.error('[goal-withdraw-failed] withdraw_personal_goal (free)', error || data);
                return {
                    success: false,
                    error: data?.error || error?.message || 'rpc_failed',
                    message: data?.message,
                };
            }

            const refunded = Number(data.refunded_amount) || amount;

            // Positive transaction — returns funds to safe-to-spend (tracking
            // only; no real bank transfer per spec Q1).
            const { error: txError } = await supabase.from('transactions').insert({
                user_id: user.id,
                amount: Math.abs(refunded),
                type: 'income', // money returning to the wallet → credit balance
                merchant: `Refunded from ${meta.name || 'Goal'}`,
                category: 'Goal',
                created_at: new Date().toISOString(),
            });

            if (txError) {
                console.error('[goal-withdraw-failed] transaction insert after withdraw', txError);
            }

            await fetchContributions();
            Analytics.goalWithdrawn({ is_shared: false });

            return {
                success: true,
                refunded_amount: refunded,
                new_total: Number(data.new_total) || 0,
            };
        },
        [fetchContributions],
    );

    /**
     * Per-row undo. Refunds the full remaining slice on a single
     * contribution row.
     */
    const undoContribution = useCallback(
        async (
            goalIdArg: string,
            contributionId: string,
            meta: { name: string },
        ): Promise<WithdrawResult> => {
            if (!goalIdArg || !contributionId) {
                return { success: false, error: 'invalid_args' };
            }

            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return { success: false, error: 'not_authenticated' };

            const { data, error } = await supabase.rpc('withdraw_personal_goal', {
                p_goal_id: goalIdArg,
                p_amount: null,
                p_contribution_id: contributionId,
            });

            if (error || !data?.success) {
                console.error('[goal-withdraw-failed] withdraw_personal_goal (row)', error || data);
                return {
                    success: false,
                    error: data?.error || error?.message || 'rpc_failed',
                    message: data?.message,
                };
            }

            const refunded = Number(data.refunded_amount) || 0;

            if (refunded > 0) {
                const { error: txError } = await supabase.from('transactions').insert({
                    user_id: user.id,
                    amount: Math.abs(refunded),
                    type: 'income', // money returning to the wallet → credit balance
                    merchant: `Refunded from ${meta.name || 'Goal'}`,
                    category: 'Goal',
                    created_at: new Date().toISOString(),
                });

                if (txError) {
                    console.error('[goal-withdraw-failed] transaction insert after undo', txError);
                }
            }

            await fetchContributions();
            Analytics.goalWithdrawn({ is_shared: false });

            return {
                success: true,
                refunded_amount: refunded,
                new_total: Number(data.new_total) || 0,
            };
        },
        [fetchContributions],
    );

    const withdrawShared = useCallback(
        async (
            goalIdArg: string,
            amount: number,
            meta: { name: string },
        ): Promise<WithdrawResult> => {
            if (!goalIdArg || !amount || amount <= 0) {
                return { success: false, error: 'invalid_amount' };
            }

            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return { success: false, error: 'not_authenticated' };

            const { data, error } = await supabase.rpc('withdraw_shared_goal_contribution', {
                p_goal_id: goalIdArg,
                p_amount: amount,
                p_contribution_id: null,
            });

            if (error || !data?.success) {
                console.error('[goal-withdraw-failed] withdraw_shared_goal_contribution', error || data);
                return {
                    success: false,
                    error: data?.error || error?.message || 'rpc_failed',
                    message: data?.message,
                };
            }

            const refunded = Number(data.refunded_source_amount ?? data.withdrawn ?? amount) || amount;

            const { error: txError } = await supabase.from('transactions').insert({
                user_id: user.id,
                amount: Math.abs(refunded),
                type: 'income', // money returning to the wallet → credit balance
                merchant: `Refunded from ${meta.name || 'Shared goal'}`,
                category: 'Goal',
                created_at: new Date().toISOString(),
            });

            if (txError) {
                console.error('[goal-withdraw-failed] transaction insert after shared withdraw', txError);
            }

            await fetchContributions();
            Analytics.goalWithdrawn({ is_shared: true });

            return {
                success: true,
                refunded_amount: Number(data.withdrawn) || amount,
                refunded_source_amount: refunded,
                refunded_source_currency: data.refunded_source_currency,
                new_total: Number(data.new_total) || 0,
            };
        },
        [fetchContributions],
    );

    const undoSharedContribution = useCallback(
        async (
            goalIdArg: string,
            contributionId: string,
            meta: { name: string },
        ): Promise<WithdrawResult> => {
            if (!goalIdArg || !contributionId) {
                return { success: false, error: 'invalid_args' };
            }

            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return { success: false, error: 'not_authenticated' };

            const { data, error } = await supabase.rpc('withdraw_shared_goal_contribution', {
                p_goal_id: goalIdArg,
                p_amount: null,
                p_contribution_id: contributionId,
            });

            if (error || !data?.success) {
                console.error('[goal-withdraw-failed] undo shared contribution', error || data);
                return {
                    success: false,
                    error: data?.error || error?.message || 'rpc_failed',
                    message: data?.message,
                };
            }

            const refunded = Number(data.refunded_source_amount ?? data.withdrawn ?? 0) || 0;
            if (refunded > 0) {
                const { error: txError } = await supabase.from('transactions').insert({
                    user_id: user.id,
                    amount: Math.abs(refunded),
                    type: 'income', // money returning to the wallet → credit balance
                    merchant: `Refunded from ${meta.name || 'Shared goal'}`,
                    category: 'Goal',
                    created_at: new Date().toISOString(),
                });

                if (txError) {
                    console.error('[goal-withdraw-failed] transaction insert after shared undo', txError);
                }
            }

            await fetchContributions();
            Analytics.goalWithdrawn({ is_shared: true });

            return {
                success: true,
                refunded_amount: Number(data.withdrawn) || 0,
                refunded_source_amount: refunded,
                refunded_source_currency: data.refunded_source_currency,
                new_total: Number(data.new_total) || 0,
            };
        },
        [fetchContributions],
    );

    return {
        contributions,
        withdrawals,
        loading,
        viewerId,
        refetch: fetchContributions,
        saveToGoal,
        withdrawFree,
        undoContribution,
        withdrawShared,
        undoSharedContribution,
    };
}
