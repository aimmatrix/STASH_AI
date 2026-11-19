// Transport quality push (part A): the same text from the same person twice in quick succession is answered once.
//
// The replay guard (replayGuard.ts) drops a provider's own retry (the same webhook or message id). This catches what it cannot: the same
// words sent again with a NEW message id (a double tap, iMessage's "Send again" after "Not Delivered", a WhatsApp resend, a phone that
// posts twice). Such a copy gets no turn and no reply; it is counted (opsCounters duplicateTexts) and one operator line names the masked
// user id only (never the words).
//
// THE RULE (third fix round: the earlier re-send machinery is gone). A text is a COPY when its fingerprint (normalised words, attachment
// URLs, inline-reply target, app) equals the person's immediately preceding text. A copy is DROPPED when all of these hold, else it runs
// as a new text:
//  1. the first text's turn KEPT its changes (it ran and did not throw / roll back). Whether its replies were delivered does not matter;
//  2. the copy came within DUPLICATE_TEXT_WINDOW_MS of the first text arriving, OR while the first turn was still running: then it waits
//     for that turn and is decided by rule 1 (and 5) on that turn's outcome, and by rules 3-4 as they stood WHEN THE COPY ARRIVED;
//  3. no message from Stash that ASKS something (kind 'question', an `asks` tag, or brain/setupAnswer.ts asksSomething) had been
//     DELIVERED, and been there at least QUESTION_READ_MS, between the first text arriving and the copy arriving. Delivered = its stored delivery says the provider accepted it
//     (`delivery.ok === true`: an iMessage/WhatsApp send the provider took, or the simulator). Being sent (no delivery yet), queued, held,
//     refused, failed, timed out, not sent for any reason: not delivered (the person had not seen it). A statement in between never counts;
//  4. the copy is not a text that always runs (neverDuplicate: STOP, START, HELP, DELETE, anything isOptOutInput takes, crisis, NOT ME);
//  5. the first turn did not end by telling the person to try again: any line in TRY_AGAIN_LINES recorded since the first text arrived
//     (in the turn, or after it, like a shop search that fails in the background) makes the first text NOT answered.
//  6. (rehearsal fix, 19 Nov) a copy that came AFTER the first turn ended is dropped only while the person has not yet seen an answer:
//     no message from Stash delivered since the first text and there at least QUESTION_READ_MS. Before this rule an "undo" typed again
//     19 s after its reply was silently dropped. A copy that came WHILE the first turn ran still waits and is dropped (rule 2).
//
// CONSEQUENCES, plainly:
//  (i)   if Stash's reply to the first text failed to send, a copy within 30 s is still dropped and the person sees nothing more; after
//        30 s the same text runs again like any new text. Once a reply HAS reached them (3 s or more before the copy), the copy runs. Nothing is ever logged twice inside the window. Nothing is ever re-sent.
//  (ii)  a text merged into another message (words + a held photo, a held split text + the photo after it) counts as kept when the merged
//        turn kept its changes (server/inbound.ts shares the merged turn's report), so a copy of it that waited is dropped.
//  (iii) ONE server process: `running` (texts mid-turn) lives in memory. With two processes a copy reaching the other one mid-turn would
//        not wait (it would see a record with no outcome and run). A restart forgets running turns: a text the old process never finished
//        has no outcome, so the same text again runs (server/lifecycle.ts recoverMissedReplies has told them to try again).
//
// WHERE IT LIVES: state.textSeen on the person's record: the fingerprint (a hash, never the words), when it arrived, its claim token, the
// id of Stash's last outbox message when it was claimed (`mark`: "since the first text" is read by position after it), and `kept` once its
// turn was answered. Each claim has its own random token; every release (finishedText) acts only on its own claim.
import { createHash, randomBytes } from 'node:crypto';
import type { InboundMedia, Store, UserState } from '../types';
import { asksSomething } from '../brain/setupAnswer';
import { isOptOutInput, isCommandText } from '../brain/stop';
import { crisisReply } from '../brain/crisisTurn';
import { isNotMeText } from '../lock/notMe';
import { normaliseText } from '../brain/rules';
import { countOp } from '../opsCounters';
import { maskUserId } from '../log';
import { TURN_FAILED } from '../copy/turn';
import { findFailed, findOff } from '../copy/find';
import { manageUnavailable } from '../copy/billing';
import { DORMANT_TRY_LATER, LOCK_UNAVAILABLE, PRIVATE_LOCKED_LATER } from '../copy/security';
import { COULD_NOT } from '../copy/sendMoney';
import { MEDIA_FAILED_LINE } from '../media/lines';

/** How long after the first text an identical one is still a duplicate, once the first was answered (double taps, "Send again"). */
export const DUPLICATE_TEXT_WINDOW_MS = 30_000;

