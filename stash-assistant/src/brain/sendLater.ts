// SEND_LATER_ENABLED=1 (owner request, 17 Nov 2026): payments booked for later ("send £20 to Jay tomorrow at 11am").
//
// Booking happens in brain/sendMoneyTurn.ts (the same read-back, ending "Reply YES and I'll text you the link tomorrow at 11am…"; the YES
// keeps the sealed draft in UserState.scheduledSends). This file fires them, lists them and cancels them:
//
//   ON TIME: a timer of its own is armed for the soonest booking (to the millisecond, so "in 1 minute" is a minute), re-armed after every
//   booking, cancel and firing. The scheduler's tick (about once a minute, and straight away after a restart) fires anything due the timer
//   missed and re-arms it. The timer only runs in the server with the real clock (startSendLaterTimer, server/index.ts).
//   AT MOST ONCE: a booking is marked 'firing' and SAVED before anything is asked of Plaid (as a scheduler slot is), and a firing in this
//   process is held in `firing`, so the timer and the tick can never both set it up; the draft's own reference also refuses a second
//   payment (sendMoneyTurn.ts execute: "already tried").
//   AT THE TIME: the same execute() as a YES to "send £20 to Jay": every limit, the bank and the payee are checked again; the message is
//   "It's time for the £20 to Jay you booked." then the approval link (or why it could not be set up). Stopped or paused: nothing is set
//   up or sent ('missed'). On WhatsApp with the 24-hour window closed (owner, 3 Dec 2026) the approved template goes with a "Send the
//   link" button and the booking waits for the tap ('asked', sendTheLinkTurn); with no approved id nothing is set up ('missed'). More than
//   LATE_MAX_MS late (the service was down): no link, one line saying so.
//
//   "scheduled payments", "my booked payments", "what payments are scheduled" -> the list (a locked topic in private mode)
//   "cancel 1", "cancel all", "cancel the £20 to Jay", "cancel the payment to Jay", and with one booking "cancel" / "cancel it" /
//   "cancel the scheduled payment" -> cancelled. These are read in brain/stop.ts BEFORE billing, so "cancel the payment" never opens
//   the subscription page while a payment is booked.
import type { Deps, OutboundKind, ScheduledSend, UserState, WaitTimers } from '../types';
import { sendLaterOn, sendMoneyOn } from '../features';
import { timeZoneFor } from '../bank/countries';
import { errorName, maskUserId } from '../log';
import * as later from '../copy/sendLater';
import { PENDING_NOTHING_MOVES } from '../copy/sendMoney';
import { askBooking, bookingLabel, bookingStarted, fireBooking, looksLikeAShop, openBookings, pendingSend, readSendSentence, tellMissed, waitingBookings } from './sendMoneyTurn';
import { onBookedChange, whenWords } from './sendWhen';
import { normaliseText } from './rules';

/** A booking found this late (the service was down at its time) is not fired: the person is told instead. */
export const LATE_MAX_MS = 2 * 60 * 60 * 1000;
/** The timer fires at most this early (timers can run a hair early); a booking this close is due. */
const EARLY_MS = 250;
/** The longest one timer is set for; past it the timer re-arms (setTimeout's own limit is about 24.8 days). */
const MAX_TIMER_MS = 6 * 60 * 60 * 1000;

const REAL_TIMERS: WaitTimers = {
  set: (fn, ms) => { const h = setTimeout(fn, ms); h.unref?.(); return h; },
  clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  now: () => Date.now(),
};

/** Bookings being fired in this process (the timer and the tick never both run one). */
const firing = new Set<string>();

// ---------------------------------------------------------------------------
// Firing
// ---------------------------------------------------------------------------

