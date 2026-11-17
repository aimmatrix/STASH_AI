// Owner decision of 11 Nov 2026 (question 82): a founder with a live subscription is not charged during the founder period.
//   - When a person is a founder and has a subscription that would still charge them, Stash asks the payment provider to pause collection
//     on it (Stripe: POST /v1/subscriptions/{id}, pause_collection[behavior]=void), with pause_collection[resumes_at] = the end of their
//     last free day once LAUNCH_DATE is set; in the beta with no resumes_at, and the date is added when the launch date becomes known.
//   - Once per subscription, remembered on the record: no Stripe call on every tick. Every call has the Stripe timeout.
//   - A failure changes nothing for the person, is retried at a sane pace (FOUNDER_PAUSE_RETRY_MS) and writes ONE operator line (the
//     subscription id only). The person keeps access throughout. Nothing is messaged to them.
//   - A simulator subscription and one already over have nothing to pause. A person who stops being a founder is not left paused for ever.
//   - UNSAFE DIRECTIONS tested: charging early (a resume on an unsure list), cutting off (access), a call on every tick.
// No network: Stripe is a fake fetch.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRealClock, localAt } from '../src/clock';
import { createStore } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { handleInbound } from '../src/brain/router';
import { tickAll } from '../src/scheduler/scheduler';
import { FOUNDER_PAUSE_RETRY_MS, founderPauseEnd, founderPausePlan, settleFounderPause } from '../src/billing/founderPause';
import { founderListFrom, setFounderList } from '../src/billing/founders';
import { createBilling } from '../src/billing/portal';
import { accessOf } from '../src/billing/subscription';
import { pauseSubscriptionCollection, resumeSubscriptionCollection, STRIPE_TIMEOUT_MS, stripeConfig } from '../src/server/stripe';
import type { Deps, OutboundMessage, SubscriptionRecord, UserState } from '../src/types';

const UK_PHONE = '+447700900123';
const LAGOS_PHONE = '+2348012345678';
const OTHER_PHONE = '+447700900999';
const BASE = 'https://stash.test';
const START = '2026-11-09T09:00:00Z'; // Monday
const NO_FEED = { everyday: false } as const;
const CFG = stripeConfig({ STRIPE_SECRET_KEY: 'sk_test_x' })!;
const NOBODY = founderListFrom([]);
const FOUNDERS = founderListFrom([{ phone: UK_PHONE }, { phone: LAGOS_PHONE }]);
/** A list that holds other people and not ours: positively not a founder (a refund took them off it). */
const OTHERS = founderListFrom([{ phone: OTHER_PHONE }]);
const LAUNCH = '2027-01-15';
/** Three calendar months after the launch day: the founders' last free day. Collection resumes at the end of it. */
const LAST_FREE_DAY = '2027-04-15';
const RESUMES_LONDON = localAt('2027-04-16', '00:00', 'Europe/London');
const RESUMES_LAGOS = localAt('2027-04-16', '00:00', 'Africa/Lagos');

beforeEach(() => { delete process.env.LAUNCH_DATE; setFounderList(FOUNDERS); });
afterEach(() => { delete process.env.LAUNCH_DATE; setFounderList(NOBODY); vi.restoreAllMocks(); });

type Mode = 'ok' | 'down' | 'hang' | 'gone';
/** A fake Stripe: every call recorded (with its abort signal); POST /subscriptions/{id} answers by `mode` (changeable). */
function fakeStripe(mode: Mode = 'ok') {
  const calls: { method: string; url: string; form: URLSearchParams; signal: AbortSignal | null | undefined }[] = [];
  const s = { mode };
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ method, url, form: new URLSearchParams(String(init?.body ?? '')), signal: init?.signal });
    if (s.mode === 'hang') return new Promise<Response>((_, reject) => { init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)); });
    if (s.mode === 'down') return new Response(JSON.stringify({ error: { message: 'secret detail about cus_leak sk_test_leaky +447700900123', code: 'api_error' } }), { status: 500 });
    if (s.mode === 'gone') return new Response(JSON.stringify({ error: { message: 'No such subscription', code: 'resource_missing' } }), { status: 404 });
    return new Response(JSON.stringify({ id: url.split('/').pop(), status: 'active' }), { status: 200 });
  }) as typeof fetch;
  const subCalls = () => calls.filter((c) => c.method === 'POST' && /\/subscriptions\/[^/]+$/.test(c.url));
  return {
    f, calls, s,
    pauses: () => subCalls().filter((c) => c.form.get('pause_collection[behavior]') === 'void'),
    resumes: () => subCalls().filter((c) => c.form.has('pause_collection') && c.form.get('pause_collection') === ''),
  };
}

