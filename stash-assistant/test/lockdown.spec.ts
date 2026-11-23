// Phase 3, task 3.1: nobody can read or change another person's data through the server.
// Admin routes are off without SIMULATOR=1 and need ADMIN_SECRET with it; webhooks check signatures, ignore
// replays and are rate limited; sign-up is rate limited. No network, no real server: fastify inject only.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fastify, { type FastifyInstance } from 'fastify';
import formbody from '@fastify/formbody';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createClock } from '../src/clock';
import { createProviders } from '../src/bank';
import { onboardUser } from '../src/brain/onboard';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { ADMIN_SECRET_MIN_LENGTH, adminSecretProblem, safeEqual } from '../src/server/adminAuth';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { createRateLimiter, INBOUND_PER_SENDER, SIGNUP_PER_IP, SIGNUP_PER_PHONE, WAITLIST_PER_IP } from '../src/server/rateLimit';
import { trustProxyFn, trustProxyHops } from '../src/server/proxy';
import { createSender } from '../src/transport';
import { createPacer, sendIMessage } from '../src/transport/loopmessage';
import { recordDelivery, recordOutbound } from '../src/transport/outbox';
import { SEND_TIMEOUT_MS } from '../src/transport/timeout';
import { createReplayGuard, MAX_SEEN_IDS, SEEN_ID_TTL_MS } from '../src/server/replayGuard';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { signStripePayload } from '../src/server/stripe';
import { createWaitlist } from '../src/server/waitlist';
import { createStore, newUserState } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { computeSignature, sendWhatsApp } from '../src/transport/twilio';
import type { Clock, Deps, Store, UserView } from '../src/types';
import { ADMIN_SECRET } from './support/admin';

const BASE = 'https://stash.example.test';
const ALLOWED = '+447700900123';
const OTHER = '+447700900456';
const TWILIO_TOKEN = 'twilio-test-token';
const LOOP_SECRET = 'loop-test-secret';
const WHSEC = 'whsec_test_secret';
const SIM = { SIMULATOR: '1', ADMIN_SECRET };
const PROVIDERS = {
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: TWILIO_TOKEN, TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886',
  ALLOWED_WHATSAPP_NUMBERS: `${ALLOWED},${OTHER}`, PUBLIC_BASE_URL: BASE,
  LOOPMESSAGE_API_KEY: 'loop-key', LOOPMESSAGE_WEBHOOK_SECRET: LOOP_SECRET, ALLOWED_IMESSAGE_NUMBERS: `${ALLOWED},${OTHER}`,
  STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: WHSEC,
};

const webDir = mkdtempSync(join(tmpdir(), 'stash-lock-'));
for (const f of ['onboard.html', 'chat.html', 'waitlist.html']) writeFileSync(join(webDir, f), `<h1>${f}</h1>`);
for (const f of ['app.js', 'onboard.js', 'waitlist.js', 'styles.css']) writeFileSync(join(webDir, f), `// ${f}`);
mkdirSync(join(webDir, 'sub'));
afterAll(() => rmSync(webDir, { recursive: true, force: true }));

type Env = Record<string, string | undefined>;

function recorder() {
  const calls: { name: string; args: unknown[] }[] = [];
  const rec = (name: string) => (...args: unknown[]) => { calls.push({ name, args }); };
  const handlers: AppHandlers = {
    onboard: async (i) => { rec('onboard')(i); return { userId: 'u9' }; },
    inbound: async (i) => { rec('inbound')(i); },
    view: (userId) => { rec('view')(userId); return {} as UserView; },
    scenario: async (...a) => { rec('scenario')(...a); },
    setClock: async (iso) => { rec('setClock')(iso); },
    advanceClock: async (m) => { rec('advanceClock')(m); },
    reset: async (u) => { rec('reset')(u); },
    setWhatsApp: (...a) => { rec('setWhatsApp')(...a); },
    setIMessage: (...a) => { rec('setIMessage')(...a); },
    slowDown: async (i) => { rec('slowDown')(i); },
  };
  return { calls, handlers, count: (name: string) => calls.filter((c) => c.name === name).length };
}

function seed(store: Store) {
  for (const [userId, name, phone] of [['u1', 'Sam', ALLOWED], ['u2', 'Priya', OTHER]]) {
    store.put(newUserState({
      userId, name, phone, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
    }, []));
  }
}

/** A fake wall clock the tests move by hand. */
function wall(start = 1_800_000_000_000) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

async function boot(env: Env, o: { store?: Store; now?: () => number; logs?: string[]; onSubscriptionPaid?: (t: string) => Promise<void>; clock?: Clock } = {}) {
  const store = o.store ?? createStore();
  if (!o.store) seed(store);
  const rec = recorder();
  const app = await buildServer({
    // (Production readiness R5-6: the in-app waitlist routes exist only with WAITLIST_CHECKOUT_ENABLED=1; these pin them.)
    store, clock: o.clock ?? createClock('2026-11-09T09:00:00.000Z'), handlers: rec.handlers, env: { WAITLIST_CHECKOUT_ENABLED: '1', ...env }, webDir,
    waitlist: createWaitlist(), now: o.now, log: (l) => o.logs?.push(l),
    stripeFetch: (async () => new Response(JSON.stringify({ id: 'cs_test_abcdefghijkl', url: 'https://checkout.stripe.com/x' }), { status: 200 })) as typeof fetch,
    ...(o.onSubscriptionPaid ? { onSubscriptionPaid: o.onSubscriptionPaid } : {}),
  });
  return { app, store, ...rec };
}

