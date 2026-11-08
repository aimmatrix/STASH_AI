// Cadence detection, confidence scoring and next-date projection (PLAN.md 8.1).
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
// Cadence detection
// ---------------------------------------------------------------------------

const STUDENT_LOAN_HINT = /SLC|STUDENT LOAN|STUDENT FINANCE/i;

/**
 * Bands (PLAN.md 8.1), applied to the median interval between distinct dates:
 *   weekly 6-8 d, fortnightly 13-15 (both need 3+ sightings)
 *   four_weekly 27-29 d AND the day of month drifts (a monthly payer's day stays put)
 *   monthly: consecutive payments one calendar month apart, 28-31 d or the same
 *            day of month +-3 after weekend (working-day) shifts
 *   quarterly 85-97 d, yearly 355-375 d
 *   termly: payer key matches SLC|STUDENT LOAN|STUDENT FINANCE, or 3+ sightings
 *           at gaps of 70-200 d with a median of 90-150 d
 * regularity = share of intervals that sit inside the chosen band.
 * Anything else is 'irregular' (regularity 0). One sighting is irregular.
 */
export function detectCadence(
  dates: IsoDay[],
  opts: { keyHint?: string } = {},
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
  if (med >= 355 && med <= 375) return result('yearly', share(355, 375));
  if (n >= 3 && med >= 90 && med <= 150 && share(70, 200) === 1) return result('termly', 1);
  return result('irregular', 0);
}

/**
 * Confidence in 0..1 (PLAN.md 8.1):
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
  return projectNth(last, cadence, 1, opts);
}

/** The first projected payment on or after `asOf` (rolls forward from `last`). */
export function nextOnOrAfter(last: IsoDay, cadence: Cadence, asOf: IsoDay, opts: ProjectOpts = {}): IsoDay | undefined {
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
