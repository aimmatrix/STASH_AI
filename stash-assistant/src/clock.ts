// Virtual clock and Europe/London calendar helpers. DST-safe: calendar maths
// is done on IsoDay strings via UTC dates; wall-clock maths goes through Intl.
import type { Clock, IsoDay, IsoTime } from './types';

export const TZ = 'Europe/London';

const PARTS = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', weekday: 'short',
});
const WEEKDAYS: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export interface LondonParts { year: number; month: number; day: number; hour: number; minute: number; second: number; weekday: number }

/** Wall-clock parts of an instant in London. weekday: 1 = Monday ... 7 = Sunday. */
export function londonParts(d: Date): LondonParts {
  const p: Record<string, string> = {};
  for (const part of PARTS.formatToParts(d)) p[part.type] = part.value;
  return {
    year: Number(p.year), month: Number(p.month), day: Number(p.day),
    hour: Number(p.hour), minute: Number(p.minute), second: Number(p.second),
    weekday: WEEKDAYS[p.weekday],
  };
}

/** London calendar day of an instant. */
export function toIsoDay(d: Date): IsoDay {
  const p = londonParts(d);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** Minutes since London midnight. */
export function londonMinutes(d: Date): number {
  const p = londonParts(d);
  return p.hour * 60 + p.minute;
}

/** The instant at a London wall time, e.g. londonAt('2026-11-09', '08:30'). */
export function londonAt(day: IsoDay, hhmm = '00:00'): Date {
  const [y, m, dd] = day.split('-').map(Number);
  const [hh, mi] = hhmm.split(':').map(Number);
  const wanted = Date.UTC(y, m - 1, dd, hh, mi);
  let guess = wanted;
  for (let i = 0; i < 3; i++) {
    const p = londonParts(new Date(guess));
    const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    const diff = wanted - shown;
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess);
}

function dayToUtc(day: IsoDay): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function utcToDay(d: Date): IsoDay {
  return d.toISOString().slice(0, 10);
}

/** Calendar arithmetic on days. addDays('2026-10-31', 1) === '2026-11-01'. */
export function addDays(day: IsoDay, n: number): IsoDay {
  const d = dayToUtc(day);
  d.setUTCDate(d.getUTCDate() + n);
  return utcToDay(d);
}

/** Whole days from a to b (b - a). */
export function diffDays(a: IsoDay, b: IsoDay): number {
  return Math.round((dayToUtc(b).getTime() - dayToUtc(a).getTime()) / 86_400_000);
}

/** 1 = Monday ... 7 = Sunday. */
export function weekdayOf(day: IsoDay): number {
  const w = dayToUtc(day).getUTCDay();
  return w === 0 ? 7 : w;
}

/** Monday of the week containing day. */
export function weekStartOf(day: IsoDay): IsoDay {
  return addDays(day, 1 - weekdayOf(day));
}

/** Sunday of the week containing day. */
export function weekEndOf(day: IsoDay): IsoDay {
  return addDays(weekStartOf(day), 6);
}

/** Days in month for a 'YYYY-MM-..' day. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** 'Fri 14 Nov' */
export function formatDayShort(day: IsoDay): string {
  const d = dayToUtc(day);
  return `${DAY_NAMES[weekdayOf(day) - 1]} ${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]}`;
}

/** '14 Mar' */
export function formatDayMonth(day: IsoDay): string {
  const d = dayToUtc(day);
  return `${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]}`;
}

/** 'Monday' */
export function weekdayName(day: IsoDay): string {
  return FULL_DAY_NAMES[weekdayOf(day) - 1];
}

/** Quiet hours are 21:30 to 08:00 London time: nothing proactive is sent. */
export function isQuietHours(d: Date): boolean {
  const m = londonMinutes(d);
  return m >= 21 * 60 + 30 || m < 8 * 60;
}

/** A virtual clock. Starts at startIso (or real now); only moves when told to. */
export function createClock(startIso?: IsoTime): Clock {
  let t = startIso ? new Date(startIso).getTime() : Date.now();
  if (!Number.isFinite(t)) throw new Error(`Bad clock start: ${startIso}`);
  return {
    now: () => new Date(t),
    set: (iso: IsoTime) => {
      const n = new Date(iso).getTime();
      if (!Number.isFinite(n)) throw new Error(`Bad clock time: ${iso}`);
      t = n;
    },
    advanceMinutes: (n: number) => { t += n * 60_000; },
  };
}
