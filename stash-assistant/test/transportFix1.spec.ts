// Review of the transport push (branch feat/ahr-transport): every way the duplicate check or the inline-reply rules could lose a real
// message. Governing rule: when in doubt a text is NOT a duplicate. Through the real webhook routes with a fake provider fetch.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { claimText, finishedText } from '../src/server/dedupe';
import { parseLoopWebhook } from '../src/transport/loopmessage';
import { INLINE_CLOSED_LINE } from '../src/brain/inlineReply';
import { TURN_FAILED } from '../src/copy/turn';
import { DORMANT_FRESH_START_ASK } from '../src/copy/security';
import { threadLength } from '../src/transport/outbox';
import { opsCounts } from '../src/opsCounters';
import { PHONE, transportWorld } from './support/transportWorld';
import { ADMIN_HEADERS } from './support/admin';
import type { LlmClient, OutboundMessage } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); });

type World = Awaited<ReturnType<typeof transportWorld>>;
const nowIso = (w: World) => w.clock.now().toISOString();
const sec = (w: World, n: number) => w.clock.set(new Date(w.clock.now().getTime() + n * 1000).toISOString());
const cash = (w: World) => w.s().txns.filter((t) => t.type === 'cash_manual').length;
const inboxTexts = (w: World) => w.s().inbox.map((m) => m.text);
const lastSent = (w: World) => String(w.imSent().at(-1)?.text ?? '');
/** Puts one Stash message in the thread (as if sent and accepted by LoopMessage with `providerId`). */
function stashSaid(w: World, text: string, providerId: string, extra: Partial<OutboundMessage> = {}): OutboundMessage {
  const st = w.s();
  const m: OutboundMessage = {
    id: `out_${providerId}`, userId: w.userId, kind: 'reply', text, at: nowIso(w), inMark: threadLength(st).inbox,
    delivery: { channel: 'imessage', ok: true, providerId }, ...extra,
  };
  st.outbox.push(m);
  w.store.put(st);
  return m;
}
const thread = (rootId: string) => ({ thread: { thread_id: `th_${rootId}`, initial_message_id: rootId } });
/** The next send through the sender throws (the turn fails, router.ts turnFailed rolls it back and sends TURN_FAILED). */
function throwNextSend(w: World): void {
  const real = w.deps.send;
  let armed = true;
  const wrapped = (async (...a: Parameters<typeof real>) => {
    if (armed) { armed = false; throw new Error('provider exploded'); }
    return real(...a);
  }) as typeof real;
  if (real.route) wrapped.route = real.route;
  w.deps.send = wrapped;
}