// ---- every simulator / admin route -------------------------------------------------------------------------
interface R { name: string; method: 'GET' | 'POST'; url: string; payload?: object; html?: boolean }
const ADMIN_ROUTES: R[] = [
  { name: 'sign-up page /', method: 'GET', url: '/', html: true },
  { name: 'control panel /chat', method: 'GET', url: '/chat', html: true },
  { name: 'panel script app.js', method: 'GET', url: '/assets/app.js' },
  { name: 'sign-up script onboard.js', method: 'GET', url: '/assets/onboard.js' },
  { name: 'GET /api/start-links', method: 'GET', url: '/api/start-links' },
  { name: 'GET /api/personas', method: 'GET', url: '/api/personas' },
  { name: 'GET /api/scenarios', method: 'GET', url: '/api/scenarios' },
  { name: 'POST /api/onboard', method: 'POST', url: '/api/onboard', payload: { name: 'Eve', phone: '+447700900999', personaId: 'sam', consent: true, channel: 'whatsapp' } },
  { name: 'POST /api/sim/inbound', method: 'POST', url: '/api/sim/inbound', payload: { userId: 'u1', text: 'hello' } },
  { name: 'GET /api/users', method: 'GET', url: '/api/users' },
  { name: 'GET /api/users/:id/state', method: 'GET', url: '/api/users/u1/state' },
  { name: 'GET /api/users/:id/thread', method: 'GET', url: '/api/users/u1/thread' },
  { name: 'POST /api/users/:id/whatsapp', method: 'POST', url: '/api/users/u1/whatsapp', payload: { on: true } },
  { name: 'POST /api/users/:id/imessage', method: 'POST', url: '/api/users/u1/imessage', payload: { on: true } },
  { name: 'POST /api/scenario', method: 'POST', url: '/api/scenario', payload: { userId: 'u1', scenario: 'welcome' } },
  { name: 'GET /api/clock', method: 'GET', url: '/api/clock' },
  { name: 'POST /api/clock (set)', method: 'POST', url: '/api/clock', payload: { set: '2026-12-01T09:00:00.000Z' } },
  { name: 'POST /api/clock (advance)', method: 'POST', url: '/api/clock', payload: { advanceMinutes: 60 } },
  { name: 'POST /api/reset', method: 'POST', url: '/api/reset', payload: {} },
  { name: 'GET /api/stream', method: 'GET', url: '/api/stream?userId=u1' },
];
const send = (app: FastifyInstance, r: R, headers: Record<string, string> = {}) => {
  const h: Record<string, string> = { ...headers };
  if (r.html) h.accept = 'text/html';
  return app.inject({ method: r.method, url: r.url, headers: h, ...(r.payload ? { payload: r.payload } : {}) });
};

describe('the simulator and admin routes are not registered without SIMULATOR=1', () => {
  it.each(ADMIN_ROUTES)('$name is a 404, even with the admin secret', async (r) => {
    const t = await boot({});
    expect((await send(t.app, r)).statusCode).toBe(404);
    expect((await send(t.app, r, { 'x-admin-secret': ADMIN_SECRET })).statusCode).toBe(404);
    expect(t.calls).toHaveLength(0);
    expect(t.store.list()).toHaveLength(2);
    await t.app.close();
  });
  it('there is no log-in route either, and SIMULATOR=true or 0 does not count', async () => {
    for (const SIMULATOR of [undefined, '0', 'true', '']) {
      const t = await boot({ SIMULATOR, ADMIN_SECRET });
      expect((await t.app.inject({ method: 'POST', url: '/admin/login', payload: { secret: ADMIN_SECRET } })).statusCode).toBe(404);
      expect((await t.app.inject({ method: 'GET', url: '/api/users', headers: { 'x-admin-secret': ADMIN_SECRET } })).statusCode).toBe(404);
      await t.app.close();
    }
  });
  it('the public routes stay public', async () => {
    const t = await boot(PROVIDERS);
    const health = await t.app.inject({ method: 'GET', url: '/api/health' });
    expect(health.statusCode).toBe(200);
    // Hardening D2 (SRV-9): the public answer is ok, status and version only; the detail needs HEALTH_SECRET (health.spec.ts).
    expect(Object.keys(health.json()).sort()).toEqual(['ok', 'status', 'version']);
    expect((await t.app.inject({ method: 'GET', url: '/waitlist' })).body).toContain('waitlist.html');
    expect((await t.app.inject({ method: 'GET', url: '/assets/waitlist.js' })).statusCode).toBe(200);
    expect((await t.app.inject({ method: 'GET', url: '/assets/styles.css' })).statusCode).toBe(200);
    await t.app.close();
  });
});

