// Phase 3, task 3.3: logs never carry secrets, tokens, full phone numbers, emails, message bodies, model replies, or bank text.
//
// Every flow below puts MARKER strings into each sensitive field (a phone number, an email, a message body, a bank description, a
// key, a link token, a model reply) and asserts that no marker appears in anything the server wrote: stdout lines, the guard.log
// file lines, and anything sent to console. No network: every provider call goes through an injected fake fetch.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProviders } from '../src/bank';
import { syncBank } from '../src/bank/sync';
import { SyncError } from '../src/bank/types';
import { createVault } from '../src/bank/vault';
import { onboardUser } from '../src/brain/onboard';
import { createLlm, FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { createClock } from '../src/clock';
import {
  createLogSinks, errorName, guardRuleOf, looksLikeName, maskPhone, maskUserId, redactLine, safeEcho, safeError, safeText,
} from '../src/log';
import { tickAll } from '../src/scheduler/scheduler';
import { receiveInbound } from '../src/server/inbound';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { StripeError } from '../src/server/stripe';
import { createWaitlist } from '../src/server/waitlist';
import { createStore, newUserState } from '../src/store/store';
import { createSender } from '../src/transport';
import { computeSignature, sendWhatsApp } from '../src/transport/twilio';
import { sendIMessage } from '../src/transport/loopmessage';
import { createRecordingSender } from '../src/transport/outbox';
import type { Deps } from '../src/types';
import { bankWorld, TL_REFRESH } from './support/fakeBank';
import { ADMIN_ENV, asAdmin } from './support/admin';

// ---- markers ------------------------------------------------------------------------------------------------------
const M = {
  phoneE164: '+447700912345',
  phoneLocal: '07700912345',
  phoneDigits: '7700912345',
  legacyId: 'u_447700912345',
  email: 'marker.person@example.test',
  body: 'MARKERBODY',
  desc: 'MARKERDESC',
  amount: '4242.42',
  key: 'sk_test_MARKERKEY1234567890',
  token: 'MARKERTOKENabcdefghij0123456789',
  reply: 'MARKERREPLY',
  name: 'MARKERNAME',
};
const leaks = (text: string): string[] => Object.values(M).filter((m) => text.includes(m));

const BASE = 'https://stash.example.test';
const TWILIO_TOKEN = 'twilio-test-token-MARKERTWILIOTOKEN';
const LOOP_SECRET = 'loop-test-secret-MARKERLOOPSECRET';
const LOOP_KEY = 'loop-key-MARKERLOOPKEY';
const WHSEC = 'whsec_MARKERWHSEC';
const NOW = new Date('2026-11-09T09:00:00.000Z');

const consoleCalls: string[] = [];
beforeEach(() => {
  consoleCalls.length = 0;
  for (const m of ['log', 'warn', 'error', 'info', 'debug'] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { consoleCalls.push(a.map(String).join(' ')); });
  }
});
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

/** What the server writes: stdout lines and guard.log file lines. */
function captured(simulator = false) {
  const out: string[] = [];
  const file: string[] = [];
  const sinks = createLogSinks({ simulator, now: () => NOW, out: (l) => out.push(l), appendFile: (l) => file.push(l) });
  // `rawLog` is the same destination WITHOUT the sink's redaction: a test that uses it proves the call site itself writes a safe line,
  // not that the sink happened to clean it up (the sink is the last line of defence, tested on its own above).
  const rawLog = (line: string) => { out.push(line); };
  return { ...sinks, rawLog, out, file, all: () => [...out, ...file, ...consoleCalls].join('\n') };
}

