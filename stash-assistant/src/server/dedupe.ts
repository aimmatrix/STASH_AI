// Transport quality push (part A): the same text from the same person twice in quick succession is answered once.
//
// The replay guard (replayGuard.ts) drops a provider's own retry (the same webhook or message id). This catches what it cannot: the same
// words sent again with a NEW message id (a double tap, iMessage's "Send again" after "Not Delivered", a WhatsApp resend, a phone that
// posts twice). Such a second text gets no turn, no reply, and nothing is logged twice; it is counted (opsCounters duplicateTexts) and one
// operator line names the masked user id only (never the words).
//
// WHAT COUNTS AS THE SAME TEXT: the person's text right before it (arrival order, at the door) has the same fingerprint: the words after
// lower-casing, joining spaces and dropping trailing punctuation, the exact set of attachment URLs, and the message it is an inline reply
// to (if any: "yes" to one message and "yes" to another are two texts). A photo sent twice comes with two different provider URLs, so it
// is never a duplicate here: the existing same-receipt handling (brain/receiptTurn.ts) still answers it. Only the immediately preceding
// text is compared: "yes", "coffee £3", "yes" is three turns. LoopMessage names only the FIRST message of a reply thread, so every reply
// inside one thread shares that reference: same words inside one thread are compared like two plain texts (they are read as plain texts
// too), and two replies there can only point at different Stash messages if Stash sent something in between, which the rules below see.
//
// GOVERNING RULE (review of the transport push): when in doubt a text is NOT a duplicate. A doubled reply is a nuisance; a dropped text is
// a lost spend, a lost answer or a STOP that did not take. And (second review, N1) a turn that KEPT its changes is never run again for a
// copy: that doubles a spend or a goal top-up. The full decision for a copy (same fingerprint as the text just before):
//  - an opt-out or safety text (STOP, START, DELETE, anything brain/stop.ts isOptOutInput takes, a crisis text, NOT ME): RUN, always;
//  - Stash moved on BEFORE the copy arrived (stashMovedOn: something that asks, from any turn, or anything at all after the first's turn
//    ended, that had reached the person): RUN, always (it is an answer, or the same words mean something new);
//  - otherwise, by what became of the first text's turn:
//     still running here: WAIT for it (any age), then decide by its outcome alone (nothing sent after the copy arrived counts);
//     kept its changes, all replies went (or it says nothing): DROP if within DUPLICATE_TEXT_WINDOW_MS of the first arriving, else RUN;
//     kept its changes, some replies did not go: DROP AND RE-SEND those replies once, in order, within the window; else RUN (a re-sent
//       spend after the window is logged again, exactly as before this feature);
//     threw and was rolled back, or never reached a turn: RUN (the claim was cleared: nothing it did was kept).
// "Kept" is decided by server/inbound.ts outcomeOf: the turn ran and did not fail (whether or not its replies went).
//
// WHERE IT LIVES: state.textSeen on the person's record (a hash, never the words; plus the ids of undelivered replies), so a restart still
// knows it. What does not survive a restart is "still being answered": a turn the old process never finished has no doneAt, so the same
// text sent again after a restart is answered (server/lifecycle.ts recoverMissedReplies has told them to try again). ONE PROCESS: see
// `running` below.
import { createHash, randomBytes } from 'node:crypto';
import type { InboundMedia, Store, UserState } from '../types';
import { asksSomething } from '../brain/setupAnswer';
import { isOptOutInput, isCommandText } from '../brain/stop';
import { crisisReply } from '../brain/crisisTurn';
import { isNotMeText } from '../lock/notMe';
import { normaliseText } from '../brain/rules';
import { countOp } from '../opsCounters';
import { maskUserId } from '../log';
import { sendingNow } from '../transport/inFlight';

/**
 * How long after the first text an identical one is still a duplicate, once the first was answered. 30 seconds: provider re-posts and
 * human double-sends ("Send again", a second tap while the first shows "Sending…", a re-send because no reply showed yet) land within a few
 * seconds to ~20 s; someone asking the same thing again on purpose has read the answer first, which takes longer. While the first is still
 * being answered, an identical text waits for it however long the turn takes (and is dropped if that turn kept its changes).
 */
export const DUPLICATE_TEXT_WINDOW_MS = 30_000;

/** The words as compared: lower case, one space, no trailing punctuation or spaces, Unicode-normalised. */
export function normaliseForDedupe(text: string): string {
  return String(text ?? '').normalize('NFKC').toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ').trim().replace(/[\s.!?,;:…]+$/u, '').trim();
}

/**
 * A short one-way fingerprint of the app it came on, the normalised words, the attachment URLs (sorted) and the provider id of the message
 * it is an inline reply to (`replyTo`; '' for a plain text). The words are never stored. The same words on the other app, or as an inline
 * reply to a different message, are a different text (never swallowed). An attachment named only by its place (the simulator's
 * `simulator:1`, the same for every photo) cannot be told apart from another photo, so such a message is never a duplicate.
 */
