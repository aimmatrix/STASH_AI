// Task 1.2: the real clock, the ticker, slot keys and no backlog after downtime.
// The ticker tests drive the REAL-clock path (createRealClock + tickAll / createTicker under fake
// timers); none of them move time with advanceTo except the twin runs that compare against it.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { clockModeFrom, createClock, createRealClock, isQuietHours, localAt, localParts, toLocalIsoDay } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { advanceTo, tickAll } from '../src/scheduler/scheduler';
import { createTicker } from '../src/scheduler/ticker';
import { missedSlotAction, planTick, recordSlotKeys, slotKey, SLOT_GRACE_MINUTES } from '../src/scheduler/slots';
import type { Deps, OutboundKind, OutboundMessage, SendFn, Store } from '../src/types';

const LONDON = 'Europe/London';
const LAGOS = 'Africa/Lagos';
const UK_PHONE = '+447700900123';
const LAGOS_PHONE = '+2348012345678';
const NO_FEED = { everyday: false } as const;
const MIN = 60_000;
const z = (iso: string) => new Date(iso);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

interface World { store: Store; deps: Deps; ids: string[]; setNow(iso: string): void; now(): Date; say(id: string, text: string): Promise<unknown>; of(id: string, kind: OutboundKind): OutboundMessage[] }

/** A real-mode world: the clock reads `now` (moved only by the test, as wall time would move), nothing else. */
async function realWorld(startIso: string, users: { phone: string; name?: string }[], o: { file?: string; persona?: 'sam' | 'alex'; wrapSend?: (s: SendFn) => SendFn; onboard?: boolean; systemClock?: boolean } = {}): Promise<World> {
  let t = z(startIso).getTime();
  const store = createStore({ file: o.file ?? null });
  // systemClock: the clock is the (fake-timer) system time, as in production; otherwise the test sets the time.
  const clock = createRealClock(o.systemClock ? undefined : () => new Date(t));
  const base = createRecordingSender(store, clock);
  const deps: Deps = { store, clock, llm: null, send: o.wrapSend ? o.wrapSend(base) : base };
  const ids: string[] = [];
  if (o.onboard !== false) {
    for (const u of users) {
      const { userId } = await onboardUser(deps, { name: u.name ?? 'Sam', phone: u.phone, personaId: o.persona ?? 'sam', consent: true });
      for (const q of store.require(userId).questions) q.status = 'answered';
      store.put(store.require(userId));
      ids.push(userId);
    }
  }
  return {
    store, deps, ids,
    setNow: (iso) => { t = z(iso).getTime(); },
    now: () => new Date(t),
    say: (id, text) => handleInbound(deps, { userId: id, text, channel: 'simulator' }),
    of: (id, kind) => store.require(id).outbox.filter((m) => m.kind === kind),
  };
}

/** The same process over a store file that already exists (a restart): a new store, clock, deps, nothing else carried over. */
function restart(file: string, startIso: string): World {
  let t = z(startIso).getTime();
  const store = createStore({ file });
  const clock = createRealClock(() => new Date(t));
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  return {
    store, deps, ids: store.list().map((u) => u.profile.userId),
    setNow: (iso) => { t = z(iso).getTime(); },
    now: () => new Date(t),
    say: (id, text) => handleInbound(deps, { userId: id, text, channel: 'simulator' }),
    of: (id, kind) => store.require(id).outbox.filter((m) => m.kind === kind),
  };
}

const proactive = (m: OutboundMessage) => !['welcome', 'question', 'reply'].includes(m.kind);
const sentOf = (w: World, id: string) => w.store.require(id).outbox.filter(proactive);
const line = (m: OutboundMessage) => `${m.at} ${m.kind}`;

afterEach(() => { vi.useRealTimers(); });

/** Fake timers on, a world on the system clock, and a started ticker. */
async function fakeWorld(startIso: string, users: { phone: string }[]) {
  vi.useFakeTimers();
  vi.setSystemTime(z(startIso));
  return realWorld(startIso, users, { systemClock: true });
}


// ---------------------------------------------------------------------------
// The missed-slot decision (pure)
// ---------------------------------------------------------------------------

describe('missedSlotAction: the one decision about a slot that has come due', () => {
  const slot = (day: string, hhmm: string, tz = LONDON) => localAt(day, hhmm, tz);

  it('waits before the slot, fires on time and for the whole grace window, then drops it', () => {
    const at = slot('2026-11-10', '20:30');
    expect(missedSlotAction(at, z('2026-11-10T20:29:59Z'), LONDON, '20:30')).toBe('wait');
    expect(missedSlotAction(at, z('2026-11-10T20:30:00Z'), LONDON, '20:30')).toBe('fire');
    expect(missedSlotAction(at, new Date(at.getTime() + SLOT_GRACE_MINUTES * MIN), LONDON, '20:30')).toBe('fire');
    expect(missedSlotAction(at, new Date(at.getTime() + SLOT_GRACE_MINUTES * MIN + 1), LONDON, '20:30')).toBe('skip');
  });

  it('service down 08:00 to 20:45: the 08:30 reminder is dropped, the 20:30 rebalance still goes', () => {
    const now = z('2026-11-10T20:45:00Z');
    expect(missedSlotAction(slot('2026-11-10', '08:30'), now, LONDON, '08:30')).toBe('skip');
    expect(missedSlotAction(slot('2026-11-10', '18:00'), now, LONDON, '18:00')).toBe('skip');
    expect(missedSlotAction(slot('2026-11-10', '20:30'), now, LONDON, '20:30')).toBe('fire');
  });

  it('never fires inside the user\'s own quiet hours, even when the slot is inside the grace window', () => {
    // A slot at 21:10 London checked at 21:35: 25 minutes late, but 21:35 is quiet hours.
    expect(missedSlotAction(slot('2026-11-10', '21:10'), z('2026-11-10T21:35:00Z'), LONDON, '20:30')).toBe('skip');
    // Lagos is an hour ahead in winter: 20:45 London is 21:45 Lagos, so the 20:30 Lagos slot is both stale and quiet.
    expect(missedSlotAction(slot('2026-11-10', '20:30', LAGOS), z('2026-11-10T20:45:00Z'), LAGOS, '20:30')).toBe('skip');
    // ...while the same UTC instant is fine for London.
    expect(missedSlotAction(slot('2026-11-10', '20:30'), z('2026-11-10T20:45:00Z'), LONDON, '20:30')).toBe('fire');
  });

  it('the bank feed is data, not a message: it lands any time later the same local day, never on a later day', () => {
    const feed = slot('2026-11-10', '13:00');
    expect(missedSlotAction(feed, z('2026-11-10T13:00:00Z'), LONDON, '13:00')).toBe('fire');
    expect(missedSlotAction(feed, z('2026-11-10T20:00:00Z'), LONDON, '13:00')).toBe('fire');
    expect(missedSlotAction(feed, z('2026-11-11T08:00:00Z'), LONDON, '13:00')).toBe('skip');
  });

  it('a wider window can be asked for explicitly (tests only), the quiet-hours rule still holds', () => {
    const at = slot('2026-11-10', '18:00');
    expect(missedSlotAction(at, z('2026-11-10T20:45:00Z'), LONDON, '18:00')).toBe('skip');
    expect(missedSlotAction(at, z('2026-11-10T20:45:00Z'), LONDON, '18:00', 200)).toBe('fire');
    expect(missedSlotAction(at, z('2026-11-10T22:00:00Z'), LONDON, '18:00', 600)).toBe('skip');
  });

  it('the grace window is 45 minutes, which leaves the last slot (20:30) clear of quiet hours (21:30)', () => {
    expect(SLOT_GRACE_MINUTES).toBe(45);
    const last = localAt('2026-11-10', '20:30', LONDON).getTime() + SLOT_GRACE_MINUTES * MIN;
    expect(isQuietHours(new Date(last), LONDON)).toBe(false);
  });
});

