// lib/unloggedDays.ts
//
// THE one definition of "a day the user didn't log", shared by the daily
// safe-to-spend engine (lib/safeToSpend.ts) and the runway (lib/runway.ts).
//
// Owner decision 2026-09-29: people who don't log must not see their whole
// remaining budget as "today". A past day is UNLOGGED (assumed spent at the
// user's steady pace) when it has no user-logged spend AND either
//   (a) it sits in the LEADING run — before the first user-logged day of the
//       window, whatever that run's length; or
//   (b) it sits in a run of at least UNLOGGED_RUN_MIN_DAYS consecutive days with
//       no user-logged spend (a trailing run up to yesterday counts).
// A single or double zero-spend day between logged days is NOT assumed: a
// genuinely frugal day keeps its rollover. Runs are measured inside the window
// [startDay, viewDay) only — nothing before the window is looked at.
//
// Days are LOCAL calendar day numbers (utils/calendarDays.localDayNumber), so
// the maths is immune to DST and to the reader's UTC offset.

/** The marker lib/subscriptionBilling.ts writes on every auto-billed row
 *  (`${merchant} – auto-billed subscription`). Matched case-insensitively and
 *  dash-agnostically so a copy written with a hyphen still reads as auto-billed.
 *  Such a row is our own biller's, never the user's: it is not "logging". */
export const AUTO_BILLED_MARKER = /auto-?billed subscription/i;

/** Shortest quiet run (in days) that is assumed to have been spent. */
export const UNLOGGED_RUN_MIN_DAYS = 3;

/**
 * The unlogged days in [startDay, viewDay), ascending.
 *
 *  - `loggedDays`: day numbers with user-logged spend. May include `viewDay`
 *    itself (spend logged today) — that only matters for the leading run: if the
 *    first logged day IS today, every earlier day was before the first log.
 *  - `forcedUnlogged`: days to treat as unlogged whatever the data says (only
 *    those inside the window and not logged are kept). Used to make a derived
 *    "yesterday" like-for-like with today (lib/safeToSpendTrend.ts).
 *  - `exemptDays`: days the person explicitly declared "nothing spent" (catch-up
 *    check-ins, owner decision 4 Nov 2026). Applied LAST and only to those exact
 *    days: the baseline is worked out from real spending exactly as before (a
 *    declaration is not a logged day, so it never splits a quiet run, becomes a
 *    first-spend anchor or marks its neighbours known), then each exempt day is
 *    taken out of the result, forced or not. Undo = stop passing the day.
 */
export function unloggedDayNumbers(opts: {
    loggedDays: ReadonlySet<number>;
    startDay: number;
    viewDay: number;
    forcedUnlogged?: Iterable<number> | null;
    exemptDays?: Iterable<number> | null;
}): number[] {
    const { loggedDays, startDay, viewDay } = opts;
    if (!(viewDay > startDay)) return [];

    let firstLogged = Infinity;
    for (const d of loggedDays) {
        if (d >= startDay && d <= viewDay && d < firstLogged) firstLogged = d;
    }

    const out = new Set<number>();
    let run: number[] = [];
    const flush = () => {
        if (run.length >= UNLOGGED_RUN_MIN_DAYS) for (const d of run) out.add(d);
        run = [];
    };
    for (let d = startDay; d < viewDay; d++) {
        if (loggedDays.has(d)) {
            flush();
            continue;
        }
        if (d < firstLogged) {
            out.add(d);
            continue;
        }
        run.push(d);
    }
    flush();

    if (opts.forcedUnlogged) {
        for (const d of opts.forcedUnlogged) {
            if (d >= startDay && d < viewDay && !loggedDays.has(d)) out.add(d);
        }
    }
    if (opts.exemptDays) {
        for (const d of opts.exemptDays) out.delete(d);
    }
    return [...out].sort((a, b) => a - b);
}
