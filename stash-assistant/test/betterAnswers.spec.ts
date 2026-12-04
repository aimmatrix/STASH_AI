// Owner, 4 Dec 2026 ("fix it, let the experience be way better"): the answers the live check of 3 Dec left to a model or got wrong.
// Each is the code's own here: what is due on one day, what is due now, a hello that had the word "good" in it, and the three tips
// with no goal offered while goals cannot be started.
import { describe, expect, it } from 'vitest';
import { chat } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { buildReplySystemPrompt, GOAL_START_RULE, NO_GOALS_RULE } from '../src/brain/prompt';
import type { ChatContext } from '../src/types';

const SWITCHES = ['CORE_THREE_ENABLED', 'REQUESTS_ENABLED', 'OPEN_CHAT_ENABLED', 'DATA_VIEW_ENABLED', 'NOTIFY_PREFS_ENABLED', 'CONVO_MEMORY_ENABLED', 'CONVO_TOPIC_ENABLED', 'SAFE_TO_SPEND_ENABLED', 'BALANCE_ENABLED'];

async function world(switches = SWITCHES) {
  const llm = new FakeLlm({ classify: null, reply: 'MODEL-REPLY', structured: null });
  const w = await chat({ persona: 'sam', switches, llm });
  const ask = async (text: string) => (await w.say(text)).join('\n').replace(/[*_]/g, '');
  const models = () => llm.classifyCalls.length + llm.replyCalls.length;
  return { ...w, llm, ask, models };
}

describe('what is due on a day asked', () => {
  it.each(['whats going out tomorrow', "what's coming out tomorrow", 'any bills tomorrow', 'what bills are due tomorrow', 'any payments due tomorrow'])('"%s" is tomorrow\'s bills by code, with the next one named when there are none', async (text) => {
    const w = await world();
    const reply = await w.ask(text);
    expect(reply).toMatch(/^(?:Nothing due tomorrow that I can see\. Next up: .+ £[\d.,]+, \w{3} \d+ \w{3}\.|Due tomorrow:)/);
    expect(w.models()).toBe(0);
  });

  it('today and a named day are answered the same way', async () => {
    const w = await world();
    expect(await w.ask('whats coming out today')).toMatch(/^(?:Nothing due today that I can see\.|Due today:)/);
    expect(await w.ask('what goes out on friday')).toMatch(/^(?:Nothing due on Fri \d+ \w{3} that I can see\.|Due on Fri \d+ \w{3}:)/);
    expect(w.models()).toBe(0);
  });

  it('"going out tomorrow" as a plan is still a night out, never a bills answer', async () => {
    const w = await world();
    expect(await w.ask('im going out tomorrow')).not.toMatch(/Nothing due|Due tomorrow/);
  });
});