describe('planTick and slot keys', () => {
  it('the key is (user, kind, user-local date) and records are capped', () => {
    expect(slotKey('u1', 'eod', '2026-11-10')).toBe('u1|eod|2026-11-10');
    const many = Array.from({ length: 200 }, (_, i) => `k${i}`);
    const kept = recordSlotKeys(['old'], many);
    expect(kept).toHaveLength(60);
    expect(kept[59]).toBe('k199');
  });

  it('plans the due slots of the user\'s local day in time order, with the ones already recorded left out', () => {
    const now = z('2026-11-10T20:31:00Z');
    const fired = [slotKey('u', 'reminder', '2026-11-10')];
    const { day, runs } = planTick({ userId: 'u', now, tz: LONDON, fired });
    expect(day).toBe('2026-11-10');
    expect(runs.map((r) => `${r.hhmm}:${r.action}`)).toEqual(['08:00:skip', '13:00:fire', '18:00:skip', '20:30:fire']);
    expect(planTick({ userId: 'u', now: z('2026-11-10T07:00:00Z'), tz: LONDON, fired: [] }).runs).toEqual([]);
  });

  it('a user the ticker has never seen is baselined: everything already past today is dropped, the rest still fires', () => {
    const first = planTick({ userId: 'u', now: z('2026-11-10T20:31:00Z'), tz: LONDON, fired: undefined });
    expect(first.runs.map((r) => r.hhmm)).toEqual(['08:00', '08:30', '13:00', '18:00', '20:30']);
    expect(first.runs.every((r) => r.action === 'skip')).toBe(true);
    const later = planTick({ userId: 'u', now: z('2026-11-10T20:31:00Z'), tz: LONDON, fired: first.runs.map((r) => r.key) });
    expect(later.runs).toEqual([]);
  });

  it('the day is the user\'s own: 23:30 UTC on 10 Nov is already 11 Nov in Lagos but not in London', () => {
    const now = z('2026-11-10T23:30:00Z');
    expect(planTick({ userId: 'u', now, tz: LAGOS, fired: [] }).day).toBe('2026-11-11');
    expect(planTick({ userId: 'u', now, tz: LONDON, fired: [] }).day).toBe('2026-11-10');
  });
});

