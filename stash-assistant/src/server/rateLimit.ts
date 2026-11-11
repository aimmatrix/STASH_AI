// In-process sliding-window rate limits (no dependency). One limiter holds many keys (an IP, a phone number).
// Only accepted hits are counted, so a flood that is turned away does not keep the window shut for ever.
// The clock is injected (`now`, wall-clock milliseconds), so tests drive it by hand.
//
// Fail-safe direction: when unsure, say "too many" and do nothing. Memory is bounded: when the table passes
// MAX_KEYS the keys whose window has fully passed are dropped, then the oldest ones.

export const MAX_KEYS = 10_000;

export interface RateLimiter {
  /** Count one hit for `key` if it is under the limit. `ok:false` means turn it away (retryAfterMs says how long). */
  take(key: string): { ok: boolean; retryAfterMs: number };
  /** Would one more hit be allowed? Counts nothing. */
  peek(key: string): boolean;
  /** Count a hit without checking (used for failed log-ins: the failures are the thing being limited). */
  record(key: string): void;
}

export function createRateLimiter(o: { limit: number; windowMs: number; now: () => number }): RateLimiter {
  const hits = new Map<string, number[]>();

  const live = (key: string, at: number): number[] => {
    const fresh = (hits.get(key) ?? []).filter((t) => at - t < o.windowMs);
    if (fresh.length) hits.set(key, fresh); else hits.delete(key);
    return fresh;
  };
  const trim = (at: number) => {
    if (hits.size <= MAX_KEYS) return;
    for (const key of [...hits.keys()]) live(key, at);
    // Still too many keys in one window: forget the ones that spoke first.
    for (const key of hits.keys()) {
      if (hits.size <= MAX_KEYS) break;
      hits.delete(key);
    }
  };
  const retryAfter = (list: number[], at: number) => Math.max(1, (list[0] ?? at) + o.windowMs - at);

  return {
    take(key) {
      const at = o.now();
      const list = live(key, at);
      if (list.length >= o.limit) return { ok: false, retryAfterMs: retryAfter(list, at) };
      list.push(at);
      hits.set(key, list);
      trim(at);
      return { ok: true, retryAfterMs: 0 };
    },
    peek(key) { return live(key, o.now()).length < o.limit; },
    record(key) {
      const at = o.now();
      const list = live(key, at);
      list.push(at);
      hits.set(key, list);
      trim(at);
    },
  };
}

// ---- the limits (named, so the owner can change one number) ------------------------------------------------
const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;
/** Sign-ups (the sign-up route and the waitlist checkout), per address and per phone number. */
export const SIGNUP_PER_IP = { limit: 10, windowMs: HOUR };
export const SIGNUP_PER_PHONE = { limit: 3, windowMs: HOUR };
export const WAITLIST_PER_IP = { limit: 10, windowMs: HOUR };
export const WAITLIST_PER_PHONE = { limit: 5, windowMs: HOUR };
/** Texts Stash will read from one number. Past this the extra texts are dropped, with no reply. */
export const INBOUND_PER_SENDER = { limit: 30, windowMs: MINUTE };
/** Wrong admin secrets from one address before it is turned away for a while. */
export const ADMIN_FAILURES_PER_IP = { limit: 10, windowMs: MINUTE };
/** The public sign-up's largest body (task 8.2): the form is six short fields. */
export const SIGNUP_BODY_LIMIT = 4 * 1024;
/** The one line a number Stash does not let in may get when it texts (sign-up or waitlist address): once a day per number... */
export const DOOR_LINE_PER_PHONE = { limit: 1, windowMs: 24 * HOUR };
/** ...and at most this many such lines a day in all, so a flood of strangers cannot run up the provider bill. */
export const DOOR_LINES_PER_DAY = { limit: 500, windowMs: 24 * HOUR };
