// Production readiness build C (23 Nov 2026): message transport. Each block names its finding (reviews 05-http, 07-search-onboarding,
// 08-wording-tests). Everything runs on the real sender and, where it matters, the real webhook routes and inbound lane, with a fake
// provider fetch: nothing reaches the network.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createClock, londonAt } from '../src/clock';
import { createStore, newUserState } from '../src/store/store';
import {
  COLD_SEND_DROPPED, IMESSAGE_COLD_GAP_MS, MAX_TEXT_CHARS, coldGapMs, createSender, splitLongText,
} from '../src/transport';
import { parseLoopWebhook, plainForIMessage, sendIMessage } from '../src/transport/loopmessage';
import { sendWhatsApp } from '../src/transport/twilio';
import { recordDelivery, recordOutbound, threadLength } from '../src/transport/outbox';
import { recordReaction } from '../src/transport/replyTo';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { IMESSAGE_EMAIL_LINE, LAST_REPLY_AGAIN, LAST_REPLY_ASK_AGAIN, SLOW_DOWN } from '../src/copy/turn';
import { LINK_STAND_IN } from '../src/copy/sendMoney';
import { opsCounts, resetOpsCounts } from '../src/opsCounters';
import { ADMIN_ENV, asAdmin } from './support/admin';
import { PHONE, transportWorld } from './support/transportWorld';
import type { Store, UserView } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); });

const LOOP_ENV = { LOOPMESSAGE_API_KEY: 'loop-key', LOOPMESSAGE_WEBHOOK_SECRET: 'loop-secret', ALLOWED_IMESSAGE_NUMBERS: PHONE };
const TW_ENV = { TWILIO_ACCOUNT_SID: 'ACx', TWILIO_AUTH_TOKEN: 'tw', TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886', ALLOWED_WHATSAPP_NUMBERS: PHONE };
const pause = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const isSend = (url: string, body: Record<string, unknown>) => (url.endsWith('/message/send/') && typeof body.text === 'string') || url.includes('Messages.json');

/** One person on iMessage or WhatsApp who texted a minute ago, a real sender and a fake provider that records every send. */
function oneSender(o: { channel?: 'imessage' | 'whatsapp'; env?: Record<string, string>; lastAt?: string; at?: string; answer?: (n: number) => Response } = {}) {
  const store: Store = createStore();
  const clock = createClock(o.at ?? '2026-11-09T10:00:00.000Z');
  const state = newUserState({
    userId: 'u1', name: 'Sam', phone: PHONE, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
  }, []);
  const channel = o.channel ?? 'imessage';
  state.flags.channel = channel;
  state.flags.sendToIMessage = true;
  state.flags.sendToWhatsApp = true;
  const last = o.lastAt ?? '2026-11-09T09:59:00.000Z';
  state.flags.lastIMessageAt = last;
  state.flags.lastInboundAt = last;
  store.put(state);
  const calls: { url: string; text: string }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const raw = String(init.body ?? '');
    let text = '';
    try { text = String((JSON.parse(raw) as { text?: string }).text ?? ''); } catch { text = String(new URLSearchParams(raw).get('Body') ?? ''); }
    calls.push({ url: String(url), text });
    if (o.answer) return o.answer(calls.length);
    return String(url).includes('loopmessage')
      ? new Response(JSON.stringify({ message_id: `LM${calls.length}`, success: true }), { status: 200 })
      : new Response(JSON.stringify({ sid: `SM${calls.length}` }), { status: 201 });
  }) as unknown as typeof fetch;
  const paced: (() => Promise<unknown>)[] = [];
  const pacer = { run: <T>(job: () => Promise<T>) => { paced.push(job); return new Promise<T>(() => {}); } };
  const logs: string[] = [];
  const env = { ...(channel === 'imessage' ? LOOP_ENV : TW_ENV), ...(o.env ?? {}) };
  const send = createSender({ store, clock, env, fetchImpl, pacer, log: (l) => logs.push(l), retryDelaysMs: [0, 0] });
  return { store, clock, send, calls, paced, logs };
}

