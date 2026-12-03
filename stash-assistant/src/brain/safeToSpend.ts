// SAFE_TO_SPEND_ENABLED (owner request, 3 Dec 2026): the figures behind "see the value at once" and "tell me before you go out".
//
//   weekSoFar   what went on everyday spending and on bills from Monday to yesterday (a Monday sign-up: the week that just ended)
//   nextPay     the next pay day and what it usually is; for pay that moves around, the average of the last payments
//   comingUp    the bills and subscriptions going out in the next two weeks
//   outingPlan  a figure for a day or night out: what their days out have cost over the last three months, capped by what this week
//               can give without touching a bill, a goal or more than the other days can spare (brain/memory.ts eventRoom)
//
// Pure: every figure comes from the engine's analysis and plan; nothing here reads a clock, a store or a model. The words are in
// copy/safeToSpend.ts.
import type { Analysis, Category, DayState, IncomeStream, IsoDay, Pence, Snapshot, Txn, UserState } from '../types';
import { capByBalance } from '../engine/balanceCap';
import { addDays, weekStartOf, weekdayOf } from '../clock';
import { floorToPound, threshold } from '../money';
import { obligationTxnIds } from '../engine/analyse';
import { spentBetween } from '../engine/day';
import { everydaySplit, spendEffect } from '../engine/filters';
import { occurrencesBetween } from '../engine/week';
import { subKindOf } from './askAnswers';
import { eventRoom } from './memory';

// ---------------------------------------------------------------------------
// The week so far
// ---------------------------------------------------------------------------

export interface WeekSoFar {
  /** The days counted, both included. */
  from: IsoDay;
  to: IsoDay;
  /** Signed up on a Monday: nothing of this week has happened yet, so the days are the week that just ended. */
  lastWeek: boolean;
  /** Everyday spending in those days, net of refunds (engine/day.ts spentBetween: the figure the week's amount is counted against). */
  spent: Pence;
  /** The two kinds most was spent on (never "Other"). */
  top: { category: Category; amount: Pence }[];
  /** Counted bills and subscriptions that went out in those days. */
  bills: Pence;
}

/** Monday to yesterday; on a Monday, last Monday to Sunday. */
export function weekSoFar(a: Analysis, today: IsoDay): WeekSoFar {
  const lastWeek = weekdayOf(today) === 1;
  const from = lastWeek ? addDays(today, -7) : weekStartOf(today);
  const to = addDays(today, -1);
  const ids = obligationTxnIds(a);
  const split = everydaySplit(a.txns, ids, from, to);
  const top = [...split.byCat.entries()]
    .filter(([c]) => c !== 'Other')
    .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
    .slice(0, 2)
    .map(([category, amount]) => ({ category, amount }));
  let bills = 0;
  for (const t of a.txns) if (t.date >= from && t.date <= to && t.amount < 0 && ids.has(t.id)) bills -= t.amount;
  return { from, to, lastWeek, spent: spentBetween(a.txns, ids, from, to), top, bills };
}

// ---------------------------------------------------------------------------
// The next pay
// ---------------------------------------------------------------------------

/** The kinds of money in that are "pay" (brain/openChat.ts nextPayOf uses the same list). */
const PAY_KINDS = new Set<IncomeStream['kind']>(['salary', 'wages', 'benefit', 'allowance', 'student_loan']);
/** How many of the last payments the average of a moving pay is taken over. */
export const PAY_AVERAGE_OVER = 6;

export interface NextPay {
  /** The day it is expected, when the engine can tell. */
  on?: IsoDay;
  /** A fixed pay: what each payment is. A pay that moves: the average of the last payments (at most PAY_AVERAGE_OVER). */
  amount: Pence;
  /** The amount changes from payment to payment, so `amount` is an average. */
  varies: boolean;
  /** No day can be told (irregular pay): `amount` is then what a week brings in on average, as the week's plan counts it. */
  weekly: boolean;
}

