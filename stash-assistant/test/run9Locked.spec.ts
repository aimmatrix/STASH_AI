// Run 9 task 20.3 (R4): with BANK_REQUIRED=1, a person locked out after the grace period gets nothing proactive but the re-link messages
// (bankRequiredTick's one line a day in the grace period). No free-week message, no billing note (a note that fell due while locked is
// settled, never sent later, as STOP settles them), no daily or Sunday message. STOP, START and HELP still reply. With BANK_REQUIRED
// unset, everything is as before. Every bank call goes through the fake bank; clocks are the virtual clock.
import fastify from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, localAt, toLocalIsoDay } from '../src/clock';
import { handleInbound } from '../src/brain/router';
import { bankStanding } from '../src/brain/bankRequired';
import { advanceTo } from '../src/scheduler/scheduler';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { pastDueOwed } from '../src/billing/subscription';
import * as lc from '../src/copy/linking';
import { optedBackIn } from '../src/copy/replies';
import type { OutboundMessage, UserState } from '../src/types';
import { bankWorld, TL_ROTATED, type BankWorld } from './support/fakeBank';

const MON = '2026-11-09'; // a Monday
const at = (day: string, hhmm: string) => localAt(day, hhmm).toISOString();
const D = (n: number) => addDays(MON, n);
const spy = { fetch: vi.fn() };
let realFetch: typeof fetch;
const TOUCHED = ['BANK_REQUIRED', 'RELINK_GRACE_DAYS'];
let saved: Record<string, string | undefined> = {};
const setEnv = (vars: Record<string, string | undefined>) => {
  for (const [k, v] of Object.entries(vars)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
};

beforeEach(() => {
  realFetch = globalThis.fetch; globalThis.fetch = spy.fetch as unknown as typeof fetch; spy.fetch.mockReset();
  saved = Object.fromEntries(TOUCHED.map((k) => [k, process.env[k]]));
  setEnv(Object.fromEntries(TOUCHED.map((k) => [k, undefined])));
});
afterEach(() => {
  globalThis.fetch = realFetch;
  setEnv(saved);
  expect(spy.fetch).not.toHaveBeenCalled();
});

const state = (w: BankWorld) => w.store.require(w.userId);
const say = (w: BankWorld, text: string) => handleInbound(w.deps, { userId: w.userId, text, channel: 'simulator' });
const dayOf = (m: OutboundMessage) => toLocalIsoDay(new Date(m.at));
const kinds = (ms: readonly OutboundMessage[]) => ms.map((m) => m.kind);
const edit = (w: BankWorld, f: (s: UserState) => void) => { const s = state(w); f(s); w.store.put(s); };

/**
 * Linked Monday morning; the bank says the consent ended at the 13:00 read the same day (grace day 1). Day 8
 * (D(7)) is the first locked day. `trial`: unpaid, the free week ends on D(10). `paying`: a live subscription.
 */
async function broken(o: { trial?: boolean; paying?: boolean } = {}): Promise<{ w: BankWorld; start: number }> {
  const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), ...(o.trial ? { paid: false } : {}) });
  edit(w, (s) => {
    if (o.trial) s.profile.trialEndsAt = at(D(10), '23:00');
    if (o.paying) s.profile.subscription = { subscriptionId: 'sub_test', status: 'active', cancelAtPeriodEnd: false, eventAt: 1, currentPeriodEnd: at(D(40), '00:00') };
  });
  const start = state(w).outbox.length;
  w.bank.mode = 'revoked';
  await advanceTo(w.deps, localAt(MON, '13:30'));
  return { w, start };
}

/** The card failed on day 9 (D(8)), while locked: one "payment didn't go through" note is owed for invoice in_1. */
const cardFails = (w: BankWorld) => edit(w, (s) => { Object.assign(s.profile.subscription!, { status: 'past_due', pastDueKey: 'in_1' }); });

async function relink(w: BankWorld, when: string): Promise<void> {
  const token = state(w).bank!.relinkToken!;
  const server = fastify();
  await server.register(formbody);
  registerLinkRoutes(server, { deps: w.deps, providers: w.deps.bank!.providers, env: w.env, baseUrl: 'https://stash.test' });
  w.setNow(when);
  await server.inject({ method: 'GET', url: `/link/${token}` });
  w.bank.mode = 'ok';
  w.bank.refreshToken = TL_ROTATED;
  expect((await server.inject({ method: 'GET', url: `/link/${token}/back?code=fresh&state=${token}` })).body).toContain('Bank linked again');
  await server.close();
}

