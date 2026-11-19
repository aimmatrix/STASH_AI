import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createClock } from '../src/clock';
import { buildServer, mergeThread, type AppHandlers } from '../src/server/routes';
import { createStore, newUserState } from '../src/store/store';
import { recordInbound, recordOutbound } from '../src/transport/outbox';
import { computeSignature } from '../src/transport/twilio';
import { ADMIN_ENV, asAdmin } from './support/admin';
import { TEXT_FIRST_LINE } from '../src/copy/linking';
import { SCENARIOS, type Clock, type Store, type UserView } from '../src/types';

const ALLOWED = '+447700900123';
const TOKEN = 'webhook-test-token';
const BASE = 'https://stash.example.test';
const env = {
  TWILIO_ACCOUNT_SID: 'ACtest',
  TWILIO_AUTH_TOKEN: TOKEN,
  TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886',
  ALLOWED_WHATSAPP_NUMBERS: ALLOWED,
  PUBLIC_BASE_URL: `${BASE}/`,
  ...ADMIN_ENV,
};

const webDir = mkdtempSync(join(tmpdir(), 'stash-web-'));
writeFileSync(join(webDir, 'onboard.html'), '<h1>onboard</h1>');
writeFileSync(join(webDir, 'chat.html'), '<h1>chat</h1>');
writeFileSync(join(webDir, 'app.js'), 'console.log(1)');
writeFileSync(join(webDir, '.secret'), 'nope');
mkdirSync(join(webDir, 'sub'));
afterAll(() => rmSync(webDir, { recursive: true, force: true }));

interface Calls { [k: string]: unknown[][] }

function mkUser(store: Store, userId: string, name: string, phone: string) {
  store.put(newUserState({
    userId, name, phone, personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
  }, []));
}

let store: Store;
let clock: Clock;
let calls: Calls;
let app: FastifyInstance;
let failWith: string | null;
let inboundDelayMs: number;

async function boot(extra: { webhookWaitMs?: number; env?: Record<string, string | undefined> } = {}) {
  store = createStore();
  clock = createClock('2026-11-09T09:00:00.000Z');
  calls = {};
  failWith = null;
  inboundDelayMs = 0;
  mkUser(store, 'u1', 'Sam', '+447700900123');
  mkUser(store, 'u2', 'Priya', '+447700900456');
  const rec = (name: string, ...args: unknown[]) => { (calls[name] ??= []).push(args); };
  const maybeFail = () => { if (failWith) throw new Error(failWith); };
  const handlers: AppHandlers = {
    onboard: async (i) => { rec('onboard', i); maybeFail(); return { userId: 'u9' }; },
    inbound: async (i) => {
      rec('inbound', i);
      maybeFail();
      if (inboundDelayMs) await new Promise((r) => setTimeout(r, inboundDelayMs));
    },
    view: (userId) => { rec('view', userId); return { profile: store.require(userId).profile } as unknown as UserView; },
    scenario: async (userId, id) => { rec('scenario', userId, id); maybeFail(); },
    setClock: async (iso) => { rec('setClock', iso); clock.set(iso); },
    advanceClock: async (m) => { rec('advanceClock', m); clock.advanceMinutes(m); },
    reset: async (userId) => { rec('reset', userId); },
    setWhatsApp: (userId, on) => { rec('setWhatsApp', userId, on); },
    setIMessage: (userId, on) => { rec('setIMessage', userId, on); },
  };
  app = asAdmin(await buildServer({ store, clock, handlers, env: extra.env ?? env, webDir, llm: true, webhookWaitMs: extra.webhookWaitMs }));
}

beforeEach(async () => { await boot(); });

const post = (url: string, payload: unknown) => app.inject({ method: 'POST', url, payload: payload as object });

