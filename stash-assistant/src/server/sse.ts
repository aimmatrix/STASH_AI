// Server-sent events for the chat page: every StoreEvent becomes
// `event: <type>\ndata: <json>\n\n`, optionally filtered to one user.
// The formatter and filter are pure so they can be tested without a socket.
import type { InboundMessage, OutboundMessage, Store, StoreEvent, ThreadItem } from '../types';

export const KEEP_ALIVE_MS = 20_000;

export function outboundToItem(m: OutboundMessage): ThreadItem {
  const item: ThreadItem = { id: m.id, from: 'stash', text: m.text, at: m.at, kind: m.kind };
  if (m.delivery) item.delivery = m.delivery;
  return item;
}

export function inboundToItem(m: InboundMessage): ThreadItem {
  return { id: m.id, from: 'user', text: m.text, at: m.at, channel: m.channel };
}

/** One SSE frame. */
export function formatSse(event: string, data: unknown): string {
  // JSON.stringify never emits a raw newline, so one data line is always enough.
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

/** The SSE name + payload for a store event. */
export function toSse(e: StoreEvent): { event: string; data: unknown } {
  switch (e.type) {
    case 'message': return { event: 'message', data: { ...outboundToItem(e.message), userId: e.userId } };
    case 'inbound': return { event: 'inbound', data: { ...inboundToItem(e.message), userId: e.userId } };
    case 'state': return { event: 'state', data: { userId: e.userId } };
    case 'clock': return { event: 'clock', data: { at: e.at } };
    case 'reset': return { event: 'reset', data: e.userId === undefined ? {} : { userId: e.userId } };
  }
}

/** Clock and reset events reach every listener; the rest only the user they belong to. */
export function passesFilter(e: StoreEvent, userId?: string): boolean {
  if (!userId) return true;
  if (e.type === 'clock' || e.type === 'reset') return true;
  return e.userId === userId;
}

/** The little we need from a response, so tests can fake it. */
export interface SseSink {
  write(chunk: string): void;
  end(): void;
  /** Called once when the client goes away. */
  onClose(cb: () => void): void;
}

/**
 * Stream store events to a sink until it closes. Sends a comment first so the
 * connection opens at once, then a keep-alive comment every 20 seconds. The
 * store listener and timer are removed on close. Returns a manual close().
 */
export function attachSse(store: Store, sink: SseSink, userId?: string, keepAliveMs: number = KEEP_ALIVE_MS): () => void {
  let closed = false;
  const safeWrite = (chunk: string) => {
    if (closed) return;
    try { sink.write(chunk); } catch { close(); }
  };
  const unsubscribe = store.onChange((e) => {
    if (!passesFilter(e, userId)) return;
    const { event, data } = toSse(e);
    safeWrite(formatSse(event, data));
  });
  const timer = setInterval(() => safeWrite(': keep-alive\n\n'), keepAliveMs);
  timer.unref?.();

  function close() {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    unsubscribe();
    try { sink.end(); } catch { /* already gone */ }
  }
  sink.onClose(close);
  safeWrite('retry: 3000\n: connected\n\n');
  return close;
}
