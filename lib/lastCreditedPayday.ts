/**
 * profiles.last_credited_payday reader for the pay-cycle callers.
 *
 * The column (supabase/migrations/20260929180000_profiles_last_credited_payday.sql)
 * is the NOMINAL date of the last payday the income processor credited; getPayCycle
 * uses it to skip a monthly payday that is already paid (Fri 30 Oct credited for
 * Sun 1 Nov, then working days OFF: the schedule alone says "1 Nov", the processor
 * waits for 1 Dec).
 *
 * WHY A SEPARATE QUERY, never a column added to a profile select list: the app
 * can ship BEFORE the migration is applied. The dashboard's full profile select
 * falls back to a degraded list (no next_payday / pay_day / working_days_only)
 * when it errors, so one extra column in it would push EVERY user of a
 * pre-migration database onto wrong pay cycles. This read is tiny, runs in
 * parallel with the caller's own queries, and ANY failure (42703 missing column,
 * PGRST204 stale schema cache, 42501 not granted, a network error, a throw)
 * just means "no marker": the cycle is exactly what it was before this existed.
 * Guarded by __tests__/lastCreditedPaydayGuard.test.ts.
 */

/** The slice of the supabase client this helper uses (lets tests inject a mock). */
export interface ProfileReaderClient {
    from: (table: string) => any;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}/;

/** The marker as a `YYYY-MM-DD` string, or null when unset / unreadable. */
export async function fetchLastCreditedPayday(
    client: ProfileReaderClient,
    userId: string,
): Promise<string | null> {
    try {
        const res = await client
            .from('profiles')
            .select('last_credited_payday')
            .eq('id', userId)
            .maybeSingle();
        if (!res || res.error) return null;
        const raw = res.data?.last_credited_payday;
        return typeof raw === 'string' && DATE_ONLY.test(raw) ? raw.slice(0, 10) : null;
    } catch {
        return null;
    }
}

/**
 * The profile with the marker merged in for getPayCycle. Returns the SAME object
 * when there is nothing to merge (null profile or null marker), so a caller that
 * compares identity or spreads later sees no change on a pre-migration database.
 */
export function withLastCreditedPayday<T>(profile: T, marker: string | null | undefined): T {
    if (!profile || typeof profile !== 'object' || !marker) return profile;
    return { ...(profile as object), last_credited_payday: marker } as T;
}
