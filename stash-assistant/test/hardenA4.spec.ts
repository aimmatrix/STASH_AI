// Hardening A4 (LLM-10, LLM-11): a spend or goal top-up only the model read is asked about first; its words and dates must be typed.
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound, verifyLlm } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { signUp } from './support/signUp';
import type { Deps, IntentResult } from '../src/types';

const TEXT = 'the £50 for that';

async function world(classify: IntentResult, withGoal = false) {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = new FakeLlm({ classify });
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  if (withGoal) {
    st.goals.push({ id: 'g1', name: 'Holiday', target: 50000, saved: 0, weeklyContribution: 5000, status: 'active', createdAt: clock.now().toISOString() } as never);
  }
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-10', '12:00').toISOString());
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  return { store, userId, llm, say, s: () => store.require(userId) };
}

describe('A4: the model reads a spend', () => {
  it('asks "Log £50 …? Reply yes or no." and saves nothing until yes', async () => {
    const w = await world({ intent: { type: 'log_spend', amount: 5000 }, confidence: 0.9, source: 'llm' });
    const n = w.s().txns.length;
    const asked = await w.say(TEXT);
    expect(w.llm.classifyCalls.length).toBe(1);
    expect(asked).toEqual(['Log £50? Reply yes or no.']);
    expect(w.s().txns.length).toBe(n);
    const yes = await w.say('yes');
    expect(yes[0]).toMatch(/^Got it, £50/);
    expect(w.s().txns.length).toBe(n + 1);
  });

  it('no saves nothing and says so', async () => {
    const w = await world({ intent: { type: 'log_spend', amount: 5000 }, confidence: 0.9, source: 'llm' });
    const n = w.s().txns.length;
    await w.say(TEXT);
    expect(await w.say('no')).toEqual(["OK, I haven't saved anything."]);
    expect(w.s().txns.length).toBe(n);
  });

  it('a label the person did not type is not shown or saved', async () => {
    const w = await world({ intent: { type: 'log_spend', amount: 5000, label: 'Nike Air Max at JD Sports' }, confidence: 0.9, source: 'llm' });
    expect(await w.say(TEXT)).toEqual(['Log £50? Reply yes or no.']);
  });
});

describe('A4: the model reads a goal top-up', () => {
  it('asks "Add £50 to Holiday? Reply yes or no." before adding', async () => {
    const w = await world({ intent: { type: 'goal_add_money', amount: 5000 }, confidence: 0.9, source: 'llm' }, true);
    const saved = () => w.s().goals.find((g) => g.name === 'Holiday')!.saved;
    const before = saved();
    expect(await w.say(TEXT)).toEqual(['Add £50 to Holiday? Reply yes or no.']);
    expect(saved()).toBe(before);
    await w.say('yes');
    expect(saved()).toBe(before + 5000);
  });
});

describe('A4: goal name and date from the model', () => {
  const r = (intent: object): IntentResult => ({ intent: intent as IntentResult['intent'], confidence: 0.9, source: 'llm' });
  it('keeps a spend label the text holds, drops one it does not', () => {
    expect(verifyLlm(r({ type: 'log_spend', amount: 5000, label: 'trainers' }), 'the £50 for the trainers', '2026-11-10')?.intent).toMatchObject({ label: 'trainers' });
    expect(verifyLlm(r({ type: 'log_spend', amount: 5000, label: 'Nike Air Max' }), 'the £50 for the trainers', '2026-11-10')?.intent).toEqual({ type: 'log_spend', amount: 5000 });
  });
  it('keeps a name and date the text holds, drops ones it does not', () => {
    expect(verifyLlm(r({ type: 'set_goal', name: 'Holiday', target: 50000, targetDate: '2027-03-31' }), 'save £500 for a holiday by march', '2026-11-10')?.intent)
      .toMatchObject({ type: 'set_goal', name: 'Holiday', target: 50000 });
    const dropped = verifyLlm(r({ type: 'set_goal', name: 'Car', target: 50000, targetDate: '2026-12-31' }), 'save £500 for something nice', '2026-11-10')?.intent;
    expect(dropped).toEqual({ type: 'set_goal', target: 50000 });
  });
});
