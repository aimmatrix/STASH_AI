// Transport quality push, part D: replying to a specific message, both ways, and tapbacks. Through the real webhook routes.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loopReplyTo, parseLoopWebhook } from '../src/transport/loopmessage';
import { resolveReplyTo } from '../src/transport/replyTo';
import { INLINE_CLOSED_LINE, INLINE_NOT_CURRENT_LINE, closedInlineAnswer } from '../src/brain/inlineReply';
import { buildChatContext, refresh } from '../src/brain/context';
import { buildClassifySystemPrompt, buildReplySystemPrompt, classifyContextForPrompt, contextForPrompt } from '../src/brain/prompt';
import { REPLYING_TO_MAX_CHARS, REPLYING_TO_RULE } from '../src/transport/replyTo';
import { threadLength } from '../src/transport/outbox';
import { opsCounts } from '../src/opsCounters';
import { PHONE, transportWorld } from './support/transportWorld';
import type { ChatContext, LlmClient, OutboundMessage, UserState } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); });

type World = Awaited<ReturnType<typeof transportWorld>>;
const nowIso = (w: World) => w.clock.now().toISOString();
const sec = (w: World, n: number) => w.clock.set(new Date(w.clock.now().getTime() + n * 1000).toISOString());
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
const lastSent = (w: World) => String(w.imSent().at(-1)?.text ?? '');

describe('D1. inbound: the message replied to is read and linked', () => {
  it('LoopMessage shapes: thread.initial_message_id (documented), a direct reply_to_id (tolerated), odd keys (logged by key only)', () => {
    expect(loopReplyTo({ thread: { thread_id: 't1', initial_message_id: 'LM9' } })).toEqual({ replyTo: { providerId: 'LM9', exact: false, threadId: 't1' } });
    expect(loopReplyTo({ reply_to_id: 'LM8' })).toEqual({ replyTo: { providerId: 'LM8', exact: true } });
    expect(loopReplyTo({ thread: { thread_id: 't1', reply_to_id: 'LM7', initial_message_id: 'LM1' } })).toEqual({ replyTo: { providerId: 'LM7', exact: true, threadId: 't1' } });
    expect(loopReplyTo({ thread: { foo: 1, bar: 'x' } })).toEqual({ oddThreadKeys: ['foo', 'bar'] });
    expect(loopReplyTo({ thread: 'nonsense' })).toEqual({});
    const ev = parseLoopWebhook({ event: 'message_inbound', contact: PHONE, text: 'yes', message_id: 'm1', thread: { thread_id: 't', initial_message_id: 'LMq' } });
    expect(ev).toMatchObject({ type: 'inbound', messageId: 'm1', replyTo: { providerId: 'LMq', exact: false } });
    // A thread whose first message is this very message (it started the thread) is no reply.
    expect(parseLoopWebhook({ event: 'message_inbound', contact: PHONE, text: 'yes', message_id: 'm1', thread: { initial_message_id: 'm1' } })).not.toHaveProperty('replyTo');
  });

  it('iMessage: an inline reply to a Stash message is stored on the text as a link (who, which, when), and the brain is handed it', async () => {
    const w = await transportWorld();
    const said = stashSaid(w, 'Your rent goes out on Friday.', 'LMr1');
    sec(w, 30);
    await w.loop('is that the full amount?', 'm1', thread('LMr1'));
    expect(w.s().inbox.at(-1)).toMatchObject({ providerId: 'm1', replyTo: { from: 'stash', id: said.id, providerId: 'LMr1', at: said.at } });
  });

  it('WhatsApp: OriginalRepliedMessageSid links the reply, exact', async () => {
    const w = await transportWorld();
    const st = w.s();
    st.outbox.push({ id: 'out_wa', userId: w.userId, kind: 'reply', text: 'Bills this week: £40.', at: nowIso(w), inMark: threadLength(st).inbox, delivery: { channel: 'whatsapp', ok: true, providerId: 'SMstash1' } });
    w.store.put(st);
    await w.twilio('which ones?', 'SMin9', { OriginalRepliedMessageSid: 'SMstash1' });
    expect(w.s().inbox.at(-1)).toMatchObject({ providerId: 'SMin9', replyTo: { from: 'stash', id: 'out_wa', providerId: 'SMstash1' } });
  });

  it('a reply to a message no longer kept links nothing (and the text is read as usual)', async () => {
    const w = await transportWorld();
    await w.loop('how much can I spend today?', 'm1', thread('LMgone'));
    expect(w.s().inbox.at(-1)?.replyTo).toBeUndefined();
    expect(lastSent(w)).toMatch(/to spend today/);
  });

  it('a reply inside a thread Stash started on the person\'s own text is taken to be to Stash\'s latest answer there, marked inferred', () => {
    const state = {
      inbox: [{ id: 'in1', userId: 'u', text: 'how much today?', at: '2026-11-10T12:00:00.000Z', channel: 'imessage' as const, providerId: 'P1' }],
      outbox: [{ id: 'o1', userId: 'u', kind: 'reply' as const, text: '£38 today.', at: '2026-11-10T12:00:05.000Z', delivery: { channel: 'imessage' as const, ok: true, providerId: 'LMa', replyToId: 'P1' } }],
    };
    expect(resolveReplyTo(state, { providerId: 'P1', exact: false })).toEqual({ from: 'stash', id: 'o1', providerId: 'LMa', at: '2026-11-10T12:00:05.000Z', inferred: true });
    expect(resolveReplyTo(state, { providerId: 'P1', exact: true })).toMatchObject({ from: 'user', id: 'in1' });
  });
});

