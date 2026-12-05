// Records messages in the user's thread and tells listeners (SSE) about them.
// Written by the orchestrator so brain tests and the real sender share it.
import { track } from '../analytics';
import { inboundTextToKeep } from '../brain/secretTurn';
import { stripEmoji } from '../copy/format';
import { unprotect, wordsOut } from '../brain/theirWords';
import type { Clock, InboundMessage, OutboundKind, OutboundMessage, SendOptions, Store, ThreadMask, UserState } from '../types';
import { firstAppOf, secondAppNoticeOn } from './trust';

let seq = 0;
function nextId(prefix: string, clock: Clock): string {
  seq = (seq + 1) % 1_000_000;
  return `${prefix}_${clock.now().getTime().toString(36)}_${seq.toString(36)}`;
}

/** Mark the message the provider knows as `providerId` as not delivered. True when one was found. */
export function recordFailureByProviderId(store: Store, providerId: string, error: string): boolean {
  for (const state of store.list()) {
    const m = state.outbox.find((x) => x.delivery?.providerId === providerId);
    if (!m || !m.delivery) continue;
    m.delivery = { ...m.delivery, ok: false, error };
    store.put(state);
    return true;
  }
  return false;
}

/**
 * Run 8 (task 17.2, owner question 149): words that go to the person but must never be kept in their thread (the payee read-back with
 * the account name, "A KHAN, account ending 4821"). The sender passes them WITH the message (SendOptions.threadMask); the message is
 * written to the outbox (and so to disk, and to the thread a model may read) with `kept` in place of `full` FROM THE START, while the
 * person (and the simulator stream) get the full words. No mask, and the message is recorded exactly as before.
 * Hardening round 6 X item 8 (review DAT-11): this was one slot per person, set before a send and cleared after it, so two sends in
 * flight for one person could clear each other's mask and a holder's name could be kept unmasked. Now the mask is the message's own.
 */
function threadText(text: string, mask: ThreadMask | undefined, clean: (s: string) => string = (s) => s): string {
  if (!mask || !mask.full || mask.full === mask.kept) return text;
  // (`clean`: the same change the sent text had ("no emojis" strips them), made to `full` and `kept` too, so a read-back with an emoji
  // in it is still found and masked in the thread.)
  const full = clean(mask.full);
  if (!full || !text.includes(full)) return text;
  return text.split(full).join(clean(mask.kept));
}

/**
 * Append an outbound message (virtual time) to the user's outbox and emit it. The returned message holds what is SENT; the outbox holds
 * the thread's form (the same words, except a masked read-back: see maskInThread). The simulator stream mirrors what is sent.
 */
export function recordOutbound(store: Store, clock: Clock, userId: string, kind: OutboundKind, text: string, mask?: ThreadMask): OutboundMessage {
  const state = store.require(userId);
  // Review fix 1 (finding 8d): "no emojis" (brain/replyStyle.ts) applies to EVERY message Stash sends them, proactive ones (scheduler,
  // nudges) as much as replies: this is the one place they all pass. Not the answer to STOP/START/HELP/DELETE ('optout', fixed legal
  // text), and never a WhatsApp template (its body is the approved one; only this thread copy is styled). Nothing else is changed.
  const noEmoji = state.replyStyle?.emoji === false && kind !== 'optout';
  if (noEmoji) text = stripEmoji(text);
  // (Their words: the copy marks the few words that must go exactly as written, brain/theirWords.ts protect; the thread never has the marks.)
  const marked = text;
  text = unprotect(text);
  const message: OutboundMessage = {
    id: nextId('out', clock), userId, kind, text: threadText(text, mask, noEmoji ? stripEmoji : undefined), at: clock.now().toISOString(),
    inMark: threadLength(state).inbox, // transport: what the person had sent by now (the sender's duplicate-reply check reads it)
  };
  state.outbox.push(message);
  trimThread(state);
  store.put(state);
  // Their words (brain/theirWords.ts, 21 Nov 2026): "call goals pots" changes Stash's own word in what is SENT, every message, here for
  // the same reason as the emoji. The thread keeps Stash's own words, so every check of "was this the message I asked with" still holds
  // (a model is told their words in CONTEXT replyStyle.theirWords). Never the STOP/HELP legal text.
  if (kind !== 'optout' && state.replyStyle?.words) text = wordsOut(marked, state.replyStyle.words);
  const sent = message.text === text ? message : { ...message, text };
  store.emit({ type: 'message', userId, message: sent });
  return sent;
}

/** Update a recorded message's delivery result. */
export function recordDelivery(store: Store, userId: string, messageId: string, delivery: OutboundMessage['delivery']): void {
  const state = store.require(userId);
  const m = state.outbox.find((x) => x.id === messageId);
  if (!m) return;
  m.delivery = delivery;
  store.put(state);
}

/**
 * Append an inbound message to the user's inbox and emit it. A real app's
 * message also stamps when they last texted on it, and makes it the app Stash
 * answers on (the last one they used wins).
 */
