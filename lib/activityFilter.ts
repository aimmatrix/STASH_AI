/**
 * Pure helpers for the Activity Feed (category filter + recorded-at order).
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

/** Minimal shape required for recorded-at ordering. */
export interface RecordedActivity {
    created_at: string;
}

/**
 * Newest-recorded first.
 *
 * Activity is a log of what the user entered, not a calendar of when money
 * moved: two same-day rows must still follow the order they were saved.
 * `created_at` is compared as an instant. Ties (date-only timestamps, or a
 * feed that came back in insertion order) keep the later row first so a
 * newly logged expense cannot sit under money added earlier the same day.
 */
export function orderByRecordedAt<T extends RecordedActivity>(items: T[]): T[] {
    return items
        .map((item, index) => ({ item, index, time: Date.parse(item.created_at) }))
        .sort((a, b) => {
            const aOk = Number.isFinite(a.time);
            const bOk = Number.isFinite(b.time);
            if (aOk && bOk && a.time !== b.time) return b.time - a.time;
            if (aOk !== bOk) return aOk ? -1 : 1;
            return b.index - a.index;
        })
        .map(({ item }) => item);
}
