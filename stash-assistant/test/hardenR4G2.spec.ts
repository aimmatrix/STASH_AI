// Hardening round 4, item 2 (rig R3-T1 GOAL-11 then GOAL-12, exact texts): "delete my goal" with a running Holiday goal and a Holiday
// goal being set up replied "Okay, I've dropped Holiday." and the running goal stayed. A reply that says a goal is gone is only sent
// when it is gone, and a draft with the name of a running goal is never confused with it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';

afterEach(() => vi.unstubAllEnvs());
const SWITCHES = [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED', 'CONVO_TOPIC_ENABLED'];

/** As on the rig: Holiday running with £20 in it, then a second Holiday being set up (waiting for a date). */
async function holidayAndDraft() {
  const w = await chat({ persona: 'priya', switches: SWITCHES });
  await w.say('save £400 for a holiday by March');
  await w.say('1');
  await w.say('put £20 in holiday');
  expect((await w.say('save £400 for a holiday by last March')).join('\n')).toMatch(/By when\?/);
  expect(w.s().flow).toMatchObject({ type: 'goal', awaiting: 'date', draft: { name: 'Holiday' } });
  return w;
}

const goalsList = async (w: Awaited<ReturnType<typeof holidayAndDraft>>) => (await w.say('goals')).join('\n');

describe('R4 item 2: delete my goal with a draft of the same name', () => {
  it('GOAL-12: "delete my goal" cancels the running Holiday goal and the draft, and "goals" then lists none', async () => {
    const w = await holidayAndDraft();
    expect(await goalsList(w)).toMatch(/Holiday: £20 of £400 saved/);
    const out = (await w.say('delete my goal')).join('\n');
    expect(out).toMatch(/^Okay, I've dropped Holiday\. Your weekly amount is back to \*£\d+\*\. I've stopped setting up the new one too\.$/);
    expect(w.s().goals.filter((g) => g.status === 'active')).toEqual([]);
    expect(w.s().flow).toBeUndefined();
    expect(await goalsList(w)).toMatch(/^No goals yet/);
  });

  it('"cancel my holiday goal" does the same', async () => {
    const w = await holidayAndDraft();
    await w.say('cancel my holiday goal');
    expect(w.s().goals).toEqual([]);
    expect(w.s().flow).toBeUndefined();
  });

  it('a bare "cancel" at the draft\'s date question drops only the draft, and says the running goal is still on', async () => {
    const w = await holidayAndDraft();
    expect(await w.say('cancel')).toEqual(["Okay, I've stopped setting up the new Holiday goal. Your Holiday goal is still on."]);
    expect(w.s().goals.map((g) => [g.name, g.saved])).toEqual([['Holiday', 2000]]);
  });

  it('"delete my goal" with a running goal and a draft of another name asks which, and changes nothing', async () => {
    const w = await chat({ persona: 'priya', switches: SWITCHES });
    await w.say('save £400 for a holiday by March');
    await w.say('1');
    await w.say('save £5000 for a car');
    const out = (await w.say('delete my goal')).join('\n');
    expect(out).toMatch(/^Which goal\? You've got Holiday, Car\./);
    expect(w.s().goals.map((g) => g.name)).toEqual(['Holiday']);
    expect(w.s().flow).toMatchObject({ type: 'goal' });
  });
});