export function textFingerprint(text: string, media: readonly InboundMedia[] = [], channel = '', replyTo = ''): string {
  if (media.some((m) => !/^https?:\/\//i.test(m.url))) return `unique:${randomBytes(9).toString('hex')}`;
  const urls = media.map((m) => m.url).sort().join('\n');
  return createHash('sha256').update(`${channel}\u0000${normaliseForDedupe(text)}\u0000${urls}\u0000${replyTo}`).digest('hex').slice(0, 24);
}

/**
 * What became of a claimed text's turn. `kept`: the turn ran and did not fail, so whatever it did (a spend, a goal top-up, a flow step)
 * is saved: the text is ANSWERED as far as state goes, whether or not its replies went. Not kept: the turn threw and was rolled back
 * (router.ts turnFailed), or the text never reached a turn: nothing it did was kept. `unsent`: the ids of that turn's own replies the
 * provider did not take (refused, or failed after every retry), in the order they were sent.
 */
export interface TurnOutcome { kept: boolean; unsent?: readonly string[] }

/**
 * Texts whose turn is running in this process (per store), each with the promise its finish resolves. Not persisted: a restart forgets
 * them on purpose. ONE PROCESS: this map, the waits on it and inbound.ts's per-person lanes only see texts handled by this process. The
 * deployment runs one server process today (Railway, one replica); with two, a copy that reached the other process while the first is
 * mid-turn would not wait for it (it would read textSeen with no doneAt and run). A second process needs this moved to a shared store.
 */
interface Running {
  done: Promise<TurnOutcome>;
  resolve: (o: TurnOutcome) => void;
  /** The turn waited on was rolled back and the first text waiting on it runs in its place: later waiters wait on THAT one instead. */
  next?: { token: string; run: Running };
}
const running = new WeakMap<Store, Map<string, Running>>();
function runningOf(store: Store): Map<string, Running> {
  let s = running.get(store);
  if (!s) { s = new Map(); running.set(store, s); }
  return s;
}
function newRunning(): Running {
  let resolve: (o: TurnOutcome) => void = () => {};
  const done = new Promise<TurnOutcome>((r) => { resolve = r; });
  return { done, resolve };
}

/**
 * The undelivered replies of each person's last finished turn that has any, in memory (textSeen.unsent keeps the same ids on the record,
 * so a restart still knows them). Taken ONCE (takeUnsent clears both), so they are re-sent at most once however many copies come.
 */
const unsentMem = new WeakMap<Store, Map<string, { token: string; ids: string[] }>>();

/** A claim to re-send a finished turn's undelivered replies (server/inbound.ts resendUndelivered), then call finishedResend. */
export interface ResendClaim { token: string; ids: string[] }

/**
 * Takes the undelivered replies of the turn `token` (once), and marks that text as being answered again (a copy that comes meanwhile
 * waits for the re-send, then is dropped). Null when there are none.
 */
function takeUnsent(store: Store, userId: string, token: string): ResendClaim | null {
  const mem = unsentMem.get(store)?.get(userId);
  const state = store.get(userId);
  const onRecord = state?.textSeen?.token === token ? state.textSeen.unsent : undefined;
  const ids = mem?.token === token ? mem.ids : onRecord;
  if (mem?.token === token) unsentMem.get(store)?.delete(userId);
  if (state?.textSeen && onRecord) {
    const { unsent: _taken, ...rest } = state.textSeen;
    state.textSeen = rest;
    store.put(state);
  }
  if (!ids || ids.length === 0) return null;
  runningOf(store).set(token, newRunning());
  return { token, ids: [...ids] };
}

/**
 * Never a duplicate, whatever came before: STOP, START, HELP, DELETE and "delete my data", anything brain/stop.ts takes for this person
 * (every text from a stopped person, any text while a DELETE answer is awaited), a crisis text and NOT ME. Losing one of these is worse
 * than answering it twice (each of their handlers already copes with a repeat).
 */
export function neverDuplicate(state: UserState, text: string): boolean {
  return isCommandText(text) || isOptOutInput(state, text) || crisisReply(state, text) !== null || isNotMeText(normaliseText(text));
}

/**
 * Has Stash sent anything since the first text that makes the same words a new message? Read ONCE, when the copy arrives (claimText runs
 * at the door, synchronously), so it only ever sees what was sent BEFORE the copy arrived: a copy that waits for the first turn is
 * decided by that turn's outcome alone (settleClaim), never by what the turn sent after the copy arrived (review N3: the first turn's
 * own next question, not sent when they tapped, must never make the copy its answer). And only what reached the person counts (review
 * N3, N1): a message still being sent (the provider has not answered yet: transport/index.ts inFlight), queued or held, or one the
 * provider did not take, cannot have been read when they sent the copy.
 *
 * Counted: anything that asks or needs an answer (a question, a menu, a flow step, a tagged question) since the first text ARRIVED (its
 * own turn's included: "Jay" then "And who paid?" then "Jay"), and anything at all once its turn was over (`doneAt`: a nudge or any other
 * message in between). A flow or set-up question opened since counts too, but only once the first turn is over and all its replies went
 * (while it runs, or when its question never reached them, the flow it opened is no question they have seen).
 */
function stashMovedOn(store: Store, state: UserState, prev: NonNullable<UserState['textSeen']>): boolean {
  const since = prev.at;
  for (let i = state.outbox.length - 1; i >= 0; i -= 1) {
    const m = state.outbox[i];
    if (m.at < since) break;
    if (!reachedThem(store, m)) continue;
    if (prev.doneAt && m.at > prev.doneAt) return true;
    if (m.kind === 'question' || m.asks || asksSomething(m.text)) return true;
  }
  if (!prev.doneAt || (prev.unsent?.length ?? 0) > 0) return false;
  if (state.flow?.at && state.flow.at >= since) return true;
  return state.questions.some((q) => q.status === 'asked' && !!q.askedAt && q.askedAt >= since);
}

/**
 * Could the person have read this message? Accepted by the provider (or the simulator), or an older save with no delivery recorded. Not:
 * still being sent, queued, held, held back as a duplicate, or not taken (refused, failed, no window, not trusted, stopped).
 */
function reachedThem(store: Store, m: UserState['outbox'][number]): boolean {
  if (sendingNow(store, m.id)) return false;
  return !m.delivery || m.delivery.ok === true;
}

export type DedupeResult =
  /** The same text, answered: nothing to do, or (`resend`) re-send its undelivered replies, then call finishedResend. */
  | { duplicate: true; resend?: ResendClaim }
  | { duplicate: false; token: string }
  /** The same text is still being answered: settleClaim waits for it and decides from what became of it. */
  | { duplicate: 'wait'; first: Promise<TurnOutcome>; waitedOn: string; run: Running };

export type SettledClaim = { duplicate: true; resend?: ResendClaim } | { duplicate: false; token: string };

export interface ClaimInput {
  store: Store; userId: string; text: string; channel: string; media?: readonly InboundMedia[];
  /** The provider id of the message this text is an inline reply to (part of the fingerprint). */
  replyTo?: string;
  now: Date; log?: (line: string) => void;
}

/**
 * Called once per inbound text from a known person, synchronously and before any await (so two arrivals at once cannot both pass), in
 * arrival order: everything it reads is as it was when the text ARRIVED. Decides:
 *  - not the same as the person's text just before (or never a duplicate, or Stash moved on since): a new claim, run it;
 *  - the same, and that text is still being answered here: 'wait' (settleClaim decides from that turn's outcome);
 *  - the same, its turn kept its changes, and the copy came within DUPLICATE_TEXT_WINDOW_MS of it: a duplicate (with `resend` when that
 *    turn's replies did not go: they are re-sent once instead of running the turn again);
 *  - anything else (that turn was rolled back, so the claim was cleared; or the window has passed): a new claim, run it.
 * A duplicate changes nothing but the counter (and takes the undelivered replies). A new claim becomes the person's last text seen (saved)
 * and is marked as running until `finishedText(token, outcome)` is called.
 */
export function claimText(o: ClaimInput): DedupeResult {
  const state = o.store.get(o.userId);
  const fp = textFingerprint(o.text, o.media ?? [], o.channel, o.replyTo ?? '');
  const prev = state?.textSeen;
  if (state && prev && prev.fp === fp && !neverDuplicate(state, o.text) && !stashMovedOn(o.store, state, prev)) {
    const run = runningOf(o.store).get(prev.token);
    if (run) return { duplicate: 'wait', first: run.done, waitedOn: prev.token, run };
    const age = o.now.getTime() - Date.parse(prev.at);
    if (prev.doneAt && Number.isFinite(age) && age >= 0 && age <= DUPLICATE_TEXT_WINDOW_MS) {
      return dropped(o, prev.token, `${Math.round(age / 1000)}s after the first`);
    }
  }
  return claimNew(o, fp, state);
}

function dropped(o: ClaimInput, token: string, why: string): { duplicate: true; resend?: ResendClaim } {
  countOp('duplicateTexts');
  const resend = takeUnsent(o.store, o.userId, token);
  o.log?.(`inbound duplicate text dropped for ${maskUserId(o.userId)} (${why})${resend ? `; re-sending ${resend.ids.length} undelivered repl${resend.ids.length === 1 ? 'y' : 'ies'}` : ''}`);
  return resend ? { duplicate: true, resend } : { duplicate: true };
}

function claimNew(o: ClaimInput, fp: string, state: UserState | undefined): { duplicate: false; token: string; run: Running } {
  const token = randomBytes(6).toString('hex');
  if (state) {
    state.textSeen = { fp, at: o.now.toISOString(), token };
    o.store.put(state);
  }
  const run = newRunning();
  runningOf(o.store).set(token, run);
  return { duplicate: false, token, run };
}

/**
 * Waits out a 'wait' and decides from what became of the turn waited on (review N2), never from the person's current last text (a
 * different text may have come in meanwhile, and it says nothing about this copy):
 *  - that turn KEPT its changes: this copy is its duplicate, whatever came since and however long it took (it arrived while the first was
 *    being answered, so it is a re-send of it); its undelivered replies, if any, are re-sent once;
 *  - that turn was rolled back (or never ran): this copy runs as a new text. If another copy that waited on the same turn already took its
 *    place, this one waits on THAT one instead (A fails, A, A: one row). ORDER: it runs when the failed turn ends, after any other text that
 *    came in meanwhile and is already queued (A fails, A, B: B then A). Keeping arrival order would need every later text to wait at the
 *    door on this one's decision; the case needs a turn that threw, a double tap and a third text within seconds, and both are logged once.
 */
export async function settleClaim(o: ClaimInput, c: DedupeResult): Promise<SettledClaim> {
  while (c.duplicate === 'wait') {
    const waitedOn = c.waitedOn;
    const run = c.run;
    const outcome = await c.first;
    if (outcome.kept) return dropped(o, waitedOn, 'the same text was being answered when it came');
    if (run.next) { c = { duplicate: 'wait', first: run.next.run.done, waitedOn: run.next.token, run: run.next.run }; continue; }
    const fp = textFingerprint(o.text, o.media ?? [], o.channel, o.replyTo ?? '');
    const state = o.store.get(o.userId);
    // (This copy becomes the person's last text seen only if nothing newer came in meanwhile: textSeen is always the text just before.)
    const latest = state?.textSeen && state.textSeen.token !== waitedOn ? undefined : state;
    const fresh = claimNew(o, fp, latest);
    run.next = { token: fresh.token, run: fresh.run };
    return { duplicate: false, token: fresh.token };
  }
  return c.duplicate === false ? { duplicate: false, token: c.token } : c;
}

/** claimText, then settleClaim. Never 'wait'. */
export function claimTextSettled(o: ClaimInput): Promise<SettledClaim> {
  return settleClaim(o, claimText(o));
}

/**
 * The turn for a claimed text is over. Kept (`true`, or `{ kept: true }`): its finish time is saved, so the same text moments later is a
 * duplicate; its undelivered replies (`unsent`) are kept for that duplicate to re-send. Not kept (`false`: rolled back, or it never reached
 * a turn): the claim is cleared, so the same text sent again runs. Only the first call for a token counts.
 */
export function finishedText(store: Store, userId: string, token: string, now: Date, outcome: boolean | TurnOutcome): void {
  const o: TurnOutcome = typeof outcome === 'boolean' ? { kept: outcome } : outcome;
  const run = runningOf(store).get(token);
  if (!run) return;
  runningOf(store).delete(token);
  const unsent = o.kept && o.unsent?.length ? [...o.unsent] : undefined;
  if (unsent) {
    let m = unsentMem.get(store);
    if (!m) { m = new Map(); unsentMem.set(store, m); }
    m.set(userId, { token, ids: unsent });
  }
  const state = store.get(userId);
  if (state && state.textSeen?.token === token) {
    if (o.kept) state.textSeen = { ...state.textSeen, doneAt: now.toISOString(), ...(unsent ? { unsent } : {}) };
    else delete state.textSeen;
    store.put(state);
  }
  run.resolve({ kept: o.kept, ...(unsent ? { unsent } : {}) });
}

/**
 * The re-send of a turn's undelivered replies is over (sent or not: once is all they get). The text counts as answered from now: its
 * finish time moves to now, so the re-sent replies are not "something Stash sent since" for a further copy; copies that waited are dropped.
 */
export function finishedResend(store: Store, userId: string, token: string, now: Date): void {
  const run = runningOf(store).get(token);
  if (!run) return; // (only the first call counts)
  runningOf(store).delete(token);
  const state = store.get(userId);
  if (state && state.textSeen?.token === token) {
    state.textSeen = { ...state.textSeen, doneAt: now.toISOString() };
    store.put(state);
  }
  run.resolve({ kept: true });
}

/** Tests only: forget what is running for a store (a "restart" without a new store object). */
export function forgetRunning(store: Store): void {
  for (const r of running.get(store)?.values() ?? []) r.resolve({ kept: false }); // (nothing waits forever on a turn the "old process" lost)
  running.delete(store);
  unsentMem.delete(store);
}
