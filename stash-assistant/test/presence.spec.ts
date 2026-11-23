// The typing bubble and reactions (TYPING_ENABLED / REACTIONS_ENABLED): the reaction rules, the provider calls, the bubble's repeats,
// and both webhooks. Nothing here reaches the network.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createClock } from '../src/clock';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { createStore, newUserState } from '../src/store/store';
import { pickReaction } from '../src/brain/reaction';
import { reactIMessage, reactWhatsApp, typingIMessage, typingWhatsApp, typingWhile } from '../src/transport/presence';
import { computeSignature } from '../src/transport/twilio';
import type { UserView } from '../src/types';

const PHONE = '+447700900123';
const LOOP_KEY = 'loop-api-key-123';
const LOOP_SECRET = 'loop-webhook-secret';
const TW_TOKEN = 'twilio-token-xyz';
const BASE = 'https://stash.example.test';
const ENV = {
  LOOPMESSAGE_API_KEY: LOOP_KEY, LOOPMESSAGE_WEBHOOK_SECRET: LOOP_SECRET, ALLOWED_IMESSAGE_NUMBERS: PHONE,
  TWILIO_ACCOUNT_SID: 'AC123', TWILIO_AUTH_TOKEN: TW_TOKEN, TWILIO_WHATSAPP_FROM: '+14155238886', ALLOWED_WHATSAPP_NUMBERS: PHONE,
  PUBLIC_BASE_URL: BASE,
};
const ON = { TYPING_ENABLED: '1', REACTIONS_ENABLED: '1' };

type Call = { url: string; body: Record<string, unknown>; headers: Record<string, string> };
function fakeFetch(answer: (url: string) => Response = () => new Response(JSON.stringify({ success: true }), { status: 200 })) {
  const calls: Call[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init.body)), headers: init.headers as Record<string, string> });
    return answer(String(url));
  }) as unknown as typeof fetch;
  return { f, calls };
}
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('pickReaction', () => {
  it.each([
    ['thanks!', 'love'], ['Thank you so much 🙏', 'love'], ['cheers mate', 'love'], ["you're a legend", 'love'], ['❤️', 'love'], ['THANKS', 'love'],
    ['lol', 'laugh'], ['hahaha fair', 'laugh'], ['😂😂', 'laugh'], ['LMAO', 'laugh'], ['lool', 'laugh'],
    ['got paid!!', 'emphasize'], ['I got the job', 'emphasize'], ['paid off my card', 'emphasize'], ['saved £50 this week', 'emphasize'],
    ['I paid off my debt', 'emphasize'], ['finally debt free 🎉', 'emphasize'], ['just got paid', 'emphasize'],
    ['ok', 'like'], ['sounds good', 'like'], ['will do', 'like'], ['done', 'like'], ['👍', 'like'], ['perfect thanks', 'like'], ['no worries', 'like'],
  ])('%s -> %s', (text, want) => { expect(pickReaction(text)).toBe(want); });

  // Every misfire the independent test (Terra, 15 Nov 2026) found, plus the original guards: none of these may get a reaction.
  it.each([
    'how much can I spend today?', 'can you check my bills', 'is there anything due', 'lol?', 'I got paid? thanks!', 'I got paid? 😂',
    'lol what is my balance', 'lol can I afford this', 'lol why was I charged',
    "I'm skint lol", 'stressed about rent haha', 'thanks, I lost my job', 'overdrawn again 😂', 'got scammed lol',
    'my mum is sick 😂', 'I cannot pay my rent lol', 'I got paid but I am suicidal lol', 'I am sick lol', 'I am ill lol',
    'I lost my house lol', 'my rent is due and I have no money lol', 'I have no food 😂', 'I was robbed lol', 'I lost my card 😂',
    'I got paid but they took it all lol', 'not got paid lol', 'I did not get the job lol', 'no promotion for me lol',
    'thanks for nothing lol', 'great another bill lol', 'money no dey lol', 'abeg I no get money lol', 'my account is frozen lol',
    'I wish I got paid', 'wahala dey 😂', 'e choke lol', 'na wa o 😂', 'lmao that coffee habit',
    'STOP', 'help', 'delete my data', 'start', '', '   ', 'spent 12 on lunch', "I'll check later", 'x'.repeat(200), '💀',
  ])('no reaction for %j', (text) => { expect(pickReaction(text)).toBeNull(); });
});

