// The scheduler (PLAN.md sections 3.2 to 3.5): walks the virtual clock forward and fires whatever
// would have fired in that window. Everything that is "due" is decided here from
// engine and copy outputs; no wording or number is made up in this file.
//
// Due instants per local day, in each user's own time zone (London for UK users, Lagos for
// Nigerian ones; nothing else ever fires on its own):
//   08:00  held over-alert (raised in quiet hours) goes out, if daily reminders are off
//   08:30  daily reminder (opt-in; carries a held over-alert when there is one)
//   13:00  bank feed: that day's persona transactions land
//   18:00  the evening message: whatever is due out of the trial notice / pay link, a plan they told
//          Stash about that is tomorrow (brain/memory.ts), a bill heads-up (2 days ahead), a
//          subscription reminder; on Sunday, the weekly review (which mentions a Monday plan)
//   20:30  end-of-day rebalance (not on Sunday)
// Caps: quiet hours 21:30 to 08:00 (no slot falls inside them), at most one proactive message a day
// besides over alerts and the opted-in reminder when it is important (task 8.5: otherwise the reminder IS that day's one message),
// at most one queued question a day riding on a message
// that was going out anyway. The cap lives in ONE place, scheduler/proactive.ts: every proactive part
// that is due is handed to composeProactive, which makes the day's single message out of them, and
// sendProactive (below) is the only place a proactive message is sent. A promised event text that
// the day's message could not carry stays owed (brain/memory.ts eventsOwed) and goes first thing.
import type { BankSync, Deps, IsoDay, IsoTime, OutboundKind, OutboundMessage, Pence, Question, SendOptions, SendRoute, Snapshot, Txn, UserState, WeekReview } from '../types';
import * as copy from '../copy/messages';
import { markFlowAsked } from '../brain/lastThing';
import { billAmount, checkMessage, dueWhen, LIMITS } from '../copy/format';
import { refresh, releaseStaleQuestion } from '../brain/context';
import { afterNewTxns } from '../brain/events';
import { obligationTxnIds } from '../engine/analyse';
import { planWeek } from '../engine/budget';
import { addToGoal, settleGoals } from '../engine/goals';
import { goalStanding, weekGoals } from '../brain/goalPlan';
import * as goalPlanCopy from '../copy/goalPlan';
import { dayState, spentBetween } from '../engine/day';
import { nextQuestion } from '../engine/questions';
import { noAskCoversQuestion } from '../brain/knowledge';
import { isSplitCheck, settleSplits, splitNotesDue, splitNoteTold, splitQuestionAsked, splitQuestionCarriedBy } from '../brain/splitPaid';
import { sendUrgent } from '../brain/urgent';
import { largeNoteDue, largePaymentOn } from '../brain/largePaymentTurn';
import { goalPlanOn, notifyPrefsOn, oweOn, safeToSpendOn, urgentNotesOn } from '../features';
import { sendMoneyIn } from '../brain/moneyInNote';
import { wants } from '../brain/notifyPrefs';
import { habitDueLine, noticedDue } from '../brain/noticingTurn';
import * as stsCopy from '../copy/safeToSpend';
import { outingCap, outingPlan, overNoteMin, weekByBalance } from '../brain/safeToSpend';
import { capByBalance, sentDay, tomorrowByBalance } from '../engine/balanceCap';
import { BY_BALANCE } from '../copy/balance';
import { splitOn } from '../brain/splitTurn';
import { occurrencesBetween, weekReview } from '../engine/week';
import { generateDay, isEverydayDescription } from '../fixtures/generate';
import { getPersona } from '../fixtures/personas';
import { applyDemoFeed, demoBanksOnly } from '../fixtures/demoBanks';
import { addDays, diffDays, localAt, localMinutes, localParts, toIsoDay, toLocalIsoDay, weekdayOf } from '../clock';
import { timeZoneFor } from '../bank/countries';
import * as copy2 from '../copy/linking';
import { dueTomorrow, finishStuckReading, isLinking, relinkMessage } from '../brain/linking';
import { promisedLater } from '../brain/promised';
import { founderClock, settleTrialPrice, trialDue, trialPhase, updatesStopped } from '../brain/trial';
import { founderPausePlan, settleFounderPause } from '../billing/founderPause';
import { bankPausePlan, syncBankPause } from '../billing/bankPause';
import { billingDue } from '../billing/notes';
import { withCurrency } from '../money';
import * as memoryCopy from '../copy/memory';
import { eventRoom, eventsOn, eventsOwed } from '../brain/memory';
import { memoriesOf, roomForDay } from '../brain/memoryTurn';
import { syncBank } from '../bank/sync';
import { maskUserId, safeError } from '../log';
import { track } from '../analytics';
import { everPaid } from '../billing/subscription';
import { adoptEarlyLink } from '../bank/state';
import { banksOf, multiBankOn } from '../bank/banks';
import { disconnectStopped, stoppedNoRead } from '../bank/stopped'; // run 9 task 21.3 (STOP_BANK_ENABLED=1 only)
import { addressName } from '../brain/replyStyle'; // review fix 1: the name they asked to be called, passed in (never swapped into text)
import { isDormant } from '../lock/dormant'; // security S4.5 (DORMANT_GUARD=1 only)
import { hiddenFormText, hiddenTemplateFor } from '../lock/hiddenForm';
import { heldOfKind, LOCKED_PARTS, privateModeOn, privateProactive, type HeldParts } from '../lock/privateMode'; // security S4.4 (PASSKEY_ENABLED=1 only)
import { bankRequiredTick, lockedOut, reapproving } from '../brain/bankRequired'; // run 8 task 18.1, run 9 task 20.3 (BANK_REQUIRED=1 only)
import { EOD, EVENING, FEED, HELD, lastFeedDay, planTick, recordSlotKeys, REMINDER, slotKey, slotsOn, WEEK_START } from './slots';
import { capExempt, composeProactive, EVENT_TEXT_HOUR, MAY_CARRY_QUESTION, MESSAGE_KIND, PROMISED, proactiveAllowed, reminderImportance, templateLead, type Part, type ReminderFacts } from './proactive';
import * as tpl from '../transport/templates';
import { planOn, reviewAutoChange, reviewPlanOf, reviewSuggestion, suggestionOffered } from '../brain/planTurn';
import { priceForUser } from '../billing/price';
import { accessOf, restartAllowed } from '../billing/subscription';
import { recordRetentionTick } from '../store/recordRetention'; // security run S3 (RECORD_RETENTION=1 only)
import { sendMoneyTick } from '../brain/sendMoneyTurn';
import { sendLaterTick } from '../brain/sendLater';
import { pendingRevokeTick } from '../brain/stop';
import { countOp } from '../opsCounters';

export interface TickOptions extends AdvanceOptions {
  /** Real clock only: how late a message slot may still go (default SLOT_GRACE_MINUTES). Tests only. */
  graceMinutes?: number;
  /** Hardening R6 (OPS-7): one person's share of a tick before tickAll moves on (default TICK_USER_BUDGET_MS). Tests only. */
  userBudgetMs?: number;
  /** Hardening R6 (OPS-7): what runs for one person (default tickUser). Tests only. */
  runUser?: (userId: string) => Promise<OutboundMessage[]>;
}

