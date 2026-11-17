// Records messages in the user's thread and tells listeners (SSE) about them.
// Written by the orchestrator so brain tests and the real sender share it.
import { track } from '../analytics';
import { inboundTextToKeep } from '../brain/secretTurn';
import type { Clock, InboundMessage, OutboundKind, OutboundMessage, Store } from '../types';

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
 * the account name, "A KHAN, account ending 4821"). brain/payeeTurn.ts registers them right before it sends; the next message recorded
 * for that person that holds `full` is written to the outbox (and so to disk, and to the thread a model may read) with `kept` in its
 * place FROM THE START, while the person (and the simulator stream) get the full words. In memory only, one use, per person. Empty
 * unless the payee read-back registered something, so every other message is recorded exactly as before.
 */
const threadMasks = new Map<string, { full: string; kept: string }>();

export function maskInThread(userId: string, full: string, kept: string): void {
  if (full && full !== kept) threadMasks.set(userId, { full, kept });
}

export function clearThreadMask(userId: string): void {
  threadMasks.delete(userId);
}

function threadText(userId: string, text: string): string {
  const m = threadMasks.get(userId);
  if (!m || !text.includes(m.full)) return text;
  threadMasks.delete(userId);
  return text.split(m.full).join(m.kept);
}

/**
 * Append an outbound message (virtual time) to the user's outbox and emit it. The returned message holds what is SENT; the outbox holds
 * the thread's form (the same words, except a masked read-back: see maskInThread). The simulator stream mirrors what is sent.
 */
export function recordOutbound(store: Store, clock: Clock, userId: string, kind: OutboundKind, text: string): OutboundMessage {
  const state = store.require(userId);
  const message: OutboundMessage = { id: nextId('out', clock), userId, kind, text: threadText(userId, text), at: clock.now().toISOString() };
  state.outbox.push(message);
  store.put(state);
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
export function recordInbound(store: Store, clock: Clock, userId: string, text: string, channel: InboundMessage['channel']): InboundMessage {
  const state = store.require(userId);
  // Security audit (SECRET_GUARD_ENABLED=1 only; unset, `text` exactly): a secret typed in chat is never written or emitted, not even
  // once. What is kept is the placeholder (or, beside a spend, the masked text); the router still reads the message as it was sent.
  text = inboundTextToKeep(state, text);
  const message: InboundMessage = { id: nextId('in', clock), userId, text, at: clock.now().toISOString(), channel };
  state.inbox.push(message);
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
  return async (userId: string, kind: OutboundKind, text: string): Promise<OutboundMessage> => {
    const m = recordOutbound(store, clock, userId, kind, text);
    const kept = store.get(userId)?.outbox.find((x) => x.id === m.id);
    if (kept && kept !== m) kept.delivery = { channel: 'simulator', ok: true }; // a masked read-back: the thread's copy is a separate object
    m.delivery = { channel: 'simulator', ok: true };
    return m;
  };
}