const SUB = (over: Partial<SubscriptionRecord> = {}): SubscriptionRecord => ({
  customerId: 'cus_1', subscriptionId: 'sub_live_1', status: 'active', cancelAtPeriodEnd: false, eventAt: 0,
  currentPeriodEnd: '2026-12-09T09:00:00.000Z', lastInvoiceId: 'in_1', ...over,
});

/** A person on the real clock with a subscription, Stripe behind deps.billing. `tick` runs the real scheduler at a time. */
async function person(o: { phone?: string; sub?: SubscriptionRecord | null; stripe?: ReturnType<typeof fakeStripe>; billing?: boolean } = {}) {
  let t = new Date(START).getTime();
  const store = createStore();
  const clock = createRealClock(() => new Date(t));
  const logs: string[] = [];
  const stripe = o.stripe ?? fakeStripe();
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: BASE, log: (l) => { logs.push(l); } };
  if (o.billing !== false) deps.billing = createBilling({ env: { STRIPE_SECRET_KEY: 'sk_test_x' }, baseUrl: BASE, fetch: stripe.f });
  const { userId } = await signUp(deps, { name: 'Sam', phone: o.phone ?? UK_PHONE, personaId: 'sam', consent: true });
  const s = store.require(userId);
  for (const q of s.questions) q.status = 'answered';
  s.profile.trialEndsAt = '2026-11-16T12:00:00.000Z';
  s.profile.paidAt = '2026-11-02T09:00:00.000Z';
  if (o.sub !== null) s.profile.subscription = o.sub ?? SUB();
  store.put(s);
  const before = s.outbox.length;
  return {
    store, deps, userId, logs, stripe,
    state: (): UserState => store.require(userId),
    pause: () => store.require(userId).profile.subscription?.founderPause,
    tick: async (iso: string): Promise<OutboundMessage[]> => { t = new Date(iso).getTime(); return tickAll(deps, new Date(iso), NO_FEED); },
    /** Everything sent since sign-up. */
    sentSince: () => store.require(userId).outbox.slice(before),
    pauseLines: () => logs.filter((l) => l.includes("a founder's subscription")),
  };
}

// ---------------------------------------------------------------------------------------------------------------------------------