describe('BANK_REQUIRED=1: a locked person gets only the re-link messages', () => {
  beforeEach(() => setEnv({ BANK_REQUIRED: '1' }));

  it('the grace days send the re-link line; once locked, no daily message, no Sunday review, nothing at all', async () => {
    const { w, start } = await broken();
    await advanceTo(w.deps, localAt(D(6), '23:00'));
    const grace = state(w).outbox.slice(start);
    // The re-link line went on each of the 7 grace days.
    expect(grace.filter((m) => m.text.includes('/link/')).map(dayOf)).toEqual([0, 1, 2, 3, 4, 5, 6].map(D));
    edit(w, (s) => { s.profile.dailyReminders = true; }); // the 08:30 daily message is on from now
    const before = state(w).outbox.length;
    await advanceTo(w.deps, localAt(D(14), '23:00')); // two weeks locked, a Sunday (D(13)) among them
    expect(bankStanding(state(w), w.clock.now()).kind).toBe('locked');
    expect(state(w).outbox.slice(before)).toEqual([]);
    // A text still gets the re-link step.
    const reply = await say(w, 'how am I doing');
    expect(reply[0].kind).toBe('link');
    expect(reply[0].text).toContain(`https://stash.test/link/${state(w).bank!.relinkToken}`);
  });

  it('no free-week message while locked (the notice and the pay link both fall on locked days)', async () => {
    const { w } = await broken({ trial: true });
    await advanceTo(w.deps, localAt(D(6), '23:00'));
    const before = state(w).outbox.length;
    await advanceTo(w.deps, localAt(D(12), '23:00'));
    expect(kinds(state(w).outbox.slice(before))).not.toContain('trial');
    expect(state(w).outbox.slice(before)).toEqual([]);
  });

  it('a billing note that fell due while locked is settled: not sent while locked, not sent after the re-link', async () => {
    const { w } = await broken({ paying: true });
    await advanceTo(w.deps, localAt(D(8), '10:00'));
    cardFails(w);
    const before = state(w).outbox.length;
    await advanceTo(w.deps, localAt(D(10), '23:00'));
    expect(state(w).outbox.slice(before)).toEqual([]);
    expect(pastDueOwed(state(w).profile.subscription!)).toBeUndefined();
    expect(state(w).profile.subscription!.pastDueNotified).toContain('in_1');
    // Re-linked: everything works again, and the settled note never goes.
    await relink(w, at(D(11), '10:00'));
    expect(bankStanding(state(w), w.clock.now()).kind).toBe('linked');
    await advanceTo(w.deps, localAt(D(14), '23:00'));
    expect(kinds(state(w).outbox.slice(before))).not.toContain('billing');
  });

  it('STOP, START and HELP still reply while locked', async () => {
    const { w } = await broken();
    await advanceTo(w.deps, localAt(D(8), '10:00'));
    expect(bankStanding(state(w), w.clock.now()).kind).toBe('locked');
    expect((await say(w, 'help')).map((m) => m.text)).toEqual([lc.relinkLockedHelp()]);
    expect((await say(w, 'STOP'))[0].kind).toBe('optout');
    expect(state(w).profile.stopped).toBeTruthy();
    expect((await say(w, 'START')).map((m) => m.text)).toEqual([optedBackIn()]);
    expect(state(w).profile.stopped).toBeFalsy();
    expect((await say(w, 'how am I doing'))[0].kind).toBe('link');
  });
});

describe('BANK_REQUIRED unset: as before', () => {
  it('the same broken link and failed card: the billing note goes, and the evening messages carry on', async () => {
    const { w } = await broken({ paying: true });
    await advanceTo(w.deps, localAt(D(8), '10:00'));
    cardFails(w);
    const before = state(w).outbox.length;
    await advanceTo(w.deps, localAt(D(8), '23:00'));
    const sent = state(w).outbox.slice(before);
    expect(kinds(sent)).toContain('billing');
    expect(pastDueOwed(state(w).profile.subscription!)).toBeUndefined();
  });

  it('the free week: its messages go on a broken link', async () => {
    const { w } = await broken({ trial: true });
    const before = state(w).outbox.length;
    await advanceTo(w.deps, localAt(D(11), '23:00'));
    expect(kinds(state(w).outbox.slice(before))).toContain('trial');
  });
});
