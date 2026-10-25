import { useCallback, useEffect, useState } from 'react';
import { accessRefusalSource } from '../lib/access/accessGateRegistry';
import { translateUiString } from '../lib/i18n/translationStore';
import { Analytics } from '../lib/analytics';
import { convertAmount } from '../lib/exchangeRates';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { enqueue as enqueueOfflineTransaction } from '../lib/offlineQueue';
import { computeSharedRefundCredit } from '../lib/sharedGoalWithdraw';
import { supabase } from '../lib/supabase';
import { isDuplicateTxnInsertError, mintTxnExternalId } from '../lib/txnIdempotency';
import { currencyCodeField, resolveWalletCurrency } from '../lib/walletCurrency';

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
    /** The goal-currency amount the server actually recorded (idempotent path). */
    recorded_amount?: number;
    /** True when this request had already been recorded by an earlier attempt. */
    duplicate?: boolean;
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
 * Resolves the wallet credit for a shared-goal withdraw/undo refund in the
 * VIEWER's profile currency. See computeSharedRefundCredit in
 * lib/sharedGoalWithdraw.ts for the full rationale — in short, the RPC's
 * `withdrawn` field is in the goal's currency, not the viewer's, so a
 * conversion is required whenever the two differ.
 *
 * Never throws: on any lookup/conversion failure this falls back to the
 * unconverted goal-currency amount and logs a warning, so a flaky rate
 * lookup can never block the withdrawal itself (the RPC has already moved
 * the money server-side by this point).
 */
async function resolveSharedRefundCredit(
    userId: string,
    goalId: string,
    withdrawnGoalAmount: number,
): Promise<number> {
    try {
        const [{ data: goalRow }, { data: profileRow }] = await Promise.all([
            supabase.from('goals').select('currency_code').eq('id', goalId).maybeSingle(),
            supabase.from('profiles').select('currency_code').eq('id', userId).maybeSingle(),
        ]);

        const goalCurrency = goalRow?.currency_code || profileRow?.currency_code || 'GBP';
        const profileCurrency = profileRow?.currency_code || goalCurrency;

        if (goalCurrency === profileCurrency) {
            return computeSharedRefundCredit(withdrawnGoalAmount, goalCurrency, profileCurrency, 1);
        }

        const conversion = await convertAmount(1, goalCurrency, profileCurrency);
        const rate = conversion?.rate ?? null;
        if (rate == null) {
            console.warn('[goal-withdraw] no exchange rate available; crediting unconverted goal-currency amount', { goalCurrency, profileCurrency });
        }
        return computeSharedRefundCredit(withdrawnGoalAmount, goalCurrency, profileCurrency, rate);
    } catch (err) {
        console.warn('[goal-withdraw] failed to resolve refund credit currency; crediting unconverted amount', err);
        return withdrawnGoalAmount;
    }
}

/**
 * Resolves the GOAL-currency amount for a personal-goal save when the user
 * types in their profile currency (M2). The `add_personal_goal_savings` RPC
 * increments current_amount by whatever it's handed, so we must convert
 * profile → goal currency BEFORE calling it, or a goal denominated in a
 * different currency than the (later-changed) profile currency accumulates a
 * raw, unconverted mix of numbers.
 *
 * Returns `null` on a rate-lookup failure so the caller can abort the save
 * (mirrors useGoals.addSavings, which refuses the contribution rather than
 * guessing a rate). When the currencies match this is a no-op passthrough and
 * never touches the network.
 */
