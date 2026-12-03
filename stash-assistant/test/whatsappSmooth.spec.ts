// 3 Dec 2026 (owner: "the WhatsApp one seems dumb"): answers a tester-style walk-through got wrong on the live code, now by code.
// The link-step answers are in test/hardenR3C9.spec.ts. A model that would give a wrong figure (£999) is switched on to prove it is
// never asked.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { refresh } from '../src/brain/context';
import { kindPeriodReply } from '../src/brain/askAnswers';
import { moreAnswer } from '../src/brain/moreAnswers';
import { leftBeforePayReply } from '../src/brain/dataAnswers';
import { captureMemories } from '../src/brain/memory';
import { howToReply } from '../src/brain/howToTurn';
import { spendingQuery } from '../src/brain/spendingQueries';
import { aboutReply } from '../src/brain/aboutTurn';
import { improveAsk } from '../src/brain/worryTurn';
import { SEND_NOT_YET } from '../src/copy/sendMoney';
import { howToCopy } from '../src/copy/howTo';

afterEach(() => vi.unstubAllEnvs());
type MemoryItem = Parameters<typeof captureMemories>[0][number];

const WRONG = 'You spent £999 on that.';
const ALL = [...DEMO_SWITCHES, 'RUNWAY_ENABLED', 'CONVO_TOPIC_ENABLED', 'DATA_VIEW_ENABLED'];

async function world() {
  const llm = new FakeLlm({ classify: null, reply: WRONG, structured: null });
  const w = await chat({ persona: 'alex', switches: ALL, llm });
  const ask = async (text: string) => { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); return (await w.say(text)).join('\n//\n'); };
  const snap = () => refresh(w.s(), w.clock.now());
  return { ...w, ask, snap, llm };
}

describe('a habit asked with no period is a typical month, not this week', () => {
  it.each(['how much do i spend on food', 'how much do i spend on eating out', 'what do i usually spend on transport', 'How much do I spend on food?'])('"%s"', async (text) => {
    const w = await world();
    const reply = await w.ask(text);
    expect(reply).not.toContain('£999');
    expect(reply).toMatch(/^(?:About £[\d,]+ a month on [a-z ]+(?:, on average over the last \d months| \(last month\))\.|Nothing on [a-z ]+ in the last (?:month|\d months) that I can see\.)/);
    expect(reply).not.toMatch(/this week/);
  });
  it('two kinds get a line each', async () => {
    const w = await world();
    const reply = kindPeriodReply('how much do i spend on shopping and food', w.s(), w.snap())!.text.split('\n');
    expect(reply).toHaveLength(2);
    expect(reply[0]).toMatch(/ on shopping/);
    expect(reply[1]).toMatch(/ on food/);
  });
  it('a period that was named still wins, and subscriptions are never averaged here', async () => {
    const w = await world();
    expect(kindPeriodReply('how much did i spend on food last month', w.s(), w.snap())!.text).toMatch(/last month/);
    const subs = kindPeriodReply('how much do i spend on subscriptions', w.s(), w.snap());
    expect(subs?.text ?? '').not.toMatch(/a month on subscriptions/);
  });
});

describe('"what am I paying for every month" is the whole list of regular bills', () => {
  it.each(['what am i paying for every month', 'what comes out monthly', 'what goes out of my account each month', 'What else comes out every month?', 'what do i pay every month'])('"%s"', async (text) => {
    const w = await world();
    const whole = moreAnswer('what are my regular bills', w.s(), w.snap(), w.clock.now())!.text;
    expect(whole).toMatch(/^Your \d+ regular bills? comes? to about £/);
    expect(moreAnswer(text, w.s(), w.snap(), w.clock.now())?.text).toBe(whole);
    expect(await w.ask(text)).toBe(whole);
  });
  it.each(['what am i paying jay every month', 'what comes out', 'i pay 20 every month', 'what do i pay for netflix every month'])('"%s" is not that list', async (text) => {
    const w = await world();
    const whole = moreAnswer('what are my regular bills', w.s(), w.snap(), w.clock.now())!.text;
    expect(moreAnswer(text, w.s(), w.snap(), w.clock.now())?.text).not.toBe(whole);
  });
});

describe('"whats going out tomorrow" asks about payments, it is not a night out', () => {
  const today = '2026-12-03';
  const now = new Date('2026-12-03T21:40:00Z');
  it.each(['whats going out tomorrow', "what's going out tomorrow", 'what is going out friday', 'anything going out tomorrow', 'hows going out tomorrow looking'])('"%s" saves no plan', (text) => {
    const memories: MemoryItem[] = [];
    expect(captureMemories(memories, text, today, now).saved).toEqual([]);
    expect(memories).toEqual([]);
  });
  it.each(['im going out tomorrow', 'going out friday', "I'm going out tonight"])('"%s" is still their plan', (text) => {
    const memories: MemoryItem[] = [];
    expect(captureMemories(memories, text, today, now).saved.length).toBe(1);
  });
  it('the whole turn never says "Night out"', async () => {
    const w = await world();
    const reply = await w.ask('whats going out tomorrow');
    expect(reply).not.toMatch(/Night out|days out/);
  });
});

