// The scheduler (PLAN.md 8.4): walks the virtual clock forward and fires whatever
// would have fired in that window. Everything that is "due" is decided here from
// engine and copy outputs; no wording or number is made up in this file.
//
// Due instants per local day, in each user's own time zone (London for UK users, Lagos for
// Nigerian ones; nothing else ever fires on its own):
//   08:00  held over-alert (raised in quiet hours) goes out, if daily reminders are off
//   08:30  daily reminder (opt-in; carries a held over-alert when there is one)
//   13:00  bank feed: that day's persona transactions land
//   18:00  a plan they told Stash about is tomorrow (brain/memory.ts), else a bill heads-up
//          (2 days ahead); on Sunday, the weekly review (which mentions a Monday plan)
//   20:30  end-of-day rebalance (not on Sunday)
// Caps: quiet hours 21:30 to 08:00 (no slot falls inside them), at most one
// proactive message a day besides over alerts and the opted-in reminder, at most
// one queued question a day riding on a message that was going out anyway.
import type { Deps, IsoDay, IsoTime, OutboundKind, OutboundMessage, Pence, Snapshot, Txn, UserState } from '../types';
import * as copy from '../copy/messages';
import { billAmount, checkMessage, dueWhen } from '../copy/format';
import { refresh, releaseStaleQuestion } from '../brain/context';
import { afterNewTxns } from '../brain/events';
import { obligationTxnIds } from '../engine/analyse';
import { planWeek } from '../engine/budget';
import { addToGoal } from '../engine/goals';
import { dayState, tomorrowDaily } from '../engine/day';
import { nextQuestion } from '../engine/questions';
import { occurrencesBetween, weekReview } from '../engine/week';
import { generateDay, isEverydayDescription } from '../fixtures/generate';
import { getPersona } from '../fixtures/personas';
import { addDays, diffDays, localAt, localParts, toIsoDay, toLocalIsoDay, weekdayOf } from '../clock';
import { timeZoneFor } from '../bank/countries';
import * as copy2 from '../copy/linking';
import { dueTomorrow, isLinking } from '../brain/linking';
import { sendMissedTrialLink, trialTick, updatesStopped } from '../brain/trial';
import { withCurrency } from '../money';
import * as memoryCopy from '../copy/memory';
import { eventRoom, eventsOn } from '../brain/memory';
import { memoriesOf, roomForDay } from '../brain/memoryTurn';
import { EOD, EVENING, FEED, HELD, lastFeedDay, planTick, recordSlotKeys, REMINDER, SLOTS } from './slots';

export interface TickOptions extends AdvanceOptions {
  /** Real clock only: how late a message slot may still go (default SLOT_GRACE_MINUTES). Tests only. */
  graceMinutes?: number;
}

export interface AdvanceOptions {
  /** false: the bank feed only brings bills and pay, not the generated everyday spending. Default true. */
  everyday?: boolean;
}

/** A bill heads-up is worth sending when the bill is at least this share of the week's budget. */
const HEADS_UP_SHARE = 0.25;
/** The longest jump the clock may take in one go. */
const MAX_JUMP_DAYS = 400;
/** Heads-ups folded or sent in a single message. */
const MAX_HEADS_UPS = 3;


// ---------------------------------------------------------------------------
// Moving the clock
// ---------------------------------------------------------------------------

/** A jump of more than a year fails, even with nobody signed up. */
function assertJumpLength(from: Date, to: Date): void {
  if (diffDays(toIsoDay(from), toIsoDay(to)) > MAX_JUMP_DAYS) {
    throw new Error('That is too far ahead. Jump up to a year at a time.');
  }
}

/** Every due instant in (from, to] for one time zone, in time order. */
function dueInstants(from: Date, to: Date, tz: string): Date[] {
  const first = toLocalIsoDay(from, tz);
  const last = toLocalIsoDay(to, tz);
  const out: Date[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) {
    for (const hhmm of SLOTS) {
      const at = localAt(d, hhmm, tz);
      if (at.getTime() > from.getTime() && at.getTime() <= to.getTime()) out.push(at);
    }
  }
  return out;
}

