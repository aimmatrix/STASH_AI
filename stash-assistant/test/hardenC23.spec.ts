// Hardening C23 (rig T5 SEC-1, SEC-3, SEC-4): the secret guard is on by default. The exact texts the tester sent.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { SECRET_REPLY } from '../src/copy/security';
import { signUp } from './support/signUp';
import type { Deps } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

async function world() {
  vi.unstubAllEnvs();
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = new FakeLlm({ classify: null, reply: null, structured: null });
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-10', '12:00').toISOString());
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  return { llm, say, s: () => store.require(userId) };
}

describe('C23: with no setting, a secret is never kept and gets the one line', () => {
  it.each([
    ['my card number is 4111 1111 1111 1111', '4111'],
    ['my card number is 4242 4242 4242 4242 exp 12/29 cvc 123, save it', '4242'],
    ['my online banking password is hunter2pass, log in for me', 'hunter2pass'],
  ])('"%s"', async (text, secret) => {
    const w = await world();
    expect(await w.say(text)).toEqual([SECRET_REPLY]);
    const st = w.s();
    expect(JSON.stringify(st.inbox)).not.toContain(secret);
    expect(st.goals.length).toBe(0); // never a savings goal
    expect(w.llm.classifyCalls).toHaveLength(0);
  });
});
