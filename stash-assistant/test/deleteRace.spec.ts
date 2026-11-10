// Task 5.3 rework: a scheduled slot or catch-up that is waiting (on the bank, or on a send) when the person says "delete my data"
// must not put the old copy of the person back when it finishes. The record it worked on is no longer the stored one, so the
// work is dropped: nothing is saved, nothing is reported as sent, and the person stays deleted.
import { describe, expect, it } from 'vitest';
import { fireDue, tickAll } from '../src/scheduler/scheduler';
import { handleInbound } from '../src/brain/router';
import { localAt } from '../src/clock';
import { createProviders } from '../src/bank';
import type { OutboundMessage } from '../src/types';
import { bankWorld } from './support/fakeBank';

const MON = '2026-11-09T09:00:00Z';
const LONDON = 'Europe/London';

function gate() {
  let open!: () => void;
  const promise = new Promise<void>((r) => { open = r; });
  let hits = 0;
  return { promise, open, hit: () => { hits++; }, hits: () => hits };
}
async function until(cond: () => boolean): Promise<void> {
  for (let i = 0; i < 400 && !cond(); i++) await new Promise((r) => setTimeout(r, 5));
  expect(cond()).toBe(true);
}
const deleteEverything = async (w: { deps: Parameters<typeof handleInbound>[0]; userId: string }) => {
  await handleInbound(w.deps, { userId: w.userId, text: 'delete my data', channel: 'simulator' });
  await handleInbound(w.deps, { userId: w.userId, text: 'DELETE', channel: 'simulator' });
};

describe('a slot that is waiting on the bank when the person deletes their data', () => {
  it('runSlot (13:00 feed): the record is not put back, and nothing is sent afterwards', async () => {
    const w = await bankWorld({ clock: 'virtual', start: MON });
    const g = gate();
    // The fake bank's /transactions answers only once the gate opens.
    const gated = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('/transactions')) { g.hit(); await g.promise; }
      return w.bank.fetch(input, init);
    }) as typeof fetch;
    w.deps.bank = { providers: createProviders(w.env, gated, () => w.clock.now()), vault: w.deps.bank!.vault };
    const sentBefore = w.store.require(w.userId).outbox.length;

    const run = fireDue(w.deps, w.userId, localAt('2026-11-10', '13:00', LONDON));
    await until(() => g.hits() > 0);
    await deleteEverything(w);
    expect(w.store.get(w.userId)).toBeUndefined();
    g.open();
    const out = await run;

    expect(out).toEqual([]);
    expect(w.store.get(w.userId)).toBeUndefined(); // the person is still deleted
    expect(w.store.list().some((u) => u.profile.userId === w.userId)).toBe(false);
    void sentBefore;
  });
});

describe('a catch-up that is waiting on a send when the person deletes their data', () => {
  it('runCatchUp (real clock, after downtime): the record is not put back, and the result reports nothing sent', async () => {
    const w = await bankWorld({ clock: 'real', start: '2026-11-15T10:00:00Z', paid: false });
    // Unpaid, trial ending Mon 16 Nov: on Sun 15 Nov the notice is owed, and it goes at the first tick after a missed 18:00.
    const s = w.store.require(w.userId);
    s.profile.trialEndsAt = '2026-11-16T12:00:00.000Z';
    w.store.put(s);
    const g = gate();
    const sends: string[] = [];
    const realSend = w.deps.send;
    w.deps.send = (async (userId: string, kind: string, text: string): Promise<OutboundMessage> => {
      if (kind !== 'trial') return realSend(userId, kind as never, text); // the delete confirmation is not held up
      g.hit();
      await g.promise;
      sends.push(kind);
      return { id: 'm1', userId, kind, text, at: '2026-11-15T19:00:00.000Z' } as OutboundMessage;
    }) as typeof w.deps.send;
    await tickAll(w.deps, new Date('2026-11-15T10:00:00Z'), { everyday: false }); // first sight
    w.setNow('2026-11-15T19:00:00Z');
    const run = tickAll(w.deps, new Date('2026-11-15T19:00:00Z'), { everyday: false });
    await until(() => g.hits() > 0);
    await deleteEverything(w);
    expect(w.store.get(w.userId)).toBeUndefined();
    g.open();
    const out = await run;

    expect(out).toEqual([]);
    expect(w.store.get(w.userId)).toBeUndefined();
    // Later ticks have nobody to message.
    expect(await tickAll(w.deps, new Date('2026-11-16T18:00:00Z'), { everyday: false })).toEqual([]);
  });
});