// ---- the helpers ----------------------------------------------------------------------------------------------------
describe('log helpers', () => {
  it('maskPhone keeps the country prefix and the last three digits only', () => {
    expect(maskPhone(M.phoneE164)).toBe('+44•••345');
    expect(maskPhone('+234 801 234 5678')).toBe('+23•••678');
    expect(maskPhone(M.phoneLocal)).toBe('•••345');
    expect(maskPhone('')).toBe('•••');
    expect(maskPhone(undefined)).toBe('•••');
    expect(maskPhone('12')).toBe('•••');
  });
  // Hardening round 2: was "keeps a random id readable" (a random id was printed in full); every id is now masked the same way.
  it('maskUserId masks every id the same way: ids built from a phone number keep 3 digits, a random id its last 4 characters', () => {
    expect(maskUserId(M.legacyId)).toBe('u_•••345');
    expect(maskUserId('u_+447700912345')).toBe('u_•••345');
    expect(maskUserId('u_Qm3x0pR2s9wYkLmN4oP8aA')).toBe('u_•••P8aA');
    expect(maskUserId('u_Qm3x0pR2s9wYkLmN4oP8aA')).not.toContain('Qm3x0pR2');
    expect(maskUserId('u_Zz9x0pR2s9wYkLmN4oP8aB')).not.toBe(maskUserId('u_Qm3x0pR2s9wYkLmN4oP8aA')); // two accounts still tell apart
    expect(maskUserId('u1')).toBe('•••u1');
    // and a raw id written into a line is masked by the sink's last line of defence
    expect(redactLine('2026-11-09T09:00:00.000Z u_Qm3x0pR2s9wYkLmN4oP8aA number not in context')).toBe('2026-11-09T09:00:00.000Z u_•••P8aA number not in context');
    expect(maskUserId('someone@example.test')).toBe('•••'); // anything odd is masked
    expect(maskUserId(undefined)).toBe('•••');
  });
  it('errorName says what failed (name, plain code, status), never the message', () => {
    expect(errorName(new TypeError(`bad ${M.body} ${M.phoneE164}`))).toBe('TypeError');
    expect(errorName(new StripeError(`No such customer ${M.email} ${M.key}`, 402, 'card_declined'))).toBe('StripeError (code card_declined, status 402)');
    expect(errorName(Object.assign(new Error('x'), { code: 'ECONNRESET' }))).toBe('Error (code ECONNRESET)');
    expect(errorName(Object.assign(new Error('x'), { code: `has spaces ${M.body}` }))).toBe('Error');
    expect(errorName('a string')).toBe('a non-error was thrown');
  });
  it('safeError adds the message only when it is a few plain words from our own code', () => {
    expect(safeError(new Error('send failed'))).toBe('Error: send failed');
    for (const bad of [`failed for ${M.phoneE164}`, `no such customer ${M.email}`, 'Invalid API Key provided: sk_test_x', 'x'.repeat(80), "it said: 'MARKERBODY'", 'code 402']) {
      expect(safeError(new Error(bad)), bad).toBe('Error');
    }
    expect(safeError(new StripeError('Your card was declined', 402, 'card_declined'))).toBe('StripeError (code card_declined, status 402)'); // a third party's words
  });
  it('redactLine masks phones, legacy ids, emails, link tokens, keys and auth headers', () => {
    const line = `x ${M.phoneE164} y ${M.phoneLocal} z ${M.legacyId} ${M.email} /link/${M.token} /pay/${M.token} ${M.key} Bearer abc.def-123456 whsec_abc123def456`;
    const out = redactLine(line);
    expect(leaks(out)).toEqual([]);
    expect(out).toContain('+44•••345');
    expect(out).toContain('/link/[token]');
    // Hardening round 2: was kept in full; a random id is now masked like every other id.
    expect(redactLine('2026-11-09T09:00:00.000Z u_Qm3x0pR2s9wYkLmN4oP8aA 3 txns £12.50')).toBe('2026-11-09T09:00:00.000Z u_•••P8aA 3 txns £12.50');
  });
  it('safeText redacts, flattens and caps an authored message', () => {
    expect(safeText(`TrueLayer answered 401\nfor ${M.phoneE164}`)).toBe('TrueLayer answered 401 for +44•••345');
    expect(safeText('a'.repeat(300)).length).toBe(120);
  });
  it('guardRuleOf keeps the rule and drops the text it fired on', () => {
    expect(guardRuleOf(`number not in context: £${M.amount} ${M.reply}`)).toBe('number not in context');
    expect(guardRuleOf('empty reply')).toBe('empty reply');
  });
  it('looksLikeName accepts plain names and withholds anything key-like', () => {
    for (const ok of ['claude', 'openai', 'gemini', 'real', 'virtual', 'nope', 'x', 'my_provider']) expect(looksLikeName(ok), ok).toBe(true);
    for (const bad of ['sk-proj-abc', 'AIzaSyFAKE', 'abc123def456', 'a'.repeat(21), 'has.dot', 'a:b', '1234', 'sk_test_x', '']) expect(looksLikeName(bad), bad).toBe(false);
  });
  it('safeEcho shows plain names, withholds the rest whole, and shows only a few pieces', () => {
    expect(safeEcho('nope')).toBe('nope');
    expect(safeEcho('openai;gemini')).toBe('openai;gemini');
    expect(safeEcho(',,')).toBe(',,');
    expect(safeEcho('  x  ')).toBe('x');
    expect(safeEcho('sk-proj-FAKEKEY1234567890abcdef')).toBe('an unrecognised value');
    expect(safeEcho('foo,sk-ant-api03-SECRET')).toBe('foo,an unrecognised value');
    expect(safeEcho('a,b,c,d,e,f,g,h')).toBe('a,b,c,d,e,f…');
    expect(safeEcho('line1\nline2')).not.toContain('\n');
  });
});