export interface AdvanceOptions {
  /** false: the bank feed only brings bills and pay, not the generated everyday spending. Default true. */
  everyday?: boolean;
  /** true: the bank feed lands without any alert or question (the first time the ticker sees a user). Real clock only. */
  silent?: boolean;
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
    for (const hhmm of slotsOn(d)) {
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
  /** Set by the 18:00 evening message only: today's Sunday review is going out in it, so the trial pay link may ride on it (brain/trial.ts). */
  reviewToday?: boolean;
  /** Run 8 review finding 2: the split_paid question withQuestion just put on the message being sent (its id is recorded after the send). */
  carried?: Question;
  /** Security S4.4 (private mode only): the message about to go, split into its open and locked parts (heldFromParts). Used once by send. */
  held?: HeldParts;
  /** Security S4.4: the queued question withQuestion just put at the end of the message (its exact words), so private mode holds it apart. */
  question?: string;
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
  if (!slotsOn(toLocalIsoDay(at, tz)).includes(hhmm)) return [];
  return runSlot(deps, userId, at, hhmm, opts);
}

/**
 * Saves the user the work was done on, but only while that is still the stored record. A slot or catch-up can wait on the bank
 * for seconds; if the person deleted their data meanwhile (the record is gone or replaced) putting the old copy back would
 * bring the whole person back (phone, sealed bank credential) and later slots would message someone told it was all deleted.
 * Same check as the router's and bank/sync.ts's. Then the work is dropped, and so is what it was about to report as sent.
 */
function saveUnlessGone(deps: Deps, userId: string, state: UserState, sent: OutboundMessage[]): OutboundMessage[] {
  if (deps.store.get(userId) !== state) return [];
  deps.store.put(state);
  return sent;
}

/** Runs one slot for one user at `at` (a virtual slot instant, or the real time) and saves the result. */
async function runSlot(deps: Deps, userId: string, at: Date, hhmm: string, opts: AdvanceOptions): Promise<OutboundMessage[]> {
  const state = deps.store.get(userId);
  if (!state) return [];
  const tz = timeZoneFor(state.profile);
  const c: Ctx = { deps, state, userId, at, day: toLocalIsoDay(at, tz), sent: [] };
  settleTrialPrice(state, at);
  noteTrialEnd(c);
  await withCurrency(state.profile.currency, async () => {
    await fireSlot(c, hhmm, opts);
    // Run 8 task 17.1 (URGENT_NOTES_ENABLED=1): split notes that go as their own message (brain/urgent.ts); nothing with it unset.
    // Task 17.3 (OWE_ENABLED=1): the owed reminder and "Mark it done?" go through the same sender.
    if (!opts.silent && (urgentNotesOn() || oweOn())) c.sent.push(...(await sendUrgent(deps, state, at)));
    // NOTIFY_PREFS_ENABLED=1 and the person asked for it only: the money-in note, as its own message (brain/moneyInNote.ts).
    if (!opts.silent) c.sent.push(...(await sendMoneyIn(deps, state, at)));
  });
  return saveUnlessGone(deps, userId, state, c.sent);
}

// ---------------------------------------------------------------------------
// The real clock: one tick for every user (task 1.2)
// ---------------------------------------------------------------------------

/**
 * One tick of the real clock for one user: runs the slots of their local day that have come due
 * and not been handled (see planTick / missedSlotAction). Every slot is recorded in the store
 * BEFORE anything is sent, so a restart or a second tick never sends it twice (a crash mid-send
 * loses that one message rather than repeating it). After downtime a stale slot is dropped, and at
 * most one message slot sends: once one has, the rest of this tick's due slots are dropped. Messages
 * carry the real time, and the trial end is read against it.
 *
 * Promises are not dropped with a stale slot. When a message slot was missed and nothing went out this
 * tick, whatever is still owed (the trial notice or pay link, an event text) goes now, as one message
 * under the same daily rule, at the first tick outside quiet hours (see catchUp). The first time a
 * user is seen, today's bank feed still lands, silently: it is data, not a message.
 */
export async function tickUser(deps: Deps, userId: string, now: Date, opts: TickOptions = {}): Promise<OutboundMessage[]> {
  const state = deps.store.get(userId);
  if (!state) return [];
  if (settleTrialPrice(state, now)) deps.store.put(state);
  // A founder with a live subscription is not charged during the founder period (billing/founderPause.ts): asked of the payment provider
  // once per subscription and remembered. Nothing is awaited unless a step is due, so every other tick is exactly as before. A person
  // deleted while the provider was being asked is gone: nothing more runs for them (and nothing is saved back).
  if (founderPausePlan(state, now)) {
    await settleFounderPause(deps, state, now);
    if (deps.store.get(userId) !== state) return [];
  }
  // Run 9 task 22.1: while BANK_REQUIRED has locked the person, their subscription payments are paused (and resumed when the lock lifts).
  // Nothing is awaited unless a step is due. A person deleted meanwhile is gone: nothing more runs for them.
  if (bankPausePlan(state, now)) {
    await syncBankPause(deps, state, now);
    if (deps.store.get(userId) !== state) return [];
  }
  const { day, runs } = planTick({ userId, now, tz: timeZoneFor(state.profile), fired: state.flags.slotsFired, graceMinutes: opts.graceMinutes });
  const firstSight = state.flags.slotsFired === undefined;
  // Days the service missed entirely: their bank data lands now, silently (before today's keys are recorded).
  if (!firstSight) catchUpFeeds(deps, state, day, opts);
  if (firstSight || runs.length > 0) {
    state.flags.slotsFired = recordSlotKeys(state.flags.slotsFired, runs.map((r) => r.key));
    deps.store.put(state);
  }
  const sent: OutboundMessage[] = [];
  let messaged = false;
  for (const run of runs) {
    if (run.action !== 'fire') {
      // First sight marks every slot of today dropped, but the bank feed is not a message: it lands, with no alert or question.
      if (firstSight && run.hhmm === FEED) await runSlot(deps, userId, now, FEED, { ...opts, silent: true });
      continue;
    }
    const isMessage = run.hhmm !== FEED;
    if (isMessage && messaged) continue;
    const out = await runSlot(deps, userId, now, run.hhmm, opts);
    if (isMessage && out.length > 0) messaged = true;
    sent.push(...out);
  }
  if (!messaged && runs.some((r) => r.action === 'skip' && r.hhmm !== FEED)) sent.push(...(await runCatchUp(deps, userId, now)));
  // Run 8 task 17.1 (URGENT_NOTES_ENABLED=1): every tick, so an urgent split note goes as soon as quiet hours end, the window opens or a
  // new day gives the cap room (brain/urgent.ts). Nothing with it unset. Task 17.3: also with OWE_ENABLED=1 (the owe notes).
  if (urgentNotesOn() || oweOn()) {
    const current = deps.store.get(userId);
    if (current) {
      const out = await withCurrency(current.profile.currency, () => sendUrgent(deps, current, now));
      if (out.length > 0) sent.push(...saveUnlessGone(deps, userId, current, out));
    }
  }
  // NOTIFY_PREFS_ENABLED=1 only: every tick, so a money-in note goes as soon as quiet hours end or the window opens, and one the read
  // made when they texted brought in goes within the minute (brain/moneyInNote.ts). Nothing is worked out unless a payment waits.
  if (notifyPrefsOn()) {
    const current = deps.store.get(userId);
    if (current && (current.flags.moneyInFresh ?? []).length > 0) {
      const mark = (): string => `${(current.flags.moneyInFresh ?? []).join(',')}|${current.flags.moneyInWaitUntil ?? ''}`;
      const before = mark();
      const out = await withCurrency(current.profile.currency, () => sendMoneyIn(deps, current, now));
      // (Saved when nothing went too, but only when the waiting list changed: a payment dropped from it is not worked out again each
      // tick, and a note held by quiet hours or the day's cap costs no write a minute.)
      if (out.length > 0 || mark() !== before) sent.push(...saveUnlessGone(deps, userId, current, out));
    }
  }
  return sent;
}

/** Hardening R6 (OPS-7): how many people a tick works on at once. */
export const TICK_CONCURRENCY = 4;
/** Hardening R6 (OPS-7): one person's share of a tick. Past it the tick moves on; their work finishes (or not) in the background. */
export const TICK_USER_BUDGET_MS = 30_000;
/** A tick at least this long is logged with its duration (a shorter one only shows in the ticks / tickMs counters). */
export const TICK_SLOW_LOG_MS = 10_000;

/**
 * Hardening R6 (OPS-7): the people whose tick is still running (one that passed TICK_USER_BUDGET_MS and was left to finish), per store.
 * Such a person is skipped by the next ticks until it settles, so one person never has two ticks at once (no second bank read piling up,
 * and their slot keys, committed before any send, are read by one tick at a time).
 */
const stillRunning = new WeakMap<object, Set<string>>();
const runningFor = (store: object): Set<string> => {
  let set = stillRunning.get(store);
  if (!set) { set = new Set(); stillRunning.set(store, set); }
  return set;
};

/**
 * One tick of the real clock for everyone. One user failing never stops the others. Hardening R6 (OPS-7): TICK_CONCURRENCY people at a
 * time, each with TICK_USER_BUDGET_MS, so one slow bank cannot hold everyone; the messages come back in the store's order, as before.
 * Slot keys stay committed before sending inside tickUser (at most once), whatever order people finish in.
 */
export async function tickAll(deps: Deps, now: Date = deps.clock.now(), opts: TickOptions = {}): Promise<OutboundMessage[]> {
  const started = Date.now();
  const users = deps.store.list().map((s) => s.profile.userId);
  const running = runningFor(deps.store);
  const budget = opts.userBudgetMs ?? TICK_USER_BUDGET_MS;
  const run = opts.runUser ?? ((userId: string) => tickUser(deps, userId, now, opts));
  const results: OutboundMessage[][] = users.map(() => []);
  let next = 0;
  let late = 0;
  let skipped = 0;
  const one = async (i: number): Promise<void> => {
    const userId = users[i]!;
    if (running.has(userId)) { skipped += 1; return; }
    running.add(userId);
    let work: Promise<OutboundMessage[]>;
    try { work = run(userId); } catch (err) { work = Promise.reject(err); }
    const settled = work.then(
      (out) => ({ out }),
      (err: unknown) => { deps.log?.(`tick failed for ${maskUserId(userId)}: ${safeError(err)}`); return { out: [] as OutboundMessage[] }; },
    ).finally(() => { running.delete(userId); });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const overBudget = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), budget); });
    try {
      const done = await Promise.race([settled, overBudget]);
      if (done === null) {
        late += 1;
        countOp('tickUserTimeouts');
        deps.log?.(`tick for ${maskUserId(userId)} passed ${Math.round(budget / 1000)} s; moved on (it finishes in the background)`);
        return;
      }
      results[i] = done.out;
    } finally {
      clearTimeout(timer);
    }
  };
  const worker = async (): Promise<void> => {
    while (next < users.length) await one(next++);
  };
  await Promise.all(Array.from({ length: Math.min(TICK_CONCURRENCY, users.length) }, () => worker()));
  await recordRetentionTick(deps, now); // security run S3: RECORD_RETENTION=1 only, at most once a day; unset it returns at once
  await sendMoneyTick(deps, now); // hardening B7 (DAT-14): pending payments no check in this process watches; SEND_MONEY_ENABLED=1 only
  try { await sendLaterTick(deps, now); } catch (err) { deps.log?.(`booked payments not fired (${safeError(err)})`); } // SEND_LATER_ENABLED=1 only
  try { await pendingRevokeTick(deps, now); } catch (err) { deps.log?.(`kept bank revokes not tried (${safeError(err)})`); } // hardening B9 (DAT-6)
  try { await finishStuckReading(deps, now); } catch (err) { deps.log?.(`tick failed: sign-ups left reading not finished (${safeError(err)})`); } // R7-2
  const ms = Date.now() - started;
  if (ms >= TICK_SLOW_LOG_MS || late > 0 || skipped > 0) {
    deps.log?.(`tick: ${users.length} users in ${ms} ms${late ? `, ${late} past the ${Math.round(budget / 1000)} s limit` : ''}${skipped ? `, ${skipped} still running from an earlier tick` : ''}`);
  }
  return results.flat();
}

async function fireSlot(c: Ctx, hhmm: string, opts: AdvanceOptions): Promise<void> {
  const { state } = c;
  // 18:00: the evening message. It also carries the trial messages, which go out whatever else is happening
  // (website sign-ups, even while still linking a bank), so it decides for itself who is live. (Production readiness R7-3: not before
  // the bank link itself, when the free week has not started: brain/trial.ts trialStepToday.)
  // Production readiness (R6-3): today's 13:00 bank read failed: it is tried once more now, before the evening message, so tonight's
  // figures are not built on old data. The 18:00 slot runs once a day, so this is the one retry.
  // NOTIFY_PREFS_ENABLED=1 and the money-in note on only (moneyInReadDue): the bank is read now too, so the note is hours behind at most.
  if (hhmm === EVENING && (feedRetryDue(c) || moneyInReadDue(c, hhmm))) await bankFeed(c, opts);
  if (hhmm === EVENING) return evening(c);
  // Run 9 task 21.3 (STOP_BANK_ENABLED=1 only; unset, a stopped person's bank is read as before): no bank read while stopped. After
  // STOPPED_DISCONNECT_DAYS every bank is disconnected, silently (bank/stopped.ts).
  if (hhmm === FEED && stoppedNoRead(state)) {
    if (await disconnectStopped(c.deps, state, c.at)) c.deps.store.put(state);
    return;
  }
  // Still linking their bank, or the trial ended unpaid: nothing else is due.
  if (isLinking(state) || updatesStopped(state.profile, c.at)) return;
  // Run 8 task 18.1 (BANK_REQUIRED=1 only; unset, never true): a broken bank link past its grace period gets nothing proactive.
  if (lockedOut(state, c.at)) return;
  // The bank feed keeps landing while paused (the world goes on); nothing is sent.
  if (hhmm === FEED) await bankFeed(c, opts);
  else if (state.profile.paused) {
    if (hhmm === HELD) { state.flags.heldOverAlert = false; delete state.flags.heldOverInfo; }
  } else if (hhmm === HELD) {
    if (moneyInReadDue(c, hhmm)) await bankFeed(c, opts);
    await heldOver(c);
    // Anything still owed from yesterday goes now (an event text, a subscription reminder, a review that could not go),
    // unless the 08:30 reminder will carry the event and subscription lines.
    // A held pay-landed text rides on the 08:30 reminder too (task 8.5 rework), so it does not take the day first.
    await sendOwed(c, state.profile.dailyReminders ? ['billing', 'review', 'relink'] : ['billing', 'review', 'event', 'sub', 'pay', 'relink', 'large']);
  } else if (hhmm === REMINDER) await dailyReminder(c);
  else if (hhmm === WEEK_START) await weekStart(c); // SAFE_TO_SPEND_ENABLED=1 only: the slot does not exist otherwise (slots.ts slotsOn)
  else if (hhmm === EOD) {
    if (moneyInReadDue(c, hhmm)) await bankFeed(c, opts);
    await endOfDay(c);
  }
}

/**
 * NOTIFY_PREFS_ENABLED=1 only, for a person who asked to be told when money comes in: is the bank read at this slot as well? At 08:00,
 * 18:00 and 20:30, which with the 13:00 read makes four reads a day without the person present (the most UK open banking allows), so
 * the note is a few hours behind at most. A real bank only (a demo persona's day lands once, at 13:00), and never while paused,
 * stopped, linking, locked out or after an unpaid free period (nothing is sent then, so nothing extra is read).
 */
function moneyInReadDue(c: Ctx, hhmm: string): boolean {
  const { state } = c;
  if (hhmm !== HELD && hhmm !== EVENING && hhmm !== EOD) return false;
  if (!notifyPrefsOn() || !wants(state, 'money_in')) return false;
  if (!state.bank || demoBanksOnly(state)) return false;
  if (state.profile.paused || state.profile.stopped || stoppedNoRead(state)) return false;
  return !isLinking(state) && !updatesStopped(state.profile, c.at) && !lockedOut(state, c.at);
}

const isPart = (p: Part | null): p is Part => p !== null;

