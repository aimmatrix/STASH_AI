// lib/categorySpend30d.ts
//
// Real per-category spend over the trailing 30 days for the signed-in user,
// for the EditBudgetModal "Last 30 days: £X" row hints (Revolut-style budget
// allocation editor, 2026-07-22 feedback batch).
//
// Queries `transactions` directly rather than reusing hooks/useActivityFeed,
// which caps at 100 rows and would silently undercount spend for
// transaction-heavy accounts. Mirrors the monthly category-spend aggregation
// in hooks/useDashboardData.ts (~lines 889-921): isCountableSpend (real
// outflow, not an internal pot/goal transfer or wallet adjustment),
// isForeignLinkedTxn (exclude linked-account rows in a foreign currency —
// they can't be summed into a home-currency total without FX conversion we
// don't carry on the row), and canonicalizeTransactionCategory (fold
// freeform/legacy category names onto the canonical 10).

import { supabase } from './supabase';
import { canonicalizeTransactionCategory } from './budgetCategories';
import { isCountableSpend, isForeignLinkedTxn } from './transactionFilters';

interface Spend30dRow {
    amount: number | string | null;
    category: string | null;
    bank_account_id?: string | null;
    currency_code?: string | null;
    // Needed by isCountableSpend → isLinkedCreditCardRepayment, which matches
    // on merchant/description text. Omitting them from the SELECT would make
    // card repayments count as fresh spend here while the dashboard excludes
    // them.
    merchant?: string | null;
    description?: string | null;
}

/**
 * Returns canonical category name -> total spend (positive number, home
 * currency) over the last 30 days. Never throws for "no rows"; throws only on
 * a real query error so callers can show a "—" state.
 */
export async function fetchCategorySpend30d(
    userId: string,
    homeCurrency: string,
): Promise<Record<string, number>> {
    const now = new Date();
    const windowStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    // Paginate defensively — mirrors EditBudgetModal's "Build from my
    // spending" fetch — so a transaction-heavy account never gets an
    // arbitrary partial window from a bare limit().
    const pageSize = 1000;
    const rows: Spend30dRow[] = [];
    for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
            .from('transactions')
            .select('amount, category, bank_account_id, currency_code, merchant, description')
            .eq('user_id', userId)
            .gte('created_at', windowStart.toISOString())
            .lte('created_at', now.toISOString())
            .order('created_at', { ascending: true })
            .range(from, from + pageSize - 1);
        if (error) throw error;
        rows.push(...((data ?? []) as Spend30dRow[]));
        if (!data || data.length < pageSize) break;
    }

    const spend: Record<string, number> = {};
    rows
        .filter((t) => isCountableSpend(t) && !isForeignLinkedTxn(t, homeCurrency))
        .forEach((t) => {
            const category = canonicalizeTransactionCategory(t.category || 'Other');
            spend[category] = (spend[category] || 0) + Math.abs(Number(t.amount));
        });
    return spend;
}