// ---- the LLM_PROVIDERS warning ------------------------------------------------------------------------------------
describe('the LLM_PROVIDERS warning', () => {
  const FAKE_KEY = 'sk-proj-FAKEKEY1234567890abcdefghijklmnop';
  const warnOf = (env: Record<string, string | undefined>) => {
    const warnings: string[] = [];
    const llm = createLlm(env, undefined, (m) => warnings.push(m));
    return { warnings, llm };
  };

  it.each([
    FAKE_KEY,
    `claude, ${FAKE_KEY}`,
    `${FAKE_KEY.slice(0, 12)},${FAKE_KEY.slice(12)}`,
    `AIzaSyFAKEKEY0123456789abcdefghijklmnopq`,
    `key=${FAKE_KEY}`,
    `${FAKE_KEY}\nsecond line`,
    'short-FAKE-9',
  ])('a value holding a key never reaches the warning: %j', (value) => {
    const { warnings } = warnOf({ OPENAI_API_KEY: FAKE_KEY, LLM_PROVIDERS: value.startsWith('claude') ? 'zzz' + value : value });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('LLM_PROVIDERS');
    expect(warnings[0]).not.toContain('FAKEKEY');
    expect(warnings[0]).not.toContain('sk-proj');
    expect(warnings[0]).not.toContain('AIza');
    expect(warnings[0]).not.toContain('\n');
    expect(warnings[0]).toContain('an unrecognised value');
  });

  it('an unknown plain name is printed, capped, and only that', () => {
    const { warnings } = warnOf({ OPENAI_API_KEY: 'k', LLM_PROVIDERS: 'mistral' });
    expect(warnings[0]).toContain('"mistral"');
    const long = warnOf({ OPENAI_API_KEY: 'k', LLM_PROVIDERS: 'a'.repeat(60) });
    expect(long.warnings[0]).not.toContain('aaaa');
  });

  it('warns once when LLM_PROVIDERS lists only providers that have no key, and the model is off', () => {
    const { warnings, llm } = warnOf({ OPENAI_API_KEY: 'k', LLM_PROVIDERS: 'claude,gemini' });
    expect(llm).toBeNull();
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('claude, gemini');
    expect(warnings[0]).toContain('no key');
    expect(warnings[0]).toContain('rules and templates only');
    expect(warnings[0]).not.toContain('OPENAI');
  });
  it('does not warn when a listed provider has a key, or when nothing is set', () => {
    expect(warnOf({ OPENAI_API_KEY: 'k', LLM_PROVIDERS: 'claude,openai' }).warnings).toEqual([]);
    expect(warnOf({ OPENAI_API_KEY: 'k' }).warnings).toEqual([]);
    expect(warnOf({}).warnings).toEqual([]);
  });
  it('the default warning goes to console.warn and carries no key either', () => {
    createLlm({ LLM_PROVIDERS: FAKE_KEY });
    expect(consoleCalls).toHaveLength(1);
    expect(consoleCalls[0]).not.toContain('FAKEKEY');
  });
});

// ---- the server's sinks ----------------------------------------------------------------------------------------------
describe('createLogSinks', () => {
  it('redacts every line, with a time, to stdout, and writes no file unless SIMULATOR=1', () => {
    const c = captured(false);
    c.log(`sent to ${M.phoneE164} ${M.email} ${M.legacyId} /link/${M.token}`);
    // Task 6.2: every line is one JSON object; what it says is the same redacted text.
    expect(c.out.map((l) => JSON.parse(l))).toEqual([{
      time: '2026-11-09T09:00:00.000Z', level: 'info', area: 'sent', user: 'u_•••345', msg: 'sent to +44•••345 [email] u_•••345 /link/[token]',
    }]);
    expect(c.file).toEqual([]);
  });
  it('with SIMULATOR=1 the redacted lines are also appended to the file', () => {
    const c = captured(true);
    c.log(`sent to ${M.phoneE164}`);
    expect(c.file.map((l) => JSON.parse(l))).toEqual([{ time: '2026-11-09T09:00:00.000Z', level: 'info', area: 'sent', msg: 'sent to +44•••345' }]);
    expect(c.file.every((l) => l.endsWith('\n') && l.indexOf('\n') === l.length - 1)).toBe(true); // one line each
  });
  it('a rejected model reply: a safe line to stdout always; the reply text only in the file, only with SIMULATOR=1', () => {
    const entry = { at: NOW.toISOString(), userId: M.legacyId, reason: `number not in context: £${M.amount}`, reply: `${M.reply} £${M.amount}` };
    const live = captured(false);
    live.guardLog(entry);
    expect(live.out.map((l) => JSON.parse(l))).toEqual([{
      time: '2026-11-09T09:00:00.000Z', level: 'warn', area: 'guard', user: 'u_•••345', msg: 'guard rejected a reply for u_•••345: number not in context',
    }]);
    expect(live.file).toEqual([]);
    const sim = captured(true);
    sim.guardLog(entry);
    expect(sim.out.join('\n')).not.toContain(M.reply);
    expect(sim.file.join('')).toContain(`${M.reply} £${M.amount}`); // the simulator's own file keeps the text
  });
  it('a sink that cannot write never throws', () => {
    const log = createLogSinks({ simulator: true, now: () => NOW, out: () => { throw new Error('disk'); }, appendFile: () => { throw new Error('full'); } }).log;
    expect(() => log('x')).not.toThrow();
  });
});

