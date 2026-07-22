// lib/weeklyRecap.ts
//
// Shared, pure aggregation logic for the weekly-recap modal and the weekly
// summary push notification. Single source of truth — both surfaces import
// from here so the push body and the modal always show the same numbers.

import { CurrencyCode } from '../constants/Currencies';
import { canonicalizeBudgetCategory, canonicalizeTransactionCategory } from './budgetCategories';
import { getWeekWindow } from './budgetPeriod';
import { supabase } from './supabase';
import { isCountableSpend, isForeignLinkedTxn } from './transactionFilters';
import { computeWeeklyBudget } from './weeklyBudgetCompute';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface WeeklyRecapData {
    spent: number;
    income: number;
    net: number;
    topCategories: { category: string; amount: number }[];
    goalContributions: { name: string; amount: number }[];
    stashedInPots: number;
    windfall: number;
}

export type WeeklyPushSummary = {
    spent: number;
    stashed: number;
    budgetLimit: number;
    budgetedSpent: number;
    currencyCode: CurrencyCode;
    hasActivity: boolean;
};

// Transaction row shape as the modal / push fetch it.
// Optional bank/FX fields enable dashboard-parity filtering when present;
// older callers that omit them keep working (no foreign exclusion).
export type WeeklyTxRow = {
    amount: number | string;
    category: string | null;
    merchant: string | null;
    is_one_off: boolean | null;
    created_at: string;
    bank_account_id?: string | null;
    currency_code?: string | null;
    description?: string | null;
};

export interface AggregateWeeklyRecapOptions {
    /**
     * When provided, foreign linked-account rows are excluded from spent
     * (dashboard parity). Omitted by existing callers — safe no-op.
     */
    homeCurrency?: string | null;
}

// ─── startOfWeek ─────────────────────────────────────────────────────────────

/**
 * Return the start of the current calendar week (Monday midnight, local
 * time) — delegates to lib/budgetPeriod.getWeekWindow so the recap modal and
 * the weekly push always describe the same Monday-Sunday window the Weekly
 * Budgets card uses. (Previously Sunday-based: the modal and push agreed
 * with each other but not with the budget card, so tapping the push and
 * opening the budget card showed different numbers for "this week".)
 */
export function startOfWeek(d: Date = new Date()): Date {
    return getWeekWindow(d, 1).start;
}

// ─── aggregateWeeklyRecap ─────────────────────────────────────────────────────

/**
 * Pure aggregation over a set of transaction rows for the current week.
 *
 * Saved / goal metrics (preserved):
 *  - 'Manual Stash' rows → stashedInPots (excluded from spent)
 *  - 'Goal' rows       → goalContributions (excluded from spent)
 *
 * Spend (aligned with the dashboard Weekly Budgets card):
 *  - isCountableSpend (drops Adjustment, internal transfers, card repayments)
 *  - optional isForeignLinkedTxn when homeCurrency is supplied
 *  - byCategory keys via canonicalizeTransactionCategory
 *
 * Income / windfall unchanged: positive non-stash/goal amounts.
 */
export function aggregateWeeklyRecap(
    txs: WeeklyTxRow[],
    opts?: AggregateWeeklyRecapOptions,
): WeeklyRecapData {
    let spent = 0;
    let income = 0;
    let windfall = 0;
    let stashedInPots = 0;
    const byCategory: Record<string, number> = {};
    const goalContribTotals: Record<string, number> = {};

    (txs || []).forEach((t) => {
        const amt = Number(t.amount);
        const cat = t.category || 'Other';

        if (cat === 'Manual Stash') {
            stashedInPots += Math.abs(amt);
            return;
        }

        if (cat === 'Goal') {
            const name = (t.merchant || '').replace(/^Saved to\s*/i, '').trim() || 'Goal';
            goalContribTotals[name] = (goalContribTotals[name] || 0) + Math.abs(amt);
            return;
        }

        if (
            isCountableSpend(t)
            && !isForeignLinkedTxn(t, opts?.homeCurrency)
        ) {
            const abs = Math.abs(amt);
            spent += abs;
            const canon = canonicalizeTransactionCategory(cat);
            byCategory[canon] = (byCategory[canon] || 0) + abs;
            return;
        }

        if (amt > 0) {
            income += amt;
            if (t.is_one_off) windfall += amt;
        }
    });

    const topCategories = Object.entries(byCategory)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 3)
        .map(([category, amount]) => ({ category, amount }));

    const goalContributions = Object.entries(goalContribTotals)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 3)
        .map(([name, amount]) => ({ name, amount }));

    return {
        spent,
        income,
        net: income - spent,
        topCategories,
        goalContributions,
        stashedInPots,
        windfall,
    };
}

