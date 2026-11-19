// Transport quality push, parts A, B, C and E: a duplicate text is answered once, a reply is never sent twice by accident, provider ids
// are kept and resolvable, and several messages to one person go in order. Through the real webhook routes with a fake provider fetch.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DUPLICATE_TEXT_WINDOW_MS, claimText, finishedText, forgetRunning, normaliseForDedupe, textFingerprint } from '../src/server/dedupe';
import { DUPLICATE_REPLY_WINDOW_MS, createSender, duplicateOfLast } from '../src/transport';
import { findMessage } from '../src/transport/replyTo';
import { THREAD_KEEP, recordInbound, trimThread } from '../src/transport/outbox';
import { opsCounts } from '../src/opsCounters';
import { maskUserId } from '../src/log';
import { PHONE, TRANSPORT_ENV, providerFetch, transportWorld } from './support/transportWorld';
import type { LlmClient } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); });

const sec = (w: { clock: { now(): Date; set(iso: string): void } }, n: number) => w.clock.set(new Date(w.clock.now().getTime() + n * 1000).toISOString());
const cash = (w: Awaited<ReturnType<typeof transportWorld>>) => w.s().txns.filter((t) => t.type === 'cash_manual').length;

describe('A. the same text twice from the same person', () => {
  it('fingerprints: case, spaces and trailing punctuation do not matter; words, app and attachments do', () => {
    expect(normaliseForDedupe('  Spent £5 on   Coffee!! ')).toBe('spent £5 on coffee');
    expect(textFingerprint('yes', [], 'imessage')).toBe(textFingerprint('Yes.', [], 'imessage'));
    expect(textFingerprint('yes', [], 'imessage')).not.toBe(textFingerprint('yes please', [], 'imessage'));
    expect(textFingerprint('yes', [], 'imessage')).not.toBe(textFingerprint('yes', [], 'whatsapp'));
    const a = [{ url: 'https://cdn.example/a.jpg', contentType: 'image/jpeg' }];
    const b = [{ url: 'https://cdn.example/b.jpg', contentType: 'image/jpeg' }];
    // The same photo sent twice comes with two provider URLs: never a duplicate (the same-receipt handling answers it). A provider
    // re-post of the very same message (the same URL) is.
    expect(textFingerprint('', a, 'imessage')).toBe(textFingerprint('', a, 'imessage'));
    expect(textFingerprint('', a, 'imessage')).not.toBe(textFingerprint('', b, 'imessage'));
    // A picture named only by its place (the simulator's) is never a duplicate.
    const sim = [{ url: 'simulator:1', contentType: 'image/jpeg' }];
    expect(textFingerprint('', sim, 'simulator')).not.toBe(textFingerprint('', sim, 'simulator'));
  });

  it('iMessage: the same question twice (two message ids) gets one turn and one reply; nothing is recorded twice', async () => {
    const w = await transportWorld();
    const inBefore = w.s().inbox.length;
    await w.loop('how much can I spend today?', 'm1');
    sec(w, 2); // a double tap: the answer left a moment ago, not yet read (rule 6 lets a copy through once it has been there 3 s)
    await w.loop('How much can I spend today', 'm2');
    expect(w.imSent()).toHaveLength(1);
    expect(w.s().inbox.length).toBe(inBefore + 1);
    expect(opsCounts().duplicateTexts).toBe(1);
    // The operator line names the masked id only, never the words.
    const line = w.logs.find((l) => l.includes('duplicate text'));
    expect(line).toContain(maskUserId(w.userId));
    expect(line).not.toMatch(/spend/i);
  });

  it('a real repeat after the window is answered again', async () => {
    const w = await transportWorld();
    await w.loop('how much can I spend today?', 'm1');
    sec(w, DUPLICATE_TEXT_WINDOW_MS / 1000 + 1);
    await w.loop('how much can I spend today?', 'm2');
    expect(w.imSent()).toHaveLength(2);
    expect(opsCounts().duplicateTexts).toBe(0);
  });

  it('a spend typed twice quickly is logged once', async () => {
    const w = await transportWorld();
    await w.loop('spent £5 on coffee', 'm1');
    sec(w, 2);
    await w.loop('spent £5 on coffee', 'm2');
    expect(cash(w)).toBe(1);
    expect(w.imSent()).toHaveLength(1);
    // Typed again a minute later on purpose: a second coffee.
    sec(w, 60);
    await w.loop('spent £5 on coffee', 'm3');
    expect(cash(w)).toBe(2);
  });

  it('"1" twice: a repeat while nothing new was asked is dropped; once Stash asked the next question, the second "1" answers it', async () => {
    const w = await transportWorld({ keepQuestions: true });
    const st = w.s();
    for (const q of st.questions) if (q.status === 'asked') q.askedAt = w.clock.now().toISOString(); // asked just now
    w.store.put(st);
    const asked = () => w.s().questions.filter((q) => q.status === 'answered').length;
    await w.loop('1', 'm1'); // answers question 1 of 2; Stash asks question 2
    expect(asked()).toBe(1);
    sec(w, 4); // past QUESTION_READ_MS: they have had time to read question 2
    await w.loop('1', 'm2'); // a new question was asked since: a real answer
    expect(asked()).toBe(2);
    expect(opsCounts().duplicateTexts).toBe(0);
    sec(w, 2);
    const before = w.imSent().length;
    await w.loop('1', 'm3'); // nothing asked since the second "1" was answered: a double send
    expect(w.imSent().length).toBe(before);
    expect(opsCounts().duplicateTexts).toBe(1);
  });

  it('"skip" twice quickly: one turn', async () => {
    const w = await transportWorld();
    await w.loop('skip', 'm1');
    const n = w.imSent().length;
    await w.loop('skip', 'm2');
    expect(w.imSent().length).toBe(n);
  });

  it('two different texts in quick succession are both answered, in order', async () => {
    const w = await transportWorld();
    await Promise.all([w.loop('spent £5 on coffee', 'm1'), w.loop('how much can I spend today?', 'm2')]);
    const texts = w.imSent().map((b) => String(b.text));
    expect(texts).toHaveLength(2);
    expect(texts[0]).toMatch(/coffee/);
    expect(texts[1]).toMatch(/to spend today/);
  });

  it('a duplicate arriving while the first is still being answered (a slow model) is dropped, however long the turn takes', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    let replies = 0;
    const llm: LlmClient = {
      classify: async () => null,
      reply: async () => { replies += 1; await gate; return 'Planning ahead is smart. Tell me the cost and I can check it fits.'; },
    };
    const w = await transportWorld({ llm, webhookWaitMs: 20, switches: ['OPEN_CHAT_ENABLED'] });
    const first = w.loop('what do you think about saving for a car', 'm1');
    await first; // the webhook answered 200 at its cap; the turn is still waiting on the model
    sec(w, 45); // well past the window: still the same text being answered
    await w.loop('what do you think about saving for a car', 'm2');
    release();
    await vi.waitFor(() => expect(w.imSent().length).toBeGreaterThanOrEqual(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(w.imSent()).toHaveLength(1);
    expect(replies).toBeLessThanOrEqual(1);
    expect(opsCounts().duplicateTexts).toBe(1);
  });

  it('WhatsApp: the same text twice (two MessageSids) gets one reply; after the window, two', async () => {
    const w = await transportWorld();
    await w.twilio('how much can I spend today?', 'SMa1');
    await w.twilio('how much can I spend today?', 'SMa2');
    expect(w.waSent()).toHaveLength(1);
    sec(w, 31);
    await w.twilio('how much can I spend today?', 'SMa3');
    expect(w.waSent()).toHaveLength(2);
  });

  it('the same words on the other app are not a duplicate', async () => {
    const w = await transportWorld();
    await w.loop('how much can I spend today?', 'm1');
    await w.twilio('how much can I spend today?', 'SMb1');
    expect(w.imSent().length + w.waSent().length).toBe(2);
  });

  it('a restart: an answered text is still known (on the record), so its double is dropped; a text the old process never finished is answered', async () => {
    const w = await transportWorld();
    await w.loop('how much can I spend today?', 'm1');
    expect(w.s().textSeen).toMatchObject({ kept: true });
    forgetRunning(w.store);
    const w2 = await transportWorld({ store: w.store });
    w2.clock.set(w.clock.now().toISOString());
    sec(w2, 2);
    await w2.loop('how much can I spend today?', 'm2');
    expect(w2.imSent()).toHaveLength(0);
    // The old process stopped mid-turn (no outcome on the record): after a restart the same text is answered.
    const st = w2.s();
    const { kept: _kept, ...unfinished } = st.textSeen!;
    st.textSeen = { ...unfinished, token: 'gone' };
    w2.store.put(st);
    forgetRunning(w2.store);
    sec(w2, 2);
    await w2.loop('how much can I spend today?', 'm3');
    expect(w2.imSent()).toHaveLength(1);
  });

  it('claimText keeps a hash on the record, never the words', async () => {
    const w = await transportWorld();
    const c = claimText({ store: w.store, userId: w.userId, text: 'my secret plan', channel: 'imessage', now: w.clock.now() });
    expect(typeof c).toBe('string');
    expect(JSON.stringify(w.s().textSeen)).not.toContain('secret');
    finishedText(w.store, w.userId, c as string, true);
    expect(w.s().textSeen?.kept).toBe(true);
  });

  it('the simulator rig: POST /api/sim/loopmessage runs the webhook path (SIMULATOR=1 and the admin secret only)', async () => {
    // (The rig has no LoopMessage key: with one set the route refuses, test/transportFix1.spec.ts section 8.)
    const w = await transportWorld({ simulator: true, env: { LOOPMESSAGE_API_KEY: '' } });
    const { ADMIN_HEADERS } = await import('./support/admin');
    const post = (payload: object, headers: Record<string, string> = ADMIN_HEADERS) =>
      w.app.inject({ method: 'POST', url: '/api/sim/loopmessage', headers: { ...headers, 'content-type': 'application/json' }, payload });
    expect((await post({ event: 'message_inbound', contact: PHONE, text: 'hi' }, {})).statusCode).toBe(401);
    await post({ event: 'message_inbound', contact: PHONE, text: 'spent £4 on lunch', message_id: 's1' });
    await post({ event: 'message_inbound', contact: PHONE, text: 'spent £4 on lunch', message_id: 's2' });
    expect(cash(w)).toBe(1);
    const off = await transportWorld();
    expect((await off.app.inject({ method: 'POST', url: '/api/sim/loopmessage', payload: { event: 'message_inbound', contact: PHONE, text: 'hi' } })).statusCode).toBe(404);
  });
});

describe('B. Stash never sends the same message twice by accident', () => {
  async function senderWorld() {
    const w = await transportWorld();
    const { calls, fetchImpl } = providerFetch();
    const send = createSender({ store: w.store, clock: w.clock, env: TRANSPORT_ENV, fetchImpl, retryDelaysMs: [0, 0], log: (l) => w.logs.push(l) });
    const sends = () => calls.filter((c) => typeof c.body.text === 'string' || typeof c.body.Body === 'string');
    return { ...w, send, sends };
  }

  it('the same words again with nothing from the person in between: recorded as a duplicate, not sent', async () => {
    const w = await senderWorld();
    await w.send(w.userId, 'reply', 'Got it.');
    sec(w, 5);
    const m = await w.send(w.userId, 'reply', 'Got it.');
    expect(m.delivery).toMatchObject({ ok: false, status: 'duplicate' });
    expect(w.sends()).toHaveLength(1);
    expect(w.s().outbox.at(-1)?.delivery?.status).toBe('duplicate');
    expect(opsCounts().duplicateReplies).toBe(1);
    expect(w.logs.some((l) => l.includes('(duplicate)') && !l.includes('Got it'))).toBe(true);
  });

  it('a legitimate repeat goes: the person asked the same thing again (an inbound in between)', async () => {
    const w = await senderWorld();
    await w.send(w.userId, 'reply', '*£38 to spend today.*');
    recordInbound(w.store, w.clock, w.userId, 'how much today?', 'imessage');
    sec(w, 60);
    const m = await w.send(w.userId, 'reply', '*£38 to spend today.*');
    expect(m.delivery?.ok).toBe(true);
    expect(w.sends()).toHaveLength(2);
  });

  it('end to end: the same question a minute apart gets the same answer twice', async () => {
    const w = await transportWorld();
    await w.loop('how much can I spend today?', 'm1');
    sec(w, 60);
    await w.loop('how much can I spend today?', 'm2');
    expect(w.imSent()).toHaveLength(2);
    expect(w.imSent()[0].text).toBe(w.imSent()[1].text);
  });

  it('a scheduled message with the same words as yesterday still goes; so does one after the 10-minute window', async () => {
    const w = await senderWorld();
    await w.send(w.userId, 'daily_reminder', 'Morning! £32 to spend today.');
    sec(w, DUPLICATE_REPLY_WINDOW_MS / 1000 + 1);
    expect((await w.send(w.userId, 'daily_reminder', 'Morning! £32 to spend today.')).delivery?.ok).toBe(true);
    sec(w, 24 * 3600);
    const st = w.s();
    st.flags.lastIMessageAt = w.clock.now().toISOString(); // (they texted within the day, so it is not paced: the words are what is tested)
    w.store.put(st);
    expect((await w.send(w.userId, 'daily_reminder', 'Morning! £32 to spend today.')).delivery?.ok).toBe(true);
    expect(w.sends()).toHaveLength(3);
  });

  it('a message that was never sent (refused, no window) does not block the same words going again', async () => {
    const w = await senderWorld();
    const st = w.s();
    st.outbox.push({ id: 'o_x', userId: w.userId, kind: 'reply', text: 'Hello again', at: w.clock.now().toISOString(), inMark: st.inbox.length, delivery: { channel: 'imessage', ok: false, status: 'refused' } });
    w.store.put(st);
    expect(duplicateOfLast(w.s(), 'Hello again', w.clock.now())).toBeNull();
    expect((await w.send(w.userId, 'reply', 'Hello again')).delivery?.ok).toBe(true);
  });

  it('an older save (no inMark) is never read as a duplicate', async () => {
    const w = await senderWorld();
    const st = w.s();
    st.outbox.push({ id: 'o_old', userId: w.userId, kind: 'reply', text: 'Old words', at: w.clock.now().toISOString(), delivery: { channel: 'imessage', ok: true } });
    w.store.put(st);
    expect(duplicateOfLast(w.s(), 'Old words', w.clock.now())).toBeNull();
  });

  it('held sign-up messages are flushed as before (not a send, never checked)', async () => {
    const w = await senderWorld();
    const st = w.s();
    for (const t of ['Welcome!', 'Welcome!']) st.outbox.push({ id: `o_h${st.outbox.length}`, userId: w.userId, kind: 'welcome', text: t, at: w.clock.now().toISOString(), inMark: 0, delivery: { channel: 'imessage', ok: false, status: 'held' } });
    w.store.put(st);
    expect(await w.send.flushHeld(w.userId)).toBe(2);
    expect(w.sends()).toHaveLength(2);
  });

  it('WhatsApp outside the window: a template still goes once a day, and the same text with no template is not mistaken for one that went', async () => {
    const w = await senderWorld();
    const st = w.s();
    st.flags.channel = 'whatsapp';
    st.flags.lastInboundAt = new Date(w.clock.now().getTime() - 2 * 24 * 3600_000).toISOString();
    w.store.put(st);
    const a = await w.send(w.userId, 'daily_reminder', 'Morning!');
    expect(a.delivery?.status).toBe('no_window');
    const b = await w.send(w.userId, 'daily_reminder', 'Morning!');
    expect(b.delivery?.status).toBe('no_window'); // not 'duplicate': the first never went
  });

  it('a duplicate is left out of what a model reads as the conversation', async () => {
    const { threadTurns } = await import('../src/brain/context');
    const w = await senderWorld();
    await w.send(w.userId, 'reply', 'Same line.');
    await w.send(w.userId, 'reply', 'Same line.');
    expect(threadTurns(w.s()).filter((t) => t.text === 'Same line.')).toHaveLength(1);
  });
});

describe('C. provider ids are kept on both sides and resolvable', () => {
  it('an inbound text keeps its LoopMessage message_id / Twilio MessageSid; a reply keeps its provider id; each resolves back', async () => {
    const w = await transportWorld();
    await w.loop('how much can I spend today?', 'LMin1');
    await w.twilio('spent £3 on tea', 'SMin1');
    const s = w.s();
    expect(s.inbox.at(-2)).toMatchObject({ providerId: 'LMin1', channel: 'imessage' });
    expect(s.inbox.at(-1)).toMatchObject({ providerId: 'SMin1', channel: 'whatsapp' });
    const user = findMessage(s, 'LMin1');
    expect(user).toMatchObject({ from: 'user', message: { text: 'how much can I spend today?' } });
    const out = s.outbox.find((m) => m.delivery?.providerId?.startsWith('LMout'))!;
    expect(findMessage(s, out.delivery!.providerId!)).toMatchObject({ from: 'stash', message: { id: out.id, text: out.text, at: out.at } });
    expect(findMessage(s, out.id)).toMatchObject({ from: 'stash' }); // Stash's own id resolves too (the simulator's webhook uses it)
    expect(findMessage(s, 'nope')).toBeNull();
  });

  it('a trimmed message is no longer found; a retention-blanked one is found with no words', async () => {
    const w = await transportWorld();
    await w.loop('how much can I spend today?', 'LMold');
    const s = w.s();
    s.inbox.find((m) => m.providerId === 'LMold')!.text = '';
    expect(findMessage(s, 'LMold')).toMatchObject({ from: 'user', message: { text: '' } });
    for (let i = 0; i < THREAD_KEEP + 5; i += 1) s.inbox.push({ id: `in_f${i}`, userId: w.userId, text: 'x', at: w.clock.now().toISOString(), channel: 'imessage' });
    trimThread(s);
    expect(findMessage(s, 'LMold')).toBeNull();
  });
});

describe('E. several messages to one person arrive in order', () => {
  it('sends to one person start in the order asked, at least the gap apart; with no gap nothing waits', async () => {
    const w = await transportWorld();
    const { calls, fetchImpl } = providerFetch();
    const send = createSender({ store: w.store, clock: w.clock, env: TRANSPORT_ENV, fetchImpl, retryDelaysMs: [0, 0], orderGapMs: 60 });
    await Promise.all([send(w.userId, 'reply', 'First bubble.'), send(w.userId, 'reply', 'Second bubble.'), send(w.userId, 'reply', 'Third bubble.')]);
    expect(calls.map((c) => c.body.text)).toEqual(['First bubble.', 'Second bubble.', 'Third bubble.']);
    expect(calls[1].at - calls[0].at).toBeGreaterThanOrEqual(55);
    expect(calls[2].at - calls[1].at).toBeGreaterThanOrEqual(55);
    const quick = providerFetch();
    const send0 = createSender({ store: w.store, clock: w.clock, env: TRANSPORT_ENV, fetchImpl: quick.fetchImpl, retryDelaysMs: [0, 0] });
    const t0 = Date.now();
    await send0(w.userId, 'reply', 'One.');
    await send0(w.userId, 'reply', 'Two.');
    expect(Date.now() - t0).toBeLessThan(200);
    expect(quick.calls.map((c) => c.body.text)).toEqual(['One.', 'Two.']);
  });

  it('a turn that says two things: the second provider call starts only after the first has been answered', async () => {
    const w = await transportWorld();
    // "yes, and I also spent 5 on coffee"-style turns, photo notes and M's two-bubble replies all go through say(), which awaits each send.
    const order: string[] = [];
    let open = 0;
    const slow = (async (url: string, init: RequestInit) => {
      open += 1;
      expect(open).toBe(1); // never two sends to the provider at once
      order.push(JSON.parse(String(init.body)).text);
      await new Promise((r) => setTimeout(r, 15));
      open -= 1;
      return new Response(JSON.stringify({ message_id: `LM${order.length}`, success: true }), { status: 200 });
    }) as unknown as typeof fetch;
    const send = createSender({ store: w.store, clock: w.clock, env: TRANSPORT_ENV, fetchImpl: slow, retryDelaysMs: [0, 0] });
    for (const t of ['Part one.', 'Part two.']) await send(w.userId, 'reply', t);
    expect(order).toEqual(['Part one.', 'Part two.']);
  });
});
