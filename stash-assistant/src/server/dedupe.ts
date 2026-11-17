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
// text is compared: "yes", "coffee £3", "yes" is three turns.
//
// GOVERNING RULE (review of the transport push): when in doubt a text is NOT a duplicate. A doubled reply is a nuisance; a dropped text is
// a lost spend, a lost answer or a STOP that did not take. So the second text is dropped only when ALL of these hold:
//  - it is not an opt-out or safety text (STOP, START, DELETE, anything brain/stop.ts isOptOutInput takes, a crisis text, NOT ME): those
//    are never duplicates;
//  - the first one was ANSWERED: its turn finished without failing AND at least one message it sent went (accepted by the provider, or on
//    its way), or it was a turn that legitimately says nothing (finishedText `answered`, decided by server/inbound.ts). A turn that failed
//    ("Something went wrong… try again"), or whose every reply was refused or timed out, clears the claim, so the re-send runs;
//  - Stash has sent nothing since the first text arrived that asks or needs an answer (a question, a menu, a flow step, a set-up
//    question), and nothing at all once the first was answered (a nudge in between changes what the same words mean). Whatever the
//    words are: "Jay" to "Who did you split with?" then "Jay" to "And who paid?" is two answers;
//  - while the first is still being answered (in this process) the second WAITS for it (claimText 'wait'): dropped if the first is then
//    answered, run if it is not. Once the first was answered, within DUPLICATE_TEXT_WINDOW_MS of the first arriving.
//
// WHERE IT LIVES: state.textSeen on the person's record (a hash, never the words), so a restart still knows it. What does not survive a
// restart is "still being answered": a turn the old process never finished has no doneAt, so the same text sent again after a restart is
// answered (server/lifecycle.ts recoverMissedReplies has told them to try again).
import { createHash, randomBytes } from 'node:crypto';
import type { InboundMedia, Store, UserState } from '../types';
import { asksSomething } from '../brain/setupAnswer';
import { isOptOutInput, isCommandText } from '../brain/stop';
import { crisisReply } from '../brain/crisisTurn';
import { isNotMeText } from '../lock/notMe';
import { normaliseText } from '../brain/rules';
import { countOp } from '../opsCounters';
import { maskUserId } from '../log';

