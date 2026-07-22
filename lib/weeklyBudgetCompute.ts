// lib/weeklyBudgetCompute.ts
//
// Pure weekly-budget aggregation shared by the dashboard fetch, offline
// overlay, and weekly push/recap. Free of React / Supabase so it stays
// jest-testable and never creates an import cycle with hooks/useDashboardData.

import { CATEGORY_EMOJIS } from '../constants/Categories';
import {
    canonicalizeTransactionCategory,
    isSavingsCategory,
} from './budgetCategories';
import { getWeekWindow, weeklyFromMonthly } from './budgetPeriod';
import { isCountableSpend, isForeignLinkedTxn } from './transactionFilters';

/** Minimal transaction shape the weekly aggregator needs. */
export interface WeeklyBudgetTxn {
    amount: number | string | null | undefined;
    category?: string | null;
    created_at: string;
    currency_code?: string | null;
    bank_account_id?: string | null;
    merchant?: string | null;
    description?: string | null;
}

/** Per-category weekly chip — structurally matches the dashboard type. */
export interface CategoryBudgetStatus {
    category: string;
    /** Weekly limit (monthly ÷ WEEKS_PER_MONTH). */
    limit: number;
    /** This week's countable spend in this category. */
    spent: number;
    emoji: string;
    /** Source monthly limit (edit modal round-trip). */
    monthlyLimit: number;
}

/** Whole-week summary for the Weekly Budgets card header + pace bar. */
export interface WeeklyBudgetSummary {
    /** Sum of budgeted categories' weekly limits. */
    limit: number;
    /** This week's spend across budgeted categories only. */
    spent: number;
    /** This week's countable spend across EVERY category (budgeted or not). */
    totalSpent: number;
    weekStartISO: string;
    weekEndISO: string;
    daysLeft: number;
    dayFraction: number;
}

export interface WeekSpendBreakdown {
    /** Countable week spend, all categories. */
    totalSpent: number;
    /** Countable week spend keyed by canonical category. */
    byCategory: Record<string, number>;
}

export interface ComputeWeeklyBudgetInput {
    transactions: WeeklyBudgetTxn[];
    /**
     * Canonical (or raw) category → monthly limit map. Savings rows are
     * dropped from chips / weekly limit; non-positive limits are ignored.
     */
    categoryLimits: Record<string, number>;
    now?: Date;
    /** When set, foreign linked-account rows are excluded (dashboard parity). */
    homeCurrency?: string | null;
    /** Override emoji map (defaults to CATEGORY_EMOJIS). */
    categoryEmojis?: Record<string, string>;
}

export interface ComputeWeeklyBudgetResult {
    categoryBudgets: CategoryBudgetStatus[];
    weeklyBudget: WeeklyBudgetSummary;
    /** Alias of weeklyBudget.totalSpent — every countable week spend. */
    weeklySpending: number;
    weeklyCategorySpending: Record<string, number>;
}

/** True when `created_at` falls in the Monday-based week containing `now`. */
export function isInCurrentWeek(createdAt: string, now: Date = new Date()): boolean {
    const week = getWeekWindow(now, 1);
    const d = new Date(createdAt);
    return d >= week.start && d < week.end;
}

/**
 * Countable spend for the Monday week containing `now`, grouped by canonical
 * category. Shared filter stack with the dashboard:
 * isCountableSpend + isForeignLinkedTxn + canonicalizeTransactionCategory.
 */
export function computeWeekSpendBreakdown(
    transactions: WeeklyBudgetTxn[],
    opts: { now?: Date; homeCurrency?: string | null } = {},
): WeekSpendBreakdown {
    const now = opts.now ?? new Date();
    const week = getWeekWindow(now, 1);
    const byCategory: Record<string, number> = {};
    let totalSpent = 0;

    for (const t of transactions ?? []) {
        const d = new Date(t.created_at);
        if (!(d >= week.start && d < week.end)) continue;
        if (!isCountableSpend(t)) continue;
        if (isForeignLinkedTxn(t, opts.homeCurrency)) continue;

        const abs = Math.abs(Number(t.amount));
        if (!Number.isFinite(abs) || abs === 0) continue;

        const category = canonicalizeTransactionCategory(t.category || 'Other');
        byCategory[category] = (byCategory[category] || 0) + abs;
        totalSpent += abs;
    }

    return { totalSpent, byCategory };
}