// ---- a live server, flow by flow ---------------------------------------------------------------------------------------
function liveWorld(o: { simulator?: boolean; fetchImpl?: typeof fetch; failInbound?: boolean; stripeFetch?: typeof fetch } = {}) {
  const store = createStore();
  const clock = createClock(NOW.toISOString());
  const c = captured(o.simulator === true);
  const env: Record<string, string | undefined> = {
    TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: TWILIO_TOKEN, TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886',
    ALLOWED_WHATSAPP_NUMBERS: M.phoneE164, PUBLIC_BASE_URL: BASE,
    WAITLIST_CHECKOUT_ENABLED: '1', // production readiness R5-6: the in-app checkout's logs are pinned here
    LOOPMESSAGE_API_KEY: LOOP_KEY, LOOPMESSAGE_WEBHOOK_SECRET: LOOP_SECRET, ALLOWED_IMESSAGE_NUMBERS: M.phoneE164,
    STRIPE_SECRET_KEY: M.key, STRIPE_WEBHOOK_SECRET: WHSEC,
    ...(o.simulator ? ADMIN_ENV : {}),
  };
  const send = createSender({ store, clock, env, fetchImpl: o.fetchImpl, log: c.rawLog });
  const deps: Deps = {
    store, clock, llm: null, send, log: c.rawLog, guardLog: c.guardLog, baseUrl: BASE,
    bank: { providers: createProviders({}), vault: createVault({}) },
  };
  const stub = () => { throw new Error('not used'); };
  const handlers: AppHandlers = {
    onboard: (i) => onboardUser(deps, { ...i, sendToWhatsApp: i.channel === 'whatsapp', sendToIMessage: i.channel === 'imessage' }),
    inbound: o.failInbound
      ? async () => { throw new Error(`parse failed for ${M.body} from ${M.phoneE164} ${M.email}`); }
      : (i) => receiveInbound(deps, send, i),
    view: stub, scenario: stub, setClock: stub, advanceClock: stub, reset: stub, setWhatsApp: stub, setIMessage: stub,
  };
  return { store, clock, c, env, send, deps, handlers, o };
}

async function server(w: ReturnType<typeof liveWorld>) {
  const app = await buildServer({
    store: w.store, clock: w.clock, handlers: w.handlers, env: w.env, webDir: '/nonexistent', log: w.c.rawLog,
    waitlist: createWaitlist(), stripeFetch: w.o.stripeFetch ?? ((async () => new Response('{}', { status: 200 })) as typeof fetch),
    register: (a) => registerLinkRoutes(a, { deps: w.deps, providers: w.deps.bank!.providers, env: w.env, baseUrl: BASE, log: w.c.rawLog, stripeFetch: w.o.stripeFetch }),
  });
  return w.env.SIMULATOR === '1' ? asAdmin(app) : app;
}

const twilioHook = (app: Awaited<ReturnType<typeof server>>, p: Record<string, string>) =>
  app.inject({
    method: 'POST', url: '/webhooks/twilio',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-twilio-signature': computeSignature(TWILIO_TOKEN, `${BASE}/webhooks/twilio`, p) },
    payload: new URLSearchParams(p).toString(),
  });
const loopHook = (app: Awaited<ReturnType<typeof server>>, body: object) =>
  app.inject({ method: 'POST', url: '/webhooks/loopmessage', headers: { authorization: LOOP_SECRET, 'content-type': 'application/json' }, payload: body });