// ---------------------------------------------------------------------------------------------------------------------------------
describe('R8-2: bold stars never reach iMessage raw', () => {
  it('takes off a pair that hugs its words; leaves a lone star and a multiplication alone', () => {
    expect(plainForIMessage('*£28 left to spend today.* £197 left this week.')).toBe('£28 left to spend today. £197 left this week.');
    expect(plainForIMessage('Your week is now *£214*, up £46.')).toBe('Your week is now £214, up £46.');
    expect(plainForIMessage("Here's how I got *£230* for your week:")).toBe("Here's how I got £230 for your week:");
    expect(plainForIMessage('*£12* and *£30*')).toBe('£12 and £30');
    expect(plainForIMessage('2 * 3 is 6')).toBe('2 * 3 is 6');
    expect(plainForIMessage('2 * 3 * 4')).toBe('2 * 3 * 4');
    expect(plainForIMessage('2*3*4')).toBe('2*3*4');
    expect(plainForIMessage('a lone * star')).toBe('a lone * star');
    expect(plainForIMessage('*not\nacross lines*')).toBe('*not\nacross lines*');
  });

  it('an iMessage send has no stars; the stored thread keeps them; a WhatsApp send keeps them', async () => {
    const im = oneSender();
    await im.send('u1', 'reply', 'Your week is now *£214*, up £46.');
    expect(im.calls.map((c) => c.text)).toEqual(['Your week is now £214, up £46.']);
    expect(im.store.require('u1').outbox.at(-1)!.text).toBe('Your week is now *£214*, up £46.');
    const wa = oneSender({ channel: 'whatsapp' });
    await wa.send('u1', 'reply', 'Your week is now *£214*, up £46.');
    expect(wa.calls.map((c) => c.text)).toEqual(['Your week is now *£214*, up £46.']);
  });

  it('the queued (cold) path and the held sign-up flush are stripped too', async () => {
    const cold = oneSender({ lastAt: '2026-11-07T09:00:00.000Z' });
    await cold.send('u1', 'daily_reminder', '*£28 left to spend today.*');
    await cold.paced[0]();
    expect(cold.calls.map((c) => c.text)).toEqual(['£28 left to spend today.']);
    const held = oneSender();
    const s = held.store.require('u1');
    delete s.flags.lastIMessageAt;
    held.store.put(s);
    await held.send('u1', 'welcome', 'Hey Sam, you have *£230 to spend this week*.');
    const back = held.store.require('u1');
    back.flags.lastIMessageAt = '2026-11-09T09:59:30.000Z';
    held.store.put(back);
    expect(await held.send.flushHeld('u1')).toBe(1);
    expect(held.calls.map((c) => c.text)).toEqual(['Hey Sam, you have £230 to spend this week.']);
  });

  it('a tapback whose echoed words are the starless ones still finds its message', async () => {
    const im = oneSender();
    const m = await im.send('u1', 'reply', 'Your week is now *£214*, up £46.');
    expect(recordReaction(im.store, 'u1', { text: 'Your week is now £214, up £46.', reaction: 'like', at: '2026-11-09T10:00:00.000Z' })).toBe(m.id);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('R5-1 (1): a rate limit is tried again, since nothing was created', () => {
  const r429 = (body: unknown = {}) => (async () => new Response(JSON.stringify(body), { status: 429 })) as unknown as typeof fetch;

  it('LoopMessage 429 and Twilio 429 / 20429 are retryable (another 4xx is not)', async () => {
    expect((await sendIMessage({ apiKey: 'k' }, PHONE, 'hi', r429())).retryable).toBe(true);
    expect((await sendWhatsApp({ accountSid: 'AC', authToken: 't', from: '+1' }, PHONE, 'hi', r429({ code: 20429 }))).retryable).toBe(true);
    const twilio20429 = (async () => new Response(JSON.stringify({ code: 20429, message: 'Too many requests' }), { status: 400 })) as unknown as typeof fetch;
    expect((await sendWhatsApp({ accountSid: 'AC', authToken: 't', from: '+1' }, PHONE, 'hi', twilio20429)).retryable).toBe(true);
    const window = (async () => new Response(JSON.stringify({ code: 63016 }), { status: 400 })) as unknown as typeof fetch;
    expect((await sendWhatsApp({ accountSid: 'AC', authToken: 't', from: '+1' }, PHONE, 'hi', window)).retryable).toBeUndefined();
  });

  it('the sender tries a 429 again after its backoff and the reply goes', async () => {
    resetOpsCounts();
    const t = oneSender({ answer: (n) => (n === 1 ? new Response('{}', { status: 429 }) : new Response(JSON.stringify({ message_id: 'LM2', success: true }), { status: 200 })) });
    const m = await t.send('u1', 'reply', 'You have £40 today');
    expect(t.calls).toHaveLength(2);
    expect(m.delivery).toMatchObject({ ok: true, providerId: 'LM2' });
    expect(opsCounts().sendRetries).toBe(1);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('R5-1 (2): a reply that did not reach them goes again once, before the answer to their next text', () => {
  it('iMessage: the lost reply is resent under one line, then the new answer; never twice; no second copy in the thread', async () => {
    const w = await transportWorld();
    let failNext = true;
    w.provider.fail = (url, body) => {
      if (!failNext || !isSend(url, body)) return undefined;
      failNext = false;
      return new Response('{}', { status: 500 }); // may have gone: not tried again, and the person may never have seen it
    };
    await w.loop('what can I spend today', 'q1');
    const lost = w.s().outbox.at(-1)!;
    expect(lost.delivery).toMatchObject({ ok: false });
    const outBefore = threadLength(w.s()).outbox;
    resetOpsCounts();
    await w.loop('spent £3 on a coffee', 'q2');
    const texts = w.imSent().map((b) => String(b.text));
    const again = texts.findIndex((t) => t === `${LAST_REPLY_AGAIN}\n\n${plainForIMessage(lost.text)}`);
    expect(again).toBeGreaterThan(0);
    expect(texts.slice(again + 1).some((t) => /coffee/i.test(t))).toBe(true); // the new answer after it
    expect(threadLength(w.s()).outbox - outBefore).toBe(texts.length - again - 1); // only the new answer was recorded
    expect(w.s().outbox.find((m) => m.id === lost.id)!.delivery).toMatchObject({ ok: true }); // it reached them now
    expect(opsCounts().sendRetries).toBeGreaterThanOrEqual(1);
    await w.loop('thanks', 'q3');
    expect(w.imSent().map((b) => String(b.text)).filter((t) => t.startsWith(LAST_REPLY_AGAIN))).toHaveLength(1);
  });

  it('a payment or approval message is never sent twice: one line asking them to ask again', async () => {
    const w = await transportWorld();
    const m = recordOutbound(w.store, w.clock, w.userId, 'reply', `Tap to approve the £20 to Jay in your bank: ${LINK_STAND_IN}\nNothing is sent until you approve it there.`);
    recordDelivery(w.store, w.userId, m.id, { channel: 'imessage', ok: false, error: 'Could not reach LoopMessage: timed out' });
    await w.loop('hello?', 'p1');
    const texts = w.imSent().map((b) => String(b.text));
    expect(texts[0]).toBe(LAST_REPLY_ASK_AGAIN);
    expect(texts.join('\n')).not.toContain('approve the £20');
    expect(w.s().outbox.find((x) => x.id === m.id)!.delivery?.ok).toBe(false); // left as it was: it never reached them
  });

  it('not for a reply Stash chose not to send, an older one, or a STOP text', async () => {
    const w = await transportWorld();
    const dup = recordOutbound(w.store, w.clock, w.userId, 'reply', 'Same words');
    recordDelivery(w.store, w.userId, dup.id, { channel: 'imessage', ok: false, status: 'duplicate' });
    const old = recordOutbound(w.store, w.clock, w.userId, 'reply', 'An old answer');
    recordDelivery(w.store, w.userId, old.id, { channel: 'imessage', ok: false });
    w.clock.set(new Date(w.clock.now().getTime() + 25 * 60 * 60 * 1000).toISOString()); // over a day later
    const st = w.s();
    st.flags.lastIMessageAt = w.clock.now().toISOString();
    w.store.put(st);
    await w.loop('what can I spend today', 'o1');
    expect(w.imSent().map((b) => String(b.text)).some((t) => t.startsWith(LAST_REPLY_AGAIN))).toBe(false);
    const lost = recordOutbound(w.store, w.clock, w.userId, 'reply', 'A fresh answer');
    recordDelivery(w.store, w.userId, lost.id, { channel: 'imessage', ok: false });
    await w.loop('STOP', 'o2');
    expect(w.imSent().map((b) => String(b.text)).some((t) => t.startsWith(LAST_REPLY_AGAIN))).toBe(false);
  });

  it('WhatsApp: the same, on the app they are on', async () => {
    const w = await transportWorld();
    const st = w.s();
    st.flags.channel = 'whatsapp';
    w.store.put(st);
    const m = recordOutbound(w.store, w.clock, w.userId, 'reply', 'You have *£40* today.');
    recordDelivery(w.store, w.userId, m.id, { channel: 'whatsapp', ok: false, error: 'HTTP 502' });
    await w.twilio('and tomorrow?', 'SMr1');
    const texts = w.waSent().map((b) => String(b.Body));
    expect(texts[0]).toBe(`${LAST_REPLY_AGAIN}\n\nYou have *£40* today.`);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('R7-1: texting on the other app than the one signed up on', () => {
  it('signed up on WhatsApp, texts from iMessage: the iMessage switch turns on and the reply goes', async () => {
    const w = await transportWorld();
    const st = w.s();
    st.flags.sendToIMessage = false; // the sign-up chose WhatsApp
    w.store.put(st);
    await w.loop('what can I spend today', 'x1');
    expect(w.s().flags.sendToIMessage).toBe(true);
    expect(w.imSent().length).toBeGreaterThan(0);
    expect(w.logs.some((l) => /imessage send switch turned on/.test(l))).toBe(true);
  });

  it('signed up on iMessage, texts on WhatsApp: the WhatsApp switch turns on and the reply goes', async () => {
    const w = await transportWorld();
    const st = w.s();
    st.flags.sendToWhatsApp = false;
    w.store.put(st);
    await w.twilio('what can I spend today', 'SMx1');
    expect(w.s().flags.sendToWhatsApp).toBe(true);
    expect(w.waSent().length).toBeGreaterThan(0);
  });

  it('a switch off with the provider set up is no longer silent: one "suppressed (send switch off)" line', async () => {
    const t = oneSender();
    const s = t.store.require('u1');
    s.flags.sendToIMessage = false;
    t.store.put(s);
    await t.send('u1', 'reply', 'Hello');
    expect(t.calls).toHaveLength(0);
    expect(t.logs.some((l) => /imessage reply to .*: suppressed \(send switch off\)/.test(l))).toBe(true);
  });

  it('a switch the operator turned off on the control panel stays off when they text', async () => {
    const store = createStore();
    const clock = createClock('2026-11-09T10:00:00.000Z');
    const st = newUserState({ userId: 'u1', name: 'Sam', phone: PHONE, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []);
    st.flags.sendToIMessage = true;
    store.put(st);
    const noop = async () => {};
    const handlers: AppHandlers = {
      onboard: async () => ({ userId: 'u1' }), inbound: async () => {}, view: () => ({}) as UserView,
      scenario: noop, setClock: noop, advanceClock: noop, reset: noop, setWhatsApp: () => {},
      setIMessage: (userId, on) => { const s = store.require(userId); s.flags.sendToIMessage = on; store.put(s); },
    };
    const app = asAdmin(await buildServer({ store, clock, handlers, env: { ...ADMIN_ENV, ...LOOP_ENV }, webDir: '/nonexistent' }));
    expect((await app.inject({ method: 'POST', url: '/api/users/u1/imessage', payload: { on: false } })).statusCode).toBe(200);
    const hook = await app.inject({
      method: 'POST', url: '/webhooks/loopmessage', headers: { authorization: 'loop-secret' },
      payload: { event: 'message_inbound', contact: PHONE, text: 'hi', message_id: 'm1', webhook_id: 'w1' },
    });
    expect(hook.statusCode).toBe(200);
    expect(store.require('u1').flags.sendToIMessage).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('R5-4: two texts a second apart keep their order while the typing bubble is on', () => {
  it('the first text\'s slow typing call does not let the second overtake it in the lane', async () => {
    const w = await transportWorld({ env: { TYPING_ENABLED: '1' } });
    let release: () => void = () => {};
    const slow = new Promise<void>((r) => { release = r; });
    let typings = 0;
    w.provider.hold = (url) => (url.includes('show-typing') && (typings += 1) === 1 ? slow : undefined);
    // Typing refused: no hold after it (the reply would otherwise wait IMESSAGE_TYPING_HOLD_MS once the bubble is up).
    w.provider.fail = (url) => (url.includes('show-typing') ? new Response(JSON.stringify({ success: false, message: 'no' }), { status: 400 }) : undefined);
    const first = w.loop('spent £3.50 on a coffee', 'o1');
    await pause(5);
    const second = w.loop('spent £2 on a bun', 'o2');
    await pause(40); // the second's typing call has long answered; the first's is still in flight
    release();
    await Promise.all([first, second]);
    expect(w.s().inbox.slice(-2).map((m) => m.text)).toEqual(['spent £3.50 on a coffee', 'spent £2 on a bun']);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('R5-3: an iMessage from an Apple ID email gets one line', () => {
  const email = (w: Awaited<ReturnType<typeof transportWorld>>, text: string, id: string, contact = 'Sam@iCloud.com') =>
    w.loopRaw({ event: 'message_inbound', contact, text, message_id: id, webhook_id: `w-${id}` });

  it('is still not read, but carries the address for the route', () => {
    expect(parseLoopWebhook({ event: 'message_inbound', contact: 'sam@icloud.com', text: 'hi', message_id: 'e1' }))
      .toMatchObject({ type: 'ignore', email: { address: 'sam@icloud.com', text: 'hi', messageId: 'e1' } });
    expect(parseLoopWebhook({ event: 'message_reaction', contact: 'sam@icloud.com', reaction: 'like' })).toEqual({ type: 'ignore', webhookId: undefined, reason: 'not a phone number' });
  });

  it('sends the fixed line to that address once a day; never for STOP; nothing recorded', async () => {
    const w = await transportWorld();
    const users = w.store.list().length;
    await email(w, 'Hi Stash', 'e1');
    await vi.waitFor(() => expect(w.imSent()).toHaveLength(1));
    expect(w.imSent()[0]).toMatchObject({ contact: 'sam@icloud.com', text: IMESSAGE_EMAIL_LINE });
    await email(w, 'hello?', 'e2');
    await email(w, 'Hi Stash', 'e1'); // a retry of the first
    await email(w, 'STOP', 'e3', 'other@icloud.com');
    await pause();
    expect(w.imSent()).toHaveLength(1);
    expect(w.store.list()).toHaveLength(users);
    expect(IMESSAGE_EMAIL_LINE).not.toMatch(/[*#—]/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('R5-2: the cold iMessage gap is a setting, and a queued send is checked again when its turn comes', () => {
  it('LOOPMESSAGE_COLD_GAP_MS: whole milliseconds, clamped; unset or odd keeps the 2 minutes', () => {
    expect(coldGapMs({})).toBe(IMESSAGE_COLD_GAP_MS);
    expect(coldGapMs({ LOOPMESSAGE_COLD_GAP_MS: '0' })).toBe(0);
    expect(coldGapMs({ LOOPMESSAGE_COLD_GAP_MS: '30000' })).toBe(30_000);
    expect(coldGapMs({ LOOPMESSAGE_COLD_GAP_MS: 'soon' })).toBe(IMESSAGE_COLD_GAP_MS);
    expect(coldGapMs({ LOOPMESSAGE_COLD_GAP_MS: '99999999' })).toBe(10 * 60 * 1000);
  });

  it('with a 0 gap two cold sends go without waiting', async () => {
    const store = createStore();
    const clock = createClock(londonAt('2026-11-09', '09:00').toISOString());
    const st = newUserState({ userId: 'u1', name: 'Sam', phone: PHONE, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []);
    st.flags.channel = 'imessage'; st.flags.sendToIMessage = true; st.flags.lastIMessageAt = '2026-11-01T09:00:00.000Z';
    store.put(st);
    let n = 0;
    const fetchImpl = (async () => { n += 1; return new Response(JSON.stringify({ message_id: `LM${n}`, success: true }), { status: 200 }); }) as unknown as typeof fetch;
    const send = createSender({ store, clock, env: { ...LOOP_ENV, LOOPMESSAGE_COLD_GAP_MS: '0' }, fetchImpl });
    await send('u1', 'daily_reminder', 'Morning');
    await send('u1', 'weekly_review', 'Your week');
    await vi.waitFor(() => expect(n).toBe(2), { timeout: 1000 });
  });

  const queued = (at: string) => {
    const t = oneSender({ at: londonAt('2026-11-09', at).toISOString(), lastAt: '2026-11-01T09:00:00.000Z' });
    return t;
  };

  it('dropped (recorded as not sent, with the reason) when they paused, in their quiet hours, or on a later day; sent otherwise', async () => {
    const paused = queued('09:00');
    const a = await paused.send('u1', 'daily_reminder', 'Morning');
    expect(a.delivery?.status).toBe('queued');
    const s = paused.store.require('u1'); s.profile.paused = true; paused.store.put(s);
    await paused.paced[0]();
    expect(paused.calls).toHaveLength(0);
    expect(paused.store.require('u1').outbox.at(-1)!.delivery).toEqual({ channel: 'imessage', ok: false, status: 'dropped', error: COLD_SEND_DROPPED.paused });

    const quiet = queued('21:00');
    await quiet.send('u1', 'eod_rebalance', 'Evening');
    quiet.clock.set(londonAt('2026-11-09', '21:45').toISOString());
    await quiet.paced[0]();
    expect(quiet.calls).toHaveLength(0);
    expect(quiet.store.require('u1').outbox.at(-1)!.delivery?.error).toBe(COLD_SEND_DROPPED.quiet);

    const stale = queued('20:00');
    await stale.send('u1', 'daily_reminder', 'Today');
    stale.clock.set(londonAt('2026-11-10', '09:00').toISOString());
    await stale.paced[0]();
    expect(stale.calls).toHaveLength(0);
    expect(stale.store.require('u1').outbox.at(-1)!.delivery?.error).toBe(COLD_SEND_DROPPED.stale);

    const fine = queued('09:00');
    await fine.send('u1', 'daily_reminder', 'Morning');
    fine.clock.set(londonAt('2026-11-09', '11:00').toISOString());
    await fine.paced[0]();
    expect(fine.calls.map((c) => c.text)).toEqual(['Morning']);
  });

  it('a STOP before its turn is still recorded as stopped (not dropped)', async () => {
    const t = queued('09:00');
    await t.send('u1', 'daily_reminder', 'Morning');
    const s = t.store.require('u1'); s.profile.stopped = true; s.profile.paused = true; t.store.put(s);
    await t.paced[0]();
    expect(t.store.require('u1').outbox.at(-1)!.delivery?.status).toBe('stopped');
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('R5-14: an over-long text is sent as parts, never split inside a line', () => {
  it('splits on blank lines, then line breaks; a text that fits is one part', () => {
    expect(splitLongText('short', 100)).toEqual(['short']);
    const paras = ['a'.repeat(60), 'b'.repeat(60), 'c'.repeat(60)].join('\n\n');
    expect(splitLongText(paras, 130)).toEqual([`${'a'.repeat(60)}\n\n${'b'.repeat(60)}`, 'c'.repeat(60)]);
    const lines = Array.from({ length: 6 }, (_v, k) => `${k}${'x'.repeat(29)}`).join('\n'); // one paragraph of six 30-char lines
    const parts = splitLongText(lines, 70);
    expect(parts.every((p) => p.length <= 70)).toBe(true);
    expect(parts.join('\n')).toBe(lines);
    expect(splitLongText('y'.repeat(200), 50)).toEqual(['y'.repeat(200)]); // one line: never cut
  });

  it('a WhatsApp reply over the limit goes as parts in order, each under 1,600 characters', async () => {
    const t = oneSender({ channel: 'whatsapp' });
    const months = Array.from({ length: 6 }, (_v, m) => [`Month ${m + 1}`, ...Array.from({ length: 8 }, (_w, k) => `Bill ${k + 1}: £${k + 10}.00 on the ${k + 1}th, paid by direct debit`)].join('\n'));
    const text = months.join('\n\n');
    expect(text.length).toBeGreaterThan(MAX_TEXT_CHARS.whatsapp);
    await t.send('u1', 'reply', text);
    expect(t.calls.length).toBeGreaterThan(1);
    expect(t.calls.every((c) => c.text.length <= MAX_TEXT_CHARS.whatsapp)).toBe(true);
    expect(t.calls.map((c) => c.text).join('\n\n')).toBe(text);
    expect(t.store.require('u1').outbox).toHaveLength(t.calls.length);
  });

  it('nothing is split without a provider, or for iMessage under its own limit', async () => {
    const im = oneSender();
    const text = Array.from({ length: 40 }, (_v, k) => `Line ${k} ${'z'.repeat(40)}`).join('\n');
    await im.send('u1', 'reply', text);
    expect(im.calls).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('R8-12: the slow-down line says texts were missed and what to do', () => {
  it('has the new words', () => {
    expect(SLOW_DOWN).toBe("You're sending faster than I can read, so I missed some. Give me a minute, then send the last one again.");
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('R5-11: holding replies are waited for on shutdown', () => {
  it('the server close waits for a holding reply still at the provider', async () => {
    const w = await transportWorld({ env: { WAITLIST_MODE: '1' } });
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    w.provider.hold = (url) => (url.includes('Messages.json') ? gate : undefined);
    await w.twilio('Hi Stash', 'SMh1');
    await vi.waitFor(() => expect(w.waSent()).toHaveLength(1));
    let closed = false;
    const closing = w.app.close().then(() => { closed = true; });
    await pause(40);
    expect(closed).toBe(false);
    release();
    await closing;
    expect(closed).toBe(true);
  });
});
