// Run 9 task 22.1 (191): no charge while locked out. Rides on BANK_REQUIRED (no switch of its own).
//   - The 7 grace days change nothing. Once locked, a live subscription's collection is paused with no end (once), recorded on
//     sub.bankPause, and only then does the lock message say payments are paused.
//   - Re-linking (or removing the broken bank while another works) resumes it once, clears the record, and the confirmation says so in
//     one line. A founder pause is never ended early.
//   - A failed call is retried on a later tick (BANK_PAUSE_RETRY_MS), logged without secrets, and the person is never told twice.
//   - No provider method: no call and no claim. BANK_REQUIRED unset: nothing. The free week keeps counting while locked.
// The tick is syncBankPause called directly (the scheduler line is added by the orchestrator). No network: the provider is a fake.
import fastify from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, localAt } from '../src/clock';
import { handleInbound } from '../src/brain/router';
import { bankStanding } from '../src/brain/bankRequired';
import { advanceTo } from '../src/scheduler/scheduler';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { BANK_PAUSE_RETRY_MS, LOCK_FREEZES_TRIAL, syncBankPause } from '../src/billing/bankPause';
import { founderPausePlan, settleFounderPause } from '../src/billing/founderPause';
import { founderListFrom, setFounderList } from '../src/billing/founders';
import * as lc from '../src/copy/linking';
import type { Deps, UserState } from '../src/types';
import { bankWorld, TL_ROTATED, type BankWorld } from './support/fakeBank';

const MON = '2026-11-09'; // a Monday
const at = (day: string, hhmm: string) => localAt(day, hhmm).toISOString();
const D = (n: number) => addDays(MON, n);
const spy = { fetch: vi.fn() };
let realFetch: typeof fetch;
const TOUCHED = ['BANK_REQUIRED', 'RELINK_GRACE_DAYS', 'MULTI_BANK_ENABLED'];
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
const edit = (w: BankWorld, f: (s: UserState) => void) => { const s = state(w); f(s); w.store.put(s); };
const SECRET = 'sk_test_secret_value';

/** A fake payment provider: every pause / resume recorded; `fail.pause` / `fail.resume` = how many next calls throw. */
function fakePay(o: { noPause?: boolean } = {}) {
  const calls: string[] = [];
  const fail = { pause: 0, resume: 0 };
  const p: Record<string, unknown> = {
    id: 'stripe', createCheckout: vi.fn(), checkoutSession: vi.fn(), portalUrl: async () => 'https://portal.test',
    cancelSubscription: async () => {}, invoiceOfPayment: async () => null,
  };
  if (!o.noPause) {
    p.pauseCollection = async (id: string, until: Date | null) => {
      calls.push(`pause ${id} ${until ? until.toISOString() : 'none'}`);
      if (fail.pause > 0) { fail.pause--; throw new Error(`refused ${SECRET}`); }
    };
    p.resumeCollection = async (id: string) => {
      calls.push(`resume ${id}`);
      if (fail.resume > 0) { fail.resume--; throw new Error(`refused ${SECRET}`); }
    };
  }
  return { p, calls, fail };
}

/**
 * Linked Monday morning, paying (a live subscription), the bank says the consent ended at the 13:00 read the same day (grace day 1).
 * D(7) is the first locked day.
 */
async function broken(o: { noPause?: boolean; noBilling?: boolean; trial?: boolean } = {}) {
  const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), ...(o.trial ? { paid: false } : {}) });
  const pay = fakePay(o);
  if (!o.noBilling) (w.deps as { billing?: unknown }).billing = pay.p as Deps['billing'];
  edit(w, (s) => {
    if (o.trial) s.profile.trialEndsAt = at(D(10), '23:00');
    s.profile.subscription = { subscriptionId: 'sub_test', status: 'active', cancelAtPeriodEnd: false, eventAt: 1, currentPeriodEnd: at(D(40), '00:00') };
  });
  w.bank.mode = 'revoked';
  await advanceTo(w.deps, localAt(MON, '13:30'));
  return { w, pay };
}

/** The tick's call (scheduler/scheduler.ts tickUser, beside the founder pause). */
const tick = (w: BankWorld, when?: string) => { if (when) w.setNow(when); return syncBankPause(w.deps, state(w), w.clock.now()); };

async function lockAt(w: BankWorld, when: string) {
  await advanceTo(w.deps, new Date(when));
  expect(bankStanding(state(w), w.clock.now()).kind).toBe('locked');
}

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

const lastText = (w: BankWorld) => state(w).outbox[state(w).outbox.length - 1].text;

