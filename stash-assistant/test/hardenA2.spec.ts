// Hardening A2 (LLM-12): the "slow down" line itself (the route that decides when is in lockdown.spec.ts).
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { receiveSlowDown } from '../src/server/inbound';
import { onboardUser } from '../src/brain/onboard';
import { SLOW_DOWN } from '../src/copy/turn';
import type { Deps } from '../src/types';

async function world() {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  return { deps, store, userId, out: () => store.require(userId).outbox.map((m) => m.text) };
}

describe('A2: receiveSlowDown', () => {
  it('sends the one fixed line to the person, as a reply', async () => {
    const w = await world();
    const n = w.out().length;
    await receiveSlowDown(w.deps, { phone: '+447700900123' });
    expect(w.out().slice(n)).toEqual([SLOW_DOWN]);
    expect(w.store.require(w.userId).outbox.at(-1)?.kind).toBe('reply');
  });
  it('says nothing to a paused or stopped person, or an unknown number', async () => {
    const w = await world();
    const n = w.out().length;
    const s = w.store.require(w.userId);
    s.profile.paused = true;
    w.store.put(s);
    await receiveSlowDown(w.deps, { phone: '+447700900123' });
    await receiveSlowDown(w.deps, { phone: '+447700900999' });
    expect(w.out().slice(n)).toEqual([]);
  });
});
