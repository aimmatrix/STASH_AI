// Calendar-day arithmetic that is immune to DST.
//
// Subtracting two LOCAL midnights and dividing by 86 400 000 is wrong twice a
// year: on the UK autumn clock change a local day is 25 hours long, so a span
// that is exactly 12 calendar days measures 12.04 days and Math.ceil returns
// 13 (the daily safe-to-spend then divides by one day too many). Converting
// each date's Y/M/D parts to a UTC day number first makes the subtraction exact.
//
// Pure — no React, no supabase, no react-native. Mirrored by hand in
// supabase/functions/cashflow-summary/index.ts (Deno; cannot import from here).

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** A LOCAL calendar day as a days-since-epoch integer (time of day ignored). */
export function localDayNumber(d: Date): number {
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / MS_PER_DAY);
}

/** Whole calendar days from `from` to `to` (local dates; negative if `to` is earlier). */
export function calendarDaysBetween(from: Date, to: Date): number {
    return localDayNumber(to) - localDayNumber(from);
}

/**
 * A 'YYYY-MM-DD' calendar day as the SAME days-since-epoch integer `localDayNumber`
 * gives for that day, so a stored date and a local `Date` compare exactly with no
 * ms maths and no time zone in the way. null for anything that is not a real
 * calendar date ('2026-02-30', '', null) — callers drop those rather than guess.
 *
 * For `date` COLUMNS and keys built from a local Date only. A trailing time part is
 * ignored, which is WRONG for a timestamptz string (a BST local midnight stored as
 * '2026-07-19T23:00:00+00:00' is the 20th, not the 19th — see parseStoredDate in
 * utils/payCycle.ts): parse those to a Date first and use localDayNumber.
 */
export function dayNumberFromKey(key: string | null | undefined): number | null {
    if (typeof key !== 'string') return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(key);
    if (!m) return null;
    const year = Number(m[1]);
    const month = Number(m[2]) - 1;
    const day = Number(m[3]);
    const utc = Date.UTC(year, month, day);
    const check = new Date(utc);
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month || check.getUTCDate() !== day) return null;
    return Math.floor(utc / MS_PER_DAY);
}

/** Inverse of dayNumberFromKey: a days-since-epoch integer as 'YYYY-MM-DD'. */
export function dayKeyFromNumber(dayNum: number): string {
    return new Date(dayNum * MS_PER_DAY).toISOString().slice(0, 10);
}

/**
 * Whole calendar days from one 'YYYY-MM-DD' key to another (negative if `to` is
 * earlier). Exact in every time zone and across every clock change: both keys
 * become UTC day numbers, so no local midnight, hour or ms is involved. NaN when
 * either key is not a real calendar date, so a comparison against it is false
 * rather than a guess. For plan/onboarding dates, which are stored as keys.
 */
export function calendarDaysBetweenKeys(from: string, to: string): number {
    const a = dayNumberFromKey(from);
    const b = dayNumberFromKey(to);
    return a === null || b === null ? NaN : b - a;
}

/** A calendar day as its parts; `month` is 0-based like Date's. */
export interface CalendarDayParts { year: number; month: number; day: number }

/**
 * Calendar months from one calendar day to a later one, the part month as a
 * fraction of the month it falls in: 30 Oct to 30 Oct next year is exactly 12,
 * to 4 Dec is 1 + 4/30. A start day past a month's end anchors to its last day
 * (31 Jan to 28 Feb is 1). Pure day arithmetic, so no clock change or time zone
 * moves it; callers pass local or UTC parts as their dates are.
 */
export function calendarMonthsBetween(from: CalendarDayParts, to: CalendarDayParts): number {
    const dayNum = (year: number, month: number, day: number) => Math.floor(Date.UTC(year, month, day) / MS_PER_DAY);
    const anchor = (offset: number) => {
        const last = new Date(Date.UTC(from.year, from.month + offset + 1, 0)).getUTCDate();
        return dayNum(from.year, from.month + offset, Math.min(from.day, last));
    };
    const target = dayNum(to.year, to.month, to.day);
    let months = (to.year - from.year) * 12 + to.month - from.month;
    if (anchor(months) > target) months--;
    const lower = anchor(months);
    return months + (target - lower) / Math.max(1, anchor(months + 1) - lower);
}
