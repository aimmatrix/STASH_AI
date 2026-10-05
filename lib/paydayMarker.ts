// The credited-payday marker (profiles.last_credited_payday) and the questions
// the UI asks of it. Pure: no I/O, no supabase, so a screen can import it
// without pulling in the income processor (lib/paydayTrigger.ts).
//
// The marker is the NOMINAL (unshifted) date of the last payday credited. With
// working_days_only a payday that falls on a weekend is PAID on the preceding
// working day, so the day the money actually arrived (and the day its ledger row
// is dated) is not always the marker's own date.

import { localDayNumber } from '../utils/calendarDays';
import { moveToPreviousWorkingDay, parseLastRunDay, parseStoredDate } from '../utils/payCycle';

/** Column added by supabase/migrations/20260929180000_profiles_last_credited_payday.sql. */
export const CREDITED_MARKER_COLUMN = 'last_credited_payday';

/**
 * A failure that says the marker column is missing (42703 / PostgREST PGRST204,
 * with the column named in the message) or not readable / writable by this role
 * (42501, which does not name it). The ONLY errors that justify running without
 * the marker. Anything else (a network failure, a timeout, a 5xx) is transient:
 * retry the full projection, because dropping the marker on a transient error
 * leaves the claim unable to write it, so a genuine same-day payday then shows
 * no "landed" banner and the credited-payday skip goes stale.
 */
export function isMarkerColumnError(error: { code?: string | null; message?: string | null } | null | undefined): boolean {
    if (!error) return false;
    const code = String(error.code ?? '');
    if (code === '42501') return true;
    return (code === '42703' || code === 'PGRST204') && String(error.message ?? '').includes(CREDITED_MARKER_COLUMN);
}

/**
 * Did a credited payday LAND today?
 *
 * `true`/`false` when the profile row carries the marker column; `null` when the
 * row has no such key (a database without the column, read without it), so the
 * caller can fall back to its own rule. A marker of null (never credited since
 * the column existed) is `false`.
 *
 * Landed today = the credited payday was PAID today, which is its nominal date
 * (the marker) or the preceding working day (a weekend payday under
 * working_days_only). Both are accepted rather than rebuilding the paid day from
 * the profile's CURRENT working_days_only: toggling that setting on payday must
 * not make a payday that was credited under the other setting vanish.
 *
 * Why that cannot announce the wrong day: the marker only reaches a nominal date
 * N once cycle N has been credited, and that credit is made on N's paid day or
 * later, never before. So today can equal N, or the working day before N, only on
 * the day of the credit itself, or (today == N) the day after a credit made on
 * the working day before N under the other setting. The run day closes that
 * second case: the claim that wrote the marker also stamped
 * last_income_processed_at, so a Friday credit seen on its Saturday nominal date
 * (run day Friday) is not landed today. Without a readable run day the
 * nominal / shifted rule stands alone.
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

    const today = localDayNumber(now);
    const paidToday =
        localDayNumber(nominal) === today || localDayNumber(moveToPreviousWorkingDay(nominal)) === today;
    if (!paidToday) return false;

    const ranOn = parseLastRunDay(profile.last_income_processed_at as string | null | undefined);
    return ranOn === null || localDayNumber(ranOn) === today;
}