/**
 * Their next pay. A counted salary, wages, benefit, allowance or student loan first (the soonest), then any counted money in. Null when
 * nothing counted is expected: Stash never names a pay it cannot see.
 */
export function nextPay(a: Analysis, today: IsoDay): NextPay | null {
  const counted = a.incomes.filter((s) => s.counted && s.status !== 'excluded');
  const ahead = counted
    .filter((s) => s.nextExpected && s.nextExpected >= today)
    .sort((x, y) => (x.nextExpected! < y.nextExpected! ? -1 : x.nextExpected! > y.nextExpected! ? 1 : y.typicalAmount - x.typicalAmount));
  const next = ahead.find((s) => PAY_KINDS.has(s.kind)) ?? ahead[0];
  if (next) {
    const varies = next.pattern !== 'fixed';
    const amount = varies ? averageOfLast(a.txns, next) : next.typicalAmount;
    return amount > 0 ? { on: next.nextExpected as IsoDay, amount, varies, weekly: false } : null;
  }
  // No day to name (gig work, a pay with no pattern yet): what a week brings in on average, the figure the week is planned on.
  const weekly = counted.reduce((s, x) => s + x.weeklyEstimate, 0);
  return weekly > 0 ? { amount: weekly, varies: true, weekly: true } : null;
}

/** The average of the stream's last payments (PAY_AVERAGE_OVER at most), in whole units; its usual payment when none can be read. */
function averageOfLast(txns: readonly Txn[], s: IncomeStream): Pence {
  const ids = new Set(s.txnIds);
  const paid = txns.filter((t) => ids.has(t.id) && t.amount > 0).sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0)).slice(0, PAY_AVERAGE_OVER);
  if (paid.length === 0) return s.typicalAmount;
  return floorToPound(paid.reduce((sum, t) => sum + t.amount, 0) / paid.length);
}

// ---------------------------------------------------------------------------
// Over today's amount: worth a text?
// ---------------------------------------------------------------------------

/** Going over by less than this share of today's amount (and under `over_note_min`) is not worth a text. */
export const OVER_NOTE_SHARE = 0.1;

/** The smallest overshoot of a day's amount that is worth saying: a tenth of the day, and never under `over_note_min`. */
export function overNoteMin(allowanceToday: Pence): Pence {
  return Math.max(threshold('over_note_min'), Math.round(Math.max(0, allowanceToday) * OVER_NOTE_SHARE));
}

/**
 * Is going over today worth a text? (Owner, 3 Dec 2026: not a text for every purchase, one when the day goes over.) The week itself
 * going over always is; a day that is over by pennies ("£0.83 over today's £32") is not, until more is spent.
 */
export function overWorthSaying(day: DayState): boolean {
  if (!day.overToday) return false;
  return day.overWeek || day.spentToday - day.allowanceToday >= overNoteMin(day.allowanceToday);
}

// ---------------------------------------------------------------------------
// Coming up
// ---------------------------------------------------------------------------

/** How far ahead "coming up" looks, today included. */
export const COMING_UP_DAYS = 14;

export interface Upcoming { label: string; amount: Pence; due: IsoDay }

/**
 * Counted bills and subscriptions going out from today for COMING_UP_DAYS: each one once (its next date: a weekly subscription is not
 * listed twice), soonest first, then the biggest.
 */
export function comingUp(a: Analysis, today: IsoDay): Upcoming[] {
  const to = addDays(today, COMING_UP_DAYS - 1);
  const out: Upcoming[] = [];
  for (const o of a.obligations) {
    if (!o.counted || o.status === 'excluded' || o.amount <= 0) continue;
    const [due] = occurrencesBetween(o, today, to);
    if (due) out.push({ label: o.label, amount: o.amount, due });
  }
  return out.sort(byDue);
}

const byDue = (x: Upcoming, y: Upcoming): number => (x.due < y.due ? -1 : x.due > y.due ? 1 : y.amount - x.amount || x.label.localeCompare(y.label));

