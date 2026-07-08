// lib/weeklyRecap.ts
//
// Shared, pure aggregation logic for the weekly-recap modal and the weekly
// summary push notification. Single source of truth — both surfaces import
// from here so the push body and the modal always show the same numbers.

import { CurrencyCode } from '../constants/Currencies';
import { canonicalizeBudgetCategory } from './budgetCategories';
import { getWeekWindow, weeklyFromMonthly } from './budgetPeriod';
import { supabase } from './supabase';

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

// Transaction row shape as the modal / push fetch it
export type WeeklyTxRow = {
    amount: number | string;
    category: string | null;
    merchant: string | null;
    is_one_off: boolean | null;
    created_at: string;
};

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
 * Preserves every filtering rule from the original WeeklyRecapModal:
 *  - 'Manual Stash' rows → stashedInPots (excluded from spent)
 *  - 'Goal' rows       → goalContributions (excluded from spent)
 *  - negative amount   → spent + byCategory
 *  - positive amount   → income; if is_one_off → windfall too
 */
export function aggregateWeeklyRecap(txs: WeeklyTxRow[]): WeeklyRecapData {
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

        if (amt < 0) {
            spent += Math.abs(amt);
            byCategory[cat] = (byCategory[cat] || 0) + Math.abs(amt);
        } else {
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
 * Budget logic mirrors useDashboardData.ts ~L630-680:
 *  - budgetLimit = sum of monthly category_budgets limits (excl. Savings),
 *    converted weekly via weeklyFromMonthly (÷4).
 *  - budgetedSpent = this week's spend in categories that have a budget.
 *    Week window: Monday-based (same as startOfWeek / the Weekly Budgets
 *    card), so the numbers shown in the push, the recap modal, and the
 *    budget card all describe the same week.
 */
export async function computeWeeklyPushSummary(): Promise<WeeklyPushSummary | null> {
    try {
        // 1. Resolve user without a network call
        const { data: sessionData } = await supabase.auth.getSession();
        const userId = sessionData?.session?.user?.id;
        if (!userId) return null;

        // 2. Week window — Monday-based (same as the modal AND the Weekly
        // Budgets card). Lower bound only (gte weekStart), exactly as
        // WeeklyRecapModal fetches, so the push and the modal aggregate the
        // identical set of rows.
        const weekStart = startOfWeek(new Date());

        // 3. Fetch this week's transactions
        const { data: txs, error: txError } = await supabase
            .from('transactions')
            .select('amount, category, merchant, is_one_off, created_at')
            .eq('user_id', userId)
            .gte('created_at', weekStart.toISOString());

        if (txError) return null;

        const recap = aggregateWeeklyRecap((txs || []) as WeeklyTxRow[]);

        // 4. Budget delta
        const { data: budgetRows } = await supabase
            .from('category_budgets')
            .select('category_name, monthly_limit')
            .eq('user_id', userId);

        // Fold onto canonical categories, excluding Savings
        const categoryLimits: Record<string, number> = {};
        (budgetRows || []).forEach((row: { category_name: string; monthly_limit: number | string | null }) => {
            const canon = canonicalizeBudgetCategory(row.category_name);
            if (canon === 'Savings') return; // Savings is a goal, not a spend ceiling
            const monthly = Number(row.monthly_limit) || 0;
            if (monthly > 0) {
                categoryLimits[canon] = (categoryLimits[canon] || 0) + monthly;
            }
        });

        const budgetLimit = Object.values(categoryLimits).reduce(
            (sum, m) => sum + weeklyFromMonthly(m),
            0,
        );

        // Budgeted spend: this week's negative txns in budgeted categories
        // (using the same Monday-based window as the modal / budget card)
        const budgetedSpent = (txs || []).reduce((sum, t: any) => {
            const amt = Number(t.amount);
            if (amt >= 0) return sum;
            const cat = t.category || 'Other';
            if (cat === 'Manual Stash' || cat === 'Goal') return sum;
            const canon = canonicalizeBudgetCategory(cat);
            if (categoryLimits[canon] == null) return sum;
            return sum + Math.abs(amt);
        }, 0);

        // 5. Currency
        const { data: profile } = await supabase
            .from('profiles')
            .select('currency_code')
            .eq('id', userId)
            .single();

        const currencyCode = ((profile?.currency_code as string) || 'GBP') as CurrencyCode;

        // 6. hasActivity
        const hasActivity = recap.spent > 0 || recap.stashedInPots > 0;

        return {
            spent: recap.spent,
            stashed: recap.stashedInPots,
            budgetLimit,
            budgetedSpent,
            currencyCode,
            hasActivity,
        };
    } catch {
        return null;
    }
}