describe('no marker reaches a log: sign-up, inbound on both webhooks, send failures', () => {
  // The provider rejects the send and echoes the number and the text back, as a real one can.
  const echoing = (async () => new Response(JSON.stringify({
    code: 21211, success: false, message: `The 'To' number ${M.phoneE164} is not valid for text ${M.body} (${M.email}) ${M.key} ${TWILIO_TOKEN}`,
  }), { status: 400 })) as typeof fetch;

  it('sign-up through the control panel, then the first text on WhatsApp whose send is rejected', async () => {
    const w = liveWorld({ simulator: true, fetchImpl: echoing });
    const app = await server(w);
    const res = await app.inject({
      method: 'POST', url: '/api/onboard',
      payload: { name: M.name, phone: M.phoneE164, personaId: 'sam', email: M.email, consent: true, channel: 'whatsapp' },
    });
    expect(res.statusCode).toBe(200);
    // The first text releases what was held; the provider rejects it.
    expect((await twilioHook(app, { From: `whatsapp:${M.phoneE164}`, To: 'whatsapp:+14155238886', Body: `Hi Stash ${M.body}`, MessageSid: 'SM1', NumMedia: '0' })).statusCode).toBe(200);
    // And a second text, an ordinary question.
    expect((await twilioHook(app, { From: `whatsapp:${M.phoneE164}`, To: 'whatsapp:+14155238886', Body: `can I afford £${M.amount} ${M.body}?`, MessageSid: 'SM2', NumMedia: '0' })).statusCode).toBe(200);
    const text = w.c.all();
    expect(text.length).toBeGreaterThan(50); // something WAS logged: the failed sends, the held lines
    expect(leaks(text)).toEqual([]);
    expect(text).not.toContain(TWILIO_TOKEN);
    expect(text).not.toContain(LOOP_KEY);
    expect(text).toMatch(/failed \(Twilio 21211\)/); // an operator still sees that it failed, and why in one word
    expect(text).toMatch(/held until they text Stash/);
    await app.close();
  });

  it('the same on iMessage: a rejected LoopMessage send', async () => {
    const loopFail = (async () => new Response(JSON.stringify({ success: false, code: 400, message: `bad contact ${M.phoneE164} text ${M.body} ${LOOP_KEY}` }), { status: 400 })) as typeof fetch;
    const w = liveWorld({ simulator: true, fetchImpl: loopFail });
    const app = await server(w);
    await app.inject({ method: 'POST', url: '/api/onboard', payload: { name: M.name, phone: M.phoneE164, personaId: 'sam', email: M.email, consent: true, channel: 'imessage' } });
    const r = await loopHook(app, { event: 'message_inbound', webhook_id: 'w1', message_id: 'm1', contact: M.phoneE164, text: `Hi Stash ${M.body}` });
    expect(r.statusCode).toBe(200);
    const text = w.c.all();
    expect(leaks(text)).toEqual([]);
    expect(text).not.toContain(LOOP_KEY);
    expect(text).toMatch(/failed \(LoopMessage 400\)/);
    await app.close();
  });

  it('a handler that fails on both webhooks logs the error name only', async () => {
    const w = liveWorld({ failInbound: true });
    const app = await server(w);
    await twilioHook(app, { From: `whatsapp:${M.phoneE164}`, To: 'whatsapp:+14155238886', Body: M.body, MessageSid: 'SM9', NumMedia: '0' });
    await loopHook(app, { event: 'message_inbound', webhook_id: 'w9', message_id: 'm9', contact: M.phoneE164, text: M.body });
    const text = w.c.all();
    expect(text).toContain('webhook inbound failed (Error)');
    expect(text).toContain('imessage inbound failed (Error)');
    expect(leaks(text)).toEqual([]);
    await app.close();
  });

  it('a failing Loop delivery report logs the code, not the provider message id', async () => {
    const w = liveWorld({});
    const app = await server(w);
    await loopHook(app, { event: 'message_failed', webhook_id: 'w10', message_id: `${M.body}-${M.phoneE164}`, error_code: 130 });
    const text = w.c.all();
    expect(text).toContain('imessage delivery failed (code 130)');
    expect(leaks(text)).toEqual([]);
    await app.close();
  });

  it('a route that throws logs the error name, not its message', async () => {
    const w = liveWorld({ simulator: true });
    w.handlers.view = () => { throw new TypeError(`cannot read ${M.body} of ${M.phoneE164}`); };
    const store = w.store;
    store.put(newUserState({ userId: 'u1', name: M.name, phone: M.phoneE164, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []));
    const app = await server(w);
    // handlers throw -> run() turns it into a 400 for the panel; an error from OUTSIDE a handler is a 500 and is the logged one
    store.get = () => { throw new TypeError(`store broke ${M.body} ${M.phoneE164}`); };
    const res = await app.inject({ method: 'GET', url: '/api/users/u1/thread' });
    expect(res.statusCode).toBe(500);
    expect(w.c.all()).toContain('server error: TypeError');
    expect(leaks(w.c.all())).toEqual([]);
    await app.close();
  });
});

describe('no marker reaches a log: Stripe failures', () => {
  const stripeEcho = (async () => new Response(JSON.stringify({
    error: { code: 'resource_missing', message: `No such customer ${M.email} for ${M.phoneE164}, key ${M.key}, text ${M.body}` },
  }), { status: 404 })) as typeof fetch;

  it('a failed waitlist checkout logs the error name, code and status only', async () => {
    const w = liveWorld({ stripeFetch: stripeEcho });
    const app = await server(w);
    const r = await app.inject({ method: 'POST', url: '/api/waitlist/checkout', payload: { phone: M.phoneLocal } });
    expect(r.statusCode).toBe(502);
    const text = w.c.all();
    expect(text).toContain('stripe call failed: StripeError (code resource_missing, status 404): Stripe has no such object');
    expect(leaks(text)).toEqual([]);
    await app.close();
  });

  it('a refused key is named in our words, and Stripe\'s message (which echoes the key) is not logged', async () => {
    const refused = (async () => new Response(JSON.stringify({ error: { type: 'invalid_request_error', message: `Invalid API Key provided: ${M.key} for ${M.email}` } }), { status: 401 })) as typeof fetch;
    const w = liveWorld({ stripeFetch: refused });
    const app = await server(w);
    expect((await app.inject({ method: 'POST', url: '/api/waitlist/checkout', payload: { phone: M.phoneLocal } })).statusCode).toBe(502);
    const text = w.c.all();
    expect(text).toContain('stripe call failed: StripeError (status 401): Invalid API Key: Stripe refused the key');
    expect(leaks(text)).toEqual([]);
    await app.close();
  });

  it('a failed pay-page checkout and a failed session check log the same way', async () => {
    const w = liveWorld({ stripeFetch: stripeEcho });
    const app = await server(w);
    const state = newUserState({ userId: 'u_Abc123', name: M.name, phone: M.phoneE164, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []);
    state.profile.email = M.email;
    state.onboarding = undefined;
    state.profile.payToken = M.token;
    state.profile.payTokenAt = NOW.toISOString();
    w.store.put(state);
    const a = await app.inject({ method: 'GET', url: `/pay/${M.token}` });
    expect(a.statusCode).toBe(502);
    const b = await app.inject({ method: 'GET', url: `/pay/${M.token}?session_id=cs_test_abcdefghijklmnop` });
    expect(b.statusCode).toBe(502);
    const text = w.c.all();
    expect(text).toContain('stripe subscription failed: StripeError (code resource_missing, status 404): Stripe has no such object');
    expect(text).toContain('stripe pay check failed: StripeError (code resource_missing, status 404): Stripe has no such object');
    expect(leaks(text)).toEqual([]);
    await app.close();
  });

  it('a paid session that is not counted does not log its id or amount', async () => {
    const w = liveWorld({});
    const app = await server(w);
    const { createHmac } = await import('node:crypto');
    const payload = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed', data: { object: {
      id: 'cs_test_MARKERSESSIONID0123', mode: 'payment', payment_status: 'unpaid', amount_total: 424242, currency: 'gbp', client_reference_id: 'no-such-entry',
    } } });
    const t = Math.floor(NOW.getTime() / 1000);
    // The webhook's clock is real; sign with the current time.
    const ts = Math.floor(Date.now() / 1000);
    const sig = `t=${ts},v1=${createHmac('sha256', WHSEC).update(`${ts}.${payload}`).digest('hex')}`;
    void t;
    const r = await app.inject({ method: 'POST', url: '/webhooks/stripe', headers: { 'content-type': 'application/json', 'stripe-signature': sig }, payload });
    expect(r.statusCode).toBe(200);
    const text = w.c.all();
    expect(text).toContain('stripe: a paid session matches no waitlist entry');
    expect(text).not.toContain('MARKERSESSIONID');
    expect(text).not.toContain('424242');
    await app.close();
  });
});

