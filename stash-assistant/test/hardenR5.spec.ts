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
