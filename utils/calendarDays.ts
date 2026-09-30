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
