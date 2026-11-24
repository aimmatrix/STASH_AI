// Hardening D2: the server's public edges (SRV-2, SRV-9, SRV-10, and the three NEW rows of the live web probe, PLAN.md 8.1).
//  - a LoopMessage text without a message_id is refused (LoopMessage's webhook has no send time, so there is no age check)
//  - /api/health shows ok, status and version to the public; the detail only with HEALTH_SECRET
//  - one dead-link page for /link, /pay, /billing, /s and /verify, an over-long token included (no framework 414)
//  - HSTS on every answer from an https server, JSON 404s included
//  - a re-link callback with no good bank answer does not burn the link and never shows a new token
import { join } from 'node:path';
import fastify from 'fastify';
import formbody from '@fastify/formbody';
import { describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createStore, newUserState } from '../src/store/store';
import { createClock, localAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { createProviders } from '../src/bank';
import { newToken } from '../src/brain/identity';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { createWaitlist } from '../src/server/waitlist';
import { createVerifyLink } from '../src/lock/verifyLink';
import { DEAD_LINK_HTML } from '../src/server/deadLink';
import { HSTS_VALUE } from '../src/server/pageHeaders';
import { advanceTo } from '../src/scheduler/scheduler';
import type { Deps, Store } from '../src/types';
import { bankWorld } from './support/fakeBank';

const WEB = join(__dirname, '..', 'web');
const HTTPS = 'https://stash.test';
const HEALTH_SECRET = 'health-secret-0123456789';

async function pages(env: Record<string, string | undefined> = {}) {
  const all: Record<string, string | undefined> = { SPLIT_ENABLED: '1', PASSKEY_ENABLED: '1', PASSKEY_ALLOW_TEMP_DOMAIN: '1', PUBLIC_BASE_URL: HTTPS, ...env };
  const store = createStore();
  const clock = createClock('2026-11-16T10:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: HTTPS };
  const app: FastifyInstance = await buildServer({
    store, clock, env: all, webDir: WEB, waitlist: createWaitlist(),
    handlers: { onboard: async () => ({ userId: 'nobody' }), inbound: async () => {} } as unknown as AppHandlers,
    register: (a) => registerLinkRoutes(a, { deps, providers: createProviders(all, globalThis.fetch, () => clock.now()), env: all, baseUrl: HTTPS }),
  });
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.net' });
  const state = store.require(userId);
  state.profile.payToken = newToken();
  state.profile.payTokenAt = clock.now().toISOString();
  createVerifyLink(deps, state, 'enrol', undefined, all);
  store.put(state);
  return { app, store };
}

describe('D2 (live probe 8.1): one dead-link page for every token route', () => {
  const ROUTES = ['/link/', '/link/{t}/back', '/pay/', '/billing/', '/s/', '/s/{t}/ref', '/verify/'];
  const url = (r: string, t: string) => (r.includes('{t}') ? r.replace('{t}', t) : `${r}${t}`);

  it('an unknown token on /link, /pay, /billing, /s and /verify gets the same status, the same headers and the same bytes', async () => {
    const { app } = await pages();
    const answers = await Promise.all(ROUTES.map((r) => app.inject({ method: 'GET', url: url(r, 'AAAAAAAAAAAAAAAAAAAAAA') })));
    for (const [i, a] of answers.entries()) {
      expect(a.statusCode, ROUTES[i]).toBe(404);
      expect(a.body, ROUTES[i]).toBe(DEAD_LINK_HTML);
      expect(a.headers['content-security-policy'], ROUTES[i]).toBe(answers[0].headers['content-security-policy']);
      expect(a.headers['referrer-policy'], ROUTES[i]).toBe('no-referrer');
      expect(a.headers['strict-transport-security'], ROUTES[i]).toBe(HSTS_VALUE);
    }
    await app.close();
  });

  it('a 5,000-character token gets that same 404 page, never a 414', async () => {
    const { app } = await pages();
    const long = 'A'.repeat(5000);
    for (const r of ROUTES) {
      const a = await app.inject({ method: 'GET', url: url(r, long) });
      expect(a.statusCode, r).toBe(404);
      expect(a.body, r).toBe(DEAD_LINK_HTML);
    }
    await app.close();
  });
});

describe('D2 (live probe 8.1): HSTS on every https answer', () => {
  it('a JSON 404, the health answer and a webhook refusal all carry Strict-Transport-Security on https; none on http', async () => {
    const { app } = await pages();
    for (const u of ['/nothing-here', '/api/health']) {
      const r = await app.inject({ method: 'GET', url: u });
      expect(r.headers['strict-transport-security'], u).toBe(HSTS_VALUE);
    }
    const hook = await app.inject({ method: 'POST', url: '/webhooks/loopmessage', payload: {} });
    expect(hook.headers['strict-transport-security']).toBe(HSTS_VALUE);
    await app.close();
    const plain = await pages({ PUBLIC_BASE_URL: 'http://localhost:4441' });
    expect((await plain.app.inject({ method: 'GET', url: '/nothing-here' })).headers['strict-transport-security']).toBeUndefined();
    await plain.app.close();
  });
});

describe('D2 (SRV-9): /api/health', () => {
  async function health(env: Record<string, string | undefined>, store: Store = createStore()) {
    const app = await buildServer({
      store, clock: createClock('2026-11-10T12:00:00Z'), handlers: {} as AppHandlers, env, webDir: '/nonexistent', waitlist: createWaitlist(),
      llm: true, health: { version: 'abc123def456', bank: { truelayer: true, mono: false } },
    });
    return { app, get: (secret?: string) => app.inject({ method: 'GET', url: '/api/health', headers: secret === undefined ? {} : { 'x-health-secret': secret } }) };
  }

  it('the public answer is ok, status and version only; 503 when the store is unhealthy', async () => {
    const store = createStore();
    const w = await health({ HEALTH_SECRET, STRIPE_SECRET_KEY: 'sk_test_x' }, store);
    const r = await w.get();
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ ok: true, status: 'ok', version: 'abc123def456' });
    store.ping = () => false;
    const bad = await w.get();
    expect(bad.statusCode).toBe(503);
    expect(bad.json()).toEqual({ ok: false, status: 'degraded', version: 'abc123def456' });
    await w.app.close();
  });

  it('the detail needs the exact HEALTH_SECRET; a wrong one, or none set, or one too short, gets the public answer', async () => {
    const w = await health({ HEALTH_SECRET });
    const full = (await w.get(HEALTH_SECRET)).json();
    expect(full).toMatchObject({ ok: true, version: 'abc123def456', bank: { truelayer: { configured: true } } });
    expect(full).toHaveProperty('uptimeSeconds');
    for (const wrong of ['', 'nope', `${HEALTH_SECRET}x`, HEALTH_SECRET.toUpperCase()]) {
      expect(Object.keys((await w.get(wrong)).json()).sort(), wrong).toEqual(['ok', 'status', 'version']);
    }
    await w.app.close();
    for (const env of [{}, { HEALTH_SECRET: 'short' }]) {
      const u = await health(env);
      expect(Object.keys((await u.get(env.HEALTH_SECRET ?? HEALTH_SECRET)).json()).sort()).toEqual(['ok', 'status', 'version']);
      await u.app.close();
    }
  });
});