describe('provider calls', () => {
  it('iMessage typing: show-typing with the message id, capped at 60 seconds, marks read, never leaks the key', async () => {
    const { f, calls } = fakeFetch();
    expect(await typingIMessage({ apiKey: LOOP_KEY }, 'm1', 90, f)).toEqual({ ok: true });
    expect(calls[0].url).toBe('https://a.loopmessage.com/api/v1/message/show-typing/');
    expect(calls[0].headers.Authorization).toBe(LOOP_KEY);
    expect(calls[0].body).toEqual({ message_id: 'm1', typing: 60, read: true });
    const bad = fakeFetch(() => new Response(JSON.stringify({ success: false, message: `no ${LOOP_KEY}` }), { status: 400 }));
    const r = await typingIMessage({ apiKey: LOOP_KEY }, 'm1', 5, bad.f);
    expect(r.ok).toBe(false);
    expect(r.error).not.toContain(LOOP_KEY);
  });

  it('iMessage reaction: send with contact, message id and tapback (and the sender when set)', async () => {
    const { f, calls } = fakeFetch();
    expect(await reactIMessage({ apiKey: LOOP_KEY, sender: 'snd' }, '07700 900123', 'm1', 'love', f)).toEqual({ ok: true });
    expect(calls[0].url).toBe('https://a.loopmessage.com/api/v1/message/send/');
    expect(calls[0].body).toEqual({ contact: PHONE, message_id: 'm1', reaction: 'love', sender: 'snd' });
  });

  it('WhatsApp typing: Twilio v3 with channel WHATSAPP and the MessageSid; the token never leaks', async () => {
    const { f, calls } = fakeFetch();
    expect(await typingWhatsApp({ accountSid: 'AC123', authToken: TW_TOKEN, from: '+1' }, 'SM9', f)).toEqual({ ok: true });
    expect(calls[0].url).toBe('https://messaging.twilio.com/v3/Indicators/Typing.json');
    expect(calls[0].body).toEqual({ channel: 'WHATSAPP', messageId: 'SM9' });
    expect(calls[0].headers.Authorization).toBe(`Basic ${Buffer.from(`AC123:${TW_TOKEN}`).toString('base64')}`);
    const bad = fakeFetch(() => new Response(JSON.stringify({ code: 21211, message: `bad ${TW_TOKEN}` }), { status: 404 }));
    const r = await typingWhatsApp({ accountSid: 'AC123', authToken: TW_TOKEN, from: '+1' }, 'SM9', bad.f);
    expect(r).toMatchObject({ ok: false });
    expect(r.error).toContain('21211');
    expect(r.error).not.toContain(TW_TOKEN);
  });

  it('a network failure is an answer, not a throw', async () => {
    const f = (async () => { throw new Error('ECONNRESET'); }) as unknown as typeof fetch;
    expect(await typingIMessage({ apiKey: LOOP_KEY }, 'm1', 5, f)).toMatchObject({ ok: false });
  });

  it('WhatsApp reaction: Twilio cannot, so nothing is sent', async () => {
    expect(await reactWhatsApp()).toMatchObject({ ok: false, unsupported: true });
  });
});