/** The `n` biggest of them, in date order: when only a few can be named, rent matters more than a £2.99 app. */
export function biggestUpcoming(list: readonly Upcoming[], n: number): Upcoming[] {
  return [...list].sort((x, y) => y.amount - x.amount || byDue(x, y)).slice(0, Math.max(0, n)).sort(byDue);
}

// ---------------------------------------------------------------------------
// A day or night out
// ---------------------------------------------------------------------------

/** How far back a day out's usual cost is read from. */
export const OUTING_LOOKBACK_DAYS = 90;
/** Fewer days out than this in that time and no usual cost is said (two nights are not a habit). */
export const OUTING_MIN_SEEN = 3;

export type OutingKind = 'meal' | 'night';

/** A plan's label (brain/memory.ts OCCASIONS) as the kind of day out its cost is read as. Null: too unlike their ordinary days out to compare (a wedding, a festival). */
export function outingKindOf(label: string): OutingKind | null {
  if (label === 'Meal out' || label === 'Date') return 'meal';
  if (['Night out', 'Drinks', 'Party', 'Birthday', 'Birthday plans', 'Work do', 'Leaving do', 'Big night', 'Gig', 'Show', 'The match', 'Day out'].includes(label)) return 'night';
  return null;
}

/**
 * What this kind of day out has cost them over the last OUTING_LOOKBACK_DAYS (up to yesterday), in whole units, from their own payments:
 *   - 'meal': the middle one of their meals out (payments for eating out of at least `outing_day_min`: a coffee is not a meal out);
 *   - 'night': a bigger day out. Each day's eating out and entertainment are added up, days under `outing_day_min` are left out, and the
 *     figure is the one three quarters of the way up (a night out is one of their bigger days, not a lunch).
 * Null with fewer than OUTING_MIN_SEEN to go on. Bills and subscriptions are never part of it (a cinema pass is not a night out).
 */
export function outingTypical(a: Analysis, today: IsoDay, kind: OutingKind): Pence | null {
  const ids = obligationTxnIds(a);
  const from = addDays(today, -OUTING_LOOKBACK_DAYS);
  const min = threshold('outing_day_min');
  const seen: Pence[] = [];
  const byDay = new Map<IsoDay, Pence>();
  for (const t of a.txns) {
    if (t.date < from || t.date >= today) continue;
    const spent = spendEffect(t, ids);
    if (spent <= 0) continue;
    const eatingOut = subKindOf(t) === 'eating_out';
    if (kind === 'meal') { if (eatingOut && spent >= min) seen.push(spent); continue; }
    if (eatingOut || t.category === 'Entertainment') byDay.set(t.date, (byDay.get(t.date) ?? 0) + spent);
  }
  if (kind === 'night') for (const v of byDay.values()) if (v >= min) seen.push(v);
  if (seen.length < OUTING_MIN_SEEN) return null;
  seen.sort((x, y) => x - y);
  const at = kind === 'meal' ? Math.floor((seen.length - 1) / 2) : Math.floor((seen.length - 1) * 0.75);
  const typical = floorToPound(seen[at]);
  return typical > 0 ? typical : null;
}

/** What is left for a plan's day and every day after it this week, and how many days that is. 'outside': not today or tomorrow in this week. */
export function poolForDay(snap: Snapshot, eventDay: IsoDay): { pool: Pence; days: number } | 'outside' {
  const { plan, day } = snap;
  if (eventDay < day.date || eventDay > plan.weekEnd) return 'outside';
  if (eventDay === day.date) return { pool: plan.available - day.spentBeforeToday, days: day.daysLeftIncludingToday };
  if (eventDay === addDays(day.date, 1)) return { pool: plan.available - day.spentBeforeToday - day.spentToday, days: day.daysLeftIncludingToday - 1 };
  return 'outside';
}

