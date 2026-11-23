// Cadence detection, confidence scoring and next-date projection (PLAN.md section 2).
// Pure: no I/O, no clock reads (asOf is always passed in).
import { OCCURRENCES_PER_YEAR } from '../types';
import type { Cadence, IsoDay, Pence } from '../types';
import { addDays, daysInMonth, diffDays, weekdayOf } from '../clock';

// ---------------------------------------------------------------------------
// Small stats helpers (shared by income.ts, recurring.ts, spending.ts)
// ---------------------------------------------------------------------------

export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Linear-interpolated percentile, p in 0..1 (numpy's default method). */
export function percentile(xs: number[], p: number): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const idx = (s.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return s[lo] + (s[hi] - s[lo]) * (idx - lo);
}

/** Population standard deviation over the mean. 0 for fewer than 2 values or a zero mean. */
export function coefficientOfVariation(xs: number[]): number {
  if (xs.length < 2) return 0;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  if (mean === 0) return 0;
  const variance = xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length;
  return Math.sqrt(variance) / Math.abs(mean);
}

/** Most common value; ties go to the median of the tied values. */
export function modeOrMedian(xs: number[]): number {
  if (!xs.length) return 0;
  const counts = new Map<number, number>();
  for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
  const best = Math.max(...counts.values());
  return median([...counts.entries()].filter(([, c]) => c === best).map(([v]) => v));
}

// ---------------------------------------------------------------------------
// Calendar helpers
// ---------------------------------------------------------------------------

function parts(day: IsoDay): { y: number; m: number; d: number } {
  const [y, m, d] = day.split('-').map(Number);
  return { y, m, d };
}
function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function dayOfMonthOf(day: IsoDay): number {
  return parts(day).d;
}

/**
 * Ported from utils/payCycle.ts @ 33eef132. UK payroll convention: a payday
 * landing on a weekend is paid on the preceding Friday (weekends only, no bank
 * holidays). Works on IsoDay strings instead of Dates.
 */
export function moveToPreviousWorkingDay(day: IsoDay): IsoDay {
  let d = day;
  while (weekdayOf(d) >= 6) d = addDays(d, -1);
  return d;
}

function lastDayOfMonth(y: number, m: number): IsoDay {
  return `${y}-${pad(m)}-${pad(daysInMonth(y, m))}`;
}

/** The last working day (Mon-Fri) of the month containing `day`. */
export function lastWorkingDayOfMonth(day: IsoDay): IsoDay {
  const { y, m } = parts(day);
  return moveToPreviousWorkingDay(lastDayOfMonth(y, m));
}

/** Add whole months, landing on `dom` (clamped to the target month's length). */
export function addMonthsClamped(day: IsoDay, months: number, dom?: number): IsoDay {
  const { y, m, d } = parts(day);
  const idx = y * 12 + (m - 1) + months;
  const ny = Math.floor(idx / 12);
  const nm = (idx % 12) + 1;
  return `${ny}-${pad(nm)}-${pad(Math.min(dom ?? d, daysInMonth(ny, nm)))}`;
}

function monthIndex(day: IsoDay): number {
  const { y, m } = parts(day);
  return y * 12 + (m - 1);
}

/** Days of month a payment on `day` could nominally have been due (weekend shifts). */
function domVariants(day: IsoDay): number[] {
  const { d } = parts(day);
  const wd = weekdayOf(day);
  const v = [d];
  if (wd === 5) v.push(d + 1, d + 2);   // paid early because the due day was a weekend
  if (wd === 1) v.push(d - 1, d - 2);   // paid late because the due day was a weekend
  return v;
}

function domClose(a: IsoDay, b: IsoDay): boolean {
  for (const x of domVariants(a)) for (const y of domVariants(b)) if (Math.abs(x - y) <= 3) return true;
  return false;
}

/** Consecutive payments exactly one calendar month apart, on about the same day of the month. */
function monthlyMatch(a: IsoDay, b: IsoDay): boolean {
  if (monthIndex(b) - monthIndex(a) !== 1) return false;
  const iv = diffDays(a, b);
  return (iv >= 28 && iv <= 31) || domClose(a, b);
}

/** True when every date is the last working day of its month. */
export function isLastWorkingDayPattern(days: IsoDay[]): boolean {
  if (days.length < 2) return false;
  const hits = days.filter((d) => d === lastWorkingDayOfMonth(d)).length;
  return hits / days.length >= 0.8;
}

// ---------------------------------------------------------------------------
// UK working days and pay-day anchors (task 2.3)
// ---------------------------------------------------------------------------

function iso(y: number, m: number, d: number): IsoDay {
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** The nth (1-4) given weekday (1 = Mon ... 7 = Sun) of a month. */
function nthWeekday(y: number, m: number, weekday: number, nth: number): IsoDay {
  let d = iso(y, m, 1);
  while (weekdayOf(d) !== weekday) d = addDays(d, 1);
  return addDays(d, 7 * (nth - 1));
}

/** The last given weekday of a month. */
function lastWeekday(y: number, m: number, weekday: number): IsoDay {
  let d = lastDayOfMonth(y, m);
  while (weekdayOf(d) !== weekday) d = addDays(d, -1);
  return d;
}

/** Easter Sunday (Meeus/Jones/Butcher). */
function easterSunday(y: number): IsoDay {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(y, month, day);
}

/** One-off moves of an ordinary bank holiday, and extra days (England and Wales). */
const HOLIDAYS_REMOVED = new Set<IsoDay>(['2020-05-04', '2022-05-30']);
const HOLIDAYS_ADDED = ['2020-05-08', '2022-06-02', '2022-06-03', '2022-09-19', '2023-05-08'];

const holidayCache = new Map<number, Set<IsoDay>>();

/**
 * England and Wales bank holidays of a year: New Year, Good Friday, Easter Monday, early May, spring, summer, Christmas and
 * Boxing Day (a weekend one moves to the next weekday), plus the one-off 2020-2023 days. Scotland and Northern Ireland keep a
 * few different days (2 Jan, 12 Jul...): a pay date they move is simply not matched, and the fixed-date check below then falls
 * back to the plain date.
 */
export function ukBankHolidays(year: number): Set<IsoDay> {
  const cached = holidayCache.get(year);
  if (cached) return cached;
  const set = new Set<IsoDay>();
  const sub = (day: IsoDay): IsoDay => (weekdayOf(day) === 6 ? addDays(day, 2) : weekdayOf(day) === 7 ? addDays(day, 1) : day);
  // New Year's Day on a weekend moves to the Monday. Christmas Day and Boxing Day on a Saturday or Sunday each move two days
  // on (to the 27th and 28th, a Monday or Tuesday).
  set.add(sub(iso(year, 1, 1)));
  for (const day of [iso(year, 12, 25), iso(year, 12, 26)]) set.add(weekdayOf(day) >= 6 ? addDays(day, 2) : day);
  const easter = easterSunday(year);
  set.add(addDays(easter, -2));
  set.add(addDays(easter, 1));
  set.add(nthWeekday(year, 5, 1, 1));
  set.add(lastWeekday(year, 5, 1));
  set.add(lastWeekday(year, 8, 1));
  for (const d of HOLIDAYS_REMOVED) set.delete(d);
  for (const d of HOLIDAYS_ADDED) if (d.startsWith(`${year}-`)) set.add(d);
  holidayCache.set(year, set);
  return set;
}

/** Monday to Friday and not a bank holiday. */
export function isUkWorkingDay(day: IsoDay): boolean {
  return weekdayOf(day) <= 5 && !ukBankHolidays(parts(day).y).has(day);
}

/** `day` itself when it is a working day, otherwise the working day before it (UK payroll moves pay earlier, never later). */
export function previousUkWorkingDay(day: IsoDay): IsoDay {
  let d = day;
  while (!isUkWorkingDay(d)) d = addDays(d, -1);
  return d;
}

/**
 * When a monthly payment is due in a month, said once:
 *  - 'date': a fixed day of the month (1-31; 29-31 mean that day or the last day of a shorter month, so 31 is "the last
 *    day"). The bank pays on the working day before it when it falls on a weekend or a bank holiday: 'the 28th', 'the 1st',
 *    'the last working day'.
 *  - 'weekday': the nth (1-4) or the last given weekday (1 = Mon ... 7 = Sun) of the month: 'the last Friday'. Four or five
 *    weeks apart, never a fixed number of days, so it is NOT four-weekly.
 */
export type MonthlyAnchor =
  | { kind: 'date'; day: number }
  | { kind: 'weekday'; weekday: number; nth: number | 'last' };

function rawAnchorDay(a: MonthlyAnchor, y: number, m: number): IsoDay {
  if (a.kind === 'date') return iso(y, m, Math.min(a.day, daysInMonth(y, m)));
  return a.nth === 'last' ? lastWeekday(y, m, a.weekday) : nthWeekday(y, m, a.weekday, a.nth);
}

/** The day the bank pays for month (y, m): the anchor day, moved to the working day before when it is not one. */
export function anchorDue(a: MonthlyAnchor, y: number, m: number): IsoDay {
  return previousUkWorkingDay(rawAnchorDay(a, y, m));
}

/** First due day of the anchor that is after `last` and on or after `asOf`. */
export function nextAnchored(a: MonthlyAnchor, last: IsoDay, asOf: IsoDay): IsoDay | undefined {
  const { y, m } = parts(last);
  const start = y * 12 + (m - 1) - 1; // a payment moved early can belong to the next month: start a month before
  for (let k = 0; k <= 30; k++) {
    const idx = start + k;
    const d = anchorDue(a, Math.floor(idx / 12), (idx % 12) + 1);
    if (d > last && d >= asOf) return d;
  }
  return undefined;
}

/**
 * Finds the "pay on the same day each month" rule behind a run of payments, so a pay that is 28 or 35 days apart, or moved
 * earlier by a weekend or bank holiday, reads as monthly: the last Friday of each month (28, 28, 35 days...), the last
 * working day, the 28th or the 1st (paid the Friday before when it is a weekend, even in the month before).
 * Every payment must be the anchor's day for its own month (the working day before also counts), one per month, in
 * consecutive months. A run of 6 or more may miss one in five (a month with no data, a day the employer paid late).
 * Weekday anchors need 2 payments, fixed dates 3 (two dates always fit some date). Undefined when no rule fits.
 */
export function detectMonthlyAnchor(dates: IsoDay[]): { anchor: MonthlyAnchor; regularity: number } | undefined {
  const days = [...new Set(dates)].sort();
  if (days.length < 2) return undefined;
  // Pure, and the same history is read again on every message: remember the answer for a run of dates.
  const memoKey = days.join(',');
  if (anchorMemo.has(memoKey)) return anchorMemo.get(memoKey);
  const found = findMonthlyAnchor(days);
  if (anchorMemo.size >= 2000) anchorMemo.clear();
  anchorMemo.set(memoKey, found);
  return found;
}

const anchorMemo = new Map<string, { anchor: MonthlyAnchor; regularity: number } | undefined>();

function findMonthlyAnchor(days: IsoDay[]): { anchor: MonthlyAnchor; regularity: number } | undefined {
  const n = days.length;
  // Two payments in one calendar month are never "once a month" (a weekday rule can only put one there by moving the other).
  if (n === 2 && days[0].slice(0, 7) === days[1].slice(0, 7)) return undefined;
  const candidates = new Map<string, MonthlyAnchor>();
  for (const d of days) {
    const { y, m, d: dom } = parts(d);
    const weekday = weekdayOf(d);
    if (weekday > 5) continue; // nobody is paid on "the first Sunday": a weekend day only ever comes from a moved date, which the date rules cover
    if (dom + 7 > daysInMonth(y, m)) candidates.set(`w${weekday}last`, { kind: 'weekday', weekday, nth: 'last' });
    const nth = Math.ceil(dom / 7);
    if (nth <= 4) candidates.set(`w${weekday}${nth}`, { kind: 'weekday', weekday, nth });
  }
  if (n >= 3) for (let day = 1; day <= 31; day++) candidates.set(`d${day}`, { kind: 'date', day });

  const allowedMisses = n >= 6 ? Math.floor(n * 0.2) : 0;
  let best: { anchor: MonthlyAnchor; hits: number; exact: number } | undefined;
  for (const anchor of candidates.values()) {
    let hits = 0;
    let exact = 0;
    let misses = 0;
    const nominal: (number | undefined)[] = [];
    for (const d of days) {
      if (misses > allowedMisses) break; // most candidates fail on the first or second payment
      const { y, m } = parts(d);
      let idx: number | undefined;
      for (const off of [0, 1]) {
        const at = y * 12 + (m - 1) + off;
        const ay = Math.floor(at / 12);
        const am = (at % 12) + 1;
        const raw = rawAnchorDay(anchor, ay, am);
        if (d === raw || d === anchorDue(anchor, ay, am)) { idx = at; if (d === raw) exact++; break; }
      }
      nominal.push(idx);
      if (idx !== undefined) hits++;
      else misses++;
    }
    if (misses > allowedMisses) continue;
    let ordered = true;
    for (let i = 1; i < n && ordered; i++) {
      const a = nominal[i - 1];
      const b = nominal[i];
      if (a !== undefined && b !== undefined && b - a !== 1) ordered = false;
    }
    if (!ordered) continue;
    // Most payments matched; on a tie a fixed date beats a weekday rule (a few payments moved by weekends and holidays can look
    // like "the 4th Friday", but most pay is a fixed date: a longer run settles it); then the most on the plain day (fewest moves).
    // Between two fixed dates that fit equally, the later one: 'the 30th' and 'the last day' fit three payments alike, and the
    // last day is the commoner rule.
    const better = !best || hits > best.hits || (hits === best.hits && (anchor.kind !== best.anchor.kind
      ? anchor.kind === 'date'
      : exact !== best.exact
        ? exact > best.exact
        : anchor.kind === 'date' && best.anchor.kind === 'date' && anchor.day > best.anchor.day));
    if (better) best = { anchor, hits, exact };
  }
  if (!best) return undefined;
  return { anchor: best.anchor, regularity: best.hits / n };
}

// ---------------------------------------------------------------------------
// Cadence detection
// ---------------------------------------------------------------------------

const STUDENT_LOAN_HINT = /SLC|STUDENT LOAN|STUDENT FINANCE/i;

/**
 * Bands (PLAN.md section 2), applied to the median interval between distinct dates:
 *   weekly 6-8 d, fortnightly 13-15 (both need 3+ sightings)
 *   four_weekly 27-29 d AND the day of month drifts (a monthly payer's day stays put)
 *   monthly: consecutive payments one calendar month apart, 28-31 d or the same
 *            day of month +-3 after weekend (working-day) shifts
 *   quarterly 85-97 d, yearly 350-380 d (about 12 months: a renewal can be taken a week or two early)
 *   termly: payer key matches SLC|STUDENT LOAN|STUDENT FINANCE, or 3+ sightings
 *           at gaps of 70-200 d with a median of 90-150 d
 * regularity = share of intervals that sit inside the chosen band.
 * Anything else is 'irregular' (regularity 0). One sighting is irregular.
 */
export function detectCadence(
  dates: IsoDay[],
  opts: { keyHint?: string; semiMonthly?: boolean } = {},
): { cadence: Cadence; intervalDays: number; regularity: number; daysOfMonth?: [number, number] } {
  // Production readiness (R4-2): income only (opts.semiMonthly). Pay on two dates a month (the 1st and 15th, the 15th and the last day)
  // fits the fortnightly band by accident (24 a year read as 26: 8% too much) and its next pay day drifts two days a cycle. Read first,
  // strictly (detectSemiMonthly), so real fortnightly pay, which drifts through the month, still reads as fortnightly.
  if (opts.semiMonthly) {
    const semi = detectSemiMonthly(dates);
    if (semi) return { cadence: 'semi_monthly', intervalDays: 15, regularity: semi.regularity, daysOfMonth: semi.days };
  }
  const base = detectCadenceByInterval(dates, opts);
  // Pay on "the last Friday", "the last working day", "the 1st, or the Friday before": 28 or 35 days, 30 or 33. A run that
  // the interval bands call four-weekly or cannot place is read again by the day it is due each month (detectMonthlyAnchor).
  // Three or four payments that are ALL 27-29 days apart fit a four-weekly pay and a last-Friday pay equally well (a 28-day cycle
  // can land on four last Fridays in a row): the interval reading stays until a 35-day gap (or a 5th payment) tells them apart.
  const days = [...new Set(dates)].sort();
  const allAboutFourWeeks = days.every((d, i) => i === 0 || (diffDays(days[i - 1], d) >= 27 && diffDays(days[i - 1], d) <= 29));
  if (base.cadence === 'irregular' || (base.cadence === 'four_weekly' && !allAboutFourWeeks)) {
    const found = detectMonthlyAnchor(days);
    if (found) return { cadence: 'monthly', intervalDays: base.intervalDays || 30, regularity: found.regularity };
  }
  return base;
}

// ---------------------------------------------------------------------------
// Production readiness (R4-2): pay twice a month on two dates
// ---------------------------------------------------------------------------

/** The day a semi-monthly anchor names in month y-m (31 = the month's last day), before any weekend move. */
function semiNominal(anchor: number, y: number, m: number): IsoDay {
  const dim = daysInMonth(y, m);
  return iso(y, m, anchor >= 31 ? dim : Math.min(anchor, dim));
}

/** The pay day itself: a weekend date is paid on the Friday before (payroll's usual rule). */
function semiDue(anchor: number, y: number, m: number): IsoDay {
  return moveToPreviousWorkingDay(semiNominal(anchor, y, m));
}

/** Does `d` fit the nominal day `nominal`: the day itself, a day either side (a holiday), or the working day either side of a weekend. */
function semiFits(d: IsoDay, nominal: IsoDay): boolean {
  const gap = diffDays(nominal, d);
  if (Math.abs(gap) <= 1) return true;
  const wd = weekdayOf(nominal);
  if (wd === 6) return gap === -1 || gap === 2;  // Saturday: Friday before, Monday after
  if (wd === 7) return gap === -2 || gap === 1;  // Sunday: Friday before, Monday after
  return false;
}

/**
 * Pay on two set dates a month, or undefined. Strict on purpose: at least SEMI_MIN payments over at least three calendar months,
 * every payment on (or a weekend's working day next to) one of the two dates, and no date in the run missed. Real
 * fortnightly pay moves about two days a month against the calendar, so over three months it fits no pair of dates.
 * `days`: the two dates, earlier first; 31 means the last day of the month (paid the last working day).
 */
export function detectSemiMonthly(dates: IsoDay[]): { days: [number, number]; regularity: number } | undefined {
  const days = [...new Set(dates)].sort();
  const n = days.length;
  if (n < SEMI_MIN) return undefined;
  const intervals = days.slice(1).map((d, i) => diffDays(days[i], d));
  const med = median(intervals);
  if (med < 12 || med > 18 || intervals.some((x) => x < 9 || x > 21)) return undefined;
  // (No per-month count: a 1st on a Sunday is paid on the 30th before, so a month can hold three payments of this rhythm. Each payment
  // must take its own date in semiFit, which a fortnightly third-in-a-month payment never does.)
  const months = days.map((d) => parts(d).y * 12 + parts(d).m - 1);
  if (months[n - 1] - months[0] < 2) return undefined;
  let best: { days: [number, number]; exact: number } | undefined;
  for (let a = 1; a <= 16; a++) {
    for (let b = a + 12; b <= 31; b++) {
      const fit = semiFit(days, a, b);
      if (fit === null) continue;
      if (!best || fit > best.exact) best = { days: [a, b], exact: fit };
    }
  }
  return best ? { days: best.days, regularity: 1 } : undefined;
}
const SEMI_MIN = 6;

/** How many payments land exactly on the pair (a, b), or null when any payment fits neither date or a date in the run is missed. */
function semiFit(days: IsoDay[], a: number, b: number): number | null {
  const first = parts(days[0]);
  const last = parts(days[days.length - 1]);
  const used = new Set<IsoDay>();
  let exact = 0;
  // The dates the pair names from the month before the first payment to the month after the last (a 1st can be paid on the 30th before).
  const due: IsoDay[] = [];
  for (let idx = first.y * 12 + first.m - 2; idx <= last.y * 12 + last.m; idx++) {
    const y = Math.floor(idx / 12);
    const m = (idx % 12) + 1;
    due.push(semiNominal(a, y, m), semiNominal(b, y, m));
  }
  for (const d of days) {
    const hit = due.find((x) => !used.has(x) && semiFits(d, x));
    if (!hit) return null;
    used.add(hit);
    if (hit === d || semiDueOf(hit) === d) exact += 1;
  }
  // Every date between the first and the last payment was paid.
  for (const x of due) if (x > days[0] && x < days[days.length - 1] && !used.has(x)) return null;
  return exact;
}
const semiDueOf = (nominal: IsoDay): IsoDay => moveToPreviousWorkingDay(nominal);

/** The first semi-monthly pay day after `last` and on or after `asOf`. */
export function nextSemiMonthly(last: IsoDay, asOf: IsoDay, days: [number, number]): IsoDay | undefined {
  const start = parts(last);
  for (let idx = start.y * 12 + start.m - 1, i = 0; i < 400; idx++, i++) {
    const y = Math.floor(idx / 12);
    const m = (idx % 12) + 1;
    for (const anchor of days) {
      const due = semiDue(anchor, y, m);
      // A pay day just past `last` by a day or two is the same payment moved (paid on the Friday before): never projected again.
      if (due > addDays(last, 3) && due >= asOf) return due;
    }
  }
  return undefined;
}

/** The semi-monthly pay days in [from, to], inclusive (for "what comes in by Christmas"). */
export function semiMonthlyBetween(days: [number, number], from: IsoDay, to: IsoDay): IsoDay[] {
  const out: IsoDay[] = [];
  const s = parts(from);
  const e = parts(to);
  for (let idx = s.y * 12 + s.m - 1; idx <= e.y * 12 + e.m - 1; idx++) {
    const y = Math.floor(idx / 12);
    const m = (idx % 12) + 1;
    for (const anchor of days) { const d = semiDue(anchor, y, m); if (d >= from && d <= to) out.push(d); }
  }
  return out.sort();
}

/** The cadence the interval bands give, before the pay-day rules (detectMonthlyAnchor) re-read it. */
export function detectCadenceByInterval(
  dates: IsoDay[],
  opts: { keyHint?: string },
): { cadence: Cadence; intervalDays: number; regularity: number } {
  const days = [...new Set(dates)].sort();
  if (days.length < 2) return { cadence: 'irregular', intervalDays: 0, regularity: 0 };

  const intervals: number[] = [];
  for (let i = 1; i < days.length; i++) intervals.push(diffDays(days[i - 1], days[i]));
  const n = days.length;
  const med = median(intervals);
  const intervalDays = Math.round(med);
  const share = (lo: number, hi: number) => intervals.filter((x) => x >= lo && x <= hi).length / intervals.length;
  const result = (cadence: Cadence, regularity: number) => ({ cadence, intervalDays, regularity });

  if (opts.keyHint && STUDENT_LOAN_HINT.test(opts.keyHint)) {
    const r = share(70, 200);
    if (r >= 0.5) return result('termly', r);
  }
  if (n >= 3 && med >= 6 && med <= 8) return result('weekly', share(6, 8));
  if (n >= 3 && med >= 13 && med <= 15) return result('fortnightly', share(13, 15));

  if (med >= 27 && med <= 29 && share(27, 29) >= 0.7) {
    const sameDom = new Set(days.map(dayOfMonthOf)).size === 1;
    // Two sightings a month apart (e.g. 30 Jan and 27 Feb, last working day) can't
    // tell four-weekly from monthly: take monthly, the conservative x12, unless
    // both landed in one calendar month. Four-weekly needs 3+ sightings to show drift.
    const sameMonth = n === 2 && days[0].slice(0, 7) === days[1].slice(0, 7);
    if (sameDom || (n === 2 && !sameMonth)) return result('monthly', sameDom ? 1 : share(27, 29));
    return result('four_weekly', share(27, 29));
  }
  let monthlyHits = 0;
  for (let i = 1; i < days.length; i++) if (monthlyMatch(days[i - 1], days[i])) monthlyHits++;
  if (monthlyHits / intervals.length >= 0.5) return result('monthly', monthlyHits / intervals.length);

  if (med >= 85 && med <= 97) return result('quarterly', share(85, 97));
  if (med >= 350 && med <= 380) return result('yearly', share(350, 380));
  if (n >= 3 && med >= 90 && med <= 150 && share(70, 200) === 1) return result('termly', 1);
  return result('irregular', 0);
}

/**
 * The due-day rule to project a monthly series with, or undefined to use the plain "same day of the month" projection.
 * Two payments that the interval bands already call monthly can share a weekday by chance (1 Feb and 1 Mar 2026 are both
 * Sundays): that is not a "first Sunday" pay, so a weekday rule needs 3 payments unless the bands could not place them.
 */
export function monthlyAnchorFor(dates: IsoDay[]): MonthlyAnchor | undefined {
  const found = detectMonthlyAnchor(dates);
  if (!found) return undefined;
  if (found.anchor.kind === 'weekday' && new Set(dates).size < 3 && detectCadenceByInterval(dates, {}).cadence === 'monthly') return undefined;
  return found.anchor;
}

/**
 * Confidence in 0..1 (PLAN.md section 2):
 *   0.35 * regularity
 * + 0.25 * amountStability     where amountStability = 1 - min(1, CV / 0.35)
 * + 0.20 * min(1, sightings / 4)
 * + 0.20 * recency             where recency = 1 if lastSeen is within 1.5 x the
 *                              interval of asOf (interval floored at 7 days), else 0
 * + 0.10 if the merchant is known (APPLE.COM/BILL, SPOTIFY, SLC...), cap 1
 * Person-to-person counterparties are capped at 0.6 so they always ask.
 * Worked example: 12 monthly payments, amounts 6 x 1099 and 6 x 1299 -> CV 0.083,
 * stability 0.762, 0.35 + 0.1905 + 0.2 + 0.2 = 0.9405 (0.9405 + 0.1 = 1 when known).
 */
export function confidenceScore(i: {
  regularity: number;
  amounts: Pence[];
  sightings: number;
  lastSeen: IsoDay;
  asOf: IsoDay;
  intervalDays: number;
  knownMerchant: boolean;
  p2p: boolean;
}): number {
  const cv = coefficientOfVariation(i.amounts.map(Math.abs));
  const stability = 1 - Math.min(1, cv / 0.35);
  const sightings = Math.min(1, i.sightings / 4);
  const window = 1.5 * Math.max(i.intervalDays, 7);
  const recency = diffDays(i.lastSeen, i.asOf) <= window ? 1 : 0;
  let score = 0.35 * i.regularity + 0.25 * stability + 0.2 * sightings + 0.2 * recency;
  if (i.knownMerchant) score += 0.1;
  score = Math.min(1, score);
  if (i.p2p) score = Math.min(0.6, score);
  return Math.round(score * 1000) / 1000;
}

/**
 * A regular series is "stopped" once the last payment is more than 1.5 intervals
 * old (at least interval + 5 days, so a late weekly payment is not a stop).
 * Termly series get a fixed 230 days. Irregular series are never stopped.
 */
export function isStopped(lastSeen: IsoDay, asOf: IsoDay, cadence: Cadence, intervalDays: number): boolean {
  if (cadence === 'irregular') return false;
  const since = diffDays(lastSeen, asOf);
  if (cadence === 'termly') return since > 230;
  const nominal = nominalInterval(cadence, intervalDays);
  return since > Math.max(1.5 * nominal, nominal + 5);
}

function nominalInterval(cadence: Cadence, fallback: number): number {
  switch (cadence) {
    case 'weekly': return 7;
    case 'fortnightly': return 14;
    case 'semi_monthly': return 15;
    case 'four_weekly': return 28;
    case 'monthly': return 30;
    case 'quarterly': return 91;
    case 'termly': return 122;
    case 'yearly': return 365;
    default: return fallback || 30;
  }
}

const MONTH_STEP: Partial<Record<Cadence, number>> = { monthly: 1, quarterly: 3, termly: 4, yearly: 12 };
const DAY_STEP: Partial<Record<Cadence, number>> = { weekly: 7, fortnightly: 14, four_weekly: 28 };

export interface ProjectOpts {
  dayOfMonth?: number;
  lastWorkingDay?: boolean;     // pay on the last working day of each month
  intervalDays?: number;        // for irregular series (and termly when known)
  previousWorkingDay?: boolean; // shift a weekend due date back to Friday
  anchor?: MonthlyAnchor;       // monthly only: the due-day rule found by monthlyAnchorFor (last Friday, the 1st moved early...)
  semiDays?: [number, number];  // semi_monthly only (R4-2): the two dates of each month (31 = the last day)
}

function projectNth(last: IsoDay, cadence: Cadence, n: number, opts: ProjectOpts): IsoDay | undefined {
  const dayStep = DAY_STEP[cadence];
  if (dayStep) return addDays(last, dayStep * n);
  const monthStep = MONTH_STEP[cadence];
  if (monthStep) {
    if (cadence === 'termly' && opts.intervalDays) return addDays(last, opts.intervalDays * n);
    const target = addMonthsClamped(last, monthStep * n, opts.dayOfMonth);
    if (opts.lastWorkingDay) return lastWorkingDayOfMonth(target);
    return opts.previousWorkingDay ? moveToPreviousWorkingDay(target) : target;
  }
  if (opts.intervalDays) return addDays(last, opts.intervalDays * n);
  return undefined;
}

/** The payment after `last`. Undefined for an irregular series with no intervalDays. */
export function projectNext(last: IsoDay, cadence: Cadence, opts: ProjectOpts = {}): IsoDay | undefined {
  if (cadence === 'semi_monthly') return opts.semiDays ? nextSemiMonthly(last, addDays(last, 1), opts.semiDays) : addDays(last, 15);
  return projectNth(last, cadence, 1, opts);
}

/** The first projected payment on or after `asOf` (rolls forward from `last`). */
export function nextOnOrAfter(last: IsoDay, cadence: Cadence, asOf: IsoDay, opts: ProjectOpts = {}): IsoDay | undefined {
  if (opts.anchor && cadence === 'monthly') return nextAnchored(opts.anchor, last, asOf);
  if (cadence === 'semi_monthly' && opts.semiDays) return nextSemiMonthly(last, asOf, opts.semiDays);
  for (let n = 1; n <= 600; n++) {
    const d = projectNth(last, cadence, n, opts);
    if (!d) return undefined;
    if (d >= asOf) return d;
  }
  return undefined;
}

/** Plain words for a cadence, for reasons and copy. */
export function cadenceWords(c: Cadence): string {
  switch (c) {
    case 'weekly': return 'every week';
    case 'fortnightly': return 'every 2 weeks';
    case 'semi_monthly': return 'twice a month';
    case 'four_weekly': return 'every 4 weeks';
    case 'monthly': return 'every month';
    case 'quarterly': return 'every 3 months';
    case 'termly': return 'three times a year';
    case 'yearly': return 'once a year';
    default: return 'with no regular pattern';
  }
}

export function perYear(c: Cadence): number {
  return c === 'irregular' ? 0 : OCCURRENCES_PER_YEAR[c];
}