describe('what is due now', () => {
  it.each(['any payments due this week', 'what payments are due this week', 'what do i have to pay this week', 'any bills due', 'what do i need to pay'])('"%s" is this week\'s bills, never a spend list or "can\'t work that out"', async (text) => {
    const w = await world();
    const reply = await w.ask(text);
    expect(reply).toMatch(/^(?:Coming out this week:|Nothing (?:else )?(?:is )?(?:due|coming out))/);
    expect(reply).not.toMatch(/Nothing spent|can't work that one out/);
    expect(w.models()).toBe(0);
  });

  it('"what\'s coming out this week" reads as it always did', async () => {
    const w = await world();
    expect(await w.ask('whats coming out this week')).toMatch(/^Coming out this week:/);
  });
});

describe('money they owe people', () => {
  const OWE = [...SWITCHES, 'OWE_ENABLED'];

  it.each(['do i owe anyone', 'who do i owe', 'do i owe anyone money'])('"%s" from someone who never used the list: nobody, and how to say it, with no model', async (text) => {
    const w = await world(OWE);
    expect(await w.ask(text)).toBe('You don\'t owe anyone that I know of. When you do, tell me, like "I owe Jay £20", and I\'ll remind you to pay.');
    expect(w.models()).toBe(0);
  });

  it('"what do i owe" with no people named is still the bills answer for someone who never used the list', async () => {
    const w = await world(OWE);
    expect(await w.ask('what do i owe')).not.toMatch(/owe anyone/);
  });

  it('one person on their list: "do i owe jay" and "how much do i owe jay" are answered from the list', async () => {
    const w = await world(OWE);
    await w.ask('i owe jay £20');
    await w.ask('no rush');
    const before = w.models();
    expect(await w.ask('do i owe jay')).toMatch(/^You owe: Jay £20/);
    expect(await w.ask('how much do i owe jay')).toMatch(/^You owe: Jay £20/);
    expect(await w.ask('do i owe anyone')).toMatch(/^You owe: Jay £20/);
    expect(w.models()).toBe(before);
  });
});

describe('what a model is told about goals', () => {
  it('with the three core features and no goal of theirs, it is told never to mention goals; with a goal, or with goals on, it is not', async () => {
    const w = await world();
    await w.ask('what should i do');
    const ctx = w.llm.replyCalls[0]!.ctx;
    expect(ctx.goals).toEqual([]);
    const was = process.env.CORE_THREE_ENABLED;
    try {
      process.env.CORE_THREE_ENABLED = '1';
      expect(buildReplySystemPrompt(ctx)).toContain(NO_GOALS_RULE);
      expect(buildReplySystemPrompt({ ...ctx, goals: [{ name: 'Holiday', status: 'active', target: 50_000, saved: 0, weeklyContribution: 1_000 }] } as unknown as ChatContext)).not.toContain(NO_GOALS_RULE);
      // GOAL_PLAN_ENABLED=1 (with SAFE_TO_SPEND_ENABLED=1): a goal can be started, so the model is told how instead, and only with no goal of theirs.
      process.env.SAFE_TO_SPEND_ENABLED = '1';
      process.env.GOAL_PLAN_ENABLED = '1';
      expect(buildReplySystemPrompt(ctx)).toContain(GOAL_START_RULE);
      expect(buildReplySystemPrompt(ctx)).not.toContain(NO_GOALS_RULE);
      expect(buildReplySystemPrompt({ ...ctx, goals: [{ name: 'Holiday', status: 'active', target: 50_000, saved: 0, weeklyContribution: 1_000 }] } as unknown as ChatContext)).not.toContain(GOAL_START_RULE);
      delete process.env.SAFE_TO_SPEND_ENABLED;
      delete process.env.GOAL_PLAN_ENABLED;
      delete process.env.CORE_THREE_ENABLED;
      expect(buildReplySystemPrompt(ctx)).not.toContain(NO_GOALS_RULE);
      expect(buildReplySystemPrompt(ctx)).not.toContain(GOAL_START_RULE);
    } finally {
      if (was === undefined) delete process.env.CORE_THREE_ENABLED; else process.env.CORE_THREE_ENABLED = was;
    }
  });
});

describe('small things that read as a bot', () => {
  it('"good morning" is a hello, never "Any time"', async () => {
    for (const text of ['good morning', 'morning!', 'good evening']) {
      const w = await world();
      const reply = await w.ask(text);
      expect(reply, text).toMatch(/^Hi \w+/);
      expect(reply, text).not.toMatch(/Any time/);
    }
    const w = await world();
    expect(await w.ask('thanks')).toMatch(/^Any time/);
  });

  it('"good morning" straight after an answer that ended on an offer is still a hello, with no model (live, 4 Dec 2026)', async () => {
    const w = await world();
    expect(await w.ask('how can i save more')).toMatch(/Want to see where your money went this month\?$/);
    const before = w.models();
    expect(await w.ask('good morning')).toMatch(/^Hi \w+/);
    expect(await w.ask('how can i save more')).toMatch(/Want to see where your money went this month\?$/);
    expect(await w.ask('hi')).toMatch(/^Hi \w+/);
    expect(w.models()).toBe(before);
    // (A yes to the offer still runs it.)
    expect(await w.ask('how can i save more')).toMatch(/Want to see/);
    expect(await w.ask('yes')).toMatch(/^Where your money went this month/);
  });

  it('the tips never offer a goal while goals cannot be started (the three core features)', async () => {
    const w = await world();
    const reply = await w.ask('how can i save more');
    expect(reply).toMatch(/^Here's what I'd do:/);
    expect(reply).not.toMatch(/save for|trip or a new phone/);
    expect(reply).toContain('what are my subscriptions');
  });

  it('with goals on, the offer to start one is still there', async () => {
    const w = await world(SWITCHES.filter((s) => s !== 'CORE_THREE_ENABLED'));
    expect(await w.ask('how can i save more')).toMatch(/Pick one thing to save for/);
  });
});
