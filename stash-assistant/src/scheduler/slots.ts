// The five scheduled slots of a user's local day, and the rules for the real-time ticker
// (task 1.2): which slots are due now, which are too late to send, and the key that records
// that a slot has been handled. Pure: nothing here reads a clock, a store or a transport.
import { isQuietHours, localAt, toLocalIsoDay, weekdayOf } from '../clock';
import { safeToSpendOn } from '../features';
import type { IsoDay } from '../types';

export const HELD = '08:00';
export const REMINDER = '08:30';
export const FEED = '13:00';
export const EVENING = '18:00';
export const EOD = '20:30';
export const SLOTS = [HELD, REMINDER, FEED, EVENING, EOD];

/**
 * SAFE_TO_SPEND_ENABLED=1 only (owner request, 3 Dec 2026: "Monday morning… 9 am is better"): Monday 09:00, the week's amount and
 * roughly a day's (scheduler.ts weekStart). With the switch unset this slot does not exist: the day has the five above, exactly as before.
 */
export const WEEK_START = '09:00';

export type SlotKind = 'held' | 'reminder' | 'feed' | 'evening' | 'eod' | 'week';
const KIND_OF: Record<string, SlotKind> = { [HELD]: 'held', [REMINDER]: 'reminder', [FEED]: 'feed', [EVENING]: 'evening', [EOD]: 'eod', [WEEK_START]: 'week' };

/** The slots of one local day, in time order: the five, and on a Monday with SAFE_TO_SPEND_ENABLED=1 the 09:00 week message. */
export function slotsOn(day: IsoDay, env: Record<string, string | undefined> = process.env): readonly string[] {
  return safeToSpendOn(env) && weekdayOf(day) === 1 ? [HELD, REMINDER, WEEK_START, FEED, EVENING, EOD] : SLOTS;
}

/**
 * How late a message slot may still go out after downtime. Past this it is dropped, never replayed.
 * 45 minutes: far longer than a restart or deploy takes, so a slot that was only just missed still
 * goes, and the latest slot (20:30) ends at 21:15, which keeps 15 minutes clear of quiet hours
 * (21:30). Anything older is stale news ("here is tomorrow's allowance" at 22:00 helps nobody).
 */
export const SLOT_GRACE_MINUTES = 45;

/** How many slot keys a user keeps (5 a day: about twelve days of history is plenty to stop repeats). */
const KEEP_KEYS = 60;

export type SlotAction = 'wait' | 'fire' | 'skip';

/**
 * THE missed-slot decision. A slot is due at `slotAt` (a time on the user's local day) and the
 * real time is now:
 *  - not yet due: 'wait'
 *  - the bank feed is data, not a message: it lands whenever it is first seen on its own day
 *  - a message slot goes only within SLOT_GRACE_MINUTES of its time, and never inside the user's
 *    quiet hours; otherwise it is 'skip' (dropped for good, not replayed later)
 */
export function missedSlotAction(slotAt: Date, now: Date, tz: string, hhmm: string, graceMinutes = SLOT_GRACE_MINUTES): SlotAction {
  const late = now.getTime() - slotAt.getTime();
  if (late < 0) return 'wait';
  if (hhmm === FEED) return toLocalIsoDay(slotAt, tz) === toLocalIsoDay(now, tz) ? 'fire' : 'skip';
  if (isQuietHours(now, tz)) return 'skip';
  return late <= graceMinutes * 60_000 ? 'fire' : 'skip';
}

/** The record that this user's slot of this kind on this local day has been handled (sent or dropped). */
export function slotKey(userId: string, kind: SlotKind, day: IsoDay): string {
  return `${userId}|${kind}|${day}`;
}

export interface SlotRun { hhmm: string; kind: SlotKind; key: string; at: Date; action: 'fire' | 'skip' }

/**
 * What to do now for one user: every slot of their local day that has come due and has no key yet,
 * in time order, each marked 'fire' or 'skip'. A user with no keys at all (an existing record from
 * before the ticker, or a brand new one) is "seen" for the first time: everything already past today
 * is skipped, so the first boot never sends a flood.
 */
export function planTick(o: { userId: string; now: Date; tz: string; fired: readonly string[] | undefined; graceMinutes?: number }): { day: IsoDay; runs: SlotRun[] } {
  const day = toLocalIsoDay(o.now, o.tz);
  const done = new Set(o.fired ?? []);
  const firstSight = o.fired === undefined;
  const runs: SlotRun[] = [];
  for (const hhmm of slotsOn(day)) {
    const kind = KIND_OF[hhmm];
    const key = slotKey(o.userId, kind, day);
    if (done.has(key)) continue;
    const at = localAt(day, hhmm, o.tz);
    const action = missedSlotAction(at, o.now, o.tz, hhmm, o.graceMinutes);
    if (action === 'wait') continue;
    runs.push({ hhmm, kind, key, at, action: firstSight ? 'skip' : action });
  }
  return { day, runs };
}

/** Adds keys to a user's record and drops the oldest, so the list stays short. */
export function recordSlotKeys(existing: readonly string[] | undefined, keys: readonly string[]): string[] {
  return [...(existing ?? []), ...keys].slice(-KEEP_KEYS);
}

/** The latest local day whose bank-feed slot has been handled, or undefined when there is none. */
export function lastFeedDay(keys: readonly string[] | undefined): IsoDay | undefined {
  let last: IsoDay | undefined;
  for (const k of keys ?? []) {
    const parts = k.split('|');
    if (parts[parts.length - 2] !== 'feed') continue;
    const day = parts[parts.length - 1] as IsoDay;
    if (!last || day > last) last = day;
  }
  return last;
}
