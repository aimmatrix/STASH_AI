// STOP, START and "delete my data" (Phase 5, task 5.1). The first step of every inbound text, before anything else reads it:
// before the first-text release of held sign-up messages, the ended-trial reply, the bank-link reply, pause, undo, questions, memory.
//
// STOP is the opt-out. After it Stash sends the one confirmation and nothing else, ever, until START: no reply to later texts (HELP,
// START, DELETE and, production readiness R7-4, BILLING / CANCEL excepted), nothing proactive of any kind. Two things hold that: the scheduler stays quiet because STOP also sets
// `paused`, and the sender (transport/index.ts) refuses every kind but 'optout' to a stopped number. STOP is about messages, not
// billing: paidAt and the trial dates are never touched.
//
// FAIL-SAFE (a user's sentence): a text is STOP only when it is the WHOLE message and a one- or two-word opt-out ("stop", "STOP!",
// "stop all", "unsubscribe", "stop texting me"). "stop sending me daily texts" is a settings request and "I can't stop spending" is a
// sentence: neither is STOP. When unsure it is NOT STOP, because silencing a person who only asked a question is worse than one more
// message to someone who meant a sentence. The same whole-message rule decides "delete my data", and nothing is ever deleted on that
// text alone: it asks once, and only a fresh, in-window DELETE removes the person. Anything else cancels the request.
//
// Run 8 (owner question 139, task 17.2): STOP also ends every open split request page of the person (endSplitPages): each page then
// shows the same "This link isn't working" page as any dead link, and START does not bring them back. The splits themselves stay (a
// repayment the bank shows is still matched); only the pages, and so the nudges that would carry their links, end.
//
// Run 9 task 21.3 (R3, STOP_BANK_ENABLED=1 only; unset, STOP and START are exactly as before): STOP stays instant and keeps the bank, but
// nothing reads it while stopped (bank/stopped.ts). The one STOP confirmation gains a line when a bank is linked (still connected, not
// read; REMOVE BANK or DELETE MY DATA). While stopped, REMOVE BANK and its REMOVE answer still work (brain/banksTurn.ts, which needs
// MULTI_BANK_ENABLED=1: without it the line names only DELETE MY DATA). START reads the missed days silently; after
// STOPPED_DISCONNECT_DAYS the banks were disconnected, and START's confirmation asks them to link again with the link.
import { randomUUID } from 'node:crypto';
import type { BankProviderId, BankSync, Deps, IsoDay, IsoTime, OutboundMessage, PendingRevoke, SplitBill, UserState } from '../types';
import { removeUser } from './identity';
import { endRequestPages } from '../request/token';
import { banksOf, multiBankOn, revokeRecord } from '../bank/banks';
import { maskUserId } from '../log';
import { track } from '../analytics';
import { billingRuns, settleBillingNotes } from '../billing/subscription';
import { cancellable, cancelNow, deleteCustomerNow } from '../billing/provider';
import { DELETE_BACKUPS_LINE } from '../copy/privacy';
import { errorName } from '../log';
import * as bc from '../copy/billing';
import { deleteAsk, deleteCancelled, deleteTimedOut, stopSplitLinksLine, deleteDone, optedBackIn, optedOut, stoppedHelp } from '../copy/replies';
import * as bk from '../copy/banks';
import { disconnectStopped, disconnectedByStop, readableBanks, stopBankOn } from '../bank/stopped';
import { ON_DEMAND_WAIT_MS, syncBank } from '../bank/sync';
import { banksTurn } from './banksTurn';
import { relinkUrl } from './linking';
import { cancelBookings, pendingCancelReply } from './sendMoneyTurn';
import { cancelNothingBookedReply, scheduledCancelReply } from './sendLater';
import { billingReply, isBillingText } from './billingText';
import { stopBillingLine } from '../copy/stopBilling';
import { bookingsCancelled } from '../copy/sendMoney';
import { splitLinkLive } from '../split/token';
import { plaidConfig, plaidUserRef } from '../bank/plaid';
import { PaymentError, removePlaidUser } from '../bank/plaidPayments';

