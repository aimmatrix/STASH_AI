// Merge of PR #314 into hardening: PR #314's brain/modelQuota.ts is the one model-call limit (Phase A's A9 modelBudget.ts was removed).
// What A9 added and #314 lacked: the person is told once that day, "Quick answers only for the rest of today…" (copy/turn.ts MODEL_CAP).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { createModelGuard, modelCapReached } from '../src/brain/modelQuota';
import { MODEL_CAP } from '../src/copy/turn';
import { signUp } from './support/signUp';
import type { Deps } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

async function world(env: Record<string, string>) {
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const fake = new FakeLlm({ classify: { intent: { type: 'unknown' }, confidence: 0.2, source: 'llm' }, reply: null as never });
  const guard = createModelGuard({ store, env, now: () => clock.now().getTime() });
  const deps: Deps = { store, clock, llm: guard.wrap(fake), send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  st.modelUse = undefined;
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-10', '12:00').toISOString());
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text).join('\n');
  return { store, clock, fake, say, s: () => store.require(userId) };
}

describe('model limit notice (PR #314 limits, A9 line)', () => {
  it('past MODEL_CALLS_PER_PERSON_DAY no model is called, and the line is said once that day', async () => {
    const w = await world({ MODEL_CALLS_PER_PERSON_DAY: '2' });
    expect(await w.say('hmm the thing about stuff')).not.toContain(MODEL_CAP);
    // The second call uses the last of the day: from here on the replies are the templates, so it is said now, once.
    expect(await w.say('and the other thing then')).toContain(MODEL_CAP);
    const used = w.fake.classifyCalls.length + w.fake.replyCalls.length;
    expect(used).toBe(2);
    const third = await w.say('what about that other bit');
    expect(w.fake.classifyCalls.length + w.fake.replyCalls.length).toBe(used); // no model call
    expect(third).not.toContain(MODEL_CAP); // once a day
    w.clock.set(londonAt('2026-11-11', '12:00').toISOString());
    expect(await w.say('hmm the thing about stuff')).not.toContain(MODEL_CAP);
  });
  it('never said while under the limits', async () => {
    const w = await world({});
    expect(await w.say('hmm the thing about stuff')).not.toContain(MODEL_CAP);
    expect(modelCapReached(w.s(), w.store, w.clock.now().getTime(), {})).toBe(false);
  });
  it('spend caps (19 Nov 2026): at MODEL_SPEND_PER_PERSON_DAY_USD no model is called, and the line is said once that day', async () => {
    const w = await world({ MODEL_SPEND_PER_PERSON_DAY_USD: '0.05' });
    const st = w.s();
    st.modelUse = { day: '2026-11-10', calls: 3, images: 0, nanoUsd: 50_000_000 }; // $0.05 of model spend already today
    w.store.put(st);
    expect(await w.say('hmm the thing about stuff')).toContain(MODEL_CAP);
    expect(w.fake.classifyCalls.length + w.fake.replyCalls.length).toBe(0);
    expect(await w.say('and the other thing then')).not.toContain(MODEL_CAP); // once a day
    expect(w.fake.classifyCalls.length + w.fake.replyCalls.length).toBe(0);
    w.clock.set(londonAt('2026-11-11', '12:00').toISOString());
    expect(await w.say('hmm the thing about stuff')).not.toContain(MODEL_CAP);
    expect(w.fake.classifyCalls.length + w.fake.replyCalls.length).toBeGreaterThan(0); // a new UTC day: the model again
  });
  it('the service ceiling counts too', async () => {
    const w = await world({ MODEL_DAILY_CEILING: '0' });
    expect(modelCapReached(w.s(), { getMeta: () => ({}) }, w.clock.now().getTime(), { MODEL_DAILY_CEILING: '0' })).toBe(true);
  });
});