describe('the Stripe calls', () => {
  it('pause: POST /v1/subscriptions/{id} with pause_collection[behavior]=void and, with a time, pause_collection[resumes_at] in Unix seconds', async () => {
    const s = fakeStripe();
    await pauseSubscriptionCollection(CFG, 'sub_live_1', Math.floor(RESUMES_LONDON.getTime() / 1000), s.f);
    await pauseSubscriptionCollection(CFG, 'sub_live_1', null, s.f);
    expect(s.calls.map((c) => [c.method, c.url])).toEqual([
      ['POST', 'https://api.stripe.com/v1/subscriptions/sub_live_1'], ['POST', 'https://api.stripe.com/v1/subscriptions/sub_live_1'],
    ]);
    expect([...s.calls[0].form.entries()]).toEqual([
      ['pause_collection[behavior]', 'void'], ['pause_collection[resumes_at]', String(Math.floor(RESUMES_LONDON.getTime() / 1000))],
    ]);
    expect([...s.calls[1].form.entries()]).toEqual([['pause_collection[behavior]', 'void']]); // the beta: no end yet
  });

  it('resume: POST /v1/subscriptions/{id} with pause_collection= (empty unsets it)', async () => {
    const s = fakeStripe();
    await resumeSubscriptionCollection(CFG, 'sub_live_1', s.f);
    expect(s.calls[0].method).toBe('POST');
    expect([...s.calls[0].form.entries()]).toEqual([['pause_collection', '']]);
  });

  it('both pass the Stripe timeout, give up on a Stripe that never answers, treat a 404 as done, and refuse an odd id or time', async () => {
    const spy = vi.spyOn(AbortSignal, 'timeout');
    const ok = fakeStripe();
    await pauseSubscriptionCollection(CFG, 'sub_1', null, ok.f);
    await resumeSubscriptionCollection(CFG, 'sub_1', ok.f);
    expect(spy.mock.calls.map((c) => c[0])).toEqual([STRIPE_TIMEOUT_MS, STRIPE_TIMEOUT_MS]);
    for (const c of ok.calls) expect(c.signal).toBeInstanceOf(AbortSignal);

    const gone = fakeStripe('gone');
    await expect(pauseSubscriptionCollection(CFG, 'sub_1', null, gone.f)).resolves.toBeUndefined();
    await expect(resumeSubscriptionCollection(CFG, 'sub_1', gone.f)).resolves.toBeUndefined();
    await expect(pauseSubscriptionCollection(CFG, 'sub_1', null, fakeStripe('down').f)).rejects.toThrow();
    await expect(pauseSubscriptionCollection(CFG, '../customers', null, ok.f)).rejects.toThrow();
    await expect(pauseSubscriptionCollection(CFG, 'sub_1', -5, ok.f)).rejects.toThrow();
    await expect(pauseSubscriptionCollection(CFG, 'sub_1', 1.5, ok.f)).rejects.toThrow();

    const real = AbortSignal.timeout.bind(AbortSignal);
    spy.mockImplementation(() => real(20));
    await expect(pauseSubscriptionCollection(CFG, 'sub_1', null, fakeStripe('hang').f)).rejects.toThrow();
    await expect(resumeSubscriptionCollection(CFG, 'sub_1', fakeStripe('hang').f)).rejects.toThrow();
  });

  it('the provider seam carries both (createBilling), as a time or null', async () => {
    const s = fakeStripe();
    const p = createBilling({ env: { STRIPE_SECRET_KEY: 'sk_test_x' }, baseUrl: BASE, fetch: s.f })!;
    await p.pauseCollection!('sub_1', RESUMES_LONDON);
    await p.pauseCollection!('sub_1', null);
    await p.resumeCollection!('sub_1');
    expect(s.pauses().map((c) => c.form.get('pause_collection[resumes_at]'))).toEqual([String(RESUMES_LONDON.getTime() / 1000), null]);
    expect(s.resumes()).toHaveLength(1);
  });
});

describe('the beta (no LAUNCH_DATE): a founder with a live subscription is paused with no end', () => {
  it('the first tick asks Stripe once, with no resumes_at, and remembers it; the next ticks ask nothing', async () => {
    const w = await person();
    await w.tick('2026-11-09T09:01:00Z');
    expect(w.stripe.pauses()).toHaveLength(1);
    expect(w.stripe.pauses()[0].url).toBe('https://api.stripe.com/v1/subscriptions/sub_live_1');
    expect(w.stripe.pauses()[0].form.has('pause_collection[resumes_at]')).toBe(false);
    expect(w.pause()).toEqual({ pausedAt: '2026-11-09T09:01:00.000Z', resumesAt: null });
    for (const at of ['2026-11-09T09:02:00Z', '2026-11-09T18:00:00Z', '2026-11-10T08:30:00Z', '2026-12-20T13:00:00Z']) await w.tick(at);
    expect(w.stripe.calls).toHaveLength(1); // once per subscription, not once a tick
    expect(w.pauseLines()).toEqual([]);
  });

  it('the person keeps access throughout, and nothing is messaged to them about it', async () => {
    const w = await person();
    await w.tick('2026-11-09T09:01:00Z');
    expect(accessOf(w.state().profile, new Date('2026-11-09T09:01:00Z')).access).toBe(true);
    expect(w.state().profile.subscription?.status).toBe('active');
    expect(w.sentSince().filter((m) => /paus|founder|charg/i.test(m.text))).toEqual([]);
  });

  it('the launch date becomes known: the end of the last free day is added, once', async () => {
    const w = await person();
    await w.tick('2026-11-09T09:01:00Z');
    process.env.LAUNCH_DATE = LAUNCH;
    await w.tick('2026-11-20T09:00:00Z');
    expect(w.stripe.pauses()).toHaveLength(2);
    expect(w.stripe.pauses()[1].form.get('pause_collection[resumes_at]')).toBe(String(RESUMES_LONDON.getTime() / 1000));
    expect(w.pause()).toEqual({ pausedAt: '2026-11-09T09:01:00.000Z', resumesAt: RESUMES_LONDON.toISOString() });
    await w.tick('2026-11-20T09:01:00Z');
    await w.tick('2027-02-01T09:00:00Z');
    expect(w.stripe.calls).toHaveLength(2);
  });
});