describe('BANK_REQUIRED=1: no charge while locked out', () => {
  beforeEach(() => setEnv({ BANK_REQUIRED: '1' }));

  it('grace days: no pause; the lock pauses once, with no end, and only then the lock message says so', async () => {
    const { w, pay } = await broken();
    await advanceTo(w.deps, localAt(D(6), '23:00'));
    expect(bankStanding(state(w), w.clock.now()).kind).toBe('grace');
    expect(await tick(w)).toBeNull();
    expect(pay.calls).toEqual([]);
    expect(state(w).profile.subscription!.bankPause).toBeUndefined();
    await lockAt(w, at(D(7), '10:00'));
    expect(await tick(w)).toBe('paused');
    expect(await tick(w)).toBeNull();
    expect(await tick(w, at(D(9), '10:00'))).toBeNull();
    expect(pay.calls).toEqual(['pause sub_test none']);
    expect(state(w).profile.subscription!.bankPause).toEqual({ pausedAt: at(D(7), '10:00') });
    expect(state(w).profile.subscription!.status).toBe('active'); // access untouched
    const reply = (await say(w, 'how am I doing'))[0];
    expect(reply.kind).toBe('link');
    expect(reply.text).toContain(lc.PAYMENTS_PAUSED_LINE);
    expect(reply.text).not.toContain('still on');
  });

  it('relink resumes once, clears the record, and says so in one line of the "linked again" message', async () => {
    const { w, pay } = await broken();
    await lockAt(w, at(D(7), '10:00'));
    await tick(w);
    await relink(w, at(D(9), '10:00'));
    expect(pay.calls).toEqual(['pause sub_test none', 'resume sub_test']);
    expect(state(w).profile.subscription!.bankPause).toBeUndefined();
    expect(lastText(w)).toBe(lc.relinkDone(lc.paymentsBackLine('resumed')));
    expect(await tick(w, at(D(9), '18:00'))).toBeNull();
    expect(pay.calls).toHaveLength(2);
  });

  it('removing the broken bank while another works lifts the lock and resumes once', async () => {
    setEnv({ MULTI_BANK_ENABLED: '1' });
    const { w, pay } = await broken();
    await lockAt(w, at(D(8), '10:00'));
    // A second bank that works (no read runs between this and the removal, so its shared fake credential is never read).
    edit(w, (s) => {
      s.bank!.id = 'b1';
      s.bank!.institution = 'Monzo';
      s.moreBanks = [{ ...structuredClone(s.bank!), id: 'b2', institution: 'Barclays', status: 'ok', graceFrom: undefined, relinkToken: undefined }];
    });
    expect(bankStanding(state(w), w.clock.now()).kind).toBe('locked');
    expect(await tick(w)).toBe('paused');
    const ask = await say(w, 'remove Monzo');
    const out = await say(w, 'REMOVE');
    expect(bankStanding(state(w), w.clock.now()).kind).toBe('linked');
    expect(pay.calls).toEqual(['pause sub_test none', 'resume sub_test']);
    expect(out.map((m) => m.text).join('\n')).toContain(lc.paymentsBackLine('resumed')!);
    expect(state(w).profile.subscription!.bankPause).toBeUndefined();
    expect(await tick(w, at(D(9), '10:00'))).toBeNull();
    expect(pay.calls).toHaveLength(2);
  });

  it('a founder pause with no end is not disturbed: no call on lock, none on relink, and no "back on" claim', async () => {
    const { w, pay } = await broken();
    const fp = { pausedAt: at(MON, '09:30'), resumesAt: null };
    edit(w, (s) => { s.profile.subscription!.founderPause = { ...fp }; });
    await lockAt(w, at(D(7), '10:00'));
    expect(await tick(w)).toBe('paused');
    await relink(w, at(D(9), '10:00'));
    expect(pay.calls).toEqual([]);
    expect(state(w).profile.subscription!.founderPause).toEqual(fp);
    expect(state(w).profile.subscription!.bankPause).toBeUndefined();
    expect(lastText(w)).toBe(lc.relinkDone());
  });

  it("a founder pause with an end: the lock holds it with no end, the relink gives the founder's end back (never a resume)", async () => {
    const { w, pay } = await broken();
    const end = at(D(60), '00:00');
    edit(w, (s) => { s.profile.subscription!.founderPause = { pausedAt: at(MON, '09:30'), resumesAt: end }; });
    await lockAt(w, at(D(7), '10:00'));
    expect(await tick(w)).toBe('paused');
    await relink(w, at(D(9), '10:00'));
    expect(pay.calls).toEqual(['pause sub_test none', `pause sub_test ${end}`]);
    expect(pay.calls.some((c) => c.startsWith('resume'))).toBe(false);
    expect(state(w).profile.subscription!.founderPause!.resumesAt).toBe(end);
    expect(lastText(w)).toBe(lc.relinkDone());
  });

  it('a founder pause that starts while a bank pause is held is only remembered (no call), and the relink gives it back', async () => {
    const { w, pay } = await broken();
    await lockAt(w, at(D(7), '10:00'));
    expect(await tick(w)).toBe('paused');
    setFounderList(founderListFrom([{ phone: '+447700900123' }]));
    try {
      expect(founderPausePlan(state(w), w.clock.now())).toMatchObject({ do: 'pause' });
      expect(await settleFounderPause(w.deps, state(w), w.clock.now())).toBe(true);
      expect(pay.calls).toEqual(['pause sub_test none']); // no founder call while the bank pause holds
      expect(state(w).profile.subscription!.founderPause).toEqual({ pausedAt: at(D(7), '10:00'), resumesAt: null });
      expect(founderPausePlan(state(w), w.clock.now())).toBeNull();
      await relink(w, at(D(9), '10:00'));
      expect(pay.calls).toEqual(['pause sub_test none']); // the founder period (no end yet) still covers now: no resume
      expect(lastText(w)).toBe(lc.relinkDone());
    } finally {
      setFounderList(founderListFrom([]));
    }
  });

  it('a failed pause: no claim, logged without secrets, retried on a later tick; the person is told once', async () => {
    const { w, pay } = await broken();
    pay.fail.pause = 1;
    await lockAt(w, at(D(7), '10:00'));
    const outboxBefore = state(w).outbox.length;
    expect(await tick(w)).toBe('pause_failed');
    expect(state(w).profile.subscription!.bankPause).toEqual({ failedAt: at(D(7), '10:00') });
    expect(w.logs.filter((l) => l.includes('could not pause'))).toHaveLength(1);
    expect(w.logs.join('\n')).not.toContain(SECRET);
    const first = (await say(w, 'how am I doing'))[0].text;
    expect(first).not.toContain(lc.PAYMENTS_PAUSED_LINE);
    expect(first).toContain('still on');
    // The next tick a minute later waits; the one after the retry time pauses.
    expect(await tick(w, at(D(7), '10:01'))).toBeNull();
    expect(pay.calls).toHaveLength(1);
    w.setNow(new Date(Date.parse(at(D(7), '10:00')) + BANK_PAUSE_RETRY_MS).toISOString());
    expect(await tick(w)).toBe('paused');
    expect(pay.calls).toEqual(['pause sub_test none', 'pause sub_test none']);
    expect((await say(w, 'how am I doing'))[0].text).toContain(lc.PAYMENTS_PAUSED_LINE);
    // The ticks themselves sent nothing: the only messages are the two replies.
    expect(state(w).outbox.length - outboxBefore).toBe(2);
  });

  it('a failed resume: the "linked again" line says it is under way, retried silently later, never told twice', async () => {
    const { w, pay } = await broken();
    await lockAt(w, at(D(7), '10:00'));
    await tick(w);
    pay.fail.resume = 1;
    await relink(w, at(D(9), '10:00'));
    expect(lastText(w)).toBe(lc.relinkDone(lc.paymentsBackLine('resume_failed')));
    expect(state(w).profile.subscription!.bankPause!.pausedAt).toBeDefined();
    expect(w.logs.filter((l) => l.includes('could not resume'))).toHaveLength(1);
    expect(w.logs.join('\n')).not.toContain(SECRET);
    const before = state(w).outbox.length;
    expect(await tick(w, at(D(9), '11:00'))).toBeNull(); // waiting
    w.setNow(new Date(Date.parse(at(D(9), '10:00')) + BANK_PAUSE_RETRY_MS).toISOString());
    expect(await tick(w)).toBe('resumed');
    expect(state(w).profile.subscription!.bankPause).toBeUndefined();
    expect(pay.calls).toEqual(['pause sub_test none', 'resume sub_test', 'resume sub_test']);
    expect(state(w).outbox.length).toBe(before);
  });

  it('no pauseCollection (or no provider at all): no call and no "paused" claim', async () => {
    for (const o of [{ noPause: true }, { noBilling: true }]) {
      const { w, pay } = await broken(o);
      await lockAt(w, at(D(7), '10:00'));
      expect(await tick(w)).toBe('pause_failed');
      expect(pay.calls).toEqual([]);
      expect(state(w).profile.subscription!.bankPause?.pausedAt).toBeUndefined();
      expect((await say(w, 'how am I doing'))[0].text).not.toContain(lc.PAYMENTS_PAUSED_LINE);
      // Relinked: nothing was paused, so the record is just forgotten and nothing is claimed.
      await relink(w, at(D(9), '10:00'));
      expect(state(w).profile.subscription!.bankPause).toBeUndefined();
      expect(lastText(w)).toBe(lc.relinkDone());
    }
  });

  it('the free week keeps counting while locked (LOCK_FREEZES_TRIAL = false)', async () => {
    expect(LOCK_FREEZES_TRIAL).toBe(false);
    const { w } = await broken({ trial: true });
    const ends = state(w).profile.trialEndsAt;
    await lockAt(w, at(D(7), '10:00'));
    expect(await tick(w)).toBe('paused');
    await advanceTo(w.deps, localAt(D(11), '10:00'));
    await tick(w);
    expect(state(w).profile.trialEndsAt).toBe(ends);
    expect(Date.parse(ends!)).toBeLessThan(w.clock.now().getTime());
  });
});

describe('BANK_REQUIRED unset: nothing', () => {
  it('a broken bank for weeks: no call, no record, the relink message as before', async () => {
    const { w, pay } = await broken();
    await advanceTo(w.deps, localAt(D(10), '10:00'));
    expect(await tick(w)).toBeNull();
    expect(pay.calls).toEqual([]);
    expect(state(w).profile.subscription!.bankPause).toBeUndefined();
    const again = await broken();
    await relink(again.w, at(D(1), '10:00'));
    expect(again.pay.calls).toEqual([]);
    expect(lastText(again.w)).toBe(lc.relinkDone());
  });
});
