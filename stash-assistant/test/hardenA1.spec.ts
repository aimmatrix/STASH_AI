// Hardening A1 (OPS-1, LLM-12): a turn that throws is never silent and never saves half its changes.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { TURN_FAILED } from '../src/copy/turn';
import { signUp } from './support/signUp';
import type { Deps } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

async function world(o: { llm?: FakeLlm | null; failSends?: number } = {}) {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const recording = createRecordingSender(store, clock);
  let fails = o.failSends ?? 0;
  const sends: string[] = [];
  const logs: string[] = [];
  const send: Deps['send'] = async (userId, kind, text) => {
    sends.push(text);
    if (fails > 0) { fails -= 1; throw new Error('provider down'); }
    return recording(userId, kind, text);
  };
  const deps: Deps = { store, clock, llm: o.llm ?? null, send: recording, log: (l) => logs.push(l) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-10', '12:00').toISOString());
  deps.send = send;
  return { deps, store, userId, sends, logs };
}

describe('A1: a turn that throws', () => {
  it('sends the one fixed line and saves none of the half-done changes', async () => {
    const w = await world({ failSends: 1 });
    const txnsBefore = w.store.require(w.userId).txns.length;
    const out = await handleInbound(w.deps, { userId: w.userId, text: 'spent £12 on lunch', channel: 'simulator' });
    // The spend's own reply failed to send (thrown); the apology went once.
    expect(w.sends).toHaveLength(2);
    expect(out.map((m) => m.text)).toEqual([TURN_FAILED]);
    const after = w.store.require(w.userId);
    expect(after.txns.length).toBe(txnsBefore); // the £12 was not kept
    expect(after.outbox.at(-1)?.text).toBe(TURN_FAILED);
    expect(after.inbox.at(-1)?.text).toBe('spent £12 on lunch'); // what they sent is still in the thread
    expect(w.logs.some((l) => /^turn failed \(Error\) for /.test(l) && !l.includes('lunch') && !l.includes('provider down'))).toBe(true);
  });

  it('a model that throws gets the fixed line, not silence', async () => {
    vi.stubEnv('OPEN_CHAT_ENABLED', '1');
    const llm = new FakeLlm({ classify: () => { throw new Error('model blew up'); } });
    const w = await world({ llm });
    const out = await handleInbound(w.deps, { userId: w.userId, text: 'hmm whatever about the thing', channel: 'simulator' });
    expect(out.map((m) => m.text)).toEqual([TURN_FAILED]);
  });

  it('never loops: an apology that cannot be sent is only logged', async () => {
    const w = await world({ failSends: 5 });
    const out = await handleInbound(w.deps, { userId: w.userId, text: 'spent £12 on lunch', channel: 'simulator' });
    expect(out).toEqual([]);
    expect(w.sends).toHaveLength(2);
    expect(w.logs.some((l) => l.includes('apology could not be sent'))).toBe(true);
  });
});
