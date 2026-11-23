// Production readiness build C (23 Nov 2026): the server's own routes and lifecycle. Each block names its finding (reviews 05-http,
// 02-money). Nothing reaches the network.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fastify, { type FastifyInstance } from 'fastify';
import formbody from '@fastify/formbody';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { createClock, londonAt } from '../src/clock';
import { createStore, newUserState } from '../src/store/store';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { waitlistPageUrl } from '../src/server/inbound';
import { waitlistCheckoutOn, createWaitlist } from '../src/server/waitlist';
import { recoverMissedReplies } from '../src/server/lifecycle';
import { endTokens, planLockdown } from '../src/server/lockdown';
import { registerRequestRoutes } from '../src/server/requestRoutes';
import { createRequest, endPayProfile, ensureProfile, findProfileByToken, findRequestByToken } from '../src/request/token';
import { recordDelivery, recordInbound, recordOutbound, createRecordingSender } from '../src/transport/outbox';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { hiddenFormText } from '../src/lock/hiddenForm';
import { TURN_FAILED } from '../src/copy/turn';
import { DEAD_LINK_HTML } from '../src/server/deadLink';
import { signUp } from './support/signUp';
import type { Deps, UserView } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); });

const webDir = mkdtempSync(join(tmpdir(), 'stash-prodready-web-'));
writeFileSync(join(webDir, 'waitlist.html'), '<!doctype html><title>waitlist</title><h1>waitlist</h1>');
afterAll(() => rmSync(webDir, { recursive: true, force: true }));

const noop = async () => {};
const handlers: AppHandlers = {
  onboard: async () => ({ userId: 'u1' }), inbound: async () => {}, view: () => ({}) as UserView,
  scenario: noop, setClock: noop, advanceClock: noop, reset: noop, setWhatsApp: () => {}, setIMessage: () => {},
};
const server = (env: Record<string, string>) => buildServer({ store: createStore(), clock: createClock('2026-11-09T09:00:00Z'), handlers, env, webDir, waitlist: createWaitlist() });