/** Fire every booking due at `now`, for everyone. One person's failure never stops the next. SEND_LATER_ENABLED unset: nothing. */
export async function fireDueBookings(deps: Deps, now: Date): Promise<number> {
  if (!sendLaterOn()) return 0;
  let fired = 0;
  for (const { profile } of deps.store.list()) {
    const userId = profile.userId;
    const state = deps.store.get(userId);
    if (!state?.scheduledSends?.length) continue;
    for (const b of waitingBookings(state)) {
      if (Date.parse(b.dueAt) - now.getTime() > EARLY_MS || firing.has(b.id)) continue;
      try {
        if (await fireOne(deps, userId, b.id, now)) fired += 1;
      } catch (err) {
        deps.log?.(`send later ${maskUserId(userId)}: fire failed (${errorName(err)})`);
      }
    }
  }
  return fired;
}

async function fireOne(deps: Deps, userId: string, id: string, now: Date): Promise<boolean> {
  const state = deps.store.get(userId);
  const b = state?.scheduledSends?.find((x) => x.id === id);
  if (!state || !b || b.status !== 'waiting' || firing.has(id)) return false;
  firing.add(id);
  try {
    // At most once: saved as 'firing' before anything else happens.
    b.status = 'firing';
    b.firedAt = now.toISOString();
    deps.store.put(state);
    const late = now.getTime() - Date.parse(b.dueAt) > LATE_MAX_MS;
    // STOP wins: nothing is set up and nothing is ever said about it.
    if (state.profile.stopped) { b.status = 'missed'; return true; }
    // Paused, or WhatsApp with its 24-hour window closed (transport/index.ts route): the link could not be texted, so nothing is set up.
    // Production readiness (R2-3): the one "couldn't text you the link" line is owed, and goes once they can be told (settleLeftBookings).
    if (state.profile.paused) { b.status = 'missed'; b.missedOwed = true; return true; }
    if (cannotTextNow(deps, userId)) {
      // Owner, 3 Dec 2026: the approved "It's time for the £20 to Jay you booked" template goes with a "Send the link" button, and the
      // booking waits for the tap ('asked'). Still nothing is set up at the bank. It could not go (no approved id, private mode, found
      // too late): missed, with its one line owed, as before.
      let asked = false;
      if (!late) {
        try { asked = await askBooking(deps, state, b, now); } catch (err) { deps.log?.(`send later ${maskUserId(userId)}: template not sent (${errorName(err)})`); }
      }
      if (!asked) { b.status = 'missed'; b.missedOwed = true; }
      else deps.log?.(`send later ${maskUserId(userId)}: outside the 24-hour window, asked by template`);
      return true;
    }
    if (late) {
      b.status = 'missed';
      await tellMissed(deps, state, b, now);
      return true;
    }
    if (!(await fireNow(deps, state, b, now))) return true;
    deps.log?.(`send later ${maskUserId(userId)}: fired ${Math.max(0, now.getTime() - Date.parse(b.dueAt))} ms after its time`);
    return true;
  } finally {
    firing.delete(id);
    if (deps.store.get(userId) === state) deps.store.put(state);
  }
}

/** The firing itself (the same execute() as a YES to "send £20 to Jay"). False when it failed: then it is never 'done' unless a payment was made. */
async function fireNow(deps: Deps, state: UserState, b: ScheduledSend, now: Date): Promise<boolean> {
  try {
    await fireBooking(deps, state, b, now);
    b.status = 'done';
    return true;
  } catch (err) {
    // Production readiness (R2-3): a firing that failed is never 'done'. A payment already made at Plaid is left to the status check
    // (its record says what happened); otherwise nothing was set up and the person is told so (best effort).
    deps.log?.(`send later ${maskUserId(state.profile.userId)}: firing failed (${errorName(err)})`);
    if (bookingStarted(deps, state, b)) b.status = 'done';
    else {
      b.status = 'missed';
      await tellMissed(deps, state, b, now).catch(() => { b.missedOwed = true; });
    }
    return false;
  }
}