export function recordInbound(
  store: Store, clock: Clock, userId: string, text: string, channel: InboundMessage['channel'],
  /** Transport: the provider's id for the text, and the earlier message it is an inline reply to (server/inbound.ts). */
  extra: Pick<InboundMessage, 'providerId' | 'replyTo' | 'thread'> = {},
): InboundMessage {
  const state = store.require(userId);
  // Security audit (SECRET_GUARD_ENABLED=1 only; unset, `text` exactly): a secret typed in chat is never written or emitted, not even
  // once. What is kept is the placeholder (or, beside a spend, the masked text); the router still reads the message as it was sent.
  text = inboundTextToKeep(state, text);
  const message: InboundMessage = {
    id: nextId('in', clock), userId, text, at: clock.now().toISOString(), channel,
    ...(extra.providerId ? { providerId: extra.providerId } : {}), ...(extra.replyTo ? { replyTo: extra.replyTo } : {}),
    ...(extra.thread ? { thread: extra.thread } : {}),
  };
  // Security review, 5 Dec 2026 (SECOND_APP_NOTICE_ENABLED=1 only): read BEFORE the stamps below move. First text on this app, from a
  // number that has texted on the other one: the message says so, and brain/secondApp.ts tells the person on their first app.
  const other = secondAppNoticeOn() ? firstAppOf(state, channel) : null;
  if (other) message.secondApp = other;
  state.inbox.push(message);
  trimThread(state);
  if (channel === 'whatsapp') state.flags.lastInboundAt = message.at;
  if (channel === 'imessage') state.flags.lastIMessageAt = message.at;
  if (channel !== 'simulator') state.flags.channel = channel;
  store.put(state);
  track({ store, clock }, state, 'inbound_message'); // counted where it is recorded; the text is not part of the event
  store.emit({ type: 'inbound', userId, message });
  return message;
}

/** A SendFn for tests and the simulator-only mode: records, never leaves the process. */
export function createRecordingSender(store: Store, clock: Clock) {
  return async (userId: string, kind: OutboundKind, text: string, opts?: SendOptions): Promise<OutboundMessage> => {
    const m = recordOutbound(store, clock, userId, kind, text, opts?.threadMask);
    const kept = store.get(userId)?.outbox.find((x) => x.id === m.id);
    if (kept && kept !== m) kept.delivery = { channel: 'simulator', ok: true }; // a masked read-back: the thread's copy is a separate object
    m.delivery = { channel: 'simulator', ok: true };
    return m;
  };
}

// ---- hardening D10 (OPS-5): the thread is kept to its last THREAD_KEEP messages each way ------------------------------------------
//
// Every save writes the whole record, so a thread that grows for ever makes every save slower. What reads the thread, and why 200 is
// enough (checked 17 Nov):
//  - the model's context and "what was just said" (brain/context.ts) use the last few hours (THREAD_WINDOW_MS) and the last few turns;
//  - undo (brain/lastThing.ts) and the typing bubble (server/routes.ts) compare the conversation's LENGTH: threadLength() adds the dropped
//    count, so a trim never breaks them;
//  - questions and answers matched by message id (owe, split, topic, NOT ME, find results) are about the last few messages or minutes;
//  - dedupe of a provider's retries is server/replayGuard.ts, not the thread; a late delivery result for a dropped message is ignored;
//  - "my data" (brain/dataTurn.ts) and the export show what is kept, which is what is held.
// Never dropped: a sign-up message still waiting for the person to text ('held', 'sending'), and the newest weekly review (it marks which
// weeks are reviewed, brain/router.ts lastReviewAt).

/** How many messages each way a person's thread keeps. */
export const THREAD_KEEP = 200;

/** The conversation's length each way, counting the messages dropped by trimThread. */
export function threadLength(state: Pick<UserState, 'inbox' | 'outbox' | 'threadTrimmed'>): { inbox: number; outbox: number } {
  return { inbox: state.inbox.length + (state.threadTrimmed?.inbox ?? 0), outbox: state.outbox.length + (state.threadTrimmed?.outbox ?? 0) };
}

/** Drops the oldest messages beyond THREAD_KEEP each way (never a held sign-up message or the newest weekly review). */
export function trimThread(state: UserState, keep = THREAD_KEEP): void {
  if (state.inbox.length <= keep && state.outbox.length <= keep) return;
  const trimmed = state.threadTrimmed ?? { inbox: 0, outbox: 0 };
  if (state.inbox.length > keep) {
    const drop = state.inbox.length - keep;
    state.inbox.splice(0, drop);
    trimmed.inbox += drop;
  }
  if (state.outbox.length > keep) {
    let lastReview = -1;
    for (let i = state.outbox.length - 1; i >= 0; i -= 1) if (state.outbox[i].kind === 'weekly_review') { lastReview = i; break; }
    let excess = state.outbox.length - keep;
    const drop: number[] = [];
    for (let i = 0; i < state.outbox.length && excess > 0; i += 1) {
      const m = state.outbox[i];
      if (i === lastReview || m.delivery?.status === 'held' || m.delivery?.status === 'sending') continue;
      drop.push(i);
      excess -= 1;
    }
    // In place (from the end), so anyone holding this array still sees the live thread.
    for (let j = drop.length - 1; j >= 0; j -= 1) state.outbox.splice(drop[j], 1);
    trimmed.outbox += drop.length;
  }
  state.threadTrimmed = trimmed;
}
