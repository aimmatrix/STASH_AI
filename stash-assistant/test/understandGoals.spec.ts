// Owner phone test, 17 Nov 2026 (part A): goals by name everywhere. With "Italy holiday" and "Holiday", "cancel my Italy holiday goal"
// asked "Which goal?" forever and "put £20 into holiday" went into Italy holiday. One resolver (brain/goalResolve.ts), one numbered
// question kept for the next message only, a way out, and a yes first for anything only a loose name read.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { goalWords, readGoalPick, resolveGoal } from '../src/brain/goalResolve';
import { parseGoalCancel } from '../src/brain/goalCancel';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import type { Goal } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); });

const g = (id: string, name: string, target = 50000, saved = 5000): Goal => ({ id, name, target, saved, weeklyContribution: 1500, status: 'active', createdAt: '2026-11-01T00:00:00Z' });
const ITALY = g('i', 'Italy holiday', 120000, 20000);
const HOL = g('h', 'Holiday', 50000, 5000);
const SPAIN = g('s', 'Spain holiday', 80000, 1000);

async function seeded(goals?: Goal[]) {
  const w = await chat({ switches: [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'] });
  const st = w.s();
  seedTwoBanksAndGoals(st, w.clock.now());
  if (goals) st.goals = goals.map((x) => ({ ...x }));
  w.store.put(st);
  const say = async (t: string) => (await w.say(t)).join('\n');
  const active = () => w.s().goals.filter((x) => x.status === 'active').map((x) => x.name);
  return { ...w, say, active };
}

describe('resolveGoal: which goal a name means', () => {
  it('the whole name wins over a goal that contains it', () => {
    expect(resolveGoal([ITALY, HOL], 'holiday')).toMatchObject({ kind: 'one', goal: HOL, how: 'name' });
    expect(resolveGoal([ITALY, HOL], 'Holiday goal')).toMatchObject({ kind: 'one', goal: HOL });
    expect(resolveGoal([ITALY, HOL], 'the holiday one')).toMatchObject({ kind: 'one', goal: HOL });
    expect(resolveGoal([ITALY, HOL], 'Italy holiday')).toMatchObject({ kind: 'one', goal: ITALY, how: 'name' });
  });
  it('a word only one goal has picks it (part of the name: never acted on without a yes)', () => {
    expect(resolveGoal([ITALY, HOL], 'italy')).toMatchObject({ kind: 'one', goal: ITALY, how: 'part' });
    expect(resolveGoal([ITALY, HOL], 'the italy one')).toMatchObject({ kind: 'one', goal: ITALY });
  });
  it('a name inside what they typed: the longest whole name (extra words: loose)', () => {
    expect(resolveGoal([ITALY, HOL], 'my italy holiday trip')).toMatchObject({ kind: 'one', goal: ITALY, how: 'loose' });
  });
  it('a shared word or a near spelling is a LOOSE match (asked about before a change)', () => {
    expect(resolveGoal([ITALY, HOL], 'italy trip')).toMatchObject({ kind: 'one', goal: ITALY, how: 'loose' });
    expect(resolveGoal([ITALY, HOL], 'itlay')).toMatchObject({ kind: 'one', goal: ITALY, how: 'loose' });
  });
  it('truly ambiguous is many; nothing in common is none', () => {
    expect(resolveGoal([ITALY, SPAIN], 'holiday')).toMatchObject({ kind: 'many' });
    expect(resolveGoal([ITALY, HOL], 'car')).toEqual({ kind: 'none' });
    expect(resolveGoal([ITALY, HOL], undefined)).toMatchObject({ kind: 'many' });
    expect(resolveGoal([HOL], undefined)).toMatchObject({ kind: 'one', goal: HOL });
  });
  it('goalWords drops filler and plurals', () => {
    expect(goalWords('the Italy holidays one')).toEqual(['italy', 'holiday']);
  });
});

describe('readGoalPick: the reply to "Which goal…? 1 … 2 …"', () => {
  const offered = [ITALY, HOL];
  it.each([
    ['1', ITALY], ['2', HOL], ['number 2', HOL], ['the first', ITALY], ['the first one', ITALY], ['second one', HOL], ['last', HOL],
    ['italy', ITALY], ['Holiday', HOL], ['the £200 one', ITALY], ['the 500 one', HOL], ['italy holiday', ITALY],
  ])('"%s"', (text, want) => { expect(readGoalPick(text, offered)).toBe(want); });
  it.each(['never mind', 'neither', 'no', 'cancel', 'forget it'])('"%s" is the way out', (t) => { expect(readGoalPick(t, offered)).toBe('none'); });
  it.each(['what can I spend today', 'the £999 one', 'show me my accounts please'])('"%s" is not an answer', (t) => { expect(readGoalPick(t, offered)).toBeNull(); });
  it('"3" is a number not on the list', () => { expect(readGoalPick('3', offered)).toEqual({ outOfRange: 3 }); });
});

describe('parseGoalCancel: wider removal wording, never an ordinary sentence', () => {
  const names = ['Italy holiday', 'Holiday'];
  it.each([
    ['cancel the italy one', 'italy', false], ['scrap my italy one', 'italy', false], ['delete the holiday pot', 'holiday', false], ['get rid of the italy holiday goal', 'italy holiday', true],
    ['remove italy goal', 'italy', true], ['scrap holiday', 'holiday', false], ['cancel my italy holiday', 'italy holiday', false],
  ] as const)('"%s"', (t, name, explicit) => { expect(parseGoalCancel(t, names)).toEqual({ name, all: false, explicit }); });
  // (Review fix, 17 Nov 2026: without "goal", only cancel / delete / scrap make a command; "drop the kids" is ordinary English.)
  it.each(['cancel my netflix', 'stop the messages', 'drop it', 'remove the gym budget', 'cancel my subscription', 'end the call', 'italy was amazing', 'holiday vibes', 'drop the italy holiday'])(
    '"%s" is not a goal cancel', (t) => { expect(parseGoalCancel(t, names)).toBeNull(); },
  );
  it('"cancel the first one" is a place in a list, never a name', () => {
    expect(parseGoalCancel('cancel the first one', names)).toEqual({ all: false, place: 1 });
    expect(parseGoalCancel('cancel that one', names)).toBeNull();
  });
});

describe('the router: cancel and money in by name', () => {
  it('the owner\'s exchange: "cancel my Italy holiday goal" cancels Italy holiday only; "cancel my Holiday goal" Holiday only', async () => {
    const w = await seeded();
    expect(await w.say('cancel my Italy holiday goal')).toMatch(/^Okay, I've dropped Italy holiday\./);
    expect(w.active()).toEqual(['Holiday']);
    const v = await seeded();
    expect(await v.say('cancel my Holiday goal')).toMatch(/^Okay, I've dropped Holiday\./);
    expect(v.active()).toEqual(['Italy holiday']);
  });

  it('"put £20 into holiday" goes into Holiday, never Italy holiday; "the italy one" into Italy holiday', async () => {
    const w = await seeded();
    expect(await w.say('put £20 into holiday')).toMatch(/^Added £20 to Holiday\./);
    // (Review fix: "the italy one" is part of a name: asked first, then added.)
    expect(await w.say('put £20 in the italy one')).toBe('Add £20 to Italy holiday? Reply yes or no.');
    expect(await w.say('yes')).toMatch(/^Added £20 to Italy holiday\./);
    expect(w.s().goals.map((x) => [x.name, x.saved])).toEqual([['Italy holiday', 22000], ['Holiday', 7000]]);
  });

  it('a truly ambiguous name asks ONE numbered question, answered by a number; nothing changes before', async () => {
    const w = await seeded([ITALY, SPAIN]);
    const ask = await w.say('cancel my holiday goal');
    expect(ask).toBe('Which goal should I cancel?\n1 Italy holiday (£200 of £1,200)\n2 Spain holiday (£10 of £800)\nReply 1 or 2, or "never mind".');
    expect(ask).not.toMatch(/Say "/); // never a phrase to type
    expect(w.active()).toEqual(['Italy holiday', 'Spain holiday']);
    expect(await w.say('2')).toMatch(/^Okay, I've dropped Spain holiday\./);
    expect(w.active()).toEqual(['Italy holiday']);
    expect(w.s().goalAsk).toBeUndefined();
  });

  it('the question is answered by a name, an ordinal or a figure too', async () => {
    for (const [reply, gone] of [['spain', 'Spain holiday'], ['the first one', 'Italy holiday'], ['the £800 one', 'Spain holiday']] as const) {
      const w = await seeded([ITALY, SPAIN]);
      await w.say('delete my holiday goal');
      expect(await w.say(reply)).toMatch(new RegExp(`^Okay, I've dropped ${gone}\\.`));
    }
  });

  it('"never mind" is a way out: nothing changes', async () => {
    const w = await seeded([ITALY, SPAIN]);
    await w.say('cancel my holiday goal');
    expect(await w.say('never mind')).toMatch(/left your goals as they are|dropped that/i);
    expect(w.active()).toEqual(['Italy holiday', 'Spain holiday']);
  });

  it('it can never loop: any other reply is read as itself and the question is gone (a later "1" cancels nothing)', async () => {
    const w = await seeded([ITALY, SPAIN]);
    await w.say('cancel my holiday goal');
    expect(await w.say('what can I spend today')).toMatch(/to spend today/);
    expect(w.s().goalAsk).toBeUndefined();
    await w.say('1');
    expect(w.active()).toEqual(['Italy holiday', 'Spain holiday']);
  });

  it('a question older than the open-question window is not answered by a number', async () => {
    const w = await seeded([ITALY, SPAIN]);
    await w.say('cancel my holiday goal');
    w.clock.advanceMinutes(45);
    await w.say('1');
    expect(w.active()).toEqual(['Italy holiday', 'Spain holiday']);
  });

  it('money into one of several goals with none named asks which; the pick adds it', async () => {
    const w = await seeded();
    expect(await w.say('add £5 to my goal')).toMatch(/^Which goal should the £5 go into\?\n1 Italy holiday/);
    expect(await w.say('Holiday')).toMatch(/^Added £5 to Holiday\./);
  });

  it('a loose name ("itlay") asks yes or no before money goes in; a no changes nothing', async () => {
    const w = await seeded();
    expect(await w.say('put £20 into itlay')).toBe('Add £20 to Italy holiday? Reply yes or no.');
    expect(await w.say('no')).toMatch(/Italy holiday stays as it is/);
    expect(w.s().goals.find((x) => x.name === 'Italy holiday')!.saved).toBe(20000);
    await w.say('put £20 into itlay');
    expect(await w.say('yes')).toMatch(/^Added £20 to Italy holiday\./);
  });

  it('"cancel the first one" straight after the goals list: asked first, then done; with no list just sent, not read', async () => {
    const w = await seeded();
    expect(await w.say('show me my goals')).toMatch(/^Your goals:\n\n• Italy holiday/);
    expect(await w.say('cancel the first one')).toBe('Cancel your Italy holiday (£200 of £1,200) goal? Reply yes or no.');
    expect(w.active()).toEqual(['Italy holiday', 'Holiday']);
    expect(await w.say('yes')).toMatch(/^Okay, I've dropped Italy holiday\./);
    const v = await seeded();
    await v.say('cancel the first one');
    expect(v.active()).toEqual(['Italy holiday', 'Holiday']);
  });

  it('"undo" after a cancel by pick puts the goal back', async () => {
    const w = await seeded([ITALY, SPAIN]);
    await w.say('cancel my holiday goal');
    await w.say('1');
    expect(await w.say('undo')).toMatch(/Italy holiday is back/);
    expect(w.active()).toContain('Italy holiday');
  });
});
