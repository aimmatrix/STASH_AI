// lib/weeklyBudgetPresentation.ts
//
// Pure presentation helpers for the Weekly Budgets card — sorting, pace
// labels, and bounded progress-bar geometry. Shared by the component and tests.

import { budgetPace, type BudgetPace } from './budgetPeriod';

export type { BudgetPace };

export const PACE_COLORS: Record<BudgetPace, string> = {
    under: '#10B981',
    on: '#F59E0B',
    over: '#EF4444',
};

/** English source keys — pass through translateUiString at render time. */
export const PACE_STATUS_LABEL: Record<BudgetPace, string> = {
    under: 'On track',
    on: 'Spending fast',
    over: 'Over budget',
};

/** Concise explanatory copy for the summary pace hint (not the badge). */
export const PACE_HINT_LABEL: Record<BudgetPace, string> = {
    under: 'On track for the week',
    on: 'Spending faster than expected for this point in the week — ease off to stay within budget',
    over: 'Over your weekly budget',
};

export interface BudgetSortable {
    category: string;
    limit: number;
    spent: number;
}

export function usagePercent(spent: number, limit: number): number {
    if (limit <= 0) return spent > 0 ? 100 : 0;
    return (spent / limit) * 100;
}

export function getPaceStatus(spent: number, limit: number, dayFraction: number): BudgetPace {
    return budgetPace(spent, limit, dayFraction);
}

/**
 * Sort chips by urgency: overspent first, then highest usage %, then name.
 */
export function sortCategoryBudgets<T extends BudgetSortable>(budgets: T[]): T[] {
    return [...budgets].sort((a, b) => {
        const aOver = a.limit > 0 && a.spent > a.limit;
        const bOver = b.limit > 0 && b.spent > b.limit;
        if (aOver !== bOver) return aOver ? -1 : 1;

        const aPct = usagePercent(a.spent, a.limit);
        const bPct = usagePercent(b.spent, b.limit);
        if (bPct !== aPct) return bPct - aPct;

        return a.category.localeCompare(b.category);
    });
}

export interface BudgetBarGeometry {
    /** Primary fill width as % of track (0–100). When over budget, leaves room for the in-track accent. */
    fillPct: number;
    /** In-track overage accent width as % of track (0–MAX_OVERFLOW_VISUAL_PCT). */
    overflowPct: number;
    /** Left offset of the overage accent inside the track (0 when no accent). */
    overflowLeftPct: number;
    /** Rounded usage % for display (may exceed 100). */
    usagePctRounded: number;
    isOver: boolean;
    pace: BudgetPace;
    color: string;
}

/** Max in-track overage accent width (fill + accent always sum to 100%). */
export const MAX_OVERFLOW_VISUAL_PCT = 36;

/**
 * Bar geometry kept entirely inside the track. Exact overage is conveyed via
 * usagePctRounded text/a11y; the accent only tints the final portion of the bar.
 */
export function computeBudgetBarGeometry(
    spent: number,
    limit: number,
    dayFraction: number,
): BudgetBarGeometry {
    const usage = usagePercent(spent, limit);
    const isOver = limit > 0 && spent > limit;
    const pace = getPaceStatus(spent, limit, dayFraction);
    const color = PACE_COLORS[pace];

    if (!isOver) {
        return {
            fillPct: Math.min(Math.max(usage, 0), 100),
            overflowPct: 0,
            overflowLeftPct: 0,
            usagePctRounded: Math.round(usage),
            isOver: false,
            pace,
            color,
        };
    }

    const overRatio = ((spent - limit) / limit) * 100;
    const overflowPct = Math.min(Math.max(overRatio, 4), MAX_OVERFLOW_VISUAL_PCT);
    const fillPct = 100 - overflowPct;
    return {
        fillPct,
        overflowPct,
        overflowLeftPct: fillPct,
        usagePctRounded: Math.round(usage),
        isOver: true,
        pace,
        color,
    };
}

/** Unbudgeted week spend (total − budgeted), floored at 0. */
export function computeUnbudgetedSpend(totalSpent: number, budgetedSpent: number): number {
    const delta = totalSpent - budgetedSpent;
    return delta > 0.005 ? delta : 0;
}