describe('pages and assets', () => {
  it('serves the two pages and /assets', async () => {
    const home = await app.inject({ method: 'GET', url: '/' });
    expect(home.statusCode).toBe(200);
    expect(home.headers['content-type']).toContain('text/html');
    expect(home.body).toBe('<h1>onboard</h1>');
    expect((await app.inject({ method: 'GET', url: '/chat' })).body).toBe('<h1>chat</h1>');
    const js = await app.inject({ method: 'GET', url: '/assets/app.js' });
    expect(js.statusCode).toBe(200);
    expect(js.headers['content-type']).toContain('javascript');
  });
  it('does not serve dotfiles, missing files or paths outside the folder', async () => {
    expect((await app.inject({ method: 'GET', url: '/assets/.secret' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/assets/nope.css' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/assets/..%2fpackage.json' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/package.json' })).statusCode).toBe(404);
  });
  it('answers a missing page with a plain JSON 404', async () => {
    const missing = createStore();
    const bare = asAdmin(await buildServer({ store: missing, clock, handlers: {} as AppHandlers, env: ADMIN_ENV, webDir: join(webDir, 'does-not-exist') }));
    const r = await bare.inject({ method: 'GET', url: '/' });
    expect(r.statusCode).toBe(404);
    expect(r.json()).toEqual({ error: 'That page does not exist.' });
  });
});

describe('read-only routes', () => {
  it('health shows no secrets', async () => {
    // Hardening D2 (SRV-9): the public answer is ok, status and version only; no HEALTH_SECRET is set here, so nothing more is served.
    const r = await app.inject({ method: 'GET', url: '/api/health' });
    expect(r.json()).toEqual({ ok: true, status: 'ok', version: 'unknown' });
    expect(r.body).not.toContain(TOKEN);
  });
  it('health shows no secrets on the detailed view either (HEALTH_SECRET)', async () => {
    await app.close();
    const HEALTH_SECRET = 'health-secret-0123456789';
    await boot({ env: { ...env, HEALTH_SECRET } });
    const r = await app.inject({ method: 'GET', url: '/api/health', headers: { 'x-health-secret': HEALTH_SECRET } });
    expect(r.json()).toEqual({
      ok: true, status: 'ok', version: 'unknown', uptimeSeconds: 0, store: { ok: true }, clock: 'virtual', ticker: { on: false },
      whatsapp: { configured: true }, imessage: { configured: false }, llm: true,
      stripe: { configured: false }, bank: { truelayer: { configured: false }, mono: { configured: false } },
    });
    expect(r.body).not.toContain(TOKEN);
  });
  it('personas and scenarios', async () => {
    const p = (await app.inject({ method: 'GET', url: '/api/personas' })).json();
    expect(p.personas.map((x: { id: string }) => x.id)).toEqual(['sam', 'priya', 'jay', 'alex']);
    expect(Object.keys(p.personas[0]).sort()).toEqual(['age', 'blurb', 'id', 'name']);
    const s = (await app.inject({ method: 'GET', url: '/api/scenarios' })).json();
    expect(s.scenarios).toEqual(JSON.parse(JSON.stringify(SCENARIOS)));
  });
  it('lists users', async () => {
    const r = (await app.inject({ method: 'GET', url: '/api/users' })).json();
    expect(r.users).toEqual([
      { userId: 'u1', name: 'Sam', personaId: 'sam', phone: '+447700900123' },
      { userId: 'u2', name: 'Priya', personaId: 'sam', phone: '+447700900456' },
    ]);
  });
  it('state: returns the handler view, 404 for unknown', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/users/u1/state' });
    expect(r.statusCode).toBe(200);
    expect(r.json().profile.userId).toBe('u1');
    const miss = await app.inject({ method: 'GET', url: '/api/users/nobody/state' });
    expect(miss.statusCode).toBe(404);
    expect(miss.json()).toEqual({ error: 'We could not find that user.' });
  });
  it('thread: inbox and outbox merged in order, 404 for unknown', async () => {
    recordOutbound(store, clock, 'u1', 'welcome', 'Hi Sam');
    recordInbound(store, clock, 'u1', '1', 'simulator'); // same virtual time as the welcome
    clock.advanceMinutes(5);
    recordOutbound(store, clock, 'u1', 'answer_ack', 'Thanks');
    const r = (await app.inject({ method: 'GET', url: '/api/users/u1/thread' })).json();
    expect(r.items.map((i: { from: string; text: string }) => `${i.from}:${i.text}`)).toEqual(['stash:Hi Sam', 'user:1', 'stash:Thanks']);
    expect(r.items[0]).toMatchObject({ kind: 'welcome' });
    expect(r.items[1]).toMatchObject({ channel: 'simulator' });
    expect((await app.inject({ method: 'GET', url: '/api/users/nobody/thread' })).statusCode).toBe(404);
  });
  it('clock: now, today, quiet', async () => {
    const r = (await app.inject({ method: 'GET', url: '/api/clock' })).json();
    expect(r).toEqual({ now: '2026-11-09T09:00:00.000Z', today: '2026-11-09', quiet: false });
    clock.set('2026-11-09T22:00:00.000Z');
    expect((await app.inject({ method: 'GET', url: '/api/clock' })).json().quiet).toBe(true);
  });
});

describe('mergeThread', () => {
  it('orders by time, then by the sequence in the id, then by position', () => {
    const items = mergeThread(
      [{ id: 'in_a_3', userId: 'u', text: 'reply', at: '2026-11-09T09:00:00.000Z', channel: 'simulator' }],
      [
        { id: 'out_a_2', userId: 'u', kind: 'welcome', text: 'first', at: '2026-11-09T09:00:00.000Z' },
        { id: 'out_a_4', userId: 'u', kind: 'reply', text: 'third', at: '2026-11-09T09:00:00.000Z' },
        { id: 'out_b_1', userId: 'u', kind: 'reply', text: 'earlier', at: '2026-11-09T08:00:00.000Z' },
      ],
    );
    expect(items.map((i) => i.text)).toEqual(['earlier', 'first', 'reply', 'third']);
  });
});

describe('POST /api/onboard', () => {
  const good = { name: '  Sam ', phone: ' 07700 900123 ', personaId: 'sam', consent: true };
  it('passes trimmed values to the handler and returns the userId', async () => {
    const r = await post('/api/onboard', good);
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ userId: 'u9', textFirst: TEXT_FIRST_LINE });
    expect(calls.onboard[0][0]).toEqual({ name: 'Sam', phone: '07700 900123', personaId: 'sam', consent: true, channel: 'whatsapp' });
  });
  it('rejects bad bodies with one plain sentence', async () => {
    for (const bad of [
      {}, { ...good, name: '' }, { ...good, name: '   ' }, { ...good, phone: undefined },
      { ...good, personaId: 5 }, { ...good, consent: 'yes' }, { ...good, name: 'x'.repeat(200) },
    ]) {
      const r = await post('/api/onboard', bad);
      expect(r.statusCode).toBe(400);
      const { error } = r.json();
      expect(typeof error).toBe('string');
      expect(error).not.toMatch(/invalid input|expected/i);
    }
    expect(calls.onboard).toBeUndefined();
  });
  it('returns the handler error message as a 400', async () => {
    failWith = 'That phone number does not look right.';
    const r = await post('/api/onboard', good);
    expect(r.statusCode).toBe(400);
    expect(r.json()).toEqual({ error: 'That phone number does not look right.' });
  });
  it('rejects invalid JSON, treats an empty body as missing fields', async () => {
    const bad = await app.inject({ method: 'POST', url: '/api/onboard', headers: { 'content-type': 'application/json' }, payload: '{nope' });
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toEqual({ error: 'That request was not valid JSON.' });
    const empty = await app.inject({ method: 'POST', url: '/api/onboard', headers: { 'content-type': 'application/json' }, payload: '' });
    expect(empty.statusCode).toBe(400);
  });
});

describe('POST /api/sim/inbound', () => {
  it('sends the text as the user on the simulator channel', async () => {
    const r = await post('/api/sim/inbound', { userId: 'u1', text: 'what can I spend today?' });
    expect(r.json()).toEqual({ ok: true });
    expect(calls.inbound[0][0]).toEqual({ userId: 'u1', text: 'what can I spend today?', channel: 'simulator', noDuplicateCheck: true }); // the simulator page never drops a repeat (its clock stands still)
  });
  it('validates and 404s', async () => {
    expect((await post('/api/sim/inbound', { userId: 'u1', text: '   ' })).statusCode).toBe(400);
    expect((await post('/api/sim/inbound', { text: 'hi' })).statusCode).toBe(400);
    expect((await post('/api/sim/inbound', { userId: 'u1', text: 'x'.repeat(1601) })).statusCode).toBe(400);
    const miss = await post('/api/sim/inbound', { userId: 'ghost', text: 'hi' });
    expect(miss.statusCode).toBe(404);
    expect(calls.inbound).toBeUndefined();
  });
});

describe('POST /api/users/:id/whatsapp', () => {
  it('toggles', async () => {
    const r = await post('/api/users/u1/whatsapp', { on: true });
    expect(r.json()).toEqual({ ok: true, enabled: true });
    expect(calls.setWhatsApp[0]).toEqual(['u1', true]);
    expect((await post('/api/users/u1/whatsapp', { on: false })).json().enabled).toBe(false);
  });
  it('validates and 404s', async () => {
    expect((await post('/api/users/u1/whatsapp', { on: 'yes' })).statusCode).toBe(400);
    expect((await post('/api/users/u1/whatsapp', {})).statusCode).toBe(400);
    expect((await post('/api/users/ghost/whatsapp', { on: true })).statusCode).toBe(404);
  });
});

describe('POST /api/scenario', () => {
  it('runs every known scenario id', async () => {
    for (const s of SCENARIOS) {
      expect((await post('/api/scenario', { userId: 'u1', scenario: s.id })).json()).toEqual({ ok: true });
    }
    expect(calls.scenario).toHaveLength(SCENARIOS.length);
  });
  it('rejects an unknown scenario and unknown user, and surfaces handler errors', async () => {
    const bad = await post('/api/scenario', { userId: 'u1', scenario: 'launch_rockets' });
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toEqual({ error: 'That scenario does not exist.' });
    expect((await post('/api/scenario', { scenario: 'welcome' })).statusCode).toBe(400);
    expect((await post('/api/scenario', { userId: 'ghost', scenario: 'welcome' })).statusCode).toBe(404);
    failWith = 'Scenarios arrive in the next build step.';
    const r = await post('/api/scenario', { userId: 'u1', scenario: 'welcome' });
    expect(r.statusCode).toBe(400);
    expect(r.json().error).toBe('Scenarios arrive in the next build step.');
  });
});

describe('POST /api/clock', () => {
  it('sets the time', async () => {
    const r = await post('/api/clock', { set: '2026-11-15T18:00:00Z' });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ now: '2026-11-15T18:00:00.000Z', today: '2026-11-15', quiet: false });
    expect(calls.setClock[0]).toEqual(['2026-11-15T18:00:00.000Z']);
  });
  it('advances the time', async () => {
    const r = await post('/api/clock', { advanceMinutes: 90 });
    expect(r.json().now).toBe('2026-11-09T10:30:00.000Z');
    expect(calls.advanceClock[0]).toEqual([90]);
  });
  it('needs exactly one of the two, and sane values', async () => {
    for (const bad of [
      {}, { set: '2026-11-15T18:00:00Z', advanceMinutes: 5 }, { set: 'tomorrow-ish' },
      { advanceMinutes: 0 }, { advanceMinutes: -5 }, { advanceMinutes: 'soon' }, { advanceMinutes: 1e9 },
    ]) {
      const r = await post('/api/clock', bad);
      expect(r.statusCode, JSON.stringify(bad)).toBe(400);
      expect(typeof r.json().error).toBe('string');
    }
    expect(calls.setClock).toBeUndefined();
    expect(calls.advanceClock).toBeUndefined();
  });
});