describe('typingWhile', () => {
  it('shows at once, repeats while the work runs, stops at maxShows', async () => {
    let shows = 0;
    let end!: () => void;
    const ended = new Promise<void>((r) => { end = r; });
    await typingWhile(ended, async () => { shows += 1; return { ok: true }; }, { everyMs: 5, maxShows: 3 });
    expect(shows).toBe(1);
    await tick(40);
    expect(shows).toBe(3);
    end();
  });

  it('stops repeating when the work ends, and aborts a repeat still in flight', async () => {
    let shows = 0;
    let end!: () => void;
    const ended = new Promise<void>((r) => { end = r; });
    const signals: AbortSignal[] = [];
    await typingWhile(ended, async (c) => { shows += 1; signals.push(c.signal!); return { ok: true }; }, { everyMs: 5, maxShows: 5 });
    end();
    await tick(30);
    expect(shows).toBe(1);
    expect(signals[0].aborted).toBe(true);
  });

  it('no repeat once a message has gone to the person', async () => {
    let shows = 0;
    let sent = false;
    await typingWhile(new Promise(() => {}), async () => { shows += 1; return { ok: true }; }, { everyMs: 5, maxShows: 5, replied: () => sent });
    sent = true;
    await tick(30);
    expect(shows).toBe(1);
  });

  it('a refusal stops the repeats and is reported once', async () => {
    let shows = 0;
    const fails: unknown[] = [];
    await typingWhile(new Promise(() => {}), async () => { shows += 1; return { ok: false, error: 'no' }; }, { everyMs: 5, maxShows: 5, onFail: (r) => fails.push(r) });
    await tick(30);
    expect(shows).toBe(1);
    expect(fails).toHaveLength(1);
  });

  it('a slow provider never holds the reply past the cap, and its request is aborted then (no late bubble after the reply)', async () => {
    const t0 = Date.now();
    let seen: AbortSignal | undefined;
    let shows = 0;
    await typingWhile(new Promise(() => {}), (c) => { shows += 1; seen = c.signal; return new Promise(() => {}); }, { everyMs: 5, maxShows: 3, readyCapMs: 30 });
    expect(Date.now() - t0).toBeLessThan(500);
    expect(seen?.aborted).toBe(true);
    await tick(30);
    expect(shows).toBe(1);
  });

  it('holdMs: once the bubble is accepted, ready waits that long more (so a quick reply does not hide it unseen)', async () => {
    const t0 = Date.now();
    await typingWhile(new Promise(() => {}), async () => ({ ok: true }), { everyMs: 1000, maxShows: 1, holdMs: 60 });
    expect(Date.now() - t0).toBeGreaterThanOrEqual(55);
  });

  it('holdMs: no hold after a refusal or when the provider was too slow', async () => {
    let t0 = Date.now();
    await typingWhile(new Promise(() => {}), async () => ({ ok: false, error: 'no' }), { everyMs: 1000, maxShows: 1, holdMs: 300 });
    expect(Date.now() - t0).toBeLessThan(150);
    t0 = Date.now();
    await typingWhile(new Promise(() => {}), () => new Promise(() => {}), { everyMs: 1000, maxShows: 1, holdMs: 300, readyCapMs: 20 });
    expect(Date.now() - t0).toBeLessThan(150);
  });

  it('a real slow fetch is cut off at the cap', async () => {
    let aborted = false;
    const slow = ((_u: string, init: RequestInit) => new Promise((_, reject) => {
      init.signal?.addEventListener('abort', () => { aborted = true; reject(Object.assign(new Error('aborted'), { name: 'AbortError' })); });
    })) as unknown as typeof fetch;
    await typingWhile(new Promise(() => {}), (c) => typingWhatsApp({ accountSid: 'AC1', authToken: 't', from: '+1' }, 'SM1', slow, c), { everyMs: 5, maxShows: 2, readyCapMs: 30 });
    await tick(5);
    expect(aborted).toBe(true);
  });
});

const webDir = mkdtempSync(join(tmpdir(), 'stash-web-presence-'));
writeFileSync(join(webDir, 'onboard.html'), '<h1>onboard</h1>');
afterAll(() => rmSync(webDir, { recursive: true, force: true }));