describe('D2. an inline reply to an open question answers THAT question (rules, no model)', () => {
  /** A set-up question asked just now, a newer "other" question since, and the thread marked as that turn's. */
  async function twoQuestions() {
    const w = await transportWorld({ keepQuestions: true });
    const st = w.s();
    const q = st.questions.find((x) => x.status === 'asked')!;
    q.askedAt = nowIso(w);
    const qMsg = st.outbox.find((m) => m.text.includes(q.prompt.slice(0, 30)))!;
    qMsg.delivery = { channel: 'imessage', ok: true, providerId: 'LMq1' };
    w.store.put(st);
    sec(w, 20);
    stashSaid(w, 'Good to know. How much did Bill pay you?', 'LMother');
    const st2 = w.s();
    st2.lastAsk = { by: 'other', mark: threadLength(st2), asked: [q.id] };
    w.store.put(st2);
    sec(w, 20);
    return { w, q };
  }

  it('without the inline reply, a bare "1" is held for the newer question (as today)', async () => {
    const { w, q } = await twoQuestions();
    await w.loop('1', 'm1');
    expect(w.s().questions.find((x) => x.id === q.id)?.status).toBe('asked');
  });

  it('with it, "1" answers the set-up question it was a reply to', async () => {
    const { w, q } = await twoQuestions();
    await w.loop('1', 'm1', thread('LMq1'));
    expect(w.s().questions.find((x) => x.id === q.id)?.status).toBe('answered');
  });

  it('the asking message of a turn is tagged with what it asked (the next set-up question)', async () => {
    const w = await transportWorld({ keepQuestions: true });
    const st = w.s();
    for (const x of st.questions) if (x.status === 'asked') x.askedAt = nowIso(w);
    w.store.put(st);
    await w.loop('1', 'm1');
    const next = w.s().questions.find((x) => x.status === 'asked');
    expect(next).toBeDefined();
    const tagged = w.s().outbox.filter((m) => m.asks);
    expect(tagged.at(-1)?.asks).toEqual({ key: `q:${next!.id}` });
  });

  it('a "yes" inline-replying to a send-money confirmation that was REPLACED never confirms the new one', async () => {
    const w = await transportWorld({ switches: ['SEND_MONEY_ENABLED'] });
    const t1 = nowIso(w);
    stashSaid(w, 'Send £20 to Jay? Reply yes to confirm.', 'LMsend1', { asks: { key: 'flow:send_money', flowAt: t1 } });
    sec(w, 30);
    const t2 = nowIso(w);
    const st = w.s();
    st.flow = { type: 'send_money', awaiting: 'confirm', sealed: 'sealed-draft-2', at: t2 };
    w.store.put(st);
    stashSaid(w, 'Send £200 to Sam? Reply yes to confirm.', 'LMsend2', { asks: { key: 'flow:send_money', flowAt: t2 } });
    sec(w, 10);
    await w.loop('yes', 'm1', thread('LMsend1'));
    expect(lastSent(w)).toBe(INLINE_CLOSED_LINE);
    expect(w.s().flow).toMatchObject({ type: 'send_money', at: t2, sealed: 'sealed-draft-2' });
    expect(w.s().sends ?? []).toHaveLength(0);
  });

  it('a "yes" inline-replying to a send-money confirmation that EXPIRED (the flow is gone) is not used', async () => {
    const w = await transportWorld({ switches: ['SEND_MONEY_ENABLED'] });
    stashSaid(w, 'Send £20 to Jay? Reply yes to confirm.', 'LMsend1', { asks: { key: 'flow:send_money', flowAt: nowIso(w) } });
    sec(w, 3600);
    await w.loop('yes', 'm1', thread('LMsend1'));
    expect(lastSent(w)).toBe(INLINE_CLOSED_LINE);
  });

  it('an inline answer to an older question while a newer flow waits is not used for that flow', async () => {
    const { w, q } = await twoQuestions();
    const st = w.s();
    st.flow = { type: 'shortfall', at: nowIso(w) };
    w.store.put(st);
    await w.loop('1', 'm1', thread('LMq1'));
    expect(lastSent(w)).toBe(INLINE_NOT_CURRENT_LINE);
    expect(w.s().flow?.type).toBe('shortfall');
    expect(w.s().questions.find((x) => x.id === q.id)?.status).toBe('asked');
  });

  it('words (not a bare answer) inline-replying to a closed question are read as usual', async () => {
    const w = await transportWorld();
    stashSaid(w, 'Send £20 to Jay? Reply yes to confirm.', 'LMsend1', { asks: { key: 'flow:send_money', flowAt: nowIso(w) } });
    await w.loop('how much can I spend today?', 'm1', thread('LMsend1'));
    expect(lastSent(w)).toMatch(/to spend today/);
  });

  it('an inferred reference (a thread whose first message was their own) is never used by a rule', () => {
    const state = {
      inbox: [{ id: 'in2', userId: 'u', text: 'yes', at: '2026-11-10T12:01:00.000Z', channel: 'imessage' as const, replyTo: { from: 'stash' as const, id: 'o1', inferred: true as const } }],
      outbox: [{ id: 'o1', userId: 'u', kind: 'reply' as const, text: 'Send £20?', at: '2026-11-10T12:00:00.000Z', asks: { key: 'flow:send_money', flowAt: 'x' } }],
      questions: [], flow: undefined,
    } as unknown as UserState;
    expect(closedInlineAnswer(state, 'yes')).toBeNull();
  });
});

