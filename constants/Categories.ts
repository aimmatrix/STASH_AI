/**
 * Single source of truth for spending categories across the app.
 * Used by: TransactionBottomSheet, EditBudgetModal, CategoryBudgetProgress,
 *          MonthlyReviewCardNew, useDashboardData, SubscriptionCarousel
 */

export interface CategoryDefinition {
    name: string;
    emoji: string;
    color: string;
}

/**
 * The master list of spending categories.
 * Order here determines display order everywhere in the app.
 */
export const CATEGORIES: CategoryDefinition[] = [
    { name: 'Food',          emoji: '🍔', color: '#F59E0B' },
    { name: 'Transport',     emoji: '🚆', color: '#3B82F6' },
    { name: 'Housing',       emoji: '🏠', color: '#06B6D4' },
    { name: 'Bills',         emoji: '💡', color: '#EF4444' },
    { name: 'Shopping',      emoji: '🛍️', color: '#EC4899' },
    { name: 'Entertainment', emoji: '🎬', color: '#8B5CF6' },
    { name: 'Health',        emoji: '💊', color: '#14B8A6' },
    { name: 'Subscriptions', emoji: '🔁', color: '#6366F1' },
    { name: 'Savings',       emoji: '💰', color: '#10B981' },
    { name: 'Other',         emoji: '📦', color: '#64748B' },
];

/** Just the category names as a string array (for chip selectors, etc.) */
export const CATEGORY_NAMES: string[] = CATEGORIES.map(c => c.name);

/** Lookup: category name → emoji */
export const CATEGORY_EMOJIS: Record<string, string> = Object.fromEntries(
    CATEGORIES.map(c => [c.name, c.emoji])
);

/** Lookup: category name → chart/bar color */
export const CATEGORY_COLORS: Record<string, string> = Object.fromEntries(
    CATEGORIES.map(c => [c.name, c.color])
);