describe('no marker reaches a log: provider send results', () => {
  it('a Twilio or LoopMessage failure carries a short code, and the code is all the sender logs', async () => {
    const twilioFail = (async () => new Response(JSON.stringify({ code: 63016, message: `outside the window for ${M.phoneE164}: ${M.body}` }), { status: 400 })) as typeof fetch;
    const r = await sendWhatsApp({ accountSid: 'ACx', authToken: 't', from: '+14155238886' }, M.phoneE164, M.body, twilioFail);
    expect(r).toMatchObject({ ok: false, code: 'Twilio 63016' });
    const noJson = (async () => new Response('<html>bad gateway</html>', { status: 502 })) as typeof fetch;
    expect(await sendIMessage({ apiKey: 'k' }, M.phoneE164, M.body, noJson)).toMatchObject({ ok: false, code: 'HTTP 502' });
    const down = (async () => { throw new Error(`connect ECONNREFUSED for ${M.phoneE164}`); }) as typeof fetch;
    expect(await sendIMessage({ apiKey: 'k' }, M.phoneE164, M.body, down)).toMatchObject({ ok: false, code: 'no answer' });
  });
});

describe('no marker reaches a log: a bank sync that fails', () => {
  it('a provider error full of marker text, a SyncError with a number in it, and a stored credential that will not open', async () => {
    const w = await bankWorld({ clock: 'virtual', start: '2026-11-09T09:00:00.000Z' });
    const c = captured(false);
    w.deps.log = c.rawLog;
    const tl = w.deps.bank!.providers.truelayer;
    const now = new Date('2026-11-10T09:00:00.000Z');

    tl.sync = async () => { throw new Error(`${M.desc} £${M.amount} for ${M.phoneE164} ${M.email} ${M.key}`); };
    await syncBank(w.deps, w.userId, now);
    tl.sync = async () => { throw new SyncError(`TrueLayer answered 500 for ${M.phoneE164} ${M.email}`, 500); };
    await syncBank(w.deps, w.userId, now);
    tl.sync = async () => ({ txns: [], failedAccounts: [500, 404], pendingComplete: true } as never);
    await syncBank(w.deps, w.userId, now);

    const text = c.all();
    expect(text).toContain('bank sync');
    expect(text).toMatch(/sync failed/);
    expect(leaks(text)).toEqual([]);
    expect(text).toContain(maskUserId(w.userId)); // hardening round 2: was the id in full; now masked, still the same in every line
    expect(text).not.toContain(w.userId);
  });

  it('a user id built from a phone number is masked in the sync line', async () => {
    const w = await bankWorld({ clock: 'virtual', start: '2026-11-09T09:00:00.000Z' });
    const c = captured(false);
    w.deps.log = c.rawLog;
    // Move the user to a legacy id (an account made before task 3.2).
    const state = w.store.require(w.userId);
    w.store.remove(w.userId);
    state.profile.userId = M.legacyId;
    state.bank!.credential = w.deps.bank!.vault.seal(TL_REFRESH, M.legacyId); // the vault binds a credential to its user
    w.store.put(state);
    w.deps.bank!.providers.truelayer.sync = async () => { throw new Error('down'); };
    await syncBank(w.deps, M.legacyId, new Date('2026-11-10T09:00:00.000Z'));
    expect(c.all()).toContain('bank sync u_•••345');
    expect(leaks(c.all())).toEqual([]);
  });
});