describe('D2 (SRV-2): LoopMessage texts need a message_id', () => {
  const ALLOWED = '+447700900123';
  const SECRET = 'loop-webhook-secret';
  it('a text with no message_id never reaches the brain; the same text with one does', async () => {
    const store = createStore();
    store.put(newUserState({
      userId: 'u1', name: 'Sam', phone: ALLOWED, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
    }, []));
    const inbound: unknown[] = [];
    const logs: string[] = [];
    const app = await buildServer({
      store, clock: createClock('2026-11-09T10:00:00.000Z'), webDir: '/nonexistent', waitlist: createWaitlist(), log: (l) => logs.push(l),
      env: { LOOPMESSAGE_API_KEY: 'k', LOOPMESSAGE_WEBHOOK_SECRET: SECRET, ALLOWED_IMESSAGE_NUMBERS: ALLOWED },
      handlers: { onboard: async () => ({ userId: 'u1' }), inbound: async (i: unknown) => { inbound.push(i); } } as unknown as AppHandlers,
    });
    const hook = (body: object) => app.inject({ method: 'POST', url: '/webhooks/loopmessage', headers: { authorization: SECRET }, payload: body });
    const forged = await hook({ event: 'message_inbound', contact: ALLOWED, text: 'YES', webhook_id: 'w1' });
    expect(forged.statusCode).toBe(200);
    expect(inbound).toEqual([]);
    expect(logs).toContain('imessage inbound refused: no message id');
    await hook({ event: 'message_inbound', contact: ALLOWED, text: 'YES', webhook_id: 'w2', message_id: 'm2' });
    // (Transport: the provider's id rides along, and the duplicate check's claim token.)
    expect(inbound).toEqual([{ phone: ALLOWED, text: 'YES', channel: 'imessage', providerId: 'm2', claimed: expect.any(String) }]);
    await app.close();
  });
});

describe('D2 (SRV-10): a re-link callback without a good bank answer', () => {
  it('does not burn the person\'s link and never shows a new token; the real callback then works', async () => {
    const MON = '2026-11-09';
    const w = await bankWorld({ clock: 'virtual', start: localAt(MON, '09:00').toISOString() });
    await advanceTo(w.deps, localAt(MON, '13:30'));
    w.bank.mode = 'revoked';
    await advanceTo(w.deps, localAt('2026-11-10', '13:30'));
    const token = w.store.require(w.userId).bank!.relinkToken!;
    const server = fastify();
    await server.register(formbody);
    registerLinkRoutes(server, { deps: w.deps, providers: w.deps.bank!.providers, env: w.env, baseUrl: HTTPS });
    expect((await server.inject({ method: 'GET', url: `/link/${token}` })).statusCode).toBe(302);
    // Someone holding the URL calls the way back with no bank code.
    const forged = await server.inject({ method: 'GET', url: `/link/${token}/back` });
    expect(forged.statusCode).toBe(200);
    expect(forged.body).toContain('<title>Didn&#39;t link</title>');
    expect(forged.body).not.toMatch(/\/link\//);
    expect(w.store.require(w.userId).bank!.relinkToken).toBe(token);
    // The person's own link still works, start to finish.
    w.bank.mode = 'ok';
    expect((await server.inject({ method: 'GET', url: `/link/${token}` })).statusCode).toBe(302);
    const back = await server.inject({ method: 'GET', url: `/link/${token}/back?code=fresh&state=${token}` });
    expect(back.body).toContain('Bank linked again');
    await server.close();
  });
});