/**
 * How long after the first text an identical one is still a duplicate, once the first was answered. 30 seconds: provider re-posts and
 * human double-sends ("Send again", a second tap while the first shows "Sending…", a re-send because no reply showed yet) land within a few
 * seconds to ~20 s; someone asking the same thing again on purpose has read the answer first, which takes longer. While the first is still
 * being answered, an identical text waits for it however long the turn takes (and is dropped only if that turn is answered).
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

/** Texts whose turn is running in this process (per store), each with the promise its finish resolves. Not persisted: a restart forgets them on purpose. */
interface Running { done: Promise<boolean>; resolve: (answered: boolean) => void }
const running = new WeakMap<Store, Map<string, Running>>();
function runningOf(store: Store): Map<string, Running> {
  let s = running.get(store);
  if (!s) { s = new Map(); running.set(store, s); }
  return s;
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
 * Has Stash sent anything since the first text that makes the same words a new message? Anything that asks or needs an answer (a question,
 * a menu, a flow step, a tagged question) since the first text ARRIVED (its own turn's included: "Jay" then "And who paid?" then "Jay"),
 * and anything at all once its turn was over (`doneAt`: a nudge or any other message in between). A flow or set-up question opened since
 * counts too. Chosen over "anything at all since it arrived", which would let every double tap through (the first's own plain reply is
 * always since), and over "a question since" alone, which would drop a repeat sent in answer to a proactive statement.
 */
function stashMovedOn(state: UserState, prev: NonNullable<UserState['textSeen']>): boolean {
  const since = prev.at;
  for (let i = state.outbox.length - 1; i >= 0; i -= 1) {
    const m = state.outbox[i];
    if (m.at < since) break;
    if (m.delivery?.status === 'duplicate') continue;
    if (prev.doneAt && m.at > prev.doneAt) return true;
    if (m.kind === 'question' || m.asks || asksSomething(m.text)) return true;
  }
  if (state.flow?.at && state.flow.at >= since) return true;
  return state.questions.some((q) => q.status === 'asked' && !!q.askedAt && q.askedAt >= since);
}

export type DedupeResult =
  | { duplicate: true }
  | { duplicate: false; token: string }
  /** The same text is still being answered: wait for `first` (true: it was answered), then call claimText again with `waitedOn`. */
  | { duplicate: 'wait'; first: Promise<boolean>; waitedOn: string };

export interface ClaimInput {
  store: Store; userId: string; text: string; channel: string; media?: readonly InboundMedia[];
  /** The provider id of the message this text is an inline reply to (part of the fingerprint). */
  replyTo?: string;
  now: Date; log?: (line: string) => void;
  /** Set on the second call after a 'wait': the token waited on. If that text was answered, this one is its duplicate (any age). */
  waitedOn?: string;
}

/**
 * Called once per inbound text from a known person, synchronously and before any await (so two arrivals at once cannot both pass), in
 * arrival order. A duplicate changes nothing but the counter. 'wait': the same text is still being answered; the caller waits for it and
 * asks again (claimTextSettled does both). Anything else becomes the person's last text seen (saved) and is marked as running until
 * `finishedText(token, answered)` is called.
 */
export function claimText(o: ClaimInput): DedupeResult {
  const state = o.store.get(o.userId);
  const fp = textFingerprint(o.text, o.media ?? [], o.channel, o.replyTo ?? '');
  const prev = state?.textSeen;
  if (state && prev && prev.fp === fp && !neverDuplicate(state, o.text) && !stashMovedOn(state, prev)) {
    const run = runningOf(o.store).get(prev.token);
    if (run) return { duplicate: 'wait', first: run.done, waitedOn: prev.token };
    const age = o.now.getTime() - Date.parse(prev.at);
    const waited = o.waitedOn === prev.token;
    const recentlyDone = !!prev.doneAt && (waited || (Number.isFinite(age) && age >= 0 && age <= DUPLICATE_TEXT_WINDOW_MS));
    if (recentlyDone) {
      countOp('duplicateTexts');
      o.log?.(`inbound duplicate text dropped for ${maskUserId(o.userId)} (${waited ? 'the same text was being answered when it came' : `${Math.round(age / 1000)}s after the first`})`);
      return { duplicate: true };
    }
  }
  const token = randomBytes(6).toString('hex');
  if (state) {
    state.textSeen = { fp, at: o.now.toISOString(), token };
    o.store.put(state);
  }
  let resolve: (answered: boolean) => void = () => {};
  const done = new Promise<boolean>((r) => { resolve = r; });
  runningOf(o.store).set(token, { done, resolve });
  return { duplicate: false, token };
}

/** claimText, waiting out a 'wait' (the same text still being answered) and asking again. Never 'wait'. */
export async function claimTextSettled(o: ClaimInput): Promise<{ duplicate: true } | { duplicate: false; token: string }> {
  let c = claimText(o);
  while (c.duplicate === 'wait') {
    await c.first;
    c = claimText({ ...o, waitedOn: c.waitedOn });
  }
  return c;
}

/**
 * The turn for a claimed text is over. `answered`: it finished without failing and a reply it sent went (or it legitimately said
 * nothing): its finish time is saved, so the same text moments later is a duplicate. Not answered (failed, every reply refused or lost,
 * the text never reached a turn): the claim is cleared, so the same text sent again runs. Only the first call for a token counts.
 */
export function finishedText(store: Store, userId: string, token: string, now: Date, answered: boolean): void {
  const run = runningOf(store).get(token);
  if (!run) return;
  runningOf(store).delete(token);
  const state = store.get(userId);
  if (state && state.textSeen?.token === token) {
    if (answered) state.textSeen = { ...state.textSeen, doneAt: now.toISOString() };
    else delete state.textSeen;
    store.put(state);
  }
  run.resolve(answered);
}

/** Tests only: forget what is running for a store (a "restart" without a new store object). */
export function forgetRunning(store: Store): void {
  for (const r of running.get(store)?.values() ?? []) r.resolve(false); // (nothing waits forever on a turn the "old process" lost)
  running.delete(store);
}