/** Send options carrying a template, when there is one (none: the message only goes inside the WhatsApp window). */
const withTemplate = tpl.templateOpts;

// ---------------------------------------------------------------------------
// THE daily rule: every proactive message goes through sendProactive (proactive.ts has the rule itself)
// ---------------------------------------------------------------------------

async function send(c: Ctx, kind: OutboundKind, text: string, opts?: SendOptions): Promise<OutboundMessage> {
  // Security S4.5 (DORMANT_GUARD=1 only; unset, isDormant is false): a dormant number gets the hidden form, never the figures, and no
  // template built from them (lock/hiddenForm.ts). FAIL-SAFE: outside the WhatsApp window it is then not sent at all (no_window).
  const held = c.held;
  delete c.held;
  let hold: (() => void) | undefined;
  if (isDormant(c.state, c.at)) { text = hiddenFormText(kind); opts = undefined; }
  else {
    // Security S4.4 (PASSKEY_ENABLED=1 and the person turned private mode on; otherwise null and nothing changes): the hidden form, and
    // the real message is held for their next text. Outside the window only the hidden template (no SID yet: no_template, not sent).
    const hidden = privateProactive(c.state, c.at, kind, held ?? heldOfKind(kind, text), opts);
    if (hidden) { text = hidden.text; opts = hidden.opts; hold = hidden.hold; }
  }
  const message = opts ? await c.deps.send(c.userId, kind, text, opts) : await c.deps.send(c.userId, kind, text);
  if (hold && !wasRefused(message)) hold(); // held only when the hidden form really went (FAIL-SAFE: nothing to release otherwise)
  c.sent.push(message);
  return message;
}

/**
 * Security S4.4: the day's composed message split for private mode. `text` is what would go (composed, plus split notes and a question);
 * locked parts (lock/privateMode.ts LOCKED_PARTS) are composed apart, so the release says the rest in chat and the locked part only on
 * the verify page.
 */
function heldFromParts(composedText: string, carried: readonly Part[], full: string, question?: string): HeldParts {
  // The carried question (withQuestion) names a payer or shop and an amount: held apart, released as a link line it can be answered from.
  // FAIL-SAFE: a question that is not where withQuestion puts it (the end) cannot be separated, so the whole message is locked.
  if (question && !full.endsWith(question)) return { locked: full };
  const text = question ? full.slice(0, full.length - question.length).trimEnd() : full;
  const asked = question ? { question: question.trim() } : {};
  const locked = carried.filter((p) => LOCKED_PARTS[p.kind]);
  if (locked.length === 0) return { ...(text ? { open: text } : {}), ...asked };
  const open = carried.filter((p) => !LOCKED_PARTS[p.kind]);
  const tail = text.startsWith(composedText) ? text.slice(composedText.length).trim() : '';
  const openText = [open.length > 0 ? composeProactive(open)?.text ?? '' : '', tail].filter((x) => x !== '').join('\n\n');
  const lockedText = composeProactive(locked)?.text;
  return { ...(openText ? { open: openText } : {}), ...(lockedText ? { locked: lockedText } : {}), ...asked };
}

/**
 * A message that certainly did not go: the sender refused it (they opted out, a number that has not texted Stash first), did not try
 * (WhatsApp outside the 24-hour window with no template, no approved template id, or today's template already gone), or the provider
 * answered no. It is not counted as sent, and it does not use up the day (task 8.1). A timeout or no answer is NOT this: the message may
 * have gone, so the day stays used (FAIL-SAFE: never a second proactive message in a day).
 */
const wasRefused = (m: OutboundMessage): boolean => tpl.deliveryNotSent(m);

/**
 * A promised part (PROMISED: the review, the free-period notice or pay link, a plan text, a subscription reminder) is never blocked by a
 * morning reminder with nothing important in it: when that reminder is the ONLY thing that used today, a message carrying a promised part
 * may still go, as the day's second message (task 8.5 rework). Once it has gone the allowance is spent (plainReminderDay is cleared), so
 * nothing more goes that day. Quiet hours still hold it (proactiveAllowed with exempt). Parts that are not promised never use it.
 */
function promisedAfterPlainReminder(c: Ctx, parts: readonly Part[]): boolean {
  const f = c.state.flags;
  return f.plainReminderDay === c.day && f.lastProactiveDay === c.day && parts.some((p) => PROMISED.has(p.kind))
    && proactiveAllowed({ lastProactiveDay: undefined, day: c.day, now: c.at, tz: timeZoneFor(c.state.profile) });
}

/**
 * The trial's last day has passed without a payment: said once, at the first scheduler pass after it (the pass is where the end is
 * noticed; nothing else records it). Not while there is no price in their country (the trial has not ended: trialPhase says 'none'),
 * and not for someone who has paid (their trial did not end, they became customers: `paid`).
 */
function noteTrialEnd(c: Ctx): void {
  const { state, deps } = c;
  if (!state.profile.trialEndsAt || everPaid(state.profile)) return;
  const phase = trialPhase(state.profile, c.at);
  if (phase === 'grace' || phase === 'ended') track(deps, state, 'trial_ended', {}, 'trial_ended');
}

/**
 * Sends the day's one proactive message made of the parts that are due, if the day and the clock allow it
 * (not in quiet hours, and nothing else proactive has gone today). This is the only place a scheduled
 * proactive message is sent. Returns true when it sent. Parts that are not in the message (the day was used,
 * or there was no room) are told so (Part.unsent) and keep themselves owed if they were promised: an event text,
 * a subscription reminder and a review go at the next allowed time.
 */
async function sendProactive(c: Ctx, parts: Part[]): Promise<boolean> {
  // Run 9 task 20.3 (BANK_REQUIRED=1 only; unset, lockedOut is never true): a person locked out after the grace period gets only a
  // re-link part. The rest are dropped (not marked told); a billing note that was due is settled by lockedOut, never sent later.
  if (lockedOut(c.state, c.at)) parts = parts.filter((p) => p.kind === 'relink');
  const composed = composeProactive(parts);
  if (!composed) return false;
  const route: SendRoute = c.deps.send.route?.(c.userId) ?? { via: 'free' };
  if (route.via === 'template') return sendTemplate(c, parts, route);
  const { state } = c;
  const exempt = capExempt(composed.lead);
  const plainAllowed = proactiveAllowed({
    lastProactiveDay: state.flags.lastProactiveDay, day: c.day, now: c.at, tz: timeZoneFor(state.profile), exempt,
  });
  const second = !plainAllowed && promisedAfterPlainReminder(c, composed.carried);
  if (!plainAllowed && !second) {
    for (const p of parts) p.unsent?.();
    return false;
  }
  let text = withSplitNotes(c, composed.kind, composed.text);
  if (MAY_CARRY_QUESTION.has(composed.lead.kind) && !composed.lead.noQueuedQuestion) text = withQuestion(c, composed.kind, text);
  const flowBefore = state.flow;
  for (const p of composed.carried) p.done?.();
  for (const p of composed.left) p.unsent?.();
  const question = c.question;
  delete c.question;
  if (privateModeOn(state)) c.held = heldFromParts(composed.text, composed.carried, text, question); // security S4.4 (private mode only)
  const message = await claimDayAndSend(c, exempt, () => send(c, composed.kind, text));
  // Fix round 2 (N3): a part that opened a flow (the leftover offer) asked it in this message: noted once it is in the thread.
  if (state.flow && state.flow !== flowBefore) markFlowAsked(state);
  if (c.carried) { splitQuestionCarriedBy(c.carried, message.id); delete c.carried; }
  if (second && !wasRefused(message)) delete state.flags.plainReminderDay;
  for (const p of composed.carried) p.afterSend?.(message);
  // The weekly review, whether it led the message or rode on one (the pay link's, say). Once per review: the day is the key, and a review
  // is kept for the next allowed time only until it is sent (flags.reviewSentWeek / heldReview), so it cannot be sent twice.
  if (composed.carried.some((p) => p.kind === 'review' && !p.followsTemplate) && !wasRefused(message)) track(c.deps, state, 'review_sent', {}, `review_sent:${c.day}`);
  return true;
}

/**
 * The day is claimed BEFORE the send (a crash mid-send can never let a second proactive message go that day), and given back when the
 * message certainly did not go (wasRefused, task 8.1): a refused or not-attempted send leaves the day free for the next allowed message.
 * The parts it carried stay told (their `done` ran before the send): a refused part is DROPPED, never sent later, so it can never go twice.
 */
async function claimDayAndSend(c: Ctx, exempt: boolean, go: () => Promise<OutboundMessage>): Promise<OutboundMessage> {
  const flags = c.state.flags;
  const before = flags.lastProactiveDay;
  if (!exempt) flags.lastProactiveDay = c.day;
  const message = await go();
  if (!exempt && wasRefused(message) && flags.lastProactiveDay === c.day) {
    if (before === undefined) delete flags.lastProactiveDay;
    else flags.lastProactiveDay = before;
  }
  return message;
}

/**
 * WhatsApp with the 24-hour window closed (task 8.1): the day's message is ONE approved template, carrying the lead part only
 * (proactive.ts templateLead: the first part in priority order that has a template). Every other part is told it did not go (unsent):
 * a promised one stays owed, the rest wait as they would for a full day. FAIL-SAFE, before anything is marked told:
 *   - no part has a template: nothing goes, everything waits for the window;
 *   - today's template has already gone (MAX_TEMPLATES_A_DAY): nothing goes;
 *   - no approved id (SID) for the lead's template: nothing goes, it is recorded as no_template, and every part stays owed;
 * and none of those uses up the day.
 */
async function sendTemplate(c: Ctx, parts: Part[], route: Extract<SendRoute, { via: 'template' }>): Promise<boolean> {
  const { state, deps } = c;
  const lead = templateLead(parts);
  const exempt = lead !== null && capExempt(lead);
  const plainAllowed = proactiveAllowed({
    lastProactiveDay: state.flags.lastProactiveDay, day: c.day, now: c.at, tz: timeZoneFor(state.profile), exempt,
  });
  // The template carries its lead only, so the lead itself must be the promised part for the second-message allowance.
  const second = !plainAllowed && lead !== null && promisedAfterPlainReminder(c, [lead]);
  const allowed = plainAllowed || second;
  const keep = (why: string): false => {
    for (const p of parts) p.unsent?.();
    deps.log?.(`whatsapp ${maskUserId(c.userId)}: ${parts.length} part(s) kept for later, ${why}`);
    return false;
  };
  if (!allowed) { for (const p of parts) p.unsent?.(); return false; }
  if (!lead || !lead.template) return keep('outside the 24-hour window and none has a template');
  // (Owner, 3 Dec 2026: a template outside the one-a-day limit, e.g. the ended bank link or a failed payment, is not held back by it.)
  const goesUnder = (privateModeOn(state) ? hiddenTemplateFor(MESSAGE_KIND[lead.kind])?.name : undefined) ?? lead.template.name;
  if (route.usedToday && !tpl.outsideDailyLimit(goesUnder)) return keep("outside the 24-hour window and today's template has already gone");
  // The opt-in reminder never takes the day's one template from a promised message still due today (the review, the trial, a plan),
  // important or not (an important one does not get a second template either: MAX_TEMPLATES_A_DAY).
  if (lead.kind === 'reminder' && promisedLater(state, c.at, refresh(state, c.at))) return keep("a promised message is due later today and gets the day's template");
  const kind = MESSAGE_KIND[lead.kind];
  const template = lead.template;
  const text = tpl.renderTemplate(template);
  // Security S4.4 (private mode only): what goes is the hidden template, so it is the one that must be approved; the real message held
  // is the lead's own text (the template carries the lead only).
  const hiddenTpl = privateModeOn(state) ? hiddenTemplateFor(kind) : null;
  const goesAs = hiddenTpl ?? template;
  if (!route.ready(goesAs.name)) {
    keep(`no approved template id for ${goesAs.name} (${route.lang})`);
    await send(c, kind, text, { template }); // recorded as no_template; nothing leaves the process
    return false;
  }
  const flowBefore = c.state.flow;
  (lead.templateDone ?? lead.done)?.();
  const others = parts.filter((p) => p !== lead);
  for (const p of others) p.unsent?.();
  if (others.length > 0) deps.log?.(`whatsapp ${maskUserId(c.userId)}: template ${template.name} carries its lead only; ${others.length} other part(s) wait or stay owed`);
  // (A lead that keeps its full text for after their reply, the weekly review, is not held as well: it would be said twice.)
  if (hiddenTpl) c.held = lead.templateDone ? {} : heldFromParts(lead.lead, [lead], lead.lead);
  const message = await claimDayAndSend(c, exempt, () => send(c, kind, text, { template }));
  if (c.state.flow && c.state.flow !== flowBefore) markFlowAsked(c.state); // (fix round 2, N3: as above)
  if (second && !wasRefused(message)) delete state.flags.plainReminderDay;
  lead.afterSend?.(message);
  if (lead.kind === 'review' && !wasRefused(message)) track(deps, state, 'review_sent', {}, `review_sent:${c.day}`);
  return true;
}