/** Save the virtual time and tell the chat page (the clock itself already moved). */
function clockMoved(deps: Deps): void {
  const at = deps.clock.now().toISOString();
  deps.store.setMeta({ clockIso: at });
  deps.store.emit({ type: 'clock', at });
}

/**
 * Moves the clock forward to `to`, firing every due instant in between for every user,
 * in time order. A time that is not later than now just sets the clock (nothing fires).
 * Returns every message sent on the way.
 */
export async function advanceTo(deps: Deps, to: Date, opts: AdvanceOptions = {}): Promise<OutboundMessage[]> {
  if (!Number.isFinite(to.getTime())) throw new Error('That time is not valid.');
  const sent: OutboundMessage[] = [];
  const from = deps.clock.now();
  if (to.getTime() > from.getTime()) {
    assertJumpLength(from, to);
    // Each user's slots fall at their own local times; fire them all in time order (ties: store order).
    const users = deps.store.list();
    const due = users.flatMap((u, order) => dueInstants(from, to, timeZoneFor(u.profile)).map((at) => ({ at, order, userId: u.profile.userId })));
    due.sort((a, b) => a.at.getTime() - b.at.getTime() || a.order - b.order);
    for (const d of due) sent.push(...(await fireDue(deps, d.userId, d.at, opts)));
  }
  deps.clock.set(to.toISOString());
  clockMoved(deps);
  return sent;
}

/** Moves the clock forward by some minutes, firing what is due on the way. */
export async function advance(deps: Deps, minutes: number, opts: AdvanceOptions = {}): Promise<OutboundMessage[]> {
  if (!Number.isFinite(minutes)) throw new Error('Minutes must be a number.');
  return advanceTo(deps, new Date(deps.clock.now().getTime() + minutes * 60_000), opts);
}

/** Sets the clock to an exact time. Forward fires what is due on the way; backward just sets it. */
export async function setTime(deps: Deps, iso: IsoTime): Promise<OutboundMessage[]> {
  const to = new Date(iso);
  if (!Number.isFinite(to.getTime())) throw new Error('That time is not valid.');
  return advanceTo(deps, to, {});
}

// ---------------------------------------------------------------------------
// One user, one instant
// ---------------------------------------------------------------------------

