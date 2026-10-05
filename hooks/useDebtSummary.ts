// hooks/useDebtSummary.ts
//
// The debt half of the dashboard's data, on its own.
//
// useDashboardData builds the same DebtSummary, but it is a ~1,700-line hook
// that fetches profile, transactions, budgets, goals, subscriptions, bank rows,
// exchange rates and more, and writes a cached dashboard snapshot. Mounting it
// from the pushed /debts screen would re-run all of that (and fight the
// dashboard's own cache) to render three numbers. This hook makes exactly the
// three reads the debt surface needs and derives the summary identically —
// same pot filter, same weighted APR, same Debt Payment history, same
// summarizeOverdrafts over visible TRANSACTION accounts.

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { summarizeOverdrafts, type OverdraftCostSummary } from '../lib/overdraftCost';
import type { DebtRow, DebtSummary } from './useDashboardData';

interface UseDebtSummaryResult {
    summary: DebtSummary | null;
    loading: boolean;
    error: string | null;
    refetch: () => void;
}

export function useDebtSummary(homeCurrency: string): UseDebtSummaryResult {
    const { user } = useAuth();
    const [summary, setSummary] = useState<DebtSummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!user) {
            setSummary(null);
            setLoading(false);
            return;
        }
        setError(null);
        try {
            const [pots, payments, banks] = await Promise.all([
                supabase
                    .from('pots')
                    .select('id, name, amount_locked, goal_type, interest_rate, minimum_payment, strategy')
                    .eq('user_id', user.id)
                    .eq('goal_type', 'debt_payoff'),
                // Unbounded by date on purpose: cleared debt pots are deleted,
                // so a windowed fetch would silently reset "paid off so far".
                supabase
                    .from('transactions')
                    .select('amount, created_at')
                    .eq('user_id', user.id)
                    .eq('category', 'Debt Payment'),
                supabase
                    .from('bank_accounts')
                    .select('id, account_name, account_type, balance_minor, currency, overdraft_minor, apr')
                    .eq('user_id', user.id)
                    .eq('is_hidden', false),
            ]);

            // Fail closed like useDashboardData: a half-loaded summary would show
            // a different overdraft line or paid-off total than the dashboard.
            if (pots.error) throw pots.error;
            if (payments.error) throw payments.error;
            if (banks.error) throw banks.error;

            const debtPots = (pots.data ?? []) as Array<{
                id: string;
                name: string | null;
                amount_locked: number | string | null;
                interest_rate: number | string | null;
                minimum_payment: number | string | null;
                strategy: 'avalanche' | 'snowball' | null;
            }>;

            const totalDebt = debtPots.reduce((sum, p) => sum + Number(p.amount_locked || 0), 0);
            const totalMinimums = debtPots.reduce((sum, p) => sum + Number(p.minimum_payment || 0), 0);

            const debts: DebtRow[] = debtPots.map(p => ({
                id: p.id,
                name: (p.name || 'Debt').trim(),
                balance: Number(p.amount_locked || 0),
                interestRate: Number(p.interest_rate || 0),
                minimumPayment: Number(p.minimum_payment || 0),
                strategy: p.strategy === 'snowball' ? 'snowball' : 'avalanche',
            }));
            debts.sort((a, b) => b.interestRate - a.interestRate);

            const weightedAvgApr = totalDebt > 0
                ? debts.reduce((acc, d) => acc + d.balance * d.interestRate, 0) / totalDebt
                : null;

            // Payments are stored as NEGATIVE amounts (an outflow). A stray
            // positive row would otherwise SUBTRACT from progress.
            const startOfMonth = new Date();
            startOfMonth.setDate(1);
            startOfMonth.setHours(0, 0, 0, 0);
            let totalPaidOff = 0;
            let paidThisMonth = 0;
            for (const row of (payments.data ?? []) as Array<{ amount: number | string | null; created_at: string | null }>) {
                const amount = Number(row.amount);
                if (!Number.isFinite(amount) || amount >= 0) continue;
                const paid = Math.abs(amount);
                totalPaidOff += paid;
                if (row.created_at && new Date(row.created_at) >= startOfMonth) {
                    paidThisMonth += paid;
                }
            }

            // Current accounts only: a negative CREDIT_CARD balance means a
            // credit balance, and SAVINGS accounts have no overdraft facility.
            const overdraftCost: OverdraftCostSummary | null = summarizeOverdrafts(
                ((banks.data ?? []) as Array<{
                    id: string;
                    account_name: string | null;
                    account_type: string | null;
                    balance_minor: number | null;
                    currency: string | null;
                    overdraft_minor: number | null;
                    apr: number | null;
                }>)
                    .filter(a => a.account_type === 'TRANSACTION')
                    .map(a => ({
                        // id + name let the overdraft tile open the account that owns it.
                        id: a.id,
                        name: a.account_name,
                        balance_minor: Number(a.balance_minor) || 0,
                        overdraft_minor: a.overdraft_minor == null ? null : Number(a.overdraft_minor),
                        apr: a.apr == null ? null : Number(a.apr),
                        currency: a.currency || homeCurrency || 'GBP',
                    })),
                homeCurrency || 'GBP',
            );

            setSummary({
                totalDebt,
                totalMinimums,
                debts,
                weightedAvgApr,
                totalPaidOff,
                paidThisMonth,
                overdraftCost,
            });
        } catch (err) {
            console.warn('[useDebtSummary] load failed:', err);
            setError(err instanceof Error ? err.message : 'Could not load debts.');
        } finally {
            setLoading(false);
        }
    }, [user, homeCurrency]);

    useEffect(() => {
        void load();
    }, [load]);

    const refetch = useCallback(() => {
        void load();
    }, [load]);

    return { summary, loading, error, refetch };
}