describe('D3. the model is told what the message replies to (masked, capped)', () => {
  const SECRET = 'Pay A KHAN sort code 12-34-56 account 12345678, or email sam.khan@example.com. ';

  it('both model calls get replyingTo, masked like a turn and cut to a few hundred characters, with one line in each prompt', async () => {
    const seen: ChatContext[] = [];
    const llm: LlmClient = {
      classify: async (_t, ctx) => { seen.push(ctx); return null; },
      reply: async (_t, ctx) => { seen.push(ctx); return 'Happy to help with that.'; },
    };
    const w = await transportWorld({ llm, switches: ['OPEN_CHAT_ENABLED'] });
    stashSaid(w, `${SECRET}${'More words here. '.repeat(40)}`, 'LMlong');
    sec(w, 20);
    await w.loop('what did you mean by that one', 'm1', thread('LMlong'));
    const withIt = seen.filter((c) => c.replyingTo);
    expect(withIt.length).toBeGreaterThanOrEqual(1);
    for (const ctx of withIt) {
      expect(ctx.replyingTo?.from).toBe('stash');
      for (const p of [JSON.stringify(contextForPrompt(ctx)), JSON.stringify(classifyContextForPrompt(ctx))]) {
        const field = JSON.parse(p).replyingTo as { text: string };
        expect(field.text.length).toBeLessThanOrEqual(REPLYING_TO_MAX_CHARS);
        expect(field.text).not.toContain('12-34-56');
        expect(field.text).not.toContain('12345678');
        expect(field.text).not.toContain('sam.khan@example.com');
      }
      expect(buildReplySystemPrompt(ctx)).toContain(REPLYING_TO_RULE);
      expect(buildClassifySystemPrompt(ctx)).toContain(REPLYING_TO_RULE);
    }
  });

  it('no inline reply: no field and no extra line (the prompts are exactly as before)', async () => {
    const w = await transportWorld();
    await w.loop('how much can I spend today?', 'm1');
    const st = w.s();
    const ctx = buildChatContext(st, refresh(st, w.clock.now()));
    expect(ctx.replyingTo).toBeUndefined();
    expect(contextForPrompt(ctx)).not.toHaveProperty('replyingTo');
    expect(buildReplySystemPrompt(ctx)).not.toContain(REPLYING_TO_RULE);
    expect(buildClassifySystemPrompt(ctx)).not.toContain(REPLYING_TO_RULE);
  });

  it('private mode: a message from before it went on is never shown (replyingToFor with the private-mode start)', async () => {
    const { replyingToFor } = await import('../src/brain/replyingTo');
    const w = await transportWorld();
    stashSaid(w, 'Your balance is £1,234.', 'LMbal');
    sec(w, 60);
    await w.loop('ok thanks', 'm1', thread('LMbal'));
    const st = w.s();
    expect(replyingToFor(st)).toEqual({ from: 'stash', text: 'Your balance is £1,234.' });
    expect(replyingToFor(st, new Date(w.clock.now().getTime() - 30_000).toISOString())).toBeUndefined();
    // Retention blanked its words: nothing to show.
    st.outbox.find((m) => m.id === 'out_LMbal')!.text = '';
    expect(replyingToFor(st)).toBeUndefined();
  });
});

