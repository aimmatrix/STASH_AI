// Task 8.2: the public sign-up and the open allow-list.
//   - POST /api/signup is public (with or without SIMULATOR=1, no admin secret). It makes a PENDING account through the bank-in-chat path
//     and sends nothing (text-first). The answer is the same for everyone: the text-first line, a link that opens a chat with Stash, and in
//     the beta one fixed note. Never a user id, a token, or whether the number exists or is on the waitlist.
//   - Limits: per IP and per phone (the sign-up limits), a body cap, an allowed-origin list (SIGNUP_ALLOWED_ORIGINS, CORS).
//   - ALLOWED_WHATSAPP_NUMBERS=* / ALLOWED_IMESSAGE_NUMBERS=*: anyone who has signed up may text; a number with no account that texts gets at
//     most one short line a day with the sign-up address, nothing else, and no account is made. Unset: as before.
//   - The beta (betaOpen): only a founder can sign up or be let in by `*`; anyone else gets nothing made and the waitlist address.
// No network: every provider call goes to a fake fetch.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { JOIN_UK_ONLY_LINE } from '../src/bank/countries';
import { createClock } from '../src/clock';
import { onboardUser, BANK_IN_CHAT } from '../src/brain/onboard';
import { setFounderList } from '../src/billing/founders';
import { accessOf } from '../src/billing/subscription';
import { admitInbound, doorLine, receiveInbound } from '../src/server/inbound';
import { DOOR_LINE_PER_PHONE, SIGNUP_BODY_LIMIT, SIGNUP_PER_IP, SIGNUP_PER_PHONE } from '../src/server/rateLimit';
import { buildServer, signupPhone, type AppHandlers } from '../src/server/routes';
import { createWaitlist } from '../src/server/waitlist';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { createProviders } from '../src/bank';
import { getPersona } from '../src/fixtures/personas';
import { advanceTo } from '../src/scheduler/scheduler';
import { createStore, newUserState, normalisePhone } from '../src/store/store';
import { createSender } from '../src/transport';
import { imessageAllowList, loopConfig } from '../src/transport/loopmessage';
import { allowList, computeSignature, twilioConfig } from '../src/transport/twilio';
import type { DayState, Deps, Store, UserView } from '../src/types';
import { smalltalk } from '../src/copy/replies';
import { intro } from '../src/copy/linking';
import { dailyMorningTemplate, TEMPLATE_LANGUAGES, TEMPLATE_NAMES, templateEnvName } from '../src/transport/templates';
import { ADMIN_SECRET } from './support/admin';

const BASE = 'https://stash.example.test';
const SITE = 'https://stashai.example';
const SIGNUP_URL = 'https://stashai.example/assistant';
const TWILIO_TOKEN = 'twilio-test-token';
const LOOP_SECRET = 'loop-test-secret';
const FOUNDER = '+447700900111';
const FOUNDER_EMAIL = 'founder@example.com';
const STRANGER = '+447700900222';
const LISTED = '+447700900333';
const NOW = '2026-11-11T12:00:00.000Z';
const LAUNCH = '2026-12-01';
const AFTER_LAUNCH = '2026-12-02T12:00:00.000Z';

const PROVIDERS = {
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: TWILIO_TOKEN, TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886',
  LOOPMESSAGE_API_KEY: 'loop-key', LOOPMESSAGE_WEBHOOK_SECRET: LOOP_SECRET, LOOPMESSAGE_HANDLE: '+14155550199',
  PUBLIC_BASE_URL: BASE, SIGNUP_ALLOWED_ORIGINS: SITE, SIGNUP_PAGE_URL: SIGNUP_URL,
};
/** The open allow-list on both apps, beta on (LAUNCH_DATE ahead of the clock). */
const OPEN = { ...PROVIDERS, ALLOWED_WHATSAPP_NUMBERS: '*', ALLOWED_IMESSAGE_NUMBERS: '*', LAUNCH_DATE: LAUNCH };

const webDir = mkdtempSync(join(tmpdir(), 'stash-signup-'));
writeFileSync(join(webDir, 'waitlist.html'), '<h1>waitlist</h1>');
afterAll(() => rmSync(webDir, { recursive: true, force: true }));
afterEach(() => setFounderList(null));
const founders = () => setFounderList({ phones: new Set([FOUNDER]), emails: new Set([FOUNDER_EMAIL]) });

type Env = Record<string, string | undefined>;
interface Call { url: string; body: string }

/** A wall clock the tests move by hand (rate limits). */
function wall(start = 1_800_000_000_000) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

/**
 * The server wired the way server/index.ts wires it: real onboarding (bank in chat), the real sender and the real inbound lane, every
 * provider call into `calls`.
 */