describe('POST /api/reset', () => {
  it('resets one user or everyone', async () => {
    expect((await post('/api/reset', { userId: 'u1' })).json()).toEqual({ ok: true });
    expect((await post('/api/reset', {})).json()).toEqual({ ok: true });
    const none = await app.inject({ method: 'POST', url: '/api/reset', headers: { 'content-type': 'application/json' }, payload: '' });
    expect(none.json()).toEqual({ ok: true });
    expect(calls.reset).toEqual([['u1'], [undefined], [undefined]]);
  });
  it('404s for an unknown user', async () => {
    expect((await post('/api/reset', { userId: 'ghost' })).statusCode).toBe(404);
  });
});

describe('unknown routes', () => {
  it('give a JSON 404', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/nope' });
    expect(r.statusCode).toBe(404);
    expect(r.json()).toEqual({ error: 'That page does not exist.' });
  });
});

describe('POST /webhooks/twilio', () => {
  const URL_ = `${BASE}/webhooks/twilio`;
  const params = { From: `whatsapp:${ALLOWED}`, To: 'whatsapp:+14155238886', Body: 'what can I spend today?', MessageSid: 'SM1', NumMedia: '0' };
  const send = (p: Record<string, string>, sig?: string) =>
    app.inject({
      method: 'POST',
      url: '/webhooks/twilio',
      headers: { 'content-type': 'application/x-www-form-urlencoded', ...(sig ? { 'x-twilio-signature': sig } : {}) },
      payload: new URLSearchParams(p).toString(),
    });
  const EMPTY = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';

  it('403s with no signature, a wrong one, or a tampered body; nothing is processed', async () => {
    expect((await send(params)).statusCode).toBe(403);
    expect((await send(params, 'AAAA')).statusCode).toBe(403);
    const good = computeSignature(TOKEN, URL_, params);
    expect((await send({ ...params, Body: 'something else' }, good)).statusCode).toBe(403);
    const otherUrl = computeSignature(TOKEN, 'https://evil.example.test/webhooks/twilio', params);
    expect((await send(params, otherUrl)).statusCode).toBe(403);
    const otherToken = computeSignature('other-token', URL_, params);
    expect((await send(params, otherToken)).statusCode).toBe(403);
    expect(calls.inbound).toBeUndefined();
  });

  it('403s when Twilio is not configured, even with a valid-looking signature', async () => {
    await boot({ env: { ALLOWED_WHATSAPP_NUMBERS: ALLOWED, PUBLIC_BASE_URL: BASE } });
    const sig = computeSignature(TOKEN, URL_, params);
    expect((await send(params, sig)).statusCode).toBe(403);
    expect(calls.inbound).toBeUndefined();
  });

  it('accepts a good signature, replies with empty TwiML and calls the handler', async () => {
    const r = await send(params, computeSignature(TOKEN, URL_, params));
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toContain('text/xml');
    expect(r.body).toBe(EMPTY);
    expect(calls.inbound).toHaveLength(1);
    expect(calls.inbound[0][0]).toEqual({ phone: ALLOWED, text: 'what can I spend today?', channel: 'whatsapp', providerId: 'SM1', claimed: expect.any(String) });
  });

  it('builds the signed URL from the forwarded proto and host when PUBLIC_BASE_URL is unset', async () => {
    await boot({ env: { ...env, PUBLIC_BASE_URL: undefined } });
    const url = 'https://abc.trycloudflare.test/webhooks/twilio';
    const r = await app.inject({
      method: 'POST',
      url: '/webhooks/twilio',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        host: 'abc.trycloudflare.test',
        'x-forwarded-proto': 'https',
        'x-twilio-signature': computeSignature(TOKEN, url, params),
      },
      payload: new URLSearchParams(params).toString(),
    });
    expect(r.statusCode).toBe(200);
    expect(calls.inbound).toHaveLength(1);
  });

  it('ignores a signed message from a number that is not allow-listed', async () => {
    const stranger = { ...params, From: 'whatsapp:+447700900999' };
    const r = await send(stranger, computeSignature(TOKEN, URL_, stranger));
    expect(r.statusCode).toBe(200);
    expect(r.body).toBe(EMPTY);
    expect(calls.inbound).toBeUndefined();
  });

  it('ignores an empty body (media only)', async () => {
    const media = { ...params, Body: '' };
    const r = await send(media, computeSignature(TOKEN, URL_, media));
    expect(r.statusCode).toBe(200);
    expect(calls.inbound).toBeUndefined();
  });

  it('still answers 200 when the handler fails', async () => {
    failWith = 'brain exploded';
    const r = await send(params, computeSignature(TOKEN, URL_, params));
    expect(r.statusCode).toBe(200);
    expect(r.body).toBe(EMPTY);
  });

  it('caps the wait: answers while a slow handler is still running', async () => {
    await boot({ webhookWaitMs: 30 });
    inboundDelayMs = 400;
    const t0 = Date.now();
    const r = await send(params, computeSignature(TOKEN, URL_, params));
    expect(r.statusCode).toBe(200);
    expect(Date.now() - t0).toBeLessThan(300);
    expect(calls.inbound).toHaveLength(1);
  });
});