describe('after launch: paused until the end of the last free day, in the person\'s own zone', () => {
  it('a UK founder: resumes_at is London midnight after the last free day; never earlier', async () => {
    process.env.LAUNCH_DATE = LAUNCH;
    const w = await person();
    await w.tick('2027-01-20T09:00:00Z');
    const at = Number(w.stripe.pauses()[0].form.get('pause_collection[resumes_at]'));
    expect(new Date(at * 1000).toISOString()).toBe(RESUMES_LONDON.toISOString());
    expect(at * 1000).toBeGreaterThan(new Date(`${LAST_FREE_DAY}T22:59:59Z`).getTime()); // the whole last free day is free (BST)
    expect(founderPauseEnd(w.state())?.toISOString()).toBe(RESUMES_LONDON.toISOString());
  });

  it('a Nigerian founder: Lagos midnight', async () => {
    process.env.LAUNCH_DATE = LAUNCH;
    const w = await person({ phone: LAGOS_PHONE });
    await w.tick('2027-01-20T09:00:00Z');
    expect(Number(w.stripe.pauses()[0].form.get('pause_collection[resumes_at]'))).toBe(RESUMES_LAGOS.getTime() / 1000);
  });

  it('once the pause has run out Stripe has resumed by itself: Stash notes it and makes no call, then nothing more', async () => {
    process.env.LAUNCH_DATE = LAUNCH;
    const w = await person();
    await w.tick('2027-01-20T09:00:00Z');
    await w.tick('2027-04-16T08:00:00Z');
    expect(w.stripe.calls).toHaveLength(1);
    expect(w.pause()).toMatchObject({ resumedAt: '2027-04-16T08:00:00.000Z' });
    await w.tick('2027-04-16T08:01:00Z');
    await w.tick('2027-05-01T09:00:00Z');
    expect(w.stripe.calls).toHaveLength(1);
    expect(accessOf(w.state().profile, new Date('2027-05-01T09:00:00Z')).access).toBe(true); // a subscriber, never cut off
  });

  it('a founder whose founder period is already over is never paused (they are charged as normal)', async () => {
    process.env.LAUNCH_DATE = LAUNCH;
    const w = await person();
    await w.tick('2027-04-16T09:00:00Z');
    expect(w.stripe.calls).toHaveLength(0);
    expect(w.pause()).toBeUndefined();
  });

  it('a launch date moved later moves the pause later (asked again once)', async () => {
    process.env.LAUNCH_DATE = LAUNCH;
    const w = await person();
    await w.tick('2027-01-20T09:00:00Z');
    process.env.LAUNCH_DATE = '2027-02-01';
    await w.tick('2027-01-21T09:00:00Z');
    await w.tick('2027-01-21T09:01:00Z');
    expect(w.stripe.pauses()).toHaveLength(2);
    expect(Number(w.stripe.pauses()[1].form.get('pause_collection[resumes_at]'))).toBe(localAt('2027-05-02', '00:00', 'Europe/London').getTime() / 1000);
  });

  it('a launch date moved so the period is already over leaves the pause to end at the time Stripe was given: no early resume', async () => {
    process.env.LAUNCH_DATE = LAUNCH;
    const w = await person();
    await w.tick('2027-01-20T09:00:00Z');
    process.env.LAUNCH_DATE = '2026-06-01'; // the founder period would have ended in September 2026
    await w.tick('2027-01-21T09:00:00Z');
    expect(w.stripe.calls).toHaveLength(1);
    expect(w.stripe.resumes()).toHaveLength(0);
  });
});