describe('D4. outbound: an answer to an older text goes as an inline reply to it (iMessage only)', () => {
  it('two quick questions: the first answer is attached to the first text; the second answer is a plain message', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const llm: LlmClient = { classify: async () => null, reply: async () => { await gate; return 'A car is a big one. What price are you thinking of?'; } };
    const w = await transportWorld({ llm, webhookWaitMs: 20, switches: ['OPEN_CHAT_ENABLED'] });
    await w.loop('what do you think about saving for a car', 'mA');
    await w.loop('how much can I spend today?', 'mB');
    release();
    // (The model's answer ends on a question in its own sentence, so it goes as two bubbles: both belong to the first text.)
    await vi.waitFor(() => expect(w.imSent().length).toBe(3));
    const [a, a2, b] = w.imSent();
    expect(a.text).toBe('A car is a big one.');
    expect(a.reply_to_id).toBe('mA');
    expect(a2.text).toBe('What price are you thinking of?');
    expect(a2.reply_to_id).toBe('mA');
    expect(b.reply_to_id).toBeUndefined();
    expect(w.s().outbox.find((m) => m.delivery?.replyToId === 'mA')).toBeDefined();
  });

  it('a normal single exchange stays a plain message; WhatsApp never carries a reply field; a proactive message never does', async () => {
    const w = await transportWorld();
    await w.loop('how much can I spend today?', 'm1');
    expect(w.imSent()[0]).not.toHaveProperty('reply_to_id');
    await Promise.all([w.twilio('spent £2 on gum', 'SMq1'), w.twilio('how much can I spend today?', 'SMq2')]);
    for (const b of w.waSent()) expect(Object.keys(b).some((k) => /reply/i.test(k))).toBe(false);
    await w.send(w.userId, 'daily_reminder', 'Morning! Here is your day.');
    expect(w.calls.filter((c) => c.body.reply_to_id !== undefined)).toHaveLength(0);
  });
});