/** A booking asked by template waits this long for the "Send the link" tap; after it nothing is set up ('missed'). */
export const ASK_MAX_MS = 24 * 60 * 60 * 1000;
/** A tap that comes after that is answered once, for this long. */
const ASK_GONE_TELL_MS = 7 * 24 * 60 * 60 * 1000;

/** "send the link", "send me the link", "send the link please" (the button's own words, tapped or typed). */
const SEND_THE_LINK = /^(?:ok(?:ay)? |yes |yep |please |pls )?send (?:me )?(?:the|that|my) link(?: now)?(?: please| pls)?$/;

/**
 * Owner, 3 Dec 2026: the "Send the link" tap on the booked-payment template (a text from the person, so the 24-hour window is open
 * again), or the same words typed. Every booking waiting for it is fired now, exactly as its time would have: the same checks, the same
 * "It's time for the £20 to Jay you booked." and the approval link. A tap that came too late is answered once ("that was a while ago").
 * False: not those words, or nothing was ever asked that way (then the text is read as any other).
 */
export async function sendTheLinkTurn(deps: Deps, state: UserState, raw: string, now: Date, say: (kind: OutboundKind, text: string) => Promise<void>): Promise<boolean> {
  if (!sendLaterOn() || !raw || !state.scheduledSends?.length || state.profile.stopped) return false;
  if (!SEND_THE_LINK.test(normaliseText(raw).replace(/[?.!]+$/, '').trim())) return false;
  const userId = state.profile.userId;
  const asked = state.scheduledSends.filter((b) => b.status === 'asked' && !firing.has(b.id)).sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
  const live = asked.filter((b) => now.getTime() - Date.parse(b.askedAt ?? b.dueAt) <= ASK_MAX_MS);
  for (const b of asked) if (!live.includes(b)) b.status = 'missed';
  if (live.length === 0) {
    const gone = state.scheduledSends
      .filter((b) => b.status === 'missed' && b.askedAt && !b.askGoneTold && now.getTime() - Date.parse(b.askedAt) <= ASK_GONE_TELL_MS)
      .sort((a, b) => Date.parse(b.askedAt ?? '') - Date.parse(a.askedAt ?? ''))[0];
    const label = gone ? bookingLabel(deps, userId, gone) : null;
    if (!gone || !label) { if (asked.length > 0) deps.store.put(state); return false; }
    gone.askGoneTold = true;
    deps.store.put(state);
    await say('reply', later.askGone(label.amount, label.name));
    return true;
  }
  for (const b of live) {
    firing.add(b.id);
    try {
      // At most once: saved as 'firing' before anything is asked of the bank, as at its time.
      b.status = 'firing';
      b.firedAt = now.toISOString();
      deps.store.put(state);
      if (await fireNow(deps, state, b, now)) deps.log?.(`send later ${maskUserId(userId)}: fired on the "Send the link" tap`);
    } finally {
      firing.delete(b.id);
      if (deps.store.get(userId) === state) deps.store.put(state);
    }
  }
  return true;
}

/** On WhatsApp with the 24-hour window closed nothing but a template can go (transport/index.ts route). */
const cannotTextNow = (deps: Deps, userId: string): boolean => deps.send.route?.(userId).via === 'template';

/** A booking left 'firing' this long with no firing in this process was cut off by a restart (the firing itself takes seconds). */
export const FIRING_STALE_MS = 5 * 60 * 1000;
/** An owed "couldn't text you the link" line older than this is dropped unsaid (it would only confuse). */
export const MISSED_TELL_MAX_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Production readiness (R2-3), every tick: bookings that were left behind.
 *  - 'firing' with no firing in this process for FIRING_STALE_MS (the process restarted mid-way): a payment made at Plaid is left to its
 *    status check ('done'); otherwise nothing was set up, so it is 'missed' and the person is told (or it is owed, as below).
 *  - 'missed' with its line owed (paused, or the WhatsApp window closed at the time): told once they can be (not paused, window open),
 *    within MISSED_TELL_MAX_MS. A stopped person is never told: the debt is dropped.
 */
