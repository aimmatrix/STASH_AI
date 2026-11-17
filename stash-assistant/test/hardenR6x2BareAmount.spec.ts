// Hardening round 6 X item 2 (rig R5-T5 EDGE-5): "12" with nothing open got "£0 spent today. £197 left this week." from the model. A lone
// amount gets the rules' "did you mean" menu (log a spend / add to a goal) whether or not a model is configured; the model is never asked.
// A bare 1-9 with an open numbered question still answers that question.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { signUp } from './support/signUp';
import type { Deps } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

async function world(withModel: boolean) {
  vi.stubEnv('OPEN_CHAT_ENABLED', '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = new FakeLlm({ classify: { intent: { type: 'week_status' }, confidence: 0.95, source: 'llm' }, reply: '£0 spent today. £197 left this week.' });
  const deps: Deps = { store, clock, llm: withModel ? llm : null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-10', '12:00').toISOString());
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  return { llm, say, store, userId };
}

describe('round 6 X item 2: a lone amount', () => {
  it.each([true, false])('with a model = %s, "12", "£12" and "12.50" get the did-you-mean menu and log nothing', async (withModel) => {
    for (const text of ['12', '£12', '12.50']) {
      const w = await world(withModel);
      const before = w.store.require(w.userId).txns.length;
      const out = await w.say(text);
      expect(out.join('\n'), text).toContain('Did you mean');
      expect(out.join('\n'), text).toMatch(/1 Log £12(?:\.50)? you spent/);
      expect(out.join('\n'), text).not.toMatch(/left this week/);
      expect(w.llm.classifyCalls, text).toHaveLength(0);
      expect(w.llm.replyCalls, text).toHaveLength(0);
      expect(w.store.require(w.userId).txns).toHaveLength(before);
    }
  });

  it('with a model and a goal, "12" offers adding it to the goal', async () => {
    const w = await world(true);
    await w.say('save £400 for a holiday by march');
    await w.say('1');
    const out = await w.say('12');
    expect(out.join('\n')).toContain('2 Add £12 to a goal');
    expect(w.llm.classifyCalls).toHaveLength(0);
  });

  it('a bare 1-9 with the numbered menu open answers that menu (here: 1 logs the £12)', async () => {
    const w = await world(true);
    const before = w.store.require(w.userId).txns.length;
    await w.say('12');
    const out = await w.say('1');
    expect(out.join('\n')).not.toContain('Did you mean');
    expect(w.store.require(w.userId).txns).toHaveLength(before + 1);
    expect(w.store.require(w.userId).txns.at(-1)?.amount).toBe(-1200);
    expect(w.llm.classifyCalls).toHaveLength(0);
  });
});
