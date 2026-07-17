import type { SupabaseClient } from '@supabase/supabase-js';
import { calculateDailySafeToSpend, cycleBudgetFromMonthly, getPayCycle, type PaydayProfile } from '../../utils/payCycle';
import { shouldUseStretchMode } from '../../utils/paydayLogic';
import { isCountableSpend } from '../transactionFilters';
import { getManualWalletBalance } from '../wallet';
import { evaluateReactiveTxn, type OutflowTxnLike } from './impulseRules';

type ProfileRow = PaydayProfile & {
    monthly_budget?: number | null;
    stretch_horizon_days?: number | null;
};

interface TxRow {
    id: string;
    amount: number;
    category: string | null;
    created_at: string;
    user_id: string;
}

function safeToSpendAtReference(
    profile: ProfileRow,
    walletBalance: number,
    totalLocked: number,
    referenceAt: Date,
    allTxSinceCycleAnchor: TxRow[],
): number {
    const payCycle = getPayCycle(profile, referenceAt);
    const cycleTx = allTxSinceCycleAnchor.filter(t => {
        const d = new Date(t.created_at);
        return d >= payCycle.cycleStart && d <= referenceAt;
    });
    // Internal pot/goal transfers already affect totalLocked, so excluding
    // them here keeps the safe-to-spend reference consistent with the
    // dashboard math (see lib/transactionFilters.ts).
    const totalSpentThisPayCycle = cycleTx
        .filter(t => isCountableSpend({ amount: t.amount, category: t.category }))
        .reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0);

    const refDay = new Date(referenceAt);
    refDay.setHours(0, 0, 0, 0);
    const todaySpending = allTxSinceCycleAnchor
        .filter(t => {
            const d = new Date(t.created_at);
            return d >= refDay && d <= referenceAt
                && isCountableSpend({ amount: t.amount, category: t.category });
        })
        .reduce((s, t) => s + Math.abs(Number(t.amount)), 0);

    const monthlyBudget = Number(profile.monthly_budget) || 0;
    const daysRemaining = payCycle.daysRemaining;
    const isStretchMode = shouldUseStretchMode(profile);
    const stretchHorizonDays = Number(profile.stretch_horizon_days) || 30;

    if (isStretchMode) {
        // Wallet is already NET of pot money (transfer_to_pot removes it at
        // transfer time) — subtracting totalLocked again double-deducted every
        // stash (audit F4). totalLocked stays in the signature for callers.
        void totalLocked;
        return Math.max(0, walletBalance / Math.max(1, stretchHorizonDays));
    }
    // Weekly/bi-weekly cycles spread a prorated share of the monthly budget —
    // shared rule in utils/payCycle.ts, same as lib/safeToSpend.ts.
    const cycleBudget = cycleBudgetFromMonthly(monthlyBudget, payCycle.cadence);
    return calculateDailySafeToSpend(
        cycleBudget,
        totalSpentThisPayCycle,
        todaySpending,
        daysRemaining,
    );
}

/**
 * Scans the last 7 days of outflows and writes `solon_flags` (+ syncs `transactions`
 * Solon columns when linked). Idempotent per (user_id, transaction_id, rule_code).
 */
