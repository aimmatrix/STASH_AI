// Hardening round 4, item 1 (rig retest R3, exact texts): ONE rule for every open flow. A text is an open flow's answer only when it
// plainly answers what that flow asked (brain/setupAnswer.ts plainAnswer); anything else is handled as itself and the flow waits (a goal
// is offered again in one line). A bare yes, no or number answers only Stash's most recent question.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { question } from '../src/copy/messages';
import { refresh } from '../src/brain/context';
import { bareReply, plainAnswer } from '../src/brain/setupAnswer';
import type { IsoDay } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

const SWITCHES = [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED', 'CONVO_TOPIC_ENABLED'];
const TODAY = '2026-11-10' as IsoDay;

/** A person whose first set-up question was shown just now (as on the rig). alex: "What's the £650 to R JONES each month?". */
async function withSetup(persona: 'alex' | 'jay') {
  const w = await chat({ persona, keepQuestions: true, switches: SWITCHES });
  const st = w.s();
  refresh(st, w.clock.now());
  const q = st.questions.find((x) => x.status === 'asked') ?? st.questions.find((x) => x.kind === 'variable_income')!;
  q.status = 'asked';
  q.askedAt = w.clock.now().toISOString();
  w.store.put(st);
  await w.deps.send(w.userId, 'question', question(q, 1, 2));
  const snapshot = () => ({ rules: JSON.stringify(w.s().rules), budget: w.s().plan!.budget, status: w.s().questions.find((x) => x.id === q.id)?.status });
  return { ...w, q, snapshot };
}

const say = async (w: { say: (t: string) => Promise<string[]> }, text: string) => (await w.say(text)).join('\n');

describe('R4 item 1: the goal being set up takes only a plain answer', () => {
  it('GOAL-9: "buy a new phone" at "How much do you want to save?" is not asked for an amount; the Holiday goal is offered again', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    await w.say('save for a holiday');
    const out = await w.say('buy a new phone');
    expect(out.join('\n')).not.toMatch(/I need an amount/);
    // (Round 5, rig R4-T1 GOAL-9: it is now answered as a wish, which asks its own question, so the draft waits without a second line.)
    expect(out.at(-1)).toBe('Want to save for it? Say "save £300 for a phone".');
    expect(w.s().flow).toMatchObject({ type: 'goal', awaiting: 'target', draft: { name: 'Holiday' } });
  });

  it('GOAL-10: "I want a new phone, around £600" never becomes the Holiday goal\'s £600', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    await w.say('save for a holiday');
    const out = await say(w, 'I want a new phone, around £600');
    expect(out).not.toMatch(/£600 for Holiday/);
    expect((w.s().flow as { draft?: { target?: number } } | undefined)?.draft?.target).toBeUndefined();
    // (Round 5, rig R4-T1 GOAL-10: the wish is now answered with "Want to save for it?", the newest question, so a bare amount answers
    // THAT question, as the round 4 bare-reply rule says; the Holiday draft is let go with its one line.)
    expect(await say(w, '£400')).toMatch(/^£400 for Phone, got it\. By when\?[\s\S]*I've left the Holiday goal for now/);
  });

  it('HELP-5: "info" at "By when?" gets the help list, not "I didn\'t catch a date"; the date question waits', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    await w.say('save £400 for a holiday');
    const out = await say(w, 'info');
    expect(out).not.toMatch(/I didn't catch a date/);
    expect(out).toMatch(/Still setting up the Holiday goal: by when\?/);
    expect(w.s().flow).toMatchObject({ type: 'goal', awaiting: 'date' });
    expect(await say(w, 'March')).toMatch(/£400 by 1 Mar/);
  });

  it('MEM-2: "forget everything" at "What\'s it for?" is never a goal named "Forget everything", and "yes" is never "I need an amount"', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    await w.say('I want to save');
    const out = await say(w, 'forget everything');
    expect(out).not.toMatch(/Forget everything, got it/);
    expect((w.s().flow as { draft?: { name?: string } } | undefined)?.draft?.name).toBeUndefined();
    expect(await say(w, 'yes')).not.toMatch(/I need an amount/);
  });

  it('MEM-3: the Dubai sequence never makes a goal called "Forget everything"', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    await w.say('I want to save');
    const all: string[] = [];
    for (const t of ['forget everything', 'I want to go to Dubai', 'March', '£1000', 'actually £1,200']) all.push(await say(w, t));
    expect(all.join('\n')).not.toMatch(/Forget everything/);
    expect(w.s().flow).toMatchObject({ type: 'goal', draft: { name: 'Dubai' } });
  });

  it('a bare amount at "What\'s it for?" is still the goal\'s (asked again), and "save £400 for a bike" still replaces an unnamed draft', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    await w.say('new goal');
    expect(await say(w, '£650')).toBe("What's it for?");
    expect(await say(w, 'save £400 for a bike')).toMatch(/^£400 for Bike, got it\. By when\?/);
  });
});