async function boot(env: Env, o: { at?: string; store?: Store; w?: ReturnType<typeof wall>; logs?: string[] } = {}) {
  const store = o.store ?? createStore();
  const clock = createClock(o.at ?? NOW);
  const calls: Call[] = [];
  let n = 0;
  const fetchImpl = (async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: String(url), body: String(init?.body ?? '') });
    n += 1;
    return new Response(JSON.stringify({ sid: `SM${n}`, message_id: `lm${n}`, success: true }), { status: 201 });
  }) as typeof fetch;
  const send = createSender({ store, clock, env, fetchImpl });
  const deps: Deps = { store, clock, llm: null, send, baseUrl: BASE };
  const counts = { onboard: 0, inbound: 0 };
  const no = () => { throw new Error('not used here'); };
  const handlers: AppHandlers = {
    onboard: (i) => {
      counts.onboard += 1;
      return onboardUser(deps, {
        ...i,
        sendToWhatsApp: i.channel === 'whatsapp' && i.consent && allowList(env).includes(normalisePhone(i.phone)) && twilioConfig(env) !== null,
        sendToIMessage: i.channel === 'imessage' && i.consent && imessageAllowList(env).includes(normalisePhone(i.phone)) && loopConfig(env) !== null,
      });
    },
    inbound: (i) => { counts.inbound += 1; return receiveInbound(deps, send, i); },
    view: () => ({}) as UserView,
    scenario: async () => no(), setClock: async () => no(), advanceClock: async () => no(), reset: async () => no(),
    setWhatsApp: () => no(), setIMessage: () => no(),
  };
  const w = o.w ?? wall();
  const stripeCalls: string[] = [];
  const stripeFetch = (async (_u: RequestInfo | URL, init?: RequestInit) => {
    stripeCalls.push(String(init?.body ?? ''));
    return new Response(JSON.stringify({ id: 'cs_test_abcdefghijkl', url: 'https://checkout.stripe.com/x' }), { status: 200 });
  }) as typeof fetch;
  const app = await buildServer({
    // (Production readiness R5-6: the own /waitlist page, and so the fallback link to it, only with WAITLIST_CHECKOUT_ENABLED=1.)
    store, clock, handlers, env: { WAITLIST_CHECKOUT_ENABLED: '1', ...env }, webDir, waitlist: createWaitlist(), now: w.now, providerFetch: fetchImpl, log: (l) => o.logs?.push(l),
    register: (a) => registerLinkRoutes(a, {
      deps, providers: createProviders(env, (async () => { throw new Error('no network'); }) as typeof fetch, () => clock.now()), env, baseUrl: BASE, stripeFetch,
    }),
  });
  return { app, store, clock, calls, counts, w, deps, stripeCalls };
}

const form = (over: Record<string, unknown> = {}) => ({
  name: 'Sam', phone: '07700 900111', email: FOUNDER_EMAIL, app: 'whatsapp', country: 'GB', consent: true, ...over,
});
type App = Awaited<ReturnType<typeof boot>>['app'];
const signup = (app: App, payload: object | string, headers: Record<string, string> = {}, ip = '203.0.113.9') =>
  app.inject({ method: 'POST', url: '/api/signup', remoteAddress: ip, headers: { 'content-type': 'application/json', ...headers }, payload });

/** Let the background sign-up finish (the account is made after the answer has gone). */
const settled = () => new Promise((r) => setTimeout(r, 20));

const twilio = (app: App, from: string, body: string, sid: string) => {
  const params = { From: `whatsapp:${from}`, Body: body, MessageSid: sid };
  return app.inject({
    method: 'POST', url: '/webhooks/twilio',
    headers: { 'x-twilio-signature': computeSignature(TWILIO_TOKEN, `${BASE}/webhooks/twilio`, params) },
    payload: params,
  });
};
const loop = (app: App, from: string, text: string, id: string) => app.inject({
  method: 'POST', url: '/webhooks/loopmessage', headers: { authorization: LOOP_SECRET },
  payload: { event: 'message_inbound', webhook_id: `wh_${id}`, message_id: `m_${id}`, contact: from, text },
});

function trustedAccount(store: Store, phone: string, extra: Partial<{ email: string; paidAt: string; stopped: boolean }> = {}, history = false) {
  const s = newUserState({
    userId: `u_${phone.slice(-3)}`, name: 'Pat', phone, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false,
    consentAt: '2026-11-01T09:00:00.000Z', joinedAt: '2026-11-01T09:00:00.000Z', ...extra,
  }, history ? getPersona('sam')!.history('2026-11-11') : []);
  s.flags.sendToWhatsApp = true;
  s.flags.channel = 'whatsapp';
  s.flags.lastInboundAt = '2026-11-11T11:00:00.000Z';
  store.put(s);
  return s;
}

// ---------------------------------------------------------------------------------------------------------------------------------

