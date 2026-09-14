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
    /**
     * When the row was actually written to Stash. `created_at` can represent
     * the date the money moved (for example, a statement backfill), so it is
     * not always safe to use it as insertion order.
     */
    recorded_at?: string | null;
}

/**
 * Newest-recorded first.
 *
 * Activity is a log of what the user entered, not a calendar of when money
 * moved: two same-day rows must still follow the order they were saved.
 * `recorded_at` is the database clock captured at insert time. Legacy rows
 * fall back to `created_at`. Exact ties preserve the database's existing
 * newest-first order; reversing tied rows would invent an order that the
 * timestamps do not support.
 */
export function orderByRecordedAt<T extends RecordedActivity>(items: T[]): T[] {
    return items
        .map((item, index) => ({
            item,
            index,
            time: Date.parse(item.recorded_at ?? item.created_at),
        }))
        .sort((a, b) => {
            const aOk = Number.isFinite(a.time);
            const bOk = Number.isFinite(b.time);
            if (aOk && bOk && a.time !== b.time) return b.time - a.time;
            if (aOk !== bOk) return aOk ? -1 : 1;
            return a.index - b.index;
        })
        .map(({ item }) => item);
}

/** Purchase date first; recording time breaks same-day import/manual ties. */
export function orderByTransactionDate<T extends RecordedActivity>(items: T[]): T[] {
    const timestamp = (value: string | null | undefined) => {
        const time = Date.parse(value ?? '');
        return Number.isFinite(time) ? time : Number.NEGATIVE_INFINITY;
    };
    return [...items].sort((a, b) => {
        const date = timestamp(b.created_at) - timestamp(a.created_at);
        if (Number.isFinite(date) && date !== 0) return date;
        if (timestamp(a.created_at) !== timestamp(b.created_at)) return timestamp(a.created_at) > timestamp(b.created_at) ? -1 : 1;
        return (timestamp(b.recorded_at) - timestamp(a.recorded_at)) || 0;
    });
}
