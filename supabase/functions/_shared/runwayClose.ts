// Pure parts of notify-runway-daily's "close what has ended" step. No Deno, no I/O,
// so jest can import it.
//
// WHAT THIS IS FOR. A runway whose owner stopped opening the app before the end
// date never gets its finish: the client resolves an ended runway lazily, on open.
// This lets the hourly cron mark such a runway as ENDED, so it stops sitting in
// status 'active' forever.
//
// WHEN. Not on the first day after the end date: only once the end date is MORE THAN
// RUNWAY_CLOSE_GRACE_DAYS (7) days before the owner's own local today. Two reasons:
//   - A missing profiles.timezone falls back to UTC, which can call a runway ended
//     on the owner's real last day (anyone west of UTC), or just after it.
//   - A client that opens the app within the week resolves the runway itself and
//     shows the finale; closing first would take that moment away from old clients
//     that only look at ACTIVE runways.
//
// WHAT THIS MUST NEVER DO. It never decides how the stretch went. The server has
// no balance check-in and no way to tell a quiet stretch from an unlogged one, and
// the product rule is that success and failure are never inferred from inactivity
// or from assumed spend on unlogged days. So the patch is always
//   status = 'completed', outcome = NULL      ("the period ended, outcome unknown")
// and the app works out (and, with complete evidence, records) the result when the
// person comes back. `runways.outcome` is CHECK (made_it | ran_out), so NULL is also
// the only way to say "unknown" without a 23514.

import { localDateString } from './runwayMath.ts';

/** The ONLY update the server ever writes when closing an ended runway. */
export const ENDED_RUNWAY_PATCH: { status: 'completed'; outcome: null } = {
    status: 'completed',
    outcome: null,
};

/** The server leaves a runway alone until its end date is more than this many days
 *  behind the owner's local today (see the header). */
export const RUNWAY_CLOSE_GRACE_DAYS = 7;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * True when `endDate` ('YYYY-MM-DD', a Postgres date) is MORE THAN
 * RUNWAY_CLOSE_GRACE_DAYS days before the user's own local today. A runway ending
 * on the 15th is still left alone on the 22nd (exactly 7 days) and closable from
 * the 23rd. Null/unknown timezone behaves as UTC (see localDateString).
 */
export function isRunwayEndedLocally(endDate: string | null | undefined, now: Date, tz: string | null): boolean {
    const end = (endDate ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(end)) return false;
    const today = localDateString(now, tz);
    if (today === '') return false;
    const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${end}T00:00:00Z`)) / MS_PER_DAY);
    return Number.isFinite(days) && days > RUNWAY_CLOSE_GRACE_DAYS;
}

/** Ids of the active runways that have ended in their owner's own calendar. */
export function pickEndedRunwayIds(
    rows: readonly { id: string; user_id: string; end_date: string; status?: string | null }[],
    timezoneByUser: ReadonlyMap<string, string | null>,
    now: Date,
): string[] {
    const ids: string[] = [];
    for (const row of rows) {
        if (row.status != null && row.status !== 'active') continue;
        if (isRunwayEndedLocally(row.end_date, now, timezoneByUser.get(row.user_id) ?? null)) ids.push(row.id);
    }
    return ids;
}