describe('who is never paused', () => {
  it.each([
    ['not a founder', () => setFounderList(OTHERS), SUB()],
    ['a simulator subscription', () => {}, SUB({ subscriptionId: 'sub_sim_abc123' })],
    ['a subscription already over (canceled)', () => {}, SUB({ status: 'canceled' })],
    ['a subscription already over (incomplete_expired)', () => {}, SUB({ status: 'incomplete_expired' })],
    ['one that will not charge again (cancel at period end)', () => {}, SUB({ cancelAtPeriodEnd: true })],
    ['one whose payment was refunded', () => {}, SUB({ refundedAt: '2026-11-08T09:00:00.000Z' })],
    ['one not paid yet (incomplete)', () => {}, SUB({ status: 'incomplete' })],
  ])('%s: no call, nothing on the record, no line', async (_n, arrange, sub) => {
    arrange();
    const w = await person({ sub });
    await w.tick('2026-11-09T09:01:00Z');
    await w.tick('2026-11-10T09:01:00Z');
    expect(w.stripe.calls).toHaveLength(0);
    expect(w.pause()).toBeUndefined();
    expect(w.pauseLines()).toEqual([]);
  });

  it('a founder with no subscription at all (the usual founder): no call', async () => {
    const w = await person({ sub: null });
    await w.tick('2026-11-09T09:01:00Z');
    expect(w.stripe.calls).toHaveLength(0);
    expect(founderPausePlan(w.state(), new Date('2026-11-09T09:01:00Z'))).toBeNull();
  });

  it('a past-due subscription still charges, so it is paused', async () => {
    const w = await person({ sub: SUB({ status: 'past_due' }) });
    await w.tick('2026-11-09T09:01:00Z');
    expect(w.stripe.pauses()).toHaveLength(1);
  });
});

