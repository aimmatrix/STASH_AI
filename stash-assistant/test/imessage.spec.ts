// iMessage (LoopMessage): the client, the sender's hold/queue rules, the webhook
// and the sign-up start links. Nothing here reaches the network.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createClock } from '../src/clock';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { createStore, newUserState } from '../src/store/store';
import { ADMIN_ENV, asAdmin } from './support/admin';
import { createSender, hasHeld, imessageStatus } from '../src/transport';
import {
  createPacer, imessageAllowList, imessageStartHref, loopConfig, parseLoopWebhook, sendIMessage, verifyLoopWebhook,
} from '../src/transport/loopmessage';
import { recordInbound } from '../src/transport/outbox';
import type { Store, UserView } from '../src/types';

const ALLOWED = '+447700900123';
const KEY = 'loop-api-key-123';
const SECRET = 'loop-webhook-secret';
const env = {
  LOOPMESSAGE_API_KEY: KEY,
  LOOPMESSAGE_WEBHOOK_SECRET: SECRET,
  LOOPMESSAGE_HANDLE: '+44 7700 900500',
  ALLOWED_IMESSAGE_NUMBERS: ALLOWED,
};

function ok(body: unknown = { message_id: 'LM1', success: true }) {
  return new Response(JSON.stringify(body), { status: 200 });
}