interface Ctx {
  deps: Deps;
  state: UserState;
  userId: string;
  at: Date;
  day: IsoDay;
  sent: OutboundMessage[];
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Everything one user is due at exactly this instant (a slot time such as 08:30 in their own time zone).
 * Sets the clock to `at` so messages carry that time. Any other instant does nothing.
 * This is the virtual-clock path (the panel, scenarios, tests); the real clock uses tickAll.
 */
export async function fireDue(deps: Deps, userId: string, at: Date, opts: AdvanceOptions = {}): Promise<OutboundMessage[]> {
  const state = deps.store.get(userId);
  if (!state) return [];
  deps.clock.set(at.toISOString());
  const tz = timeZoneFor(state.profile);
  const parts = localParts(at, tz);
  const hhmm = `${pad(parts.hour)}:${pad(parts.minute)}`;
  if (!SLOTS.includes(hhmm)) return [];
  return runSlot(deps, userId, at, hhmm, opts);
}

/** Runs one slot for one user at `at` (a virtual slot instant, or the real time) and saves the result. */
async function runSlot(deps: Deps, userId: string, at: Date, hhmm: string, opts: AdvanceOptions): Promise<OutboundMessage[]> {
  const state = deps.store.get(userId);
  if (!state) return [];
  const tz = timeZoneFor(state.profile);
  const c: Ctx = { deps, state, userId, at, day: toLocalIsoDay(at, tz), sent: [] };
  await withCurrency(state.profile.currency, () => fireSlot(c, hhmm, opts));
  deps.store.put(state);
  return c.sent;
}

// ---------------------------------------------------------------------------
// The real clock: one tick for every user (task 1.2)
// ---------------------------------------------------------------------------

/**
 * One tick of the real clock for one user: runs the slots of their local day that have come due
 * and not been handled (see planTick / missedSlotAction). Every slot is recorded in the store
 * BEFORE anything is sent, so a restart or a second tick never sends it twice (a crash mid-send
 * loses that one message rather than repeating it). After downtime a stale slot is dropped, and at
 * most one message slot sends: once one has, the rest of this tick's due slots are dropped.
 * Messages carry the real time, and the trial end is read against it.
 */
export async function tickUser(deps: Deps, userId: string, now: Date, opts: TickOptions = {}): Promise<OutboundMessage[]> {
  const state = deps.store.get(userId);
  if (!state) return [];
  const { day, runs } = planTick({ userId, now, tz: timeZoneFor(state.profile), fired: state.flags.slotsFired, graceMinutes: opts.graceMinutes });
  // Days the service missed entirely: their bank data lands now, silently (before today's keys are recorded).
  if (state.flags.slotsFired !== undefined) catchUpFeeds(deps, state, day, opts);
  if (state.flags.slotsFired === undefined || runs.length > 0) {
    state.flags.slotsFired = recordSlotKeys(state.flags.slotsFired, runs.map((r) => r.key));
    deps.store.put(state);
  }
  const sent: OutboundMessage[] = [];
  let messaged = false;
  // The trial pay link is not dropped by the grace window: if its 18:00 slot is not running now, send it now.
  if (!runs.some((r) => r.hhmm === EVENING && r.action === 'fire') && await sendMissedTrialLink(deps, state, now)) {
    sent.push(...state.outbox.slice(-1));
    messaged = true;
    deps.store.put(state);
  }
  for (const run of runs) {
    if (run.action !== 'fire') continue;
    const isMessage = run.hhmm !== FEED;
    if (isMessage && messaged) continue;
    const out = await runSlot(deps, userId, now, run.hhmm, opts);
    if (isMessage && out.length > 0) messaged = true;
    sent.push(...out);
  }
  return sent;
}

/** One tick of the real clock for everyone. One user failing never stops the others. */
export async function tickAll(deps: Deps, now: Date = deps.clock.now(), opts: TickOptions = {}): Promise<OutboundMessage[]> {
  const sent: OutboundMessage[] = [];
  for (const { profile } of deps.store.list()) {
    try {
      sent.push(...(await tickUser(deps, profile.userId, now, opts)));
    } catch (err) {
      deps.log?.(`tick failed for ${profile.userId}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return sent;
}

async function fireSlot(c: Ctx, hhmm: string, opts: AdvanceOptions): Promise<void> {
  const { state } = c;
  // Website sign-ups: the trial messages go out at 18:00 whatever else is happening.
  if (hhmm === EVENING && state.profile.trialEndsAt && !state.profile.paused) {
    const before = c.state.outbox.length;
    await trialTick(c.deps, state, c.at);
    c.sent.push(...state.outbox.slice(before));
    // The trial notice is that day's one proactive message: nothing else but an over alert goes out.
    if (state.outbox.length > before) state.flags.lastProactiveDay = c.day;
  }
  // Still linking their bank, or the trial ended unpaid: nothing else is due.
  if (isLinking(state) || updatesStopped(state.profile, c.at)) return;
  // The bank feed keeps landing while paused (the world goes on); nothing is sent.
  if (hhmm === FEED) await bankFeed(c, opts);
  else if (state.profile.paused) {
    if (hhmm === HELD) state.flags.heldOverAlert = false;
  } else if (hhmm === HELD) await heldOver(c);
  else if (hhmm === REMINDER) await dailyReminder(c);
  else if (hhmm === EVENING) {
    if (weekdayOf(c.day) === 7) await weeklyReview(c);
    else if (!(await eventEve(c))) await evening(c);
  } else if (hhmm === EOD) await endOfDay(c);
  if (hhmm === EVENING && !state.profile.paused) await subscriptionReminders(c);
}

/** 18:00: the day-before reminder for each subscription, when they said yes to reminders. */
async function subscriptionReminders(c: Ctx): Promise<void> {
  const { state } = c;
  if (!state.flags.subReminders) return;
  const snap = refresh(state, c.at);
  const due = dueTomorrow(state, c.day, snap.analysis.obligations);
  if (due.length === 0) return;
  await send(c, 'sub_reminder', copy2.subReminder(due));
  state.flags.subRemindersSent = [...(state.flags.subRemindersSent ?? []), ...due.map((d) => d.key)].slice(-200);
}

async function send(c: Ctx, kind: OutboundKind, text: string): Promise<void> {
  c.sent.push(await c.deps.send(c.userId, kind, text));
}

// ---------------------------------------------------------------------------
// 13:00 bank feed
// ---------------------------------------------------------------------------

/** The transactions the persona's bank feed brings for a day (none until the day after sign-up). */
function feedTxns(state: UserState, day: IsoDay, everyday: boolean): Txn[] {
  const persona = getPersona(state.profile.personaId);
  const joinDay = toLocalIsoDay(new Date(state.profile.joinedAt), timeZoneFor(state.profile));
  if (!persona || day <= joinDay) return [];
  const known = new Set(state.txns.map((t) => t.id));
  // The history ends the day before sign-up, so the first feed also brings the sign-up day's bills
  // and pay (never its everyday spending: the demo buttons add that). Without this, a bill due on
  // sign-up day would later look like a payment that stopped.
  const fresh = (d: IsoDay, withEveryday: boolean) => generateDay(persona, d, joinDay).filter(
    (t) => !known.has(t.id) && (withEveryday || !isEverydayDescription(t.description)),
  );
  return [...fresh(joinDay, false), ...fresh(day, everyday)];
}

async function bankFeed(c: Ctx, opts: AdvanceOptions): Promise<void> {
  const txns = feedTxns(c.state, c.day, opts.everyday !== false);
  if (txns.length === 0) return;
  c.sent.push(...(await afterNewTxns(c.deps, c.userId, txns, { source: 'bank' })));
}

/**
 * Real clock, after downtime: the feed of every day that was missed lands, silently. The virtual clock
 * brings in every day it passes; the real one must end with the same transactions, but old days never
 * produce alerts or questions now (that would be a backlog). Days before the last one the ticker handled.
 */
function catchUpFeeds(deps: Deps, state: UserState, today: IsoDay, opts: AdvanceOptions): void {
  const last = lastFeedDay(state.flags.slotsFired);
  if (!last || last >= addDays(today, -1)) return;
  const tz = timeZoneFor(state.profile);
  // Nothing lands while they are linking a bank or after an unpaid trial (as in fireSlot).
  if (isLinking(state)) return;
  const first = addDays(last, 1) < addDays(today, -MAX_JUMP_DAYS) ? addDays(today, -MAX_JUMP_DAYS) : addDays(last, 1);
  let added = false;
  for (let d = first; d < today; d = addDays(d, 1)) {
    if (updatesStopped(state.profile, localAt(d, FEED, tz))) continue;
    const txns = feedTxns(state, d, opts.everyday !== false);
    if (txns.length > 0) { state.txns.push(...txns); added = true; }
  }
  if (added) deps.store.put(state);
}

// ---------------------------------------------------------------------------
// Shared pieces: cap, queued question, heads-ups
// ---------------------------------------------------------------------------

/** One proactive message a day (over alerts and the opted-in reminder do not count). */
function capUsed(c: Ctx): boolean {
  return c.state.flags.lastProactiveDay === c.day;
}

/**
 * Adds today's queued question to a message that is going out anyway: at most one a day,
 * only when nothing is waiting for an answer and the message does not already ask something.
 */
function withQuestion(c: Ctx, kind: OutboundKind, text: string): string {
  const { state } = c;
  if (state.flags.lastQueuedQuestionDay === c.day) return text;
  releaseStaleQuestion(state, c.at);
  if (state.questions.some((q) => q.status === 'asked')) return text;
  if (text.includes('?')) return text;
  const q = nextQuestion(state.questions);
  if (!q) return text;
  const withIt = copy.appendQuestion(text, q);
  if (checkMessage(withIt, kind).length > 0) return text;
  q.status = 'asked';
  q.askedAt = c.at.toISOString();
  state.flags.lastQueuedQuestionDay = c.day;
  return withIt;
}

interface HeadsUp { key: string; label: string; amount: Pence; due: IsoDay }

/** Counted bills going out in two days that are big next to the week (and not yet mentioned). */
function headsUps(c: Ctx, snap: Snapshot): HeadsUp[] {
  const { plan, analysis } = snap;
  if (plan.budget <= 0) return [];
  const target = addDays(c.day, 2);
  const out: HeadsUp[] = [];
  for (const o of analysis.obligations) {
    if (!o.counted || o.amount < HEADS_UP_SHARE * plan.budget) continue;
    for (const due of occurrencesBetween(o, target, target)) {
      const key = `${o.id}:${due}`;
      if (c.state.flags.headsUpSent.includes(key)) continue;
      out.push({ key, label: o.label, amount: o.amount, due });
    }
  }
  return out.sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label)).slice(0, MAX_HEADS_UPS);
}

/**
 * Folds heads-ups into a message as extra lines. A bill the message already names counts as told
 * (no duplicate line); a line that would break the message's limits is left out and stays unsent.
 */
function foldHeadsUps(c: Ctx, kind: OutboundKind, text: string, list: HeadsUp[]): string {
  let out = text;
  for (const h of list) {
    if (out.includes(`${h.label} ${billAmount(h.amount)}`)) {
      c.state.flags.headsUpSent.push(h.key);
      continue;
    }
    const line = copy.billHeadsUp({ label: h.label, amount: h.amount, due: h.due, today: c.day });
    const withLine = `${out}\n\n${line}`;
    if (checkMessage(withLine, kind).length > 0) continue;
    out = withLine;
    c.state.flags.headsUpSent.push(h.key);
  }
  return out;
}

/** Will the 20:30 message go out today? (Used at 18:00 to decide whether heads-ups ride on it.) */
function eodExpected(c: Ctx, snap: Snapshot): boolean {
  if (weekdayOf(c.day) === 7 || c.state.flags.eodSentDay === c.day) return false;
  if (c.state.profile.dailyReminders) return true;
  // Already told the week is over: an evening 'you went over' each day would only nag.
  if (snap.day.overWeek && c.state.flags.overWeekAlertWeek === snap.plan.weekStart) return false;
  return snap.day.overToday;
}

// ---------------------------------------------------------------------------
// 08:00 and 08:30: the morning
// ---------------------------------------------------------------------------

/** What yesterday looked like when an over-alert was held back overnight (undefined when it was not over). */
function yesterdayOver(snap: Snapshot, priorPlan: UserState['plan'], today: IsoDay) {
  if (!priorPlan) return undefined;
  const yesterday = addDays(today, -1);
  if (yesterday < priorPlan.weekStart || yesterday > priorPlan.weekEnd) return undefined;
  const y = dayState({
    plan: priorPlan, txns: snap.analysis.txns, obligationTxnIds: obligationTxnIds(snap.analysis), today: yesterday,
  });
  return y.overToday ? { spent: y.spentToday, allowance: y.allowanceToday, overWeek: y.overWeek, weekStart: priorPlan.weekStart } : undefined;
}

/** 08:00: an over-alert held in quiet hours goes out now (when reminders are on, the 08:30 message carries it). */
async function heldOver(c: Ctx): Promise<void> {
  const { state } = c;
  const flags = state.flags;
  if (!flags.heldOverAlert) return;
  if (state.profile.dailyReminders) return;
  const priorPlan = state.plan;
  const snap = refresh(state, c.at);
  const held = yesterdayOver(snap, priorPlan, c.day);
  flags.heldOverAlert = false;
  if (held) {
    await send(c, 'over_alert', copy.dailyReminder({
      name: state.profile.name, day: snap.day, billsSoon: [], today: c.day, heldOver: { spent: held.spent, allowance: held.allowance },
    }));
    flags.overAlertDay = addDays(c.day, -1);
    if (held.overWeek) flags.overWeekAlertWeek = held.weekStart;
  } else if (snap.day.overToday) {
    // It happened after midnight: today's own figures tell it.
    await send(c, 'over_alert', copy.overAlert({ day: snap.day, tomorrow: tomorrowDaily(snap.plan, snap.day) }));
    flags.overAlertDay = c.day;
    if (snap.day.overWeek) flags.overWeekAlertWeek = snap.plan.weekStart;
  }
}

/** 08:30: the opt-in daily reminder, with bills due today or tomorrow and any held over-alert. */
async function dailyReminder(c: Ctx): Promise<void> {
  const { state } = c;
  const flags = state.flags;
  if (!state.profile.dailyReminders || flags.reminderSentDay === c.day) return;
  const priorPlan = state.plan;
  const snap = refresh(state, c.at);
  const held = flags.heldOverAlert ? yesterdayOver(snap, priorPlan, c.day) : undefined;

  const billsSoon = snap.analysis.obligations
    .filter((o) => o.counted)
    .flatMap((o) => occurrencesBetween(o, c.day, addDays(c.day, 1)).map((due) => ({ label: o.label, amount: o.amount, due })));
  const base = copy.dailyReminder({
    name: state.profile.name, day: snap.day, billsSoon, today: c.day,
    ...(held ? { heldOver: { spent: held.spent, allowance: held.allowance } } : {}),
  });
  await send(c, 'daily_reminder', withQuestion(c, 'daily_reminder', base));
  flags.reminderSentDay = c.day;
  if (flags.heldOverAlert) {
    flags.heldOverAlert = false;
    if (held) {
      flags.overAlertDay = addDays(c.day, -1);
      if (held.overWeek) flags.overWeekAlertWeek = held.weekStart;
    }
  }
}

// ---------------------------------------------------------------------------
// 18:00: bill heads-up (Mon to Sat) or the Sunday review
// ---------------------------------------------------------------------------

async function evening(c: Ctx): Promise<void> {
  const { state } = c;
  const snap = refresh(state, c.at);
  const list = headsUps(c, snap);
  if (list.length === 0 || capUsed(c)) return;
  // The 20:30 message is coming: the heads-up rides on it instead of pinging twice.
  if (eodExpected(c, snap)) return;
  await sendHeadsUps(c, list);
}

/**
 * 18:00 the day before a plan they told Stash about ('going out Friday'): what that day can take,
 * with a one-off stretch paid for by the other days (never bills or goals). It is the day's one
 * proactive message: heads-ups ride on it, and its figures already include today's spending, so
 * the 20:30 rebalance is not sent as well. Returns true when it sent.
 */
async function eventEve(c: Ctx): Promise<boolean> {
  const { state } = c;
  const events = eventsOn(memoriesOf(state), addDays(c.day, 1));
  if (events.length === 0 || capUsed(c)) return false;
  const snap = refresh(state, c.at);
  const room = roomForDay(snap, addDays(c.day, 1));
  let text = memoryCopy.eventEve({ label: events[0].label, room: room === 'outside' ? null : room });
  text = foldHeadsUps(c, 'event_eve', text, headsUps(c, snap));
  await send(c, 'event_eve', text);
  for (const e of events) e.nudgedAt = c.at.toISOString();
  state.flags.lastProactiveDay = c.day;
  state.flags.eodSentDay = c.day;
  return true;
}

async function sendHeadsUps(c: Ctx, list: HeadsUp[]): Promise<void> {
  const [first, ...rest] = list;
  const lines = [copy.billHeadsUp({ label: first.label, amount: first.amount, due: first.due, today: c.day })];
  for (const h of rest) lines.push(`And ${h.label} ${billAmount(h.amount)} goes out ${dueWhen(h.due, c.day)}.`);
  const text = withQuestion(c, 'bill_heads_up', lines.join('\n'));
  await send(c, 'bill_heads_up', text);
  for (const h of list) c.state.flags.headsUpSent.push(h.key);
  c.state.flags.lastProactiveDay = c.day;
}

/** Sunday 18:00: the weekly review (always, unless paused), which also plans next week. */
async function weeklyReview(c: Ctx): Promise<void> {
  const { state } = c;
  const flags = state.flags;
  const snap = refresh(state, c.at);
  const { plan, analysis } = snap;
  if (flags.reviewSentWeek === plan.weekStart) return;

  // The week's goal money was set aside from this week's budget: it's now saved.
  state.goals = state.goals.map((g) => (g.status === 'active' && g.weeklyContribution > 0 ? addToGoal(g, g.weeklyContribution) : g));

  const nextPlan = planWeek({
    incomes: analysis.incomes, obligations: analysis.obligations, goals: state.goals,
    today: addDays(plan.weekStart, 7), usualWeek: snap.usualWeek,
  });
  const review = weekReview({
    plan, txns: analysis.txns, obligationTxnIds: obligationTxnIds(analysis),
    usualByCategory: Object.fromEntries(analysis.spending.map((s) => [s.category, s.weeklyAverage])),
    priorStreak: flags.streak, nextPlan, goals: state.goals,
  });

  let text = copy.weeklyReview(review);
  // A plan they told Stash about for Monday: priced from next week's money, which starts fresh.
  const monday = eventsOn(memoriesOf(state), addDays(c.day, 1));
  if (monday.length > 0) {
    const line = memoryCopy.eventReviewLine({ label: monday[0].label, room: eventRoom(nextPlan.available, 7) });
    if (checkMessage(`${text}\n\n${line}`, 'weekly_review').length === 0) {
      text = `${text}\n\n${line}`;
      for (const e of monday) e.nudgedAt = c.at.toISOString();
    }
  }
  text = foldHeadsUps(c, 'weekly_review', text, headsUps(c, snap));
  if (!review.leftoverOffer) text = withQuestion(c, 'weekly_review', text);
  await send(c, 'weekly_review', text);

  flags.streak = review.streak;
  flags.reviewSentWeek = plan.weekStart;
  flags.lastProactiveDay = c.day;
  if (review.leftoverOffer) {
    state.flow = { type: 'leftover', amount: review.leftoverOffer.amount, goalId: review.leftoverOffer.goalId };
  }
}

// ---------------------------------------------------------------------------
// 20:30: end-of-day rebalance
// ---------------------------------------------------------------------------

async function endOfDay(c: Ctx): Promise<void> {
  const { state } = c;
  const flags = state.flags;
  if (state.profile.paused) return;
  const snap = refresh(state, c.at);
  const list = headsUps(c, snap);

  if (eodExpected(c, snap) && !capUsed(c)) {
    const { plan, day } = snap;
    let text = copy.eodRebalance({
      spentToday: day.spentToday, tomorrow: tomorrowDaily(plan, day), remainingWeek: day.remainingWeek, overWeek: day.overWeek,
    });
    text = foldHeadsUps(c, 'eod_rebalance', text, list);
    text = withQuestion(c, 'eod_rebalance', text);
    await send(c, 'eod_rebalance', text);
    flags.eodSentDay = c.day;
    flags.lastProactiveDay = c.day;
    return;
  }
  // No rebalance today: a heads-up that was waiting for it must not be lost.
  if (list.length > 0 && !capUsed(c) && weekdayOf(c.day) !== 7) await sendHeadsUps(c, list);
}