export async function resolvePersonalSaveGoalAmount(
    userId: string,
    goalId: string,
    typedProfileAmount: number,
): Promise<{ goalAmount: number; goalCurrency: string; profileCurrency: string; profileCurrencySet: boolean } | null> {
    const [{ data: goalRow }, { data: profileRow }] = await Promise.all([
        supabase.from('goals').select('currency_code').eq('id', goalId).maybeSingle(),
        supabase.from('profiles').select('currency_code').eq('id', userId).maybeSingle(),
    ]);

    // record_personal_goal_saving falls back to 'GBP' for a blank profile
    // currency, this resolver to the goal's; callers use the idempotent RPC
    // only when the profile currency is set, so the two can never disagree.
    const profileCurrencySet = !!profileRow?.currency_code;
    const profileCurrency = profileRow?.currency_code || goalRow?.currency_code || 'GBP';
    const goalCurrency = goalRow?.currency_code || profileCurrency;

    if (goalCurrency === profileCurrency) {
        return { goalAmount: typedProfileAmount, goalCurrency, profileCurrency, profileCurrencySet };
    }

    const converted = await convertAmount(typedProfileAmount, profileCurrency, goalCurrency);
    if (!converted) return null;
    return { goalAmount: converted.converted, goalCurrency, profileCurrency, profileCurrencySet };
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
    /** True when the last contributions read FAILED — not the same as "none yet". */
    const [contributionsError, setContributionsError] = useState(false);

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
            setContributionsError(!!error);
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
            opts: { requestId?: string } = {},
        ): Promise<WithdrawResult> => {
            if (!goalIdArg || !amount || amount <= 0) {
                return { success: false, error: 'invalid_amount' };
            }
            // Free Pro (the 14-day pilot): a contribution is new work. Refused before it moves a
            // balance whose ledger row the server would refuse; the callers show `message`.
            const refusal = accessRefusalSource('coreWrite');
            if (refusal) return { success: false, error: 'access_required', message: translateUiString(refusal) };

            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return { success: false, error: 'not_authenticated' };

            // M2: convert the typed profile-currency amount into the goal's
            // currency before the RPC (add_personal_goal_savings increments
            // current_amount by p_amount verbatim). No-op — and no network —
            // when goal currency == profile currency, which is the common case.
            const conv = await resolvePersonalSaveGoalAmount(user.id, goalIdArg, amount);
            if (!conv) {
                return {
                    success: false,
                    error: 'conversion_failed',
                    message: 'We could not fetch the exchange rate. Please try again in a moment.',
                };
            }
            if (conv.goalAmount <= 0) {
                return {
                    success: false,
                    error: 'invalid_amount',
                    message: 'After conversion the amount rounded to zero. Try a larger amount.',
                };
            }

            // Idempotent path (goal coach review sheet): ONE transaction records
            // the contribution, debits the wallet and writes the audit row, keyed
            // by the request id the sheet minted when it opened. A retry after a
            // lost response returns the stored contribution and changes nothing.
            // Falls through to the legacy calls when the RPC is not deployed, or
            // when the profile has no currency (the RPC would refuse it).
            if (opts.requestId && conv.profileCurrencySet) {
                const rate = conv.goalCurrency === conv.profileCurrency ? 1 : conv.goalAmount / amount;
                const { data: rec, error: recErr } = await supabase.rpc('record_personal_goal_saving', {
                    p_goal_id: goalIdArg,
                    p_goal_amount: conv.goalAmount,
                    p_source_amount: amount,
                    p_source_currency: conv.profileCurrency,
                    p_exchange_rate: rate,
                    p_request_id: opts.requestId,
                });
                const missingRpc = recErr && (recErr.code === 'PGRST202' || recErr.code === '42883');
                if (!missingRpc) {
                    if (recErr || !rec?.success) {
                        console.error('[goal-withdraw-failed] record_personal_goal_saving', recErr || rec);
                        return {
                            success: false,
                            error: rec?.error || recErr?.message || 'rpc_failed',
                            message: rec?.message,
                        };
                    }
                    emitDashboardInvalidate('goal-save');
                    await fetchContributions();
                    if (!rec.duplicate) {
                        Analytics.goalSavingsAdded({ is_shared: false, source: 'custom', amount_bucket: amountBucket(amount) });
                    }
                    return {
                        success: true,
                        new_total: Number(rec.new_total) || 0,
                        recorded_amount: Number(rec.recorded_amount) || conv.goalAmount,
                        duplicate: !!rec.duplicate,
                        contribution_id: typeof rec.contribution_id === 'string' ? rec.contribution_id : undefined,
                    };
                }
            }

            const { data, error } = await supabase.rpc('add_personal_goal_savings', {
                p_goal_id: goalIdArg,
                p_amount: conv.goalAmount,
            });

            if (error || !data?.success) {
                console.error('[goal-withdraw-failed] add_personal_goal_savings', error || data);
                return {
                    success: false,
                    error: data?.error || error?.message || 'rpc_failed',
                    message: data?.message,
                };
            }

            // M1: debit the REAL spendable wallet by the SOURCE amount the user
            // typed (profile currency), via the atomic delta RPC. The mirror
            // transactions row below is audit-only (category 'Goal' → excluded
            // from spend) and never moves manual_wallet_balance by itself, so
            // without this the goal grows while the wallet never drops.
            // NON-FATAL (bug-164): the contribution RPC is the source of truth;
            // a failed debit logs but never retries the whole action.
            // Order: contribution RPC → wallet adjust → mirror insert.
            const { error: walletError } = await supabase.rpc('adjust_wallet_balance', {
                p_user_id: user.id,
                p_delta: -Math.abs(amount),
            });
            if (walletError) {
                console.warn('[goal-withdraw] wallet debit after save failed (contribution already saved)', walletError);
            }

            // bug-164: destructure { error } on every Supabase write and log.
            // Wallet transaction failure is non-fatal: the contribution row is
            // still the source of truth for undo, but we let the caller know
            // via the returned boolean.
            // ONE idempotency key for this mirror row, shared by the first
            // attempt, the retry below AND the offline-queue replay: a lost
            // response can no longer leave two "Saved to …" rows in history.
            const txExternalId = mintTxnExternalId();
            const txPayload = {
                user_id: user.id,
                amount: -Math.abs(amount),
                type: 'expense' as const, // money leaving the wallet into the goal → debit balance
                merchant: `Saved to ${meta.name || 'Goal'}`,
                category: 'Goal',
                created_at: new Date().toISOString(),
                external_id: txExternalId,
                ...currencyCodeField(conv.profileCurrency), // the typed amount's currency
            };

            let { error: txError } = await supabase.from('transactions').insert(txPayload);

            if (txError && isDuplicateTxnInsertError(txError, { sentExternalId: true })) {
                // The first attempt actually landed and only its response was
                // lost — the row exists. Nothing to retry, nothing to enqueue.
                txError = null;
            } else if (txError) {
                console.warn('[goal-withdraw] transaction insert after save failed, retrying once', txError);
                ({ error: txError } = await supabase.from('transactions').insert(txPayload));
                if (txError && isDuplicateTxnInsertError(txError, { sentExternalId: true })) {
                    txError = null;
                }
            }

            if (txError) {
                // The RPC already moved the money (goal + wallet trigger source of
                // truth is the contribution row), so we still report success —
                // but the wallet-facing transactions row is missing. Queue it for
                // replay the same way the offline QuickExpense path does, so it
                // syncs next time connectivity/flush runs instead of being dropped
                // silently.
                console.warn('[goal-withdraw] transaction insert after save failed twice; enqueueing for offline replay', txError);
                try {
                    await enqueueOfflineTransaction({
                        // Same key as both online attempts, so the flush's
                        // insert is dedup'd server-side if one of them landed.
                        // (txnExternalIdForLocalId is a no-op on a prefixed id.)
                        localId: txExternalId,
                        user_id: user.id,
                        amount: txPayload.amount,
                        merchant: txPayload.merchant,
                        category: txPayload.category,
                        created_at: txPayload.created_at,
                        queued_at: new Date().toISOString(),
                        type: txPayload.type,
                        currency_code: txPayload.currency_code,
                        // Replay only re-inserts the audit transactions row: the
                        // online path already fired adjust_wallet_balance above
                        // (independent of this mirror row), so the flush must NOT
                        // adjust the wallet again or the save would debit twice.
                        skipWalletAdjust: true,
                    });
                } catch (enqueueErr) {
                    console.warn('[goal-withdraw] failed to enqueue transaction for offline replay', enqueueErr);
                }
            }

            // The home ring and balance move from this; realtime alone is not guaranteed.
            emitDashboardInvalidate('goal-save');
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
            // Before any money moves, so a slow lookup never sits between them.
            const walletCurrency = await resolveWalletCurrency(supabase, user.id);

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

            // M2: refunded_amount is in the GOAL's currency. The wallet credit
            // must be in the viewer's profile currency — convert goal → profile
            // (same helper the shared path uses; no-op when they match).
            const walletCredit = await resolveSharedRefundCredit(user.id, goalIdArg, refunded);

            // M1: credit the REAL spendable wallet via the atomic delta RPC. The
            // positive transactions row below is audit-only and never moves the
            // balance by itself. NON-FATAL: log on failure, never retry.
            // Order: withdraw RPC → wallet adjust → mirror insert.
            const { error: walletError } = await supabase.rpc('adjust_wallet_balance', {
                p_user_id: user.id,
                p_delta: Math.abs(walletCredit),
            });
            if (walletError) {
                console.error('[goal-withdraw-failed] wallet credit after withdraw', walletError);
            }

            // Positive transaction — returns funds to safe-to-spend (tracking
            // only; no real bank transfer per spec Q1).
            const { error: txError } = await supabase.from('transactions').insert({
                user_id: user.id,
                amount: Math.abs(walletCredit),
                type: 'income', // money returning to the wallet → credit balance
                merchant: `Refunded from ${meta.name || 'Goal'}`,
                category: 'Goal',
                created_at: new Date().toISOString(),
                // Dedup key: this row has no retry of its own, but a
                // transport-level retry (or a double-fired handler) can
                // still reach the server twice — the unique index makes
                // the second one a no-op instead of a second refund row.
                external_id: mintTxnExternalId(),
                // walletCredit is in the wallet currency (resolveSharedRefundCredit).
                ...currencyCodeField(walletCurrency),
            });

            // A 23505 here is success, not failure: the row is already there.
            if (txError && !isDuplicateTxnInsertError(txError, { sentExternalId: true })) {
                console.error('[goal-withdraw-failed] transaction insert after withdraw', txError);
            }

            emitDashboardInvalidate('goal-withdraw');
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
            // Before any money moves, so a slow lookup never sits between them.
            const walletCurrency = await resolveWalletCurrency(supabase, user.id);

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
                // M2: refunded_amount is goal-currency; convert to the viewer's
                // profile currency for the wallet credit (no-op when they match).
                const walletCredit = await resolveSharedRefundCredit(user.id, goalIdArg, refunded);

                // M1: credit the REAL spendable wallet via the atomic delta RPC.
                // The transactions row is audit-only. NON-FATAL: log, never retry.
                const { error: walletError } = await supabase.rpc('adjust_wallet_balance', {
                    p_user_id: user.id,
                    p_delta: Math.abs(walletCredit),
                });
                if (walletError) {
                    console.error('[goal-withdraw-failed] wallet credit after undo', walletError);
                }

                const { error: txError } = await supabase.from('transactions').insert({
                    user_id: user.id,
                    amount: Math.abs(walletCredit),
                    type: 'income', // money returning to the wallet → credit balance
                    merchant: `Refunded from ${meta.name || 'Goal'}`,
                    category: 'Goal',
                    created_at: new Date().toISOString(),
                    // Dedup key: this row has no retry of its own, but a
                    // transport-level retry (or a double-fired handler) can
                    // still reach the server twice — the unique index makes
                    // the second one a no-op instead of a second refund row.
                    external_id: mintTxnExternalId(),
                    // walletCredit is in the wallet currency (resolveSharedRefundCredit).
                    ...currencyCodeField(walletCurrency),
                });

                // A 23505 here is success, not failure: the row is already there.
                if (txError && !isDuplicateTxnInsertError(txError, { sentExternalId: true })) {
                    console.error('[goal-withdraw-failed] transaction insert after undo', txError);
                }
            }

            emitDashboardInvalidate('goal-undo');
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
            // Before any money moves, so a slow lookup never sits between them.
            const walletCurrency = await resolveWalletCurrency(supabase, user.id);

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

            const withdrawnGoalAmount = Number(data.withdrawn) || amount;
            // Wallet credit MUST be in the viewer's profile currency — the RPC's
            // `withdrawn` is in the goal's currency and `refunded_source_amount`
            // is in the contribution's own source currency, neither of which
            // matches the viewer's wallet denomination for cross-currency saves.
            const walletCredit = await resolveSharedRefundCredit(user.id, goalIdArg, withdrawnGoalAmount);

            // M1: credit the REAL spendable wallet via the atomic delta RPC. The
            // mirror transactions row is audit-only and never moves the balance
            // itself, so without this the shared withdrawal never returned the
            // money to safe-to-spend. NON-FATAL: log, never retry.
            // Order: withdraw RPC → wallet adjust → mirror insert.
            const { error: walletError } = await supabase.rpc('adjust_wallet_balance', {
                p_user_id: user.id,
                p_delta: Math.abs(walletCredit),
            });
            if (walletError) {
                console.error('[goal-withdraw-failed] wallet credit after shared withdraw', walletError);
            }

            const { error: txError } = await supabase.from('transactions').insert({
                user_id: user.id,
                amount: Math.abs(walletCredit),
                type: 'income', // money returning to the wallet → credit balance
                merchant: `Refunded from ${meta.name || 'Shared goal'}`,
                category: 'Goal',
                created_at: new Date().toISOString(),
                // Dedup key: this row has no retry of its own, but a
                // transport-level retry (or a double-fired handler) can
                // still reach the server twice — the unique index makes
                // the second one a no-op instead of a second refund row.
                external_id: mintTxnExternalId(),
                // walletCredit is in the wallet currency (resolveSharedRefundCredit).
                ...currencyCodeField(walletCurrency),
            });

            // A 23505 here is success, not failure: the row is already there.
            if (txError && !isDuplicateTxnInsertError(txError, { sentExternalId: true })) {
                console.error('[goal-withdraw-failed] transaction insert after shared withdraw', txError);
            }

            emitDashboardInvalidate('shared-goal-withdraw');
            await fetchContributions();
            Analytics.goalWithdrawn({ is_shared: true });

            return {
                success: true,
                refunded_amount: withdrawnGoalAmount,
                refunded_source_amount: Number(data.refunded_source_amount) || withdrawnGoalAmount,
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
            // Before any money moves, so a slow lookup never sits between them.
            const walletCurrency = await resolveWalletCurrency(supabase, user.id);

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

            const withdrawnGoalAmount = Number(data.withdrawn) || 0;
            const refundedSource = Number(data.refunded_source_amount) || 0;

            if (withdrawnGoalAmount > 0) {
                // Wallet credit MUST be in the viewer's profile currency — see
                // resolveSharedRefundCredit above and withdrawShared for the
                // full rationale on why `withdrawn`/`refunded_source_amount`
                // alone aren't safe to credit directly.
                const walletCredit = await resolveSharedRefundCredit(user.id, goalIdArg, withdrawnGoalAmount);

                // M1: credit the REAL spendable wallet via the atomic delta RPC.
                // The mirror transactions row is audit-only. NON-FATAL: log,
                // never retry. Order: withdraw RPC → wallet adjust → mirror insert.
                const { error: walletError } = await supabase.rpc('adjust_wallet_balance', {
                    p_user_id: user.id,
                    p_delta: Math.abs(walletCredit),
                });
                if (walletError) {
                    console.error('[goal-withdraw-failed] wallet credit after shared undo', walletError);
                }

                const { error: txError } = await supabase.from('transactions').insert({
                    user_id: user.id,
                    amount: Math.abs(walletCredit),
                    type: 'income', // money returning to the wallet → credit balance
                    merchant: `Refunded from ${meta.name || 'Shared goal'}`,
                    category: 'Goal',
                    created_at: new Date().toISOString(),
                    // Dedup key: this row has no retry of its own, but a
                    // transport-level retry (or a double-fired handler) can
                    // still reach the server twice — the unique index makes
                    // the second one a no-op instead of a second refund row.
                    external_id: mintTxnExternalId(),
                    // walletCredit is in the wallet currency (resolveSharedRefundCredit).
                    ...currencyCodeField(walletCurrency),
                });

                // A 23505 here is success, not failure: the row is already there.
                if (txError && !isDuplicateTxnInsertError(txError, { sentExternalId: true })) {
                    console.error('[goal-withdraw-failed] transaction insert after shared undo', txError);
                }
            }

            emitDashboardInvalidate('shared-goal-undo');
            await fetchContributions();
            Analytics.goalWithdrawn({ is_shared: true });

            return {
                success: true,
                refunded_amount: withdrawnGoalAmount,
                refunded_source_amount: refundedSource,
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
        contributionsError,
        refetch: fetchContributions,
        saveToGoal,
        withdrawFree,
        undoContribution,
        withdrawShared,
        undoSharedContribution,
    };
}