async function settleLeftBookings(deps: Deps, now: Date): Promise<void> {
  for (const { profile } of deps.store.list()) {
    const userId = profile.userId;
    const state = deps.store.get(userId);
    if (!state?.scheduledSends?.length) continue;
    let changed = false;
    for (const b of state.scheduledSends) {
      if (b.status === 'firing' && !firing.has(b.id) && now.getTime() - Date.parse(b.firedAt ?? b.dueAt) > FIRING_STALE_MS) {
        changed = true;
        if (bookingStarted(deps, state, b)) { b.status = 'done'; continue; }
        b.status = 'missed';
        if (!state.profile.stopped) b.missedOwed = true;
        deps.log?.(`send later ${maskUserId(userId)}: a booking cut off while firing was marked missed`);
      }
      // Owner, 3 Dec 2026: asked by template and not tapped in ASK_MAX_MS: nothing was set up, and nothing more is said.
      if (b.status === 'asked' && !firing.has(b.id) && now.getTime() - Date.parse(b.askedAt ?? b.dueAt) > ASK_MAX_MS) { b.status = 'missed'; changed = true; continue; }
      if (b.status !== 'missed' || !b.missedOwed) continue;
      if (state.profile.stopped || now.getTime() - Date.parse(b.dueAt) > MISSED_TELL_MAX_MS) { delete b.missedOwed; changed = true; continue; }
      if (state.profile.paused || cannotTextNow(deps, userId)) continue;
      delete b.missedOwed; // once: a failed send is not tried again
      changed = true;
      try {
        await tellMissed(deps, state, b, now);
      } catch (err) {
        deps.log?.(`send later ${maskUserId(userId)}: missed line not sent (${errorName(err)})`);
      }
    }
    if (changed && deps.store.get(userId) === state) deps.store.put(state);
  }
}

/** The scheduler's tick (scheduler.ts tickAll): bookings left behind, then anything due the timer missed, then re-arm the timer. */
export async function sendLaterTick(deps: Deps, now: Date = deps.clock.now()): Promise<void> {
  if (!sendLaterOn()) return;
  await settleLeftBookings(deps, now);
  await fireDueBookings(deps, now);
  arm();
}

// ---------------------------------------------------------------------------
// The timer (server with the real clock only)
// ---------------------------------------------------------------------------

let timerDeps: Deps | null = null;
let timers: WaitTimers = REAL_TIMERS;
let handle: unknown = null;
let armedFor: number | null = null;

/** server/index.ts with the real clock (tests pass fake timers). Arms the timer for the soonest booking at once. */
export function startSendLaterTimer(deps: Deps, t: WaitTimers = REAL_TIMERS): void {
  timerDeps = deps;
  timers = t;
  onBookedChange(arm);
  arm();
}

export function stopSendLaterTimer(): void {
  if (handle !== null) timers.clear(handle);
  handle = null;
  armedFor = null;
  timerDeps = null;
  onBookedChange(null);
}

/** The soonest waiting booking's time, across everyone, or null. */
function soonest(deps: Deps): number | null {
  let min: number | null = null;
  for (const { profile } of deps.store.list()) {
    const st = deps.store.get(profile.userId);
    if (!st) continue;
    for (const b of waitingBookings(st)) {
      const t = Date.parse(b.dueAt);
      if (Number.isFinite(t) && (min === null || t < min)) min = t;
    }
  }
  return min;
}

