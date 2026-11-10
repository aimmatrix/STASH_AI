// How many reverse proxies stand in front of this server (TRUST_PROXY), for Fastify's `trustProxy` (Phase 3, task 3.3).
//
// The rate limits key on the caller's address (req.ip). Behind a proxy every request arrives from the proxy, so the real address is
// in X-Forwarded-For. But that header is a list the CALLER can start: each proxy appends the address it saw to the right-hand end, and
// whatever was there before (left of it) is whatever the caller sent. Trusting the left-most entry (Fastify's `trustProxy: true`)
// lets anyone pick their own address and dodge every per-address limit. So TRUST_PROXY is a HOP COUNT: with N, the address N entries
// in from the right (the one the outermost trusted proxy saw) is the caller's, and entries to the left of it are ignored.
//
//   unset, 0, false      no proxy: X-Forwarded-For is ignored (the safe default; anyone can send it)
//   1, true              one proxy in front (cloudflared, nginx, a single load balancer)
//   2 ... MAX_HOPS       that many proxies in a chain (a CDN, then a load balancer)
//   anything else        treated as no proxy
//
// FAIL-SAFE: a value that is not clear means "no proxy". Everyone then shares the proxy's address and the per-address limits trip
// early, which only makes the limits stricter, never looser.
export const MAX_PROXY_HOPS = 5;

export function trustProxyHops(value: string | undefined): number | false {
  const v = value?.trim().toLowerCase() ?? '';
  if (v === 'true') return 1;
  if (!/^\d+$/.test(v)) return false;
  const n = Number(v);
  return n >= 1 && n <= MAX_PROXY_HOPS ? n : false;
}

/**
 * Fastify's `trustProxy` for that value: `false` for no proxy, else a function that trusts the first N addresses on the path
 * (the socket's own, then N-1 from the right of X-Forwarded-For). Same rule as a hop count in the `proxy-addr` package Fastify uses.
 */
export function trustProxyFn(value: string | undefined): false | ((address: string, hop: number) => boolean) {
  const hops = trustProxyHops(value);
  return hops === false ? false : (_address, hop) => hop < hops;
}