describe('POST /api/signup is public', () => {
  it.each([['without SIMULATOR', {}], ['with SIMULATOR=1', { SIMULATOR: '1', ADMIN_SECRET }]])('is registered %s and needs no admin secret', async (_n, extra) => {
    founders();
    const t = await boot({ ...OPEN, ...extra });
    const res = await signup(t.app, form());
    expect(res.statusCode).toBe(200);
    await settled();
    expect(t.store.findByPhone(FOUNDER)).toBeDefined();
    await t.app.close();
  });

  it('makes a PENDING account through the bank-in-chat path and sends nothing until the number texts first', async () => {
    founders();
    const t = await boot(OPEN);
    await signup(t.app, form());
    await settled();
    const s = t.store.findByPhone(FOUNDER)!;
    expect(s.profile.personaId).toBe(BANK_IN_CHAT);
    expect(s.profile.email).toBe(FOUNDER_EMAIL);
    expect(s.flags.channel).toBe('whatsapp');
    expect(s.flags.sendToWhatsApp).toBe(true);
    expect(s.flags.lastInboundAt).toBeUndefined();
    expect(s.outbox.map((m) => [m.kind, m.delivery?.status])).toEqual([['intro', 'held'], ['link', 'held']]);
    expect(t.calls).toHaveLength(0); // nothing reached Twilio
    // The founder texts "Hi Stash" from their own phone: Stash answers (the held intro and bank link go, once).
    expect((await twilio(t.app, FOUNDER, 'Hi Stash', 'SMa')).statusCode).toBe(200);
    expect(t.calls.map((c) => new URLSearchParams(c.body).get('To'))).toEqual([`whatsapp:${FOUNDER}`, `whatsapp:${FOUNDER}`]);
    await t.app.close();
  });

  it('ignores any user id or persona in the body: the account is always a new random id on the bank flow', async () => {
    founders();
    const t = await boot(OPEN);
    await signup(t.app, form({ userId: 'u_mine', personaId: 'sam' }));
    await settled();
    const s = t.store.findByPhone(FOUNDER)!;
    expect(s.profile.userId).not.toBe('u_mine');
    expect(s.profile.personaId).toBe(BANK_IN_CHAT);
    await t.app.close();
  });

  it('answers with the text-first line and a link that opens a chat with Stash, never a user id or token', async () => {
    founders();
    const t = await boot(OPEN);
    const res = await signup(t.app, form());
    await settled();
    const body = res.json();
    expect(body.textFirst).toBe('Text Stash "Hi Stash" first: I can only reply once you have messaged me.');
    expect(body.chat).toEqual({ href: 'https://wa.me/14155238886?text=Hi%20Stash', to: '+14155238886', text: 'Hi Stash' });
    const s = t.store.findByPhone(FOUNDER)!;
    for (const secret of [s.profile.userId, s.profile.payToken, s.onboarding?.linkToken]) expect(res.body).not.toContain(String(secret));
    expect(Object.keys(body).sort()).toEqual(['beta', 'chat', 'ok', 'textFirst']);
    const im = await signup(t.app, form({ app: 'imessage', phone: '+447700900444', email: 'x@example.com' }));
    expect(im.json().chat).toEqual({ href: 'sms:+14155550199&body=Hi%20Stash', to: '+14155550199', text: 'Hi Stash' });
    await t.app.close();
  });

  it('the answer is the SAME whether the number is new, pending, already trusted, or not let in at all', async () => {
    founders();
    const store = createStore();
    trustedAccount(store, '+447700900555');
    setFounderList({ phones: new Set([FOUNDER, '+447700900555', '+447700900666']), emails: new Set() });
    const t = await boot(OPEN, { store });
    const answers: string[] = [];
    for (const [phone, email] of [
      [FOUNDER, 'a@example.com'], // new, a founder
      [FOUNDER, 'a@example.com'], // now pending
      ['+447700900555', 'b@example.com'], // trusted (has texted)
      [STRANGER, 'c@example.com'], // not a founder, in the beta: nothing made
    ]) {
      const res = await signup(t.app, form({ phone, email }), {}, `198.51.100.${answers.length + 1}`);
      expect(res.statusCode).toBe(200);
      answers.push(res.body);
      await settled();
    }
    expect(new Set(answers).size).toBe(1);
    await t.app.close();
  });

  it('a known trusted number is never changed by a sign-up', async () => {
    const store = createStore();
    const before = structuredClone(trustedAccount(store, FOUNDER, { email: 'pat@example.com' }));
    founders();
    const t = await boot(OPEN, { store });
    expect((await signup(t.app, form({ name: 'Mallory', email: FOUNDER_EMAIL, app: 'imessage' }))).statusCode).toBe(200);
    await settled();
    expect(t.counts.onboard).toBe(1); // a founder's number, so it reached onboarding, which keeps a trusted number as it is
    const after = t.store.findByPhone(FOUNDER)!;
    expect(after.profile).toEqual(before.profile);
    expect(after.flags.channel).toBe('whatsapp');
    expect(t.store.list()).toHaveLength(1);
    await t.app.close();
  });

  it('refuses a form without consent, a bad app, country, phone or email, and makes nothing', async () => {
    founders();
    const t = await boot(OPEN);
    for (const bad of [
      form({ consent: false }), form({ consent: 'true' }), form({ consent: undefined }), form({ app: 'sms' }), form({ country: 'FR' }),
      form({ phone: '12345' }), form({ email: 'not-an-email' }), form({ email: undefined }), form({ name: '   ' }), form({ name: 'x'.repeat(41) }),
    ]) {
      const res = await signup(t.app, bad, {}, `192.0.2.${Math.floor(Math.random() * 200)}`);
      expect(res.statusCode, JSON.stringify(bad)).toBe(400);
      expect(res.json().error).toBeTypeOf('string');
    }
    await settled();
    expect(t.counts.onboard).toBe(0);
    expect(t.store.list()).toHaveLength(0);
    await t.app.close();
  });

  it('turns a national number into E.164 with the chosen country', () => {
    expect(signupPhone('07700 900123', 'GB')).toBe('+447700900123');
    expect(signupPhone('0803 123 4567', 'NG')).toBe('+2348031234567');
    expect(signupPhone('0703 123 4567', 'NG')).toBe('+2347031234567'); // not taken for a UK 07 number
    expect(signupPhone('+44 7700 900123', 'NG')).toBe('+447700900123');
    expect(signupPhone('0044 7700 900123', 'GB')).toBe('+447700900123');
    expect(signupPhone('7700900123', 'GB')).toBe('7700900123'); // not guessed: fails the E.164 check
  });
});

