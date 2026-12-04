// In-process sliding-window rate limits (no dependency). One limiter holds many keys (an IP, a phone number).
// Only accepted hits are counted, so a flood that is turned away does not keep the window shut for ever.
// The clock is injected (`now`, wall-clock milliseconds), so tests drive it by hand.
//
// Fail-safe direction: when unsure, say "too many" and do nothing. Memory is bounded: when the table passes
// MAX_KEYS the keys whose window has fully passed are dropped, then the oldest ones.
import { isIP } from 'node:net';

export const MAX_KEYS = 10_000;

export interface RateLimiter {
  /** Count one hit for `key` if it is under the limit. `ok:false` means turn it away (retryAfterMs says how long). */
  take(key: string): { ok: boolean; retryAfterMs: number };
  /** Would one more hit be allowed? Counts nothing. */
  peek(key: string): boolean;
  /** Count a hit without checking (used for failed log-ins: the failures are the thing being limited). */
  record(key: string): void;
}

/**
 * The key a caller's address is counted under (security audit, HTTP edge). IPv4: the address. IPv6: its /64, because one subscriber is
 * given a whole /64 and could otherwise use a fresh address for every request and never be limited. An IPv4 address the socket reports
 * IPv4-mapped (::ffff:a.b.c.d) is the IPv4 address. Anything that does not parse is kept as it is (FAIL-SAFE: never merged with others).
 */
export function addressKey(address: string): string {
  if (isIP(address) !== 6) return address;
  const plain = address.split('%')[0].toLowerCase(); // a zone id (fe80::1%eth0) names the interface, not the caller
  // Expand to eight groups; a trailing dotted IPv4 (::ffff:1.2.3.4) counts as two.
  const dotted = /(\d+\.\d+\.\d+\.\d+)$/.exec(plain);
  const v4 = dotted ? dotted[1].split('.').map(Number) : null;
  const head = dotted ? plain.slice(0, plain.length - dotted[1].length).replace(/:$/, ':0:0') : plain;
  const [left, right] = head.includes('::') ? head.split('::') : [head, undefined];
  const l = left ? left.split(':') : [];
  const r = right !== undefined && right !== '' ? right.split(':') : [];
  const groups = right === undefined ? l : [...l, ...Array(8 - l.length - r.length).fill('0'), ...r];
  if (groups.length !== 8) return address;
  const n = groups.map((g) => parseInt(g || '0', 16));
  if (v4) { n[6] = (v4[0] << 8) | v4[1]; n[7] = (v4[2] << 8) | v4[3]; }
  if (n.slice(0, 5).every((x) => x === 0) && n[5] === 0xffff) return `${n[6] >> 8}.${n[6] & 255}.${n[7] >> 8}.${n[7] & 255}`;
  return `${n.slice(0, 4).map((x) => x.toString(16)).join(':')}::/64`;
}

/**
 * `byAddress: true` for a limiter keyed by the caller's address: each key is counted under addressKey (its /64 for IPv6). Leave it off
 * for keys that are not addresses (a phone number, 'all').
 */
export function createRateLimiter(o: { limit: number; windowMs: number; now: () => number; byAddress?: boolean }): RateLimiter {
  const hits = new Map<string, number[]>();
  const keyOf = o.byAddress ? addressKey : (k: string) => k;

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
    take(rawKey) {
      const key = keyOf(rawKey);
      const at = o.now();
      const list = live(key, at);
      if (list.length >= o.limit) return { ok: false, retryAfterMs: retryAfter(list, at) };
      list.push(at);
      hits.set(key, list);
      trim(at);
      return { ok: true, retryAfterMs: 0 };
    },
    peek(rawKey) { return live(keyOf(rawKey), o.now()).length < o.limit; },
    record(rawKey) {
      const key = keyOf(rawKey);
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
/**
 * Security audit (HTTP edge): hits on the link, re-link, add-a-bank, pay and billing pages and their ways back (server/linkRoutes.ts)
 * from one address, all of them together. Always on: a flood is turned away with one plain 429 page before any lookup or provider call.
 * A person uses a handful (open the link, come back from the bank, maybe once more). Far above the verify and split pages' 30 for two
 * reasons: behind a proxy with TRUST_PROXY unset every caller shares one address (server/proxy.ts), and this must not turn real people
 * away there; and the isolation sweep sends about 260 of these from one address inside a minute (measured 16 Nov; every other spec
 * sends 9 or fewer), which must keep reaching the pages. It caps a scripted flood at 10 a second per address.
 */
export const LINK_PAGE_PER_IP = { limit: 600, windowMs: MINUTE };
/**
 * Fena's consent notices (POST /webhooks/fena) are unsigned, so anyone can send one, and each one with an id is checked at Fena with our
 * key. This is the most such checks a minute for every caller together (security review, 4 Dec 2026): far above real traffic (a consent
 * changes a few times in 90 days), and low enough that a flood from many addresses cannot use up the allowance bank syncs share.
 */
export const FENA_HOOK_LOOKUPS = { limit: 120, windowMs: MINUTE };
/** Wrong admin secrets from one address before it is turned away for a while. */
export const ADMIN_FAILURES_PER_IP = { limit: 10, windowMs: MINUTE };
/** The public sign-up's largest body (task 8.2): the form is six short fields. */
export const SIGNUP_BODY_LIMIT = 4 * 1024;
/** The one line a number Stash does not let in may get when it texts (sign-up or waitlist address): once a day per number... */
export const DOOR_LINE_PER_PHONE = { limit: 1, windowMs: 24 * HOUR };
/** ...and at most this many such lines a day in all, so a flood of strangers cannot run up the provider bill. */
export const DOOR_LINES_PER_DAY = { limit: 500, windowMs: 24 * HOUR };