/**
 * Rule 5: the fixed lines that tell the person to try again (or say nothing was done, just now). A turn that said one is NOT answered,
 * so the same text again runs. The one list: a new transient-failure line must be added here.
 */
export const TRY_AGAIN_LINES: ReadonlySet<string> = new Set([
  TURN_FAILED, findFailed(), findOff(), manageUnavailable(), LOCK_UNAVAILABLE, DORMANT_TRY_LATER, PRIVATE_LOCKED_LATER, COULD_NOT,
  MEDIA_FAILED_LINE,
]);
/** One of TRY_AGAIN_LINES, alone or with a notice after it on its own line (send money's COULD_NOT + a new-payee notice). */
const isTryAgain = (text: string): boolean => TRY_AGAIN_LINES.has(text) || TRY_AGAIN_LINES.has(text.split('\n')[0]);

/** The words as compared: lower case, one space, no trailing punctuation or spaces, Unicode-normalised. */
export function normaliseForDedupe(text: string): string {
  return String(text ?? '').normalize('NFKC').toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ').trim().replace(/[\s.!?,;:…]+$/u, '').trim();
}

/**
 * A short one-way fingerprint of the app, the normalised words, the attachment URLs (sorted) and the provider id of the message it is an
 * inline reply to (`replyTo`; '' for a plain text). An attachment named only by its place (the simulator's `simulator:1`) cannot be told
 * apart from another photo, so such a message is never a duplicate.
 */