describe('the sign-up limits', () => {
  it('per IP: the sign-up limit per address, then 429 and nothing made', async () => {
    const t = await boot(OPEN, { at: AFTER_LAUNCH });
    for (let i = 0; i < SIGNUP_PER_IP.limit; i++) {
      expect((await signup(t.app, form({ phone: `+4477009010${String(i).padStart(2, '0')}`, email: 'f@example.com' }))).statusCode).toBe(200);
    }
    const res = await signup(t.app, form({ phone: '+447700901099', email: 'f@example.com' }));
    expect(res.statusCode).toBe(429);
    await settled();
    expect(t.store.findByPhone('+447700901099')).toBeUndefined();
    expect(t.counts.onboard).toBe(SIGNUP_PER_IP.limit);
    t.w.advance(SIGNUP_PER_IP.windowMs);
    expect((await signup(t.app, form({ phone: '+447700901099', email: 'f@example.com' }))).statusCode).toBe(200);
    await t.app.close();
  });

  it('per phone: the sign-up limit per number (however it is written), then 429', async () => {
    founders();
    const t = await boot(OPEN);
    const ways = ['07700 900111', '+44 7700 900111', '0044 7700 900111', '+447700900111'];
    for (let i = 0; i < SIGNUP_PER_PHONE.limit; i++) expect((await signup(t.app, form({ phone: ways[i] }), {}, `198.51.100.${i}`)).statusCode).toBe(200);
    expect((await signup(t.app, form({ phone: ways[SIGNUP_PER_PHONE.limit] }), {}, '198.51.100.99')).statusCode).toBe(429);
    await t.app.close();
  });

  it('a body over the cap is a 413 and makes nothing', async () => {
    founders();
    const t = await boot(OPEN);
    const res = await signup(t.app, JSON.stringify(form({ name: 'Sam', padding: 'x'.repeat(SIGNUP_BODY_LIMIT) })));
    expect(res.statusCode).toBe(413);
    await settled();
    expect(t.counts.onboard).toBe(0);
    await t.app.close();
  });

  it('a browser page on another site is refused (403); the marketing site gets CORS headers; no Origin (not a browser page) passes', async () => {
    founders();
    const t = await boot(OPEN);
    const evil = await signup(t.app, form(), { origin: 'https://evil.example' });
    expect(evil.statusCode).toBe(403);
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
    await settled();
    expect(t.counts.onboard).toBe(0);

    const pre = await t.app.inject({ method: 'OPTIONS', url: '/api/signup', headers: { origin: SITE, 'access-control-request-method': 'POST' } });
    expect(pre.statusCode).toBe(204);
    expect(pre.headers['access-control-allow-origin']).toBe(SITE);
    expect(pre.headers['access-control-allow-methods']).toBe('POST');
    expect((await t.app.inject({ method: 'OPTIONS', url: '/api/signup', headers: { origin: 'https://evil.example' } })).statusCode).toBe(403);

    const ok = await signup(t.app, form(), { origin: SITE });
    expect(ok.statusCode).toBe(200);
    expect(ok.headers['access-control-allow-origin']).toBe(SITE);
    expect(ok.headers.vary).toContain('Origin');
    expect((await signup(t.app, form({ phone: '+447700900777', email: 'q@example.com' }), { origin: BASE })).statusCode).toBe(200); // own pages
    expect((await signup(t.app, form({ phone: '+447700900778', email: 'r@example.com' }))).statusCode).toBe(200);
    await t.app.close();
  });

  it('SIGNUP_ALLOWED_ORIGINS=* opens nothing', async () => {
    founders();
    const t = await boot({ ...OPEN, SIGNUP_ALLOWED_ORIGINS: '*' });
    expect((await signup(t.app, form(), { origin: 'https://evil.example' })).statusCode).toBe(403);
    await t.app.close();
  });
});