describe('loopmessage client', () => {
  it('reads config only when the API key is set', () => {
    expect(loopConfig({})).toBeNull();
    expect(loopConfig({ LOOPMESSAGE_API_KEY: '  ' })).toBeNull();
    expect(loopConfig(env)).toEqual({ apiKey: KEY, webhookSecret: SECRET, handle: '+44 7700 900500' });
    expect(loopConfig({ LOOPMESSAGE_API_KEY: KEY, LOOPMESSAGE_SENDER: 'snd_1' })).toEqual({ apiKey: KEY, sender: 'snd_1' });
  });

  it('normalises the allow-list', () => {
    expect(imessageAllowList({ ALLOWED_IMESSAGE_NUMBERS: '07700 900123, +14155550100,,' })).toEqual([ALLOWED, '+14155550100']);
    expect(imessageAllowList({})).toEqual([]);
  });

  it('sends contact + text with the raw API key and returns the message id', async () => {
    let seen: { url: string; init: RequestInit } | null = null;
    const fetchImpl = (async (url: string, init: RequestInit) => { seen = { url, init }; return ok(); }) as unknown as typeof fetch;
    const r = await sendIMessage({ apiKey: KEY, sender: 'snd_1' }, '07700 900123', 'Hi', fetchImpl);
    expect(r).toEqual({ ok: true, providerId: 'LM1' });
    expect(seen!.url).toBe('https://a.loopmessage.com/api/v1/message/send/');
    expect((seen!.init.headers as Record<string, string>).Authorization).toBe(KEY);
    expect(JSON.parse(seen!.init.body as string)).toEqual({ contact: ALLOWED, text: 'Hi', sender: 'snd_1' });
  });

  it('reports a rejection in plain words and never leaks the key', async () => {
    const fetchImpl = (async () => new Response(JSON.stringify({ success: false, code: 110, message: `bad key ${KEY}` }), { status: 400 })) as unknown as typeof fetch;
    const r = await sendIMessage({ apiKey: KEY }, ALLOWED, 'Hi', fetchImpl);
    expect(r.ok).toBe(false);
    expect(r.error).toContain('LoopMessage rejected the message (code 110)');
    expect(r.error).not.toContain(KEY);
    const down = (async () => { throw new Error('ECONNRESET'); }) as unknown as typeof fetch;
    expect((await sendIMessage({ apiKey: KEY }, ALLOWED, 'Hi', down)).error).toBe('Could not reach LoopMessage: ECONNRESET');
    const refused = (async () => ok({ success: false, message: 'no' })) as unknown as typeof fetch;
    expect((await sendIMessage({ apiKey: KEY }, ALLOWED, 'Hi', refused)).ok).toBe(false);
  });

  it('checks the webhook Authorization header exactly', () => {
    expect(verifyLoopWebhook(SECRET, SECRET)).toBe(true);
    expect(verifyLoopWebhook(SECRET, `${SECRET}x`)).toBe(false);
    expect(verifyLoopWebhook(SECRET, undefined)).toBe(false);
    expect(verifyLoopWebhook(undefined, SECRET)).toBe(false);
  });

  it('turns webhooks into inbound texts, failures or nothing', () => {
    expect(parseLoopWebhook({ event: 'message_inbound', contact: '+447700900123', text: 'hi', webhook_id: 'w1' }))
      .toEqual({ type: 'inbound', webhookId: 'w1', phone: ALLOWED, text: 'hi' });
    expect(parseLoopWebhook({ event: 'message_inbound', contact: ALLOWED, text: '', message_type: 'audio', speech: { text: 'can I afford pizza' } }))
      .toMatchObject({ type: 'inbound', text: 'can I afford pizza' });
    expect(parseLoopWebhook({ event: 'message_failed', message_id: 'LM9', error_code: 100 }))
      .toEqual({ type: 'failed', webhookId: undefined, messageId: 'LM9', errorCode: 100 });
    expect(parseLoopWebhook({ event: 'message_inbound', contact: 'sam@icloud.com', text: 'hi' }).type).toBe('ignore');
    expect(parseLoopWebhook({ event: 'message_inbound', contact: ALLOWED, text: 'hi', group: { id: 'g' } }).type).toBe('ignore');
    // Transport (D5): a tapback is read as a 'reaction' (recorded, never answered); one with no reaction is ignored.
    expect(parseLoopWebhook({ event: 'message_reaction', contact: ALLOWED, reaction: 'like' }).type).toBe('reaction');
    expect(parseLoopWebhook({ event: 'message_reaction', contact: ALLOWED }).type).toBe('ignore');
    expect(parseLoopWebhook({ event: 'message_inbound', contact: ALLOWED, text: '   ' }).type).toBe('ignore');
    expect(parseLoopWebhook(null).type).toBe('ignore');
  });

  // Hardening R6 (review OPS section c): the in-memory dedupe createSeenIds had no production caller (the server uses the persisted
  // server/replayGuard.ts, tested in its own spec) and was removed with its test.
  it('the transport keeps no in-memory dedupe of its own (retries are counted once by server/replayGuard.ts)', async () => {
    const mod = await import('../src/transport/loopmessage');
    expect('createSeenIds' in mod).toBe(false);
  });

  it('spaces paced jobs at least the gap apart', async () => {
    let t = 0;
    const slept: number[] = [];
    const pacer = createPacer(120_000, { now: () => t, sleep: async (ms) => { slept.push(ms); t += ms; } });
    const starts: number[] = [];
    await Promise.all([1, 2, 3].map(() => pacer.run(async () => { starts.push(t); })));
    expect(starts).toEqual([0, 120_000, 240_000]);
    expect(slept).toEqual([120_000, 120_000]);
  });

  it('builds the Messages link with Hi Stash ready to send', () => {
    expect(imessageStartHref('+44 7700 900500')).toBe('sms:+447700900500&body=Hi%20Stash');
  });
});

function setup(o: { sendToIMessage?: boolean; lastIMessageAt?: string; env?: Record<string, string | undefined>; phone?: string } = {}) {
  const store: Store = createStore();
  const clock = createClock('2026-11-09T10:00:00.000Z');
  const state = newUserState({
    userId: 'u1', name: 'Sam', phone: o.phone ?? ALLOWED, personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
  }, []);
  state.flags.channel = 'imessage';
  state.flags.sendToIMessage = o.sendToIMessage ?? true;
  if (o.lastIMessageAt) state.flags.lastIMessageAt = o.lastIMessageAt;
  store.put(state);
  const calls: { contact: string; text: string }[] = [];
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    const b = JSON.parse(init.body as string);
    calls.push({ contact: b.contact, text: b.text });
    return ok({ message_id: `LM${calls.length}`, success: true });
  }) as unknown as typeof fetch;
  const paced: (() => Promise<unknown>)[] = [];
  const pacer = { run: <T>(job: () => Promise<T>) => { paced.push(job); return new Promise<T>(() => {}); } };
  const logs: string[] = [];
  const send = createSender({ store, clock, env: o.env ?? env, fetchImpl, pacer, log: (l) => logs.push(l) });
  return { store, clock, send, calls, paced, logs };
}