describe('with SIMULATOR=1 every admin route needs the admin secret', () => {
  it.each(ADMIN_ROUTES)('$name refuses with no secret and with a wrong one (401), and changes nothing', async (r) => {
    const t = await boot(SIM);
    const none = await send(t.app, r);
    expect(none.statusCode).toBe(r.url.startsWith('/assets/') ? 404 : 401);
    for (const wrong of <Record<string, string>[]>[{ 'x-admin-secret': 'nope' }, { authorization: 'Bearer nope' }, { authorization: ADMIN_SECRET }, { cookie: 'stash_admin=nope' }]) {
      expect((await send(t.app, r, wrong)).statusCode, JSON.stringify(wrong)).toBe(r.url.startsWith('/assets/') ? 404 : 401);
    }
    expect(t.calls).toHaveLength(0);
    expect(t.store.list()).toHaveLength(2);
    await t.app.close();
  });

  it.each(ADMIN_ROUTES.filter((r) => r.url !== '/api/stream?userId=u1'))('$name works with the secret as a header or a bearer token', async (r) => {
    const t = await boot(SIM);
    for (const headers of <Record<string, string>[]>[{ 'x-admin-secret': ADMIN_SECRET }, { authorization: `Bearer ${ADMIN_SECRET}` }]) {
      const res = await send(t.app, r, headers);
      expect(res.statusCode, r.name).toBeLessThan(300);
    }
    await t.app.close();
  });

  it('a refusal gives a plain 401 page with a log-in form for a browser, and JSON for everything else', async () => {
    const t = await boot(SIM);
    const page = await t.app.inject({ method: 'GET', url: '/', headers: { accept: 'text/html' } });
    expect(page.statusCode).toBe(401);
    expect(page.body).toContain('name="secret"');
    expect(page.body).not.toContain(ADMIN_SECRET);
    const api = await t.app.inject({ method: 'GET', url: '/api/users' });
    expect(api.json()).toEqual({ error: 'The admin secret is needed for this.' });
  });

  it('the secret is never accepted in a URL, so it cannot end up in a log', async () => {
    const t = await boot(SIM);
    for (const url of [`/api/users?secret=${ADMIN_SECRET}`, `/api/users?admin_secret=${ADMIN_SECRET}`, `/api/stream?userId=u1&secret=${ADMIN_SECRET}`]) {
      expect((await t.app.inject({ method: 'GET', url })).statusCode, url).toBe(401);
    }
  });

  it('logging in sets an HttpOnly, SameSite=Strict cookie that is not the secret, and the cookie opens pages, scripts, API and stream', async () => {
    const t = await boot(SIM);
    const bad = await t.app.inject({ method: 'POST', url: '/admin/login', payload: { secret: 'wrong' } });
    expect(bad.statusCode).toBe(401);
    expect(bad.headers['set-cookie']).toBeUndefined();
    const ok = await t.app.inject({ method: 'POST', url: '/admin/login', payload: { secret: ADMIN_SECRET } });
    expect(ok.statusCode).toBe(200);
    const set = String(ok.headers['set-cookie']);
    expect(set).toContain('HttpOnly');
    expect(set).toContain('SameSite=Strict');
    expect(set).not.toContain(ADMIN_SECRET);
    const cookie = set.split(';')[0];
    expect((await t.app.inject({ method: 'GET', url: '/api/users', headers: { cookie } })).statusCode).toBe(200);
    expect((await t.app.inject({ method: 'GET', url: '/', headers: { cookie } })).statusCode).toBe(200);
    expect((await t.app.inject({ method: 'GET', url: '/assets/app.js', headers: { cookie } })).statusCode).toBe(200);
    expect((await t.app.inject({ method: 'GET', url: '/assets/onboard.js', headers: { cookie } })).statusCode).toBe(200);
    // The sign-up page form posts urlencoded and is sent back to the panel.
    const form = await t.app.inject({
      method: 'POST', url: '/admin/login', payload: `secret=${encodeURIComponent(ADMIN_SECRET)}`,
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
    });
    expect(form.statusCode).toBe(303);
    expect(form.headers.location).toBe('/');
    await t.app.close();
  });

  it('too many wrong secrets from one address are turned away (429) until the minute passes', async () => {
    const w = wall();
    const t = await boot(SIM, { now: w.now });
    for (let i = 0; i < 10; i++) expect((await t.app.inject({ method: 'GET', url: '/api/users', headers: { 'x-admin-secret': `guess${i}` } })).statusCode).toBe(401);
    const blocked = await t.app.inject({ method: 'GET', url: '/api/users', headers: { 'x-admin-secret': ADMIN_SECRET } });
    expect(blocked.statusCode).toBe(429);
    expect((await t.app.inject({ method: 'POST', url: '/admin/login', payload: { secret: ADMIN_SECRET } })).statusCode).toBe(429);
    w.advance(61_000);
    expect((await t.app.inject({ method: 'GET', url: '/api/users', headers: { 'x-admin-secret': ADMIN_SECRET } })).statusCode).toBe(200);
    await t.app.close();
  });

  it('never logs the secret or a wrong guess', async () => {
    const logs: string[] = [];
    const t = await boot(SIM, { logs });
    await t.app.inject({ method: 'GET', url: '/api/users', headers: { 'x-admin-secret': 'guess-me-not' } });
    await t.app.inject({ method: 'POST', url: '/admin/login', payload: { secret: 'guess-me-not' } });
    expect(logs.join('\n')).not.toMatch(/guess-me-not|test-admin-secret/);
  });
});

describe('SIMULATOR=1 without a usable ADMIN_SECRET: the server refuses to start', () => {
  it.each([[undefined], [''], ['short'], ['x'.repeat(ADMIN_SECRET_MIN_LENGTH - 1)]])('buildServer rejects ADMIN_SECRET=%j', async (secret) => {
    await expect(boot({ SIMULATOR: '1', ADMIN_SECRET: secret })).rejects.toThrow(/ADMIN_SECRET/);
    expect(adminSecretProblem({ SIMULATOR: '1', ADMIN_SECRET: secret })).toMatch(/will not start/);
  });
  it('a good secret of the minimum length starts', async () => {
    const t = await boot({ SIMULATOR: '1', ADMIN_SECRET: 'x'.repeat(ADMIN_SECRET_MIN_LENGTH) });
    await t.app.close();
    expect(adminSecretProblem({ ADMIN_SECRET: 'x'.repeat(ADMIN_SECRET_MIN_LENGTH) })).toBeNull();
  });
  it('compares secrets in constant time (equal and unequal, any length)', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
    expect(safeEqual('', 'a')).toBe(false);
  });
});

// ---- "pretend I paid" ------------------------------------------------------------------------------------
describe('POST /pay/:token/test (the pretend-I-paid route)', () => {
  async function pay(env: Env) {
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: BASE };
    const app = fastify();
    await app.register(formbody);
    registerLinkRoutes(app, { deps, providers: createProviders({}, globalThis.fetch as typeof fetch, () => clock.now()), env, baseUrl: BASE });
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: ALLOWED, personaId: 'bank', consent: true, email: 'sam@example.com' });
    const token = store.require(userId).profile.payToken!;
    return { app, store, userId, token };
  }

  it('is off (404) unless SIMULATOR=1, even with the secret, and the page draws no button', async () => {
    const t = await pay({ ADMIN_SECRET });
    expect((await t.app.inject({ method: 'POST', url: `/pay/${t.token}/test`, headers: { 'x-admin-secret': ADMIN_SECRET } })).statusCode).toBe(404);
    expect(t.store.require(t.userId).profile.paidAt).toBeUndefined();
    const page = await t.app.inject({ method: 'GET', url: `/pay/${t.token}` });
    expect(page.body).not.toContain('Pretend I paid');
  });
  it('needs the admin secret with SIMULATOR=1 (401 without or with a wrong one) and marks paid with it', async () => {
    const t = await pay(SIM);
    expect((await t.app.inject({ method: 'POST', url: `/pay/${t.token}/test` })).statusCode).toBe(401);
    expect((await t.app.inject({ method: 'POST', url: `/pay/${t.token}/test`, headers: { 'x-admin-secret': 'nope' } })).statusCode).toBe(401);
    expect(t.store.require(t.userId).profile.paidAt).toBeUndefined();
    const ok = await t.app.inject({ method: 'POST', url: `/pay/${t.token}/test`, headers: { 'x-admin-secret': ADMIN_SECRET } });
    expect(ok.statusCode).toBe(200);
    expect(t.store.require(t.userId).profile.paidAt).toBeDefined();
  });
  it('stays off with SIMULATOR=1 when ALLOW_TEST_PAY=0', async () => {
    const t = await pay({ ...SIM, ALLOW_TEST_PAY: '0' });
    expect((await t.app.inject({ method: 'POST', url: `/pay/${t.token}/test`, headers: { 'x-admin-secret': ADMIN_SECRET } })).statusCode).toBe(404);
  });
  it('refuses to start with SIMULATOR=1 and no admin secret', async () => {
    await expect(pay({ SIMULATOR: '1' })).rejects.toThrow(/ADMIN_SECRET/);
  });
});

