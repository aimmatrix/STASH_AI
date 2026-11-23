// Security audit of the HTTP edge (16 Nov): the always-on limits and headers added at the edge, through the real server
// (buildServer + registerLinkRoutes, as production wires them). Synthetic people only; nothing reaches the network.
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { createProviders } from '../src/bank';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { createWaitlist } from '../src/server/waitlist';
import { LINK_PAGE_PER_IP } from '../src/server/rateLimit';
import type { Deps } from '../src/types';
import { ADMIN_ENV, ADMIN_HEADERS } from './support/admin';

const WEB = join(__dirname, '..', 'web');
const BASE = 'https://stash.test';

async function boot(extra: Record<string, string> = {}) {
  let wall = 1_000_000;
  // (Production readiness R5-6: the in-app waitlist checkout exists only with WAITLIST_CHECKOUT_ENABLED=1; these pin its answers.)
  const env: Record<string, string | undefined> = { PUBLIC_BASE_URL: BASE, WAITLIST_CHECKOUT_ENABLED: '1', ...extra };
  const store = createStore();
  const clock = createClock('2026-11-16T10:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: BASE };
  const waitlist = createWaitlist();
  const now = () => wall;
  const app: FastifyInstance = await buildServer({
    store, clock, env, webDir: WEB, waitlist, now,
    handlers: {
      onboard: async () => ({ userId: 'nobody' }), inbound: async () => {}, advanceClock: async () => {},
      reset: async () => { for (const s of store.list()) store.remove(s.profile.userId); },
    } as unknown as AppHandlers,
    register: (a) => registerLinkRoutes(a, { deps, providers: createProviders(env, globalThis.fetch, () => clock.now()), env, baseUrl: BASE, now }),
  });
  return { app, store, deps, waitlist, tick: (ms: number) => { wall += ms; } };
}

/** Uses up the link pages' limit from one address on the cheapest page (no token, no lookup). */
async function exhaust(app: FastifyInstance, remoteAddress: string, headers: Record<string, string> = {}) {
  for (let i = 0; i < LINK_PAGE_PER_IP.limit; i += 1) {
    const r = await app.inject({ method: 'GET', url: '/billing/back', remoteAddress, headers });
    expect(r.statusCode, `hit ${i + 1}`).toBe(200);
  }
}

describe('edge: one per-address limit over the link, pay and billing pages', () => {
  const tlPath = '/truelayer/callback';
  const limitedUrls = [
    '/link/not-a-token', '/link/not-a-token/back', `${tlPath}?state=not-a-token`, '/pay/not-a-token', '/billing/not-a-token',
    '/billing/back', '/protect/later?app=whatsapp',
    '/send/back', // send money's page (SEND_MONEY_ENABLED=1): the same limit and headers as its neighbours
  ];

  it('past LINK_PAGE_PER_IP every one of those pages is a plain 429 page with the link-page headers; another address is not affected', async () => {
    const w = await boot({ PASSKEY_ENABLED: '1', PASSKEY_ALLOW_TEMP_DOMAIN: '1', SEND_MONEY_ENABLED: '1', TRUELAYER_REDIRECT_URI: `${BASE}${tlPath}` });
    const ip = '203.0.113.7';
    await exhaust(w.app, ip);
    for (const url of limitedUrls) {
      const r = await w.app.inject({ method: 'GET', url, remoteAddress: ip });
      expect(r.statusCode, url).toBe(429);
      expect(r.headers['retry-after'], url).toBe('60');
      expect(r.headers['cache-control'], url).toBe('no-store');
      expect(String(r.headers['content-security-policy']), url).toMatch(/style-src 'sha256-/);
      expect(r.body, url).toContain('Too many tries');
      expect(r.body, url).not.toContain('not-a-token');
    }
    // Someone else is answered as before.
    const other = await w.app.inject({ method: 'GET', url: '/link/not-a-token', remoteAddress: '198.51.100.9' });
    expect(other.statusCode).toBe(404);
    expect(other.body).toContain("This link isn&#39;t working"); // D2: the one shared dead-link page
    await w.app.close();
  });

  it('the window moves on: a minute later the same address is answered as before', async () => {
    const w = await boot();
    const ip = '203.0.113.8';
    await exhaust(w.app, ip);
    expect((await w.app.inject({ method: 'GET', url: '/link/not-a-token', remoteAddress: ip })).statusCode).toBe(429);
    w.tick(LINK_PAGE_PER_IP.windowMs);
    const again = await w.app.inject({ method: 'GET', url: '/link/not-a-token', remoteAddress: ip });
    expect(again.statusCode).toBe(404);
    await w.app.close();
  });

  it('a turned-away request looks nothing up and starts nothing: a live link token is not touched', async () => {
    const w = await boot({ ...ADMIN_ENV });
    const { userId } = await onboardUser(w.deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.net' });
    const token = w.store.require(userId).onboarding!.linkToken;
    const ip = '203.0.113.9';
    await exhaust(w.app, ip, ADMIN_HEADERS);
    const r = await w.app.inject({ method: 'GET', url: `/link/${token}/back?persona=sam`, remoteAddress: ip, headers: ADMIN_HEADERS });
    expect(r.statusCode).toBe(429);
    expect(w.store.require(userId).onboarding!.linkToken).toBe(token); // not claimed: the person can still finish later
    w.tick(LINK_PAGE_PER_IP.windowMs);
    const ok = await w.app.inject({ method: 'GET', url: `/link/${token}/back?persona=sam`, remoteAddress: ip, headers: ADMIN_HEADERS });
    expect(ok.statusCode).toBe(200);
    expect(ok.body).toContain('Bank linked');
    await w.app.close();
  });

  it('a forged X-Forwarded-For does not dodge it: with TRUST_PROXY unset the header is ignored', async () => {
    const w = await boot();
    const ip = '203.0.113.10';
    await exhaust(w.app, ip, { 'x-forwarded-for': '192.0.2.1' });
    const r = await w.app.inject({ method: 'GET', url: '/billing/back', remoteAddress: ip, headers: { 'x-forwarded-for': '192.0.2.2' } });
    expect(r.statusCode).toBe(429);
    await w.app.close();
  });

  it('with TRUST_PROXY=1 only the address the proxy saw counts: a caller-written left-hand entry changes nothing', async () => {
    const w = await boot({ TRUST_PROXY: '1' });
    const proxy = '10.0.0.1';
    for (let i = 0; i < LINK_PAGE_PER_IP.limit; i += 1) {
      const r = await w.app.inject({ method: 'GET', url: '/billing/back', remoteAddress: proxy, headers: { 'x-forwarded-for': `192.0.2.${i % 250}, 203.0.113.11` } });
      expect(r.statusCode).toBe(200);
    }
    const forged = await w.app.inject({ method: 'GET', url: '/billing/back', remoteAddress: proxy, headers: { 'x-forwarded-for': '192.0.2.77, 203.0.113.11' } });
    expect(forged.statusCode).toBe(429);
    const someoneElse = await w.app.inject({ method: 'GET', url: '/billing/back', remoteAddress: proxy, headers: { 'x-forwarded-for': '203.0.113.12' } });
    expect(someoneElse.statusCode).toBe(200);
    await w.app.close();
  });
});

describe('edge: answers that are not HTML carry nosniff and no-store', () => {
  it('the waitlist place-in-line answer (a session id in the path, a place in the body) is never cached', async () => {
    const w = await boot();
    const { entry } = w.waitlist.start('+447700900123', new Date('2026-11-16T10:00:00Z'));
    w.waitlist.attachSession(entry.id, 'cs_test_0123456789abcdef');
    w.waitlist.markPaid(entry.id, { amount: 99999, currency: 'gbp' } as never);
    const r = await w.app.inject({ method: 'GET', url: '/api/waitlist/checkout/cs_test_0123456789abcdef' });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ status: 'paid' });
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    await w.app.close();
  });

  it('the admin API (SIMULATOR=1: names and numbers) and its errors are never cached', async () => {
    const w = await boot({ ...ADMIN_ENV });
    await onboardUser(w.deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.net' });
    for (const url of ['/api/users', '/api/users/nobody/state', '/api/clock']) {
      const r = await w.app.inject({ method: 'GET', url, headers: ADMIN_HEADERS });
      expect(r.headers['cache-control'], url).toBe('no-store');
      expect(r.headers['x-content-type-options'], url).toBe('nosniff');
    }
    await w.app.close();
  });

  it('health, the 404 answer, a sign-up refusal and a webhook refusal carry both too; their bodies are unchanged', async () => {
    const w = await boot();
    const answers = [
      { r: await w.app.inject({ method: 'GET', url: '/api/health' }), body: undefined },
      { r: await w.app.inject({ method: 'GET', url: '/nothing-here' }), body: '{"error":"That page does not exist."}' },
      { r: await w.app.inject({ method: 'POST', url: '/api/signup', payload: {} }), body: undefined },
      { r: await w.app.inject({ method: 'POST', url: '/webhooks/twilio', payload: 'From=x' , headers: { 'content-type': 'application/x-www-form-urlencoded' } }), body: undefined },
    ];
    for (const { r, body } of answers) {
      expect(r.headers['cache-control'], r.raw.req.url).toBe('no-store');
      expect(r.headers['x-content-type-options'], r.raw.req.url).toBe('nosniff');
      if (body !== undefined) expect(r.body).toBe(body);
    }
    await w.app.close();
  });

  it('a redirect to a bank or to Stripe is not cached either', async () => {
    const w = await boot({ ...ADMIN_ENV });
    // The admin log-in form answers with a 303 to the panel.
    const r = await w.app.inject({ method: 'POST', url: '/admin/login', payload: `secret=${ADMIN_ENV.ADMIN_SECRET}`, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    expect(r.statusCode).toBe(303);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    await w.app.close();
  });

  it('/assets keeps its own caching (no-cache), and gains only nosniff', async () => {
    const w = await boot();
    const js = await w.app.inject({ method: 'GET', url: '/assets/waitlist.js' });
    expect(js.statusCode).toBe(200);
    expect(js.headers['cache-control']).toBe('no-cache');
    expect(js.headers['x-content-type-options']).toBe('nosniff');
    await w.app.close();
  });
});

describe('edge: an IPv6 caller cannot dodge the per-address limits by changing the last 64 bits', () => {
  // One subscriber gets a whole /64 (2^64 addresses): counting each address alone lets them pick a fresh one for every request.
  const inOne64 = (i: number) => `2001:db8:1234:5678:${(i + 1).toString(16)}::${(i * 7 + 3).toString(16)}`;

  it('the link pages: LINK_PAGE_PER_IP from one /64, then a 429 for any address in it; another /64 is not affected', async () => {
    const w = await boot();
    for (let i = 0; i < LINK_PAGE_PER_IP.limit; i += 1) {
      expect((await w.app.inject({ method: 'GET', url: '/billing/back', remoteAddress: inOne64(i) })).statusCode).toBe(200);
    }
    expect((await w.app.inject({ method: 'GET', url: '/billing/back', remoteAddress: '2001:db8:1234:5678:ffff::1' })).statusCode).toBe(429);
    expect((await w.app.inject({ method: 'GET', url: '/billing/back', remoteAddress: '2001:db8:1234:5679::1' })).statusCode).toBe(200);
    await w.app.close();
  });

  it('the public sign-up: SIGNUP_PER_IP from one /64, then a 429', async () => {
    const w = await boot();
    const statuses: number[] = [];
    for (let i = 0; i < 11; i += 1) {
      statuses.push((await w.app.inject({ method: 'POST', url: '/api/signup', payload: {}, remoteAddress: inOne64(i) })).statusCode);
    }
    expect(statuses.slice(0, 10).every((s) => s === 400)).toBe(true);
    expect(statuses[10]).toBe(429);
    await w.app.close();
  });

  it('IPv4 callers are counted one address each, also when the socket reports them IPv4-mapped (::ffff:a.b.c.d)', async () => {
    const w = await boot();
    for (let i = 0; i < 10; i += 1) {
      await w.app.inject({ method: 'POST', url: '/api/signup', payload: {}, remoteAddress: '::ffff:203.0.113.20' });
    }
    expect((await w.app.inject({ method: 'POST', url: '/api/signup', payload: {}, remoteAddress: '203.0.113.20' })).statusCode).toBe(429);
    expect((await w.app.inject({ method: 'POST', url: '/api/signup', payload: {}, remoteAddress: '::ffff:203.0.113.21' })).statusCode).toBe(400);
    expect((await w.app.inject({ method: 'POST', url: '/api/signup', payload: {}, remoteAddress: '203.0.113.22' })).statusCode).toBe(400);
    await w.app.close();
  });
});

describe('edge: addressKey', () => {
  it('IPv4 as it is; IPv6 by its /64 in every written form; IPv4-mapped as IPv4; anything else as it is', async () => {
    const { addressKey } = await import('../src/server/rateLimit');
    expect(addressKey('203.0.113.5')).toBe('203.0.113.5');
    expect(addressKey('2001:db8:1:2:3:4:5:6')).toBe('2001:db8:1:2::/64');
    expect(addressKey('2001:DB8:1:2::9')).toBe('2001:db8:1:2::/64');
    expect(addressKey('2001:0db8:0001:0002:ffff:0:0:1')).toBe('2001:db8:1:2::/64');
    expect(addressKey('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(addressKey('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
    expect(addressKey('::ffff:203.0.113.5')).toBe('203.0.113.5');
    expect(addressKey('::ffff:cb00:7105')).toBe('203.0.113.5');
    expect(addressKey('64:ff9b::203.0.113.5')).toBe('64:ff9b:0:0::/64');
    expect(addressKey('::1')).toBe('0:0:0:0::/64');
    expect(addressKey('not an address')).toBe('not an address');
    expect(addressKey('')).toBe('');
  });

  it('the dead-link watch (SECURITY_WATCH_ENABLED=1) counts one /64 as one address', async () => {
    const { createSecurityCounters, DEAD_TOKEN_ALERT_PER_ADDRESS, WATCH_LINES } = await import('../src/server/securityCounters');
    const lines: string[] = [];
    const c = createSecurityCounters({ env: { SECURITY_WATCH_ENABLED: '1' }, now: () => 5_000, log: (l) => lines.push(l) });
    for (let i = 0; i <= DEAD_TOKEN_ALERT_PER_ADDRESS; i += 1) c.deadToken(`2001:db8:aa:bb::${(i + 1).toString(16)}`);
    expect(lines).toEqual([WATCH_LINES.deadToken(DEAD_TOKEN_ALERT_PER_ADDRESS)]);
  });
});

describe('edge: the admin secret and the split pages are limited per /64 too', () => {
  const inOne64 = (i: number) => `2001:db8:feed:1::${(i + 1).toString(16)}`;

  it('wrong admin secrets (SIMULATOR=1): ADMIN_FAILURES_PER_IP from one /64, then 429 for the whole /64', async () => {
    const { ADMIN_FAILURES_PER_IP } = await import('../src/server/rateLimit');
    const w = await boot({ ...ADMIN_ENV });
    for (let i = 0; i < ADMIN_FAILURES_PER_IP.limit; i += 1) {
      const r = await w.app.inject({ method: 'POST', url: '/admin/login', payload: { secret: `wrong-${i}` }, remoteAddress: inOne64(i) });
      expect(r.statusCode).toBe(401);
    }
    const next = await w.app.inject({ method: 'POST', url: '/admin/login', payload: { secret: 'wrong-again' }, remoteAddress: inOne64(99) });
    expect(next.statusCode).toBe(429);
    await w.app.close();
  });

  it('the split pages (SPLIT_ENABLED=1): SPLIT_PAGE_PER_IP from one /64, then 429', async () => {
    const { SPLIT_PAGE_PER_IP } = await import('../src/server/splitRoutes');
    const w = await boot({ SPLIT_ENABLED: '1' });
    for (let i = 0; i < SPLIT_PAGE_PER_IP.limit; i += 1) {
      expect((await w.app.inject({ method: 'GET', url: '/s/AAAAAAAAAAAAAAAAAAAAAA', remoteAddress: inOne64(i) })).statusCode).toBe(404);
    }
    expect((await w.app.inject({ method: 'GET', url: '/s/AAAAAAAAAAAAAAAAAAAAAA', remoteAddress: inOne64(500) })).statusCode).toBe(429);
    await w.app.close();
  });
});

describe('edge: the control panel refuses a state-changing request sent from another site (SIMULATOR=1)', () => {
  async function loggedIn() {
    const w = await boot({ ...ADMIN_ENV });
    const login = await w.app.inject({ method: 'POST', url: '/admin/login', payload: { secret: ADMIN_ENV.ADMIN_SECRET } });
    const cookie = String(login.headers['set-cookie']).split(';')[0];
    await onboardUser(w.deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.net' });
    return { ...w, cookie };
  }

  it('a form posted from a sibling site (same-site, so a SameSite=Strict cookie still goes with it) cannot wipe everyone', async () => {
    const w = await loggedIn();
    const r = await w.app.inject({
      method: 'POST', url: '/api/reset', payload: '',
      headers: { cookie: w.cookie, 'content-type': 'application/x-www-form-urlencoded', origin: 'https://evil.stash.test', 'sec-fetch-site': 'same-site', host: 'stash.test' },
    });
    expect(r.statusCode).toBe(403);
    expect(w.store.list()).toHaveLength(1);
    await w.app.close();
  });

  it('an old browser that sends Origin but no Sec-Fetch-Site: another origin is refused too', async () => {
    const w = await loggedIn();
    const r = await w.app.inject({
      method: 'POST', url: '/api/reset', payload: {}, headers: { cookie: w.cookie, origin: 'https://evil.stash.test', host: 'stash.test' },
    });
    expect(r.statusCode).toBe(403);
    expect(w.store.list()).toHaveLength(1);
    await w.app.close();
  });

  it('the panel itself (same-origin fetch), a script with the header and no browser headers, and every GET work as before', async () => {
    const w = await loggedIn();
    const panel = await w.app.inject({
      method: 'POST', url: '/api/clock', payload: { advanceMinutes: 5 },
      headers: { cookie: w.cookie, origin: 'https://stash.test', 'sec-fetch-site': 'same-origin', host: 'stash.test' },
    });
    expect(panel.statusCode).toBe(200);
    const script = await w.app.inject({ method: 'POST', url: '/api/clock', payload: { advanceMinutes: 5 }, headers: ADMIN_HEADERS });
    expect(script.statusCode).toBe(200);
    const read = await w.app.inject({ method: 'GET', url: '/api/users', headers: { cookie: w.cookie, 'sec-fetch-site': 'cross-site' } });
    expect(read.statusCode).toBe(200);
    const reset = await w.app.inject({ method: 'POST', url: '/api/reset', payload: {}, headers: { cookie: w.cookie, 'sec-fetch-site': 'same-origin' } });
    expect(reset.statusCode).toBe(200);
    expect(w.store.list()).toHaveLength(0);
    await w.app.close();
  });
});