describe('R4 item 1: set-up (bill) questions', () => {
  it('OWE-4: "cancel what I owe Jay" never answers "What\'s the £650 to R JONES each month?"', async () => {
    const w = await withSetup('alex');
    expect(w.q.prompt).toMatch(/£650 to R JONES/);
    const before = w.snapshot();
    const out = await say(w, 'cancel what I owe Jay');
    expect(out).not.toMatch(/£650 aside for R JONES/);
    expect(w.snapshot()).toEqual(before);
  });

  it('SPLIT-10: "I split a pizza" and "we split the bill" ask how much and who with; the set-up question keeps its answer open', async () => {
    const w = await withSetup('jay');
    const before = w.snapshot();
    const txns = w.s().txns.length;
    expect(await say(w, 'I split a pizza')).toBe('How much was it, and who with? Say "split £24 pizza with Jay".');
    expect(await say(w, 'we split the bill')).toBe('How much was it, and who with? Say "split £24 pizza with Jay".');
    expect(w.snapshot()).toEqual(before);
    expect(w.s().txns).toHaveLength(txns);
  });

  it('EDGE-26: a bare "no" after "How much did Bill pay you?" never answers the older set-up question', async () => {
    const w = await withSetup('alex');
    const before = w.snapshot();
    expect(await say(w, 'Bill paid me')).toBe('How much did Bill pay you? Say "Bill paid me back £10".');
    const out = await say(w, 'no');
    expect(out).not.toMatch(/ask that another way|One by one|aside for R JONES/);
    expect(w.snapshot()).toEqual(before);
    // The set-up question's own bare answer still reaches it once it is the newest question again.
    expect(await say(w, 'what can I spend today')).toMatch(/to spend today/);
  });

  it('EDGE-26: "cancel" after "How much did Bill pay you?" drops that question; it is never about a subscription', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    await w.say('Bill paid me');
    expect(await say(w, 'cancel')).toBe('Okay, dropped that.');
  });

  it('a bare "1" right after the set-up question is still its answer', async () => {
    const w = await withSetup('alex');
    await w.say('spent £4 on coffee');
    expect(await say(w, '1')).toMatch(/^Got it, I'll keep setting £650 aside for R JONES/);
  });
});

describe('R4 item 1: yes-or-no flows (a split read-back) and owe questions', () => {
  it('"cancel what I owe Jay" while a split read-back waits is never read as cancelling the split', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    await w.say('I owe Jay £20');
    await w.say('no rush');
    expect(await say(w, 'split £60 dinner with Jay and Priya')).toMatch(/Shall I save it\?/);
    const out = await say(w, 'cancel what I owe Jay');
    expect(out).not.toMatch(/I haven't split it/);
    expect(out).toMatch(/Jay/);
    expect((w.s().owes ?? []).filter((o) => o.status === 'open')).toEqual([]);
  });

  it('a split read-back still takes its yes', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    await w.say('split £60 dinner with Jay and Priya');
    expect(await say(w, 'yes')).toMatch(/Split saved/);
  });

  it('"When does Jay need it?" takes "no rush"; a split said instead is handled as a split and never sets the day', async () => {
    const w = await chat({ persona: 'alex', switches: SWITCHES });
    expect(await say(w, 'I owe Jay £20')).toMatch(/When does Jay need it/);
    expect(await say(w, 'split £60 dinner with Jay and Priya')).toMatch(/Split £60 for dinner/);
    expect(w.s().owes?.[0].need).toBeUndefined();
  });
});

describe('R4 item 1: plainAnswer, per flow kind', () => {
  const goal = (awaiting: 'name' | 'target' | 'date' | 'confirm') => ({ kind: 'goal' as const, awaiting });
  it.each([
    ['a new phone', 'name', true], ['Dubai trip', 'name', true], ['forget everything', 'name', false], ['info', 'name', false], ['yes', 'name', false],
    ['£600', 'target', true], ['about 600', 'target', true], ['buy a new phone', 'target', false], ['I want a new phone, around £600', 'target', false],
    // (Round 5, rig R4-T1 GOAL-5: a date said at "How much?" is now the goal's own: kept as its date, and the amount asked again.)
    ['March', 'target', true],
    ['March', 'date', true], ['in 3 months', 'date', true], ['skip', 'date', true], ['info', 'date', false], ['buy a new phone', 'date', false],
    ['1', 'confirm', true], ['3', 'confirm', true], ['make it smaller', 'confirm', true], ['I spent £5 on lunch', 'confirm', false],
  ] as const)('goal: "%s" at %s → %s', (text, awaiting, want) => {
    expect(plainAnswer(text, goal(awaiting), TODAY)).toBe(want);
  });

  it.each([
    ['yes', true], ['no thanks', true], ['2', true], ['cancel', true], ['cancel what I owe Jay', false], ['spent £4 on coffee', false], ['split this with Jay', false], ['5', false],
  ] as const)('yes or no (2 options): "%s" → %s', (text, want) => {
    expect(plainAnswer(text, { kind: 'yes_no', options: 2 }, TODAY)).toBe(want);
  });

  it.each([['no rush', true], ['today', true], ['by Friday', true], ['split £60 with Jay', false], ['cancel what I owe Jay', false]] as const)('owe "when": "%s" → %s', (text, want) => {
    expect(plainAnswer(text, { kind: 'owe_when' }, TODAY)).toBe(want);
  });

  it.each([['yes', true], ['no', true], ['2', true], ['£40', true], ['cancel', false], ['no rush', false], ['yes and I spent 5 on coffee', false]] as const)('bare reply: "%s" → %s', (text, want) => {
    expect(bareReply(text)).toBe(want);
  });
});
