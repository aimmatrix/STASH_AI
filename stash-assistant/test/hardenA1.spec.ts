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

describe('A1 after the PR #333 review: a failed turn keeps what other writers changed while it waited', () => {
  it('a bank row and a billing change made during the turn survive; the turn\'s own goal and typed spend do not', async () => {
    vi.stubEnv('OPEN_CHAT_ENABLED', '1');
    let w!: Awaited<ReturnType<typeof world>>;
    const llm = new FakeLlm({
      classify: () => {
        // While the turn waits on the model, bank sync and a Stripe event change the same live record...
        const live = w.store.require(w.userId);
        live.txns.push({ id: 'bank-new-1', date: '2026-11-10', amount: -1999, description: 'TESCO STORES', type: 'card' });
        live.profile.paidAt = '2026-11-10T11:59:00.000Z';
        // ...and this turn has already started changing things it owns.
        live.goals.push({ id: 'g-half', name: 'Half done', target: 10000, saved: 0, weeklyContribution: 500, status: 'active' } as never);
        live.txns.push({ id: 'cash-half', date: '2026-11-10', amount: -1200, description: 'lunch', type: 'cash_manual' });
        throw new Error('model blew up');
      },
    });
    w = await world({ llm });
    const out = await handleInbound(w.deps, { userId: w.userId, text: 'hmm whatever about the thing', channel: 'simulator' });
    expect(out.map((m) => m.text)).toEqual([TURN_FAILED]);
    const after = w.store.require(w.userId);
    expect(after.txns.some((t) => t.id === 'bank-new-1')).toBe(true); // bank sync's row kept
    expect(after.profile.paidAt).toBe('2026-11-10T11:59:00.000Z'); // the billing change kept
    expect(after.goals.some((g) => g.id === 'g-half')).toBe(false); // the turn's half-made goal put back
    expect(after.txns.some((t) => t.id === 'cash-half')).toBe(false); // the turn's typed spend put back
  });
});
