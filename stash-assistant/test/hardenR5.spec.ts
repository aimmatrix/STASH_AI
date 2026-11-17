// Hardening round 5 (rig retest R4, exact texts): the last faults the third retest found. One describe per item.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';

afterEach(() => vi.unstubAllEnvs());

const SWITCHES = [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED', 'CONVO_TOPIC_ENABLED'];
const say = async (w: { say: (t: string) => Promise<string[]> }, text: string) => (await w.say(text)).join('\n');

/** The model as it answered on the rig: it offered a goal from the running one. It must never be asked. */
const rigModel = () => new FakeLlm({ classify: null, reply: 'Holiday goal by 1 Mar still needs £400. Want to set it up at £27 a week?', structured: null });

describe('R5 item 1 (GOAL-5): a goal target is only ever a figure typed for this goal', () => {
  it('"save for a holiday" then "March", with a £400 Holiday goal running, asks how much and never offers £400', async () => {
    const llm = rigModel();
    const w = await chat({ persona: 'alex', switches: SWITCHES, llm });
    await w.say('save £400 for a holiday by March');
    await w.say('1');
    expect(await say(w, 'save for a holiday')).toBe('Holiday, got it. How much do you want to save?');
    const out = await say(w, 'March');
    expect(out).toBe('Holiday by 1 Mar, got it. How much do you want to save?');
    expect(out).not.toMatch(/£400/);
    expect(llm.replyCalls).toHaveLength(0);
    expect(w.s().flow).toMatchObject({ type: 'goal', awaiting: 'target', draft: { name: 'Holiday', targetDate: '2027-03-01' } });
    expect((w.s().flow as { draft: { target?: number } }).draft.target).toBeUndefined();
    // The amount then goes straight to the read-back, with the date already said.
    expect(await say(w, '£300')).toMatch(/^Holiday: £300 by 1 Mar is/);
  });

  it('a date with no goal running is kept the same way; "in 3 months" too', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    await w.say('save for a car');
    expect(await say(w, 'in 3 months')).toMatch(/^Car by \d{1,2} [A-Z][a-z]{2}, got it\. How much do you want to save\?$/);
    expect((w.s().flow as { draft: { target?: number } }).draft.target).toBeUndefined();
  });
});

describe('R5 item 2 (SPEND-21): a cost weeks away keeps a clean label and says what is left now', () => {
  it('"can I afford a £1000 trip to Dubai in 3 weeks"', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    const out = await say(w, 'can I afford a £1000 trip to Dubai in 3 weeks');
    expect(out).toMatch(/^A £1,000 trip to Dubai in 3 weeks is about £334 a week, /);
    expect(out).not.toMatch(/ {2}|weeks in|dubai/);
    expect(out).toMatch(/You've got £\d[\d,]* left today and £\d[\d,]* this week\./);
  });

  it.each([
    ['can I afford a £1000 trip to Dubai in 3 weeks', 'trip to Dubai'],
    ['can I afford a £600 new laptop in 2 months', 'new laptop'],
    ['can I afford a £60 jacket', 'jacket'],
  ])('label of "%s" is "%s"', async (text, label) => {
    const { detectTopic } = await import('../src/brain/rules');
    expect(detectTopic(text)).toMatchObject({ kind: 'afford', label });
  });
});

describe('R5 item 3 (GOAL-9): buying wording is never a goal name; the draft waits', () => {
  const PHONE = 'Want to save for it? Say "save £300 for a phone".';

  it('rig sequence: a running Holiday goal, a Holiday draft at "How much?", then "buy a new phone" (the model said: a goal)', async () => {
    const llm = new FakeLlm({ classify: { intent: { type: 'set_goal', name: 'buy a new phone' }, confidence: 0.9, source: 'llm' }, reply: null, structured: null });
    const w = await chat({ persona: 'alex', switches: SWITCHES, llm });
    await w.say('save £400 for a holiday by March');
    await w.say('1');
    await w.say('save for a holiday');
    const out = await w.say('buy a new phone');
    expect(out.join('\n')).not.toMatch(/buy a new phone, got it|left the Holiday goal/);
    expect(out).toEqual([PHONE]);
    expect(w.s().flow).toMatchObject({ type: 'goal', awaiting: 'target', draft: { name: 'Holiday' } });
  });

  it('at "What\'s it for?", "buy a new phone" is not the name; the unnamed draft waits', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    expect(await say(w, 'new goal')).toBe("What's it for?");
    expect(await say(w, 'buy a new phone')).toBe(PHONE);
    expect(w.s().flow).toMatchObject({ type: 'goal', awaiting: 'name' });
    expect((w.s().flow as { draft: { name?: string } }).draft.name).toBeUndefined();
    expect(w.s().goals.some((g) => /phone/i.test(g.name))).toBe(false);
  });

  it('saving words still make it a goal: "save for a new phone"', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    expect(await say(w, 'save for a new phone')).toMatch(/phone, got it\. How much do you want to save\?$/i);
  });

  it.each([
    ['buy a new phone', { item: 'phone' }], ['get new trainers', { item: 'trainers' }], ["I'm looking for a laptop", { item: 'laptop' }],
    ['thinking of getting a bike', { item: 'bike' }], ['I need a new coat', { item: 'coat' }],
    ['save for a new phone', null], ['I want to save', null], ['I need a minute', null], ['I want to go to Dubai', null], ['can I buy a phone?', null],
    ['I bought a phone', null], ['find a cheap phone', null],
  ] as const)('buyingWish("%s")', async (text, want) => {
    const { buyingWish } = await import('../src/brain/rules');
    expect(buyingWish(text)).toEqual(want);
  });
});

describe('R5 item 4 (GOAL-10): a wish to buy gets the way to save for it', () => {
  it('"I want a new phone, around £600": nothing logged, no goal, the way forward in two short sentences', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    const txns = w.s().txns.length;
    expect(await w.say('I want a new phone, around £600')).toEqual(['Want to save for it? Say "save £600 for a phone".']);
    expect(w.s().txns).toHaveLength(txns);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().goals.some((g) => /phone/i.test(g.name))).toBe(false);
  });

  it('no amount: an example amount', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    expect(await say(w, 'I want a new phone')).toBe('Want to save for it? Say "save £300 for a phone".');
  });

  it('"yes" next starts that goal with the price said; "no" or anything else starts nothing', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    await w.say('I want a new phone, around £600');
    expect(await say(w, 'yes')).toBe('£600 for Phone, got it. By when? Reply with a month, like "March", or SKIP.');
    const v = await chat({ persona: 'alex', switches: SWITCHES });
    await v.say('I want a new phone, around £600');
    await v.say('no');
    expect(v.s().flow).toBeUndefined();
  });

  it('a Holiday draft waits: the wish is answered and the draft is kept as it was', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    await w.say('save for a holiday');
    expect(await w.say('I want a new phone, around £600')).toEqual(['Want to save for it? Say "save £600 for a phone".']);
    expect(w.s().flow).toMatchObject({ type: 'goal', awaiting: 'target', draft: { name: 'Holiday' } });
    expect((w.s().flow as { draft: { target?: number } }).draft.target).toBeUndefined();
  });
});
