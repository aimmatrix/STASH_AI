// Hardening round 5 (rig retest R4, exact texts): the last faults the third retest found. One describe per item.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { signUp } from './support/signUp';
import type { Deps } from '../src/types';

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

/** A person whose first set-up question was shown just now (as on the rig). alex: "What's the £650 to R JONES each month?". */
async function withSetup(persona: 'alex' | 'jay', first: string[] = []) {
  const { refresh } = await import('../src/brain/context');
  const { question } = await import('../src/copy/messages');
  const w = await chat({ persona, keepQuestions: true, switches: SWITCHES });
  for (const q of w.s().questions) if (q.status === 'asked') q.status = 'queued';
  for (const t of first) await w.say(t);
  const st = w.s();
  refresh(st, w.clock.now());
  const q = st.questions.find((x) => x.status === 'asked') ?? st.questions.find((x) => x.kind === 'variable_income' || /R JONES/.test(x.prompt))!;
  q.status = 'asked';
  q.askedAt = w.clock.now().toISOString();
  w.store.put(st);
  await w.deps.send(w.userId, 'question', question(q, 1, 2));
  const snapshot = () => ({ rules: JSON.stringify(w.s().rules), budget: w.s().plan!.budget, status: w.s().questions.find((x) => x.id === q.id)?.status });
  return { ...w, q, snapshot };
}

describe('R5 item 5 (MEM-2): a reply that asks a question never re-offers an older one; lastAsk is the question just seen', () => {
  it('rig: "forget everything" with a bill question open, then "yes", forgets (never answers the bill question)', async () => {
    const w = await withSetup('alex', ["I'm at uni"]);
    expect(w.q.prompt).toMatch(/£650 to R JONES/);
    const before = w.snapshot();
    const out = await w.say('forget everything');
    expect(out.join('\n')).not.toMatch(/Still open/);
    expect(out.at(-1)).toMatch(/Reply yes to forget all of it\.$/);
    expect(await say(w, 'yes')).toBe("Done, I've forgotten all of it.");
    expect(w.snapshot()).toEqual(before);
  });
});

describe('R5 item 5: general rule, with a set-up question open', () => {
  it.each([
    ['forget everything', /Reply yes to forget all of it\.$/],
    ['Bill paid me', /^How much did Bill pay you\?/],
    ['I split a pizza', /^How much was it, and who with\?/],
    ['I want a new phone', /^Want to save for it\?/],
    ['spent 12.505 on lunch', /^Did you mean £12\.51 on lunch\? Reply yes or no\.$/], // (Terra fix: "lunch 12" is logged at once now)
    ['save for a holiday', /How much do you want to save\?$/],
  ])('"%s": the reply asks, no "Still open" line follows, and lastAsk is that question', async (text, asked) => {
    const { asksSomething } = await import('../src/brain/setupAnswer');
    const { turnMark } = await import('../src/brain/lastThing');
    const w = await withSetup('alex', ["I'm at uni"]);
    const out = await w.say(text);
    expect(out.join('\n')).not.toMatch(/Still open/);
    expect(out.at(-1)).toMatch(asked);
    expect(asksSomething(out.at(-1)!)).toBe(true);
    const last = w.s().lastAsk!;
    expect(last.by).not.toBe(`q:${w.q.id}`);
    expect(last.mark).toEqual(turnMark(w.s()));
  });

  it('asksSomething: a reply asked for in words is a question; quoted examples are not', async () => {
    const { asksSomething } = await import('../src/brain/setupAnswer');
    expect(asksSomething('This will forget your 3 saved baskets (Tesco and Asda). Reply yes to forget all of it.')).toBe(true);
    expect(asksSomething('Got it, £12 on lunch. £14 left for today.')).toBe(false);
    expect(asksSomething('Done. Text "daily off" to stop them.')).toBe(false);
    expect(asksSomething('Say "what do I owe" to see your list.')).toBe(false);
  });
});

describe('R5 item 6 (OWE-4): cancelling a debt that is not there', () => {
  it('rig sequence: nothing owed to Jay, then a £20 debt, then cancel', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    expect(await say(w, 'cancel what I owe Jay')).toBe('You don\'t owe Jay anything that I know of. Say "what do I owe" to see your list.');
    expect(await say(w, 'I owe Jay £20')).toMatch(/^Got it: you owe Jay £20\./);
    await w.say('no rush');
    expect(await say(w, 'cancel what I owe Jay')).toBe("Done, I've taken the £20 you owe Jay off your list.");
    expect(await say(w, 'cancel what I owe Jay')).toBe('You don\'t owe Jay anything that I know of. Say "what do I owe" to see your list.');
  });
});

describe('R5 item 7 (food figure): a part-week target says so, with the full week beside it', () => {
  /** Joined on a Wednesday (a part week), as on the rig. */
  async function midWeek() {
    vi.unstubAllEnvs();
    for (const f of SWITCHES) vi.stubEnv(f, '1');
    const store = createStore();
    const clock = createClock('2026-11-11T09:00:00Z');
    const deps: Deps = { store, clock, llm: new FakeLlm({ classify: null, reply: null, structured: null }), send: createRecordingSender(store, clock), log: () => {} };
    const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'alex' as never, consent: true });
    const st = store.require(userId);
    for (const q of st.questions) q.status = 'answered';
    refresh(st, clock.now());
    store.put(st);
    return async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text).join('\n');
  }

  it('the accepted plan says £105 for food; "how\'s food" says the part week\'s £74 and the full week\'s £105 in one line', async () => {
    const ask = await midWeek();
    expect(await ask('build my budget from my spending')).toMatch(/^Food: £105$/m);
    await ask('yes');
    expect(await ask("how's food")).toBe('Food: £0 of £74 this week (a part week), £105 in a full week. £74 left this week.');
  });

  it('a full week is said as before', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    await w.say('build my budget from my spending');
    await w.say('yes');
    expect(await say(w, "how's food")).toMatch(/^Food: £0 of £\d+ this week, £\d+ left\.$/);
  });
});