/** Everything that can be owed to a user right now, as parts (empty when nothing of that kind is). */
interface Owed { trial: Part[]; billing: Part[]; event: Part[]; sub: Part[]; review: Part[]; pay: Part[]; relink: Part[]; large: Part[] }

function owedNow(c: Ctx, snap?: Snapshot): Owed {
  const live = liveFor(c);
  const one = (p: Part | null): Part[] => (p ? [p] : []);
  return {
    trial: one(trialPart(c)),
    // Like the trial's: it also goes to someone whose updates have stopped (that is when "your subscription has ended" is told).
    billing: one(billingPart(c)),
    event: live ? eventParts(c, snap) : [],
    sub: live ? one(subReminderPart(c, snap)) : [],
    review: live ? one(heldReviewPart(c)) : [],
    pay: live ? heldPayParts(c, snap) : [],
    relink: live ? one(relinkPart(c)) : [],
    large: live ? one(largePart(c)) : [],
  };
}

/**
 * Run 9 task 23.1 (LARGE_PAYMENT_ENABLED=1 only; unset, largeNoteDue is null): the big payment note, as a part of the day's one message.
 * With URGENT_NOTES_ENABLED=1 it is not a part: it goes at once as its own message (brain/urgent.ts). One that cannot go today stays
 * waiting (nothing is marked noted until it is in a message) and goes at the next allowed message while its payment is today's or
 * yesterday's (the note then says "yesterday").
 */
function largePart(c: Ctx): Part | null {
  if (urgentNotesOn()) return null;
  const note = largeNoteDue(c.state, c.at);
  return note ? { kind: 'large_payment', lead: note.text, template: note.template, done: note.done } : null;
}

/**
 * NOTICING_ENABLED=1 only (unset, noticedDue is null): this week's one habit Stash spotted in their payments, as a part of the day's one
 * message (brain/noticingTurn.ts: Wednesday to Saturday, once a week, something not said before). The last part in line: it rides
 * whatever else is due when there is room, and is the day's message only when nothing else is. It is marked told only when it is in
 * the message that goes, so a day with no room (or outside WhatsApp's window, where it has no template) simply tries the next day.
 */
function noticedParts(c: Ctx, snap: Snapshot): Part[] {
  if (!liveFor(c)) return [];
  const due = noticedDue(c.state, snap, c.day, c.at);
  // (One that asks its own question has no form without it: in a message that already asks one it stays behind and tries another day.)
  if (!due) return [];
  // Outside WhatsApp's 24-hour window: "your update is ready" as its template; the update itself follows their tap. Only once the
  // template's approved id is set (until then the update waits for the window, as it always did, and nothing is recorded), and not
  // while an earlier one is still waiting for a tap.
  const route = c.deps.send.route?.(c.userId);
  const asTemplate = due.mayTemplate && route?.via === 'template' && route.ready('stash_habits_update');
  return [{
    kind: 'noticed', lead: due.text, done: due.done, ...(due.asks ? { noQueuedQuestion: true } : {}),
    ...(asTemplate ? { template: tpl.habitsUpdateTemplate(), templateDone: due.templateDone } : {}),
  }];
}

const pick = (o: Owed, keys: readonly (keyof Owed)[]): Part[] => keys.flatMap((k) => o[k]);

/**
 * Morning (and catch-up): what is owed goes now as one message, unless a promised message is still to come
 * later today (the trial notice or pay link, the Sunday review, the evening event text, a subscription reminder):
 * then it waits and rides on that one at 18:00, so the day's one message is not used up first.
 */
async function sendOwed(c: Ctx, keys: readonly (keyof Owed)[]): Promise<void> {
  const parts = pick(owedNow(c), keys);
  if (parts.length === 0) return;
  if (promisedLater(c.state, c.at, refresh(c.state, c.at))) return;
  await sendProactive(c, parts);
}

/**
 * Real clock: a message slot was missed (the service was down past its grace window) and nothing went out
 * this tick. What is still owed goes now as one message, at the first tick outside quiet hours: the trial
 * notice or pay link, a promised event text, a subscription reminder. Nothing else is replayed. The daily rule
 * still applies (and a promised message still to come later today is waited for).
 */
async function runCatchUp(deps: Deps, userId: string, now: Date): Promise<OutboundMessage[]> {
  const state = deps.store.get(userId);
  if (!state || state.profile.paused) return [];
  const c: Ctx = { deps, state, userId, at: now, day: toLocalIsoDay(now, timeZoneFor(state.profile)), sent: [] };
  settleTrialPrice(state, now);
  noteTrialEnd(c);
  await withCurrency(state.profile.currency, async () => {
    const owed = owedNow(c);
    if (owed.trial.length > 0 || owed.billing.length > 0) await sendProactive(c, pick(owed, ['trial', 'billing', 'event', 'sub', 'review', 'pay', 'relink', 'large']));
    else await sendOwed(c, ['review', 'event', 'sub', 'pay', 'relink', 'large']);
  });
  return saveUnlessGone(deps, userId, state, c.sent);
}

/**
 * The one re-link text, as a part, while it is owed (their bank said the consent ended: bank/sync.ts consentEnded). It
 * is sent once: sending clears BankSync.relinkOwed and syncing stays off until they link again. If the day's message
 * has gone, or it is quiet hours, it simply stays owed and goes at the next allowed time.
 */
function relinkPart(c: Ctx): Part | null {
  const owes = (b: BankSync | undefined): boolean => !!b && (b.status === 'needs_relink' || reapproving(b)) && !!b.relinkOwed && !!b.relinkToken;
  // Run 9 task 21.1 (MULTI_BANK_ENABLED=1): the first of their banks that is owed its re-link text (one a message). Unset: state.bank.
  const bank = multiBankOn() ? banksOf(c.state).find(owes) : c.state.bank;
  // Run 8 task 18.1 (BANK_REQUIRED=1 only): also a re-approval asked before the provider's end date, on a link that still works.
  if (!bank || !owes(bank)) return null;
  const lead = multiBankOn() ? relinkMessage(c.deps, c.state, bank) : relinkMessage(c.deps, c.state); // may renew the token: the template carries the one in the text
  return {
    kind: 'relink', lead,
    template: tpl.relinkTemplate(bank.relinkReason, bank.relinkToken),
    done: () => { bank.relinkOwed = false; bank.relinkSentAt = c.at.toISOString(); },
  };
}

/** Can this user be sent bank-based updates at all right now? (Not while linking, not after an unpaid trial, not paused.) */
function liveFor(c: Ctx): boolean {
  return !isLinking(c.state) && !updatesStopped(c.state.profile, c.at) && !c.state.profile.paused && !lockedOut(c.state, c.at); // lockedOut: run 8 18.1, run 9 20.3
}

/** The billing note due now (a payment that did not go through, a subscription that ended), as a part: at most one per invoice / ending. */
function billingPart(c: Ctx): Part | null {
  const b = billingDue(c.deps, c.state, c.at);
  if (!b) return null;
  const { profile } = c.state;
  const template = tpl.billingTemplate({
    kind: b.kind, refunded: accessOf(profile, c.at).how === 'refunded', restartAllowed: restartAllowed(profile.subscription),
    // D1 (SRV-1): the past-due button opens the portal, so it carries the billing token billingDue just made, never the pay token.
    price: priceForUser(profile)?.line ?? null, payToken: b.kind === 'past_due' ? profile.billingToken : profile.payToken,
  });
  return { kind: 'billing', lead: b.text, template, done: b.done };
}

/** The trial message due now (day-before notice, pay link, day-after follow-up), as a part. */
function trialPart(c: Ctx): Part | null {
  const linkSent = c.state.flags.trialLinkSent === true; // read before trialDue's done can change it, as trialDue itself does
  const t = trialDue(c.deps, c.state, c.at, { review: c.reviewToday === true });
  if (!t) return null;
  const { profile } = c.state;
  const tz = timeZoneFor(profile);
  const fc = founderClock(profile); // a founder's free period: founder words (never "free week")
  const end = typeof fc === 'string' ? fc : profile.trialEndsAt;
  const template = tpl.trialTemplate({
    step: t.step, price: priceForUser(profile)?.line ?? null, linkSent, founder: typeof fc === 'string',
    endDay: end ? toLocalIsoDay(new Date(end), tz) : null, today: c.day, payToken: profile.payToken,
  });
  return { kind: 'trial', lead: t.text, ...(t.plain ? { plain: t.plain } : {}), template, done: t.done };
}

/**
 * The event texts that are owed now (brain/memory.ts eventsOwed), as parts, earliest day first: the plan for
 * tomorrow from 18:00 the evening before (on Sunday the weekly review handles Monday), and a promised one for
 * today that has not gone yet. Every one whose time has come rides on the same message (one line per day), so a
 * text promised for this evening is not left a day late behind an earlier one. Empty when nothing is owed.
 */
function eventParts(c: Ctx, snap?: Snapshot): Part[] {
  const { state } = c;
  const afterEve = localMinutes(c.at, timeZoneFor(state.profile)) >= EVENT_TEXT_HOUR * 60;
  const owed = eventsOwed(memoriesOf(state), c.day, { afterEve, tomorrow: weekdayOf(c.day) !== 7 });
  if (owed.length === 0) return [];
  const s = snap ?? refresh(state, c.at);
  const days = [...new Set(owed.map((e) => e.day as IsoDay))];
  return days.map((day): Part => {
    const events = owed.filter((e) => e.day === day);
    const room = roomForDay(s, day);
    const lead = day === c.day ? 'today' : 'tomorrow';
    // Owner, 3 Dec 2026 (SAFE_TO_SPEND_ENABLED=1 only; unset, or nothing to work a figure from: the text as before): the figure from
    // what a day out like this usually costs them (brain/safeToSpend.ts outingPlan). The template is unchanged.
    const cap = safeToSpendOn() ? outingCap(c.state, s) : undefined; // never more than the money they hold; not said in private mode
    const outing = safeToSpendOn() && room !== 'outside' && !(cap !== undefined && privateModeOn(c.state)) ? outingPlan(s, day, events[0].label, { cap }) : null;
    const text = outing ? stsCopy.outingNow({ label: events[0].label, plan: outing, lead })
      : lead === 'tomorrow'
        ? memoryCopy.eventEve({ label: events[0].label, room: room === 'outside' ? null : room })
        : room === 'outside'
          ? memoryCopy.eventReviewLine({ label: events[0].label, room: null })
          : memoryCopy.eventNow({ label: events[0].label, room, lead: 'today' });
    // The template carries the figures only (a plan's label can come from a model): none when there are no figures to give.
    const template = room === 'outside' ? null : tpl.planTemplate(room, lead);
    return { kind: 'event', lead: text, template, done: () => { for (const e of events) e.nudgedAt = c.at.toISOString(); } };
  });
}