describe('no marker reaches a log: the scheduler', () => {
  it('a tick that fails for a user with a legacy id masks the id and keeps the error to its name', async () => {
    const store = createStore();
    const clock = createClock(NOW.toISOString());
    const c = captured(false);
    const state = newUserState({
      userId: M.legacyId, name: M.name, phone: M.phoneE164, personaId: 'sam', tz: 'Europe/London',
      dailyReminders: true, paused: false, consentAt: NOW.toISOString(), joinedAt: NOW.toISOString(),
    }, []);
    store.put(state);
    // Something inside the tick throws an error whose message holds the person's number and a marker.
    store.get = (id: string) => { throw new RangeError(`bad state for ${id} ${M.phoneE164} ${M.body}`); };
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), log: c.rawLog };
    await tickAll(deps, NOW);
    const text = c.all();
    expect(text).toMatch(/tick failed for u_•••345: RangeError/);
    expect(leaks(text)).toEqual([]);
  });
});

describe('no marker reaches a log: the guard rejects a model reply', () => {
  async function ask(simulator: boolean) {
    const store = createStore();
    const clock = createClock(NOW.toISOString());
    const c = captured(simulator);
    const llm = new FakeLlm({ reply: `${M.reply}: you will have £9,999 left, ${M.email}` });
    const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), log: c.rawLog, guardLog: c.guardLog };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: M.phoneE164, personaId: 'sam', consent: true });
    store.put(((s) => { s.onboarding = undefined; for (const q of s.questions) q.status = 'answered'; return s; })(store.require(userId)));
    const out = await handleInbound(deps, { userId, text: `is it normal to want a takeaway tonight? ${M.body}`, channel: 'simulator' }); // (hardening round 4: an afford answer no longer calls a model, so an open question reaches it)
    return { c, out, store, userId };
  }

  it('a live server writes a safe line and keeps the reply text nowhere', async () => {
    const { c, out } = await ask(false);
    expect(out[0].text).not.toContain(M.reply); // the user got the engine's own answer
    expect(c.out.join('\n')).toMatch(/guard rejected a reply for u_•••[A-Za-z0-9_-]{4}: /); // hardening round 2: the id is masked
    expect(c.file).toEqual([]);
    expect(leaks(c.all())).toEqual([]);
    expect(c.all()).not.toContain('9,999');
  });

  it('with SIMULATOR=1 the text goes to the guard.log file only', async () => {
    const { c } = await ask(true);
    expect(c.file.join('')).toContain(M.reply);
    expect(c.out.join('\n')).not.toContain(M.reply);
    expect(c.out.join('\n')).not.toContain('9,999');
  });

  it('with only `log` (the demo and the tests), the full line is unchanged', async () => {
    const store = createStore();
    const clock = createClock(NOW.toISOString());
    const lines: string[] = [];
    // D7 (OPS-9): each model call also writes one 'model call:' line; this test is about the guard's line.
    const deps: Deps = { store, clock, llm: new FakeLlm({ reply: 'Sure, you will still have £999 spare.' }), send: createRecordingSender(store, clock), log: (l) => { if (!l.startsWith('model call:')) lines.push(l); } };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    store.put(((s) => { s.onboarding = undefined; for (const q of s.questions) q.status = 'answered'; return s; })(store.require(userId)));
    await handleInbound(deps, { userId, text: 'is it normal to want a takeaway tonight?', channel: 'simulator' }); // (hardening round 4: an afford answer no longer calls a model, so an open question reaches it)
    expect(lines).toHaveLength(1);
    expect(lines[0]).toBe(`2026-11-09T09:00:00.000Z ${userId} number not in context: £999 :: Sure, you will still have £999 spare.`);
  });
});