describe('a failure changes nothing for the person, writes ONE operator line, and is retried at a sane pace', () => {
  it('Stripe down: one line naming only the subscription id; access kept; no call on the next ticks; one retry after the wait', async () => {
    const stripe = fakeStripe('down');
    const w = await person({ stripe });
    await w.tick('2026-11-09T09:01:00Z');
    expect(w.pauseLines()).toHaveLength(1);
    const line = w.pauseLines()[0];
    expect(line).toContain('subscription sub_live_1');
    expect(line).toContain('could not pause');
    for (const leak of ['sk_test', 'cus_', UK_PHONE, UK_PHONE.slice(1), '@', 'secret detail', w.userId]) expect(line).not.toContain(leak);
    expect(accessOf(w.state().profile, new Date('2026-11-09T09:01:00Z'))).toMatchObject({ access: true, state: 'active' });
    expect(w.state().profile.subscription).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
    expect(w.pause()).toEqual({ failedAt: '2026-11-09T09:01:00.000Z' });
    expect(w.sentSince()).toEqual([]);

    // Every minute for an hour, and just before the wait is up: no further call, no further line.
    for (let m = 2; m <= 60; m++) await w.tick(new Date(new Date('2026-11-09T09:00:00Z').getTime() + m * 60_000).toISOString());
    await w.tick(new Date(new Date('2026-11-09T09:01:00Z').getTime() + FOUNDER_PAUSE_RETRY_MS - 1_000).toISOString());
    expect(stripe.calls).toHaveLength(1);
    expect(w.pauseLines()).toHaveLength(1);

    // The wait is up and Stripe is still down: one more try, one more line.
    const retryAt = new Date(new Date('2026-11-09T09:01:00Z').getTime() + FOUNDER_PAUSE_RETRY_MS).toISOString();
    await w.tick(retryAt);
    expect(stripe.calls).toHaveLength(2);
    expect(w.pauseLines()).toHaveLength(2);

    // Stripe is back: the next try (after the wait) works and is remembered; then nothing more.
    stripe.s.mode = 'ok';
    const okAt = new Date(new Date(retryAt).getTime() + FOUNDER_PAUSE_RETRY_MS).toISOString();
    await w.tick(okAt);
    await w.tick(new Date(new Date(okAt).getTime() + 60_000).toISOString());
    expect(stripe.calls).toHaveLength(3);
    expect(w.pause()).toEqual({ pausedAt: okAt, resumesAt: null }); // the failure time is cleared by the try that worked
    expect(w.pauseLines()).toHaveLength(2);
  });

  it('the retry pace is hours, not minutes', () => {
    expect(FOUNDER_PAUSE_RETRY_MS).toBeGreaterThanOrEqual(60 * 60 * 1000);
    expect(FOUNDER_PAUSE_RETRY_MS).toBeLessThanOrEqual(24 * 60 * 60 * 1000);
  });

  it('a Stripe that never answers is given up on (the timeout), counted as a failure, and the tick carries on', async () => {
    const real = AbortSignal.timeout.bind(AbortSignal);
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => real(20));
    const w = await person({ stripe: fakeStripe('hang') });
    await w.tick('2026-11-09T09:01:00Z');
    expect(w.pauseLines()).toHaveLength(1);
    expect(w.pause()).toEqual({ failedAt: '2026-11-09T09:01:00.000Z' });
    expect(accessOf(w.state().profile, new Date('2026-11-09T09:01:00Z')).access).toBe(true);
  });

  it('payments not set up (no provider): one line, a wait, access kept', async () => {
    const w = await person({ billing: false });
    await w.tick('2026-11-09T09:01:00Z');
    await w.tick('2026-11-09T09:02:00Z');
    expect(w.pauseLines()).toEqual(["billing could not pause a founder's subscription: subscription sub_live_1, payments not set up; nothing changed for them, it is tried again later"]);
    expect(accessOf(w.state().profile, new Date('2026-11-09T09:02:00Z')).access).toBe(true);
  });

  it('a subscription Stripe does not have (404) has nothing to charge: counted as done, no line, no retry', async () => {
    const w = await person({ stripe: fakeStripe('gone') });
    await w.tick('2026-11-09T09:01:00Z');
    await w.tick('2026-11-10T09:01:00Z');
    expect(w.stripe.calls).toHaveLength(1);
    expect(w.pauseLines()).toEqual([]);
    expect(w.pause()).toMatchObject({ pausedAt: '2026-11-09T09:01:00.000Z' });
  });

  it('a person deleted while Stripe is being asked is not brought back', async () => {
    const stripe = fakeStripe();
    const w = await person({ stripe });
    const state = w.state();
    const slow = (async (...a: Parameters<typeof fetch>) => { w.store.remove(w.userId); return stripe.f(...a); }) as typeof fetch;
    w.deps.billing = createBilling({ env: { STRIPE_SECRET_KEY: 'sk_test_x' }, baseUrl: BASE, fetch: slow });
    await settleFounderPause(w.deps, state, new Date('2026-11-09T09:01:00Z'));
    expect(w.store.get(w.userId)).toBeUndefined();
    expect(await w.tick('2026-11-09T09:02:00Z')).toEqual([]);
    expect(w.store.list()).toHaveLength(0);
  });
});

