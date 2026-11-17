// Hardening A1 (OPS-1, LLM-12): an error around the brain in server/inbound.ts is logged and answered once, never swallowed.
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/brain/router', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/brain/router')>();
  return { ...real, handleInbound: vi.fn(async () => { throw new Error('boom'); }) };
});

import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { receiveInbound } from '../src/server/inbound';
import { onboardUser } from '../src/brain/onboard';
import { TURN_FAILED } from '../src/copy/turn';
import type { Deps } from '../src/types';

describe('A1: server/inbound.ts', () => {
  it('a throw outside the brain turn gets the fixed line once and a log line, and the webhook promise resolves', async () => {
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const logs: string[] = [];
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), log: (l) => logs.push(l) };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    const before = store.require(userId).outbox.length;
    await expect(receiveInbound(deps, { flushHeld: async () => 0 }, { userId, text: 'hello', channel: 'simulator' })).resolves.toBeUndefined();
    const sent = store.require(userId).outbox.slice(before).map((m) => m.text);
    expect(sent).toEqual([TURN_FAILED]);
    expect(logs.some((l) => /^inbound failed \(Error\) for /.test(l))).toBe(true);
  });
});