/** (Re-)arm the timer for the soonest booking. No timer started, the switch off, or nothing booked: nothing armed. */
function arm(): void {
  const deps = timerDeps;
  if (!deps) return;
  if (!sendLaterOn()) { if (handle !== null) timers.clear(handle); handle = null; armedFor = null; return; }
  const next = soonest(deps);
  if (next === armedFor && handle !== null) return;
  if (handle !== null) timers.clear(handle);
  handle = null;
  armedFor = next;
  if (next === null) return;
  const wait = Math.min(MAX_TIMER_MS, Math.max(0, next - deps.clock.now().getTime()));
  handle = timers.set(() => {
    handle = null;
    armedFor = null;
    void fireDueBookings(deps, deps.clock.now())
      .catch((err) => deps.log?.(`send later timer failed (${errorName(err)})`))
      .finally(() => arm());
  }, wait);
}

// ---------------------------------------------------------------------------
// Listing and cancelling
// ---------------------------------------------------------------------------

const LIST = /^(?:(?:show|list|see|view|check)(?: me)? )?(?:all )?(?:my |the )?(?:scheduled|booked|upcoming|planned|future)(?: payments?| transfers?| sends?| money)$|^(?:what|which) (?:payments |transfers )?(?:have i |did i |do i have |are |is )?(?:scheduled|booked)(?: payments?)?$|^(?:what|which) payments? (?:are|have i) (?:scheduled|booked)$|^(?:what|which|any) (?:payments?|transfers?|sends?) (?:have i got |have i |do i have |i have |are |is )?(?:coming up|upcoming|lined up|waiting to go|still to go|booked in|set up to go)$|^(?:whats|what's|what is) (?:scheduled|booked)$/;
const CANCEL_N = /^(?:please )?cancel (?:number |no |booking |payment )?([1-9])$/;
const CANCEL_ALL = /^(?:please )?cancel (?:them )?all(?: (?:my |the )?(?:scheduled|booked)?(?: payments?| transfers?| of them)?)?$/;
/**
 * Whole messages that mean "cancel the booked one" when there is exactly one (brain/stop.ts plain(): lower case, no punctuation).
 * Production readiness (R2-1, R2-12): a bare "stop" ("stop", "stop please", "stop now") is the carrier opt-out (brain/stop.ts STOP_RE) and a
 * bare "undo" is the spend undo: neither is a cancel here. "stop it", "stop the payment", "undo that" still are.
 */
const BOOKED_THING = '(?: (?:the|my) (?:scheduled |booked )?(?:payment|transfer|send|money))';
const CANCEL_ONE = new RegExp(
  `^(?:please |pls )?(?:(?:cancel|dont send|do not send)(?: it| that| this)?${BOOKED_THING}?|(?:stop|undo)(?:(?: it| that| this)${BOOKED_THING}?|${BOOKED_THING}))(?: please| pls| now)?$`
  + '|^(?:please |pls )?cancel (?:the |my )?(?:scheduled|booked) (?:payment|transfer|send)s?$',
);
/** "cancel the £20 to jay", "cancel the payment to jay", "dont send the 20 50 to jay" (plain() makes £20.50 "20 50"). */
const CANCEL_NAMED = /^(?:please |pls )?(?:cancel|stop|dont send|do not send)(?: the| my)?(?: (?:scheduled|booked))?(?: (?:payment|transfer|money))?(?: (?:of )?(\d+)(?: (\d{2}))?)?(?: (?:payment|transfer))?(?: to| for) (\p{L}[\p{L} -]{0,40}?)(?: tomorrow| today| later)?$/u;

interface Line { b: ScheduledSend; amount: string; name: string; when: string }

function lines(deps: Deps, state: UserState, now: Date): Line[] {
  const tz = timeZoneFor(state.profile);
  const out: Line[] = [];
  for (const b of openBookings(state)) {
    const label = bookingLabel(deps, state.profile.userId, b);
    if (label) out.push({ b, amount: label.amount, name: label.name, when: b.status === 'asked' ? later.READY_NOW : whenWords(new Date(b.dueAt), now, tz) });
  }
  return out;
}

/** "scheduled payments": the list. True when it was the question (answered whatever the switch says once something is booked). */
export async function scheduledListTurn(deps: Deps, state: UserState, raw: string, now: Date, say: (kind: OutboundKind, text: string) => Promise<void>): Promise<boolean> {
  if (!sendLaterOn() || !raw) return false;
  if (!LIST.test(normaliseText(raw).replace(/[?.!]+$/, '').trim())) return false;
  const all = lines(deps, state, now);
  await say('reply', all.length ? later.list(all) : later.NONE);
  return true;
}

function cancelLines(deps: Deps, state: UserState, chosen: Line[]): void {
  for (const l of chosen) l.b.status = 'cancelled';
  deps.store.put(state);
  arm();
}

/**
 * brain/stop.ts, BEFORE "cancel" reaches the live-link reply or billing: a cancel aimed at a booked payment. `t` is stop.ts plain(raw).
 * Null: not ours (nothing booked, or not a cancel). Never for a stopped person, one answering DELETE, or a send question still open.
 */
export function scheduledCancelReply(deps: Deps, state: UserState, t: string, now: Date): string | null {
  if (!sendLaterOn() || state.profile.stopped || state.flags.deleteAskedAt || state.flow?.type === 'send_money') return null;
  if (openBookings(state).length === 0) return null;
  const all = lines(deps, state, now);
  if (all.length === 0) return null;
  const n = CANCEL_N.exec(t)?.[1];
  if (n) {
    const pick = all[Number(n) - 1];
    if (!pick) return later.noSuchNumber(all.length);
    cancelLines(deps, state, [pick]);
    return later.cancelled(pick.amount, pick.name);
  }
  if (CANCEL_ALL.test(t)) {
    cancelLines(deps, state, all);
    return all.length === 1 ? later.cancelled(all[0].amount, all[0].name) : later.cancelledAll(all.length);
  }
  const named = CANCEL_NAMED.exec(t);
  if (named) {
    const who = named[3].trim().replace(/\s+/g, ' ');
    const pence = named[1] ? Number(named[1]) * 100 + Number(named[2] ?? 0) : null;
    const hits = all.filter((l) => l.name.toLowerCase() === who && (pence === null || l.b.amountMinor === pence));
    if (hits.length === 0) return null; // not a booked one: read as before
    if (hits.length > 1) return later.whichToCancel(all);
    cancelLines(deps, state, hits);
    return later.cancelled(hits[0].amount, hits[0].name);
  }
  if (CANCEL_ONE.test(t)) {
    if (all.length > 1) return later.whichToCancel(all);
    cancelLines(deps, state, all);
    const line = later.cancelled(all[0].amount, all[0].name);
    // A link already out for another payment cannot be pulled back: said too, as the live-link reply would have.
    return pendingSend(state, now) ? `${line}\n${PENDING_NOTHING_MOVES}` : line;
  }
  return null;
}

/**
 * Action words gaps (20 Nov 2026): "cancel the payment to Jay", "cancel the £20 to Jay" with nothing booked to Jay (brain/stop.ts, after
 * scheduledCancelReply and the live-link reply). It was "I'm not sure what you mean", and "cancel the £20 to jay" was logged as £20 spent
 * "on cancel". Said plainly; a link already out cannot be pulled back, so that is said as the live-link reply says it. Null: not that
 * shape, or not a person ("cancel my payment to netflix" is a subscription, read as before).
 */
export function cancelNothingBookedReply(state: UserState, t: string, now: Date): string | null {
  if (!sendMoneyOn() || state.profile.stopped || state.flags.deleteAskedAt || state.flow?.type === 'send_money') return null;
  const named = CANCEL_NAMED.exec(t);
  if (!named) return null;
  const read = readSendSentence(`send £1 to ${named[3].trim().replace(/\s+/g, ' ')}`);
  if (!read || looksLikeAShop(state, read.name)) return null;
  if (pendingSend(state, now)) return PENDING_NOTHING_MOVES;
  return later.noneTo(read.name);
}