describe('"am I ok till payday" is what is left to spend before the next pay, by code', () => {
  it.each(['am i ok till payday', 'will i make it to payday', 'can i last until payday', 'will my money last till payday', 'do i have enough until payday', 'Am I ok till payday?'])('"%s"', async (text) => {
    const w = await world();
    const same = leftBeforePayReply('how much do i have left until payday', w.s(), w.snap());
    expect(same?.text).toMatch(/^About £[\d,]+ (?:left )?to spend before your next pay on /);
    expect(leftBeforePayReply(text, w.s(), w.snap())?.text).toBe(same!.text);
    const reply = await w.ask(text);
    expect(reply).not.toContain('£999');
    expect(reply).toMatch(/before your next pay on /);
  });
  it.each(['am i ok', 'i am ok till payday', 'will jay make it to payday', 'can i afford a £60 jacket before payday'])('"%s" is not that answer', async (text) => {
    const w = await world();
    expect(leftBeforePayReply(text, w.s(), w.snap())).toBeNull();
  });
});

describe('the beta and the free days are answered straight', () => {
  it('"how do i send money" says it is not ready while UK links only read, and how to when they can pay', async () => {
    const w = await world();
    vi.stubEnv('SEND_MONEY_ENABLED', '1');
    vi.stubEnv('BANK_PROVIDER_GB', 'fena');
    expect(howToReply(w.s(), 'how do i send money')).toBe(SEND_NOT_YET);
    expect(howToReply(w.s(), 'can i send money to a friend')).toBe(SEND_NOT_YET);
    vi.stubEnv('BANK_PROVIDER_GB', 'plaid');
    expect(howToReply(w.s(), 'how do i send money')).toBe(howToCopy.SEND);
  });
  it.each(['what happens after 30 days', 'What happens when the trial ends?', 'will i get charged after the trial', 'when do i have to pay', 'how long is the free trial', 'will you charge me'])('"%s" gets the price answer', async (text) => {
    const w = await world();
    const price = aboutReply(w.s(), 'how much does stash cost', w.clock.now());
    expect(price).toBeTruthy();
    expect(aboutReply(w.s(), text, w.clock.now())).toBe(price);
  });
  it.each(['what happens after i send it', 'when do i have to pay jay', 'what happens after 30 days of not paying rent'])('"%s" is not the price answer', async (text) => {
    const w = await world();
    expect(aboutReply(w.s(), text, w.clock.now())).toBeNull();
  });
  it('"how much should i be saving" gets the practical steps, and a laugh gets a smile, never the model', async () => {
    expect(improveAsk('how much should i be saving')).toBe(true);
    expect(improveAsk('how much should i save a month?')).toBe(true);
    expect(improveAsk('how much should i be saving for a car')).toBe(false);
    const w = await world();
    await w.ask('whats my balance');
    expect(await w.ask('haha')).toBe('😄');
    expect(await w.ask('😂')).toBe('😄');
  });
});

describe('"what was the biggest one" keeps the period just talked about', () => {
  it('after "last month" then "and the month before", it is the month before last', async () => {
    const w = await world();
    const last = await w.ask('what did i spend last month');
    expect(last).toMatch(/last month/);
    const before = await w.ask('and the month before');
    const month = /spent in (\w+)\./.exec(before.replace(/[*_]/g, ''))![1];
    const reply = await w.ask('what was the biggest one');
    expect(reply).not.toContain('£999');
    expect(reply).toMatch(new RegExp(`^Your biggest spend in ${month} was £`));
    expect(reply).not.toMatch(/last month/);
  });
  it('is answered before any model reads it (live, 3 Dec 2026: the model turned it back into "last month")', async () => {
    const w = await world();
    await w.ask('what did i spend last month');
    await w.ask('and the month before');
    const asked = w.llm.classifyCalls.length;
    const reply = await w.ask('what was the biggest one');
    expect(w.llm.classifyCalls.length).toBe(asked);
    expect(reply).toMatch(/^Your biggest spend in \w+ was £/);
  });
  it('straight after "last month" it is last month, and with no period asked before it is left alone', async () => {
    const w = await world();
    await w.ask('what did i spend last month');
    expect(await w.ask('which was the biggest')).toMatch(/^Your biggest spend last month/);
    const fresh = await world();
    expect(spendingQuery('what was the biggest one', fresh.snap(), fresh.s())).toBeNull();
  });
});

// Live on the owner's account, 3 Dec 2026: no regular pay (money from family), and "am i ok till payday" got "I can't work that one out
// right now" on WhatsApp and a model's guess on iMessage.
describe('a payday question with no payday known is still answered by code', () => {
  it('says no payday is seen yet and where this week stands, with no model call', async () => {
    const w = await world();
    const s = w.s();
    // (Money does come in, but nothing regular: one payment from a person.)
    const day = new Date(w.clock.now().getTime() - 10 * 86_400_000).toISOString().slice(0, 10);
    s.txns = [...s.txns.filter((t) => t.amount < 0), { id: 'in-1', date: day, amount: 12_000, description: 'From A Friend', counterparty: 'A Friend', type: 'transfer_in', account: 'a' } as never];
    const asked = w.llm.classifyCalls.length;
    const reply = (await w.ask('am i ok till payday')).replace(/[*_]/g, '');
    expect(reply).toMatch(/^I can't see a regular payday for you yet, so I can't count the days to it\.\n\n(?:You have £[\d,]+ left to spend this week|You're £[\d,]+ over this week's amount)\. Your bills are already set aside\.$/);
    expect(reply).not.toContain('£999');
    expect(w.llm.classifyCalls.length).toBe(asked);
    expect(w.llm.replyCalls.length).toBe(0);
  });
});