describe('1. a text re-sent after a failed turn or an undelivered reply is answered', () => {
  it('the turn threw (rolled back, "try again"): the same spend re-sent at once is logged', async () => {
    const w = await transportWorld();
    throwNextSend(w);
    await w.loop('spent £3 on coffee', 'm1');
    expect(lastSent(w)).toBe(TURN_FAILED);
    expect(cash(w)).toBe(0);
    sec(w, 5);
    await w.loop('spent £3 on coffee', 'm2');
    expect(cash(w)).toBe(1);
    expect(opsCounts().duplicateTexts).toBe(0);
  });

  // Third round (final rule): a turn that ran and kept its changes is answered, whether or not its reply went. A copy within 30 s is
  // dropped and NOTHING is re-sent (consequence i in server/dedupe.ts); after 30 s it runs like any new text.
  it('the reply was refused by the provider: a copy within 30 s is dropped, nothing is re-sent, no second turn', async () => {
    const w = await transportWorld();
    let refuse = true;
    w.provider.fail = (url) => (refuse && url.includes('/message/send/') ? new Response(JSON.stringify({ success: false, message: 'nope' }), { status: 400 }) : undefined);
    await w.loop('how much can I spend today?', 'm1');
    expect(w.s().outbox.at(-1)?.delivery?.ok).toBe(false);
    refuse = false;
    const sends = w.imSent().length;
    sec(w, 5);
    await w.loop('how much can I spend today?', 'm2');
    expect(w.imSent().length).toBe(sends);
    expect(inboxTexts(w).filter((t) => /spend today/.test(t))).toHaveLength(1);
    expect(opsCounts().duplicateTexts).toBe(1);
  });

  it('a copy that arrives WHILE the first is still being answered waits; the first kept its changes (reply refused): dropped, nothing re-sent', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const llm: LlmClient = { classify: async () => null, reply: async () => { await gate; return 'Planning ahead is smart. Tell me the cost and I can check it fits.'; } };
    const w = await transportWorld({ llm, webhookWaitMs: 20, switches: ['OPEN_CHAT_ENABLED'] });
    let refuseLeft = 1; // the first reply is refused; everything after it goes
    w.provider.fail = (url) => {
      if (refuseLeft === 0 || !url.includes('/message/send/')) return undefined;
      refuseLeft -= 1;
      return new Response(JSON.stringify({ success: false }), { status: 400 });
    };
    await w.loop('what do you think about saving for a car', 'm1');
    sec(w, 4);
    await w.loop('what do you think about saving for a car', 'm2'); // the first is still waiting on the model
    expect(w.s().inbox.filter((m) => /car/.test(m.text))).toHaveLength(1); // the second waits: not yet a turn
    release();
    await vi.waitFor(() => expect(opsCounts().duplicateTexts).toBe(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(w.s().outbox.filter((m) => /cost/i.test(m.text))).toHaveLength(1);
    expect(w.s().outbox.filter((m) => m.delivery?.status === 'refused')).toHaveLength(1);
    expect(w.s().inbox.filter((m) => /car/.test(m.text))).toHaveLength(1);
  });

  it('a re-send that arrives while the first is being answered is still dropped when the first IS answered', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const llm: LlmClient = { classify: async () => null, reply: async () => { await gate; return 'Planning ahead is smart. Tell me the cost and I can check it fits.'; } };
    const w = await transportWorld({ llm, webhookWaitMs: 20, switches: ['OPEN_CHAT_ENABLED'] });
    await w.loop('what do you think about saving for a car', 'm1');
    sec(w, 4);
    await w.loop('what do you think about saving for a car', 'm2');
    release();
    await vi.waitFor(() => expect(opsCounts().duplicateTexts).toBe(1));
    expect(w.imSent()).toHaveLength(1);
    expect(w.s().inbox.filter((m) => /car/.test(m.text))).toHaveLength(1);
  });

  it('a STOP whose turn failed, re-sent at once, stops them', async () => {
    const w = await transportWorld();
    throwNextSend(w);
    await w.loop('STOP', 'm1');
    expect(w.s().profile.stopped).toBeFalsy();
    sec(w, 3);
    await w.loop('STOP', 'm2');
    expect(w.s().profile.stopped).toBe(true);
  });

  it('STOP, START and DELETE are never duplicates, whatever happened to the first', async () => {
    const w = await transportWorld();
    await w.loop('STOP', 'm1');
    sec(w, 2);
    await w.loop('stop', 'm2');
    expect(inboxTexts(w).filter((t) => /^stop$/i.test(t))).toHaveLength(2);
    await w.loop('START', 'm3');
    sec(w, 2);
    await w.loop('start', 'm4');
    expect(inboxTexts(w).filter((t) => /^start$/i.test(t))).toHaveLength(2);
    expect(opsCounts().duplicateTexts).toBe(0);
  });
});

describe('2. the same answer to a NEW question is never a duplicate', () => {
  for (const answer of ['Jay', 'about 40', '40 quid', 'monthly', 'rent', 'both of them', 'the 2nd']) {
    it(`"${answer}" twice, with a new question from Stash in between (asked in the first answer's own turn)`, async () => {
      const w = await transportWorld();
      const c1 = claimText({ store: w.store, userId: w.userId, text: answer, channel: 'imessage', now: w.clock.now() });
      expect(typeof c1).toBe('string');
      sec(w, 1);
      stashSaid(w, 'Got it. And who paid for it?', 'LMq2');
      finishedText(w.store, w.userId, c1 as string, true);
      sec(w, 3);
      const c2 = claimText({ store: w.store, userId: w.userId, text: answer, channel: 'imessage', now: w.clock.now() });
      expect(typeof c2).toBe('string');
    });
  }

  it('through the webhook: "Jay" answered, Stash asks a new question, "Jay" again is read', async () => {
    const w = await transportWorld();
    await w.loop('Jay', 'm1');
    sec(w, 2);
    stashSaid(w, 'Which month was that for?', 'LMq3');
    sec(w, 4); // past QUESTION_READ_MS
    await w.loop('Jay', 'm2');
    expect(inboxTexts(w).filter((t) => t === 'Jay')).toHaveLength(2);
  });

  it('a statement from Stash after the first was answered (a nudge, no question) does NOT let the same words through (rule 3)', async () => {
    const w = await transportWorld();
    await w.loop('how much can I spend today?', 'm1');
    sec(w, 2);
    stashSaid(w, 'Your rent went out: £650.', 'LMnudge');
    sec(w, 2);
    await w.loop('how much can I spend today?', 'm2');
    expect(inboxTexts(w).filter((t) => /spend today/.test(t))).toHaveLength(1);
    expect(opsCounts().duplicateTexts).toBe(1);
  });
});

