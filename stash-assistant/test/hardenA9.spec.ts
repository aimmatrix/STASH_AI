// Hardening A9 (LLM-6): model calls per person per day and for everyone per day are capped; over it, rules and templates only, with one line.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { budgetedLlm } from '../src/brain/modelBudget';
import { modelCallLimits, MODEL_CALLS_DAILY_CEILING_DEFAULT, MODEL_CALLS_PER_DAY_DEFAULT } from '../src/features';
import { MODEL_CAP } from '../src/copy/turn';
import { signUp } from './support/signUp';
import type { ChatContext, Deps, UserState } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

async function world() {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = new FakeLlm({ classify: { intent: { type: 'unknown' }, confidence: 0.2, source: 'llm' }, reply: null as never });
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-10', '12:00').toISOString());
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  return { store, clock, llm, say, userId, s: () => store.require(userId) };
}

describe('A9: the per-person cap', () => {
  it('past MODEL_CALLS_PER_DAY no model is called, and the line is said once that day', async () => {
    vi.stubEnv('MODEL_CALLS_PER_DAY', '2');
    const w = await world();
    await w.say('hmm the thing about stuff');
    await w.say('and the other thing then');
    expect(w.llm.classifyCalls).toHaveLength(2);
    const third = await w.say('what about that other bit');
    expect(w.llm.classifyCalls).toHaveLength(2); // not called
    expect(third.join('\n')).toContain(MODEL_CAP);
    const fourth = await w.say('and one more thing');
    expect(w.llm.classifyCalls).toHaveLength(2);
    expect(fourth.join('\n')).not.toContain(MODEL_CAP); // once a day
    expect(w.s().modelUse).toMatchObject({ day: '2026-11-10', count: 2, noticed: true });
    // A new day starts again.
    w.clock.set(londonAt('2026-11-11', '12:00').toISOString());
    await w.say('hmm the thing about stuff');
    expect(w.llm.classifyCalls).toHaveLength(3);
  });
});

describe('A9: the ceiling for everyone', () => {
  it('past MODEL_CALLS_DAILY_CEILING no one gets a model call that day, and it survives a new turn', async () => {
    vi.stubEnv('MODEL_CALLS_DAILY_CEILING', '1');
    const w = await world();
    await w.say('hmm the thing about stuff');
    expect(w.llm.classifyCalls).toHaveLength(1);
    expect(w.store.getMeta().modelCalls).toEqual({ day: '2026-11-10', count: 1 });
    const out = await w.say('and the other thing then');
    expect(w.llm.classifyCalls).toHaveLength(1);
    expect(out.join('\n')).toContain(MODEL_CAP);
  });
});

describe('A9: every kind of model call counts, finds included', () => {
  it('structured, vision and categorise calls are counted and refused past the cap', async () => {
    vi.stubEnv('MODEL_CALLS_PER_DAY', '3');
    const store = createStore();
    const llm = new FakeLlm({ structured: { ok: true }, vision: { kind: 'other' } });
    let capped = 0;
    const state = { profile: { phone: '+447700900123', country: 'GB', currency: 'GBP' } } as unknown as UserState;
    const b = budgetedLlm(llm, store, state, new Date('2026-11-10T12:00:00Z'), () => { capped += 1; });
    expect(await b.llm.structured!('s', 'u')).toEqual({ ok: true });
    expect(await b.llm.structured!('s', 'u')).toEqual({ ok: true });
    expect(await b.llm.vision!([], 's')).toEqual({ kind: 'other' });
    expect(await b.llm.structured!('s', 'u')).toBeNull();
    expect(await b.llm.reply('x', {} as ChatContext)).toBeNull();
    expect(llm.structuredCalls).toHaveLength(2);
    expect(capped).toBe(2);
    expect(state.modelUse?.count).toBe(3);
    expect(b.llm.categorise).toBeUndefined(); // only what the client has
  });
  it('limits read from the environment, never "no limit" by a typo', () => {
    expect(modelCallLimits({})).toEqual({ perPerson: MODEL_CALLS_PER_DAY_DEFAULT, ceiling: MODEL_CALLS_DAILY_CEILING_DEFAULT });
    expect(modelCallLimits({ MODEL_CALLS_PER_DAY: '40', MODEL_CALLS_DAILY_CEILING: '0' })).toEqual({ perPerson: 40, ceiling: 0 });
    expect(modelCallLimits({ MODEL_CALLS_PER_DAY: '-1', MODEL_CALLS_DAILY_CEILING: 'lots' })).toEqual({ perPerson: 150, ceiling: 20_000 });
  });
});
