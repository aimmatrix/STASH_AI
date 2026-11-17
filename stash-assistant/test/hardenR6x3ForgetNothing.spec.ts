// Hardening round 6 X item 3: "forget everything" with nothing remembered got "Forgotten. What about your money?" (a model's line). A
// forget reply is by rule and true: with nothing saved, "There's nothing saved to forget."; with things saved, the existing confirm flow.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { NOTHING_TO_FORGET } from '../src/copy/memory';
import { signUp } from './support/signUp';
import type { Deps } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

async function world(o: { knowledge: boolean; model: boolean }) {
  vi.stubEnv('OPEN_CHAT_ENABLED', '1');
  vi.stubEnv('BASKETS_ENABLED', o.knowledge ? '1' : ''); vi.stubEnv('SPLIT_ENABLED', '');
  vi.stubEnv('CONVO_TOPIC_ENABLED', '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = new FakeLlm({ classify: { intent: { type: 'unknown' }, confidence: 0.2, source: 'llm' }, reply: 'Forgotten. What about your money?' });
  const deps: Deps = { store, clock, llm: o.model ? llm : null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-10', '12:00').toISOString());
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  return { llm, say };
}

describe('round 6 X item 3: forget with nothing remembered', () => {
  it('the line', () => {
    expect(NOTHING_TO_FORGET).toBe("There's nothing saved to forget.");
  });

  it.each([
    { knowledge: true, model: true }, { knowledge: false, model: true }, { knowledge: true, model: false }, { knowledge: false, model: false },
  ])('knowledge $knowledge, model $model: "forget everything" says so, by rule', async (o) => {
    const w = await world(o);
    for (const text of ['forget everything', 'Forget everything please', 'delete everything you remember']) {
      expect(await w.say(text), text).toEqual([NOTHING_TO_FORGET]);
    }
    expect(w.llm.replyCalls).toHaveLength(0);
    expect(w.llm.classifyCalls).toHaveLength(0);
  });

  it('with a plan remembered, "forget everything" still asks first (knowledge on)', async () => {
    const w = await world({ knowledge: true, model: true });
    await w.say('going out friday');
    const ask = await w.say('forget everything');
    expect(ask.join('\n')).toMatch(/Reply yes to forget all of it\./);
    expect(await w.say('yes')).toEqual(["Done, I've forgotten all of it."]);
    expect(await w.say('forget everything')).toEqual([NOTHING_TO_FORGET]);
  });
});
