// Hardening round 6 X item 8 (review DAT-11): the thread mask was one slot per person (outbox.ts threadMasks), set before a send and
// cleared after it. Two sends in flight for one person could clear or overwrite each other's mask, and a holder name could be kept
// unmasked in the thread. The mask now travels with its own message (SendOptions.threadMask -> recordOutbound).
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender, recordOutbound } from '../src/transport/outbox';
import { createSender } from '../src/transport';
import type { OutboundKind, SendOptions } from '../src/types';

describe('round 6 X item 8: the thread mask travels with the message', () => {
  it('recordOutbound keeps the masked words in the thread and returns the full words', async () => {
    const { store, clock } = await signedUp();
    const id = store.list()[0].profile.userId;
    const sent = recordOutbound(store, clock, id, 'question', 'Send £20 to JAY SMITH, account ending 7729?', { full: 'JAY SMITH, account ending 7729', kept: 'Jay' });
    expect(sent.text).toBe('Send £20 to JAY SMITH, account ending 7729?');
    expect(store.require(id).outbox.at(-1)!.text).toBe('Send £20 to Jay?');
  });

  it('two overlapping sends for one person each keep their own mask, whatever order they finish in', async () => {
    const { store, clock } = await signedUp();
    const id = store.list()[0].profile.userId;
    const record = createRecordingSender(store, clock);
    const gates: (() => void)[] = [];
    const slow = async (kind: OutboundKind, text: string, opts?: SendOptions) => {
      await new Promise<void>((resolve) => gates.push(resolve));
      return record(id, kind, text, opts);
    };
    const a = slow('question', 'Send £20 to JAY SMITH? Reply YES.', { threadMask: { full: 'JAY SMITH', kept: 'Jay' } });
    const b = slow('question', 'Remove A KHAN (account ending 4821)? Reply YES.', { threadMask: { full: 'A KHAN', kept: 'Ali' } });
    const plain = slow('reply', 'Done.');
    // B and the plain reply finish first; A last (under the old per-person slot, B's send had replaced A's mask and A's clear had gone).
    gates[2](); gates[1](); await Promise.all([b, plain]);
    gates[0](); const sentA = await a;
    const thread = store.require(id).outbox.map((m) => m.text);
    expect(thread).toContain('Send £20 to Jay? Reply YES.');
    expect(thread).toContain('Remove Ali (account ending 4821)? Reply YES.');
    expect(thread).toContain('Done.');
    expect(thread.join('\n')).not.toMatch(/JAY SMITH|A KHAN/);
    expect(sentA.text).toBe('Send £20 to JAY SMITH? Reply YES.'); // the person still gets the full words
  });

  it('the real sender (simulator channel) records the mask it was handed', async () => {
    const { store, clock } = await signedUp();
    const id = store.list()[0].profile.userId;
    const sender = createSender({ store, clock, env: {} });
    const out = await sender(id, 'question', 'Pay JAY SMITH?', { threadMask: { full: 'JAY SMITH', kept: 'Jay' } });
    expect(out.text).toBe('Pay JAY SMITH?');
    expect(store.require(id).outbox.at(-1)!.text).toBe('Pay Jay?');
  });

  it('a mask never reaches another message (a later send with the same words is its caller\'s to mask)', async () => {
    const { store, clock } = await signedUp();
    const id = store.list()[0].profile.userId;
    const record = createRecordingSender(store, clock);
    await record(id, 'question', 'Pay JAY SMITH?', { threadMask: { full: 'JAY SMITH', kept: 'Jay' } });
    await record(id, 'reply', 'Okay.');
    expect(store.require(id).outbox.slice(-2).map((m) => m.text)).toEqual(['Pay Jay?', 'Okay.']);
  });
});

async function signedUp() {
  const { signUp } = await import('./support/signUp');
  const store = createStore();
  const clock = createClock('2026-11-17T12:00:00Z');
  await signUp({ store, clock, llm: null, send: createRecordingSender(store, clock) }, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  return { store, clock };
}
