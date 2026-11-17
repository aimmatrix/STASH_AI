// Transport (review N3): the outbound messages the sender is handing to a provider right now, per store, in this process. Such a message is
// already in the person's outbox but has not been accepted yet, so they cannot have read it: the duplicate-text check (server/dedupe.ts
// stashMovedOn) never counts it as "Stash sent something since". Not persisted: a restart has nothing in flight.
import type { Store } from '../types';

const inFlight = new WeakMap<Store, Set<string>>();

export function markSending(store: Store, id: string): void {
  let s = inFlight.get(store);
  if (!s) { s = new Set(); inFlight.set(store, s); }
  s.add(id);
}

export function doneSending(store: Store, id: string): void {
  inFlight.get(store)?.delete(id);
}

export function sendingNow(store: Store, id: string): boolean {
  return inFlight.get(store)?.has(id) ?? false;
}