describe('3. the inline-reply target is part of the fingerprint', () => {
  it('iMessage: "yes" to one Stash message, then "yes" to another 10 s later, are two texts', async () => {
    const w = await transportWorld();
    stashSaid(w, 'Your rent went out: £650.', 'LMa');
    stashSaid(w, 'Your phone bill went out: £20.', 'LMb');
    await w.loop('yes', 'm1', thread('LMa'));
    sec(w, 10);
    await w.loop('yes', 'm2', thread('LMb'));
    expect(inboxTexts(w).filter((t) => t === 'yes')).toHaveLength(2);
    expect(opsCounts().duplicateTexts).toBe(0);
  });

  it('WhatsApp: two quoted replies to two different messages are two texts', async () => {
    const w = await transportWorld();
    const st = w.s();
    st.outbox.push({ id: 'o1', userId: w.userId, kind: 'reply', text: 'Rent: £650.', at: nowIso(w), inMark: threadLength(st).inbox, delivery: { channel: 'whatsapp', ok: true, providerId: 'SMs1' } });
    st.outbox.push({ id: 'o2', userId: w.userId, kind: 'reply', text: 'Phone: £20.', at: nowIso(w), inMark: threadLength(st).inbox, delivery: { channel: 'whatsapp', ok: true, providerId: 'SMs2' } });
    w.store.put(st);
    await w.twilio('yes', 'SMi1', { OriginalRepliedMessageSid: 'SMs1' });
    sec(w, 10);
    await w.twilio('yes', 'SMi2', { OriginalRepliedMessageSid: 'SMs2' });
    expect(inboxTexts(w).filter((t) => t === 'yes')).toHaveLength(2);
  });
});

describe('4. a LoopMessage thread reference is exact only while nobody else has joined the thread', () => {
  it('"yes" in a thread that already has the person\'s earlier reply and Stash\'s answer in it is read as a plain message (never "closed")', async () => {
    const w = await transportWorld({ switches: ['SEND_MONEY_ENABLED'] });
    stashSaid(w, 'Send £20 to Jay? Reply yes to confirm.', 'LMa', { asks: { key: 'flow:send_money', flowAt: nowIso(w) } });
    sec(w, 20);
    await w.loop('who is that again?', 'm1', thread('LMa')); // the first reply in A's thread: exact
    expect(w.s().inbox.at(-1)?.replyTo?.inferred).toBeUndefined();
    sec(w, 5);
    // Stash's answer to it went into the thread (reply_to_id m1), and asked something new.
    stashSaid(w, 'Jay Patel, from your payees. Want me to remind you about it tomorrow?', 'LMb', { delivery: { channel: 'imessage', ok: true, providerId: 'LMb', replyToId: 'm1' } });
    sec(w, 3600); // A's flow has long gone
    await w.loop('yes', 'm2', thread('LMa'));
    expect(w.s().inbox.at(-1)?.replyTo?.inferred).toBe(true);
    expect(lastSent(w)).not.toBe(INLINE_CLOSED_LINE);
  });

  it('a second reply in the thread with no Stash message in it is not exact either (it may be to the first reply)', async () => {
    const w = await transportWorld();
    stashSaid(w, 'Send £20 to Jay? Reply yes to confirm.', 'LMa', { asks: { key: 'flow:send_money', flowAt: nowIso(w) } });
    await w.loop('hmm', 'm1', thread('LMa'));
    sec(w, 3600);
    await w.loop('yes', 'm2', thread('LMa'));
    expect(w.s().inbox.at(-1)?.replyTo?.inferred).toBe(true);
    expect(lastSent(w)).not.toBe(INLINE_CLOSED_LINE);
  });

  it('WhatsApp is unaffected: OriginalRepliedMessageSid stays exact however often the same message is quoted', async () => {
    const w = await transportWorld();
    const st = w.s();
    st.outbox.push({ id: 'o1', userId: w.userId, kind: 'reply', text: 'Send £20 to Jay? Reply yes to confirm.', at: nowIso(w), inMark: threadLength(st).inbox, delivery: { channel: 'whatsapp', ok: true, providerId: 'SMs1' }, asks: { key: 'flow:send_money', flowAt: nowIso(w) } });
    w.store.put(st);
    await w.twilio('who?', 'SMi1', { OriginalRepliedMessageSid: 'SMs1' });
    sec(w, 3600);
    await w.twilio('yes', 'SMi2', { OriginalRepliedMessageSid: 'SMs1' });
    expect(w.s().inbox.at(-1)?.replyTo?.inferred).toBeUndefined();
    expect(String(w.waSent().at(-1)?.Body)).toBe(INLINE_CLOSED_LINE);
  });
});

