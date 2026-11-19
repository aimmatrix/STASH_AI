// Hardening C13 (live 8.3, rig T1 GOAL-12): goals are cancelled and deleted by rule, the plan is rebuilt, and undo puts them back.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseGoalCancel } from '../src/brain/goalCancel';
import { chat } from './support/chat';

afterEach(() => vi.unstubAllEnvs());

async function withHoliday() {
  const w = await chat();
  await w.say('save £400 for a holiday by March');
  await w.say('1');
  expect(w.s().goals.map((g) => g.name)).toEqual(['Holiday']);
  return w;
}

describe('C13: cancel and delete by rule', () => {
  it.each(['cancel my holiday goal', 'delete my goal', 'remove the holiday goal', 'stop saving for the holiday', 'Cancel my Holiday goal please'])('"%s"', async (text) => {
    const w = await withHoliday();
    const before = w.s().plan!.budget;
    const out = await w.say(text);
    expect(w.s().goals).toEqual([]);
    expect(out.join('\n')).toMatch(/dropped Holiday\. Your weekly amount is back to \*£230\*/);
    expect(w.s().plan!.budget).toBeGreaterThan(before); // the plan is rebuilt at once
    expect(await w.say('what are my goals')).toEqual([expect.stringMatching(/^No goals yet/)]);
  });
  it('undo brings it back', async () => {
    const w = await withHoliday();
    await w.say('cancel my holiday goal');
    expect(await w.say('undo')).toEqual(['Holiday is back, as it was.']);
    expect(w.s().goals.map((g) => g.name)).toEqual(['Holiday']);
  });
  it('several goals and none named: asks which, changes nothing', async () => {
    const w = await withHoliday();
    await w.say('save £300 for a bike by June');
    await w.say('1');
    expect((await w.say('delete my goal')).join('')).toMatch(/^Which goal should I cancel\?/); // (17 Nov: numbered, answerable)
    expect(w.s().goals).toHaveLength(2);
    await w.say('cancel my bike goal');
    expect(w.s().goals.map((g) => g.name)).toEqual(['Holiday']);
  });
  it('a goal not there', async () => {
    const w = await withHoliday();
    expect((await w.say('cancel my car goal')).join('')).toMatch(/^I can't find that goal\. You've got Holiday\./);
    expect(w.s().goals).toHaveLength(1);
  });
  it('the goal being set up is dropped when named', async () => {
    const w = await withHoliday();
    await w.say('save £5000 for a car');
    expect(await w.say('cancel my car goal')).toEqual(["Okay, I've dropped Car."]);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().goals.map((g) => g.name)).toEqual(['Holiday']);
  });
  it('live 8.3: "cancel my Holiday goal" at the car date question cancels Holiday, not "I didn\'t catch a date"', async () => {
    const w = await withHoliday();
    await w.say('save £5000 for a car');
    const out = (await w.say('cancel my Holiday goal')).join('\n');
    expect(out).not.toMatch(/didn't catch a date/);
    expect(w.s().goals).toEqual([]);
  });
  it('parse', () => {
    // (Review fix, 17 Nov 2026: each says whether it is plainly a goal cancel; these all are.)
    expect(parseGoalCancel('cancel my holiday goal')).toEqual({ name: 'holiday', all: false, explicit: true });
    expect(parseGoalCancel('delete my goal')).toEqual({ all: false, explicit: true });
    expect(parseGoalCancel('delete all my goals')).toEqual({ all: true, explicit: true });
    expect(parseGoalCancel('stop saving for a car')).toEqual({ name: 'car', all: false, explicit: true });
    expect(parseGoalCancel('cancel my subscription')).toBeNull();
    expect(parseGoalCancel('spent £12 on lunch')).toBeNull();
  });
});