async function server(o: { env?: Record<string, string>; stopped?: boolean; deleteAsked?: boolean; refuse?: boolean; typing?: (n: number) => Response; holdMs?: number } = {}) {
  const store = createStore();
  const clock = createClock('2026-11-15T10:00:00.000Z');
  const state = newUserState({
    userId: 'u1', name: 'Sam', phone: PHONE, personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
  }, []);
  if (o.stopped) state.profile.stopped = true;
  if (o.deleteAsked) state.flags.deleteAskedAt = '2026-11-15T09:59:00.000Z';
  store.put(state);
  const order: string[] = [];
  let typings = 0;
  const { f, calls } = fakeFetch((url) => {
    const isTyping = url.includes('Typing') || url.includes('show-typing');
    order.push(isTyping ? 'typing' : 'react');
    if (isTyping && o.typing) return o.typing(typings++);
    return o.refuse ? new Response(JSON.stringify({ success: false, message: 'no' }), { status: 400 }) : new Response(JSON.stringify({ success: true }), { status: 200 });
  });
  const noop = async () => {};
  const handlers: AppHandlers = {
    onboard: async () => ({ userId: 'u1' }),
    // R5-4: the route hands the bubble's wait to the handler, which awaits it inside the person's lane (server/inbound.ts handleOne).
    inbound: async (i) => { await i.ready; order.push('brain'); },
    view: () => ({}) as UserView,
    scenario: noop, setClock: noop, advanceClock: noop, reset: noop, setWhatsApp: () => {}, setIMessage: () => {},
  };
  const app = await buildServer({ store, clock, handlers, env: { ...ENV, ...(o.env ?? {}) }, webDir, providerFetch: f, typingHoldMs: o.holdMs ?? 0 });
  const loop = (text: string, id = 'm1') => app.inject({
    method: 'POST', url: '/webhooks/loopmessage', headers: { authorization: LOOP_SECRET },
    payload: { event: 'message_inbound', contact: PHONE, text, message_id: id, webhook_id: `w-${id}` },
  });
  const twilio = (text: string, sid = 'SM1') => {
    const params = { From: `whatsapp:${PHONE}`, To: 'whatsapp:+14155238886', Body: text, MessageSid: sid, NumMedia: '0' };
    return app.inject({
      method: 'POST', url: '/webhooks/twilio',
      headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-twilio-signature': computeSignature(TW_TOKEN, `${BASE}/webhooks/twilio`, params) },
      payload: new URLSearchParams(params).toString(),
    });
  };
  return { loop, twilio, calls, order };
}