describe('a person who stops being a founder is not left paused for ever', () => {
  it('positively no longer a founder (the list holds others, not them): collection is resumed, once, and remembered', async () => {
    const w = await person();
    await w.tick('2026-11-09T09:01:00Z');
    setFounderList(OTHERS);
    await w.tick('2026-11-12T09:00:00Z');
    expect(w.stripe.resumes()).toHaveLength(1);
    expect(w.stripe.resumes()[0].url).toBe('https://api.stripe.com/v1/subscriptions/sub_live_1');
    expect(w.pause()).toMatchObject({ pausedAt: '2026-11-09T09:01:00.000Z', resumedAt: '2026-11-12T09:00:00.000Z' });
    await w.tick('2026-11-12T09:01:00Z');
    await w.tick('2026-11-13T09:00:00Z');
    expect(w.stripe.calls).toHaveLength(2);
    expect(accessOf(w.state().profile, new Date('2026-11-13T09:00:00Z')).access).toBe(true); // still a subscriber
  });

  it('UNSAFE DIRECTION: an EMPTY list (no file, a fresh disk) is "unsure", not "no longer a founder": nobody is resumed', async () => {
    const w = await person();
    await w.tick('2026-11-09T09:01:00Z');
    setFounderList(NOBODY);
    await w.tick('2026-11-12T09:00:00Z');
    await w.tick('2026-12-12T09:00:00Z');
    expect(w.stripe.resumes()).toHaveLength(0);
    expect(w.stripe.calls).toHaveLength(1);
    expect(w.pause()).toEqual({ pausedAt: '2026-11-09T09:01:00.000Z', resumesAt: null });
    // The list comes back with them on it: still paused, still nothing to ask.
    setFounderList(FOUNDERS);
    await w.tick('2026-12-13T09:00:00Z');
    expect(w.stripe.calls).toHaveLength(1);
  });

  it('a pause set in the beta with no end, found again only after the founder period is over, is resumed here', async () => {
    const w = await person();
    await w.tick('2026-11-09T09:01:00Z'); // paused with no end
    process.env.LAUNCH_DATE = '2026-06-01'; // set late: the founder period ended in September 2026
    await w.tick('2026-11-12T09:00:00Z');
    expect(w.stripe.resumes()).toHaveLength(1);
    expect(w.pause()).toMatchObject({ resumedAt: '2026-11-12T09:00:00.000Z' });
    await w.tick('2026-11-12T09:01:00Z');
    expect(w.stripe.calls).toHaveLength(2);
  });

  it('a resume that fails is retried at the same pace with one line each try, and the person keeps access', async () => {
    const stripe = fakeStripe();
    const w = await person({ stripe });
    await w.tick('2026-11-09T09:01:00Z');
    setFounderList(OTHERS);
    stripe.s.mode = 'down';
    await w.tick('2026-11-12T09:00:00Z');
    await w.tick('2026-11-12T09:01:00Z');
    expect(stripe.resumes()).toHaveLength(1);
    expect(w.pauseLines()).toHaveLength(1);
    expect(w.pauseLines()[0]).toContain('could not resume');
    expect(w.pauseLines()[0]).toContain('subscription sub_live_1');
    stripe.s.mode = 'ok';
    await w.tick(new Date(new Date('2026-11-12T09:00:00Z').getTime() + FOUNDER_PAUSE_RETRY_MS).toISOString());
    expect(stripe.resumes()).toHaveLength(2);
    expect(w.pause()?.resumedAt).toBeDefined();
    expect(w.pause()?.failedAt).toBeUndefined();
  });

  it('someone who becomes a founder again after a resume is paused again', async () => {
    const w = await person();
    await w.tick('2026-11-09T09:01:00Z');
    setFounderList(OTHERS);
    await w.tick('2026-11-12T09:00:00Z');
    setFounderList(FOUNDERS);
    await w.tick('2026-11-13T09:00:00Z');
    expect(w.stripe.pauses()).toHaveLength(2);
    expect(w.pause()).toEqual({ pausedAt: '2026-11-13T09:00:00.000Z', resumesAt: null });
  });
});

describe('it never cuts anyone off and never undoes a cancel', () => {
  it('"delete my data" from a paused founder still cancels the subscription at once', async () => {
    const w = await person();
    await w.tick('2026-11-09T09:01:00Z');
    await handleInbound(w.deps, { userId: w.userId, text: 'delete my data', channel: 'simulator' });
    await handleInbound(w.deps, { userId: w.userId, text: 'DELETE', channel: 'simulator' });
    expect(w.store.get(w.userId)).toBeUndefined();
    // Hardening B9 (DAT-6): after the cancel, the Stripe customer is deleted too.
    expect(w.stripe.calls.filter((c) => c.method === 'DELETE').map((c) => c.url)).toEqual(['https://api.stripe.com/v1/subscriptions/sub_live_1', expect.stringMatching(/^https:\/\/api\.stripe\.com\/v1\/customers\//)]);
  });

  it('a subscription that ends while paused is left alone (nothing to resume)', async () => {
    const w = await person();
    await w.tick('2026-11-09T09:01:00Z');
    const s = w.state();
    s.profile.subscription!.status = 'canceled';
    w.store.put(s);
    setFounderList(OTHERS);
    await w.tick('2026-11-12T09:00:00Z');
    expect(w.stripe.calls).toHaveLength(1);
  });
});
