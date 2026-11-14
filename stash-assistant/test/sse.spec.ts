import { describe, expect, it, vi } from 'vitest';
import { createClock } from '../src/clock';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { ADMIN_ENV, asAdmin } from './support/admin';
import { attachSse, formatSse, passesFilter, toSse, type SseSink } from '../src/server/sse';
import { createStore, newUserState } from '../src/store/store';
import { recordInbound, recordOutbound } from '../src/transport/outbox';
import type { InboundMessage, OutboundMessage, StoreEvent } from '../src/types';

const out: OutboundMessage = { id: 'out_1', userId: 'u1', kind: 'welcome', text: 'Hi Sam', at: '2026-11-09T09:00:00.000Z', delivery: { channel: 'simulator', ok: true } };
const inn: InboundMessage = { id: 'in_1', userId: 'u1', text: '1', at: '2026-11-09T09:01:00.000Z', channel: 'whatsapp' };

describe('formatSse', () => {
  it('writes event, one data line and a blank line', () => {
    expect(formatSse('state', { userId: 'u1' })).toBe('event: state\ndata: {"userId":"u1"}\n\n');
  });
  it('keeps newlines and unicode inside one data line', () => {
    const frame = formatSse('message', { text: 'line one\nline two £5' });
    expect(frame.split('\n').filter((l) => l.startsWith('data:'))).toHaveLength(1);
    expect(frame.endsWith('\n\n')).toBe(true);
    expect(JSON.parse(frame.split('\n')[1].slice(6)).text).toBe('line one\nline two £5');
  });
});

describe('toSse', () => {
  it('shapes each store event for the chat page', () => {
    expect(toSse({ type: 'message', userId: 'u1', message: out })).toEqual({
      event: 'message',
      data: { id: 'out_1', from: 'stash', text: 'Hi Sam', at: out.at, kind: 'welcome', delivery: out.delivery, userId: 'u1' },
    });
    expect(toSse({ type: 'inbound', userId: 'u1', message: inn })).toEqual({
      event: 'inbound',
      data: { id: 'in_1', from: 'user', text: '1', at: inn.at, channel: 'whatsapp', userId: 'u1' },
    });
    expect(toSse({ type: 'state', userId: 'u1' })).toEqual({ event: 'state', data: { userId: 'u1' } });
    expect(toSse({ type: 'clock', at: '2026-11-09T10:00:00.000Z' })).toEqual({ event: 'clock', data: { at: '2026-11-09T10:00:00.000Z' } });
    expect(toSse({ type: 'reset' })).toEqual({ event: 'reset', data: {} });
    expect(toSse({ type: 'reset', userId: 'u2' })).toEqual({ event: 'reset', data: { userId: 'u2' } });
  });
});

describe('passesFilter', () => {
  const events: StoreEvent[] = [
    { type: 'message', userId: 'u1', message: out },
    { type: 'inbound', userId: 'u2', message: { ...inn, userId: 'u2' } },
    { type: 'state', userId: 'u2' },
    { type: 'clock', at: 'x' },
    { type: 'reset', userId: 'u2' },
    { type: 'reset' },
  ];
  it('passes everything with no user', () => {
    expect(events.every((e) => passesFilter(e))).toBe(true);
  });
  it('passes only that user, plus clock and reset', () => {
    expect(events.map((e) => passesFilter(e, 'u1'))).toEqual([true, false, false, true, true, true]);
  });
});

function fakeSink() {
  const chunks: string[] = [];
  let closeCb: () => void = () => {};
  let ended = 0;
  const sink: SseSink = {
    write: (c) => { chunks.push(c); },
    end: () => { ended++; },
    onClose: (cb) => { closeCb = cb; },
  };
  return { sink, chunks, close: () => closeCb(), ended: () => ended };
}

describe('attachSse', () => {
  it('streams filtered events, keeps alive, and cleans up on close', () => {
    vi.useFakeTimers();
    try {
      const store = createStore();
      const f = fakeSink();
      attachSse(store, f.sink, 'u1', 20_000);
      expect(f.chunks[0]).toContain(': connected');

      store.emit({ type: 'message', userId: 'u1', message: out });
      store.emit({ type: 'message', userId: 'u2', message: { ...out, userId: 'u2' } });
      store.emit({ type: 'clock', at: 'now' });
      expect(f.chunks.slice(1).map((c) => c.split('\n')[0])).toEqual(['event: message', 'event: clock']);

      vi.advanceTimersByTime(20_000);
      expect(f.chunks.at(-1)).toBe(': keep-alive\n\n');

      f.close();
      const n = f.chunks.length;
      store.emit({ type: 'state', userId: 'u1' });
      vi.advanceTimersByTime(60_000);
      expect(f.chunks).toHaveLength(n); // listener and timer are gone
      expect(f.ended()).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('closes itself when the sink throws', () => {
    const store = createStore();
    let listeners = 0;
    const orig = store.onChange.bind(store);
    store.onChange = (cb) => { listeners++; const off = orig(cb); return () => { listeners--; off(); }; };
    const bad: SseSink = { write: () => { throw new Error('socket closed'); }, end: () => {}, onClose: () => {} };
    attachSse(store, bad);
    expect(listeners).toBe(0);
  });
});

describe('GET /api/stream over HTTP', () => {
  it('opens an event stream, delivers real store traffic, and unsubscribes when the client leaves', async () => {
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00.000Z');
    store.put(newUserState({ userId: 'u1', name: 'Sam', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []));
    store.put(newUserState({ userId: 'u2', name: 'Priya', phone: '+447700900456', personaId: 'priya', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []));
    let listeners = 0;
    const orig = store.onChange.bind(store);
    store.onChange = (cb) => { listeners++; const off = orig(cb); return () => { listeners--; off(); }; };
    const app = asAdmin(await buildServer({ store, clock, handlers: {} as AppHandlers, env: ADMIN_ENV, webDir: '/nonexistent' }));

    const res = await app.inject({ method: 'GET', url: '/api/stream?userId=u1', payloadAsStream: true });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/event-stream');
    expect(listeners).toBe(1);

    const received: string[] = [];
    res.stream().on('data', (d: Buffer) => received.push(d.toString()));

    recordOutbound(store, clock, 'u1', 'reply', 'for u1');
    recordOutbound(store, clock, 'u2', 'reply', 'for u2');
    recordInbound(store, clock, 'u1', 'hello', 'simulator');
    await new Promise((r) => setTimeout(r, 20));

    const all = received.join('');
    expect(all).toContain('event: message');
    expect(all).toContain('for u1');
    expect(all).not.toContain('for u2');
    expect(all).toContain('event: inbound');
    expect(all).toContain('event: state');

    res.raw.res.destroy(); // the client went away
    await new Promise((r) => setTimeout(r, 20));
    expect(listeners).toBe(0);
    const before = received.join('');
    recordOutbound(store, clock, 'u1', 'reply', 'after close');
    await new Promise((r) => setTimeout(r, 20));
    expect(received.join('')).toBe(before);
    await app.close();
  });
});