export interface OutingPlan {
  kind: OutingKind;
  /** What this kind of day out has cost them (outingTypical). */
  typical: Pence;
  /** The plan's day on an ordinary split of what is left. */
  usual: Pence;
  /** What to aim for: their usual cost when the week can give it, else the most it can give. */
  aim: Pence;
  /**
   * 'day': an ordinary day already covers it. 'stretch': it takes some from the other days, which keep at least KEEP_SHARE of a normal
   * day. 'capped': their usual cost is more than this week can give, so the figure is the most it can.
   */
  fits: 'day' | 'stretch' | 'capped';
  /** The money in their current accounts is less than the week has left, so the figures are worked from that (engine/balanceCap.ts). */
  byBalance?: true;
  /** What each other day gets when the plan's day takes `aim`; null when it is the week's last day. */
  othersEach: Pence | null;
  otherDays: number;
}

/**
 * The figure for a day out on `eventDay`. Null when there is nothing to work one from: the day is not today or tomorrow in this week,
 * nothing is left of the week, the plan is not a kind that compares, or too few days out have been seen. The caller then says what it
 * said before (copy/memory.ts). The figure never passes eventRoom's stretch, so bills, goals and the other days' floor are never touched.
 */
export function outingPlan(snap: Snapshot, eventDay: IsoDay, label: string, o: { cap?: Pence } = {}): OutingPlan | null {
  const kind = outingKindOf(label);
  if (!kind) return null;
  const left = poolForDay(snap, eventDay);
  if (left === 'outside') return null;
  // Never more than the money in their current accounts (`cap`, engine/balanceCap.ts): a week's amount they do not hold is not theirs to spend.
  const lowered = o.cap !== undefined && o.cap < left.pool;
  const pool = lowered ? o.cap! : left.pool;
  const by = lowered ? { byBalance: true as const } : {};
  const room = eventRoom(pool, left.days);
  if (!room) return null;
  const typical = outingTypical(snap.analysis, snap.today, kind);
  if (typical === null) return null;
  if (typical <= room.usual) return { kind, typical, usual: room.usual, aim: typical, fits: 'day', othersEach: room.otherDays > 0 ? room.usual : null, otherDays: room.otherDays, ...by };
  if (typical <= room.stretch) {
    return { kind, typical, usual: room.usual, aim: typical, fits: 'stretch', othersEach: floorToPound((pool - typical) / room.otherDays), otherDays: room.otherDays, ...by };
  }
  return { kind, typical, usual: room.usual, aim: room.stretch, fits: 'capped', othersEach: room.othersEach, otherDays: room.otherDays, ...by };
}

/** The week's amount and a day's when the money in their current accounts is less than the week has left; null when it is not. */
export function weekByBalance(state: UserState, snap: Snapshot): { week: Pence; perDay: Pence } | null {
  const c = capByBalance(state, snap.day);
  if (c.cap === undefined || c.day.remainingWeek >= snap.day.remainingWeek) return null;
  const week = Math.max(0, c.day.remainingWeek);
  return { week, perDay: floorToPound(week / Math.max(1, snap.day.daysLeftIncludingToday)) };
}

/** The cap for a plan's figure: the money in their current accounts when it is known (undefined: no cap). */
export function outingCap(state: UserState, snap: Snapshot): Pence | undefined {
  return capByBalance(state, snap.day).cap;
}

// ---------------------------------------------------------------------------
// "my week so far", asked for later
// ---------------------------------------------------------------------------

const WEEK_SO_FAR = /^(?:(?:can you |could you |please |pls )?(?:show me|give me|tell me|send me|what'?s|what s|what is|how'?s|how s|how is) )?(?:my |the |this )?(?:week so far|weeks? recap|weekly recap|recap of (?:my|the|this) week)(?: please| pls)?$/;
const RECAP_MY_WEEK = /^(?:can you |could you |please |pls )?recap (?:my|the|this) week(?: so far)?(?: please| pls)?$/;

/** "my week so far", "week recap", "recap my week": the sign-up recap, asked for again. `text` is normalised (brain/rules.ts normaliseText). */
export function weekSoFarAsked(text: string): boolean {
  const t = text.replace(/[?.!]+$/, '').trim();
  return WEEK_SO_FAR.test(t) || RECAP_MY_WEEK.test(t);
}