// ---- webhooks ---------------------------------------------------------------------------------------------
const twilioParams = (sid: string, from = ALLOWED, body = 'what can I spend today?') =>
  ({ From: `whatsapp:${from}`, To: 'whatsapp:+14155238886', Body: body, MessageSid: sid, NumMedia: '0' });
const twilio = (app: FastifyInstance, p: Record<string, string>, sig = computeSignature(TWILIO_TOKEN, `${BASE}/webhooks/twilio`, p)) =>
  app.inject({
    method: 'POST', url: '/webhooks/twilio',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-twilio-signature': sig },
    payload: new URLSearchParams(p).toString(),
  });

describe('Twilio webhook', () => {
  it('refuses a missing, wrong or tampered signature (403) and changes nothing', async () => {
    const t = await boot(PROVIDERS);
    const p = twilioParams('SM1');
    expect((await t.app.inject({ method: 'POST', url: '/webhooks/twilio', headers: { 'content-type': 'application/x-www-form-urlencoded' }, payload: new URLSearchParams(p).toString() })).statusCode).toBe(403);
    expect((await twilio(t.app, p, 'AAAA')).statusCode).toBe(403);
    expect((await twilio(t.app, { ...p, Body: 'tampered' }, computeSignature(TWILIO_TOKEN, `${BASE}/webhooks/twilio`, p))).statusCode).toBe(403);
    expect(t.count('inbound')).toBe(0);
    expect(t.store.getMeta().seenWebhookIds).toBeUndefined();
  });
  it('a live server (no SIMULATOR) with no PUBLIC_BASE_URL refuses every Twilio webhook, even one signed for its own Host', async () => {
    const t = await boot({ ...PROVIDERS, PUBLIC_BASE_URL: undefined });
    const p = twilioParams('SM2');
    const sig = computeSignature(TWILIO_TOKEN, 'http://localhost:80/webhooks/twilio', p);
    const res = await t.app.inject({
      method: 'POST', url: '/webhooks/twilio', headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-twilio-signature': sig, host: 'localhost:80' },
      payload: new URLSearchParams(p).toString(),
    });
    expect(res.statusCode).toBe(403);
    expect(t.count('inbound')).toBe(0);
  });
  it('a repeat of the same MessageSid is answered 200 and does nothing, also after a restart', async () => {
    const store = createStore();
    seed(store);
    const w = wall();
    const a = await boot(PROVIDERS, { store, now: w.now });
    const p = twilioParams('SMdup');
    expect((await twilio(a.app, p)).statusCode).toBe(200);
    const again = await twilio(a.app, p);
    expect(again.statusCode).toBe(200);
    expect(again.body).toBe('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
    expect(a.count('inbound')).toBe(1);
    await a.app.close();
    // A restart keeps the memory (it lives in the store).
    const b = await boot(PROVIDERS, { store, now: w.now });
    expect((await twilio(b.app, p)).statusCode).toBe(200);
    expect(b.count('inbound')).toBe(0);
    // A different MessageSid is a new message. // (A different text: the same words again within 30 seconds are a duplicate, server/dedupe.ts.)
    await twilio(b.app, twilioParams('SMnew', ALLOWED, 'and my bills?'));
    expect(b.count('inbound')).toBe(1);
  });
  it('forgets a MessageSid after the age limit', async () => {
    const w = wall();
    // The server's clock moves with the wall clock: the identical request a week later is far outside the duplicate-text window too, so
    // only the replay guard could refuse it (and it has forgotten the MessageSid).
    const clock = createClock(new Date(w.now()).toISOString());
    const t = await boot(PROVIDERS, { now: w.now, clock });
    const p = twilioParams('SMold');
    await twilio(t.app, p);
    expect(t.count('inbound')).toBe(1);
    await twilio(t.app, p); // still remembered: refused
    expect(t.count('inbound')).toBe(1);
    w.advance(SEEN_ID_TTL_MS + 1000);
    clock.set(new Date(w.now()).toISOString());
    await twilio(t.app, p); // the very same request, replayed
    expect(t.count('inbound')).toBe(2);
  });
  it('drops texts past 30 a minute from one number, says "slow down" once (hardening A2), and other numbers are unaffected', async () => {
    const w = wall();
    const logs: string[] = [];
    const t = await boot(PROVIDERS, { now: w.now, logs });
    for (let i = 0; i < INBOUND_PER_SENDER.limit + 5; i++) {
      const r = await twilio(t.app, twilioParams(`SMflood${i}`, ALLOWED, `what can I spend today? (${i})`)); // (A different text: the same words again within 30 seconds are a duplicate, server/dedupe.ts.)
      expect(r.statusCode).toBe(200);
      expect(r.body).toBe('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
    }
    expect(t.count('inbound')).toBe(INBOUND_PER_SENDER.limit);
    // Hardening A2 (LLM-12): five texts were dropped, and the person is told once, not five times.
    expect(t.calls.filter((c) => c.name === 'slowDown').map((c) => c.args[0])).toEqual([{ phone: ALLOWED, channel: 'whatsapp' }]);
    await twilio(t.app, twilioParams('SMother', OTHER));
    expect(t.count('inbound')).toBe(INBOUND_PER_SENDER.limit + 1);
    expect(t.count('slowDown')).toBe(1);
    expect(logs.some((l) => l.includes('rate limit'))).toBe(true);
    expect(logs.join('\n')).not.toContain('what can I spend');
    w.advance(61_000);
    await twilio(t.app, twilioParams('SMlater', ALLOWED, 'what can I spend today? (later)'));
    expect(t.count('inbound')).toBe(INBOUND_PER_SENDER.limit + 2);
    expect(t.count('slowDown')).toBe(1);
  });
});

const loop = (app: FastifyInstance, body: object, auth: string | null = LOOP_SECRET) =>
  app.inject({ method: 'POST', url: '/webhooks/loopmessage', headers: auth ? { authorization: auth } : {}, payload: body });
const loopText = (extra: object = {}, contact = ALLOWED) => ({ event: 'message_inbound', contact, text: 'how much today?', ...extra });

describe('LoopMessage webhook', () => {
  it('refuses a missing or wrong secret, and refuses everything when no secret is configured (403)', async () => {
    const t = await boot(PROVIDERS);
    expect((await loop(t.app, loopText(), null)).statusCode).toBe(403);
    expect((await loop(t.app, loopText(), 'wrong')).statusCode).toBe(403);
    const none = await boot({ ...PROVIDERS, LOOPMESSAGE_WEBHOOK_SECRET: undefined });
    expect((await loop(none.app, loopText(), LOOP_SECRET)).statusCode).toBe(403);
    expect((await loop(none.app, loopText(), '')).statusCode).toBe(403);
    expect(t.count('inbound') + none.count('inbound')).toBe(0);
    expect(t.store.getMeta().seenWebhookIds).toBeUndefined();
  });
  it('a repeated webhook_id is ignored (persisted), and so is the same message under a new webhook_id', async () => {
    const store = createStore();
    seed(store);
    const a = await boot(PROVIDERS, { store });
    expect((await loop(a.app, loopText({ webhook_id: 'w1', message_id: 'm1' }))).json()).toEqual({ ok: true });
    await loop(a.app, loopText({ webhook_id: 'w1', message_id: 'm1' }));
    await loop(a.app, loopText({ webhook_id: 'w2', message_id: 'm1' }));
    expect(a.count('inbound')).toBe(1);
    await a.app.close();
    const b = await boot(PROVIDERS, { store });
    await loop(b.app, loopText({ webhook_id: 'w1', message_id: 'm1' }));
    expect(b.count('inbound')).toBe(0);
    await loop(b.app, loopText({ webhook_id: 'w3', message_id: 'm2', text: 'and my bills?' })); // (A different text: the same words again within 30 seconds are a duplicate, server/dedupe.ts.)
    expect(b.count('inbound')).toBe(1);
  });
  it('drops texts past 30 a minute from one number, and still answers 200', async () => {
    const w = wall();
    const t = await boot(PROVIDERS, { now: w.now });
    for (let i = 0; i < INBOUND_PER_SENDER.limit + 3; i++) {
      expect((await loop(t.app, loopText({ webhook_id: `wf${i}`, message_id: `mf${i}`, text: `how much today? (${i})` }))).statusCode).toBe(200); // (A different text: the same words again within 30 seconds are a duplicate, server/dedupe.ts.)
    }
    expect(t.count('inbound')).toBe(INBOUND_PER_SENDER.limit);
    expect(t.calls.filter((c) => c.name === 'slowDown').map((c) => c.args[0])).toEqual([{ phone: ALLOWED, channel: 'imessage' }]);
    w.advance(61_000);
    await loop(t.app, loopText({ webhook_id: 'wlater', message_id: 'mlater', text: 'how much today? (later)' }));
    expect(t.count('inbound')).toBe(INBOUND_PER_SENDER.limit + 1);
    // A new window, a new flood: one more line.
    for (let i = 0; i < INBOUND_PER_SENDER.limit + 2; i++) await loop(t.app, loopText({ webhook_id: `wg${i}`, message_id: `mg${i}`, text: `how much today? (g${i})` }));
    expect(t.count('slowDown')).toBe(2);
  });
});

const stripeEvent = (id: string | undefined, token = 'tok_abc') => JSON.stringify({
  ...(id ? { id } : {}), type: 'checkout.session.completed',
  data: { object: { id: 'cs_test_abcdefghijkl', mode: 'subscription', metadata: { stash_pay_token: token } } },
});
const stripe = (app: FastifyInstance, raw: string, header?: string) =>
  app.inject({ method: 'POST', url: '/webhooks/stripe', payload: raw, headers: { 'content-type': 'application/json', ...(header ? { 'stripe-signature': header } : {}) } });
const nowS = () => Math.floor(Date.now() / 1000);

describe('Stripe webhook', () => {
  it('refuses no signature, a wrong secret, a tampered body and a stale timestamp, and changes nothing', async () => {
    const paid: string[] = [];
    const t = await boot(PROVIDERS, { onSubscriptionPaid: async (tok) => { paid.push(tok); } });
    const raw = stripeEvent('evt_1');
    expect((await stripe(t.app, raw)).statusCode).toBe(400);
    expect((await stripe(t.app, raw, signStripePayload(raw, 'whsec_wrong', nowS()))).statusCode).toBe(400);
    expect((await stripe(t.app, raw.replace('tok_abc', 'tok_evil'), signStripePayload(raw, WHSEC, nowS()))).statusCode).toBe(400);
    expect((await stripe(t.app, raw, signStripePayload(raw, WHSEC, nowS() - 301))).statusCode).toBe(400);
    expect((await stripe(t.app, raw, signStripePayload(raw, WHSEC, nowS() + 301))).statusCode).toBe(400);
    expect((await stripe(t.app, raw, `t=${nowS()}`)).statusCode).toBe(400);
    expect(paid).toEqual([]);
    expect(t.store.getMeta().seenWebhookIds).toBeUndefined();
  });
  it('refuses everything when no endpoint secret is configured (503)', async () => {
    const t = await boot({ ...PROVIDERS, STRIPE_WEBHOOK_SECRET: undefined });
    const raw = stripeEvent('evt_2');
    expect((await stripe(t.app, raw, signStripePayload(raw, WHSEC, nowS()))).statusCode).toBe(503);
  });
  it('a signed event is handled once: the same event.id again is 200 and does nothing', async () => {
    const paid: string[] = [];
    const store = createStore();
    seed(store);
    const t = await boot(PROVIDERS, { store, onSubscriptionPaid: async (tok) => { paid.push(tok); } });
    const raw = stripeEvent('evt_dup');
    const header = signStripePayload(raw, WHSEC, nowS());
    expect((await stripe(t.app, raw, header)).json()).toEqual({ received: true });
    expect((await stripe(t.app, raw, header)).json()).toEqual({ received: true });
    expect((await stripe(t.app, raw, signStripePayload(raw, WHSEC, nowS()))).statusCode).toBe(200); // a fresh signature over the same event
    expect(paid).toEqual(['tok_abc']);
    // After a restart, still ignored; a different event is handled.
    const again = await boot(PROVIDERS, { store, onSubscriptionPaid: async (tok) => { paid.push(tok); } });
    await stripe(again.app, raw, signStripePayload(raw, WHSEC, nowS()));
    expect(paid).toEqual(['tok_abc']);
    const other = stripeEvent('evt_other', 'tok_two');
    await stripe(again.app, other, signStripePayload(other, WHSEC, nowS()));
    expect(paid).toEqual(['tok_abc', 'tok_two']);
  });
  it('a bad signature does not use up an event id', async () => {
    const paid: string[] = [];
    const t = await boot(PROVIDERS, { onSubscriptionPaid: async (tok) => { paid.push(tok); } });
    const raw = stripeEvent('evt_poison');
    await stripe(t.app, raw, signStripePayload(raw, 'whsec_wrong', nowS()));
    await stripe(t.app, raw, signStripePayload(raw, WHSEC, nowS()));
    expect(paid).toEqual(['tok_abc']);
  });
});

describe('the replay memory', () => {
  it('is bounded: past the cap the oldest ids are forgotten', () => {
    const store = createStore();
    const w = wall();
    const guard = createReplayGuard(store, w.now, { max: 3 });
    for (let i = 0; i < 5; i++) { expect(guard.firstTime('twilio', `id${i}`)).toBe(true); w.advance(1000); }
    expect(Object.keys(store.getMeta().seenWebhookIds ?? {})).toHaveLength(3);
    expect(guard.firstTime('twilio', 'id4')).toBe(false); // newest kept
    expect(guard.firstTime('twilio', 'id0')).toBe(true); // oldest forgotten
    expect(MAX_SEEN_IDS).toBeGreaterThan(100);
  });
  it('keeps providers apart and ages ids out', () => {
    const store = createStore();
    const w = wall();
    const guard = createReplayGuard(store, w.now, { ttlMs: 10_000 });
    expect(guard.firstTime('twilio', 'x')).toBe(true);
    expect(guard.firstTime('loopmessage', 'x')).toBe(true);
    expect(guard.firstTime('twilio', 'x')).toBe(false);
    w.advance(10_001);
    expect(guard.firstTime('twilio', 'x')).toBe(true);
  });
});

// ---- sign-up rate limits -------------------------------------------------------------------------------------
describe('rate limits on sign-up', () => {
  const onboard = (app: FastifyInstance, phone: string, ip = '10.0.0.1') =>
    app.inject({
      method: 'POST', url: '/api/onboard', remoteAddress: ip, headers: { 'x-admin-secret': ADMIN_SECRET },
      payload: { name: 'Eve', phone, personaId: 'sam', consent: true, channel: 'whatsapp' },
    });

  it('allows 10 sign-ups an hour per address, then 429 with no sign-up, and recovers after the hour', async () => {
    const w = wall();
    const t = await boot(SIM, { now: w.now });
    for (let i = 0; i < SIGNUP_PER_IP.limit; i++) expect((await onboard(t.app, `+4477009${String(10000 + i).slice(1)}`)).statusCode, `sign-up ${i}`).toBe(200);
    const over = await onboard(t.app, '+447700911111');
    expect(over.statusCode).toBe(429);
    expect(over.json().error).toMatch(/^That is too many tries/);
    expect(t.count('onboard')).toBe(SIGNUP_PER_IP.limit);
    expect((await onboard(t.app, '+447700911111', '10.0.0.2')).statusCode).toBe(200); // another address
    w.advance(SIGNUP_PER_IP.windowMs + 1000);
    expect((await onboard(t.app, '+447700922222')).statusCode).toBe(200);
  });
  it('allows 3 sign-ups an hour per phone number, however it is written, from any address', async () => {
    const w = wall();
    const t = await boot(SIM, { now: w.now });
    const writings = ['+447700900777', '07700 900777', '+44 7700 900777'];
    for (let i = 0; i < SIGNUP_PER_PHONE.limit; i++) expect((await onboard(t.app, writings[i], `10.0.1.${i}`)).statusCode).toBe(200);
    expect((await onboard(t.app, '0044 7700 900777', '10.0.1.99')).statusCode).toBe(429);
    expect(t.count('onboard')).toBe(SIGNUP_PER_PHONE.limit);
    expect((await onboard(t.app, '+447700900778', '10.0.1.99')).statusCode).toBe(200); // another number
    w.advance(SIGNUP_PER_PHONE.windowMs + 1000);
    expect((await onboard(t.app, '+447700900777', '10.0.1.99')).statusCode).toBe(200);
  });
  it('limits the waitlist checkout per address and per phone too', async () => {
    const w = wall();
    const t = await boot(PROVIDERS, { now: w.now });
    const checkout = (phone: string, ip: string) => t.app.inject({ method: 'POST', url: '/api/waitlist/checkout', remoteAddress: ip, payload: { phone } });
    for (let i = 0; i < 5; i++) expect((await checkout('07700 900123', `10.0.2.${i}`)).statusCode).toBe(200);
    expect((await checkout('07700 900123', '10.0.2.50')).statusCode).toBe(429);
    for (let i = 0; i < 5; i++) expect((await checkout(`0770090${1000 + i}`, '10.0.3.1')).statusCode).toBe(200);
    expect((await checkout('07700 902000', '10.0.3.1')).statusCode).toBe(200); // 6th for this address
    for (let i = 0; i < 4; i++) await checkout(`0770090${3000 + i}`, '10.0.3.1');
    expect((await checkout('07700 904000', '10.0.3.1')).statusCode).toBe(429); // 11th for this address
    w.advance(60 * 60 * 1000 + 1000);
    expect((await checkout('07700 900123', '10.0.2.50')).statusCode).toBe(200);
  });
});

describe('the rate limiter', () => {
  it('counts only accepted hits, reports when to retry, and stays bounded', () => {
    const w = wall();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: w.now });
    expect(rl.take('a').ok).toBe(true);
    expect(rl.take('a').ok).toBe(true);
    const no = rl.take('a');
    expect(no).toEqual({ ok: false, retryAfterMs: 1000 });
    w.advance(600);
    expect(rl.take('a').ok).toBe(false);
    w.advance(401);
    expect(rl.take('a').ok).toBe(true); // the first two aged out; refused hits never counted
    expect(rl.peek('a')).toBe(true);
    rl.record('b'); rl.record('b');
    expect(rl.peek('b')).toBe(false);
    for (let i = 0; i < 10_050; i++) rl.take(`k${i}`);
    expect(rl.take('k10049').ok).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Task 3.3: the leftovers. Panel HTML shells, one trusted proxy hop, provider send timeouts.
// ---------------------------------------------------------------------------------------------------------------------
describe('the panel HTML shells are not public assets (task 3.3)', () => {
  const SHELLS = ['chat.html', 'onboard.html'];
  const VARIANTS = (f: string) => [`/assets/${f}`, `/assets/${f.toUpperCase()}`, `/assets/%63${f.slice(1)}`, `/assets//${f}`, `/assets/./${f}`, `/assets/sub/../${f}`, `/assets/${f}?x=1`];

  it.each(SHELLS)('/assets/%s is a 404 without SIMULATOR=1, whatever the spelling, and with the secret too', async (f) => {
    const t = await boot({});
    for (const url of VARIANTS(f)) {
      // A refusal (404, or 400 for an odd spelling the static server rejects itself), and never the page.
      for (const headers of [{}, { 'x-admin-secret': ADMIN_SECRET }]) {
        const res = await t.app.inject({ method: 'GET', url, headers });
        expect([400, 404], `${url} ${JSON.stringify(headers)}`).toContain(res.statusCode);
        expect(res.body, url).not.toContain(`<h1>${f}</h1>`);
      }
      expect((await t.app.inject({ method: 'GET', url: `/assets/${f}` })).statusCode).toBe(404);
    }
    await t.app.close();
  });
  it.each(SHELLS)('/assets/%s with SIMULATOR=1 is a 404 without the secret and served with it', async (f) => {
    const t = await boot(SIM);
    for (const url of VARIANTS(f)) {
      const none = await t.app.inject({ method: 'GET', url });
      expect([400, 404], url).toContain(none.statusCode);
      expect(none.body, url).not.toContain(`<h1>${f}</h1>`);
    }
    const ok = await t.app.inject({ method: 'GET', url: `/assets/${f}`, headers: { 'x-admin-secret': ADMIN_SECRET } });
    expect(ok.statusCode).toBe(200);
    expect(ok.body).toContain(`<h1>${f}</h1>`);
    await t.app.close();
  });
  it('the public assets (waitlist page scripts and styles) stay public, and / and /chat still open for an admin', async () => {
    const t = await boot(SIM);
    for (const f of ['waitlist.js', 'styles.css']) expect((await t.app.inject({ method: 'GET', url: `/assets/${f}` })).statusCode, f).toBe(200);
    expect((await t.app.inject({ method: 'GET', url: '/waitlist' })).statusCode).toBe(200);
    for (const url of ['/', '/chat']) {
      expect((await t.app.inject({ method: 'GET', url, headers: { 'x-admin-secret': ADMIN_SECRET, accept: 'text/html' } })).statusCode, url).toBe(200);
    }
    await t.app.close();
  });
});

describe('TRUST_PROXY is a hop count, never the left-most X-Forwarded-For (task 3.3)', () => {
  const checkout = (app: FastifyInstance, phone: string, forwardedFor: string, remoteAddress = '10.0.0.1') =>
    app.inject({ method: 'POST', url: '/api/waitlist/checkout', remoteAddress, headers: { 'x-forwarded-for': forwardedFor }, payload: { phone } });

  it('with one trusted hop a caller who writes a different left-most address each time still shares one limit', async () => {
    const t = await boot({ ...PROVIDERS, TRUST_PROXY: '1' });
    // The proxy (10.0.0.1) appends the address it saw (203.0.113.9) on the right. The caller wrote the left part.
    for (let i = 0; i < WAITLIST_PER_IP.limit; i++) expect((await checkout(t.app, `0770090${2000 + i}`, `6.6.6.${i}, 203.0.113.9`)).statusCode, `request ${i}`).toBe(200);
    expect((await checkout(t.app, '07700 903000', '6.6.6.200, 203.0.113.9')).statusCode).toBe(429);
    // A different real caller behind the same proxy is not affected.
    expect((await checkout(t.app, '07700 903001', '6.6.6.200, 198.51.100.7')).statusCode).toBe(200);
    await t.app.close();
  });
  it('without TRUST_PROXY the header is ignored altogether: every caller is the connection address', async () => {
    for (const TRUST_PROXY of [undefined, '', '0', 'false', 'yes', '-1', '1.5', '99']) {
      const t = await boot({ ...PROVIDERS, TRUST_PROXY });
      for (let i = 0; i < WAITLIST_PER_IP.limit; i++) expect((await checkout(t.app, `0770090${2000 + i}`, `6.6.6.${i}`)).statusCode, `${TRUST_PROXY} ${i}`).toBe(200);
      expect((await checkout(t.app, '07700 903000', '6.6.6.250')).statusCode, String(TRUST_PROXY)).toBe(429);
      await t.app.close();
    }
  });
  it('TRUST_PROXY=2 trusts two hops: the address two entries from the right is the caller', async () => {
    const t = await boot({ ...PROVIDERS, TRUST_PROXY: '2' });
    for (let i = 0; i < WAITLIST_PER_IP.limit; i++) expect((await checkout(t.app, `0770090${2000 + i}`, `6.6.6.${i}, 203.0.113.9, 10.0.0.2`)).statusCode).toBe(200);
    expect((await checkout(t.app, '07700 903000', '7.7.7.7, 203.0.113.9, 10.0.0.2')).statusCode).toBe(429);
    expect((await checkout(t.app, '07700 903001', '7.7.7.7, 203.0.113.77, 10.0.0.2')).statusCode).toBe(200);
    await t.app.close();
  });
  it('parses the setting: a clear hop count, true as one, anything else as none', () => {
    expect([undefined, '', '0', '1', ' 2 ', 'true', 'TRUE', 'false', 'on', '-1', '2.5', '5', '6', 'abc'].map(trustProxyHops))
      .toEqual([false, false, false, 1, 2, 1, 1, false, false, false, false, 5, false, false]);
    expect(trustProxyFn('0')).toBe(false);
    const fn = trustProxyFn('2') as (a: string, hop: number) => boolean;
    expect([fn('x', 0), fn('x', 1), fn('x', 2)]).toEqual([true, true, false]);
  });
});

describe('a send to a provider cannot hang for ever (task 3.3)', () => {
  const stuck = () => {
    const calls: string[] = [];
    // Never answers, and ignores the abort signal, as a proxy or a broken client can.
    const fn = ((url: string) => { calls.push(url); return new Promise<Response>(() => {}); }) as unknown as typeof fetch;
    return { calls, fn };
  };
  const headersThenHang = () => (async () => ({ ok: true, status: 200, json: () => new Promise(() => {}) })) as unknown as typeof fetch;

  it('Twilio and LoopMessage give up after SEND_TIMEOUT_MS and report a failed send with a short code', async () => {
    vi.useFakeTimers();
    try {
      for (const run of [
        (f: typeof fetch) => sendWhatsApp({ accountSid: 'ACx', authToken: 'tok', from: '+14155238886' }, ALLOWED, 'hi', f),
        (f: typeof fetch) => sendIMessage({ apiKey: 'key' }, ALLOWED, 'hi', f),
      ]) {
        for (const fetchImpl of [stuck().fn, headersThenHang()]) {
          let settled: { ok: boolean; error?: string; code?: string } | undefined;
          void run(fetchImpl).then((r) => { settled = r; });
          await vi.advanceTimersByTimeAsync(SEND_TIMEOUT_MS - 1);
          expect(settled).toBeUndefined();
          await vi.advanceTimersByTimeAsync(2);
          expect(settled).toMatchObject({ ok: false, code: 'timed out' });
          expect(settled?.error).toContain('timed out');
        }
      }
    } finally { vi.useRealTimers(); }
  });

  function imessageWorld(fetchImpl: typeof fetch, o: { recentlyTexted: boolean }) {
    const store = createStore();
    const clock = createClock('2026-11-09T10:00:00.000Z');
    const state = newUserState({ userId: 'u1', name: 'Sam', phone: ALLOWED, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []);
    state.flags.channel = 'imessage';
    state.flags.sendToIMessage = true;
    state.flags.lastIMessageAt = o.recentlyTexted ? '2026-11-09T09:30:00.000Z' : '2026-11-01T09:30:00.000Z';
    store.put(state);
    const logs: string[] = [];
    const env = { LOOPMESSAGE_API_KEY: 'loop-key', ALLOWED_IMESSAGE_NUMBERS: ALLOWED };
    const send = createSender({ store, clock, env, fetchImpl, log: (l) => logs.push(l), pacer: createPacer(0) });
    return { store, clock, send, logs };
  }

  it('a held message whose send hangs is recorded as failed, the next one still goes, and nothing is sent twice', async () => {
    vi.useFakeTimers();
    try {
      const f = stuck();
      const w = imessageWorld(f.fn, { recentlyTexted: true });
      for (const text of ['welcome one', 'question two']) {
        const m = recordOutbound(w.store, w.clock, 'u1', 'welcome', text);
        recordDelivery(w.store, 'u1', m.id, { channel: 'imessage', ok: false, status: 'held' });
      }
      let flushed: number | undefined;
      void w.send.flushHeld('u1').then((n) => { flushed = n; });
      await vi.advanceTimersByTimeAsync(SEND_TIMEOUT_MS * 2 + 10);
      expect(flushed).toBe(2); // the flush finished: one hung send did not hold the other
      expect(f.calls).toHaveLength(2); // each message was sent once, none retried
      const outbox = w.store.require('u1').outbox;
      for (const m of outbox) expect(m.delivery, m.text).toMatchObject({ channel: 'imessage', ok: false });
      for (const m of outbox) expect(m.delivery?.error, m.text).toContain('timed out');
      expect(outbox.some((m) => m.delivery?.status === 'held' || m.delivery?.status === 'sending')).toBe(false);
      // A later flush finds nothing held: the failed ones are not retried.
      expect(await w.send.flushHeld('u1')).toBe(0);
      await vi.advanceTimersByTimeAsync(SEND_TIMEOUT_MS * 3);
      expect(f.calls).toHaveLength(2);
      expect(w.logs.join('\n')).toMatch(/failed \(timed out\)/);
    } finally { vi.useRealTimers(); }
  });

  it('one hung paced iMessage does not stall the person\'s queue: the next one is tried after the timeout', async () => {
    vi.useFakeTimers();
    try {
      const f = stuck();
      const w = imessageWorld(f.fn, { recentlyTexted: false });
      void w.send('u1', 'reply', 'first');
      void w.send('u1', 'reply', 'second');
      await vi.advanceTimersByTimeAsync(1);
      expect(f.calls).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(SEND_TIMEOUT_MS + 1);
      expect(f.calls).toHaveLength(2); // the second went once the first gave up
      await vi.advanceTimersByTimeAsync(SEND_TIMEOUT_MS + 1);
      expect(f.calls).toHaveLength(2); // and neither was retried
      const outbox = w.store.require('u1').outbox;
      expect(outbox.map((m) => m.delivery?.ok)).toEqual([false, false]);
    } finally { vi.useRealTimers(); }
  });
});
