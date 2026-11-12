// Runway: "this much has to last until that day" (task 13.2). Ported from the app's supabase/functions/_shared/runwayMath.ts
// (runwayDailyFigure) at app commit 1b789c56, with the app's runway tests in mind (test/runway.spec.ts). Differences from the source,
// all on purpose: money is integer minor units (pence / kobo), not major-unit floats; the day boundary is the person's own time zone
// through clock.ts (toLocalIsoDay / diffDays: calendar arithmetic on day strings, never milliseconds, so a clock change cannot move a
// day count); there is no database row, so the runway is a plain value. Pure: no I/O, no clock read, nothing stored.
//
// The figure rules are the app's: the end day counts (a runway to Fri 15th spends on the 15th too), a start-of-day allowance that
// today's spend drains and that is floored at 0, top-ups count once they have landed, days before the start never count. The end day
// counting is the SAFE direction: more days means a smaller daily figure, so Stash never promises more a day than the money allows.
import type { CurrencyCode, IsoDay, Pence } from '../types';
import { diffDays, toLocalIsoDay } from '../clock';
import { threshold } from '../money';

/** A runway: `startingAmount` has to last from `startDay` to `endDay`, both included. */
export interface Runway {
  /** Minor units, positive. */
  startingAmount: Pence;
  currency: CurrencyCode;
  startDay: IsoDay;
  endDay: IsoDay;
  /** Money added later; counted once its day has come. Minor units, positive. */
  topups?: { amount: Pence; day: IsoDay }[];
}

/** One spend that counts towards the runway (the caller keeps only everyday spending: engine/filters.ts decides what that is). */
export interface RunwaySpend {
  /** Minor units. Negative = money out (the only kind counted); anything else is ignored. */
  amount: Pence;
  at: Date;
}

export interface RunwayDailyFigure {
  /** What is safe to spend today, minor units, never below 0. */
  todaySafeToSpend: Pence;
  daysLeft: number;
  dayIndex: number;
  totalDays: number;
  remaining: Pence;
  currency: CurrencyCode;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day ('2026-02-31' is not one). */
export function isRealDay(day: string): boolean {
  if (!ISO_DAY.test(day)) return false;
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/**
 * Today's runway figure, or null when the runway is over or its days do not parse (the app resolves the outcome itself). `timeZone` is
 * the person's own IANA zone: "today" and the day each spend landed on are read in it.
 */
export function runwayDailyFigure(runway: Runway, spends: readonly RunwaySpend[], now: Date, timeZone: string): RunwayDailyFigure | null {
  if (!isRealDay(runway.startDay) || !isRealDay(runway.endDay)) return null;
  if (!Number.isSafeInteger(runway.startingAmount) || runway.startingAmount < 0) return null;
  const today = toLocalIsoDay(now, timeZone);
  if (today > runway.endDay) return null; // over

  const totalDays = diffDays(runway.startDay, runway.endDay) + 1;
  if (totalDays < 1) return null;
  const from = runway.startDay > today ? runway.startDay : today;
  const daysLeft = Math.max(0, diffDays(from, runway.endDay) + 1);
  if (daysLeft <= 0) return null;
  const dayIndex = Math.min(totalDays, Math.max(1, diffDays(runway.startDay, today) + 1));

  let landed = 0;
  for (const t of runway.topups ?? []) {
    if (!isRealDay(t.day) || t.day > today || !Number.isSafeInteger(t.amount) || t.amount <= 0) continue;
    landed += t.amount;
  }
  const available = runway.startingAmount + landed;

  // Each spend is compared as the LOCAL calendar day the person saw it on, not as an instant against a UTC midnight.
  let spentTotal = 0;
  let spentToday = 0;
  for (const s of spends) {
    if (!Number.isFinite(s.amount) || s.amount >= 0) continue;
    if (!(s.at instanceof Date) || Number.isNaN(s.at.getTime())) continue;
    const on = toLocalIsoDay(s.at, timeZone);
    if (on < runway.startDay || on > today) continue;
    spentTotal += -s.amount;
    if (on === today) spentToday += -s.amount;
  }

  const remaining = available - spentTotal;
  const startOfDay = remaining + spentToday;
  const allowance = startOfDay <= 0 ? 0 : Math.round(startOfDay / daysLeft);
  const todaySafeToSpend = Math.max(0, allowance - spentToday);
  return { todaySafeToSpend, daysLeft, dayIndex, totalDays, remaining, currency: runway.currency };
}

/** The answer to "this has to last until that day". */
export interface RunwayAnswer {
  /** Minor units a day, rounded DOWN to what the house format shows (a whole unit from the show-minor threshold up): never promises more. */
  perDay: Pence;
  /** Days the money has to cover, today and the end day both counted (1 when the end day is today). */
  days: number;
  amount: Pence;
  endDay: IsoDay;
}

/** The longest runway Stash answers for (a year). Longer is more likely a typo than a plan: the turn asks instead. */
export const MAX_RUNWAY_DAYS = 366;

/**
 * `amount` (minor units) from today to `endDay` in the person's time zone, or null when the day is not a real day, is before today, is
 * more than MAX_RUNWAY_DAYS away, or the amount is not a positive whole number. Nothing is stored and no spend is read: a sentence that
 * only says what they have never changes the week.
 */
export function runwayAnswer(amount: Pence, currency: CurrencyCode, endDay: IsoDay, now: Date, timeZone: string): RunwayAnswer | null {
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  const today = toLocalIsoDay(now, timeZone);
  const fig = runwayDailyFigure({ startingAmount: amount, currency, startDay: today, endDay }, [], now, timeZone);
  if (!fig || fig.daysLeft > MAX_RUNWAY_DAYS) return null;
  // The port rounds to the nearest minor unit; never to a figure above the exact share (2,550 over 4 days is 637, not 638).
  const raw = Math.min(fig.todaySafeToSpend, Math.floor(amount / fig.daysLeft));
  // Down to a whole unit once it shows as one ('£33.33' -> '£33', '£33.80' -> '£33'); under that, the exact minor units as they are.
  const step = threshold('round_step', currency);
  const perDay = raw >= threshold('show_minor_below', currency) ? Math.floor(raw / step) * step : raw;
  return { perDay, days: fig.daysLeft, amount, endDay };
}