describe('sender on iMessage', () => {
  it('holds messages until the person has texted Stash, then sends them in order', async () => {
    const t = setup();
    const a = await t.send('u1', 'welcome', 'Welcome');
    const b = await t.send('u1', 'question', 'First question');
    expect(t.calls).toHaveLength(0);
    expect(a.delivery).toEqual({ channel: 'imessage', ok: false, status: 'held' });
    expect(b.delivery?.status).toBe('held');
    expect(hasHeld(t.store.require('u1'))).toBe(true);

    recordInbound(t.store, t.clock, 'u1', 'Hi Stash', 'imessage');
    expect(await t.send.flushHeld('u1')).toBe(2);
    expect(t.calls.map((c) => c.text)).toEqual(['Welcome', 'First question']);
    const out = t.store.require('u1').outbox;
    expect(out.map((m) => m.delivery)).toEqual([
      { channel: 'imessage', ok: true, providerId: 'LM1' },
      { channel: 'imessage', ok: true, providerId: 'LM2' },
    ]);
    expect(hasHeld(t.store.require('u1'))).toBe(false);
    expect(await t.send.flushHeld('u1')).toBe(0);
  });

  it('replies straight away to someone who texted in the last 24 hours', async () => {
    const t = setup({ lastIMessageAt: '2026-11-09T09:59:00.000Z' });
    const m = await t.send('u1', 'reply', 'You have £40 today');
    expect(t.calls).toEqual([{ contact: ALLOWED, text: 'You have £40 today' }]);
    expect(m.delivery).toEqual({ channel: 'imessage', ok: true, providerId: 'LM1' });
    expect(t.paced).toHaveLength(0);
  });

  it('queues messages to someone who has gone quiet, without making the caller wait', async () => {
    const t = setup({ lastIMessageAt: '2026-11-07T09:00:00.000Z' });
    const m = await t.send('u1', 'daily_reminder', 'Morning');
    expect(m.delivery).toEqual({ channel: 'imessage', ok: false, status: 'queued' });
    expect(t.calls).toHaveLength(0);
    expect(t.paced).toHaveLength(1);
    await t.paced[0]();
    expect(t.calls).toEqual([{ contact: ALLOWED, text: 'Morning' }]);
    expect(t.store.require('u1').outbox[0].delivery).toEqual({ channel: 'imessage', ok: true, providerId: 'LM1' });
  });

  it('never texts outside the allow-list, when switched off, or when LoopMessage is not set up', async () => {
    for (const t of [
      setup({ phone: '+447700900999', lastIMessageAt: '2026-11-09T09:59:00.000Z' }),
      setup({ sendToIMessage: false, lastIMessageAt: '2026-11-09T09:59:00.000Z' }),
      setup({ env: { ALLOWED_IMESSAGE_NUMBERS: ALLOWED }, lastIMessageAt: '2026-11-09T09:59:00.000Z' }),
    ]) {
      const m = await t.send('u1', 'reply', 'Hello');
      expect(t.calls).toHaveLength(0);
      expect(m.delivery).toEqual({ channel: 'simulator', ok: true });
      expect(await t.send.flushHeld('u1')).toBe(0);
    }
  });

  it('the last app someone texted on is the one Stash answers on', () => {
    const t = setup();
    recordInbound(t.store, t.clock, 'u1', 'hi', 'whatsapp');
    expect(t.store.require('u1').flags.channel).toBe('whatsapp');
    recordInbound(t.store, t.clock, 'u1', 'hi', 'imessage');
    expect(t.store.require('u1').flags).toMatchObject({ channel: 'imessage', lastIMessageAt: '2026-11-09T10:00:00.000Z' });
    recordInbound(t.store, t.clock, 'u1', 'hi', 'simulator');
    expect(t.store.require('u1').flags.channel).toBe('imessage');
  });

  it('reports its status for the control panel', () => {
    const t = setup();
    expect(imessageStatus(t.store.require('u1'), env)).toEqual({
      configured: true, allowed: true, enabled: true, started: false, lastInboundAt: undefined,
    });
    expect(imessageStatus(t.store.require('u1'), {})).toMatchObject({ configured: false, allowed: false });
  });
});