describe('webhooks', () => {
  it('flags off (the default): no typing, no reaction', async () => {
    const s = await server();
    await s.loop('thanks!');
    await s.twilio('thanks!');
    await tick(10);
    expect(s.calls).toHaveLength(0);
  });

  it('iMessage: typing shows before the brain runs, and "thanks" gets a love tapback', async () => {
    const s = await server({ env: ON });
    expect((await s.loop('thanks!')).statusCode).toBe(200);
    await tick(10);
    expect(s.order.indexOf('typing')).toBeLessThan(s.order.indexOf('brain'));
    expect(s.calls.find((c) => c.url.endsWith('/show-typing/'))?.body).toEqual({ message_id: 'm1', typing: 15, read: true });
    expect(s.calls.find((c) => c.url.endsWith('/send/'))?.body).toEqual({ contact: PHONE, message_id: 'm1', reaction: 'love' });
  });

  it('iMessage: the reply waits for the hold once the bubble is up', async () => {
    const s = await server({ env: ON, holdMs: 80 });
    const t0 = Date.now();
    await s.loop('what can I spend today');
    expect(Date.now() - t0).toBeGreaterThanOrEqual(75);
    expect(s.order).toEqual(['typing', 'brain']);
  });

  it('iMessage: no hold when LoopMessage refuses the bubble', async () => {
    const s = await server({ env: ON, holdMs: 400, refuse: true });
    const t0 = Date.now();
    await s.loop('what can I spend today');
    expect(Date.now() - t0).toBeLessThan(300);
  });

  it('iMessage: a 510 (no recent chat) is tried once more after the tapback lands', async () => {
    const no510 = (n: number) => (n === 0
      ? new Response(JSON.stringify({ success: false, code: 510, message: 'There are no recent conversations with this contact within the last 5 minutes' }), { status: 400 })
      : new Response(JSON.stringify({ success: true }), { status: 200 }));
    const s = await server({ env: ON, typing: no510 });
    await s.loop('thanks!');
    await tick(10);
    expect(s.order).toEqual(['react', 'typing', 'typing', 'brain']);
    // With no tapback there is nothing that could open the window: one try, then the reply.
    const q = await server({ env: ON, typing: no510 });
    await q.loop('what can I spend today');
    await tick(10);
    expect(q.order).toEqual(['typing', 'brain']);
  });

  it('iMessage: a question gets typing but no tapback', async () => {
    const s = await server({ env: ON });
    await s.loop('how much can I spend today?');
    await tick(10);
    expect(s.calls.map((c) => c.url)).toEqual(['https://a.loopmessage.com/api/v1/message/show-typing/']);
  });

  it('WhatsApp: typing with the MessageSid before the brain; no reaction call (Twilio cannot)', async () => {
    const s = await server({ env: ON });
    expect((await s.twilio('lol', 'SM42')).statusCode).toBe(200);
    await tick(10);
    expect(s.calls).toHaveLength(1);
    expect(s.calls[0]).toMatchObject({ url: 'https://messaging.twilio.com/v3/Indicators/Typing.json', body: { channel: 'WHATSAPP', messageId: 'SM42' } });
    expect(s.order).toEqual(['typing', 'brain']);
  });

  it('only one flag on: only that one', async () => {
    const typingOnly = await server({ env: { TYPING_ENABLED: '1' } });
    await typingOnly.loop('thanks!');
    await tick(10);
    expect(typingOnly.calls.map((c) => c.url)).toEqual(['https://a.loopmessage.com/api/v1/message/show-typing/']);
    const reactOnly = await server({ env: { REACTIONS_ENABLED: '1' } });
    await reactOnly.loop('thanks!');
    await tick(10);
    expect(reactOnly.calls.map((c) => c.url)).toEqual(['https://a.loopmessage.com/api/v1/message/send/']);
  });

  it('nothing for STOP, for a stopped person, or while a delete is being confirmed', async () => {
    for (const s of [await server({ env: ON }), await server({ env: ON, stopped: true }), await server({ env: ON, deleteAsked: true })]) {
      await s.loop('STOP');
      await s.loop('thanks', 'm2');
      await s.twilio('ok', 'SM2');
      await tick(10);
      const stopOnly = s.calls.filter((c) => c.body.message_id === 'm1');
      expect(stopOnly).toHaveLength(0);
    }
    const stopped = await server({ env: ON, stopped: true });
    await stopped.loop('thanks', 'm3');
    await stopped.twilio('ok', 'SM3');
    await tick(10);
    expect(stopped.calls).toHaveLength(0);
  });

  it('no typing for START, HELP or a bare DELETE from an active person', async () => {
    const s = await server({ env: ON });
    let n = 0;
    for (const t of ['START', 'help', 'DELETE', 'Info']) { await s.loop(t, `c${n}`); await s.twilio(t, `SMc${n}`); n += 1; }
    await tick(10);
    expect(s.calls).toHaveLength(0);
    expect(s.order.filter((x) => x === 'brain')).toHaveLength(8);
  });

  it('a failing provider never stops the reply', async () => {
    const s = await server({ env: ON, refuse: true });
    expect((await s.loop('ok')).statusCode).toBe(200);
    expect((await s.twilio('ok')).statusCode).toBe(200);
    await tick(10);
    expect(s.order.filter((x) => x === 'brain')).toHaveLength(2);
    expect(s.calls.filter((c) => c.url.includes('yping'))).toHaveLength(2); // one try each, no repeats after a no
  });
});