/**
 * The subscription reminder, as a part: the day before each subscription from 18:00 (when they said yes to
 * reminders), plus any that could not go then and are still owed on the day it comes out ("comes out today").
 * A reminder that is not in the message keeps itself owed (flags.subRemindersOwed), so "I'll text you the day
 * before" is never just dropped. A subscription the message already names counts as told.
 */
function subReminderPart(c: Ctx, snap?: Snapshot): Part | null {
  const { state } = c;
  const flags = state.flags;
  if (!flags.subReminders) return null;
  const sent = new Set(flags.subRemindersSent ?? []);
  flags.subRemindersOwed = (flags.subRemindersOwed ?? []).filter((o) => o.day >= c.day && !sent.has(o.key));
  let today = flags.subRemindersOwed.filter((o) => o.day === c.day);
  if (today.length > 0) {
    // The debit may already have landed (the reminder waited for the evening message): "comes out today" would be false.
    // Then it is moot: counted as told, not sent.
    const obligations = (snap ?? refresh(state, c.at)).analysis.obligations;
    const landed = (item: { key: string; amount: Pence }) => {
      const o = obligations.find((x) => x.id === item.key.slice(0, item.key.lastIndexOf(':')));
      return state.txns.some((t) => t.date === c.day && t.amount < 0
        && ((o !== undefined && o.txnIds.includes(t.id)) || -t.amount === item.amount));
    };
    const moot = today.filter(landed);
    if (moot.length > 0) {
      flags.subRemindersSent = [...(flags.subRemindersSent ?? []), ...moot.map((m) => m.key)].slice(-200);
      flags.subRemindersOwed = flags.subRemindersOwed.filter((o) => !moot.some((m) => m.key === o.key));
      today = today.filter((o) => !moot.includes(o));
    }
  }
  const afterEve = localMinutes(c.at, timeZoneFor(state.profile)) >= EVENT_TEXT_HOUR * 60;
  const tomorrow = afterEve ? dueTomorrow(state, c.day, (snap ?? refresh(state, c.at)).analysis.obligations) : [];
  if (today.length === 0 && tomorrow.length === 0) return null;
  const lines = [
    ...(today.length > 0 ? [copy2.subReminder(today, 'today')] : []),
    ...(tomorrow.length > 0 ? [copy2.subReminder(tomorrow)] : []),
  ];
  const items = [...today, ...tomorrow];
  const tomorrowDay = addDays(c.day, 1);
  // One template names one day: with reminders for today AND tomorrow there is none, and they wait for the window (they stay owed).
  const template = today.length > 0 && tomorrow.length > 0 ? null
    : today.length > 0 ? tpl.subReminderTemplate(today, 'today') : tpl.subReminderTemplate(tomorrow, 'tomorrow');
  return {
    kind: 'sub_reminder', lead: lines.join('\n'), template,
    covered: items.map((i) => `${i.label} ${billAmount(i.amount)}`),
    done: () => {
      flags.subRemindersSent = [...(flags.subRemindersSent ?? []), ...items.map((d) => d.key)].slice(-200);
      flags.subRemindersOwed = (flags.subRemindersOwed ?? []).filter((o) => !items.some((d) => d.key === o.key));
    },
    unsent: () => {
      const owed = flags.subRemindersOwed ?? [];
      for (const d of tomorrow) if (!owed.some((o) => o.key === d.key)) owed.push({ key: d.key, label: d.label, amount: d.amount, day: tomorrowDay });
      flags.subRemindersOwed = owed.slice(-50);
    },
  };
}

/**
 * A Sunday review that could not go on its day (the day's one message had gone): it goes at the next allowed time,
 * for two days at most, worded for the week it lands in ("Last week", "This week").
 */
function heldReviewPart(c: Ctx): Part | null {
  const flags = c.state.flags;
  const held = flags.heldReview;
  if (!held) return null;
  if (!wants(c.state, 'recap')) { delete flags.heldReview; return null; } // NOTIFY_PREFS_ENABLED=1 only: the recap was turned off since
  if (c.day > addDays(held.day, 2)) { delete flags.heldReview; return null; }
  if (held.day >= c.day) return null;
  return {
    kind: 'review', lead: copy.weeklyReview(held.review, undefined, { late: true }), noQueuedQuestion: true,
    fit: (max) => copy.weeklyReview(held.review, max, { late: true }),
    // Its headline already went as a template: the full text waits for the 24-hour window, never a second template.
    template: held.templated ? null : tpl.weeklyRecapTemplate(held.review, true),
    ...(held.templated ? { followsTemplate: true as const } : {}),
    // The headline went as a template: the full review (and its leftover offer) is kept for after their reply, inside the window.
    templateDone: () => { held.templated = true; },
    done: () => {
      if (held.flow) c.state.flow = { type: 'leftover', ...held.flow, at: c.at.toISOString() };
      delete flags.heldReview;
    },
  };
}

/**
 * The pay-landed texts held back for a promised message (brain/events.ts), as parts: that same evening from 18:00,
 * or the next allowed message after it (two days at most), with the week's figure from the engine as it is NOW.
 * One that does not fit or cannot go stays held; it is only removed when it is sent.
 */
function heldPayParts(c: Ctx, snap?: Snapshot): Part[] {
  const flags = c.state.flags;
  const all = flags.heldPay ?? [];
  if (all.length === 0) return [];
  const fresh = all.filter((h) => c.day <= addDays(h.day, 2));
  if (fresh.length !== all.length) flags.heldPay = fresh;
  const afterEve = localMinutes(c.at, timeZoneFor(c.state.profile)) >= EVENT_TEXT_HOUR * 60;
  const ready = fresh.filter((h) => h.day < c.day || afterEve);
  if (ready.length === 0) return [];
  const now = (snap ?? refresh(c.state, c.at)).plan;
  return ready.map((h): Part => ({
    kind: 'income',
    // This week's amount as the engine has it now; across a week change the old "before" means nothing, so the week just "stays".
    lead: copy.incomeLanded({ label: h.label, amount: h.amount, estimate: h.estimate, before: h.weekStart === now.weekStart ? h.before : now.available, after: now.available }),
    template: tpl.payLandedTemplate({ label: h.label, amount: h.amount, after: now.available }),
    done: () => { flags.heldPay = (flags.heldPay ?? []).filter((x) => x !== h); },
  }));
}

// ---------------------------------------------------------------------------
// 13:00 bank feed
// ---------------------------------------------------------------------------

/** The transactions the persona's bank feed brings for a day (none until the day after sign-up). */
/**
 * Production readiness (R6-3): a real bank whose read today (the 13:00 slot ran) did not land: a working bank not read today. The same
 * guards as the 13:00 read (not while stopped with STOP_BANK_ENABLED, still linking, after an unpaid trial, or locked out).
 */
function feedRetryDue(c: Ctx): boolean {
  const { state } = c;
  if (!state.bank || demoBanksOnly(state) || stoppedNoRead(state) || isLinking(state) || updatesStopped(state.profile, c.at) || lockedOut(state, c.at)) return false;
  if (!(state.flags.slotsFired ?? []).includes(slotKey(c.userId, 'feed', c.day))) return false;
  return banksOf(state).some((b) => b.status === 'ok' && b.lastSyncDay !== c.day);
}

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
  // Linked a real bank before live sync existed: owed one text asking them to link once more (then the sync below takes over).
  if (adoptEarlyLink(c.state, c.at)) {
    c.deps.store.put(c.state);
    if (!opts.silent && liveFor(c)) await sendOwed(c, ['relink']);
    return;
  }
  // A user with a real bank linked reads it for real (bank/sync.ts); the persona replay below is for the demo people only. Demo account
  // (scripts/seed-demo-persona.ts): a persona whose banks are ALL made-up demo ones (fixtures/demoBanks.ts, no credential) has nothing to
  // sync, so its persona day keeps landing below. Any other bank (plaid, truelayer, mono) takes this path exactly as before.
  if (c.state.bank && !demoBanksOnly(c.state)) {
    const out = await syncBank(c.deps, c.userId, c.at, { reason: 'daily', ...(opts.silent ? { silent: true } : {}) });
    if (out.status === 'failed') countOp('bankSyncFailures'); // R6-3: a count only
    c.sent.push(...out.messages);
    // The bank just ended the consent: the one re-link text goes now if the daily rule allows, otherwise it stays owed.
    // Run 8 task 18.1 (BANK_REQUIRED=1 only; unset, false and nothing changes): one re-link line a day in the grace period, or the re-approval.
    const graceAsk = bankRequiredTick(c.state, c.at);
    if ((out.status === 'needs_relink' || out.brokeNow || graceAsk) && !opts.silent && liveFor(c)) await sendOwed(c, ['relink']); // brokeNow: run 9 21.1, one of several banks
    // Run 9 task 23.1 (LARGE_PAYMENT_ENABLED=1 only; unset, nothing is due): a big payment this sync brought is the day's one message
    // now, or rides on the promised message due later today (sendOwed waits for it), or waits for the next allowed message.
    else if (largePaymentOn() && !opts.silent && liveFor(c)) await sendOwed(c, ['large']);
    return;
  }
  const txns = feedTxns(c.state, c.day, opts.everyday !== false);
  // Demo banks only: the current account moves by the day's net and every "as of" becomes this feed (nothing for anyone else).
  if (applyDemoFeed(c.state, txns, c.at)) c.deps.store.put(c.state);
  if (txns.length === 0) return;
  c.sent.push(...(await afterNewTxns(c.deps, c.userId, txns, { source: 'bank', ...(opts.silent ? { silent: true } : {}) })));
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
  // A real bank has no day-by-day replay to catch up: the next sync reads everything since the last good one
  // (bank/sync.ts), and the days before today land silently there. Demo banks only (fixtures/demoBanks.ts): caught up like a persona.
  if (state.bank && !demoBanksOnly(state)) return;
  const first = addDays(last, 1) < addDays(today, -MAX_JUMP_DAYS) ? addDays(today, -MAX_JUMP_DAYS) : addDays(last, 1);
  let added = false;
  for (let d = first; d < today; d = addDays(d, 1)) {
    if (updatesStopped(state.profile, localAt(d, FEED, tz))) continue;
    const txns = feedTxns(state, d, opts.everyday !== false);
    if (txns.length > 0) { state.txns.push(...txns); added = true; }
    if (applyDemoFeed(state, txns, localAt(d, FEED, tz))) added = true;
  }
  if (added) deps.store.put(state);
}

// ---------------------------------------------------------------------------
// Shared pieces: cap, queued question, heads-ups
// ---------------------------------------------------------------------------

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
  // Task 11.4: what a split is waiting on is brought up to date first (a nudge that has come due is queued, one settled is closed).
  if (splitOn()) settleSplits(state, c.at);
  // Task 10.2: a basket question "stop asking about …" covers is never carried (knowledge.ts also closes it when the stop is saved).
  // Task 11.4: this is the one place a split_paid question may be picked (`carry`): it only ever rides a message going out anyway.
  // Run 8 task 17.1: with URGENT_NOTES_ENABLED=1 "Is this from Max?" goes as its own message (brain/urgent.ts), never riding this one.
  const urgent = urgentNotesOn();
  const q = nextQuestion(state.questions.filter((x) => !noAskCoversQuestion(state, x) && !(urgent && isSplitCheck(x))), { carry: true });
  if (!q) return text;
  const withIt = copy.appendQuestion(text, q);
  if (checkMessage(withIt, kind).length > 0) return text;
  q.status = 'asked';
  q.askedAt = c.at.toISOString();
  state.flags.lastQueuedQuestionDay = c.day;
  if (q.kind === 'split_paid') { splitQuestionAsked(state, q, c.at, c.deps); c.carried = q; }
  c.question = withIt.slice(text.length); // security S4.4: what was added, so private mode can hold it apart (nothing else reads it)
  return withIt;
}