const webDir = mkdtempSync(join(tmpdir(), 'stash-web-im-'));
writeFileSync(join(webDir, 'onboard.html'), '<h1>onboard</h1>');
afterAll(() => rmSync(webDir, { recursive: true, force: true }));

async function server(o: { env?: Record<string, string | undefined> } = {}) {
  const store = createStore();
  const clock = createClock('2026-11-09T10:00:00.000Z');
  store.put(newUserState({
    userId: 'u1', name: 'Sam', phone: ALLOWED, personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
  }, []));
  const inbound: unknown[] = [];
  const toggles: unknown[] = [];
  const noop = async () => {};
  const handlers: AppHandlers = {
    onboard: async () => ({ userId: 'u1' }),
    inbound: async (i) => { inbound.push(i); },
    view: () => ({}) as UserView,
    scenario: noop, setClock: noop, advanceClock: noop, reset: noop,
    setWhatsApp: () => {},
    setIMessage: (userId, on) => { toggles.push([userId, on]); },
  };
  const app = asAdmin(await buildServer({ store, clock, handlers, env: { ...ADMIN_ENV, ...(o.env ?? env) }, webDir }));
  return { app, store, inbound, toggles };
}

describe('POST /webhooks/loopmessage', () => {
  const hook = (app: Awaited<ReturnType<typeof server>>['app'], body: unknown, auth: string | null = SECRET) =>
    app.inject({ method: 'POST', url: '/webhooks/loopmessage', headers: auth ? { authorization: auth } : {}, payload: body as object });

  it('refuses requests without the right Authorization header', async () => {
    const s = await server();
    expect((await hook(s.app, { event: 'message_inbound', contact: ALLOWED, text: 'hi' }, 'wrong')).statusCode).toBe(403);
    expect((await hook(s.app, { event: 'message_inbound', contact: ALLOWED, text: 'hi' }, null)).statusCode).toBe(403);
    const unset = await server({ env: { LOOPMESSAGE_API_KEY: KEY, ALLOWED_IMESSAGE_NUMBERS: ALLOWED } });
    expect((await hook(unset.app, { event: 'message_inbound', contact: ALLOWED, text: 'hi' })).statusCode).toBe(403);
    expect(s.inbound).toHaveLength(0);
  });

  it('passes an allow-listed text to the brain as iMessage, once per webhook id', async () => {
    const s = await server();
    // D2 (SRV-2): a real LoopMessage text always carries a message_id; one without is refused (separate test in hardenD2.spec.ts).
    const body = { event: 'message_inbound', contact: ALLOWED, text: 'how much today?', webhook_id: 'w1', message_id: 'm1' };
    expect((await hook(s.app, body)).json()).toEqual({ ok: true });
    await hook(s.app, body); // LoopMessage retry
    expect(s.inbound).toEqual([{ phone: ALLOWED, text: 'how much today?', channel: 'imessage', providerId: 'm1', claimed: expect.any(String) }]);
  });

  it('answers 200 but ignores strangers, groups and reactions', async () => {
    const s = await server();
    for (const body of [
      { event: 'message_inbound', contact: '+447700900999', text: 'hi' },
      { event: 'message_inbound', contact: ALLOWED, text: 'hi', group: { id: 'g1' } },
      { event: 'message_reaction', contact: ALLOWED, reaction: 'like' },
    ]) expect((await hook(s.app, body)).statusCode).toBe(200);
    expect(s.inbound).toHaveLength(0);
  });

  it('marks a message iMessage could not deliver', async () => {
    const s = await server();
    const state = s.store.require('u1');
    state.outbox.push({ id: 'o1', userId: 'u1', kind: 'reply', text: 'x', at: '', delivery: { channel: 'imessage', ok: true, providerId: 'LM7' } });
    s.store.put(state);
    await hook(s.app, { event: 'message_failed', message_id: 'LM7', error_code: 100, webhook_id: 'w9' });
    expect(s.store.require('u1').outbox[0].delivery).toMatchObject({ ok: false, error: "iMessage didn't deliver this (code 100)." });
  });
});

