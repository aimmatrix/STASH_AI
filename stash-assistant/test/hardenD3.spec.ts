// Hardening D3 (OPS-2, OPS-6, OPS-17): shutdown waits for turns in flight, start-up answers a text the old process never answered, and
// iMessages the old process left 'queued' are marked not sent.
import { describe, expect, it } from 'vitest';
import { createClock } from '../src/clock';
import { createStore, newUserState } from '../src/store/store';
import { createSqliteStore } from '../src/store/sqlite';
import { recordDelivery, recordInbound, recordOutbound } from '../src/transport/outbox';
import { TURN_FAILED } from '../src/copy/turn';
import {
  QUEUED_LOST_ERROR, RECOVERY_WINDOW_MS, bounded, createInflight, recoverMissedReplies, shutDownGracefully, sweepQueuedSends,
} from '../src/server/lifecycle';
import type { Store } from '../src/types';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function person(store: Store, id: string, extra: { paused?: boolean; stopped?: boolean } = {}) {
  const s = newUserState({
    userId: id, name: id, phone: `+4477009${String(store.list().length).padStart(5, '0')}`, personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: extra.paused ?? false, consentAt: '', joinedAt: '',
  }, []);
  if (extra.stopped) s.profile.stopped = true;
  store.put(s);
  return id;
}

describe('D3 (OPS-2): shutdown waits for a turn in flight before the store closes', () => {
  it('a slow turn finishes and saves its reply; only then is the store closed', async () => {
    const store = createSqliteStore({ file: null, env: { SIMULATOR: '1' } });
    const clock = createClock('2026-11-17T10:00:00Z');
    const id = person(store, 'u_slow');
    const inflight = createInflight();
    const order: string[] = [];
    void inflight.track((async () => { await sleep(200); recordOutbound(store, clock, id, 'reply', 'Here you go.'); order.push('reply saved'); })());
    const r = await shutDownGracefully({
      closeHttp: async () => { order.push('http closed'); }, inflight, closeStore: () => { order.push('store closed'); store.close(); },
    });
    expect(r).toEqual({ ok: true, drained: true });
    expect(order).toEqual(['http closed', 'reply saved', 'store closed']);
  });

  it('a turn that never ends does not hold the store open past the budget', async () => {
    const inflight = createInflight();
    void inflight.track(new Promise(() => {}));
    let closed = false;
    const lines: string[] = [];
    const started = Date.now();
    const r = await shutDownGracefully({ closeHttp: async () => {}, inflight, closeStore: () => { closed = true; }, budgetMs: 150, log: (l) => lines.push(l) });
    expect(Date.now() - started).toBeLessThan(1000);
    expect(r.drained).toBe(false);
    expect(closed).toBe(true);
    expect(lines).toEqual(['shutdown: 1 turn(s) still running; closing the store anyway']);
  });

  it('a close that hangs (a long scheduler tick) still leaves time to close the store; a bounded stop returns in time', async () => {
    let closed = false;
    const r = await shutDownGracefully({ closeHttp: () => new Promise(() => {}), inflight: createInflight(), closeStore: () => { closed = true; }, budgetMs: 100 });
    expect(closed).toBe(true);
    expect(r.drained).toBe(true);
    const t = Date.now();
    expect(await bounded(() => new Promise(() => {}), 50)).toBe(false);
    expect(Date.now() - t).toBeLessThan(1000);
    expect(await bounded(async () => {}, 50)).toBe(true);
  });
});

describe('D3 (OPS-2): start-up answers a text the old process never answered', () => {
  it('once, to the right people only: not replied, not paused, not stopped, under 10 minutes old', async () => {
    const store = createStore();
    const clock = createClock('2026-11-17T10:00:00Z');
    const lost = person(store, 'u_lost');
    const answered = person(store, 'u_answered');
    const paused = person(store, 'u_paused', { paused: true });
    const stopped = person(store, 'u_stopped', { stopped: true });
    const old = person(store, 'u_old');
    person(store, 'u_quiet'); // never texted
    recordInbound(store, clock, old, 'hello?', 'imessage');
    clock.set(new Date(Date.parse('2026-11-17T10:00:00Z') + 11 * 60_000).toISOString()); // 'old' is now 11 minutes back
    for (const id of [lost, answered, paused, stopped]) recordInbound(store, clock, id, 'how much today?', 'imessage');
    // (Production readiness R5-9: a reply counts as the answer once its send completed, so this one carries its delivery.)
    const reply = recordOutbound(store, clock, answered, 'reply', '£20 left today.');
    recordDelivery(store, answered, reply.id, { channel: 'imessage', ok: true });
    clock.advanceMinutes(3);
    const sent: { userId: string; kind: string; text: string }[] = [];
    const deps = { store, clock, send: (async (userId: string, kind: string, text: string) => { sent.push({ userId, kind, text }); return recordOutbound(store, clock, userId, kind as 'reply', text); }) as never };
    expect(await recoverMissedReplies(deps)).toBe(1);
    expect(sent).toEqual([{ userId: lost, kind: 'reply', text: TURN_FAILED }]);
    // A second restart a minute later sends nothing more.
    clock.advanceMinutes(1);
    expect(await recoverMissedReplies(deps)).toBe(0);
    expect(sent).toHaveLength(1);
  });

  it('decides who gets it before the first await, so a text arriving once the server listens is never mistaken for a lost one', async () => {
    const store = createStore();
    const clock = createClock('2026-11-17T10:00:00Z');
    const a = person(store, 'u_a');
    const b = person(store, 'u_b');
    recordInbound(store, clock, a, 'hi', 'imessage');
    recordOutbound(store, clock, b, 'reply', 'earlier reply');
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const sent: string[] = [];
    const deps = { store, clock, send: (async (userId: string) => { await gate; sent.push(userId); return {} as never; }) as never };
    const run = recoverMissedReplies(deps, { windowMs: RECOVERY_WINDOW_MS });
    recordInbound(store, clock, b, 'new text after start-up', 'imessage'); // arrives while the first send is in flight
    release();
    expect(await run).toBe(1);
    expect(sent).toEqual([a]);
  });
});

describe('D3 (OPS-6): iMessages left queued by the old process', () => {
  it('are marked not sent with a reason, never left as queued; other deliveries are untouched', () => {
    const store = createStore();
    const clock = createClock('2026-11-17T10:00:00Z');
    const id = person(store, 'u_q');
    const q = recordOutbound(store, clock, id, 'daily_reminder', 'Morning! £30 for today.');
    const ok = recordOutbound(store, clock, id, 'reply', 'Done.');
    const s = store.require(id);
    s.outbox.find((m) => m.id === q.id)!.delivery = { channel: 'imessage', ok: false, status: 'queued' };
    s.outbox.find((m) => m.id === ok.id)!.delivery = { channel: 'imessage', ok: true, providerId: 'p1' };
    store.put(s);
    const lines: string[] = [];
    expect(sweepQueuedSends(store, (l) => lines.push(l))).toBe(1);
    const after = store.require(id).outbox;
    expect(after.find((m) => m.id === q.id)!.delivery).toEqual({ channel: 'imessage', ok: false, error: QUEUED_LOST_ERROR });
    expect(after.find((m) => m.id === ok.id)!.delivery).toEqual({ channel: 'imessage', ok: true, providerId: 'p1' });
    expect(lines).toEqual(['start-up: 1 queued iMessage(s) from before the restart were not sent']);
    expect(sweepQueuedSends(store)).toBe(0);
  });
});
