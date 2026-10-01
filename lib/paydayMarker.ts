// The credited-payday marker (profiles.last_credited_payday) and the questions
// the UI asks of it. Pure: no I/O, no supabase, so a screen can import it
// without pulling in the income processor (lib/paydayTrigger.ts).
//
// The marker is the NOMINAL (unshifted) date of the last payday credited. With
// working_days_only a payday that falls on a weekend is PAID on the preceding
// working day, so the day the money actually arrived (and the day its ledger row
// is dated) is not always the marker's own date.

import { localDayNumber } from '../utils/calendarDays';
import { moveToPreviousWorkingDay, parseStoredDate } from '../utils/payCycle';

/** Column added by supabase/migrations/20260929180000_profiles_last_credited_payday.sql. */
export const CREDITED_MARKER_COLUMN = 'last_credited_payday';

/**
 * Did a credited payday LAND today?
 *
 * `true`/`false` when the profile row carries the marker column; `null` when the
 * row has no such key (a database without the column, read without it), so the
 * caller can fall back to its own rule. A marker of null (never credited since
 * the column existed) is `false`.
 *
 * Compared as LOCAL calendar days (never millisecond maths: a day is 25 hours
 * long on the autumn clock change).
 */
export function creditedPaydayLandedToday(
    profile: Record<string, unknown> | null | undefined,
    now: Date = new Date(),
): boolean | null {
    if (!profile || !(CREDITED_MARKER_COLUMN in profile)) return null;
    const raw = profile[CREDITED_MARKER_COLUMN];
    const nominal = raw ? parseStoredDate(String(raw)) : null;
    if (!nominal) return false;
    const paidOn = profile.working_days_only === true ? moveToPreviousWorkingDay(nominal) : nominal;
    return localDayNumber(paidOn) === localDayNumber(now);
}
