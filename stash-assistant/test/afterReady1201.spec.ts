// Responsiveness (1 Dec 2026): the turn thinks while the typing bubble is shown; only its sends wait for the bubble's "ready".
import { describe, expect, it } from 'vitest';
import { afterReady } from '../src/server/inbound';
import type { OutboundMessage, SendFn } from '../src/types';

describe('afterReady', () => {
  it('holds each send until ready, without holding the caller before it sends', async () => {
    const order: string[] = [];
    const base = (async (_u, _k, text) => { order.push(`sent ${text}`); return { text } as unknown as OutboundMessage; }) as SendFn;
    let open!: () => void;
    const ready = new Promise<void>((r) => { open = r; });
    const send = afterReady(base, ready);
    order.push('thinking');
    const p = send('u1', 'reply', 'hi');
    await Promise.resolve();
    order.push('still thinking');
    expect(order).toEqual(['thinking', 'still thinking']);
    open();
    await p;
    expect(order).toEqual(['thinking', 'still thinking', 'sent hi']);
  });

  it('no ready: the same sender, and a rejected ready never blocks a send', async () => {
    const base = (async () => ({}) as OutboundMessage) as SendFn;
    base.route = () => ({ kind: 'free' }) as never;
    expect(afterReady(base, undefined)).toBe(base);
    const wrapped = afterReady(base, Promise.reject(new Error('x')));
    expect(wrapped.route).toBe(base.route);
    await expect(wrapped('u', 'reply', 't')).resolves.toBeDefined();
  });
});
