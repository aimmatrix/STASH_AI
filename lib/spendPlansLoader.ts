// lib/spendPlansLoader.ts
//
// THE one read of `spend_plans`. Both places that feed the daily safe-to-spend
// engine call it — lib/safeToSpendInputs.ts (every non-dashboard consumer) and
// hooks/useDashboardData.ts (the hero) — so the two can never select different
// rows (the guard in __tests__/safeToSpendInputsGuard.test.ts pins both call
// sites, the way it pins the subscriptions filter).
//
// FAILURE POLICY (2026-10-01, review): a MISSING TABLE is "no plans"; ANY OTHER error
// FAILS CLOSED, exactly like the profile / transactions / subscriptions reads next to
// it.
//   • Missing table (Postgres 42P01 / PostgREST PGRST205 / "relation … does not
//     exist" / a schema-cache miss): the database predates the migration, so there are
//     genuinely no plans and the plain number is the right number. The migration ships
//     before the OTA, but a client running ahead of its database must still work.
//   • Anything else (RLS or a grant error, a timeout, a dropped connection, a client
//     that throws): THROWS. A plan is a bigger day AHEAD that the other days pay for,
//     so reading "no plans" on a day that has a £60 plan ahead would quietly OVERSTATE
//     an ordinary day's number. The caller already handles a failed critical read
//     (the hero keeps its last complete snapshot or shows "unavailable"; Atlas, Solon
//     and the export degrade the way they do for a failed transactions read).
//
// The client is injected (like lib/safeToSpendInputs.ts) so this stays testable
// and free of the React Native supabase singleton.

import { normalizeSpendPlanRow, SPEND_PLAN_COLUMNS, spendPlansSinceKey, type SpendPlanRow } from './spendPlans';

/** The slice of a supabase client this loader uses. */
export interface SpendPlansClient {
    from: (table: string) => any;
}

/**
 * True for the "table doesn't exist" / "schema cache miss" errors Postgres and
 * PostgREST raise before the migration is applied (the same codes lib/goals.ts,
 * lib/challengeStore.ts and lib/runwayStore.ts treat as a missing table). Anything
 * else is a real failure and must surface.
 */
export function isMissingTableError(
    error: { code?: string | null; message?: string | null } | null | undefined,
): boolean {
    if (!error) return false;
    if (error.code === '42P01' || error.code === 'PGRST205') return true;
    // A code that is not one of those two is a real, different failure (42703 / PGRST204 are a
    // missing COLUMN, whose messages also say "relation … does not exist" / "schema cache"): the
    // message is only read when the error came with no code at all.
    if (error.code) return false;
    const message = String(error.message ?? '');
    return /relation\b[\s\S]*\bdoes not exist/i.test(message)
        || /could not find the table/i.test(message)
        || /schema cache/i.test(message);
}

/**
 * The user's ACTIVE plan rows with `day >= today − 40 days` (a comeback in
 * progress, yesterday's big day, today's and the coming ones). A missing table
 * returns [] with a warning; any other failure THROWS (see the policy above).
 */
export async function loadActiveSpendPlans(
    client: SpendPlansClient,
    userId: string,
    now: Date,
): Promise<SpendPlanRow[]> {
    const res = await client
        .from('spend_plans')
        .select(SPEND_PLAN_COLUMNS)
        .eq('user_id', userId)
        .eq('status', 'active')
        .gte('day', spendPlansSinceKey(now))
        .order('day', { ascending: true });
    if (res?.error) {
        if (isMissingTableError(res.error)) {
            console.warn('[spend-plans] table not there yet, continuing without plans:', res.error.message ?? res.error.code);
            return [];
        }
        throw new Error(`safe-to-spend plans read failed: ${res.error.message ?? res.error.code ?? 'unknown error'}`);
    }
    const rows: SpendPlanRow[] = [];
    for (const raw of Array.isArray(res?.data) ? res.data : []) {
        const row = normalizeSpendPlanRow(raw);
        if (row) rows.push(row);
    }
    return rows;
}