describe('sign-up start links and the iMessage switch', () => {
  it('offers a button for each app that is set up', async () => {
    const s = await server({ env: { ...env, TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't', TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886', TWILIO_WHATSAPP_JOIN_TEXT: 'join two-words' } });
    expect((await s.app.inject({ method: 'GET', url: '/api/start-links' })).json()).toEqual({
      whatsapp: { href: 'https://wa.me/14155238886?text=join%20two-words', to: '+14155238886', text: 'join two-words' },
      imessage: { href: 'sms:+447700900500&body=Hi%20Stash', to: '+44 7700 900500', text: 'Hi Stash' },
    });
    const none = await server({ env: {} });
    expect((await none.app.inject({ method: 'GET', url: '/api/start-links' })).json()).toEqual({ whatsapp: null, imessage: null });
  });

  it('sign-up accepts the chosen app and refuses anything else', async () => {
    const s = await server();
    const good = { name: 'Sam', phone: ALLOWED, personaId: 'sam', consent: true };
    expect((await s.app.inject({ method: 'POST', url: '/api/onboard', payload: { ...good, channel: 'imessage' } })).statusCode).toBe(200);
    const bad = await s.app.inject({ method: 'POST', url: '/api/onboard', payload: { ...good, channel: 'sms' } });
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toEqual({ error: 'Choose iMessage or WhatsApp.' });
  });

  it('toggles real iMessage sending for a known user', async () => {
    const s = await server();
    expect((await s.app.inject({ method: 'POST', url: '/api/users/u1/imessage', payload: { on: true } })).json()).toEqual({ ok: true, enabled: true });
    expect(s.toggles).toEqual([['u1', true]]);
    expect((await s.app.inject({ method: 'POST', url: '/api/users/ghost/imessage', payload: { on: true } })).statusCode).toBe(404);
  });
});

describe('signing up on iMessage, start to finish', () => {
  it('holds the welcome until "Hi Stash", sends it, then answers questions straight away', async () => {
    const { onboardUser } = await import('../src/brain/onboard');
    const { receiveInbound } = await import('../src/server/inbound');
    const store = createStore();
    const clock = createClock('2026-11-09T10:00:00.000Z');
    const calls: string[] = [];
    const fetchImpl = (async (_u: string, init: RequestInit) => {
      calls.push(JSON.parse(init.body as string).text);
      return ok({ message_id: `LM${calls.length}`, success: true });
    }) as unknown as typeof fetch;
    const send = createSender({ store, clock, env, fetchImpl });
    const deps = { store, clock, llm: null, send };

    const { userId } = await onboardUser(deps, {
      name: 'Sam', phone: ALLOWED, personaId: 'sam', consent: true, channel: 'imessage', sendToIMessage: true,
    });
    const sent = store.require(userId).outbox.length;
    expect(sent).toBeGreaterThanOrEqual(1);
    expect(calls).toHaveLength(0); // nothing leaves before they text

    await receiveInbound(deps, send, { phone: ALLOWED, text: 'Hi Stash', channel: 'imessage' });
    expect(calls).toHaveLength(sent); // the welcome (and first question), in order
    expect(store.require(userId).outbox).toHaveLength(sent); // "Hi Stash" got no extra reply

    await receiveInbound(deps, send, { phone: ALLOWED, text: 'help', channel: 'imessage' });
    expect(calls.length).toBeGreaterThan(sent); // a normal message gets an answer at once
    expect(store.require(userId).outbox.at(-1)?.delivery).toMatchObject({ channel: 'imessage', ok: true });
  });

  it('asks for consent in the chosen app', async () => {
    const { onboardUser } = await import('../src/brain/onboard');
    const store = createStore();
    const clock = createClock('2026-11-09T10:00:00.000Z');
    const deps = { store, clock, llm: null, send: createSender({ store, clock, env: {} }) };
    await expect(onboardUser(deps, { name: 'Sam', phone: ALLOWED, personaId: 'sam', consent: false, channel: 'imessage' }))
      .rejects.toThrow('Tick the box so I can message you on iMessage.');
  });
});