/**
 * Task 11.4 (SPLIT_ENABLED=1): "Jay's £20 for dinner came in." for each share a credit was sure to pay, riding the day's message (at most
 * two, and only while the message stays within its limits). Each note is marked told before the send, so it never goes twice (as a
 * part's `done`). With the flag unset, or nothing owed, the text is returned as it is.
 */
function withSplitNotes(c: Ctx, kind: OutboundKind, text: string): string {
  // Run 8 task 17.1: with URGENT_NOTES_ENABLED=1 the note is its own message ("Max paid £30 for dinner.", brain/urgent.ts).
  if (!splitOn() || urgentNotesOn()) return text;
  let out = text;
  for (const n of splitNotesDue(c.state, c.at).slice(0, 2)) {
    const next = `${out}\n\n${n.text}`;
    if (checkMessage(next, kind).length > 0) break;
    out = next;
    splitNoteTold(c.state, n.key, c.at);
  }
  return out;
}

interface HeadsUp { key: string; label: string; amount: Pence; due: IsoDay }

/** Counted bills going out in two days that are big next to the week (and not yet mentioned). */
function headsUps(c: Ctx, snap: Snapshot): HeadsUp[] {
  const { plan, analysis } = snap;
  if (plan.budget <= 0) return [];
  if (!wants(c.state, 'bills')) return []; // NOTIFY_PREFS_ENABLED=1 only: they turned the bill heads-up off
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
 * The heads-ups as parts of the day's message. As the lead they read "Heads up: Energy £110 goes out ...",
 * then "And ... goes out ..." for each further one; riding on another message each is its own line. A bill the
 * message already names counts as told (no duplicate line); one that does not fit stays unsent.
 */
function headsUpParts(c: Ctx, list: HeadsUp[]): Part[] {
  return list.map((h) => ({
    kind: 'heads_up' as const,
    lead: copy.billHeadsUp({ label: h.label, amount: h.amount, due: h.due, today: c.day }),
    template: tpl.billHeadsUpTemplate({ label: h.label, amount: h.amount, due: h.due, today: c.day }),
    and: `And ${h.label} ${billAmount(h.amount)} goes out ${dueWhen(h.due, c.day)}.`,
    covered: `${h.label} ${billAmount(h.amount)}`,
    done: () => { c.state.flags.headsUpSent.push(h.key); },
  }));
}

/** Will the 20:30 message go out today? (Used at 18:00 to decide whether heads-ups ride on it.) */
function eodExpected(c: Ctx, snap: Snapshot): boolean {
  if (weekdayOf(c.day) === 7 || c.state.flags.eodSentDay === c.day) return false;
  if (c.state.profile.dailyReminders) return true;
  if (!wants(c.state, 'over')) return false; // NOTIFY_PREFS_ENABLED=1 only: no over-the-day note, so no evening note about it either
  // Already told the week is over: an evening 'you went over' each day would only nag.
  if (snap.day.overWeek && c.state.flags.overWeekAlertWeek === snap.plan.weekStart) return false;
  // SAFE_TO_SPEND_ENABLED=1 only: today's over note already said the new daily amount; the 20:30 message is not sent on top of it
  // unless more has been spent since (then tomorrow's figure has moved and is worth saying again).
  const f = c.state.flags;
  if (safeToSpendOn() && snap.day.overToday && f.overAlertDay === c.day && f.overAlertSpent !== undefined
    && snap.day.spentToday - f.overAlertSpent < overNoteMin(snap.day.allowanceToday)) return false;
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

/** A held over-alert is told for this many days after the day it happened, then dropped (logged): a stale alert only confuses. */
const HELD_OVER_DAYS = 2;

type HeldOver = NonNullable<UserState['flags']['heldOverInfo']>;

/**
 * The over-alert that is held (raised in quiet hours, or one that could not go: task 8.1), with its own figures. They are worked out
 * once, at the first try, and kept until it is told, so a later try still says the right day and amounts. Undefined when nothing is held,
 * or it is more than HELD_OVER_DAYS old (then it is dropped, with a log line).
 */
function heldOverNow(c: Ctx, snap: Snapshot, priorPlan: UserState['plan']): HeldOver | undefined {
  const flags = c.state.flags;
  if (!flags.heldOverAlert) { delete flags.heldOverInfo; return undefined; }
  let info = flags.heldOverInfo;
  if (!info) {
    const y = yesterdayOver(snap, priorPlan, c.day);
    if (y) info = { day: addDays(c.day, -1), spent: y.spent, allowance: y.allowance, overWeek: y.overWeek, weekStart: y.weekStart };
    // It happened after midnight: today's own figures tell it.
    else if (snap.day.overToday) info = { day: c.day, spent: snap.day.spentToday, allowance: snap.day.allowanceToday, overWeek: snap.day.overWeek, weekStart: snap.plan.weekStart };
  }
  if (!info || c.day > addDays(info.day, HELD_OVER_DAYS)) {
    if (info) c.deps.log?.(`${maskUserId(c.userId)}: held over-alert for ${info.day} dropped, too old to tell`);
    flags.heldOverAlert = false;
    delete flags.heldOverInfo;
    return undefined;
  }
  flags.heldOverInfo = info;
  return info;
}

/** The held alert has been told: the hold ends and the day it was about counts as alerted. Only after a send that went. */
function heldOverTold(c: Ctx, info: HeldOver): void {
  const flags = c.state.flags;
  flags.heldOverAlert = false;
  delete flags.heldOverInfo;
  if (flags.overAlertDay === undefined || flags.overAlertDay < info.day) flags.overAlertDay = info.day;
  if (info.overWeek) flags.overWeekAlertWeek = info.weekStart;
}

/** The held alert as a template: today's form, yesterday's, or the dated one for an older day. */
function heldOverTemplate(c: Ctx, info: HeldOver, snap: Snapshot) {
  if (info.day === c.day) return tpl.overAlertTemplate(sentDay(c.state, snap.day).day);
  if (info.day === addDays(c.day, -1)) return tpl.overYesterdayTemplate(addressName(c.state), info.spent, info.allowance);
  return tpl.overOnDayTemplate(info.day, info.spent, info.allowance);
}

/**
 * Tells the held alert on its own (08:00, or 08:30 when the reminder could not carry it). FAIL-SAFE: it stays held, with its figures,
 * until a send really goes (task 8.1): outside the window with a promised message due later today it does not take the day's template
 * and is not even tried; a send that did not go (no_window, no_template, template_cap, refused) keeps it held. A timeout counts as told.
 */
async function tellHeldOver(c: Ctx, info: HeldOver, snap: Snapshot): Promise<void> {
  const { state } = c;
  const template = heldOverTemplate(c, info, snap);
  if (c.deps.send.route?.(c.userId).via === 'template' && promisedLater(state, c.at, snap)) {
    c.deps.log?.(`${maskUserId(c.userId)}: held over-alert kept: a promised message gets today's template`);
    return;
  }
  // (Live, 3 Dec 2026: never more than the money in their current accounts, as an answer says it. engine/balanceCap.ts sentDay.)
  const said = sentDay(state, snap.day);
  const by = said.cap !== undefined ? `\n${BY_BALANCE}` : '';
  const text = info.day === c.day
    ? `${(safeToSpendOn() ? stsCopy.overAlert : copy.overAlert)({ day: said.day, tomorrow: tomorrowByBalance(snap.plan, snap.day, said) })}${by}`
    : info.day === addDays(c.day, -1)
      ? copy.dailyReminder({ name: addressName(state), day: said.day, billsSoon: [], today: c.day, heldOver: { spent: info.spent, allowance: info.allowance }, capped: said.cap !== undefined })
      // Older: the dated template's own words (templates.ts), the same inside the window as outside it.
      : template ? tpl.renderTemplate(template) : null;
  if (!text) return;
  const m = await send(c, 'over_alert', text, withTemplate(template));
  if (tpl.deliveryNotSent(m)) c.deps.log?.(`${maskUserId(c.userId)}: held over-alert not sent (${m.delivery?.status}): kept for the next morning`);
  else heldOverTold(c, info);
}

/** 08:00: an over-alert held in quiet hours (or one that could not go) goes out now (when reminders are on, the 08:30 message carries it). */
async function heldOver(c: Ctx): Promise<void> {
  const { state } = c;
  if (!state.flags.heldOverAlert) return;
  if (state.profile.dailyReminders) return;
  const priorPlan = state.plan;
  const snap = refresh(state, c.at);
  const info = heldOverNow(c, snap, priorPlan);
  if (info) await tellHeldOver(c, info, snap);
}

/**
 * The facts reminderImportance reads (proactive.ts), from the engine's snapshot and the stored state. Nothing is worked out here that the
 * engine does not already say: which bills are counted, today's figures, which payers are not counted, the trial's end, the owed plans.
 */
function reminderFacts(c: Ctx, snap: Snapshot, billsSoon: ReminderFacts['billsSoon']): ReminderFacts {
  const { state } = c;
  const { profile } = state;
  const yesterday = addDays(c.day, -1);
  // Pay not counted: money IN that landed yesterday or today on an income stream the engine has not counted (and not ruled out).
  const byId = new Map(snap.analysis.txns.map((t) => [t.id, t]));
  const payNotCounted = snap.analysis.incomes
    .filter((s) => !s.counted && s.status !== 'excluded')
    .flatMap((s) => s.txnIds.map((id) => byId.get(id))
      .filter((t): t is Txn => t !== undefined && t.amount > 0 && t.date >= yesterday && t.date <= c.day)
      .map((t) => ({ label: s.label, amount: t.amount })));
  // The free period ends today or tomorrow: only while it is still running (trialPhase 'trial' or 'last_day': unpaid, with a price).
  let freeEnds: ReminderFacts['freeEnds'] = null;
  const phase = trialPhase(profile, c.at);
  const fc = founderClock(profile);
  const end = typeof fc === 'string' ? fc : profile.trialEndsAt;
  if (end && (phase === 'trial' || phase === 'last_day')) {
    const endDay = toLocalIsoDay(new Date(end), timeZoneFor(profile));
    const founder = typeof fc === 'string';
    if (endDay === c.day) freeEnds = { when: 'today', founder };
    else if (endDay === addDays(c.day, 1)) freeEnds = { when: 'tomorrow', founder };
  }
  const eventsToday = eventsOwed(memoriesOf(state), c.day, { afterEve: false, tomorrow: false })
    .filter((e) => e.day === c.day).map((e) => ({ label: e.label }));
  return { today: c.day, billsSoon, day: snap.day, weekAmount: snap.plan.available, payNotCounted, freeEnds, eventsToday };
}

/**
 * 08:30: the opt-in daily reminder, with bills due today or tomorrow and any held over-alert.
 * Task 8.5 (owner decision 9, assumption E): it skips the day's cap ONLY when it carries something important (reminderImportance in
 * proactive.ts), and then its first sentence says why. Otherwise it is that day's one message: it uses up the day for everything that is
 * not promised (a promised part may still go later as the second message: promisedAfterPlainReminder), and when the day is already used
 * it does not go. Then what it would have carried goes as it would for someone without reminders: an owed plan, subscription or pay line
 * under the daily rule, and a held over-alert on its own (over alerts are not counted by the cap).
 */
async function dailyReminder(c: Ctx): Promise<void> {
  const { state } = c;
  const flags = state.flags;
  if (!state.profile.dailyReminders || flags.reminderSentDay === c.day) return;
  const priorPlan = state.plan;
  const snap = refresh(state, c.at);
  const held = heldOverNow(c, snap, priorPlan);
  // SAFE_TO_SPEND_ENABLED=1 only: on a Monday the 09:00 week message is this morning's figure (it carries what is owed, as this would),
  // so the reminder does not go as well. A held over-alert is still told now, on its own (over alerts are not counted by the cap).
  if (weekStartDue(c, snap)) {
    flags.reminderSentDay = c.day;
    if (held) await tellHeldOver(c, held, snap);
    return;
  }
  // The free text carries a held alert from yesterday (its line) or from today (todayLine says it); an older one it cannot.
  const yesterday = held !== undefined && held.day === addDays(c.day, -1);
  const textCarries = held !== undefined && (yesterday || held.day === c.day);

  const billsSoon = snap.analysis.obligations
    .filter((o) => o.counted)
    .flatMap((o) => occurrencesBetween(o, c.day, addDays(c.day, 1)).map((due) => ({ label: o.label, amount: o.amount, due })));
  const why = reminderImportance(reminderFacts(c, snap, billsSoon));

  // Nothing important and the day already used: it does not go. (A promised message due later today is not a reason to hold it back: the
  // promised one may still go as the day's second message, promisedAfterPlainReminder. Outside the WhatsApp window sendTemplate still
  // keeps the day's one template for the promised message.)
  if (!why && flags.lastProactiveDay === c.day) {
    flags.reminderSentDay = c.day; // decided for today: not tried again (no log line: this is the everyday case, not a fault)
    await sendOwed(c, ['event', 'sub', 'pay', 'relink', 'large']);
    if (held) await tellHeldOver(c, held, snap);
    return;
  }

  // (Live, 3 Dec 2026: "£121 to spend today. £485 left this week." with £37.83 in the bank. The same balance cap as an answer.)
  const said = sentDay(state, snap.day);
  const base = copy.dailyReminder({
    name: addressName(state), day: said.day, billsSoon, today: c.day, why, capped: said.cap !== undefined,
    ...(held && yesterday ? { heldOver: { spent: held.spent, allowance: held.allowance } } : {}),
  });
  // It carries a promised event text still owed today. Outside the WhatsApp window, with an alert held, its template is the alert's own
  // (the alert matters more than the morning figure); otherwise the morning one, saying why first when it is important.
  let told = false;
  const reminder: Part = {
    kind: 'reminder', lead: base, important: why !== null,
    template: held ? heldOverTemplate(c, held, snap) : tpl.dailyMorningTemplate(addressName(state), said.day, why ? { reason: why, today: c.day } : null),
    afterSend: (m) => {
      told = !tpl.deliveryNotSent(m) && (m.delivery?.template !== undefined || textCarries);
      // It went and was the day's one message: a promised part may still go today as a second (promisedAfterPlainReminder).
      if (!why && !tpl.deliveryNotSent(m)) state.flags.plainReminderDay = c.day;
    },
  };
  // It carries what is owed this morning: a plan or subscription line, a held pay-landed text (two days at most), the re-link text.
  // (NOTICING_ENABLED=1 only: for someone with the morning text, this week's habit rides it, as the evening message is not theirs to have.)
  await sendProactive(c, [reminder, ...pick(owedNow(c, snap), ['event', 'sub', 'pay', 'relink', 'large']), ...noticedParts(c, snap)]);
  flags.reminderSentDay = c.day;
  if (!held) return;
  if (told) heldOverTold(c, held);
  // Not carried (an older alert in a free-text reminder, or the reminder did not go): told on its own, or kept for the next morning.
  else if (!textCarries) await tellHeldOver(c, held, snap);
  else c.deps.log?.(`${maskUserId(c.userId)}: held over-alert not carried: kept for the next morning`);
}

// ---------------------------------------------------------------------------
// Monday 09:00: the week ahead (SAFE_TO_SPEND_ENABLED=1 only)
// ---------------------------------------------------------------------------

/**
 * Is the Monday week message still to go this morning? Only with the switch on, on a Monday, once a week, and only when there is a week
 * to say: not a short week (bills come to more than the money in: the first look and "how am I doing" explain that one), and not on the
 * day they joined (the first look said the week an hour ago).
 */
function weekStartDue(c: Ctx, snap: Snapshot): boolean {
  const { state } = c;
  if (!safeToSpendOn() || weekdayOf(c.day) !== 1) return false;
  if (!wants(state, 'week')) return false; // NOTIFY_PREFS_ENABLED=1 only: they turned the Monday message off (the 08:30 one then goes as on any day, if they have it)
  if (state.flags.weekStartSentWeek === snap.plan.weekStart) return false;
  if (snap.plan.shortfall || snap.plan.available <= 0 || snap.day.allowanceToday <= 0) return false;
  // The money they hold is less than the week's amount: the message says the lowered figure, so not when there is nothing to say, and
  // not in private mode (a figure worked from the balance is not put in a message that arrives by itself).
  const capped = weekByBalance(state, snap);
  if (capped && (capped.week <= 0 || privateModeOn(state))) return false;
  return toLocalIsoDay(new Date(state.profile.joinedAt), timeZoneFor(state.profile)) !== c.day;
}

/**
 * Monday 09:00 (owner request, 3 Dec 2026): "this is how much you can spend this week and roughly how much in a day". The day's one
 * message under the daily rule (sendProactive), leading it; whatever is owed that morning rides on it, as on the 08:30 reminder. It is
 * marked sent for the week when it is in the message that goes, so a restart or a second tick never sends it twice.
 */
async function weekStart(c: Ctx): Promise<void> {
  const { state } = c;
  const flags = state.flags;
  const snap = refresh(state, c.at);
  if (!weekStartDue(c, snap)) return;
  const told = flags.weekStartsTold ?? 0;
  // GOAL_PLAN_ENABLED=1 only: the goal this week pays into first, with what is saved, what goes in on Sunday and its pace.
  // (Not when the week's figures were lowered to the money they hold: "goes in on Sunday" beside a week they cannot cover is not said.)
  const paidInto = goalPlanOn() && !weekByBalance(state, snap) ? weekGoals(state.goals).goals : [];
  const goal = paidInto.length > 0 ? goalPlanCopy.mondayLine(goalStanding(paidInto[0], c.day), paidInto.length - 1) : undefined;
  // NOTICING_ENABLED=1 only (unset, habitDueLine is null): a habit that usually comes round this week, as one more line. Left off
  // when the message would not fit with it.
  const weekText = (habit?: string): string => stsCopy.weekStart({
    name: addressName(state), plan: snap.plan, allowanceToday: snap.day.allowanceToday, today: c.day, tip: told < stsCopy.WEEK_START_TIP_WEEKS,
    capped: weekByBalance(state, snap), ...(goal ? { goal } : {}), ...(habit ? { habit } : {}),
  });
  const habit = habitDueLine(state, snap, c.day);
  const withHabit = habit ? weekText(habit) : '';
  const habitFits = withHabit !== '' && checkMessage(withHabit, 'daily_reminder').length === 0;
  const part: Part = {
    kind: 'week_start',
    lead: habitFits ? withHabit : weekText(),
    // Outside WhatsApp's 24-hour window the approved morning template says the same two figures (today's amount and the week's).
    template: tpl.dailyMorningTemplate(addressName(state), capByBalance(state, snap.day).day, null),
    done: () => { flags.weekStartSentWeek = snap.plan.weekStart; flags.weekStartsTold = told + 1; if (habitFits) flags.noticedDueWeek = snap.plan.weekStart; },
    // Like a morning reminder with nothing important in it: a promised message (a plan's text, the free week's notice, a subscription
    // reminder) may still go later today as the day's second (promisedAfterPlainReminder).
    afterSend: (m) => { if (!tpl.deliveryNotSent(m)) flags.plainReminderDay = c.day; },
  };
  await sendProactive(c, [part, ...pick(owedNow(c, snap), ['event', 'sub', 'pay', 'relink', 'large'])]);
}

// ---------------------------------------------------------------------------
// 18:00: the evening message
// ---------------------------------------------------------------------------

/**
 * 18:00: everything due this evening goes out as ONE message (the daily rule, see sendProactive): the trial
 * notice or pay link, the Sunday review (Sunday) or the event text for tomorrow (a plan they told Stash about),
 * the subscription reminder, anything owed from earlier, a pay-landed text held for this evening, and bill
 * heads-ups. The first of those leads and the rest ride as extra lines (proactive.ts has the order). Heads-ups
 * wait for the 20:30 message only when nothing else is going out now and that message is coming; the 20:30
 * message is not sent as well when this one went.
 */
async function evening(c: Ctx): Promise<void> {
  const { state } = c;
  const parts: Part[] = [];
  if (liveFor(c)) {
    const snap = refresh(state, c.at);
    const sunday = weekdayOf(c.day) === 7;
    // The pay link goes with the first Sunday review (brain/trial.ts): known here, before the trial part is built, as the same test
    // weeklyReviewParts uses to decide whether this week's review is still to be sent.
    c.reviewToday = sunday && state.flags.reviewSentWeek !== snap.plan.weekStart && wants(state, 'recap');
    parts.push(...pick(owedNow(c, snap), ['trial', 'billing', 'event', 'sub', 'review', 'pay', 'relink', 'large']));
    if (sunday) parts.push(...weeklyReviewParts(c, snap));
    const list = headsUps(c, snap);
    if (list.length > 0 && (parts.length > 0 || (!sunday && !eodExpected(c, snap)))) parts.push(...headsUpParts(c, list));
    // NOTICING_ENABLED=1 only: this week's habit. It rides what is going out now; on its own it goes only when the 20:30 message is not
    // coming (that one matters more, and the day has one message).
    if (parts.length > 0 || !eodExpected(c, snap)) parts.push(...noticedParts(c, snap));
  } else {
    const trial = trialPart(c);
    if (trial) parts.push(trial);
    const billing = billingPart(c);
    if (billing) parts.push(billing);
  }
  await sendProactive(c, parts);
}

/**
 * Sunday 18:00: the weekly review (always, unless paused), which also plans next week, as parts: the review
 * itself and a line for a plan on Monday (priced from next week's money, which starts fresh). The week's goal
 * money and streak are settled here whether or not the message can go. If the day's one message had somehow
 * gone already, the review text is kept and goes at the next allowed time (heldReviewPart); the leftover
 * offer is only set up when the review is actually sent.
 */
function weeklyReviewParts(c: Ctx, snap: Snapshot): Part[] {
  const { state } = c;
  const flags = state.flags;
  const { plan, analysis } = snap;
  if (flags.reviewSentWeek === plan.weekStart) return [];

  // The week's goal money was set aside from this week's budget: it's now saved.
  // (Production readiness, R4-12: never past the target: £980 of £1,000 with £50 a week saves £20 and is done, never "£1,030 of £1,000".)
  // GOAL_PLAN_ENABLED=1 only (owner, 4 Dec 2026): that money came out of the week's amount, so a week that went over spent some of it:
  // what is left of it goes in, the goal with the soonest date first (engine/goals.ts settleGoals), and the review says what went in.
  let goalPaid: WeekReview['goalPaid'];
  if (goalPlanOn()) {
    const over = spentBetween(analysis.txns, obligationTxnIds(analysis), plan.countFrom, plan.weekEnd) - plan.available;
    const settled = settleGoals(state.goals, over);
    state.goals = settled.goals;
    const nextMonday = addDays(plan.weekStart, 7);
    goalPaid = settled.paid.map((p) => {
      const now = state.goals.find((g) => g.id === p.goalId);
      const s = now && !p.done ? goalStanding(now, nextMonday) : undefined;
      return {
        goalId: p.goalId, name: p.name, due: p.due, got: p.got, saved: p.saved, target: p.target, done: p.done,
        ...(s?.by && s.pace !== 'none' ? { by: s.by, pace: s.pace, ...(s.behindBy ? { behindBy: s.behindBy } : {}) } : {}),
      };
    });
  } else {
    state.goals = state.goals.map((g) => (g.status === 'active' && g.weeklyContribution > 0 ? addToGoal(g, Math.min(g.weeklyContribution, Math.max(0, g.target - g.saved))) : g));
  }

  const nextPlan = planWeek({
    incomes: analysis.incomes, obligations: analysis.obligations, goals: state.goals,
    today: addDays(plan.weekStart, 7), usualWeek: snap.usualWeek,
  });
  const review: WeekReview = {
    ...weekReview({
      plan, txns: analysis.txns, obligationTxnIds: obligationTxnIds(analysis),
      usualByCategory: Object.fromEntries(analysis.spending.map((s) => [s.category, s.weeklyAverage])),
      priorStreak: flags.streak, nextPlan, goals: state.goals,
      categoryPlan: reviewPlanOf(state), // task 12.2: undefined unless CATEGORY_PLAN_ENABLED=1 and a plan is saved (the review as before)
    }),
    ...(goalPaid && goalPaid.length > 0 ? { goalPaid } : {}),
  };
  const settle = () => { flags.streak = review.streak; flags.reviewSentWeek = plan.weekStart; };
  // NOTIFY_PREFS_ENABLED=1 only: they turned the Sunday recap off. The week is still settled (the goal money above, the streak, next
  // week's plan), nothing is sent or kept for later, and no leftover offer is opened. A plan they told Stash about for Monday still
  // gets its line.
  const recapOff = !wants(state, 'recap');
  if (recapOff) { settle(); delete flags.heldReview; }
  const prompt = recapOff ? undefined : reviewPrompt(c, snap, review);
  const parts: Part[] = recapOff ? [] : [{
    kind: 'review',
    lead: copy.weeklyReview(review),
    fit: (max) => copy.weeklyReview(review, max),
    noQueuedQuestion: !!review.leftoverOffer,
    // Outside the WhatsApp window: the headline and next week's amount go as the template; the full review (category, bills, goals and
    // the leftover offer, which is a question) is kept and goes inside the window after their reply (heldReviewPart, `templated`).
    template: tpl.weeklyRecapTemplate(review),
    templateDone: () => {
      settle();
      flags.heldReview = {
        day: c.day, review, templated: true,
        ...(review.leftoverOffer ? { flow: { amount: review.leftoverOffer.amount, goalId: review.leftoverOffer.goalId, weekStart: review.weekStart, left: review.left } } : {}),
      };
    },
    done: () => {
      settle();
      if (review.leftoverOffer) state.flow = { type: 'leftover', amount: review.leftoverOffer.amount, goalId: review.leftoverOffer.goalId, weekStart: review.weekStart, left: review.left, at: c.at.toISOString() };
    },
    unsent: () => {
      settle();
      flags.heldReview = {
        day: c.day, review,
        ...(review.leftoverOffer ? { flow: { amount: review.leftoverOffer.amount, goalId: review.leftoverOffer.goalId, weekStart: review.weekStart, left: review.left } } : {}),
      };
    },
    // Task 12.3: the free-text review with its one prompt chosen again (reviewPrompt). The template, the held review and an unsent
    // review stay exactly as above: a suggestion only goes with a fresh free-text review, and is not offered otherwise.
    ...(prompt ? { lead: prompt.lead, fit: prompt.fit, noQueuedQuestion: prompt.noQueuedQuestion, done: () => { settle(); prompt.done(); } } : {}),
    // Run 8 task 18.2 rework 1: an automatic plan change is made only once the review carrying its line has really gone (not refused).
    ...(prompt?.afterSend ? { afterSend: prompt.afterSend } : {}),
  }];
  const monday = eventsOn(memoriesOf(state), addDays(c.day, 1));
  if (monday.length > 0) {
    const line = memoryCopy.eventReviewLine({ label: monday[0].label, room: eventRoom(nextPlan.available, 7) });
    parts.push({ kind: 'event', lead: line, done: () => { for (const e of monday) e.nudgedAt = c.at.toISOString(); } });
  }
  return parts;
}

/**
 * Task 12.3: the review's one prompt when a plan suggestion wants that place (reviewSuggestion: CATEGORY_PLAN_ENABLED=1, a plan in use,
 * not snoozed, none this week, a change that matters). The order when several want the place: a waiting money question, then the
 * suggestion, then the leftover offer.
 *  - a question asked and still waiting for its answer: the suggestion is not offered;
 *  - a queued question this message would carry (withQuestion): the review goes without the leftover offer, so that question is its
 *    one prompt, and the suggestion is not offered (it may come next week);
 *  - otherwise the suggestion is the prompt (its line last, the review shortened to make room) and the leftover offer is left out.
 * Run 8, question 166 (orchestrator, review round 1): whenever CATEGORY_PLAN_ENABLED=1 (planOn), plan saved or not, that order holds
 * always, also when no suggestion is due: a money question still waiting for its answer, or one this message would carry, goes before
 * the leftover offer, which is then left out (never two questions open at once). With the flag unset: undefined, exactly as before.
 * The suggestion is only marked offered (and its flow opened) when the review carrying it is sent (`done`).
 */
function reviewPrompt(c: Ctx, snap: Snapshot, review: WeekReview):
  { lead: string; fit: (max: number) => string; noQueuedQuestion: boolean; done: () => void; afterSend?: (m: OutboundMessage) => void } | undefined {
  const found = reviewSuggestion(c.state, snap, c.at);
  // Run 8 task 18.2 (PLAN_AUTO_ENABLED=1 only; unset, reviewAutoChange is undefined and the review is exactly as before): a small change
  // is made, not asked. The review is then chosen as with no suggestion, with the change's one line added (before a leftover offer's
  // question, which stays the one prompt). 'hold': neither made nor asked.
  // Rework 1: the change is made in afterSend, only when the review was not refused (wasRefused: a refused part is dropped and never sent
  // again, so the person would never be told). A timeout keeps the change: the message may have gone.
  const auto = found ? reviewAutoChange(c.state, found.suggestion, snap, c.at) : undefined;
  const prompt = askPrompt(c, review, auto ? undefined : found);
  if (auto?.kind !== 'auto') return prompt;
  const base = prompt?.fit ?? ((max: number) => copy.weeklyReview(review, max));
  const offerShown = !prompt && !!review.leftoverOffer;
  const text = (max: number) => withLineBeforeOffer(base(Math.max(0, max - auto.line.length - 2)), auto.line, offerShown);
  let told = false;
  return {
    lead: text(LIMITS.weekly_review), fit: text, noQueuedQuestion: prompt ? prompt.noQueuedQuestion : offerShown,
    // (only when this free text, with the line, was the one sent: `done` runs for it, never for the template, which says nothing of it)
    afterSend: (m: OutboundMessage) => { if (told && !wasRefused(m)) auto.done(); },
    done: () => {
      told = true;
      prompt?.done();
      if (offerShown && review.leftoverOffer) c.state.flow = { type: 'leftover', amount: review.leftoverOffer.amount, goalId: review.leftoverOffer.goalId, weekStart: review.weekStart, left: review.left, at: c.at.toISOString() };
    },
  };
}

/** Run 8 task 18.2: the automatic change's line goes last, or just before the leftover offer (its last paragraph) when that is shown. */
function withLineBeforeOffer(review: string, line: string, offerShown: boolean): string {
  const cut = offerShown ? review.lastIndexOf('\n\n') : -1;
  return cut < 0 ? `${review}\n\n${line}` : `${review.slice(0, cut)}\n\n${line}${review.slice(cut)}`;
}

/** The review's one prompt for an asked suggestion (task 12.3 and run 8 question 166, unchanged): see reviewPrompt above. */
function askPrompt(c: Ctx, review: WeekReview, offer: ReturnType<typeof reviewSuggestion>):
  { lead: string; fit: (max: number) => string; noQueuedQuestion: boolean; done: () => void } | undefined {
  const ordered = !!review.leftoverOffer && planOn(); // run 8, question 166: whenever the plan flag is on
  if (!offer && !ordered) return undefined;
  const waiting = moneyQuestionWaiting(c);
  const { leftoverOffer: _offer, ...bare } = review;
  const withoutOffer = { lead: copy.weeklyReview(bare), fit: (max: number) => copy.weeklyReview(bare, max), noQueuedQuestion: false, done: () => {} };
  if (waiting === 'asked') return ordered ? withoutOffer : undefined;
  if (waiting === 'queued') return withoutOffer;
  if (!offer) return undefined;
  const line = offer.text;
  const text = (max: number) => `${copy.weeklyReview(bare, Math.max(0, max - line.length - 2))}\n\n${line}`;
  return { lead: text(LIMITS.weekly_review), fit: text, noQueuedQuestion: true, done: () => suggestionOffered(c.state, offer.suggestion, c.at) };
}

/**
 * Is a money question waiting for the review's prompt place? 'asked': one was asked and is still open (withQuestion would not release
 * it: no askedAt, or asked within 24 hours); 'queued': none is open and withQuestion would carry a queued one today. Reads only.
 */
function moneyQuestionWaiting(c: Ctx): 'asked' | 'queued' | undefined {
  const { state } = c;
  const open = (q: UserState['questions'][number]) => q.status === 'asked' && (!q.askedAt || c.at.getTime() - Date.parse(q.askedAt) <= 24 * 3_600_000);
  if (state.questions.some(open)) return 'asked';
  if (state.flags.lastQueuedQuestionDay === c.day) return undefined;
  return nextQuestion(state.questions.filter((x) => !noAskCoversQuestion(state, x)), { carry: true }) ? 'queued' : undefined;
}

// ---------------------------------------------------------------------------
// 20:30: end-of-day rebalance
// ---------------------------------------------------------------------------

/**
 * 20:30: the rebalance (when they went over today or have daily reminders on), or a bill heads-up that was
 * waiting for it and is not lost when the rebalance turns out not to be due, with anything still owed (the
 * trial messages, an event text) riding along. One message under the daily rule: when the evening
 * message already went there is nothing more tonight.
 */
async function endOfDay(c: Ctx): Promise<void> {
  const { state } = c;
  const flags = state.flags;
  if (state.profile.paused) return;
  const snap = refresh(state, c.at);
  const parts: Part[] = [];
  if (eodExpected(c, snap)) {
    // (Live, 3 Dec 2026: the evening figures never offer more than the money in their current accounts. engine/balanceCap.ts sentDay.)
    const said = sentDay(state, snap.day);
    const day = said.day;
    const tomorrow = tomorrowByBalance(snap.plan, snap.day, said);
    parts.push({
      kind: 'eod',
      lead: copy.eodRebalance({ spentToday: day.spentToday, tomorrow, remainingWeek: day.remainingWeek, overWeek: day.overWeek, capped: said.cap !== undefined }),
      template: tpl.eveningTemplate({ spentToday: day.spentToday, tomorrow, remainingWeek: day.remainingWeek, overWeek: day.overWeek }),
      done: () => { flags.eodSentDay = c.day; },
    });
  }
  parts.push(...pick(owedNow(c, snap), ['trial', 'billing', 'event', 'sub', 'review', 'pay', 'relink']));
  const list = headsUps(c, snap);
  if (list.length > 0 && (parts.length > 0 || weekdayOf(c.day) !== 7)) parts.push(...headsUpParts(c, list));
  await sendProactive(c, parts);
}