describe('the real clock and the CLOCK_MODE setting', () => {
  it('real mode only when CLOCK_MODE is "real"; unset or "virtual" is virtual; anything else is virtual and reported', () => {
    expect(clockModeFrom({})).toEqual({ mode: 'virtual' });
    expect(clockModeFrom({ CLOCK_MODE: 'virtual' })).toEqual({ mode: 'virtual' });
    expect(clockModeFrom({ CLOCK_MODE: ' Real ' })).toEqual({ mode: 'real' });
    expect(clockModeFrom({ CLOCK_MODE: 'reall' })).toEqual({ mode: 'virtual', unknown: 'reall' });
  });

  it('reads wall time and refuses to be moved', () => {
    const c = createRealClock();
    expect(Math.abs(c.now().getTime() - Date.now())).toBeLessThan(1000);
    expect(() => c.set('2026-01-01T00:00:00Z')).toThrow(/real clock/);
    expect(() => c.advanceMinutes(5)).toThrow(/real clock/);
  });

  it('the virtual clock still moves, and advanceTo leaves no slot records (the simulator path is unchanged)', async () => {
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: UK_PHONE, personaId: 'sam', consent: true });
    await advanceTo(deps, z('2026-11-12T12:00:00Z'), NO_FEED);
    expect(store.require(userId).flags.slotsFired).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// The ticker alone fires everything (fake timers, no panel, no advanceTo)
// ---------------------------------------------------------------------------

describe('the ticker on its own', () => {
  async function started(w: World, startIso: string) {
    vi.setSystemTime(z(startIso));
    const ticker = createTicker({ deps: w.deps, opts: NO_FEED });
    ticker.start();
    await vi.advanceTimersByTimeAsync(0);
    return {
      ticker,
      /** Wall time jumps to `iso` (as if the days went by), then the timer runs for `minutes`. */
      async at(iso: string, minutes = 3) {
        vi.setSystemTime(z(iso));
        await vi.advanceTimersByTimeAsync(minutes * MIN);
      },
    };
  }

  it('sends the Sunday review at 18:00 and the 20:30 rebalance on a weekday, nobody touching the panel', async () => {
    const w = await fakeWorld('2026-11-09T09:00:00Z', [{ phone: UK_PHONE }]);
    const [id] = w.ids;
    await w.say(id, 'daily on'); // the 20:30 rebalance is for people who asked for daily messages
    const run = await started(w, '2026-11-09T09:00:00Z');
    await run.at('2026-11-10T20:28:00Z');
    expect(w.of(id, 'eod_rebalance').map((m) => m.at)).toEqual(['2026-11-10T20:30:00.000Z']);
    await run.at('2026-11-15T17:58:00Z');
    expect(w.of(id, 'weekly_review').map((m) => m.at)).toEqual(['2026-11-15T18:00:00.000Z']);
    await run.ticker.stop();
  });

  it('sends the day-before bill reminder at 18:00 (Lagos), once', async () => {
    const w = await fakeWorld('2026-11-09T09:00:00Z', [{ phone: LAGOS_PHONE }]);
    const [id] = w.ids;
    const s = w.store.require(id);
    s.flags.subReminders = true;
    w.store.put(s);
    const run = await started(w, '2026-11-09T09:00:00Z');
    await run.at('2026-11-19T16:58:00Z'); // 17:58 in Lagos; the bill comes out on Fri 20 Nov
    expect(w.of(id, 'sub_reminder').map((m) => m.at)).toEqual(['2026-11-19T17:00:00.000Z']);
    await run.at('2026-11-19T17:30:00Z', 60); // an hour more of ticks: still just the one
    expect(w.of(id, 'sub_reminder')).toHaveLength(1);
    await run.ticker.stop();
  });

  it('sends the 18:00 event text the evening before a plan they told Stash about', async () => {
    const w = await fakeWorld('2026-11-09T09:00:00Z', [{ phone: UK_PHONE }]);
    const [id] = w.ids;
    await w.say(id, "I'm going out on Thursday");
    const run = await started(w, '2026-11-09T09:00:00Z');
    await run.at('2026-11-11T17:58:00Z');
    expect(w.of(id, 'event_eve').map((m) => m.at)).toEqual(['2026-11-11T18:00:00.000Z']);
    expect(w.of(id, 'eod_rebalance')).toEqual([]); // the event text was that day's one message
    await run.ticker.stop();
  });

  it('ends the trial by real time: notice, link, follow-up, then updates stop and a text gets the pay link', async () => {
    const w = await fakeWorld('2026-11-09T09:00:00Z', [{ phone: UK_PHONE }]);
    const [id] = w.ids;
    const s = w.store.require(id);
    s.profile.trialEndsAt = '2026-11-11T12:00:00.000Z';
    w.store.put(s);
    const run = await started(w, '2026-11-09T09:00:00Z');
    for (const day of ['2026-11-10', '2026-11-11', '2026-11-12']) await run.at(`${day}T17:58:00Z`);
    expect(w.of(id, 'trial').map((m) => m.at)).toEqual(['2026-11-10T18:00:00.000Z', '2026-11-11T18:00:00.000Z', '2026-11-12T18:00:00.000Z']);
    // From day 9 the trial is over: the Sunday review stays unsent...
    await run.at('2026-11-15T17:58:00Z');
    expect(w.of(id, 'weekly_review')).toEqual([]);
    // ...and a text now gets the link. The clock is wall time, so nobody had to move anything.
    vi.setSystemTime(z('2026-11-15T19:00:00Z'));
    await handleInbound(w.deps, { userId: id, text: 'hi', channel: 'simulator' });
    expect(w.of(id, 'trial').length).toBe(4);
    await run.ticker.stop();
  });
});

// ---------------------------------------------------------------------------
// Ticks do not overlap; stop clears the timer
// ---------------------------------------------------------------------------

describe('ticker mechanics', () => {
  it('a slow tick is never joined by the next one: later intervals skip while it runs', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(z('2026-11-15T17:58:00Z'));
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    let calls = 0;
    const w = await realWorld('2026-11-15T17:58:00Z', [{ phone: UK_PHONE }], {
      systemClock: true,
      wrapSend: (base) => async (userId, kind, text) => { if (kind === 'weekly_review') { calls++; await gate; } return base(userId, kind, text); },
    });
    // Hardening R6 (OPS-7): a per-person budget longer than the hang, so the TICK itself stays stuck and the ticker's own overlap guard
    // is what is tested here (the next test has the default budget).
    const ticker = createTicker({ deps: w.deps, opts: { ...NO_FEED, userBudgetMs: 60 * MIN } });
    ticker.start();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(2 * MIN + 5000); // the 18:00 tick starts and blocks inside send
    expect(calls).toBe(1);
    expect(ticker.busy()).toBe(true);
    await vi.advanceTimersByTimeAsync(5 * MIN); // five more intervals while it is stuck
    expect(calls).toBe(1);
    expect(await ticker.tick()).toBeNull(); // asking for one by hand is refused too
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(ticker.busy()).toBe(false);
    expect(w.of(w.ids[0], 'weekly_review')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(w.of(w.ids[0], 'weekly_review')).toHaveLength(1);
    await ticker.stop();
  });

  // Hardening R6 (OPS-7): with the default 30-second budget a person whose send hangs no longer holds the ticker: it moves on, later ticks
  // skip that person while their run is still going (never two at once), and the message still goes once.
  it('a person whose tick hangs: the tick moves on after the budget, later ticks skip them, and the message goes once', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(z('2026-11-15T17:58:00Z'));
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    let calls = 0;
    const w = await realWorld('2026-11-15T17:58:00Z', [{ phone: UK_PHONE }], {
      systemClock: true,
      wrapSend: (base) => async (userId, kind, text) => { if (kind === 'weekly_review') { calls++; await gate; } return base(userId, kind, text); },
    });
    const ticker = createTicker({ deps: w.deps, opts: NO_FEED });
    ticker.start();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(2 * MIN + 5000); // the 18:00 tick starts and blocks inside send
    expect(calls).toBe(1);
    await vi.advanceTimersByTimeAsync(31_000); // past the person's budget: the tick ends
    expect(ticker.busy()).toBe(false);
    await vi.advanceTimersByTimeAsync(5 * MIN); // five more ticks while the person's send is stuck: each skips them
    expect(calls).toBe(1);
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(w.of(w.ids[0], 'weekly_review')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(w.of(w.ids[0], 'weekly_review')).toHaveLength(1);
    await ticker.stop();
  });

  it('stop clears the timer, waits for a tick in flight and ticks no more; the interval is injectable', async () => {
    const w = await fakeWorld('2026-11-10T12:00:00Z', [{ phone: UK_PHONE }]);
    let ticks = 0;
    const ticker = createTicker({ deps: w.deps, intervalMs: 1000, opts: NO_FEED, now: () => { ticks++; return new Date(); } });
    ticker.start();
    ticker.start(); // a second start does not add a second timer
    await vi.advanceTimersByTimeAsync(3500);
    expect(ticks).toBe(4); // the first one at start, then 1s, 2s, 3s
    expect(vi.getTimerCount()).toBe(1);
    await ticker.stop();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(ticks).toBe(4);
  });

  it('stop waits for a tick still in flight', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(z('2026-11-15T17:59:30Z'));
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const w = await realWorld('2026-11-15T17:59:30Z', [{ phone: UK_PHONE }], {
      systemClock: true,
      wrapSend: (base) => async (userId, kind, text) => { if (kind === 'weekly_review') await gate; return base(userId, kind, text); },
    });
    const ticker = createTicker({ deps: w.deps, opts: NO_FEED });
    ticker.start();
    await vi.advanceTimersByTimeAsync(70_000); // 18:00:40: the review is stuck in send
    expect(ticker.busy()).toBe(true);
    let stopped = false;
    const stopping = ticker.stop().then(() => { stopped = true; });
    await vi.advanceTimersByTimeAsync(0);
    expect(stopped).toBe(false);
    release();
    await stopping;
    expect(stopped).toBe(true);
    expect(w.of(w.ids[0], 'weekly_review')).toHaveLength(1);
  });

  it('a failing tick is reported and the ticker keeps going', async () => {
    const w = await fakeWorld('2026-11-10T12:00:00Z', [{ phone: UK_PHONE }]);
    const errors: unknown[] = [];
    let boom = true;
    const ticker = createTicker({
      deps: w.deps, intervalMs: 1000, onError: (e) => errors.push(e),
      now: () => { if (boom) { boom = false; throw new Error('clock broke'); } return w.now(); },
    });
    ticker.start();
    await vi.advanceTimersByTimeAsync(2500);
    expect(errors).toHaveLength(1);
    expect(ticker.busy()).toBe(false);
    await ticker.stop();
  });

  it('one user failing in a tick does not stop the others', async () => {
    const logs: string[] = [];
    let bad = '';
    const w = await realWorld('2026-11-15T17:58:00Z', [{ phone: UK_PHONE, name: 'A' }, { phone: '+447700900124', name: 'B' }], {
      wrapSend: (base) => async (userId, kind, text) => { if (userId === bad) throw new Error('send failed'); return base(userId, kind, text); },
    });
    w.deps.log = (l) => logs.push(l);
    bad = w.ids[0];
    await tickAll(w.deps, w.now(), NO_FEED); // baseline
    w.setNow('2026-11-15T18:00:00Z');
    await tickAll(w.deps, w.now(), NO_FEED);
    expect(w.of(w.ids[1], 'weekly_review')).toHaveLength(1);
    expect(w.of(w.ids[0], 'weekly_review')).toHaveLength(0);
    expect(logs.some((l) => l.includes('send failed'))).toBe(true);
    // The failed slot was recorded first, so the next tick does not try it again.
    bad = '';
    w.setNow('2026-11-15T18:01:00Z');
    await tickAll(w.deps, w.now(), NO_FEED);
    expect(w.of(w.ids[0], 'weekly_review')).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Restart and double tick: nothing twice
// ---------------------------------------------------------------------------

describe('slot keys: a restart or a double tick never sends twice', () => {
  it('a double tick in the same minute (and a second at the same instant) sends once', async () => {
    const w = await realWorld('2026-11-15T17:00:00Z', [{ phone: UK_PHONE }]);
    const [id] = w.ids;
    await tickAll(w.deps, w.now(), NO_FEED); // first sight at 17:00
    w.setNow('2026-11-15T18:00:10Z');
    const a = await tickAll(w.deps, w.now(), NO_FEED);
    const b = await tickAll(w.deps, w.now(), NO_FEED);
    w.setNow('2026-11-15T18:00:50Z');
    const c = await tickAll(w.deps, w.now(), NO_FEED);
    expect(a.map((m) => m.kind)).toEqual(['weekly_review']);
    expect(b).toEqual([]);
    expect(c).toEqual([]);
    expect(w.of(id, 'weekly_review')).toHaveLength(1);
  });

  it('two ticks racing at the same instant (both started before either finishes) still send once', async () => {
    const w = await realWorld('2026-11-15T17:00:00Z', [{ phone: UK_PHONE }]);
    await tickAll(w.deps, w.now(), NO_FEED);
    w.setNow('2026-11-15T18:00:10Z');
    const [a, b] = await Promise.all([tickAll(w.deps, w.now(), NO_FEED), tickAll(w.deps, w.now(), NO_FEED)]);
    expect(a.length + b.length).toBe(1);
    expect(w.of(w.ids[0], 'weekly_review')).toHaveLength(1);
  });

  it('restart mid-day over the same store file: nothing already sent is sent again, nothing still due is lost', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ticker-restart-'));
    try {
      const file = join(dir, 'state.json');
      const one = await realWorld('2026-11-10T08:00:00Z', [{ phone: UK_PHONE }], { file });
      const [id] = one.ids;
      await one.say(id, 'daily on');
      await tickAll(one.deps, one.now(), NO_FEED); // 08:00 baseline
      one.setNow('2026-11-10T08:30:20Z');
      await tickAll(one.deps, one.now(), NO_FEED); // 08:30 reminder
      expect(one.of(id, 'daily_reminder')).toHaveLength(1);
      one.setNow('2026-11-10T20:30:20Z');
      await tickAll(one.deps, one.now(), NO_FEED); // 20:30 rebalance
      const before = sentOf(one, id).map(line);

      // The process dies and starts again at 20:31: new store, new deps, same file. Tick and tick again.
      const two = restart(file, '2026-11-10T20:31:00Z');
      await tickAll(two.deps, two.now(), NO_FEED);
      two.setNow('2026-11-10T20:31:40Z');
      await tickAll(two.deps, two.now(), NO_FEED);
      expect(sentOf(two, id).map(line)).toEqual(before);

      // A third start, at 08:29 next day, still owes the 08:30 reminder, once.
      const three = restart(file, '2026-11-11T08:29:00Z');
      await tickAll(three.deps, three.now(), NO_FEED);
      three.setNow('2026-11-11T08:30:05Z');
      await tickAll(three.deps, three.now(), NO_FEED);
      const four = restart(file, '2026-11-11T08:30:30Z');
      await tickAll(four.deps, four.now(), NO_FEED);
      expect(four.of(id, 'daily_reminder').map((m) => m.at)).toEqual(['2026-11-10T08:30:20.000Z', '2026-11-11T08:30:05.000Z']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('a restart just BEFORE a slot sends it once; a restart AFTER it was sent does not send it again', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ticker-restart-'));
    try {
      const file = join(dir, 'state.json');
      const one = await realWorld('2026-11-15T17:50:00Z', [{ phone: UK_PHONE }], { file });
      const [id] = one.ids;
      await tickAll(one.deps, one.now(), NO_FEED);
      const two = restart(file, '2026-11-15T17:59:00Z');
      await tickAll(two.deps, two.now(), NO_FEED);
      two.setNow('2026-11-15T18:00:30Z');
      await tickAll(two.deps, two.now(), NO_FEED);
      const three = restart(file, '2026-11-15T18:01:00Z');
      await tickAll(three.deps, three.now(), NO_FEED);
      expect(three.of(id, 'weekly_review')).toHaveLength(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('the slot record is saved before the message goes: a send that dies midway is not retried', async () => {
    let keyedAtSend: string[] | undefined;
    const holder: { w?: World } = {};
    const w = await realWorld('2026-11-15T17:00:00Z', [{ phone: UK_PHONE }], {
      wrapSend: (base) => async (userId, kind, text) => {
        if (kind === 'weekly_review') {
          // At the moment of sending, the store already says this slot is handled.
          keyedAtSend = [...(holder.w!.store.require(userId).flags.slotsFired ?? [])];
          throw new Error('process died');
        }
        return base(userId, kind, text);
      },
    });
    holder.w = w;
    w.deps.log = () => {};
    await tickAll(w.deps, w.now(), NO_FEED);
    w.setNow('2026-11-15T18:00:10Z');
    await tickAll(w.deps, w.now(), NO_FEED);
    expect(keyedAtSend).toContain(slotKey(w.ids[0], 'evening', '2026-11-15'));
    w.setNow('2026-11-15T18:01:10Z');
    await tickAll(w.deps, w.now(), NO_FEED);
    expect(w.of(w.ids[0], 'weekly_review')).toHaveLength(0);
  });

  it('the slot key alone stops a repeat, even when the older per-kind "already sent" flags are gone', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ticker-keys-'));
    try {
      const file = join(dir, 'state.json');
      const one = await realWorld('2026-11-15T17:00:00Z', [{ phone: UK_PHONE }], { file });
      const [id] = one.ids;
      await tickAll(one.deps, one.now(), NO_FEED);
      one.setNow('2026-11-15T18:00:10Z');
      await tickAll(one.deps, one.now(), NO_FEED);
      expect(one.of(id, 'weekly_review')).toHaveLength(1);
      const s = one.store.require(id);
      delete s.flags.reviewSentWeek;
      delete s.flags.lastProactiveDay;
      one.store.put(s);
      one.setNow('2026-11-15T18:01:10Z');
      await tickAll(one.deps, one.now(), NO_FEED); // a second tick, same process
      const two = restart(file, '2026-11-15T18:02:00Z'); // and a restart
      await tickAll(two.deps, two.now(), NO_FEED);
      expect(two.of(id, 'weekly_review')).toHaveLength(1);
      expect(two.store.require(id).flags.slotsFired).toContain(slotKey(id, 'evening', '2026-11-15'));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('existing users with no slot records get no flood on first boot, then run normally', async () => {
    const w = await realWorld('2026-11-10T20:40:00Z', [{ phone: UK_PHONE }, { phone: LAGOS_PHONE }]);
    for (const id of w.ids) await w.say(id, 'daily on');
    const before = w.ids.map((id) => w.store.require(id).outbox.length);
    expect(w.ids.every((id) => w.store.require(id).flags.slotsFired === undefined)).toBe(true);
    // First boot at 20:40: the London 20:30 rebalance is 10 minutes old and inside the grace window, but the
    // user has never been seen by the ticker, so nothing at all goes.
    const first = await tickAll(w.deps, w.now(), NO_FEED);
    expect(first).toEqual([]);
    expect(w.ids.map((id) => w.store.require(id).outbox.length)).toEqual(before);
    // From then on tomorrow's 08:30 reminder goes as normal.
    w.setNow('2026-11-11T08:29:30Z');
    await tickAll(w.deps, w.now(), NO_FEED);
    w.setNow('2026-11-11T08:30:10Z');
    const next = await tickAll(w.deps, w.now(), NO_FEED);
    expect(next.map((m) => `${m.userId === w.ids[0] ? 'uk' : 'ng'}:${m.kind}`)).toEqual(['uk:daily_reminder']);
  });

  it('a user who joins mid-day does not get that day\'s earlier slots', async () => {
    const w = await realWorld('2026-11-15T19:00:00Z', [{ phone: UK_PHONE }]);
    expect(await tickAll(w.deps, w.now(), NO_FEED)).toEqual([]); // the 18:00 review is an hour old
    expect(w.of(w.ids[0], 'weekly_review')).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Downtime: no backlog
// ---------------------------------------------------------------------------

describe('after downtime nothing is replayed', () => {
  async function twoUsers(start: string) {
    const w = await realWorld(start, [{ phone: UK_PHONE, name: 'Sam' }, { phone: LAGOS_PHONE, name: 'Ade' }]);
    for (const id of w.ids) await w.say(id, 'daily on');
    await tickAll(w.deps, w.now(), NO_FEED); // the last tick before the outage
    return w;
  }
  const quietFor = (w: World, id: string, tz: string) => {
    for (const m of sentOf(w, id)) expect(isQuietHours(new Date(m.at), tz), `${m.kind} ${m.at}`).toBe(false);
  };

  it('down 08:00 to 20:45: no 08:30 reminder, no 18:00 message; the 20:30 rebalance goes (London) and nothing for Lagos, whose 20:45 UTC is quiet hours', async () => {
    const w = await twoUsers('2026-11-10T08:00:30Z');
    const [uk, ng] = w.ids;
    const base = [uk, ng].map((id) => sentOf(w, id).length);
    w.setNow('2026-11-10T20:45:00Z');
    const out = await tickAll(w.deps, w.now(), NO_FEED);
    expect(out.map((m) => `${m.userId === uk ? 'uk' : 'ng'}:${m.kind}`)).toEqual(['uk:eod_rebalance']);
    expect([uk, ng].map((id) => sentOf(w, id).length)).toEqual([base[0] + 1, base[1]]);
    expect(w.of(uk, 'daily_reminder')).toEqual([]);
    quietFor(w, uk, LONDON);
    quietFor(w, ng, LAGOS);
  });

  it('12 hours of downtime (08:20 to 20:20): no backlog, at most one message per user, none in quiet hours', async () => {
    const w = await twoUsers('2026-11-10T08:20:00Z');
    w.setNow('2026-11-10T20:20:00Z');
    const out = await tickAll(w.deps, w.now(), NO_FEED);
    for (const id of w.ids) expect(out.filter((m) => m.userId === id).length).toBeLessThanOrEqual(1);
    expect(out).toEqual([]); // 20:20: the 08:30 and 18:00 slots are stale, 20:30 is still ahead
    w.setNow('2026-11-10T20:31:00Z');
    const eod = await tickAll(w.deps, w.now(), NO_FEED);
    expect(eod.map((m) => m.kind)).toEqual(['eod_rebalance']);
    quietFor(w, w.ids[0], LONDON);
    quietFor(w, w.ids[1], LAGOS);
  });

  it('12 hours down overnight (20:35 to 08:35): only the current morning reminder goes, once, and nothing from the night', async () => {
    const w = await twoUsers('2026-11-10T20:35:00Z');
    const [uk, ng] = w.ids;
    w.setNow('2026-11-11T08:35:00Z');
    const out = await tickAll(w.deps, w.now(), NO_FEED);
    // London: 08:30 reminder is 5 minutes old. Lagos (09:35 local): 65 minutes old, dropped.
    expect(out.map((m) => `${m.userId === uk ? 'uk' : 'ng'}:${m.kind}`)).toEqual(['uk:daily_reminder']);
    expect(sentOf(w, ng).filter((m) => m.at > '2026-11-10T20:35:01Z')).toEqual([]);
  });

  it('a day of downtime on a Sunday sends no review late at night and nothing the next morning for the missed one', async () => {
    const w = await twoUsers('2026-11-15T10:00:00Z');
    w.setNow('2026-11-15T22:00:00Z'); // 22:00 London: quiet hours, the 18:00 review is 4 hours old
    expect(await tickAll(w.deps, w.now(), NO_FEED)).toEqual([]);
    w.setNow('2026-11-16T09:00:00Z');
    const out = await tickAll(w.deps, w.now(), NO_FEED);
    expect(out.filter((m) => m.kind === 'weekly_review')).toEqual([]);
    expect(w.ids.map((id) => sentOf(w, id).filter((m) => m.kind === 'weekly_review').length)).toEqual([0, 0]);
  });

  it('only one message slot sends in a tick even when two are current (a wider window, tests only): the day-before reminder, not also the 20:30 rebalance', async () => {
    const w = await realWorld('2026-11-19T16:00:00Z', [{ phone: LAGOS_PHONE }]);
    const [id] = w.ids;
    await w.say(id, 'daily on');
    const s = w.store.require(id);
    s.flags.subReminders = true;
    w.store.put(s);
    await tickAll(w.deps, w.now(), { ...NO_FEED, graceMinutes: 200 }); // 17:00 Lagos: first sight
    // The service was down over 18:00 and 20:30 Lagos. 19:45Z is 20:45 Lagos: both slots are current with a wide window.
    w.setNow('2026-11-19T19:45:00Z');
    const out = await tickAll(w.deps, w.now(), { ...NO_FEED, graceMinutes: 200 });
    expect(out.map((m) => m.kind)).toEqual(['sub_reminder']);
    expect(w.of(id, 'eod_rebalance')).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Time zones and the London clock changes: same messages as the simulator, none twice, none lost
// ---------------------------------------------------------------------------

describe('time zones and clock changes', () => {
  /** What a user gets over a stretch: stepped minute by minute on the real-clock path, and, as a twin, on the virtual clock. */
  async function realRun(startIso: string, endIso: string, phone: string, extras: (w: World, id: string) => Promise<void>) {
    const w = await realWorld(startIso, [{ phone }]);
    const id = w.ids[0];
    await w.say(id, 'daily on');
    await extras(w, id);
    await tickAll(w.deps, w.now(), NO_FEED); // first sight
    for (let t = z(startIso).getTime() + MIN; t <= z(endIso).getTime(); t += MIN) {
      w.setNow(new Date(t).toISOString());
      await tickAll(w.deps, w.now(), NO_FEED);
    }
    return sentOf(w, id);
  }
  async function virtualRun(startIso: string, endIso: string, phone: string, extras: (w: World, id: string) => Promise<void>) {
    const store = createStore();
    const clock = createClock(startIso);
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone, personaId: 'sam', consent: true });
    for (const q of store.require(userId).questions) q.status = 'answered';
    store.put(store.require(userId));
    await handleInbound(deps, { userId, text: 'daily on', channel: 'simulator' });
    await extras({ store, deps, ids: [userId], setNow: () => {}, now: () => clock.now(), say: (i, t) => handleInbound(deps, { userId: i, text: t, channel: 'simulator' }), of: () => [] }, userId);
    await advanceTo(deps, z(endIso), NO_FEED);
    return store.require(userId).outbox.filter(proactive);
  }
  const noExtras = async () => {};

  it('Lagos: stepped minute by minute, the real clock sends exactly what the simulator sends, at the same times', async () => {
    const real = await realRun('2026-11-13T20:00:00Z', '2026-11-16T12:00:00Z', LAGOS_PHONE, noExtras);
    const virt = await virtualRun('2026-11-13T20:00:00Z', '2026-11-16T12:00:00Z', LAGOS_PHONE, noExtras);
    expect(real.map(line)).toEqual(virt.map(line));
    expect(real.map((m) => m.kind)).toContain('weekly_review');
    expect(real.find((m) => m.kind === 'weekly_review')?.at).toBe('2026-11-15T17:00:00.000Z'); // 18:00 Lagos
  }, 30_000);

  for (const c of [
    { name: 'London, clocks go back (Sun 25 Oct 2026)', start: '2026-10-23T20:00:00Z', end: '2026-10-27T10:00:00Z', sunday: '2026-10-25', review: '2026-10-25T18:00:00.000Z', sat: '2026-10-24', satReminder: '2026-10-24T07:30:00.000Z' },
    { name: 'London, clocks go forward (Sun 29 Mar 2026)', start: '2026-03-27T20:00:00Z', end: '2026-03-31T10:00:00Z', sunday: '2026-03-29', review: '2026-03-29T17:00:00.000Z', sat: '2026-03-28', satReminder: '2026-03-28T08:30:00.000Z' },
  ]) {
    it(`${c.name}: the same messages as the simulator, each exactly once, none in the repeated or missing hour, none lost`, async () => {
      const extras = async (w: World, id: string) => { await w.say(id, "I'm going out on Monday"); };
      const real = await realRun(c.start, c.end, UK_PHONE, extras);
      const virt = await virtualRun(c.start, c.end, UK_PHONE, extras);
      expect(real.map(line)).toEqual(virt.map(line));
      // Every message exactly once: no two of the same kind on the same local day.
      const keys = real.map((m) => `${m.kind}|${toLocalIsoDay(new Date(m.at), LONDON)}`);
      expect(new Set(keys).size).toBe(keys.length);
      // The Sunday review of the clock-change day went at 18:00 London, the Saturday reminder at 08:30 London.
      expect(real.filter((m) => m.kind === 'weekly_review').map((m) => m.at)).toEqual([c.review]);
      expect(real.filter((m) => m.kind === 'daily_reminder').map((m) => m.at)).toContain(c.satReminder);
      // Nothing is sent between 00:00 and 03:00 local, which holds the repeated / skipped hour.
      for (const m of real) {
        const p = localParts(new Date(m.at), LONDON);
        expect(p.hour, `${m.kind} ${m.at}`).toBeGreaterThanOrEqual(8);
        expect(isQuietHours(new Date(m.at), LONDON)).toBe(false);
      }
      // Every day has its 08:30 reminder (nothing lost on the short day, nothing doubled on the long one).
      const reminders = real.filter((m) => m.kind === 'daily_reminder').map((m) => toLocalIsoDay(new Date(m.at), LONDON));
      expect(reminders).toContain(c.sunday);
    }, 60_000);
  }

  it('ticks straight through the repeated hour (00:55 to 02:05 London on 25 Oct) send nothing and record nothing new', async () => {
    const w = await realWorld('2026-10-24T22:00:00Z', [{ phone: UK_PHONE }]);
    await w.say(w.ids[0], 'daily on');
    await tickAll(w.deps, w.now(), NO_FEED);
    const keys = () => (w.store.require(w.ids[0]).flags.slotsFired ?? []).length;
    // 23:55Z Sat is 00:55 BST; the clocks go back at 01:00Z, so 01:00 BST happens again as 01:00 GMT.
    w.setNow('2026-10-24T23:55:00Z');
    await tickAll(w.deps, w.now(), NO_FEED);
    const k = keys();
    for (let t = z('2026-10-24T23:55:00Z').getTime(); t <= z('2026-10-25T01:05:00Z').getTime(); t += MIN) {
      w.setNow(new Date(t).toISOString());
      const out = await tickAll(w.deps, w.now(), NO_FEED);
      expect(out, new Date(t).toISOString()).toEqual([]);
    }
    expect(keys()).toBe(k + 0);
  }, 30_000);
});

// ---------------------------------------------------------------------------
// Rework round 1: the trial pay link survives downtime; missed days' bank data still lands
// ---------------------------------------------------------------------------

describe('the trial pay link is not lost to downtime', () => {
  /** A London trial user ending Wed 11 Nov, daily messages on, ticked up to the evening before the last day. */
  async function trialWorld() {
    const w = await realWorld('2026-11-09T09:00:30Z', [{ phone: UK_PHONE }]);
    const [id] = w.ids;
    const s = w.store.require(id);
    s.profile.trialEndsAt = '2026-11-11T12:00:00.000Z';
    w.store.put(s);
    await w.say(id, 'daily on');
    await tickAll(w.deps, w.now(), NO_FEED);
    w.setNow('2026-11-10T18:00:10Z');
    await tickAll(w.deps, w.now(), NO_FEED); // "your free week ends tomorrow ... I'll send the link tomorrow"
    expect(w.of(id, 'trial')).toHaveLength(1);
    w.setNow('2026-11-11T17:50:00Z');
    await tickAll(w.deps, w.now(), NO_FEED); // the last tick before the outage
    return { w, id };
  }

  it('down 17:50 to 18:50 on the last day: the link goes at the first tick after recovery, once, as that day\'s one message', async () => {
    const { w, id } = await trialWorld();
    w.setNow('2026-11-11T18:50:00Z'); // 50 minutes late: past the grace window
    const out = await tickAll(w.deps, w.now(), NO_FEED);
    expect(out.map((m) => m.kind)).toEqual(['trial']);
    expect(out[0].text).toContain('Your free week ends today');
    expect(w.store.require(id).flags.trialLinkSent).toBe(true);
    expect(w.store.require(id).flags.lastProactiveDay).toBe('2026-11-11');
    // Later ticks that evening add nothing: not the link again, and no 20:30 rebalance on top of it.
    w.setNow('2026-11-11T18:51:00Z');
    expect(await tickAll(w.deps, w.now(), NO_FEED)).toEqual([]);
    w.setNow('2026-11-11T20:31:00Z');
    expect(await tickAll(w.deps, w.now(), NO_FEED)).toEqual([]);
    expect(w.of(id, 'trial')).toHaveLength(2);
    // The day after, the follow-up really is a second send of the link.
    w.setNow('2026-11-12T18:00:10Z');
    const next = await tickAll(w.deps, w.now(), NO_FEED);
    expect(next.map((m) => m.kind)).toEqual(['trial']);
    expect(next[0].text).toContain('here\'s the link again');
  });

  it('back during the day but still before 18:00: nothing early; the on-time slot sends it', async () => {
    const { w, id } = await trialWorld();
    w.setNow('2026-11-11T17:59:00Z');
    expect(await tickAll(w.deps, w.now(), NO_FEED)).toEqual([]);
    w.setNow('2026-11-11T18:00:10Z');
    expect((await tickAll(w.deps, w.now(), NO_FEED)).map((m) => m.kind)).toEqual(['trial']);
    expect(w.of(id, 'trial')).toHaveLength(2);
  });

  it('recovered only in quiet hours: nothing is sent at night, and the next day\'s message is the first link, not "again"', async () => {
    const { w, id } = await trialWorld();
    w.setNow('2026-11-11T22:00:00Z');
    expect(await tickAll(w.deps, w.now(), NO_FEED)).toEqual([]);
    w.setNow('2026-11-12T07:30:00Z');
    expect(await tickAll(w.deps, w.now(), NO_FEED)).toEqual([]); // quiet hours still
    w.setNow('2026-11-12T18:00:10Z');
    const out = await tickAll(w.deps, w.now(), NO_FEED);
    expect(out.map((m) => m.kind)).toEqual(['trial']);
    expect(out[0].text).not.toContain('again');
    expect(out[0].text).toMatch(/free week has ended/i);
    expect(out[0].text).toMatch(/https?:\/\//);
    expect(w.store.require(id).flags.trialLinkSent).toBe(true);
    expect(w.of(id, 'trial')).toHaveLength(2);
  });

  it('the whole last day missed: nothing on the day after the outage until 18:00, then a link that does not say "again"', async () => {
    const { w, id } = await trialWorld();
    w.setNow('2026-11-12T09:00:00Z'); // back on day 8, nothing was sent on the last day
    expect((await tickAll(w.deps, w.now(), NO_FEED)).filter((m) => m.kind === 'trial')).toEqual([]);
    w.setNow('2026-11-12T18:00:10Z');
    const out = await tickAll(w.deps, w.now(), NO_FEED);
    const trial = out.filter((m) => m.kind === 'trial');
    expect(trial).toHaveLength(1);
    expect(trial[0].text).not.toContain('again');
    expect(w.store.require(id).flags.trialLinkSent).toBe(true);
    // And it is sent once: a repeat tick or a later one adds nothing.
    w.setNow('2026-11-12T18:00:50Z');
    expect(await tickAll(w.deps, w.now(), NO_FEED)).toEqual([]);
  });

  it('a user who already paid or is paused is never sent a catch-up link', async () => {
    const { w, id } = await trialWorld();
    const s = w.store.require(id);
    s.profile.paidAt = '2026-11-11T10:00:00.000Z';
    w.store.put(s);
    w.setNow('2026-11-11T18:50:00Z');
    expect((await tickAll(w.deps, w.now(), NO_FEED)).filter((m) => m.kind === 'trial')).toEqual([]);
  });
});

describe('missed days of bank data land after downtime, silently', () => {
  it('down 9 Nov 21:00 to 20 Nov 09:00: the same transactions as the simulator, and no extra messages', async () => {
    const w = await realWorld('2026-11-09T09:00:00Z', [{ phone: UK_PHONE }]);
    const [id] = w.ids;
    await tickAll(w.deps, w.now()); // first sight (everyday spending on, as in production)
    w.setNow('2026-11-09T13:00:30Z');
    await tickAll(w.deps, w.now());
    w.setNow('2026-11-09T21:00:00Z');
    await tickAll(w.deps, w.now());
    const outboxBefore = w.store.require(id).outbox.length;

    w.setNow('2026-11-20T09:00:00Z');
    const out = await tickAll(w.deps, w.now());
    expect(out).toEqual([]);
    expect(w.store.require(id).outbox.length).toBe(outboxBefore);

    // The simulator over the same stretch.
    const vs = createStore();
    const vc = createClock('2026-11-09T09:00:00Z');
    const vdeps: Deps = { store: vs, clock: vc, llm: null, send: createRecordingSender(vs, vc) };
    const { userId } = await onboardUser(vdeps, { name: 'Sam', phone: UK_PHONE, personaId: 'sam', consent: true });
    await advanceTo(vdeps, z('2026-11-20T09:00:00Z'));
    const ids = (s: Store, u: string) => s.require(u).txns.map((t) => t.id).sort();
    expect(ids(w.store, id)).toEqual(ids(vs, userId));
    // The two the probe found missing: the 10 Nov pay and the 15 Nov phone bill.
    const txns = w.store.require(id).txns;
    expect(txns.some((t) => t.date === '2026-11-10' && t.amount > 0 && /SMITH/.test(t.description))).toBe(true);
    expect(txns.some((t) => t.date === '2026-11-15' && /THREE/.test(t.description))).toBe(true);

    // Today's own feed still lands at 13:00 and the totals keep matching.
    w.setNow('2026-11-20T13:00:30Z');
    await tickAll(w.deps, w.now());
    await advanceTo(vdeps, z('2026-11-20T14:00:00Z'));
    expect(ids(w.store, id)).toEqual(ids(vs, userId));
  }, 30_000);

  it('a restart the same day does not backfill anything (no gap, no change)', async () => {
    const w = await realWorld('2026-11-12T09:00:00Z', [{ phone: UK_PHONE }]);
    const [id] = w.ids;
    await tickAll(w.deps, w.now());
    w.setNow('2026-11-12T13:00:30Z');
    await tickAll(w.deps, w.now());
    const n = w.store.require(id).txns.length;
    w.setNow('2026-11-13T09:00:00Z');
    await tickAll(w.deps, w.now());
    expect(w.store.require(id).txns.length).toBe(n); // 13 Nov's feed is not due until 13:00
  });
});
