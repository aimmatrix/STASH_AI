import type { PlanPayment } from '../../components/onboarding/plan/types';
import { CATEGORIES } from '../../constants/Categories';
import { WEEKS_PER_MONTH } from '../budgetPeriod';
import { canonicalizeBudgetCategory } from '../budgetCategories';

export const STARTER_CATEGORIES = [
    { category: 'Food', label: 'Food & groceries' },
    { category: 'Transport', label: 'Getting around' },
    { category: 'Entertainment', label: 'Going out & fun' },
    { category: 'Other', label: 'Other spending' },
] as const;
export type StarterCategory = typeof STARTER_CATEGORIES[number]['category'];
export type BudgetStyle = 'balanced' | 'essentials' | 'social';
export type StarterAmounts = Record<StarterCategory, number>;

// These are transparent starter shares, not predictions of the user's costs.
const SHARES: Record<BudgetStyle, number[]> = {
    balanced: [45, 20, 20, 15],
    essentials: [55, 25, 10, 10],
    social: [40, 15, 30, 15],
};

/** Allocate every penny once, without estimating bills or future income. */
export function suggestCategoryBudget(available: number, style: BudgetStyle = 'balanced'): StarterAmounts {
    const minor = Number.isFinite(available) ? Math.max(0, Math.round(available * 100)) : 0;
    let remaining = minor;
    return Object.fromEntries(STARTER_CATEGORIES.map(({ category }, index) => {
        const amount = index === STARTER_CATEGORIES.length - 1 ? remaining : Math.floor(minor * SHARES[style][index] / 100);
        remaining -= amount;
        return [category, amount / 100];
    })) as StarterAmounts;
}

export function categoryBudgetTotal(amounts: StarterAmounts): number {
    return STARTER_CATEGORIES.reduce((sum, { category }) => sum + Math.round(amounts[category] * 100), 0) / 100;
}

export function isStarterAmounts(value: unknown): value is StarterAmounts {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const entries = Object.entries(value);
    return entries.length === STARTER_CATEGORIES.length && STARTER_CATEGORIES.every(({ category }) => {
        const amount = (value as Record<string, unknown>)[category];
        return typeof amount === 'number' && Number.isFinite(amount) && amount >= 0 && amount <= 10000000;
    });
}

/**
 * Existing category tracking stores monthly rates and displays monthly / 4.
 * Convert the accepted period amounts to that same rate; dated bills remain
 * separate commitments, never invented recurring transactions.
 */
export function categoryTrackingLimits(amounts: StarterAmounts, payments: PlanPayment[], days: number): Record<string, number> {
    if (!isStarterAmounts(amounts) || !Number.isFinite(days) || days <= 0) throw new Error('Invalid category budget');
    const periodAmounts: Record<string, number> = { ...amounts };
    for (const payment of payments) {
        // Generated estimate labels are localized. Stable card IDs, never
        // translated display text, determine their persisted budget category.
        const swipeCard = /^swipe-(rent|bills|subscriptions)-/.exec(payment.id)?.[1];
        const swipeCategories: Record<string, string> = { rent: 'Housing', bills: 'Bills', subscriptions: 'Subscriptions' };
        const canonical = swipeCard ? swipeCategories[swipeCard]
            : payment.kind === 'rent' ? 'Housing' : canonicalizeBudgetCategory(payment.name);
        const category = canonical === 'Savings' ? 'Other' : canonical;
        periodAmounts[category] = (periodAmounts[category] ?? 0) + payment.amount;
    }
    return Object.fromEntries(CATEGORIES.filter(c => c.name !== 'Savings').map(({ name }) => [
        name, Math.floor(Math.round((periodAmounts[name] ?? 0) * 100) * 7 * WEEKS_PER_MONTH / days) / 100,
    ]));
}