describe('the allow-list: * opens it to everyone signed up', () => {
  it('* matches any whole E.164 number; a list without * behaves exactly as before', () => {
    expect(allowList({ ALLOWED_WHATSAPP_NUMBERS: '*' }).includes('+2348012345678')).toBe(true);
    expect(imessageAllowList({ ALLOWED_IMESSAGE_NUMBERS: '+447700900333, *' }).includes('+15551234567')).toBe(true);
    expect(allowList({ ALLOWED_WHATSAPP_NUMBERS: '*' }).includes('')).toBe(false);
    expect(allowList({ ALLOWED_WHATSAPP_NUMBERS: '*' }).includes('*')).toBe(false);
    for (const raw of ['**', 'all', '+*', '', undefined, '+447700900333']) {
      expect(allowList({ ALLOWED_WHATSAPP_NUMBERS: raw }).includes(STRANGER), String(raw)).toBe(false);
    }
    expect(allowList({ ALLOWED_WHATSAPP_NUMBERS: `${LISTED}, *` })).toEqual([LISTED]); // * is not a number in the list
  });

  it('with *, a signed-up number that texts reaches the brain (after launch, anyone)', async () => {
    const store = createStore();
    trustedAccount(store, STRANGER);
    const t = await boot({ ...OPEN }, { store, at: AFTER_LAUNCH });
    await twilio(t.app, STRANGER, 'how am I doing', 'SM1');
    expect(t.counts.inbound).toBe(1);
    await t.app.close();
  });

  it('with *, a number with no account gets ONE line a day with the sign-up address, nothing else, and no account is made', async () => {
    const t = await boot(OPEN, { at: AFTER_LAUNCH });
    await twilio(t.app, STRANGER, 'hello?', 'SM1');
    await twilio(t.app, STRANGER, 'anyone there', 'SM2');
    expect(t.counts.inbound).toBe(0);
    expect(t.store.list()).toHaveLength(0);
    expect(t.calls).toHaveLength(1);
    const sent = new URLSearchParams(t.calls[0].body);
    expect(sent.get('To')).toBe(`whatsapp:${STRANGER}`);
    expect(sent.get('Body')).toBe(`Hi, I'm Stash. Sign up here first and I'll be ready for you: ${SIGNUP_URL}`);
    t.w.advance(DOOR_LINE_PER_PHONE.windowMs - 1);
    await twilio(t.app, STRANGER, 'still nothing', 'SM3');
    expect(t.calls).toHaveLength(1);
    t.w.advance(1);
    await twilio(t.app, STRANGER, 'next day', 'SM4');
    expect(t.calls).toHaveLength(2);
    expect(t.store.list()).toHaveLength(0);
    await t.app.close();
  });

  it('the same on iMessage', async () => {
    const t = await boot(OPEN, { at: AFTER_LAUNCH });
    await loop(t.app, STRANGER, 'hi', '1');
    await loop(t.app, STRANGER, 'hi again', '2');
    expect(t.calls).toHaveLength(1);
    expect(JSON.parse(t.calls[0].body)).toMatchObject({ contact: STRANGER, text: expect.stringContaining(SIGNUP_URL) });
    expect(t.counts.inbound).toBe(0);
    expect(t.store.list()).toHaveLength(0);
    await t.app.close();
  });

  it('a retried webhook, a STOP, a media-only text, or no SIGNUP_PAGE_URL: no line at all', async () => {
    const t = await boot(OPEN, { at: AFTER_LAUNCH });
    for (const text of ['STOP', 'stop', 'delete my data']) await twilio(t.app, STRANGER, text, `SM_${text}`);
    await twilio(t.app, STRANGER, '', 'SM_empty');
    expect(t.calls).toHaveLength(0);
    await twilio(t.app, STRANGER, 'hi', 'SM_hi');
    await twilio(t.app, '+447700900999', 'hi', 'SM_hi'); // the same MessageSid again: a replay
    expect(t.calls).toHaveLength(1);
    await t.app.close();

    const u = await boot({ ...OPEN, SIGNUP_PAGE_URL: undefined }, { at: AFTER_LAUNCH });
    await twilio(u.app, STRANGER, 'hi', 'SM1');
    expect(u.calls).toHaveLength(0);
    expect(doorLine({ SIGNUP_PAGE_URL: 'javascript:alert(1)' }, 'signup_line', 'hi')).toBeNull();
    await u.app.close();
  });

  it('with the list unset, or a plain list, the behaviour is as before: unlisted ignored, listed to the brain, no line to anyone', async () => {
    for (const env of <Env[]>[{ ...PROVIDERS }, { ...PROVIDERS, ALLOWED_WHATSAPP_NUMBERS: LISTED, LAUNCH_DATE: LAUNCH }]) {
      const t = await boot(env, { at: AFTER_LAUNCH });
      await twilio(t.app, STRANGER, 'hi', 'SM1');
      expect(t.calls).toHaveLength(0);
      expect(t.counts.inbound).toBe(0);
      await twilio(t.app, LISTED, 'hi', 'SM2');
      expect(t.counts.inbound).toBe(env.ALLOWED_WHATSAPP_NUMBERS ? 1 : 0);
      expect(t.calls).toHaveLength(0); // listed but no account: the brain finds nobody, as today
      expect(t.store.list()).toHaveLength(0);
      await t.app.close();
    }
  });

  it('with the list unset a public sign-up makes nothing (the number could never be texted)', async () => {
    founders();
    const t = await boot({ ...PROVIDERS, LAUNCH_DATE: LAUNCH }, { at: AFTER_LAUNCH });
    expect((await signup(t.app, form())).statusCode).toBe(200);
    await settled();
    expect(t.counts.onboard).toBe(0);
    await t.app.close();
  });
});

