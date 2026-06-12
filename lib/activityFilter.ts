/**
 * Pure helpers for category-filtering the Activity Feed.
 * No React / Expo imports — fully jest-testable without mocks.
 *
 * Null categories normalize to 'Other', matching computeCategoryPie and the
 * ExportModal filter, so a null-category row is reachable via the "Other"
 * chip rather than silently unfilterable.
 */

/** Minimal shape required for filtering/summing — structural generic. */
export interface FilterableActivity {
    category: string | null;
    amount: number;
}

const normalize = (category: string | null): string => category || 'Other';

/**
 * Returns `activities` unchanged when `category` is null (the "All" case).
 * Otherwise returns only the items whose normalized `category` matches.
 */
export function filterActivitiesByCategory<T extends FilterableActivity>(
    activities: T[],
    category: string | null,
): T[] {
    if (category === null) return activities;
    return activities.filter((a) => normalize(a.category) === category);
}

/**
 * Sums `Math.abs(amount)` over items whose normalized `category` matches AND
 * whose `amount` is negative (i.e. outflows). Returns 0 when `category` is null.
 */
export function categoryOutflowTotal<T extends FilterableActivity>(
    activities: T[],
    category: string | null,
): number {
    if (category === null) return 0;
    return activities
        .filter((a) => normalize(a.category) === category && a.amount < 0)
        .reduce((sum, a) => sum + Math.abs(a.amount), 0);
}
