// Owner phone test, 17 Nov 2026 (parts D, E, F): wider everyday rules that work with no model, and no more wrong dead ends: "Good
// question. Here's what I know: <this week>" is never the reply to something Stash did not understand.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { FakeLlm } from '../src/brain/llm';
import { goalsListAsk, normaliseText, parseRules } from '../src/brain/rules';
import { deflection } from '../src/brain/deflect';
import { readPlanSentence } from '../src/brain/planTurn';
import * as copy from '../src/copy/messages';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';

afterEach(() => { vi.unstubAllEnvs(); });

async function seeded(o: { llm?: FakeLlm | null; switches?: string[] } = {}) {
  const w = await chat({ switches: o.switches ?? [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'], llm: o.llm === undefined ? null : o.llm });
  const st = w.s();
  seedTwoBanksAndGoals(st, w.clock.now());
  w.store.put(st);
  const say = async (t: string) => (await w.say(t)).join('\n');
  return { ...w, say };
}

describe('goals list, in everyday words, with no model', () => {
  it.each([
    'What goals do I have currently', 'do i have any goals', 'my goals atm', 'what are my goals atm', 'whats my goals looking like',
    'how are my savings goals doing rn', 'remind me what im saving for', 'what am i saving up for', 'goals?', 'list my goals pls',
    'wat goals hav i got', 'how close am i to my goals', 'which goals have i got', 'can i see my goals',
  ])('"%s"', async (t) => {
    const w = await seeded();
    expect(await w.say(t)).toMatch(/^Your goals:\n\n• Italy holiday: £200 of £1,200 saved/);
  });

  it.each(['my goal this year is to run a marathon', 'goals are hard to stick to lol', 'what are your goals in life', 'do you have goals', 'what goals should i set', 'football goals last night', 'set a new goal'])(
    '"%s" is not the goals list', (t) => {
      expect(goalsListAsk(normaliseText(t))).toBe(false);
      expect(parseRules(t, { today: '2026-11-10' }).intent.type).not.toBe('goals_list');
    },
  );
});

describe('other everyday wording', () => {
  it('"does anyone owe me", "who owes me what", "how much am I owed" are the owed list', async () => {
    const w = await seeded();
    for (const t of ['does anyone owe me', 'anyone owe me money', 'who owes me what', 'how much am i owed']) expect(await w.say(t)).toMatch(/owes you|Nobody owes/);
  });
  it('"what else can u help with" is help; "what\'s my week looking like" is the week', () => {
    expect(parseRules('what else can u help with', { today: '2026-11-10' }).intent.type).toBe('help');
    expect(parseRules('how can you help me', { today: '2026-11-10' }).intent.type).toBe('help');
    expect(parseRules("what's my week looking like?", { today: '2026-11-10' }).intent.type).toBe('week_status');
  });
  it('"what did I spend on food" and "food spending" are the category question', () => {
    expect(readPlanSentence('what did i spend on food')).toMatchObject({ kind: 'status', category: 'Food' });
    expect(readPlanSentence('food spending this week?')).toMatchObject({ kind: 'status', category: 'Food' });
    expect(readPlanSentence('food spending is crazy')).toBeNull();
  });
  it('"remind me what I\'m saving for" is not a reminder request; "remind me to pay rent" still is', () => {
    expect(deflection("remind me what i'm saving for")).toBeNull();
    expect(deflection('remind me to pay rent on friday')).not.toBeNull();
  });
});

describe('no wrong dead ends', () => {
  it('a question about something else, model refused: never "Good question. Here\'s what I know"', async () => {
    const w = await seeded({ llm: new FakeLlm({ classify: null, reply: null }) });
    const out = await w.say('what is the meaning of life?');
    expect(out).not.toMatch(/Good question|Here's what I know/);
    expect(out).toMatch(/not sure what you mean/);
  });

  it('with no model, words that point at something Stash can show get a numbered "Did you mean…?" answerable by number', async () => {
    const w = await seeded();
    const ask = await w.say('my accounts thing');
    expect(ask).toBe('Did you mean one of these?\n1 See your accounts and balances\n2 Neither');
    expect(await w.say('1')).toMatch(/^Your accounts:/);
  });

  it('a spending question with no answer gets the week said plainly as not exact', async () => {
    const w = await seeded({ llm: new FakeLlm({ classify: null, reply: null }) });
    expect(await w.say('is it normal to want a takeaway tonight?')).toMatch(/^I can't answer that exactly, but here's your week: /);
  });

  it('"Show me my accounts" for a person with no bank is never "I only help with money"', async () => {
    const w = await chat({ switches: DEMO_SWITCHES, llm: new FakeLlm({ classify: null, reply: 'Some text with an unsafe link http://x.example' }) });
    const out = (await w.say('Show me my accounts')).join('\n');
    expect(out).not.toMatch(/I only help with money/);
    expect(out).toMatch(/linked a bank|add a bank/);
  });

  it('a statement that is not a question gets no menu of weak guesses ("I worked 20 hours last week")', async () => {
    const w = await seeded();
    expect(await w.say('I worked 20 hours last week')).not.toMatch(/Did you mean/);
  });
});

describe('small things (F)', () => {
  it('the greeting uses the first name', () => {
    expect(copy.smalltalk({ name: 'Alex Carter' })).toMatch(/^Hi Alex 😊/);
    expect(copy.smalltalk({ name: '' })).toMatch(/^Hi there 😊/);
  });
});
