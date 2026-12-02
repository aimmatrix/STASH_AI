// Production readiness build (23 Nov 2026), Builder B: sign-up and the daily read (reviews/07 R7-2, R7-3; reviews/06 R6-3).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import * as lc from '../src/copy/linking';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { completeLink, READING_STUCK_MS } from '../src/brain/linking';
import { trialPhase, trialStepToday } from '../src/brain/trial';
import { createDemoBank } from '../src/bank';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { tickAll, tickUser } from '../src/scheduler/scheduler';
import { SyncError } from '../src/bank/types';
import { opsCounts, resetOpsCounts } from '../src/opsCounters';
import { localAt } from '../src/clock';
import { world } from './support/sendWorld';
import type { Deps, IsoDay } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const START = '2026-11-09T09:00:00Z';
const DAY = 86_400_000;

async function signUp() {
  const store = createStore();
  const clock = createClock(START);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: 'https://stash.test' };
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' });
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  const link = async () => {
    const linked = await createDemoBank(() => clock.now()).finish({ token: 't', callbackUrl: 'x', query: { persona: 'sam' } });
    await completeLink(deps, store.require(userId), linked, { personaId: 'sam' });
  };
  return { store, clock, deps, userId, say, link, s: () => store.require(userId) };
}

describe('R7-2: "reading your transactions" always has an exit', () => {
  it('a text after the reading job died gets the first look, never the nudge again', async () => {
    const w = await signUp();
    const st = w.s();
    st.onboarding!.step = 'reading';
    st.onboarding!.linkedAt = w.clock.now().toISOString();
    w.store.put(st);
    expect(await w.say('hello')).toEqual([lc.readingNudge()]);
    w.clock.advanceMinutes(READING_STUCK_MS / 60_000 + 1);
    const out = await w.say('hello?');
    expect(out.some((t) => t.startsWith("Here's your last 30 days:"))).toBe(true);
    expect(w.s().onboarding!.step).toBe('goal');
  });

  it('the tick finishes it too (after a restart), once', async () => {
    const w = await signUp();
    const st = w.s();
    st.onboarding!.step = 'reading';
    st.onboarding!.linkedAt = w.clock.now().toISOString();
    w.store.put(st);
    w.clock.advanceMinutes(READING_STUCK_MS / 60_000 + 1);
    await tickAll(w.deps, w.clock.now(), { graceMinutes: 0 } as never);
    const digests = () => w.s().outbox.filter((m) => m.text.startsWith("Here's your last 30 days:")).length;
    expect(digests()).toBe(1);
    expect(w.s().onboarding!.step).toBe('goal');
    await tickAll(w.deps, w.clock.now(), { graceMinutes: 0 } as never);
    expect(digests()).toBe(1);
  });

  it('a normal link still sends the first look once', async () => {
    const w = await signUp();
    await w.link();
    expect(w.s().outbox.filter((m) => m.text.startsWith("Here's your last 30 days:")).length).toBe(1);
  });
});

describe('R7-3: the free week starts at the bank link', () => {
  it('a first text on day 9, before any link, gets the link step, never the paywall', async () => {
    const w = await signUp();
    w.clock.set(new Date(Date.parse(START) + 9 * DAY).toISOString());
    expect(trialPhase(w.s().profile, w.clock.now())).toBe('ended'); // the sign-up clock alone would have ended it
    const out = await w.say('Hi Stash');
    expect(out.join('\n')).not.toContain('/pay/');
    expect(w.s().outbox.at(-1)!.kind).not.toBe('trial');
  });

  it('linking on day 9 gives 7 days from the link; no trial message goes before the link', async () => {
    const w = await signUp();
    const day6 = toDay(new Date(Date.parse(START) + 6 * DAY));
    expect(trialStepToday(w.s(), day6)).toBeNull(); // "ends tomorrow" never goes to someone who has not started
    w.clock.set(new Date(Date.parse(START) + 9 * DAY).toISOString());
    await w.link();
    expect(Date.parse(w.s().profile.trialEndsAt!)).toBe(w.clock.now().getTime() + 7 * DAY);
    expect(trialPhase(w.s().profile, w.clock.now())).toBe('trial');
  });

  it('never shortened, and never moved for someone who has paid', async () => {
    const w = await signUp();
    const end = w.s().profile.trialEndsAt!;
    const s = w.s();
    s.profile.paidAt = w.clock.now().toISOString();
    w.store.put(s);
    w.clock.set(new Date(Date.parse(START) + 3 * DAY).toISOString());
    await w.link();
    expect(w.s().profile.trialEndsAt).toBe(end);
  });

  it('linking at once keeps the sign-up end (it is not later)', async () => {
    const w = await signUp();
    const end = Date.parse(w.s().profile.trialEndsAt!);
    await w.link();
    expect(Date.parse(w.s().profile.trialEndsAt!)).toBe(end);
  });
});

const toDay = (d: Date): IsoDay => d.toISOString().slice(0, 10) as IsoDay;

describe('R6-3: a failed daily bank read is tried again at 18:00 and counted', () => {
  it('13:00 fails, 18:00 reads it; the failure is counted', async () => {
    const w = await world();
    resetOpsCounts();
    const plaid = w.deps.bank!.providers.plaid;
    const real = plaid.sync.bind(plaid);
    let calls = 0;
    plaid.sync = async (i) => { calls += 1; if (calls === 1) throw new SyncError('bank down'); return real(i); };
    const day = '2026-11-17';
    await tickUser(w.deps, w.userId, localAt(day, '08:00'), { graceMinutes: 45 } as never); // first sight
    await tickUser(w.deps, w.userId, localAt(day, '13:01'), { graceMinutes: 45 } as never);
    expect(calls).toBe(1);
    expect(opsCounts().bankSyncFailures).toBe(1);
    expect(w.s().bank!.lastSyncDay).not.toBe(day);
    await tickUser(w.deps, w.userId, localAt(day, '18:01'), { graceMinutes: 45 } as never);
    expect(calls).toBe(2);
    expect(w.s().bank!.lastSyncDay).toBe(day);
  });

  it('a 13:00 read that worked is not read again at 18:00', async () => {
    const w = await world();
    const plaid = w.deps.bank!.providers.plaid;
    const real = plaid.sync.bind(plaid);
    let calls = 0;
    plaid.sync = async (i) => { calls += 1; return real(i); };
    const day = '2026-11-17';
    await tickUser(w.deps, w.userId, localAt(day, '08:00'), { graceMinutes: 45 } as never);
    await tickUser(w.deps, w.userId, localAt(day, '13:01'), { graceMinutes: 45 } as never);
    await tickUser(w.deps, w.userId, localAt(day, '18:01'), { graceMinutes: 45 } as never);
    expect(calls).toBe(1);
  });
});