describe('5. an exact inline answer to another message is never taken by an earlier handler', () => {
  it('DORMANT_GUARD: an inline "yes" to an old closed confirmation never deletes the record (the fresh-start offer is open)', async () => {
    const w = await transportWorld({ switches: ['DORMANT_GUARD', 'SEND_MONEY_ENABLED'] });
    stashSaid(w, 'Send £20 to Jay? Reply yes to confirm.', 'LMold', { asks: { key: 'flow:send_money', flowAt: nowIso(w) } });
    sec(w, 3600);
    const st = w.s();
    st.lock = { ...(st.lock ?? {}), dormantSince: nowIso(w), freshStartAskedAt: nowIso(w) };
    w.store.put(st);
    stashSaid(w, DORMANT_FRESH_START_ASK, 'LMfresh');
    sec(w, 30);
    await w.loop('yes', 'm1', thread('LMold'));
    expect(w.store.get(w.userId)).toBeDefined();
  });

  it('DORMANT_GUARD: an inline "yes" to the fresh-start offer itself still starts fresh', async () => {
    const w = await transportWorld({ switches: ['DORMANT_GUARD'] });
    const st = w.s();
    st.lock = { ...(st.lock ?? {}), dormantSince: nowIso(w), freshStartAskedAt: nowIso(w) };
    w.store.put(st);
    stashSaid(w, DORMANT_FRESH_START_ASK, 'LMfresh');
    sec(w, 30);
    await w.loop('yes', 'm1', thread('LMfresh'));
    expect(w.store.get(w.userId)).toBeUndefined();
  });

  it('send money: an inline "yes" to an open set-up question never confirms the payment waiting for its YES', async () => {
    const w = await transportWorld({ keepQuestions: true, switches: ['SEND_MONEY_ENABLED'] });
    const st = w.s();
    const q = st.questions.find((x) => x.status === 'asked')!;
    q.askedAt = nowIso(w);
    w.store.put(st);
    stashSaid(w, q.prompt, 'LMq', { asks: { key: `q:${q.id}` } });
    sec(w, 20);
    const t2 = nowIso(w);
    const st2 = w.s();
    st2.flow = { type: 'send_money', awaiting: 'confirm', sealed: 'sealed-draft', at: t2 };
    w.store.put(st2);
    stashSaid(w, 'Send £200 to Sam? Reply yes to confirm.', 'LMsend', { asks: { key: 'flow:send_money', flowAt: t2 } });
    sec(w, 10);
    await w.loop('yes', 'm1', thread('LMq'));
    expect(w.s().flow).toMatchObject({ type: 'send_money', at: t2, sealed: 'sealed-draft', awaiting: 'confirm' });
    expect(w.s().sends ?? []).toHaveLength(0);
  });
});

describe('6. message_type on a LoopMessage message_inbound', () => {
  it('a reaction sent as message_inbound goes to the reaction path: recorded, no turn, nothing in the inbox', async () => {
    const ev = parseLoopWebhook({ event: 'message_inbound', message_type: 'reaction', contact: PHONE, reaction: 'like', text: 'Nice one.', message_id: 'mr1', thread: { initial_message_id: 'LMx' } });
    expect(ev.type).toBe('reaction');
    const w = await transportWorld();
    stashSaid(w, 'Nice one, that is £12 saved.', 'LMx');
    const inbox = w.s().inbox.length;
    const sends = w.imSent().length;
    await w.loopRaw({ event: 'message_inbound', message_type: 'reaction', contact: PHONE, reaction: 'love', text: 'Nice one, that is £12 saved.', message_id: 'mr2', webhook_id: 'wr2', thread: { initial_message_id: 'LMx' } });
    expect(w.s().inbox.length).toBe(inbox);
    expect(w.imSent().length).toBe(sends);
    expect(w.s().outbox.find((m) => m.id === 'out_LMx')?.reactions?.[0]?.reaction).toBe('love');
  });

  it('a reaction message_inbound with no reaction value is ignored, never read as a text', () => {
    expect(parseLoopWebhook({ event: 'message_inbound', message_type: 'reaction', contact: PHONE, text: 'Loved "Nice one"', message_id: 'mr3' }).type).toBe('ignore');
  });
});

describe('8. POST /api/sim/loopmessage', () => {
  const post = (w: World, payload: object) => w.app.inject({ method: 'POST', url: '/api/sim/loopmessage', headers: { ...ADMIN_HEADERS, 'content-type': 'application/json' }, payload });

  it('refuses while LoopMessage is set up on this server (its replies would go to real iMessage)', async () => {
    const w = await transportWorld({ simulator: true });
    const r = await post(w, { event: 'message_inbound', contact: PHONE, text: 'spent £4 on lunch', message_id: 's1' });
    expect(r.statusCode).toBe(409);
    expect(cash(w)).toBe(0);
    expect(w.calls).toHaveLength(0);
  });

  it('runs the rest of the entry check: waitlist holding mode keeps the brain out', async () => {
    const w = await transportWorld({ simulator: true, env: { LOOPMESSAGE_API_KEY: '', WAITLIST_MODE: '1' } });
    await post(w, { event: 'message_inbound', contact: PHONE, text: 'spent £4 on lunch', message_id: 's1' });
    expect(cash(w)).toBe(0);
  });
});