describe('the beta gate', () => {
  it('before launch: a founder (by phone) signs up; a non-founder gets nothing made and the same answer, pointing to the waitlist', async () => {
    founders();
    const t = await boot(OPEN);
    const a = await signup(t.app, form({ phone: FOUNDER, email: 'other@example.com' }));
    const b = await signup(t.app, form({ phone: STRANGER, email: 'stranger@example.com' }), {}, '198.51.100.2');
    await settled();
    expect(t.store.findByPhone(FOUNDER)).toBeDefined();
    expect(t.store.findByPhone(STRANGER)).toBeUndefined();
    expect(t.counts.onboard).toBe(1);
    expect(a.body).toBe(b.body);
    expect(b.json().beta).toBe(`Stash is open to early-access members until launch: if that's you, text from the number you joined with. Not on it yet? Join the waitlist: ${BASE}/waitlist`);
    await t.app.close();
  });

  it('before launch: a founder\'s EMAIL with another phone is not a founder (FOUNDER_MATCH_BY_EMAIL is false: emails are not verified)', async () => {
    founders();
    const t = await boot(OPEN);
    const res = await signup(t.app, form({ phone: STRANGER, email: ' Founder@Example.com ' }));
    expect(res.statusCode).toBe(200);
    await settled();
    expect(t.counts.onboard).toBe(0);
    expect(t.store.findByPhone(STRANGER)).toBeUndefined();
    // The reviewer's probe: then text "Hi Stash" from that phone. The waitlist line, no account, no bank link.
    await twilio(t.app, STRANGER, 'Hi Stash', 'SMx');
    expect(t.calls).toHaveLength(1);
    expect(new URLSearchParams(t.calls[0].body).get('Body')).toContain(`${BASE}/waitlist`);
    expect(t.store.list()).toHaveLength(0);
    // And billing never treats that profile as a founder.
    expect(accessOf({ phone: STRANGER, email: FOUNDER_EMAIL }, new Date(NOW), { LAUNCH_DATE: LAUNCH }).state).not.toBe('founder');
    expect(accessOf({ phone: FOUNDER }, new Date(NOW), { LAUNCH_DATE: LAUNCH }).state).toBe('founder');
    await t.app.close();
  });

  it('a number listed by hand skips the beta gate (the owner picked it)', async () => {
    const t = await boot({ ...OPEN, ALLOWED_WHATSAPP_NUMBERS: `${LISTED},*` });
    await signup(t.app, form({ phone: LISTED, email: 'tester@example.com' }));
    await settled();
    expect(t.store.findByPhone(LISTED)).toBeDefined();
    await t.app.close();
  });

  it('a number from another country is let in only when it is listed by hand (owner, 3 Dec 2026: team testers bank in the UK)', async () => {
    const NG = '+2348033140036';
    vi.stubEnv('UK_BANKS_ONLY', '1'); // the brain reads the switch from the process, as the demo sets it
    const t = await boot({ ...OPEN, ALLOWED_WHATSAPP_NUMBERS: `${NG},*`, UK_BANKS_ONLY: '1' });
    const listed = await signup(t.app, form({ phone: '+234 803 314 0036', email: 'tester@example.com' }));
    expect(listed.statusCode).toBe(200);
    // `*` is not by hand: another +234 number, or a listed number on the app it is not listed for, is refused with the UK line.
    const open = await signup(t.app, form({ phone: '+2348012345678', email: 'other@example.com' }), {}, '198.51.100.2');
    expect(open.statusCode).toBe(400);
    expect(open.json().error).toBe(JOIN_UK_ONLY_LINE);
    const otherApp = await signup(t.app, form({ phone: NG, email: 'tester@example.com', app: 'imessage' }), {}, '198.51.100.3');
    expect(otherApp.statusCode).toBe(400);
    // Still the UK as the country they bank in.
    expect((await signup(t.app, form({ phone: NG, email: 'tester@example.com', country: 'NG' }), {}, '198.51.100.4')).statusCode).toBe(400);
    await settled();
    expect(t.store.findByPhone(NG)?.profile.country).toBe('GB');
    expect(t.store.findByPhone('+2348012345678')).toBeUndefined();
    await t.app.close();
    vi.unstubAllEnvs();
  });

  it('from launch: anyone signs up, and the answer has no beta note', async () => {
    const t = await boot(OPEN, { at: AFTER_LAUNCH });
    const res = await signup(t.app, form({ phone: STRANGER, email: 'stranger@example.com' }));
    await settled();
    expect(t.store.findByPhone(STRANGER)).toBeDefined();
    expect(res.json().beta).toBeUndefined();
    await t.app.close();
  });

  it('LAUNCH_DATE unset or not a real day keeps the beta on (nobody but founders gets in)', async () => {
    for (const LAUNCH_DATE of [undefined, '2026-13-01', 'soon']) {
      const t = await boot({ ...OPEN, LAUNCH_DATE }, { at: AFTER_LAUNCH });
      const res = await signup(t.app, form({ phone: STRANGER, email: 'stranger@example.com' }));
      expect(res.statusCode).toBe(200);
      expect(res.json().beta).toBeTypeOf('string');
      await settled();
      expect(t.counts.onboard, String(LAUNCH_DATE)).toBe(0);
      await t.app.close();
    }
  });

  it('before launch, inbound: a non-founder with no account gets the waitlist line once a day; nothing made', async () => {
    founders();
    const t = await boot(OPEN);
    await twilio(t.app, STRANGER, 'hi', 'SM1');
    await twilio(t.app, STRANGER, 'hi', 'SM2');
    expect(t.calls).toHaveLength(1);
    expect(new URLSearchParams(t.calls[0].body).get('Body'))
      .toBe(`Hi, I'm Stash. I'm only open to early-access members for now, so join the waitlist here: ${BASE}/waitlist`);
    expect(t.store.list()).toHaveLength(0);
    expect(t.counts.inbound).toBe(0);
    await t.app.close();
  });

  it('before launch, inbound: a non-founder WITH an account is not let in by * (waitlist line, no brain)', async () => {
    founders();
    const store = createStore();
    trustedAccount(store, STRANGER);
    const t = await boot({ ...OPEN, WAITLIST_PAGE_URL: 'https://stashai.example/waitlist' }, { store });
    await twilio(t.app, STRANGER, 'how am I doing', 'SM1');
    expect(t.counts.inbound).toBe(0);
    expect(t.calls).toHaveLength(1);
    expect(new URLSearchParams(t.calls[0].body).get('Body')).toContain('https://stashai.example/waitlist');
    expect(t.store.findByPhone(STRANGER)!.inbox).toHaveLength(0);
    await t.app.close();
  });

  it('before launch, inbound: a founder with no account gets the sign-up line; a founder with an account reaches the brain', async () => {
    founders();
    const t = await boot(OPEN);
    await twilio(t.app, FOUNDER, 'hi', 'SM1');
    expect(new URLSearchParams(t.calls[0].body).get('Body')).toContain(SIGNUP_URL);
    expect(t.store.list()).toHaveLength(0);
    await t.app.close();

    const store = createStore();
    trustedAccount(store, FOUNDER, { email: 'pat@example.com' });
    trustedAccount(store, '+447700900888', { email: FOUNDER_EMAIL }); // the founder's email on another phone: not a founder (phone only)
    const u = await boot(OPEN, { store });
    await twilio(u.app, FOUNDER, 'how am I doing', 'SM1');
    expect(u.counts.inbound).toBe(1);
    await twilio(u.app, '+447700900888', 'how am I doing', 'SM2');
    expect(u.counts.inbound).toBe(1);
    expect(new URLSearchParams(u.calls.at(-1)!.body).get('Body')).toContain(`${BASE}/waitlist`);
    await u.app.close();
  });

  it('after launch, inbound: a non-founder with an account reaches the brain; with none, the sign-up line', async () => {
    const store = createStore();
    trustedAccount(store, STRANGER);
    const t = await boot(OPEN, { store, at: AFTER_LAUNCH });
    await twilio(t.app, STRANGER, 'how am I doing', 'SM1');
    expect(t.counts.inbound).toBe(1);
    await twilio(t.app, '+447700900999', 'hi', 'SM2');
    expect(new URLSearchParams(t.calls.at(-1)!.body).get('Body')).toContain(SIGNUP_URL);
    await t.app.close();
  });

  it('a stopped person not let in gets nothing at all', () => {
    const store = createStore();
    trustedAccount(store, STRANGER, { stopped: true });
    expect(admitInbound({ env: OPEN, store, now: new Date(NOW), app: 'whatsapp', phone: STRANGER })).toBe('ignore');
  });
});

