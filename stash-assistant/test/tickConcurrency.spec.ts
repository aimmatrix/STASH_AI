// Hardening R6 (OPS-7): tickAll runs people TICK_CONCURRENCY at a time, each with a time budget, so one slow bank cannot hold everyone.
import { describe, expect, it } from 'vitest';
import { createClock } from '../src/clock';
import { createStore, newUserState } from '../src/store/store';
import { tickAll, TICK_CONCURRENCY, TICK_USER_BUDGET_MS } from '../src/scheduler/scheduler';
import { opsCounts, resetOpsCounts } from '../src/opsCounters';
import type { Deps, OutboundMessage } from '../src/types';

const NOW = '2026-11-17T09:00:00.000Z';

function world(n: number) {
  const store = createStore();
  for (let i = 0; i < n; i++) {
    store.put(newUserState({
      userId: `u_${String(i).padStart(3, '0')}`, name: 'Pat', phone: `+4477009${String(i).padStart(5, '0')}`, personaId: 'sam', tz: 'Europe/London',
      dailyReminders: false, paused: false, consentAt: NOW, joinedAt: NOW,
    }, []));
  }
  const logs: string[] = [];
  const deps = { store, clock: createClock(NOW), llm: null, send: async () => { throw new Error('not used'); }, log: (l: string) => logs.push(l) } as unknown as Deps;
  return { deps, logs, ids: store.list().map((s) => s.profile.userId) };
}

const msg = (userId: string): OutboundMessage => ({ id: `m_${userId}`, userId, kind: 'reply', text: `hi ${userId}`, at: NOW });

describe('R6 OPS-7: tickAll with a small concurrency and a per-person budget', () => {
  it('50 people, one whose tick never resolves: the other 49 finish within one tick, in the store\'s order', async () => {
    const { deps, logs, ids } = world(50);
    resetOpsCounts();
    const stuck = ids[2]!;
    let active = 0;
    let most = 0;
    const ran: string[] = [];
    const runUser = async (userId: string) => {
      ran.push(userId);
      active += 1;
      most = Math.max(most, active);
      try {
        if (userId === stuck) await new Promise(() => {}); // a bank that never answers
        await new Promise((r) => setTimeout(r, 2));
        return [msg(userId)];
      } finally {
        active -= 1;
      }
    };
    const t0 = Date.now();
    const out = await tickAll(deps, deps.clock.now(), { runUser, userBudgetMs: 150 });
    expect(Date.now() - t0).toBeLessThan(5_000);
    expect(out.map((m) => m.userId)).toEqual(ids.filter((id) => id !== stuck));
    expect(new Set(ran)).toEqual(new Set(ids));
    expect(most).toBeLessThanOrEqual(TICK_CONCURRENCY);
    expect(most).toBeGreaterThan(1);
    expect(opsCounts().tickUserTimeouts).toBe(1);
    expect(logs.some((l) => /^tick for \S+ passed 0 s; moved on \(it finishes in the background\)$/.test(l))).toBe(true);
    expect(logs.some((l) => /^tick: 50 users in \d+ ms, 1 past the/.test(l))).toBe(true);
    for (const l of logs) expect(l).not.toContain(stuck); // masked

    // The next tick skips the person still running (never two ticks for one person at once); everyone else runs again.
    ran.length = 0;
    const again = await tickAll(deps, deps.clock.now(), { runUser, userBudgetMs: 150 });
    expect(ran).not.toContain(stuck);
    expect(again).toHaveLength(49);
    expect(logs.some((l) => /still running from an earlier tick/.test(l))).toBe(true);
  });

  it('a person whose tick throws is logged and the rest still run', async () => {
    const { deps, logs, ids } = world(6);
    const out = await tickAll(deps, deps.clock.now(), {
      runUser: async (userId) => { if (userId === ids[0]) throw new Error('boom'); return [msg(userId)]; },
    });
    expect(out.map((m) => m.userId)).toEqual(ids.slice(1));
    expect(logs.some((l) => l.startsWith('tick failed for '))).toBe(true);
  });

  it('a person who finishes late is ticked again once their earlier run settles', async () => {
    const { deps, ids } = world(3);
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    let calls = 0;
    const runUser = async (userId: string) => {
      if (userId === ids[1]) { calls += 1; if (calls === 1) await gate; }
      return [msg(userId)];
    };
    await tickAll(deps, deps.clock.now(), { runUser, userBudgetMs: 50 });
    release();
    await new Promise((r) => setTimeout(r, 10));
    const out = await tickAll(deps, deps.clock.now(), { runUser, userBudgetMs: 50 });
    expect(out.map((m) => m.userId)).toEqual(ids);
    expect(calls).toBe(2);
  });

  it('the defaults are the agreed ones', () => {
    expect(TICK_CONCURRENCY).toBe(4);
    expect(TICK_USER_BUDGET_MS).toBe(30_000);
  });
});