/**
 * Build per-category weekly chips + whole-week summary from monthly limits and
 * this week's countable transactions. Preserves dashboard behaviour:
 *  - Savings excluded from chips / weekly limit
 *  - only limit > 0 chips shown
 *  - spent = budgeted categories only; totalSpent = all countable week spend
 */
export function computeWeeklyBudget(input: ComputeWeeklyBudgetInput): ComputeWeeklyBudgetResult {
    const now = input.now ?? new Date();
    const emojis = input.categoryEmojis ?? CATEGORY_EMOJIS;
    const { totalSpent, byCategory } = computeWeekSpendBreakdown(input.transactions, {
        now,
        homeCurrency: input.homeCurrency,
    });

    const week = getWeekWindow(now, 1);

    const categoryBudgets: CategoryBudgetStatus[] = Object.keys(input.categoryLimits ?? {})
        .filter((category) => !isSavingsCategory(category))
        .map((category) => {
            const monthlyLimit = Number(input.categoryLimits[category]) || 0;
            return {
                category,
                limit: weeklyFromMonthly(monthlyLimit),
                spent: byCategory[category] || 0,
                emoji: emojis[category] || '💰',
                monthlyLimit,
            };
        })
        .filter((cb) => cb.limit > 0);

    const budgetedSpent = categoryBudgets.reduce((s, cb) => s + cb.spent, 0);
    const weeklyBudget: WeeklyBudgetSummary = {
        limit: categoryBudgets.reduce((s, cb) => s + cb.limit, 0),
        spent: budgetedSpent,
        totalSpent,
        weekStartISO: week.start.toISOString(),
        weekEndISO: week.end.toISOString(),
        daysLeft: week.daysLeft,
        dayFraction: week.dayFraction,
    };

    return {
        categoryBudgets,
        weeklyBudget,
        weeklySpending: totalSpent,
        weeklyCategorySpending: byCategory,
    };
}

/**
 * Apply a week-spend breakdown as deltas onto an existing weekly snapshot.
 * Used by the offline overlay so pending rows move the same fields the
 * server fetch would recompute, without re-deriving limits from scratch.
 *
 * - weeklySpending / weeklyBudget.totalSpent ← all countable week spend
 * - categoryBudgets[].spent / weeklyBudget.spent ← only categories that
 *   already have a budget chip (unbudgeted spend raises totalSpent only)
 */
export function applyWeekSpendBreakdownDelta<
    T extends {
        weeklySpending?: number;
        categoryBudgets?: CategoryBudgetStatus[];
        weeklyBudget?: WeeklyBudgetSummary;
    },
>(data: T, breakdown: WeekSpendBreakdown): T {
    if (breakdown.totalSpent === 0 && Object.keys(breakdown.byCategory).length === 0) {
        return data;
    }

    let budgetedSpentDelta = 0;
    const categoryBudgets = data.categoryBudgets
        ? data.categoryBudgets.map((cb) => {
            const delta = breakdown.byCategory[cb.category] || 0;
            if (!delta) return cb;
            budgetedSpentDelta += delta;
            return { ...cb, spent: cb.spent + delta };
        })
        : data.categoryBudgets;

    const weeklyBudget = data.weeklyBudget
        ? {
            ...data.weeklyBudget,
            spent: data.weeklyBudget.spent + budgetedSpentDelta,
            totalSpent: data.weeklyBudget.totalSpent + breakdown.totalSpent,
        }
        : data.weeklyBudget;

    return {
        ...data,
        weeklySpending:
            data.weeklySpending != null
                ? data.weeklySpending + breakdown.totalSpent
                : data.weeklySpending,
        ...(categoryBudgets ? { categoryBudgets } : {}),
        ...(weeklyBudget ? { weeklyBudget } : {}),
    };
}