// ---- the whole of src/, by reading it ----------------------------------------------------------------------------------
describe('the code itself', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
  const SRC = join(__dirname, '..', 'src');

  it('console.* is used only by the entry point and the LLM warning default, nowhere else in src/', () => {
    const using = files(SRC).filter((f) => /\bconsole\.(log|warn|error|info|debug)\b/.test(readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')))
      .map((f) => f.slice(SRC.length + 1)).sort();
    expect(using).toEqual(['brain/llm.ts', 'server/index.ts']);
  });

  it('no log call in src/ prints an error message, a phone, an email, a body or a bank text straight from a variable', () => {
    // Every `log(` / `log?.(` / `deps.log?.(` call: none may interpolate these raw. A new log call that needs one must go through src/log.ts.
    const banned = [
      /\.message\s*[}`)]/, // an error message
      /\$\{[^}]*\.(phone|email|text|body|description|desc)\b[^}]*\}/, // a field that holds personal text
      /\$\{(text|body|raw|reply|phone|email|description)\}/,
      /\$\{String\(err\)\}/,
    ];
    const offenders: string[] = [];
    for (const f of files(SRC)) {
      const rel = f.slice(SRC.length + 1);
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (!/\b(log|onWarn|warn)\??\.?\(/.test(line) || /^\s*(\/\/|\*)/.test(line)) return;
        if (/safeText\(/.test(line)) return; // an authored message, redacted
        if (rel === 'brain/router.ts' && line.includes('else deps.log?.(')) return; // the demo's and the tests' guard.log line, used only when the caller gives no `guardLog`
        if (banned.some((re) => re.test(line))) offenders.push(`${rel}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it('the log call table in src/log.ts names every file that logs', () => {
    const table = readFileSync(join(SRC, 'log.ts'), 'utf8');
    const logging = files(SRC).filter((f) => !f.endsWith('/log.ts') && /\b(deps\.log\?\.\(|\blog\??\.?\(|onWarn\??\.?\()/.test(readFileSync(f, 'utf8')));
    for (const f of logging) {
      const rel = f.slice(SRC.length + 1);
      const dir = rel.split('/')[0];
      expect(table.includes(rel) || table.includes(`${dir}/`) || table.includes(rel.replace(/\.ts$/, '')), `${rel} is not in the table`).toBe(true);
    }
  });
});