/** How long after "delete my data" a DELETE still counts. After it the request is gone and a bare DELETE is just a word. */
export const DELETE_CONFIRM_WINDOW_MS = 10 * 60 * 1000;
/** Hardening C7 (UX-15): for this long after an ask, a bare DELETE that no longer counts is told the request timed out. */
export const DELETE_LATE_NOTICE_MS = 24 * 60 * 60 * 1000;

/** The text with case, punctuation, emoji and extra spaces removed: "STOP!!" and " stop 🛑 " are both "stop". */
export function plain(raw: string): string {
  return String(raw ?? '')
    .toLowerCase()
    .replace(/[’‘`']/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// The carrier-standard opt-outs (STOP, STOPALL, UNSUBSCRIBE, QUIT, END) and the plain ways people say it. CANCEL is NOT here: it is the
// word for managing billing (task 5.2), and a "cancel" must never be read as an opt-out of messages. OWNER QUESTION in the report.
const STOP_FAMILY = '(?:stop|stopall|unsubscribe|optout|opt out)';
// After the opt-out word only these filler words may follow (any number of them): "stop pls", "stop thanks", "unsubscribe me", "stop stop",
// "STOP ALL MESSAGES", "stop now please". Any other word makes it a sentence, so it is not STOP ("stop sending me daily texts").
const STOP_TAIL = '(?: (?:it|all|now|please|pls|plz|thanks|thank you|me|texting|messaging|messages|texts|everything|stop))*';
const STOP_RE = new RegExp(`^(?:please |pls )?(?:${STOP_FAMILY}${STOP_TAIL}|quit|end|leave me alone)$`);
const START_RE = /^(?:please )?(?:start|unstop|resume|restart|start again|turn me back on)$/;
const HELP_RE = /^(?:help|info)$/;
const DELETE_ASK_RE = /^(?:please )?(?:(?:delete|erase|remove|wipe) (?:all )?(?:of )?(?:my|the) (?:data|account|info|information|details|everything|stuff)|(?:delete|erase|wipe) (?:everything|it all|me|my stuff))(?: please| now)?$/;
const DELETE_CONFIRM_RE = /^delete$/;
/** A plain no to "Reply DELETE to confirm": answered with one line. Anything else just cancels the request and is read as normal. */
const NO_RE = /^(?:no|nope|nah|cancel|never ?mind|dont|do not|dont delete|no thanks|no thank you|keep it|keep everything)$/;

export const isStopText = (raw: string): boolean => STOP_RE.test(plain(raw));
export const isStartText = (raw: string): boolean => START_RE.test(plain(raw));
export const isDeleteAskText = (raw: string): boolean => DELETE_ASK_RE.test(plain(raw));
/** STOP, START, HELP, "delete my data" or a bare DELETE: the texts this module answers itself (no typing bubble, no reaction). */
export const isCommandText = (raw: string): boolean => {
  const p = plain(raw);
  return STOP_RE.test(p) || START_RE.test(p) || HELP_RE.test(p) || DELETE_ASK_RE.test(p) || DELETE_CONFIRM_RE.test(p);
};

/**
 * Does this text belong to this module for this person? True for STOP, for every text from a stopped person, for "delete my data" and
 * for any text while a DELETE answer is awaited. The inbound queue uses it to keep these texts away from the held-message release.
 */
export function isOptOutInput(state: UserState, raw: string): boolean {
  return Boolean(state.profile.stopped) || Boolean(state.flags.deleteAskedAt) || isStopText(raw) || isDeleteAskText(raw)
    || (Boolean(state.flags.deleteLastAskedAt) && DELETE_CONFIRM_RE.test(plain(raw))); // hardening C7: the late-DELETE line
}

/**
 * The time a page ended by STOP carries as its token time: long past, so split/token.ts splitLinkLive (a token older than
 * SPLIT_LINK_DAYS is dead) finds nothing and the route answers with the one generic page. Nothing ever sets a token time again, so
 * START cannot revive it.
 */
export const SPLIT_PAGE_ENDED_AT = new Date(0).toISOString() as IsoTime;

/**
 * Run 8 (owner question 139): every request page of this person stops working, for good. Copies kept for an undo ("undo cancelling
 * the dinner split" puts back a saved copy) are ended too, so no undo after STOP brings a page back. No split is cancelled and no
 * share changes: the bank can still mark a share paid.
 */
export function endSplitPages(state: UserState): void {
  const end = (s: SplitBill | undefined) => { if (s) s.tokenAt = SPLIT_PAGE_ENDED_AT; };
  for (const s of state.splits ?? []) end(s);
  for (const u of state.undo ?? []) if (u.change.kind === 'split_cancel') end(u.change.before);
}

/** What STOP clears so that nothing that was owed is sent after START (no backlog) and no sign-up message is released. */
function clearOwed(state: UserState, now: Date): void {
  settleBillingNotes(state.profile, now); // a billing note that was due is not sent after START either (task 5.2)
  for (const m of state.outbox) {
    if (m.delivery?.status === 'held') m.delivery = { channel: m.delivery.channel, ok: false, status: 'dropped' };
  }
  state.flow = undefined;
  if (state.topic) state.topic = undefined; // run 10 task 28.1: the kept subject goes with STOP (never written with CONVO_TOPIC_ENABLED unset)
  state.flags.deleteAskedAt = undefined;
  state.flags.heldOverAlert = false;
  state.flags.heldReview = undefined;
  state.flags.heldPay = undefined;
  state.flags.subRemindersOwed = undefined;
  // Run 9 task 21.3: every bank's owed re-link text (state.moreBanks is only ever written with MULTI_BANK_ENABLED=1: unset, state.bank alone, as before).
  for (const b of banksOf(state)) b.relinkOwed = false;
}

export interface OptOutResult {
  /** True: the text was handled here and nothing else may read it. */
  handled: boolean;
  /** What was sent (the confirmation, if any). */
  sent: OutboundMessage[];
  /** True: the person was removed; the caller must not save their state again. */
  deleted?: boolean;
}

/** The first step of an inbound text. `handled: false` means carry on as normal. */
export async function handleOptOut(deps: Deps, state: UserState, raw: string): Promise<OptOutResult> {
  const userId = state.profile.userId;
  const sent: OutboundMessage[] = [];
  const say = async (text: string): Promise<void> => { sent.push(await deps.send(userId, 'optout', text)); };
  const done = (): OptOutResult => ({ handled: true, sent });
  const t = plain(raw);
  const now = deps.clock.now();

  // Hardening B5 (UX-6, SEND_MONEY_ENABLED=1 only): "cancel", "don't send it", "stop it" while a payment waits for the person's approval
  // get the truth (nothing moves unless they approve it at their bank), never the billing reply or the opt-out. A bare "stop" is not one.
  // SEND_LATER_ENABLED=1 only: "cancel 1", "cancel the £20 to Jay", and with one payment booked "cancel the payment" cancel a booked
  // payment (brain/sendLater.ts), before the live-link reply below and before billing reads "cancel the payment" as the subscription.
  const laterLine = scheduledCancelReply(deps, state, t, now);
  if (laterLine) { sent.push(await deps.send(userId, 'reply', laterLine)); return done(); }
  const pendingLine = pendingCancelReply(state, t, now);
  if (pendingLine) { sent.push(await deps.send(userId, 'reply', pendingLine)); return done(); }
  // Action words gaps (20 Nov 2026): "cancel the payment to Jay" with nothing booked for Jay is said plainly, never logged as a spend.
  const noneLine = cancelNothingBookedReply(state, t, now);
  if (noneLine) { sent.push(await deps.send(userId, 'reply', noneLine)); return done(); }

  // 1. STOP, from any state. Pending numbers, mid-link, mid-question, paused, trial, paid, unpaid: all the same.
  if (STOP_RE.test(t)) {
    const hadSplitLinks = (state.splits ?? []).some((s) => splitLinkLive(s, now)); // hardening C10 (UX-8): said in the confirmation
    endSplitPages(state);
    // Pay requests and the pay profile (19 Nov 2026): every request page and the QR page end for good too (written only if ever made).
    if (state.requests?.length || state.payProfile) endRequestPages(state, now);
    if (state.profile.stopped) { clearOwed(state, now); return done(); } // already stopped: no second confirmation
    // Production readiness (R7-15): a pause the person set themselves is remembered, so START gives it back.
    if (state.profile.paused) state.flags.pausedBeforeStop = state.profile.pausedAt ?? now.toISOString();
    else delete state.flags.pausedBeforeStop;
    state.profile.stopped = true;
    state.profile.stoppedAt = now.toISOString();
    state.profile.paused = true; // the scheduler's own quiet switch (it never reads `stopped`)
    state.flags.pausedNoticeSent = true;
    clearOwed(state, now);
    // Production readiness (R2-4): every payment booked for later is cancelled (STOP wins: nothing is sent after it), and the one
    // confirmation says how many.
    const booked = cancelBookings(deps, state);
    for (const b of state.scheduledSends ?? []) delete b.missedOwed; // R2-3: an owed "couldn't text you the link" is never sent after STOP
    track(deps, state, 'stopped'); // no once-only key: STOP, START, STOP is two opt-outs; "already stopped" returned above, so a repeat adds nothing
    await say(stopConfirmation(state, now, hadSplitLinks, booked));
    return done();
  }

  // 2. START turns a stopped person back on: one line, nothing replayed, trial and billing untouched.
  if (state.profile.stopped && START_RE.test(t)) {
    // Run 9 task 21.3 (STOP_BANK_ENABLED=1): stopped long enough and the ticker has not disconnected them yet: it happens now.
    if (stopBankOn() && await disconnectStopped(deps, state, now)) deps.store.put(state);
    state.profile.stopped = false;
    state.profile.stoppedAt = undefined;
    // Production readiness (R7-15): paused by the person before STOP: still paused after START (their own "resume" ends it, as before).
    const pausedBefore = state.flags.pausedBeforeStop;
    delete state.flags.pausedBeforeStop;
    if (pausedBefore) {
      state.profile.paused = true;
      state.profile.pausedAt = pausedBefore;
    } else {
      state.profile.paused = false;
      delete state.profile.pausedAt;
      state.flags.pausedNoticeSent = false;
    }
    clearOwed(state, now);
    track(deps, state, 'started');
    if (!stopBankOn()) {
      await say(optedBackIn());
      return done();
    }
    await say(startBank(deps, state, now));
    await readMissedDays(deps, state, now);
    return done();
  }

  // 3. "Delete my data". Works from every state, a stopped one included: it is the person's own request, and the reply goes to them.
  const del = await deleteStep(deps, state, t, now, sent);
  if (del) return del;

  // 4. A stopped person gets nothing back but HELP's one line.
  if (state.profile.stopped) {
    // Run 9 task 21.3 (STOP_BANK_ENABLED=1 and MULTI_BANK_ENABLED=1): REMOVE BANK and its REMOVE answer work while stopped. Only those
    // (banksTurn with `stopped`): "my banks", "add a bank" and every other text still get nothing.
    if (stopBankOn() && multiBankOn()) {
      const bank = await banksTurn(state, raw, { deps, now, stopped: true });
      if (bank) { await say(bank.reply); return done(); }
    }
    // Production readiness (R7-4): BILLING and CANCEL still work while stopped (the person's own question about their money; sent as
    // 'optout', the one kind the sender allows to a stopped number), and HELP names BILLING while a subscription runs.
    if (isBillingText(raw)) {
      await billingReply(deps, state, raw, now, async (_kind, text) => { await say(text); });
      return done();
    }
    if (HELP_RE.test(t)) await say(paying(state, now) ? `${stoppedHelp()}\n${stopBillingLine()}` : stoppedHelp());
    return done();
  }
  return { handled: false, sent };
}

/** Production readiness (R7-4): a subscription still running (or one Stripe could still charge): STOP does not end it, so the person is told. */
function paying(state: UserState, now: Date): boolean {
  return billingRuns(state.profile, now) || !!cancellable(state);
}

/**
 * The one STOP confirmation. Run 9 task 21.3 (STOP_BANK_ENABLED=1, a bank linked and working): it gains the line that the bank is still
 * connected and not read while stopped, and how to disconnect it (REMOVE BANK, only with MULTI_BANK_ENABLED=1) or erase everything.
 */
function stopConfirmation(state: UserState, now: Date, hadSplitLinks = false, booked = 0): string {
  // Hardening C10 (UX-8): the opt-out has already happened; when split links were live, one sentence says they ended for good.
  const first = hadSplitLinks ? `${optedOut()} ${stopSplitLinksLine()}` : optedOut();
  // Production readiness (R2-4, R7-4): the booked payments STOP cancelled, and a subscription STOP does not end, are each one line.
  const extra = [
    ...(booked > 0 ? [bookingsCancelled(booked)] : []),
    ...(paying(state, now) ? [stopBillingLine()] : []),
  ].map((l) => `\n${l}`).join('');
  if (!stopBankOn() || !banksOf(state).some((b) => b.status === 'ok')) return first + extra;
  return `${first}\n${multiBankOn() ? bk.stopBankLine() : bk.stopBankLineNoRemove()}${extra}`;
}

/**
 * Run 9 task 21.3 (STOP_BANK_ENABLED=1): START's confirmation. Banks the STOPPED_DISCONNECT_DAYS disconnected get a fresh re-link token
 * (each; with BANK_REQUIRED=1 their grace days count from today) and the confirmation adds one line with the first one's link.
 */
function startBank(deps: Deps, state: UserState, now: Date): string {
  const gone = disconnectedByStop(state);
  if (gone.length === 0) return optedBackIn();
  let url = '';
  for (const b of gone) {
    delete b.stoppedDisconnectedAt;
    const u = relinkUrl(deps, state, b);
    b.relinkOwed = false;
    if (!url) { url = u; b.relinkSentAt = now.toISOString(); }
  }
  return `${optedBackIn()}\n${bk.startRelinkLine(url)}`;
}

/**
 * Run 9 task 21.3 (STOP_BANK_ENABLED=1): after START, the banks still connected are read for the days missed while stopped, silently
 * (old days land with no message and no question beyond a normal history read: bank/sync.ts; today's are quiet too, `silent`). Waits at
 * most ON_DEMAND_WAIT_MS (a slow bank carries on by itself, bounded by its own deadline); a failure changes nothing and the next 13:00
 * read catches up.
 */
async function readMissedDays(deps: Deps, state: UserState, now: Date): Promise<void> {
  if (readableBanks(state).length === 0) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), ON_DEMAND_WAIT_MS); });
  const read = syncBank(deps, state.profile.userId, now, { reason: 'daily', silent: true }).catch(() => null);
  try {
    await Promise.race([read, slow]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The "delete my data" step on its own: the ask, and the answer to it (DELETE inside the window removes the person; a plain no says
 * nothing was deleted). Null = this text is not part of it: an awaited DELETE answer that was anything else has ended the request
 * (FAIL-SAFE: nothing is ever deleted on an unclear text), and the caller reads the text as it would any other.
 */
async function deleteStep(deps: Deps, state: UserState, t: string, now: Date, sent: OutboundMessage[]): Promise<OptOutResult | null> {
  const say = async (text: string): Promise<void> => { sent.push(await deps.send(state.profile.userId, 'optout', text)); };
  if (state.flags.deleteAskedAt && !DELETE_ASK_RE.test(t)) {
    const asked = Date.parse(state.flags.deleteAskedAt);
    const live = Number.isFinite(asked) && now.getTime() - asked >= 0 && now.getTime() - asked <= DELETE_CONFIRM_WINDOW_MS;
    state.flags.deleteAskedAt = undefined; // answered, or let go: either way the request is over
    if (DELETE_CONFIRM_RE.test(t) && live) return erase(deps, state, sent);
    if (NO_RE.test(t)) { state.flags.deleteLastAskedAt = undefined; await say(deleteCancelled()); return { handled: true, sent }; }
    // Anything else: the request is off and the text is read as normal (a stopped person gets no reply).
  }
  // Hardening C7 (UX-15): a bare DELETE with no live request, after a recent ask (the window ran out, or another text ended it): one
  // line saying it timed out and how to start again. Nothing is deleted. Once said, a further bare DELETE is just a word again.
  if (DELETE_CONFIRM_RE.test(t) && state.flags.deleteLastAskedAt) {
    const last = Date.parse(state.flags.deleteLastAskedAt);
    state.flags.deleteLastAskedAt = undefined;
    if (Number.isFinite(last) && now.getTime() - last >= 0 && now.getTime() - last <= DELETE_LATE_NOTICE_MS) {
      await say(deleteTimedOut());
      return { handled: true, sent };
    }
  }
  if (DELETE_ASK_RE.test(t)) {
    state.flags.deleteAskedAt = now.toISOString();
    state.flags.deleteLastAskedAt = state.flags.deleteAskedAt;
    // Deleting cancels a live subscription too (task 8.3), so the ask says so; it never points to BILLING (gone after the delete).
    await say(billingRuns(state.profile, now) || cancellable(state) ? bc.deleteAskSubscribed() : deleteAsk({ paid: false }));
    return { handled: true, sent };
  }
  return null;
}

/**
 * Waitlist holding mode (WAITLIST_MODE=1; waitlist/holding.ts, server/inbound.ts): ONLY the "delete my data" step, for a number that has
 * an account. The brain never reads a text in that mode, so this is the one part of it that still runs: the same ask, the same DELETE
 * window, the same erase (bank link ended, subscription cancelled, removeUser, the one confirmation). `handled: false` = the text was not
 * part of the delete flow (an awaited answer that was neither DELETE nor a no has ended the request): the caller sends nothing for it.
 * No model is ever called from here.
 */
export async function handleDeleteOnly(deps: Deps, state: UserState, raw: string): Promise<OptOutResult> {
  const sent: OutboundMessage[] = [];
  return (await deleteStep(deps, state, plain(raw), deps.clock.now(), sent)) ?? { handled: false, sent };
}

/**
 * Removes the person: the bank link is revoked first (a failure is told to them, never kept as a reason to keep their data), their
 * subscription is cancelled at Stripe at once (task 8.3; a failure never stops the delete: one operator line asks for a manual cancel),
 * the one confirmation is sent while their number is still known, then everything goes through removeUser (their record, with its
 * transactions, cash logs, memories, goals, rules, undo records, tokens and sealed bank credential, and their votes in the shared
 * category library). Nothing is kept "just in case".
 */
async function erase(deps: Deps, state: UserState, sent: OutboundMessage[]): Promise<OptOutResult> {
  const userId = state.profile.userId;
  const bank = await revokeBank(deps, state);
  const billing = await cancelNow(deps, state, 'delete');
  const billingLine = bc.deleteBillingLine(billing);
  await deleteCustomerNow(deps, state); // hardening B9 (DAT-6): the Stripe customer (email, card) goes too; a failure is an operator line
  // Hardening R6 (DAT-6): the Plaid user send money made (name, phone) is removed at Plaid after the bank link is ended; a failure is
  // kept and tried again daily. Plaid has no call that deletes a payee's recipient: those stay at Plaid (docs/privacy-additions.md 6).
  await removePlaidUserNow(deps, state);
  try {
    sent.push(await deps.send(userId, 'optout', `${deleteDone({ paid: false, bank })}${billingLine ? ` ${billingLine}` : ''} ${DELETE_BACKUPS_LINE}`));
  } catch {
    deps.log?.(`delete confirmation to ${maskUserId(userId)} was not sent`);
  } finally {
    removeUser(deps, userId);
    track(deps, state, 'deleted'); // after the record is gone: the event holds a keyed hash of an id nothing maps back to any more
  }
  return { handled: true, sent, deleted: true };
}

/**
 * A bank consent that was just given to someone who is gone (deleted) or has opted out: ended at the provider, best effort, and
 * nothing of it is kept. Never logs the credential or the error text.
 */
export async function revokeLinked(deps: Deps, linked: { provider: BankProviderId; credential?: string }, userId: string): Promise<void> {
  if (!linked.credential) return;
  try {
    await deps.bank?.providers[linked.provider]?.revoke?.(linked.credential);
  } catch {
    deps.log?.(`bank revoke for ${maskUserId(userId)} did not work`);
  }
}

/**
 * Hardening R6 (DAT-6): someone who used send money has a Plaid user (bank/plaidPayments.ts `user`: their name and phone). A send record
 * or a saved payee means one was made (or may have been); nobody else is looked up at Plaid. Never throws; never logs a value.
 */
async function removePlaidUserNow(deps: Deps, state: UserState): Promise<void> {
  if (!(state.sends?.length || state.sendPayees?.length)) return;
  const userId = state.profile.userId;
  const ref = plaidUserRef(userId);
  try {
    const cfg = plaidConfig(process.env);
    if (!cfg) throw new PaymentError('NO_KEYS');
    await removePlaidUser(cfg, ref, deps.payments?.fetch ?? fetch);
  } catch (err) {
    deps.log?.(`plaid user removal for ${maskUserId(userId)} did not work (${err instanceof PaymentError ? err.code : errorName(err)})`);
    keepPlaidUserForRetry(deps, userId, ref, deps.clock.now());
  }
}

/** Is this the record the store still holds for this person? False once they were deleted (or the record was replaced) while a slow call was out. */
export const stillThere = (deps: Pick<Deps, 'store'>, state: UserState): boolean => deps.store.get(state.profile.userId) === state;

/** Tells the bank provider to end Stash's access. 'none': nothing was linked. 'failed': it could not be done (logged without the token). */
async function revokeBank(deps: Deps, state: UserState): Promise<'none' | 'done' | 'failed'> {
  // Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): every bank is revoked, each on its own; one failing never stops the next.
  // Audit 16 Nov: also whenever the record still holds a second bank (written while the switch was on, then the switch was turned off):
  // its credential goes with the record, so it must be ended at its provider now or never. With no second bank this is exactly as before.
  if (multiBankOn() || (state.moreBanks?.length ?? 0) > 0) {
    const results: ('none' | 'done' | 'failed')[] = [];
    for (const b of banksOf(state)) {
      const r = await revokeRecord(deps, state.profile.userId, b);
      if (r === 'failed') keepForRetry(deps, state.profile.userId, b, now()); // hardening B9 (DAT-6)
      results.push(r);
    }
    return results.includes('failed') ? 'failed' : results.includes('done') ? 'done' : 'none';
  }
  const bank = state.bank;
  if (!bank?.credential) return 'none';
  const userId = state.profile.userId;
  try {
    const provider = deps.bank?.providers[bank.provider];
    if (!provider?.revoke || !deps.bank) throw new Error('no way to revoke');
    await provider.revoke(deps.bank.vault.open(bank.credential, userId));
    return 'done';
  } catch {
    // Never the error text: it could carry a URL. The link may still stand at the bank; the confirmation says so.
    deps.log?.(`bank revoke for ${maskUserId(userId)} did not work`);
    keepForRetry(deps, userId, bank, now()); // hardening B9 (DAT-6): tried again daily
    return 'failed';
  }
  function now(): Date { return deps.clock.now(); }
}

// ---------------------------------------------------------------------------------------------------------------------
// Hardening B9 (DAT-6): a bank revoke that failed at "delete my data" is kept and tried again daily
// ---------------------------------------------------------------------------------------------------------------------

/** The label pending revokes are sealed under in place of the person's id (which is gone with them). */
const PENDING_REVOKE_AAD = 'stash-pending-revoke';
/** At most this many are kept (oldest dropped first, with an operator line). */
const PENDING_REVOKES_KEPT = 500;
/** Past this a consent has lapsed at every provider Stash uses (TrueLayer's is 90 days): the entry is dropped with an operator line. */
const PENDING_REVOKE_DAYS = 90;

const utcDay = (d: Date): IsoDay => d.toISOString().slice(0, 10) as IsoDay;

/**
 * The person is being deleted and their bank's revoke failed: the credential (opened with their id, sealed again under a fixed label) and
 * its provider are kept in the store's meta, nothing else of them, so the consent can still be ended later. No vault or a credential that
 * does not open: nothing can be kept (logged).
 */
function keepForRetry(deps: Deps, userId: string, rec: Pick<BankSync, 'provider' | 'credential'>, now: Date): void {
  if (!rec.credential || !deps.bank?.vault) return;
  try {
    const clear = deps.bank.vault.open(rec.credential, userId);
    const entry: PendingRevoke = { id: randomUUID(), provider: rec.provider, sealed: deps.bank.vault.seal(clear, PENDING_REVOKE_AAD), since: utcDay(now), triedOn: utcDay(now), tries: 1 };
    const all = [...(deps.store.getMeta().pendingRevokes ?? []), entry];
    if (all.length > PENDING_REVOKES_KEPT) deps.log?.(`OPERATOR: ${all.length - PENDING_REVOKES_KEPT} bank revoke(s) dropped unretried (list full)`);
    deps.store.setMeta({ pendingRevokes: all.slice(-PENDING_REVOKES_KEPT) });
  } catch (err) {
    deps.log?.(`bank revoke for ${maskUserId(userId)} could not be kept for a retry (${errorName(err)})`);
  }
}

/** Hardening R6 (DAT-6): a Plaid user removal that failed, kept as a pending revoke (the client_user_id only, sealed) for the daily retry. */
function keepPlaidUserForRetry(deps: Deps, userId: string, ref: string, now: Date): void {
  if (!deps.bank?.vault) { deps.log?.(`OPERATOR: the Plaid user for ${maskUserId(userId)} could not be removed or kept for a retry: remove it in Plaid's dashboard`); return; }
  try {
    const entry: PendingRevoke = { id: randomUUID(), provider: 'plaid', kind: 'plaid_user', sealed: deps.bank.vault.seal(ref, PENDING_REVOKE_AAD), since: utcDay(now), triedOn: utcDay(now), tries: 1 };
    const all = [...(deps.store.getMeta().pendingRevokes ?? []), entry];
    if (all.length > PENDING_REVOKES_KEPT) deps.log?.(`OPERATOR: ${all.length - PENDING_REVOKES_KEPT} bank revoke(s) dropped unretried (list full)`);
    deps.store.setMeta({ pendingRevokes: all.slice(-PENDING_REVOKES_KEPT) });
  } catch (err) {
    deps.log?.(`OPERATOR: the Plaid user for ${maskUserId(userId)} could not be kept for a retry (${errorName(err)}): remove it in Plaid's dashboard`);
  }
}

/**
 * Hardening B9 (DAT-6): from the scheduler's tick (scheduler.ts tickAll). Each kept revoke is tried at most once a UTC day; one that works
 * is dropped, one older than PENDING_REVOKE_DAYS is dropped with an operator line. Never logs the credential or the provider's words.
 */
export async function pendingRevokeTick(deps: Deps, now: Date = deps.clock.now()): Promise<void> {
  const list = deps.store.getMeta().pendingRevokes;
  if (!list?.length) return;
  const today = utcDay(now);
  const keep: PendingRevoke[] = [];
  for (const e of list) {
    if (Date.parse(today) - Date.parse(e.since) > PENDING_REVOKE_DAYS * 86_400_000) { deps.log?.(`OPERATOR: a ${e.kind === 'plaid_user' ? 'Plaid user removal' : `${e.provider} bank revoke`} never worked in ${PENDING_REVOKE_DAYS} days and was dropped`); continue; }
    if (e.triedOn === today) { keep.push(e); continue; }
    try {
      if (e.kind === 'plaid_user') {
        // Hardening R6 (DAT-6): a Plaid user removal kept from a delete.
        const cfg = plaidConfig(process.env);
        if (!cfg || !deps.bank) throw new Error('no way to remove');
        await removePlaidUser(cfg, deps.bank.vault.open(e.sealed, PENDING_REVOKE_AAD), deps.payments?.fetch ?? fetch);
        continue;
      }
      const provider = deps.bank?.providers[e.provider];
      if (!provider?.revoke || !deps.bank) throw new Error('no way to revoke');
      await provider.revoke(deps.bank.vault.open(e.sealed, PENDING_REVOKE_AAD));
    } catch {
      deps.log?.(`kept ${e.kind === 'plaid_user' ? 'Plaid user removal' : `${e.provider} bank revoke`} did not work (try ${e.tries + 1})`);
      keep.push({ ...e, triedOn: today, tries: e.tries + 1 });
    }
  }
  // Entries added while this ran (a delete meanwhile) are kept as they are.
  const added = (deps.store.getMeta().pendingRevokes ?? []).filter((x) => !list.some((y) => y.id === x.id));
  deps.store.setMeta({ pendingRevokes: [...keep, ...added] });
}