// ---------------------------------------------------------------------------------------------------------------------------------
describe('R5-6: the in-app paid waitlist only with WAITLIST_CHECKOUT_ENABLED=1', () => {
  const STRIPE = { STRIPE_SECRET_KEY: 'sk_test_x', PUBLIC_BASE_URL: 'https://stash.example.test' };

  it('off (the default): /waitlist, the checkout and its poll answer like any unknown path', async () => {
    const app = await server(STRIPE);
    for (const [method, url] of [['GET', '/waitlist'], ['POST', '/api/waitlist/checkout'], ['GET', '/api/waitlist/checkout/cs_test_0123456789abcdef']] as const) {
      const r = await app.inject({ method, url, payload: method === 'POST' ? { phone: '07700 900123' } : undefined });
      expect(r.statusCode, url).toBe(404);
      expect(r.json(), url).toEqual({ error: 'That page does not exist.' });
    }
  });

  it('on: the page is served again', async () => {
    const app = await server({ ...STRIPE, WAITLIST_CHECKOUT_ENABLED: '1' });
    const r = await app.inject({ method: 'GET', url: '/waitlist' });
    expect(r.statusCode).toBe(200);
    expect(r.body).toContain('<h1>waitlist</h1>');
  });

  it('no text points at the own page while it is off; WAITLIST_PAGE_URL always wins', () => {
    expect(waitlistCheckoutOn({})).toBe(false);
    expect(waitlistCheckoutOn({ WAITLIST_CHECKOUT_ENABLED: 'true' })).toBe(false);
    expect(waitlistPageUrl({ PUBLIC_BASE_URL: 'https://stash.example.test' })).toBeNull();
    expect(waitlistPageUrl({ PUBLIC_BASE_URL: 'https://stash.example.test', WAITLIST_CHECKOUT_ENABLED: '1' })).toBe('https://stash.example.test/waitlist');
    expect(waitlistPageUrl({ PUBLIC_BASE_URL: 'https://stash.example.test', WAITLIST_PAGE_URL: 'https://stashai.example/waitlist' })).toBe('https://stashai.example/waitlist');
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('R5-18: the dead-link page also covers /r/, /p/ and /export/ when their feature is off', () => {
  it('answers the one dead-link page, not JSON', async () => {
    const app = await server({});
    for (const url of ['/r/abcdefghijklmnopqrstuv', '/p/abcdefghijklmnopqrstuv', '/export/abcdefghijklmnopqrstuv']) {
      const r = await app.inject({ method: 'GET', url });
      expect(r.statusCode, url).toBe(404);
      expect(String(r.headers['content-type']), url).toMatch(/^text\/html/);
      expect(r.body, url).toBe(DEAD_LINK_HTML);
    }
    expect((await app.inject({ method: 'GET', url: '/nothing/here' })).json()).toEqual({ error: 'That page does not exist.' });
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('R5-9: start-up recovery does not count a reply that was recorded but never sent', () => {
  const person = (store: ReturnType<typeof createStore>, id: string) => {
    store.put(newUserState({ userId: id, name: 'Sam', phone: `+4477009001${id.slice(-2)}`, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []));
    return id;
  };

  it('no delivery, or still queued / sending: the person gets the "try that again" line; a sent reply counts', async () => {
    const store = createStore();
    const clock = createClock('2026-11-17T10:00:00Z');
    const cut = person(store, 'u_cut01');
    const queued = person(store, 'u_que02');
    const answered = person(store, 'u_ans03');
    for (const id of [cut, queued, answered]) recordInbound(store, clock, id, 'how much today?', 'imessage');
    recordOutbound(store, clock, cut, 'reply', '£20 left today.'); // the process died before the provider was asked
    const q = recordOutbound(store, clock, queued, 'reply', '£20 left today.');
    recordDelivery(store, queued, q.id, { channel: 'imessage', ok: false, status: 'sending' });
    const a = recordOutbound(store, clock, answered, 'reply', '£20 left today.');
    recordDelivery(store, answered, a.id, { channel: 'imessage', ok: true, providerId: 'LM1' });
    clock.advanceMinutes(2);
    const sent: string[] = [];
    const deps = { store, clock, send: (async (userId: string, kind: string, text: string) => { sent.push(`${userId}:${text}`); return recordOutbound(store, clock, userId, kind as 'reply', text); }) as never };
    expect(await recoverMissedReplies(deps)).toBe(2);
    expect(sent.sort()).toEqual([`${cut}:${TURN_FAILED}`, `${queued}:${TURN_FAILED}`]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('R5-10: lockdown ends the pay-request and pay-profile pages; a forgotten profile link is never revived', () => {
  it('endTokens cancels every open request and ends the profile; they are counted with the pay links', () => {
    const store = createStore();
    const now = new Date('2026-11-17T10:00:00Z');
    const st = newUserState({ userId: 'u1', name: 'Sam', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []);
    const r = createRequest(st, { amountMinor: 2000, currency: 'GBP', label: 'tickets', fromName: 'Jay', now });
    const profile = ensureProfile(st, now);
    store.put(st);
    expect(findRequestByToken(store, r.token, now)).toBeDefined();
    expect(findProfileByToken(store, profile.token)).toBeDefined();
    expect(planLockdown([st]).tokens.pay).toBe(2);
    endTokens(st, now);
    store.put(st);
    expect(findRequestByToken(store, r.token, now)).toBeUndefined();
    expect(findProfileByToken(store, profile.token)).toBeUndefined();
    expect(st.requests![0].status).toBe('cancelled');
    expect(planLockdown([st]).tokens.pay).toBe(0);
  });

  it('endPayProfile (for "forget my bank details"): the next ask makes a new link, the old one stays dead', () => {
    const now = new Date('2026-11-17T10:00:00Z');
    const st = newUserState({ userId: 'u1', name: 'Sam', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []);
    const old = ensureProfile(st, now).token;
    expect(ensureProfile(st, now).token).toBe(old);
    endPayProfile(st, now);
    const fresh = ensureProfile(st, now).token;
    expect(fresh).not.toBe(old);
    const store = createStore();
    store.put(st);
    expect(findProfileByToken(store, old)).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('R2-10: the "marked as paid" note goes the way other unprompted messages go', () => {
  const BASE = 'https://stash.example';
  async function world(env: Record<string, string>) {
    vi.stubEnv('SPLIT_ENABLED', '1');
    vi.stubEnv('REQUESTS_ENABLED', '1');
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: BASE, log: () => {}, guardLog: () => {} };
    const { userId } = await signUp(deps, { name: 'Sam Carter', phone: '+447700900123', personaId: 'sam', consent: true });
    const st = store.require(userId);
    for (const q of st.questions) q.status = 'answered';
    refresh(st, clock.now());
    store.put(st);
    clock.set(londonAt('2026-11-09', '12:00').toISOString());
    const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
    await say('04-00-04 12345678 Sam Carter');
    await say('yes');
    const out = await say('request £20 from Jay for tickets');
    const token = /\/r\/([A-Za-z0-9_-]{22})/.exec(out.map((m) => m.text).join('\n'))![1];
    const app: FastifyInstance = fastify();
    await app.register(formbody);
    registerRequestRoutes(app, { deps, env: { SPLIT_ENABLED: '1', REQUESTS_ENABLED: '1', ...env }, baseUrl: BASE });
    const tap = () => app.inject({ method: 'POST', url: `/r/${token}/paid`, headers: { 'content-type': 'application/x-www-form-urlencoded', origin: BASE }, payload: `t=${token}` });
    return { store, userId, tap, s: () => store.require(userId) };
  }
  const CLAIMED = /says they've paid your £20 request/;

  it('a quiet number (DORMANT_GUARD=1) gets only the hidden form', async () => {
    const w = await world({ DORMANT_GUARD: '1' });
    const st = w.s();
    st.lock = { ...(st.lock ?? {}), dormantSince: '2026-11-01T00:00:00.000Z' };
    w.store.put(st);
    expect((await w.tap()).statusCode).toBe(303);
    const last = w.s().outbox.at(-1)!;
    expect(last.text).toBe(hiddenFormText('reply'));
    expect(w.s().outbox.some((m) => CLAIMED.test(m.text))).toBe(false);
  });

  it('private mode (PASSKEY_ENABLED=1): the hidden form goes and the real line is held for their next text', async () => {
    const w = await world({ PASSKEY_ENABLED: '1' });
    const st = w.s();
    st.lock = { ...(st.lock ?? {}), privateSince: '2026-11-01T00:00:00.000Z' };
    w.store.put(st);
    await w.tap();
    expect(w.s().outbox.at(-1)!.text).toBe(hiddenFormText('reply'));
    expect(w.s().outbox.some((m) => CLAIMED.test(m.text))).toBe(false);
    expect(JSON.stringify(w.s().lock?.privateHeld ?? [])).toMatch(CLAIMED);
  });

  it('neither switch on: exactly the line, as before', async () => {
    const w = await world({});
    await w.tap();
    expect(w.s().outbox.at(-1)!.text).toMatch(CLAIMED);
  });
});