export async function runSolonReactiveScan(client: SupabaseClient): Promise<void> {
    const { data: { user } } = await client.auth.getUser();
    if (!user) return;

    const userId = user.id;
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const [{ data: profile, error: profileErr }, { data: txs, error: txErr }, { data: potsData, error: potsErr }] =
        await Promise.all([
            client
                .from('profiles')
                .select(
                    'next_payday, pay_day, working_days_only, pay_frequency, monthly_budget, stretch_horizon_days',
                )
                .eq('id', userId)
                .single(),
            client
                .from('transactions')
                .select('id, amount, category, created_at, user_id')
                .eq('user_id', userId)
                .gte('created_at', since)
                .order('created_at', { ascending: true }),
            client.from('pots').select('amount_locked').eq('user_id', userId).neq('goal_type', 'debt_payoff'),
        ]);

    if (profileErr || !profile) {
        console.warn('[solon-reactive-scan] profile', profileErr?.message ?? 'missing');
        return;
    }
    if (txErr) {
        console.warn('[solon-reactive-scan] transactions', txErr.message);
        return;
    }
    if (potsErr) {
        console.warn('[solon-reactive-scan] pots', potsErr.message);
        return;
    }

    const totalLocked =
        potsData?.reduce((sum, p) => sum + Number(p.amount_locked || 0), 0) || 0;
    const walletBalance = await getManualWalletBalance(userId);

    const longAnchor = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000).toISOString();
    const { data: longTx, error: longErr } = await client
        .from('transactions')
        .select('id, amount, category, created_at, user_id')
        .eq('user_id', userId)
        .gte('created_at', longAnchor)
        .order('created_at', { ascending: true });

    if (longErr) {
        console.warn('[solon-reactive-scan] long tx', longErr.message);
        return;
    }

    const allForSafe = (longTx || []) as TxRow[];
    // isCountableSpend skips Manual Stash / Goal transfers (moving money between
    // user-owned buckets isn't an impulse spend) AND manual balance Adjustment
    // rows — neither must trigger Solon flags (bug: pot deposits / a downward
    // balance adjustment were being flagged as suspicious transactions).
    const windowRows = (txs || []).filter(t =>
        isCountableSpend({ amount: t.amount, category: t.category }),
    ) as TxRow[];

    const outflows7d: OutflowTxnLike[] = windowRows.map(t => ({
        createdAt: new Date(t.created_at),
        category: t.category ?? 'Other',
        amount: Number(t.amount),
    }));

    const rankSev = (s: string) => (s === 'critical' ? 2 : s === 'warn' ? 1 : 0);

    for (const row of windowRows) {
        const createdAt = new Date(row.created_at);
        const absAmount = Math.abs(Number(row.amount));
        const category = row.category ?? 'Other';

        const safeThatDay = safeToSpendAtReference(
            profile as ProfileRow,
            walletBalance,
            totalLocked,
            createdAt,
            allForSafe,
        );

        const hits = evaluateReactiveTxn({
            transactionId: row.id,
            absAmount,
            category,
            createdAt,
            safeToSpendThatDay: safeThatDay,
            windowOutflows: outflows7d,
        });

        if (hits.length === 0) continue;

        for (const hit of hits) {
            const { error: insertFlagErr } = await client.from('solon_flags').insert({
                user_id: userId,
                transaction_id: row.id,
                rule_code: hit.ruleCode,
                severity: hit.severity,
                reason: hit.reason,
                status: 'active',
                metadata: { safe_to_spend_ref: safeThatDay },
            });

            if (insertFlagErr) {
                const ignorable =
                    insertFlagErr.code === '23505' ||
                    insertFlagErr.message.includes('duplicate') ||
                    insertFlagErr.message.includes('unique');
                if (!ignorable) {
                    console.warn('[solon-write-failed] solon_flags insert', insertFlagErr.message);
                }
            }
        }

        const primary = hits.reduce((a, b) => (rankSev(a.severity) >= rankSev(b.severity) ? a : b));

        const { data: existing, error: readErr } = await client
            .from('transactions')
            .select('solon_status')
            .eq('id', row.id)
            .eq('user_id', userId)
            .maybeSingle();

        if (readErr) {
            console.warn('[solon-write-failed] transactions read', readErr.message);
            continue;
        }

        if (existing?.solon_status === 'unflagged') {
            const { error: updErr } = await client
                .from('transactions')
                .update({
                    solon_status: 'flagged_pending',
                    solon_reason: primary.reason,
                    solon_flagged_at: createdAt.toISOString(),
                })
                .eq('id', row.id)
                .eq('user_id', userId)
                .eq('solon_status', 'unflagged');

            if (updErr) {
                console.warn('[solon-write-failed] transactions solon update', updErr.message);
            }
        }
    }
}
