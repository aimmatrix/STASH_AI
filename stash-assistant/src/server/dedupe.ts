// Transport quality push (part A): the same text from the same person twice in quick succession is answered once.
//
// The replay guard (replayGuard.ts) drops a provider's own retry (the same webhook or message id). This catches what it cannot: the same
// words sent again with a NEW message id (a double tap, iMessage's "Send again" after "Not Delivered", a WhatsApp resend, a phone that
// posts twice). Such a second text gets no turn, no reply, and nothing is logged twice; it is counted (opsCounters duplicateTexts) and one
// operator line names the masked user id only (never the words).
//
// WHAT COUNTS AS THE SAME TEXT: the person's text right before it (arrival order, at the door) has the same fingerprint: the words after
// lower-casing, joining spaces and dropping trailing punctuation, plus the exact set of attachment URLs. A photo sent twice comes with two
// different provider URLs, so it is never a duplicate here: the existing same-receipt handling (brain/receiptTurn.ts) still answers it.
// Only the immediately preceding text is compared: "yes", "coffee £3", "yes" is three turns.
//
// WHEN: while the first is still waiting or being answered (in this process), or within DUPLICATE_TEXT_WINDOW_MS of the first arriving once
// it was answered. One exception, so a real answer is never swallowed: a short answer ("yes", "1", "skip", "£40") is NOT a duplicate once
// Stash has asked something since the first arrived (the second "yes" answers the new question).
//
// WHERE IT LIVES: state.textSeen on the person's record (a hash, never the words), so a restart still knows it. What does not survive a
// restart is "still being answered": a turn the old process never finished has no doneAt, so the same text sent again after a restart is
// answered (server/lifecycle.ts recoverMissedReplies has told them to try again).
import { createHash, randomBytes } from 'node:crypto';
import type { InboundMedia, Store, UserState } from '../types';
import { asksSomething, bareReply, plainYesNo } from '../brain/setupAnswer';
import { countOp } from '../opsCounters';
import { maskUserId } from '../log';

/**
 * How long after the first text an identical one is still a duplicate, once the first was answered. 30 seconds: provider re-posts and
 * human double-sends ("Send again", a second tap while the first shows "Sending…", a re-send because no reply showed yet) land within a few
 * seconds to ~20 s; someone asking the same thing again on purpose has read the answer first, which takes longer. While the first is still
 * being answered, any identical text is a duplicate however long the turn takes.
 */
export const DUPLICATE_TEXT_WINDOW_MS = 30_000;

/** The words as compared: lower case, one space, no trailing punctuation or spaces, Unicode-normalised. */
export function normaliseForDedupe(text: string): string {
  return String(text ?? '').normalize('NFKC').toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ').trim().replace(/[\s.!?,;:…]+$/u, '').trim();
}

/**
 * A short one-way fingerprint of the app it came on, the normalised words and the attachment URLs (sorted). The words are never stored.
 * The same words on the other app are a different text (never swallowed). An attachment named only by its place (the simulator's
 * `simulator:1`, the same for every photo) cannot be told apart from another photo, so such a message is never a duplicate.
 */
export function textFingerprint(text: string, media: readonly InboundMedia[] = [], channel = ''): string {
  if (media.some((m) => !/^https?:\/\//i.test(m.url))) return `unique:${randomBytes(9).toString('hex')}`;
  const urls = media.map((m) => m.url).sort().join('\n');
  return createHash('sha256').update(`${channel}\u0000${normaliseForDedupe(text)}\u0000${urls}`).digest('hex').slice(0, 24);
}

/** Tokens of texts whose turn is running in this process (per store). Not persisted: a restart forgets them on purpose. */
const running = new WeakMap<Store, Set<string>>();
function runningOf(store: Store): Set<string> {
  let s = running.get(store);
  if (!s) { s = new Set(); running.set(store, s); }
  return s;
}

/** A short answer that could answer a NEW question as well as the old one. */
function answerShaped(text: string): boolean {
  return bareReply(text) || plainYesNo(text) || /^(?:skip|next|pass|later|not now|none|neither|both|all of them|the (?:first|second|third|last) one)$/i.test(normaliseForDedupe(text));
}

/** Has Stash asked something since `sinceIso`? (A question it sent after the first text arrived.) */
function askedSince(state: UserState, sinceIso: string): boolean {
  for (let i = state.outbox.length - 1; i >= 0; i -= 1) {
    const m = state.outbox[i];
    if (m.at < sinceIso) break;
    if (m.delivery?.status === 'duplicate') continue;
    if (asksSomething(m.text)) return true;
  }
  return false;
}

export type DedupeResult = { duplicate: true } | { duplicate: false; token: string };

/**
 * Called once per inbound text from a known person, synchronously and before any await (so two arrivals at once cannot both pass), in
 * arrival order. A duplicate changes nothing but the counter. Anything else becomes the person's last text seen (saved) and is marked as
 * running until `finished(token)` is called.
 */
export function claimText(o: { store: Store; userId: string; text: string; channel: string; media?: readonly InboundMedia[]; now: Date; log?: (line: string) => void }): DedupeResult {
  const state = o.store.get(o.userId);
  const fp = textFingerprint(o.text, o.media ?? [], o.channel);
  const prev = state?.textSeen;
  if (state && prev && prev.fp === fp) {
    const inFlight = runningOf(o.store).has(prev.token);
    const age = o.now.getTime() - Date.parse(prev.at);
    const recentlyDone = !!prev.doneAt && Number.isFinite(age) && age >= 0 && age <= DUPLICATE_TEXT_WINDOW_MS;
    if ((inFlight || recentlyDone) && !(answerShaped(o.text) && askedSince(state, prev.at))) {
      countOp('duplicateTexts');
      o.log?.(`inbound duplicate text dropped for ${maskUserId(o.userId)} (${inFlight ? 'first still being answered' : `${Math.round(age / 1000)}s after the first`})`);
      return { duplicate: true };
    }
  }
  const token = randomBytes(6).toString('hex');
  if (state) {
    state.textSeen = { fp, at: o.now.toISOString(), token };
    o.store.put(state);
  }
  runningOf(o.store).add(token);
  return { duplicate: false, token };
}

/** The turn for a claimed text is over (answered, failed or dropped): it is no longer running, and its finish time is saved. */
export function finishedText(store: Store, userId: string, token: string, now: Date): void {
  runningOf(store).delete(token);
  const state = store.get(userId);
  if (!state || state.textSeen?.token !== token || state.textSeen.doneAt) return;
  state.textSeen = { ...state.textSeen, doneAt: now.toISOString() };
  store.put(state);
}

/** Tests only: forget what is running for a store (a "restart" without a new store object). */
export function forgetRunning(store: Store): void {
  running.delete(store);
}