// ─── computeWeeklyPushSummary ─────────────────────────────────────────────────

/**
 * Fetch this week's data server-side (no React context) and return a
 * WeeklyPushSummary suitable for buildWeeklyPushBody.
 *
 * Never throws — returns null on no user, no data, or any error so the
 * caller can fall back to the generic notification body.
 *
 * Budget + spend use computeWeeklyBudget (same as the dashboard):
 *  - budgetLimit = sum of weekly category limits (excl. Savings)
 *  - budgetedSpent = this week's countable spend in budgeted categories
 *  - spent = weeklyBudget.totalSpent (all countable week spend)
 * Stash/goal activity still comes from aggregateWeeklyRecap.
 *
 * Transaction fetch is bounded to [week.start, week.end) — Monday through
 * next Monday exclusive — matching the Weekly Budgets card and modal.
 */
export async function computeWeeklyPushSummary(): Promise<WeeklyPushSummary | null> {
    try {
        // 1. Resolve user without a network call
        const { data: sessionData } = await supabase.auth.getSession();
        const userId = sessionData?.session?.user?.id;
        if (!userId) return null;

        // 2. Week window — Monday → next-Monday exclusive (dashboard parity)
        const now = new Date();
        const week = getWeekWindow(now, 1);

        // 3. Profile (currency) + this week's transactions + budgets in parallel
        const [
            { data: txs, error: txError },
            { data: budgetRows },
            { data: profile },
        ] = await Promise.all([
            supabase
                .from('transactions')
                .select('amount, category, merchant, is_one_off, created_at, bank_account_id, currency_code, description')
                .eq('user_id', userId)
                .gte('created_at', week.start.toISOString())
                .lt('created_at', week.end.toISOString()),
            supabase
                .from('category_budgets')
                .select('category_name, monthly_limit')
                .eq('user_id', userId),
            supabase
                .from('profiles')
                .select('currency_code')
                .eq('id', userId)
                .single(),
        ]);

        if (txError) return null;

        const homeCurrency: string | null = profile?.currency_code || null;
        const txRows = (txs || []) as WeeklyTxRow[];

        // Stash / goal metrics only — spend figures come from computeWeeklyBudget
        // so push "spent" cannot diverge from the dashboard week window/filters.
        const recap = aggregateWeeklyRecap(txRows, { homeCurrency });

        // Fold onto canonical categories (Savings kept in the map; computeWeeklyBudget drops it)
        const categoryLimits: Record<string, number> = {};
        (budgetRows || []).forEach((row: { category_name: string; monthly_limit: number | string | null }) => {
            const canon = canonicalizeBudgetCategory(row.category_name);
            const monthly = Number(row.monthly_limit) || 0;
            if (monthly > 0) {
                categoryLimits[canon] = (categoryLimits[canon] || 0) + monthly;
            }
        });

        const { weeklyBudget } = computeWeeklyBudget({
            transactions: txRows,
            categoryLimits,
            now,
            homeCurrency,
        });

        const currencyCode = ((profile?.currency_code as string) || 'GBP') as CurrencyCode;
        const hasActivity = weeklyBudget.totalSpent > 0 || recap.stashedInPots > 0;

        return {
            spent: weeklyBudget.totalSpent,
            stashed: recap.stashedInPots,
            budgetLimit: weeklyBudget.limit,
            budgetedSpent: weeklyBudget.spent,
            currencyCode,
            hasActivity,
        };
    } catch {
        return null;
    }
}
