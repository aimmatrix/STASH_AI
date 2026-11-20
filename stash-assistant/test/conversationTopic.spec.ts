// Run 10 task 28 (CONVO_TOPIC_ENABLED=1): a kept subject. The owner, 16 Nov 2026: "I say I want to go to Dubai, it asks me when, and it
// should remember I said Dubai; maybe a time frame of memory, or have it understand the previous texts."
// Every conversation here runs with no model or a fake model (never a live one). On the code before task 28 the first test fails:
// "about £1000" after the cost question got "Thanks. I haven't counted £1,000 as spending." (Dubai forgotten).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { handleInbound } from '../src/brain/router';
import { FakeLlm } from '../src/brain/llm';
import { buildChatContext, refresh } from '../src/brain/context';
import { buildReplySystemPrompt, SUBJECT_RULE, type AiChatContext } from '../src/brain/prompt';
import { guardReply } from '../src/brain/guard';
import {
  TOPIC_KEEP_MS, TOPIC_LIVE_MS, THREAD_WINDOW_MS, costRange, pointsAt, readOpening, whenAnswer, type ConversationTopic,
} from '../src/brain/topicTurn';
import * as topicCopy from '../src/copy/topic';
import type { ChatContext, Deps, OutboundMessage } from '../src/types';
import { DUBAI_CONVERSATIONS, runDubaiConversations } from '../scripts/eval-replies';

const START = '2026-11-09T10:00:00Z'; // a Monday
const AFFORD = /would leave you|would use up|more than the|already used/;
const minutes = (ms: number) => ms / 60_000;

async function world(llm: Deps['llm'] = null, ng = false) {
  const store = createStore();
  const clock = createClock(START);
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'skipped';
  if (ng) Object.assign(state.profile, { currency: 'NGN', country: 'NG' });
  const say = async (text: string): Promise<string> => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m: OutboundMessage) => m.text).join(' | ');
  const st = () => store.require(userId);
  const txns = () => st().txns.length;
  return { store, clock, deps, userId, say, st, txns };
}
type World = Awaited<ReturnType<typeof world>>;

/** A fake model that asks the owner's questions in turn, as the live model did on 16 Nov. */
function askingModel(lines: string[] = ['When are you thinking of going?', 'How much do you think it will cost?']) {
  let i = 0;
  return new FakeLlm({ classify: null, reply: () => lines[Math.min(i++, lines.length - 1)] });
}

/** Dubai, the when and the cost, with no model: the subject holds all three. */
async function dubai(w: World): Promise<void> {
  await w.say('I want to go to Dubai');
  await w.say('in March');
  await w.say('about £1000');
}

beforeEach(() => { vi.stubEnv('CONVO_TOPIC_ENABLED', '1'); vi.stubEnv('OPEN_CHAT_ENABLED', '1'); });
afterEach(() => { vi.unstubAllEnvs(); });