describe('D5. a tapback on a Stash message is recorded, silently, and never read as an answer', () => {
  const reaction = (w: World, messageId: string | undefined, r: string, extra: Record<string, unknown> = {}) =>
    w.loopRaw({ event: 'message_reaction', contact: PHONE, reaction: r, ...(messageId ? { message_id: messageId } : {}), webhook_id: `wr-${r}-${messageId}-${Math.random()}`, ...extra });

  it('recorded on the message it was put on; no reply, nothing in the inbox; a removal takes it off', async () => {
    const w = await transportWorld();
    await w.loop('how much can I spend today?', 'm1');
    const out = w.s().outbox.at(-1)!;
    const pid = out.delivery!.providerId!;
    const sends = w.calls.length;
    const inbox = w.s().inbox.length;
    expect((await reaction(w, pid, 'like')).statusCode).toBe(200);
    expect(w.s().outbox.find((m) => m.id === out.id)?.reactions).toEqual([{ reaction: 'like', at: expect.any(String) }]);
    expect(w.calls.length).toBe(sends);
    expect(w.s().inbox.length).toBe(inbox);
    expect(opsCounts().tapbacksIn).toBe(1);
    await reaction(w, pid, '-like');
    expect(w.s().outbox.find((m) => m.id === out.id)?.reactions).toBeUndefined();
  });

  it('with no message id, the words in the webhook find the message; nothing found is only counted', async () => {
    const w = await transportWorld();
    stashSaid(w, 'Nice one, that is £12 saved.', 'LMx');
    await reaction(w, undefined, 'love', { text: 'Nice one, that is £12 saved.' });
    expect(w.s().outbox.find((m) => m.id === 'out_LMx')?.reactions?.[0]?.reaction).toBe('love');
    await reaction(w, 'LMnothing', 'like');
    expect(w.logs.some((l) => l.includes('tapback') && l.includes('no stored message matched'))).toBe(true);
  });

  it('a 👍 on an open yes/no question does NOT answer it (the decision: tapbacks are never consent)', async () => {
    const w = await transportWorld({ switches: ['SEND_MONEY_ENABLED'] });
    const st = w.s();
    st.flow = { type: 'shortfall', at: nowIso(w) };
    w.store.put(st);
    stashSaid(w, 'Move £20 from your holiday goal to cover it? Reply yes or no.', 'LMyn', { asks: { key: 'flow:shortfall', flowAt: st.flow.at } });
    const sends = w.calls.length;
    await reaction(w, 'LMyn', 'like');
    await reaction(w, 'LMyn', '👍');
    expect(w.s().flow?.type).toBe('shortfall');
    expect(w.calls.length).toBe(sends);
  });

  it('a stranger\'s tapback, or one from a stopped person, changes nothing', async () => {
    const w = await transportWorld();
    stashSaid(w, 'Hello.', 'LMh');
    const st = w.s();
    st.profile.stopped = true;
    w.store.put(st);
    await reaction(w, 'LMh', 'like');
    await w.loopRaw({ event: 'message_reaction', contact: '+447700900999', reaction: 'like', message_id: 'LMh', webhook_id: 'wr-s' });
    expect(w.s().outbox.find((m) => m.id === 'out_LMh')?.reactions).toBeUndefined();
  });
});
