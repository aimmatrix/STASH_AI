// Records messages in the user's thread and tells listeners (SSE) about them.
// Written by the orchestrator so brain tests and the real sender share it.
import type { Clock, InboundMessage, OutboundKind, OutboundMessage, Store } from '../types';

let seq = 0;
function nextId(prefix: string, clock: Clock): string {
  seq = (seq + 1) % 1_000_000;
  return `${prefix}_${clock.now().getTime().toString(36)}_${seq.toString(36)}`;
}

/** Append an outbound message (virtual time) to the user's outbox and emit it. */
export function recordOutbound(store: Store, clock: Clock, userId: string, kind: OutboundKind, text: string): OutboundMessage {
  const state = store.require(userId);
  const message: OutboundMessage = { id: nextId('out', clock), userId, kind, text, at: clock.now().toISOString() };
  state.outbox.push(message);
  store.put(state);
  store.emit({ type: 'message', userId, message });
  return message;
}

/** Update a recorded message's delivery result. */
export function recordDelivery(store: Store, userId: string, messageId: string, delivery: OutboundMessage['delivery']): void {
  const state = store.require(userId);
  const m = state.outbox.find((x) => x.id === messageId);
  if (!m) return;
  m.delivery = delivery;
  store.put(state);
}

/** Append an inbound message to the user's inbox, stamp lastInboundAt for WhatsApp, and emit it. */
export function recordInbound(store: Store, clock: Clock, userId: string, text: string, channel: InboundMessage['channel']): InboundMessage {
  const state = store.require(userId);
  const message: InboundMessage = { id: nextId('in', clock), userId, text, at: clock.now().toISOString(), channel };
  state.inbox.push(message);
  if (channel === 'whatsapp') state.flags.lastInboundAt = message.at;
  store.put(state);
  store.emit({ type: 'inbound', userId, message });
  return message;
}

/** A SendFn for tests and the simulator-only mode: records, never leaves the process. */
export function createRecordingSender(store: Store, clock: Clock) {
  return async (userId: string, kind: OutboundKind, text: string): Promise<OutboundMessage> => {
    const m = recordOutbound(store, clock, userId, kind, text);
    m.delivery = { channel: 'simulator', ok: true };
    return m;
  };
}