export function textFingerprint(text: string, media: readonly InboundMedia[] = [], channel = '', replyTo = ''): string {
  if (media.some((m) => !/^https?:\/\//i.test(m.url))) return `unique:${randomBytes(9).toString('hex')}`;
  const urls = media.map((m) => m.url).sort().join('\n');
  return createHash('sha256').update(`${channel}\u0000${normaliseForDedupe(text)}\u0000${urls}\u0000${replyTo}`).digest('hex').slice(0, 24);
}

/** Rule 4: never a duplicate, whatever came before (each of their handlers copes with a repeat). */
export function neverDuplicate(state: UserState, text: string): boolean {
  return isCommandText(text) || isOptOutInput(state, text) || crisisReply(state, text) !== null || isNotMeText(normaliseText(text));
}

/**
 * The messages Stash recorded after the outbox message `mark` (the last one when the claim was made; by position, not time: a copy that
 * waited and runs in a failed turn's place must not see that turn's TURN_FAILED as its own). No mark, or one trimmed away: all of them.
 */
function sentSince(state: UserState, mark: string | undefined): UserState['outbox'] {
  const i = mark ? state.outbox.findIndex((m) => m.id === mark) : -1;
  return state.outbox.slice(i + 1);
}
const lastOut = (state: UserState | undefined): string | undefined => state?.outbox.at(-1)?.id;

/**
 * A question counts only once the person has had time to read it. "Delivered" is the provider accepting the send, which can be a few
 * hundred milliseconds after a fast turn: a double tap whose second copy lands just after that would otherwise be read as the answer to
 * a question that had only just left (final review: the "1", "1" set-up case when the first turn is quick, and "coffee 3", "coffee 3"
 * getting its yes/no question twice). Nobody reads a question and types the same words again in under this.
 */
export const QUESTION_READ_MS = 3_000;

/** Rule 3: a message that asks something, delivered (provider accepted) since `mark`, and recorded at least QUESTION_READ_MS before `now`. */
const askedSince = (state: UserState, mark: string | undefined, now: Date): boolean =>
  sentSince(state, mark).some((m) => m.delivery?.ok === true && now.getTime() - Date.parse(m.at) >= QUESTION_READ_MS
    && (m.kind === 'question' || !!m.asks || asksSomething(m.text)));

/**
 * Rule 6 (rehearsal fix, 19 Nov): the person had SEEN the whole answer before the copy came: Stash sent at least one message since `mark`,
 * every one of them was delivered (the provider accepted it), and the newest was recorded at least QUESTION_READ_MS before `now`. Then
 * the same words again are typed on purpose ("undo", then "undo" once more; "yes", "no", "never mind" sent again after the reply) and run
 * as a new text. A true double delivery never gets here: the provider's own retry carries the same message id (replayGuard.ts drops it at
 * the door), and a double tap or a phone posting twice lands while the first turn is still running (it waits and is dropped) or within
 * moments of its reply leaving (not yet read: dropped). A reply that failed, was refused or is still going counts as not seen, so a
 * resend after a missing answer is still dropped inside the window (consequence i).
 */
const answerSeenSince = (state: UserState, mark: string | undefined, now: Date): boolean => {
  const since = sentSince(state, mark);
  if (since.length === 0 || since.some((m) => m.delivery?.ok !== true)) return false;
  return now.getTime() - Math.max(...since.map((m) => Date.parse(m.at))) >= QUESTION_READ_MS;
};

/** Rule 5: a try-again line recorded since `mark` (whatever became of its delivery). */
const triedAgainSince = (state: UserState, mark: string | undefined): boolean => sentSince(state, mark).some((m) => isTryAgain(m.text));

/**
 * Texts whose turn is running in this process, by claim token (per store). `done` resolves with ANSWERED (kept, and no try-again line).
 * `next`: that turn was not answered and the first copy waiting on it runs in its place; later copies wait on THAT one.
 */
interface Running { mark: string | undefined; done: Promise<boolean>; resolve: (answered: boolean) => void; next?: { token: string; run: Running } }
const running = new WeakMap<Store, Map<string, Running>>();
function runningOf(store: Store): Map<string, Running> {
  let s = running.get(store);
  if (!s) { s = new Map(); running.set(store, s); }
  return s;
}

export interface ClaimInput {
  store: Store; userId: string; text: string; channel: string; media?: readonly InboundMedia[];
  /** The provider id of the message this text is an inline reply to (part of the fingerprint). */
  replyTo?: string;
  now: Date; log?: (line: string) => void;
}

/**
 * Called once per inbound text from a known person, synchronously and before any await, in arrival order. Returns this text's claim token
 * (run it now, then call finishedText), null (a duplicate: drop it), or a promise for one of those (the same text is still being answered:
 * it waits for that turn's outcome).
 */
export function claimText(o: ClaimInput): string | null | Promise<string | null> {
  const state = o.store.get(o.userId);
  const fp = textFingerprint(o.text, o.media ?? [], o.channel, o.replyTo ?? '');
  const prev = state?.textSeen;
  if (state && prev && prev.fp === fp && !neverDuplicate(state, o.text) && !askedSince(state, prev.mark, o.now) && !triedAgainSince(state, prev.mark)) {
    const run = runningOf(o.store).get(prev.token);
    if (run) return waitFor(o, fp, prev.token, run);
    const age = o.now.getTime() - Date.parse(prev.at);
    if (prev.kept && age >= 0 && age <= DUPLICATE_TEXT_WINDOW_MS && !answerSeenSince(state, prev.mark, o.now)) {
      return dropped(o, `${Math.round(age / 1000)}s after the first`);
    }
  }
  return claimNew(o.store, fp, o.now, state).token;
}

function dropped(o: ClaimInput, why: string): null {
  countOp('duplicateTexts');
  o.log?.(`inbound duplicate text dropped for ${maskUserId(o.userId)} (${why})`);
  return null;
}

/** A new claim (its own random token), marked running; `state`: also made the person's last text seen (saved). */
function claimNew(store: Store, fp: string, now: Date, state: UserState | undefined, userId?: string): { token: string; run: Running } {
  const token = randomBytes(6).toString('hex');
  const mark = lastOut(state ?? (userId ? store.get(userId) : undefined));
  if (state) { state.textSeen = { fp, at: now.toISOString(), token, ...(mark ? { mark } : {}) }; store.put(state); }
  let resolve: (answered: boolean) => void = () => {};
  const done = new Promise<boolean>((r) => { resolve = r; });
  const run: Running = { mark, done, resolve };
  runningOf(store).set(token, run);
  return { token, run };
}

/**
 * A copy that came while the first turn was running: dropped if that turn was answered, whatever came since. Otherwise it runs as a new
 * text (once the turn it waited on has ended); if another copy already took that turn's place, it waits on THAT one (A fails, A, A: one
 * row). It becomes the person's last text only if no newer text came meanwhile.
 */
async function waitFor(o: ClaimInput, fp: string, token: string, run: Running): Promise<string | null> {
  for (;;) {
    if (await run.done) return dropped(o, 'the same text was being answered when it came');
    if (!run.next) break;
    ({ token, run } = run.next);
  }
  const state = o.store.get(o.userId);
  const fresh = claimNew(o.store, fp, o.now, state && (!state.textSeen || state.textSeen.token === token) ? state : undefined, o.userId);
  run.next = fresh;
  return fresh.token;
}

/**
 * The turn for claim `token` is over: `kept` when it ran and did not throw or roll back. Answered (kept, and no try-again line since the
 * text arrived) marks the record `kept`; otherwise the record is cleared, so the same text again runs. Only the first call for a token
 * acts, and only on the record when it is still this claim's.
 */
export function finishedText(store: Store, userId: string, token: string, kept: boolean): void {
  const run = runningOf(store).get(token);
  if (!run) return;
  runningOf(store).delete(token);
  const state = store.get(userId);
  const answered = kept && !(state && triedAgainSince(state, run.mark));
  if (state && state.textSeen?.token === token) {
    if (answered) state.textSeen = { ...state.textSeen, kept: true };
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