describe("28.1/28.2 the owner's Dubai case", () => {
  it('three hops with a model: Dubai is remembered, "about £1000" is the trip\'s cost (not "haven\'t counted"), nothing logged', async () => {
    const w = await world(askingModel());
    const before = w.txns();
    // (Intent push, 20 Nov 2026: a new subject is opened by code, never a model: it named another goal live.)
    expect(await w.say('I want to go to Dubai')).toBe(topicCopy.opening({ kind: 'trip', label: 'Dubai trip' }));
    await w.say('in March');
    const out = await w.say('about £1000');
    expect(out).not.toMatch(/haven't counted/);
    expect(out).toMatch(/Dubai trip/);
    expect(out).toContain('£1,000');
    expect(w.txns()).toBe(before);
  });

  it('three hops with no model: Stash asks when, then the cost, then answers over the weeks to March', async () => {
    const w = await world();
    const before = w.txns();
    expect(await w.say('I want to go to Dubai')).toBe(topicCopy.opening({ kind: 'trip', label: 'Dubai trip' }));
    expect(await w.say('in March')).toBe(topicCopy.ASK_COST);
    const out = await w.say('about £1000');
    expect(out).toMatch(/^A £1,000 Dubai trip in 16 weeks is about £63 a week, which would leave you \*£\d+\* a week to spend\. Want me to make it a savings goal\?$/);
    expect(w.txns()).toBe(before);
    expect(w.st().topic).toMatchObject({ label: 'Dubai trip', opening: 'I want to go to Dubai', costMinor: 100000, when: { text: 'in March', day: '2027-03-01', weeks: 16 } });
  });

  it('"in March" (only the when) after the model asked: Stash asks the cost itself, the model is not asked that turn', async () => {
    const llm = askingModel();
    const w = await world(llm);
    await w.say('I want to go to Dubai');
    const calls = llm.replyCalls.length;
    expect(await w.say('in March')).toBe(topicCopy.ASK_COST);
    expect(llm.replyCalls.length).toBe(calls);
  });

  it('"can I afford it" with the cost known is the deterministic answer (no model call)', async () => {
    const llm = askingModel();
    const w = await world(llm);
    await w.say('I want to go to Dubai');
    await w.say('in March');
    await w.say('about £1000');
    const calls = llm.replyCalls.length;
    expect(await w.say('can I afford it')).toMatch(/^A £1,000 Dubai trip in 16 weeks is about £63 a week/);
    expect(llm.replyCalls.length).toBe(calls);
  });

  it('"can I afford it" with no cost yet: Stash asks the cost', async () => {
    const w = await world();
    await w.say('I want to go to Dubai');
    await w.say('in March');
    expect(await w.say('can I afford it')).toBe(topicCopy.ASK_COST);
  });

  it('cost before when: the cost is the trip\'s (this week\'s answer), then "in March" spreads it', async () => {
    const w = await world();
    const before = w.txns();
    await w.say('I want to go to Dubai');
    const first = await w.say('about £1000');
    expect(first).not.toMatch(/haven't counted/);
    expect(first).toMatch(AFFORD);
    expect(await w.say('in March')).toMatch(/^A £1,000 Dubai trip in 16 weeks/);
    expect(w.txns()).toBe(before);
  });

  it('lower case and no "to": "im thinking of going dubai" opens the Dubai trip', async () => {
    const w = await world();
    expect(await w.say('im thinking of going dubai')).toBe(topicCopy.opening({ kind: 'trip', label: 'Dubai trip' }));
    expect(w.st().topic?.label).toBe('Dubai trip');
  });

  it('a correction updates the cost ("actually £1,200"); nothing is logged and the undo list is untouched', async () => {
    const w = await world();
    await dubai(w);
    const before = { txns: w.txns(), undo: (w.st().undo ?? []).length };
    expect(await w.say('actually £1,200')).toMatch(/^A £1,200 Dubai trip in 16 weeks is about £75 a week/);
    expect(w.txns()).toBe(before.txns);
    expect((w.st().undo ?? []).length).toBe(before.undo);
  });

  it('"June instead" moves the when and answers again', async () => {
    const w = await world();
    await dubai(w);
    expect(await w.say('June instead')).toMatch(/^A £1,000 Dubai trip in 29 weeks is about £35 a week/);
    expect(w.st().topic?.when?.day).toBe('2027-06-01');
  });

  it('28.4: "what about £800 instead" and "and if I went in June" update the slot and answer again', async () => {
    const w = await world();
    await dubai(w);
    expect(await w.say('what about £800 instead')).toMatch(/^An £800 Dubai trip in 16 weeks/);
    expect(await w.say('and if I went in June')).toMatch(/^An £800 Dubai trip in 29 weeks/);
  });

  it('a second subject replaces the first', async () => {
    const w = await world();
    await w.say('I want to go to Dubai');
    expect(await w.say('can I afford a new phone?')).toBe(topicCopy.ASK_COST);
    expect(w.st().topic?.label).toBe('new phone');
    const out = await w.say('£800');
    expect(out).toMatch(AFFORD);
    expect(out).not.toMatch(/Dubai/);
    expect(w.st().topic).toMatchObject({ label: 'new phone', costMinor: 80000 });
  });
});

describe('28.1 the time frame', () => {
  it('31 minutes later a bare "£1000" is not joined to the subject, and is not logged', async () => {
    const w = await world();
    await w.say('I want to go to Dubai');
    w.clock.advanceMinutes(minutes(TOPIC_LIVE_MS) + 1);
    const before = w.txns();
    const out = await w.say('£1000');
    expect(out).not.toMatch(/Dubai|would leave you|more than the/);
    expect(w.txns()).toBe(before);
    expect(w.st().topic?.costMinor).toBeUndefined();
  });

  it('2 hours later "can I afford the Dubai trip" picks it up (kept 24 hours)', async () => {
    const w = await world();
    await dubai(w);
    w.clock.advanceMinutes(120);
    expect(await w.say('can I afford the Dubai trip')).toMatch(/^A £1,000 Dubai trip in 16 weeks/);
  });

  it('2 hours later a bare "in June" that does not point at it is not joined', async () => {
    const w = await world();
    await w.say('I want to go to Dubai');
    w.clock.advanceMinutes(120);
    expect(await w.say('in June')).not.toBe(topicCopy.ASK_COST);
    expect(w.st().topic?.when).toBeUndefined();
  });

  it('25 hours later it is gone, and deleted from the state (not only ignored)', async () => {
    const w = await world();
    await dubai(w);
    w.clock.advanceMinutes(minutes(TOPIC_KEEP_MS) + 60);
    await w.say('what can I spend today');
    expect(w.st().topic).toBeUndefined();
    expect('topic' in JSON.parse(JSON.stringify(w.st()))).toBe(false);
    // Named again, it is a NEW subject: the old cost and time are gone, so Stash asks again.
    expect(await w.say('can I afford the Dubai trip')).toBe(topicCopy.ASK_COST);
    expect(w.st().topic?.costMinor).toBeUndefined();
  });

  it('25 hours later a refresh alone (the scheduler, the panel) deletes it', async () => {
    const w = await world();
    await w.say('I want to go to Dubai');
    w.clock.advanceMinutes(minutes(TOPIC_KEEP_MS) + 1);
    refresh(w.st(), w.clock.now());
    expect(w.st().topic).toBeUndefined();
  });
});

describe('28.1 things in the middle', () => {
  it('a spend log mid-subject is still logged, and the subject stays', async () => {
    const w = await world();
    await w.say('I want to go to Dubai');
    const before = w.txns();
    await w.say('I spent £20 on lunch');
    expect(w.txns()).toBe(before + 1);
    expect(await w.say('in March')).toBe(topicCopy.ASK_COST);
  });

  it('a waiting structured question takes the reply; the subject is not given the figure', async () => {
    const w = await world();
    await w.say('I want to go to Dubai');
    const q = w.st().questions[0];
    Object.assign(q, { status: 'asked', askedAt: w.clock.now().toISOString() });
    const out = await w.say('£650');
    expect(out).not.toMatch(/Dubai/);
    expect(w.st().topic?.costMinor).toBeUndefined();
  });

  it('a split mid-subject is answered as a split; the subject stays', async () => {
    vi.stubEnv('SPLIT_ENABLED', '1');
    const w = await world();
    await w.say('I want to go to Dubai');
    const out = await w.say('split £60 dinner with Jay');
    expect(out).toMatch(/Jay/);
    expect(out).not.toMatch(/Dubai/);
    expect(w.st().topic?.label).toBe('Dubai trip');
  });

  it('STOP mid-subject clears it; after START a bare "about £1000" is not joined', async () => {
    const w = await world();
    await w.say('I want to go to Dubai');
    await w.say('STOP');
    expect(w.st().topic).toBeUndefined();
    await w.say('START');
    const before = w.txns();
    expect(await w.say('about £1000')).not.toMatch(/Dubai/);
    expect(w.txns()).toBe(before);
  });

  it('a proactive daily message between two hops does not break the subject', async () => {
    const w = await world();
    await w.say('I want to go to Dubai');
    await w.deps.send(w.userId, 'daily_reminder', "Morning Sam. You've got £32 for today.");
    expect(await w.say('in March')).toBe(topicCopy.ASK_COST);
  });

  it('an unrelated question Stash asked since keeps its own answer ("How much is your rent?" -> "£650")', async () => {
    const w = await world();
    await w.say('I want to go to Dubai');
    await w.deps.send(w.userId, 'reply', 'How much is your rent?');
    expect(await w.say('£650')).toBe("Thanks. I haven't counted £650 as spending.");
    expect(w.st().topic?.costMinor).toBeUndefined();
  });

  it('"never mind" closes it', async () => {
    const w = await world();
    await w.say('I want to go to Dubai');
    await w.say('never mind');
    expect(w.st().topic).toBeUndefined();
  });

  it('"forget everything" clears it', async () => {
    const w = await world();
    await dubai(w);
    await w.say('forget everything');
    expect(w.st().topic).toBeUndefined();
  });
});

describe('28.2 readings that are not the price', () => {
  it('naira: "₦500,000" for a new phone is answered in naira', async () => {
    const w = await world(null, true);
    await w.say('Can I afford a new phone?');
    const out = await w.say('₦500,000');
    expect(out).toMatch(/₦/);
    expect(out).not.toMatch(/£/);
    expect(out).toMatch(AFFORD);
    expect(w.st().topic?.costMinor).toBe(50000000);
  });

  it('a range ("£800 or £1000") asks which, never adds them up; one figure then answers', async () => {
    const w = await world();
    await w.say('can I afford a new phone?');
    expect(await w.say('£800 or £1000')).toBe('Is it nearer £800 or £1,000?');
    expect(w.st().topic?.costMinor).toBeUndefined();
    expect(await w.say('£900')).toMatch(AFFORD);
    expect(w.st().topic?.costMinor).toBe(90000);
  });

  it('money they hold ("I\'ve got £1000 saved") is not the price', async () => {
    const w = await world();
    await w.say('I want to go to Dubai');
    await w.say('in March');
    const out = await w.say("I've got £1000 saved");
    expect(out).not.toMatch(AFFORD);
    expect(w.st().topic?.costMinor).toBeUndefined();
  });

  it('bank details in the reply never reach a model and are not a price', async () => {
    const llm = askingModel();
    const w = await world(llm);
    await w.say('I want to go to Dubai');
    const n = { reply: llm.replyCalls.length, classify: llm.classifyCalls.length };
    await w.say('sort code 12-34-56 account number 12345678');
    expect(llm.replyCalls.length).toBe(n.reply);
    expect(llm.classifyCalls.length).toBe(n.classify);
    expect(w.st().topic?.costMinor).toBeUndefined();
  });

  it('"£20 lunch" answering the WHEN question is not the trip\'s price', async () => {
    const w = await world();
    await w.say('I want to go to Dubai');
    expect(await w.say('£20 lunch')).not.toMatch(/Dubai/);
    expect(w.st().topic?.costMinor).toBeUndefined();
  });

  it('a reply that fills nothing, no model: one line that keeps the subject going, never "Did you mean"', async () => {
    const w = await world();
    await w.say('I want to go to Dubai');
    expect(await w.say('with my mates')).toBe(topicCopy.KEEP_GOING);
  });

  it('a reply that fills nothing, fake model: the model answers with the subject and the opening in its context', async () => {
    // (Conversation push: a reply word for word the same as Stash's last message is never sent, so the opener gets its own reply.)
    const llm = new FakeLlm({ classify: null, reply: (t: string) => (/not sure yet/.test(t) ? 'Sounds fun. Who are you going with?' : 'Dubai sounds great. What will it cost roughly?') });
    const w = await world(llm);
    await w.say('I want to go to Dubai');
    // Quality push (17 Nov 2026): a model reply's closing question goes as its own message (the owner's two-bubble example).
    expect(await w.say('not sure yet')).toBe('Sounds fun. | Who are you going with?');
    const ctx = llm.replyCalls.at(-1)!.ctx as AiChatContext;
    expect(ctx.ai?.subject).toMatchObject({ label: 'Dubai trip', opening: 'I want to go to Dubai' });
    expect(ctx.recent.map((r) => r.text)).toContain('I want to go to Dubai');
  });
});

describe('28.2 the goal offer (once; nothing saved without a yes)', () => {
  it('yes starts the goal flow with the label, cost and day; the goal is saved only on its own yes', async () => {
    const w = await world();
    await dubai(w);
    const goals = w.st().goals.length;
    await w.say('yes');
    expect(w.st().flow).toMatchObject({ type: 'goal', awaiting: 'confirm', draft: { name: 'Dubai trip', target: 100000, targetDate: '2027-03-01' } });
    expect(w.st().goals.length).toBe(goals);
    await w.say('yes');
    expect(w.st().goals.length).toBe(goals + 1);
  });

  it('no says one line and starts nothing', async () => {
    const w = await world();
    await dubai(w);
    expect(await w.say('no')).toBe(topicCopy.GOAL_DECLINED);
    expect(w.st().flow).toBeUndefined();
  });

  it('the offer is made once per subject', async () => {
    const w = await world();
    await dubai(w);
    expect(await w.say('actually £1,200')).not.toContain(topicCopy.GOAL_OFFER);
  });

  it('28.4: "how long would I need to save for it" starts the goal flow seeded from the subject (nothing saved)', async () => {
    const w = await world();
    await w.say('can I afford a new phone?');
    await w.say('£900');
    const goals = w.st().goals.length;
    await w.say('how long would I need to save for it');
    expect(w.st().flow).toMatchObject({ type: 'goal', draft: { name: 'new phone', target: 90000 } });
    expect(w.st().goals.length).toBe(goals);
  });
});

describe('28.1 nothing is stolen from what exists', () => {
  it('a goal with a figure still starts a goal', async () => {
    const w = await world();
    await w.say('save £500 for Dubai by March');
    expect(w.st().flow?.type).toBe('goal');
    expect(w.st().topic).toBeUndefined();
  });

  it('a find sentence never opens a subject', async () => {
    const w = await world();
    await w.say('I want to buy a new phone');
    await w.say('find me trainers under £80');
    expect(w.st().topic).toBeUndefined();
  });

  it('a plan with a day is still saved by memory, not a subject', async () => {
    const w = await world();
    await w.say('going out for drinks on friday');
    expect((w.st().memories ?? []).length).toBeGreaterThan(0);
    expect(w.st().topic).toBeUndefined();
  });

  it('a spend, money held, a bill or an amount never opens one', () => {
    for (const s of ['I spent £20 on a trip to Paris', "I've got £500 for Dubai", 'should I pay my rent', 'can I afford a £60 jacket', 'I want to save for Dubai']) {
      expect(readOpening(s, '2026-11-09'), s).toBeNull();
    }
    expect(readOpening('Is it a smart move for me to go to Dubai in 3 weeks', '2026-11-09')).toMatchObject({ kind: 'trip', label: 'Dubai trip', when: { weeks: 3 } });
    expect(readOpening('I want to go to New York', '2026-11-09')?.label).toBe('New York trip');
    expect(readOpening('should I go out tonight', '2026-11-09')).toBeNull();
    expect(readOpening('can I get a coffee', '2026-11-09')).toBeNull();
  });
});

describe('28.3 what the model is given', () => {
  async function ctxAfter(w: World, text: string, llm: FakeLlm): Promise<AiChatContext> {
    await w.say(text);
    return llm.replyCalls.at(-1)!.ctx as AiChatContext;
  }

  it('the subject block, its figures as amounts and its day; the system prompt gains one line', async () => {
    const llm = new FakeLlm({ classify: null, reply: null });
    const w = await world(llm);
    await dubai(w);
    const ctx = await ctxAfter(w, 'with my mates', llm);
    expect(ctx.ai?.subject).toMatchObject({ label: 'Dubai trip', when: 'in March', cost: '£1,000', perWeek: '£63 a week' });
    expect(ctx.allowedNumbers).toEqual(expect.arrayContaining(['£1,000', '£63']));
    expect(ctx.figureMeanings).toEqual(expect.arrayContaining(['£1,000 amount', '£63 amount']));
    expect(ctx.allowedDates).toEqual(expect.arrayContaining(['Mon 1 Mar', 'in March']));
    const prompt = buildReplySystemPrompt(ctx);
    expect(prompt).toContain(SUBJECT_RULE);
    expect(prompt).toContain('"subject":{"label":"Dubai trip"');
    // The cached prefix: everything before the subject line is the same as a prompt with no subject.
    const plain = buildReplySystemPrompt({ ...ctx, ai: { ...ctx.ai, subject: undefined } } as ChatContext);
    expect(prompt.startsWith(plain.slice(0, plain.indexOf('\n\nCONTEXT:')))).toBe(true);
  });

  it('the guard accepts the cost said as the trip\'s cost and rejects it said as money left', async () => {
    const llm = new FakeLlm({ classify: null, reply: null });
    const w = await world(llm);
    await dubai(w);
    const ctx = await ctxAfter(w, 'with my mates', llm);
    expect(guardReply('The £1,000 Dubai trip works out at £63 a week.', ctx).ok).toBe(true);
    expect(guardReply("You've got £1,000 left for it.", ctx).ok).toBe(false);
  });

  it('a refused model reply falls back to the subject line', async () => {
    const llm = new FakeLlm({ classify: null, reply: "You've got £1,000 left for Dubai." });
    const w = await world(llm);
    await dubai(w);
    expect(await w.say('with my mates')).toBe(topicCopy.costKnown({ label: 'Dubai trip' }));
  });

  // Quality push (17 Nov 2026): the chat from before THREAD_WINDOW_MS is no longer hidden (yesterday's chat is how a follow-up across
  // days works); it comes with when it was said. Proactive messages still only when among the last two; the opening still always there.
  it('thread: older chat kept with its day, proactive messages only when among the last two, the opening always', async () => {
    const llm = new FakeLlm({ classify: null, reply: null });
    const w = await world(llm);
    await w.say('yesterday chat that is now kept');
    w.clock.advanceMinutes(minutes(THREAD_WINDOW_MS) + 10);
    await w.deps.send(w.userId, 'daily_reminder', 'Morning Sam, the daily message.');
    await w.say('I want to go to Dubai');
    for (const s of ['one', 'two', 'three', 'four', 'five']) { w.clock.advanceMinutes(1); await w.say(`I spent £${s.length} on snack ${s}`); }
    const ctx = await ctxAfter(w, 'with my mates', llm);
    const texts = ctx.recent.map((r) => r.text);
    expect(texts).toContain('yesterday chat that is now kept');
    expect(ctx.recent.find((r) => r.text === 'yesterday chat that is now kept')?.when).toMatch(/^today \d\d:\d\d$/);
    expect(texts).not.toContain('Morning Sam, the daily message.');
    expect(texts.indexOf('I want to go to Dubai')).toBeLessThan(texts.indexOf('I spent £3 on snack one'));
    expect(texts.length).toBeLessThanOrEqual(30);
    expect(texts.at(-1)).toBe('with my mates');
  });

  it('a proactive message among the last two stays in the thread', async () => {
    const llm = new FakeLlm({ classify: null, reply: null });
    const w = await world(llm);
    await w.say('I want to go to Dubai');
    await w.deps.send(w.userId, 'daily_reminder', 'Morning Sam, the daily message.');
    const ctx = await ctxAfter(w, 'with my mates', llm);
    expect(ctx.recent.map((r) => r.text)).toContain('Morning Sam, the daily message.');
  });

  it('privacy: the subject goes through the same masking as the thread', async () => {
    const llm = new FakeLlm({ classify: null, reply: null });
    const w = await world(llm);
    await w.say('I want to go to Dubai, text me on 07700 900123');
    const ctx = await ctxAfter(w, 'with my mates', llm);
    expect(JSON.stringify(buildReplySystemPrompt(ctx))).not.toContain('900123');
  });
});

describe('28.4 spending follow-ups with the thread (open chat, fake model)', () => {
  it('"and yesterday?" after a spending answer reaches the model with the earlier question in the thread', async () => {
    const llm = new FakeLlm({ classify: null, reply: 'Yesterday you spent a little.' });
    const w = await world(llm);
    await w.say('what did I spend today');
    await w.say('and yesterday?');
    const recent = llm.replyCalls.at(-1)?.ctx.recent.map((r) => r.text) ?? [];
    expect(recent).toEqual(expect.arrayContaining(['what did I spend today', 'and yesterday?']));
  });

  it('"what about last week" after a spending answer is not taken by a kept subject', async () => {
    const llm = new FakeLlm({ classify: null, reply: 'Last week was quieter.' });
    const w = await world(llm);
    await w.say('I want to go to Dubai');
    await w.say('what did I spend today');
    const out = await w.say('what about last week');
    expect(out).not.toBe(topicCopy.ASK_COST);
    expect(out).not.toMatch(/Dubai trip in/);
  });
});

describe('pure readers', () => {
  it('whenAnswer counts calendar days across the October clock change (never milliseconds)', () => {
    expect(whenAnswer('in 2 weeks', '2026-10-20')).toEqual({ text: 'in 2 weeks', day: '2026-11-03', weeks: 2 });
    expect(whenAnswer('in March', '2026-10-20')).toMatchObject({ text: 'in March', day: '2027-03-01', weeks: 18 });
    expect(whenAnswer('this summer', '2026-11-09')).toEqual({ text: 'this summer' });
    expect(whenAnswer('next month', '2026-11-09')).toMatchObject({ weeks: 4, day: '2026-12-09' });
    expect(whenAnswer('I may go', '2026-11-09')).toBeNull();
    expect(whenAnswer('£1000', '2026-11-09')).toBeNull();
  });

  it('costRange and pointsAt', () => {
    expect(costRange('£800 or £1000')).toEqual({ low: 80000, high: 100000 });
    expect(costRange('in 2 to 3 weeks')).toBeNull();
    expect(costRange('in 10 to 12 weeks')).toBeNull();
    const t = { label: 'Dubai trip' } as ConversationTopic;
    expect(pointsAt('can I afford the Dubai trip', t, false)).toBe(true);
    expect(pointsAt('can I afford it', t, false)).toBe(true);
    expect(pointsAt('what about last week', t, false)).toBe(false);
    expect(pointsAt('what about June', t, true)).toBe(true);
  });
});

describe('review round 1: real spends, goals, splits and balance questions are never taken by a live subject', () => {
  /** Dubai and "in March": Stash has just asked the cost. */
  async function costAsked(w: World): Promise<void> {
    await w.say('I want to go to Dubai');
    expect(await w.say('in March')).toBe(topicCopy.ASK_COST);
  }

  for (const text of ['I spent £20 on lunch today', 'paid £40 for the deposit today', 'spent £20 on lunch this week', 'sorry I spent £20 on lunch today']) {
    it(`finding 1: "${text}" after the cost question logs exactly one spend`, async () => {
      const w = await world();
      await costAsked(w);
      const before = w.txns();
      expect(await w.say(text)).not.toBe(topicCopy.ASK_COST);
      expect(w.txns()).toBe(before + 1);
      expect(w.st().topic?.label).toBe('Dubai trip');
    });
  }

  it('finding 1: "I paid £400 for the Dubai flights today" after the WHEN question logs one spend', async () => {
    const w = await world();
    expect(await w.say('I want to go to Dubai')).toBe(topicCopy.opening({ kind: 'trip', label: 'Dubai trip' }));
    const before = w.txns();
    await w.say('I paid £400 for the Dubai flights today');
    expect(w.txns()).toBe(before + 1);
  });

  it('finding 1: "I spent £400 on Dubai flights today" after the afford answer and "no" logs one spend', async () => {
    const w = await world();
    await dubai(w);
    expect(await w.say('no')).toBe(topicCopy.GOAL_DECLINED);
    const before = w.txns();
    await w.say('I spent £400 on Dubai flights today');
    expect(w.txns()).toBe(before + 1);
  });

  it('finding 1: a pure correction still corrects the subject ("actually £1,200", "sorry, £900", "make that June")', async () => {
    const w = await world();
    await dubai(w);
    const before = w.txns();
    expect(await w.say('actually £1,200')).toMatch(/^A £1,200 Dubai trip/);
    expect(await w.say('sorry, £900')).toMatch(/^A £900 Dubai trip/);
    expect(await w.say('make that June')).toMatch(/^A £900 Dubai trip in 29 weeks/);
    expect(w.txns()).toBe(before);
  });

  it('finding 2: "save £500 for Dubai by March" after the opening starts the goal flow; the subject stays', async () => {
    const w = await world();
    await w.say('I want to go to Dubai');
    const out = await w.say('save £500 for Dubai by March');
    expect(out).not.toBe(topicCopy.ASK_COST);
    expect(w.st().flow?.type).toBe('goal');
    expect(w.st().topic?.label).toBe('Dubai trip');
  });

  it('finding 2: "split £60 dinner with Jay" after the cost question is offered as a split', async () => {
    vi.stubEnv('SPLIT_ENABLED', '1');
    const w = await world();
    await costAsked(w);
    const out = await w.say('split £60 dinner with Jay');
    expect(out).toMatch(/^Split £60 for dinner: £30 each/);
    expect(w.st().topic?.costMinor).toBeUndefined();
  });

  it('finding 2: "split £60 dinner with Jay tonight" after the cost question is answered exactly as with the switch off, never as the trip', async () => {
    // (With the switch off the split reader does not take "… tonight" and the rules log it: a split-parser gap outside task 28.)
    vi.unstubAllEnvs(); vi.stubEnv('SPLIT_ENABLED', '1');
    const off = await world();
    await off.deps.send(off.userId, 'reply', topicCopy.ASK_COST);
    const usual = await off.say('split £60 dinner with Jay tonight');
    vi.stubEnv('CONVO_TOPIC_ENABLED', '1'); vi.stubEnv('OPEN_CHAT_ENABLED', '1');
    const w = await world();
    await costAsked(w);
    const out = await w.say('split £60 dinner with Jay tonight');
    expect(out).toBe(usual);
    expect(out).not.toMatch(/Dubai/);
    expect(w.st().topic?.costMinor).toBeUndefined();
  });

  for (const text of ['what can I spend today', 'what can I spend tomorrow', 'how much have I spent this week']) {
    it(`finding 2: "${text}" after the cost question gets its usual answer`, async () => {
      vi.unstubAllEnvs();
      const off = await world();
      const usual = await off.say(text);
      vi.stubEnv('CONVO_TOPIC_ENABLED', '1'); vi.stubEnv('OPEN_CHAT_ENABLED', '1');
      const w = await world();
      await costAsked(w);
      expect(await w.say(text)).toBe(usual);
      expect(w.st().topic?.label).toBe('Dubai trip');
    });
  }
});

describe('review round 2: after Stash asks the cost, a reply with no spending word is never logged', () => {
  const replies: [string, number][] = [
    ['about £1000 for flights and hotel', 100000], ['£1k for me and my mates', 100000], ['£1000 for the hotel and flights', 100000],
    ['flights and hotel about £1000', 100000], ['£1000 for flights', 100000], ['£600 hotel', 60000], ['hotel £600', 60000],
  ];
  for (const [text, pence] of replies) {
    it(`no model: "${text}" is the Dubai trip's cost, nothing logged`, async () => {
      const w = await world();
      await w.say('I want to go to Dubai');
      expect(await w.say('in March')).toBe(topicCopy.ASK_COST);
      const before = w.txns();
      const out = await w.say(text);
      expect(out).toMatch(/Dubai trip in 16 weeks/);
      expect(out).not.toMatch(/Got it|haven't counted/);
      expect(w.txns()).toBe(before);
      expect(w.st().topic?.costMinor).toBe(pence);
    });
  }
  for (const text of ['about £1000 for flights and hotel', '£1k for me and my mates', '£1000 for flights', 'hotel £600']) {
    it(`fake model asking the cost: "${text}" is the trip's cost, nothing logged`, async () => {
      const w = await world(askingModel(['How much do you think it will cost?']));
      await w.say('I want to go to Dubai'); // (opened by code: the model is first asked at the next text)
      await w.say('with my mates'); // the model asks the cost
      const before = w.txns();
      const out = await w.say(text);
      expect(out).toMatch(AFFORD); // no time given yet: this week's answer, the cost kept on the Dubai trip
      expect(out).not.toMatch(/Got it|haven't counted/);
      expect(w.txns()).toBe(before);
      expect(w.st().topic).toMatchObject({ label: 'Dubai trip', costMinor: expect.any(Number) });
    });
  }
});

describe('28.5 the Dubai conversations in scripts/eval-replies.ts (offline, fake model; the live run is the orchestrator\'s)', () => {
  it('every conversation runs through the router and the three hops end on the trip\'s answer', async () => {
    const lines = await runDubaiConversations(askingModel());
    expect(lines.length).toBe(DUBAI_CONVERSATIONS.reduce((n, c) => n + c.turns.length, 0));
    expect(lines.find((l) => l.startsWith('dubai-three-hops > about £1000'))).toMatch(/Dubai trip in 15 weeks/);
    expect(lines.join('\n')).not.toMatch(/haven't counted|Did you mean/);
    expect(process.env.CONVO_TOPIC_ENABLED).toBe('1'); // the stub from beforeEach is put back
  });
});

describe('switch off: byte-identical', () => {
  it('unset (or not exactly "1"), the owner\'s case is answered exactly as before and no subject is saved', async () => {
    for (const value of [undefined, 'true']) {
      vi.unstubAllEnvs();
      if (value !== undefined) vi.stubEnv('CONVO_TOPIC_ENABLED', value);
      const w = await world();
      expect(await w.say('I want to go to Dubai')).toBe('I\'m not sure what you mean. Try "I spent £12 on lunch" or "what can I spend today".');
      await w.deps.send(w.userId, 'reply', 'How much do you think it will cost?');
      expect(await w.say('about £1000')).toBe("Thanks. I haven't counted £1,000 as spending.");
      expect(w.st().topic).toBeUndefined();
    }
  });
});
