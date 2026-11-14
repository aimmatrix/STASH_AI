// Virtual clock and time zone calendar helpers. DST-safe: calendar maths is done
// on IsoDay strings via UTC dates; wall-clock maths goes through Intl. Every
// wall-clock helper takes a time zone (a user's own, see timeZoneFor); the
// London-named helpers are the same functions pinned to Europe/London.
import type { Clock, IsoDay, IsoTime, TimeZone } from './types';

export const TZ: TimeZone = 'Europe/London';

const FORMATTERS = new Map<string, Intl.DateTimeFormat>();
function formatterFor(tz: string): Intl.DateTimeFormat {
  let f = FORMATTERS.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', weekday: 'short',
    });
    FORMATTERS.set(tz, f);
  }
  return f;
}
const WEEKDAYS: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export interface LocalParts { year: number; month: number; day: number; hour: number; minute: number; second: number; weekday: number }
export type LondonParts = LocalParts;

/** Wall-clock parts of an instant in a time zone. weekday: 1 = Monday ... 7 = Sunday. */
export function localParts(d: Date, tz: string = TZ): LocalParts {
  const p: Record<string, string> = {};
  for (const part of formatterFor(tz).formatToParts(d)) p[part.type] = part.value;
  return {
    year: Number(p.year), month: Number(p.month), day: Number(p.day),
    hour: Number(p.hour), minute: Number(p.minute), second: Number(p.second),
    weekday: WEEKDAYS[p.weekday],
  };
}

/** The calendar day of an instant in a time zone. */
export function toLocalIsoDay(d: Date, tz: string = TZ): IsoDay {
  const p = localParts(d, tz);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** Minutes since local midnight in a time zone. */
export function localMinutes(d: Date, tz: string = TZ): number {
  const p = localParts(d, tz);
  return p.hour * 60 + p.minute;
}

/** The instant at a wall time in a time zone, e.g. localAt('2026-11-09', '08:30', 'Africa/Lagos'). */
export function localAt(day: IsoDay, hhmm = '00:00', tz: string = TZ): Date {
  const [y, m, dd] = day.split('-').map(Number);
  const [hh, mi] = hhmm.split(':').map(Number);
  const wanted = Date.UTC(y, m - 1, dd, hh, mi);
  let guess = wanted;
  for (let i = 0; i < 3; i++) {
    const p = localParts(new Date(guess), tz);
    const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    const diff = wanted - shown;
    if (diff === 0) break;
    guess += diff;
  }
  return new Date(guess);
}

/** Wall-clock parts of an instant in London. */
export const londonParts = (d: Date): LondonParts => localParts(d, TZ);
/** London calendar day of an instant. */
export const toIsoDay = (d: Date): IsoDay => toLocalIsoDay(d, TZ);
/** Minutes since London midnight. */
export const londonMinutes = (d: Date): number => localMinutes(d, TZ);
/** The instant at a London wall time, e.g. londonAt('2026-11-09', '08:30'). */
export const londonAt = (day: IsoDay, hhmm = '00:00'): Date => localAt(day, hhmm, TZ);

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

/** Quiet hours are 21:30 to 08:00 in the user's local time (London unless given): nothing proactive is sent. */
export function isQuietHours(d: Date, tz: string = TZ): boolean {
  const m = localMinutes(d, tz);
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

/**
 * Which clock the server runs on. 'virtual' (the default) only moves when the control panel or a test
 * moves it, for the simulator. 'real' is wall time, driven by the ticker (scheduler/ticker.ts).
 * Chosen by the CLOCK_MODE setting: exactly "real" turns real time on; anything else is virtual,
 * and a value that is neither "real" nor "virtual" comes back in `unknown` so the server can warn.
 */
export type ClockMode = 'virtual' | 'real';
export function clockModeFrom(env: Record<string, string | undefined>): { mode: ClockMode; unknown?: string } {
  const raw = (env.CLOCK_MODE ?? '').trim();
  const v = raw.toLowerCase();
  if (v === 'real') return { mode: 'real' };
  if (v === '' || v === 'virtual') return { mode: 'virtual' };
  return { mode: 'virtual', unknown: raw };
}

/**
 * The one line a live server (no SIMULATOR=1) logs at start when it is not on the real clock, or null when nothing is wrong.
 * A live server on the virtual clock never sends a reminder by itself: nothing ticks, so the scheduler never runs. The simulator
 * (SIMULATOR=1) is meant to run on the virtual clock, so it gets no warning. The line names the setting, never a value or a secret.
 */
export function liveClockWarning(mode: ClockMode, simulator: boolean): string | null {
  if (simulator || mode === 'real') return null;
  return 'This is a live server (SIMULATOR is not 1) but CLOCK_MODE is not "real", so the virtual clock is used: nothing ticks, and no reminder or scheduled message is ever sent. Set CLOCK_MODE=real for live.';
}

/** The real clock: wall time (or `source`, for tests). It cannot be set or advanced; the panel's controls fail. */
export function createRealClock(source: () => Date = () => new Date()): Clock {
  const refuse = (): never => { throw new Error('Stash is running on the real clock, so time cannot be moved. Start it with CLOCK_MODE=virtual to use the simulator clock.'); };
  return { now: source, set: refuse, advanceMinutes: refuse };
}