describe('the admin sign-up is unchanged', () => {
  it('POST /api/onboard is still a 404 without SIMULATOR=1 and still needs the secret with it', async () => {
    const t = await boot(OPEN);
    expect((await t.app.inject({ method: 'POST', url: '/api/onboard', payload: { name: 'Eve', phone: STRANGER, personaId: 'bank', consent: true, email: 'e@example.com' } })).statusCode).toBe(404);
    await t.app.close();
    const u = await boot({ ...OPEN, SIMULATOR: '1', ADMIN_SECRET });
    const payload = { name: 'Eve', phone: STRANGER, personaId: 'bank', consent: true, email: 'e@example.com' };
    expect((await u.app.inject({ method: 'POST', url: '/api/onboard', payload })).statusCode).toBe(401);
    const ok = await u.app.inject({ method: 'POST', url: '/api/onboard', payload, headers: { 'x-admin-secret': ADMIN_SECRET } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ userId: expect.stringMatching(/^u_/), textFirst: expect.any(String) });
    await u.app.close();
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Rework round 1
// ---------------------------------------------------------------------------------------------------------------------------------

/** A made-up Content SID for every template and language. */
function templateSids(): Record<string, string> {
  const out: Record<string, string> = {};
  let i = 0;
  for (const n of TEMPLATE_NAMES) for (const l of TEMPLATE_LANGUAGES) out[templateEnvName(n, l)] = `HX${(i++).toString(16).padStart(32, '0')}`;
  return out;
}
const NOBODY = () => setFounderList({ phones: new Set(), emails: new Set() });
const THREE_DAYS = 3 * 24 * 3_600_000;
const bodies = (calls: Call[]) => calls.map((c) => new URLSearchParams(c.body).get('Body') ?? '');

describe('rework 1: an existing account that * does not let in', () => {
  it('its STOP reaches the brain (stopped), it gets only the STOP answer, and the scheduler sends nothing after', async () => {
    NOBODY();
    const store = createStore();
    trustedAccount(store, STRANGER, {}, true);
    const t = await boot(OPEN, { store });
    await twilio(t.app, STRANGER, 'STOP', 'SM1');
    expect(t.store.findByPhone(STRANGER)!.profile.stopped).toBe(true);
    expect(t.calls).toHaveLength(1); // the STOP answer ('optout'), nothing else
    expect(bodies(t.calls)[0]).not.toContain('waitlist');
    await advanceTo(t.deps, new Date(t.clock.now().getTime() + THREE_DAYS));
    expect(t.calls).toHaveLength(1); // 0 provider calls after the STOP answer
    await t.app.close();
  });

  it('"delete my data" reaches the brain too (it asks to confirm, and the confirmation deletes)', async () => {
    NOBODY();
    const store = createStore();
    trustedAccount(store, STRANGER, {}, true);
    const t = await boot(OPEN, { store });
    await twilio(t.app, STRANGER, 'delete my data', 'SM1');
    expect(t.store.findByPhone(STRANGER)!.flags.deleteAskedAt).toBeDefined();
    expect(t.counts.inbound).toBe(1);
    await twilio(t.app, STRANGER, 'DELETE', 'SM2');
    expect(t.counts.inbound).toBe(2);
    expect(t.store.findByPhone(STRANGER)).toBeUndefined();
    await t.app.close();
  });

  it('it is never sent anything proactive (a founder in the same place is)', async () => {
    for (const founder of [false, true]) {
      if (founder) setFounderList({ phones: new Set([STRANGER]), emails: new Set() }); else NOBODY();
      const store = createStore();
      trustedAccount(store, STRANGER, {}, true);
      const t = await boot({ ...OPEN, ...templateSids() }, { store }); // every template ready, so only the gate can stop a send
      const out = await advanceTo(t.deps, new Date(t.clock.now().getTime() + THREE_DAYS));
      if (founder) {
        expect(t.calls.length, 'the control: a founder does get messages').toBeGreaterThan(0);
      } else {
        expect(out.length, 'the scheduler did try').toBeGreaterThan(0);
        expect(t.calls).toHaveLength(0);
      }
      await t.app.close();
    }
  });
});

describe('rework 3: two different sign-ups for a never-texted number', () => {
  it('leave it with no name and no email: greeted "Hey there", and the checkout carries no customer_email', async () => {
    const t = await boot({ ...OPEN, STRIPE_SECRET_KEY: 'sk_test_x' }, { at: AFTER_LAUNCH });
    await signup(t.app, form({ name: 'Mallory', email: 'mallory@example.com' }), {}, '198.51.100.1');
    await settled();
    expect(t.store.findByPhone(FOUNDER)!.profile.name).toBe('Mallory');
    await signup(t.app, form({ name: 'Sam', email: 'sam@example.com' }), {}, '198.51.100.2');
    await settled();
    const s = t.store.findByPhone(FOUNDER)!;
    expect(s.profile.name).toBe('');
    expect(s.profile.email).toBeUndefined();
    // A third sign-up with the first details does not bring them back.
    await signup(t.app, form({ name: 'Mallory', email: 'mallory@example.com' }), {}, '198.51.100.3');
    await settled();
    expect(t.store.findByPhone(FOUNDER)!.profile.name).toBe('');

    await twilio(t.app, FOUNDER, 'Hi Stash', 'SM1');
    const sent = bodies(t.calls);
    expect(sent[0]).toMatch(/^Hey there 👋 Thank you for joining Stash/);
    expect(sent.join('\n')).not.toContain('Mallory');

    const pay = await t.app.inject({ method: 'GET', url: `/pay/${t.store.findByPhone(FOUNDER)!.profile.payToken}` });
    expect(pay.statusCode).toBe(303);
    expect(t.stripeCalls).toHaveLength(1);
    expect(new URLSearchParams(t.stripeCalls[0]).has('customer_email')).toBe(false);
    await t.app.close();
  });

  it('the same details twice keep the name and email (only a disagreement clears them)', async () => {
    founders();
    const t = await boot(OPEN);
    await signup(t.app, form({ name: 'sam', email: 'Sam@Example.com' }), {}, '198.51.100.1');
    await settled();
    await signup(t.app, form({ name: 'Sam', email: 'sam@example.com ' }), {}, '198.51.100.2');
    await settled();
    const s = t.store.findByPhone(FOUNDER)!;
    expect(s.profile.name).toBe('Sam');
    expect(s.profile.email).toBe('sam@example.com');
    await t.app.close();
  });

  it('a nameless person still reads well everywhere their name is used', () => {
    expect(smalltalk({ name: '' })).toMatch(/^Hi there 😊/);
    expect(intro('')).toMatch(/^Hey there 👋/);
    expect(dailyMorningTemplate('', { overWeek: false, remainingWeek: 5000, allowanceToday: 1000, spentToday: 0 } as DayState)?.vars[0]).toBe('there');
  });
});
