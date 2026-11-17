// Remembers which webhook / provider message ids have been handled, so a provider's retry (or an attacker
// replaying a captured, validly signed request) is answered 200 and does nothing.
//
// Persisted in the store's meta (survives a restart), bounded (MAX_SEEN_IDS) and aged out (SEEN_ID_TTL_MS).
// `firstTime` is synchronous, so two deliveries arriving together cannot both win.
// Fail-safe direction: an id that was seen is dropped, and a message with no id at all is NOT deduplicated
// here (callers decide whether to refuse it); the id is recorded BEFORE the work, so a crash mid-way means
// "the text is not read twice" rather than "read twice".
import type { Store } from '../types';

/** Ids older than this are forgotten. Twilio and LoopMessage retry within hours; Stripe within three days. */
export const SEEN_ID_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_SEEN_IDS = 5000;

export interface ReplayGuard {
  /** True the first time `${provider}:${id}` is seen (and records it); false for a repeat. */
  firstTime(provider: 'twilio' | 'loopmessage' | 'stripe', id: string): boolean;
}

export function createReplayGuard(store: Store, now: () => number, o: { max?: number; ttlMs?: number } = {}): ReplayGuard {
  const max = o.max ?? MAX_SEEN_IDS;
  const ttl = o.ttlMs ?? SEEN_ID_TTL_MS;
  // Hardening D10 (OPS-12): a store with its own replay table (SQLite) records each id with one INSERT OR IGNORE; there is no cap, so a
  // busy day can no longer push an old id out early. Ids the meta still holds from before are moved into the table once, then cleared.
  if (store.seenOnce) {
    const seenOnce = store.seenOnce.bind(store);
    const old = store.getMeta().seenWebhookIds;
    if (old && Object.keys(old).length > 0) {
      for (const [k, t] of Object.entries(old)) if (now() - t < ttl) seenOnce(k, t, ttl);
      store.setMeta({ seenWebhookIds: undefined });
    }
    return { firstTime: (provider, id) => seenOnce(`${provider}:${id}`, now(), ttl) };
  }
  return {
    firstTime(provider, id) {
      const key = `${provider}:${id}`;
      const at = now();
      const seen = store.getMeta().seenWebhookIds ?? {};
      const was = seen[key];
      if (was !== undefined && at - was < ttl) return false;
      const next: Record<string, number> = {};
      for (const [k, t] of Object.entries(seen)) if (at - t < ttl && k !== key) next[k] = t;
      next[key] = at;
      const keys = Object.keys(next);
      if (keys.length > max) {
        // Over the cap: forget the oldest first.
        keys.sort((a, b) => next[a] - next[b]);
        for (const k of keys.slice(0, keys.length - max)) delete next[k];
      }
      store.setMeta({ seenWebhookIds: next });
      return true;
    },
  };
}
