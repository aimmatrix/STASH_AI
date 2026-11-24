// Task 5.2: Stripe subscriptions, access and BILLING.
//   1  the checkout: a payment is checked (paid, our price, this person) before access begins; the webhook and the return page agree
//   2  one test per Stripe event: subscription created / updated / deleted, invoice payment failed / paid, charge refunded
//   3  events out of order and twice; events for nobody
//   4  access follows the subscription, through the real scheduler (cancel at period end, past due once, ended once, refund, quiet hours, STOP)
//   5  CANCEL and BILLING (the customer portal; sentences that only contain "cancel" are not keywords)
//   6  "pretend I paid" sets the same fields; env vars; logs carry nothing from Stripe
//   7  the delete races: a slow Stripe / bank call never puts a deleted person back
//
// No network: Stripe is a fake fetch. Events go through the real POST /webhooks/stripe (signature, replay guard). The tests read behaviour only
// and load the new modules lazily, so on the commit before the task they fail test by test instead of the whole file failing to import.
// (On that commit the webhook was wired to an unchecked markPaid hook; the harness mirrors that wiring when the new handler is absent, so the
// "must NOT grant" tests can fail there too.)
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fastify from 'fastify';
import formbody from '@fastify/formbody';
import { afterAll, describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createRealClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { handleInbound } from '../src/brain/router';
import { tickAll } from '../src/scheduler/scheduler';
import { onboardUser } from '../src/brain/onboard';
import { billingUrl, findPayer, payUrl } from '../src/brain/linking';
import { markPaid, trialPhase } from '../src/brain/trial';
import { newToken } from '../src/brain/identity';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { createWaitlist } from '../src/server/waitlist';
import { signStripePayload } from '../src/server/stripe';
import { createProviders } from '../src/bank';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { checkMessage } from '../src/copy/format';
import { ADMIN_ENV, asAdmin } from './support/admin';
import { bankWorld } from './support/fakeBank';
import type { Deps, OutboundMessage, UserState } from '../src/types';

type EventsModule = typeof import('../src/billing/stripeEvents');
type PortalModule = typeof import('../src/billing/portal');
type CopyModule = typeof import('../src/copy/billing');
const lazy = async <T>(rel: string): Promise<T | null> => {
  const path = `../src/${rel}`;
  try { return (await import(/* @vite-ignore */ path)) as T; } catch { return null; }
};
const events = await lazy<EventsModule>('billing/stripeEvents');
const portal = await lazy<PortalModule>('billing/portal');
const billingCopy = await lazy<CopyModule>('copy/billing');

const WHSEC = 'whsec_test_billing';
const BASE = 'https://stash.test';
const UK_PHONE = '+447700900123';
const LAGOS_PHONE = '+2348012345678';
const NO_FEED = { everyday: false } as const;
const START = '2026-11-09T09:00:00Z'; // Monday
const T0 = Date.parse(START) / 1000;
const DAYS = (n: number) => n * 86_400;
const unix = (iso: string) => Math.floor(Date.parse(iso) / 1000);

// ---------------------------------------------------------------------------
// the world
// ---------------------------------------------------------------------------

const dirs: string[] = [];
/** Production readiness (R7-5): the tap on the billing page's one button (the page's own form: same origin, the token in the body). */
async function tap(app: ReturnType<typeof fastify>, path: string) {
  const t = path.split('/').pop()!;
  return app.inject({ method: 'POST', url: path, headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'null', 'sec-fetch-site': 'same-origin' }, payload: `t=${encodeURIComponent(t)}` });
}

function tmpDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'stash-billing-web-'));
  mkdirSync(join(dir, 'sub'));
  writeFileSync(join(dir, 'onboard.html'), '<h1>onboard</h1>');
  dirs.push(dir);
  return dir;
}
afterAll(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

/** A Stripe that answers only what these tests ask it, and remembers every call. */
function fakeStripe(o: { portal?: 'ok' | 'down'; session?: () => Record<string, unknown>; invoiceOf?: Record<string, unknown>; invoicePayments?: 'down'; cancel?: 'ok' | 'down' } = {}) {
  const calls: { method: string; url: string; form: URLSearchParams }[] = [];
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ method: init?.method ?? 'GET', url, form: new URLSearchParams(String(init?.body ?? '')) });
    // Task 8.3: a delete and a full refund cancel the subscription at once (DELETE /v1/subscriptions/{id}).
    if (init?.method === 'DELETE' && url.includes('/subscriptions/') && o.cancel) {
      if (o.cancel === 'down') return new Response(JSON.stringify({ error: { message: 'secret detail about cus_leak', code: 'api_error' } }), { status: 500 });
      return new Response(JSON.stringify({ id: url.split('/').pop(), status: 'canceled' }), { status: 200 });
    }
    if (url.endsWith('/billing_portal/sessions')) {
      if (o.portal === 'down') return new Response(JSON.stringify({ error: { message: 'secret detail about cus_leak and sk_test_leaky', code: 'api_error' } }), { status: 500 });
      return new Response(JSON.stringify({ id: 'bps_1', url: 'https://billing.stripe.com/p/session/test_portal_1' }), { status: 200 });
    }
    if (url.includes('/invoice_payments')) {
      if (o.invoicePayments === 'down') return new Response(JSON.stringify({ error: { message: 'secret detail about cus_leak pi_leak', code: 'api_error' } }), { status: 500 });
      const pi = new URL(url).searchParams.get('payment[payment_intent]') ?? '';
      const invoice = o.invoiceOf?.[pi];
      return new Response(JSON.stringify({ object: 'list', data: invoice === undefined ? [] : [{ invoice }] }), { status: 200 });
    }
    if (url.includes('/checkout/sessions/') && o.session) return new Response(JSON.stringify(o.session()), { status: 200 });
    return new Response(JSON.stringify({ error: { message: 'nope' } }), { status: 404 });
  }) as typeof fetch;
  return { f, calls, portalCalls: () => calls.filter((c) => c.url.endsWith('/billing_portal/sessions')) };
}

async function world(o: { phone?: string; trialEnds?: string; stripe?: ReturnType<typeof fakeStripe> } = {}) {
  let t = new Date(START).getTime();
  const store = createStore();
  const clock = createRealClock(() => new Date(t));
  const logs: string[] = [];
  const stripe = o.stripe ?? fakeStripe();
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: BASE, log: (l) => { logs.push(l); } };
  if (portal) deps.billing = portal.createBilling({ env: { STRIPE_SECRET_KEY: 'sk_test_x' }, baseUrl: BASE, fetch: stripe.f });
  const { userId } = await signUp(deps, { name: 'Sam', phone: o.phone ?? UK_PHONE, personaId: 'sam', consent: true });
  const s = store.require(userId);
  for (const q of s.questions) q.status = 'answered';
  s.profile.trialEndsAt = o.trialEnds ?? '2026-11-16T12:00:00Z';
  delete s.profile.paidAt;
  store.put(s);
  payUrl(deps, store.require(userId)); // a demo persona has no pay token until its first link is made
  await tickAll(deps, new Date(t), NO_FEED); // first sight
  const w = {
    store, deps, userId, logs, stripe,
    state: (): UserState => store.require(userId),
    sub: () => store.require(userId).profile.subscription,
    token: () => store.require(userId).profile.payToken!,
    at: (iso: string) => { t = new Date(iso).getTime(); },
    tick: async (iso: string) => { t = new Date(iso).getTime(); return tickAll(deps, new Date(iso), NO_FEED); },
    all: () => store.require(userId).outbox,
    containing: (needle: string) => store.require(userId).outbox.filter((m) => m.text.includes(needle)),
    text: async (raw: string): Promise<OutboundMessage[]> => handleInbound(deps, { userId, text: raw, channel: 'simulator' }),
    phase: () => trialPhase(store.require(userId).profile, new Date(t)),
  };
  return w;
}
type World = Awaited<ReturnType<typeof world>>;

// ---- events -----------------------------------------------------------------------------------------------------

let seq = 0;
const ev = (type: string, object: Record<string, unknown>, created = T0, id = `evt_${++seq}`) => ({ id, type, created, data: { object } });

const session = (w: World, over: Record<string, unknown> = {}) => ({
  id: 'cs_test_abcdefghijkl', object: 'checkout.session', mode: 'subscription', status: 'complete', payment_status: 'paid', amount_total: 499, currency: 'gbp',
  client_reference_id: w.userId, customer: 'cus_1', subscription: 'sub_1', invoice: 'in_1', metadata: { stash_pay_token: w.token() }, ...over,
});
const subObj = (w: World, over: Record<string, unknown> = {}) => ({
  id: 'sub_1', object: 'subscription', customer: 'cus_1', status: 'active', cancel_at_period_end: false, current_period_end: unix('2026-12-09T09:00:00Z'),
  latest_invoice: 'in_1', items: { data: [{ price: { unit_amount: 499, currency: 'gbp' } }] }, metadata: { stash_user: w.userId, stash_pay_token: w.token() }, ...over,
});
const invoice = (over: Record<string, unknown> = {}) => ({
  id: 'in_2', object: 'invoice', customer: 'cus_1', subscription: 'sub_1', amount_paid: 499, currency: 'gbp',
  lines: { data: [{ period: { end: unix('2026-12-09T09:00:00Z') } }] }, ...over,
});
const charge = (over: Record<string, unknown> = {}) => ({
  id: 'ch_1', object: 'charge', customer: 'cus_1', amount: 499, amount_refunded: 499, refunded: true, invoice: 'in_1', currency: 'gbp', ...over,
});

/** The webhook, as it is wired in production (src/server/index.ts): the new handler, or on the old commit the unchecked markPaid hook. */
async function server(w: World) {
  const app = await buildServer({
    store: w.store, clock: w.deps.clock, handlers: {} as AppHandlers, webDir: tmpDir(), waitlist: createWaitlist(),
    env: { STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: WHSEC }, log: (l) => { w.logs.push(l); },
    ...(events
      ? { onStripeEvent: (e: Parameters<EventsModule['handleStripeEvent']>[2]) => events.handleStripeEvent(w.deps, {}, e) }
      : { onSubscriptionPaid: async (token: string, userId?: string) => { const s = findPayer(w.deps, token, userId); if (s) await markPaid(w.deps, s); } }),
  });
  const post = (event: Record<string, unknown>) => {
    const raw = JSON.stringify(event);
    return app.inject({
      method: 'POST', url: '/webhooks/stripe', payload: raw,
      headers: { 'content-type': 'application/json', 'stripe-signature': signStripePayload(raw, WHSEC, Math.floor(Date.now() / 1000)) },
    });
  };
  return { app, post };
}

/** A person who has paid through a real checkout event: subscription sub_1 of customer cus_1, active, with a period end of 9 Dec. */
async function paid(w: World, over: { created?: number; periodEnd?: string; cancelAtPeriodEnd?: boolean } = {}) {
  const s = await server(w);
  const created = over.created ?? T0 + 60;
  await s.post(ev('checkout.session.completed', session(w), created));
  if (over.periodEnd || over.cancelAtPeriodEnd) {
    await s.post(ev('customer.subscription.updated', subObj(w, {
      current_period_end: unix(over.periodEnd ?? '2026-12-09T09:00:00Z'), cancel_at_period_end: over.cancelAtPeriodEnd === true,
    }), created + 1));
  }
  return s;
}

const thanks = (w: World) => w.all().filter((m) => m.text.includes("you're all set"));
const billingNotes = (w: World) => w.all().filter((m) => m.kind === 'billing' || m.text.includes("didn't go through") || m.text.includes('has ended, so I') || m.text.includes('was refunded'));
const failedNote = (w: World) => w.containing("didn't go through");
const endedNote = (w: World) => w.containing('subscription has ended');

// ---------------------------------------------------------------------------
// 1. checkout.session.completed
// ---------------------------------------------------------------------------

describe('1. checkout.session.completed', () => {
  it('a paid session at our price for this person: the subscription is stored, access begins, the thanks goes once', async () => {
    const w = await world();
    const { post } = await server(w);
    const res = await post(ev('checkout.session.completed', session(w), T0 + 10));
    expect(res.statusCode).toBe(200);
    const sub = w.sub();
    expect(sub).toMatchObject({ customerId: 'cus_1', subscriptionId: 'sub_1', status: 'active', cancelAtPeriodEnd: false });
    expect(w.state().profile.paidAt).toBeDefined();
    expect(w.phase()).toBe('paid');
    expect(thanks(w)).toHaveLength(1);
  });

  it('a payment that settles later (checkout.session.async_payment_succeeded): "unpaid" at first gives nothing, the success gives access', async () => {
    const w = await world();
    const { post } = await server(w);
    await post(ev('checkout.session.completed', session(w, { payment_status: 'unpaid' }), T0 + 10));
    expect(w.sub()).toBeUndefined();
    await post(ev('checkout.session.async_payment_succeeded', session(w), T0 + 20));
    expect(w.sub()).toMatchObject({ subscriptionId: 'sub_1', status: 'active' });
    expect(thanks(w)).toHaveLength(1);
  });

  it('a trial with nothing to pay (no_payment_required, amount 0) is accepted as trialing', async () => {
    const w = await world();
    const { post } = await server(w);
    await post(ev('checkout.session.completed', session(w, { payment_status: 'no_payment_required', amount_total: 0 }), T0 + 10));
    expect(w.sub()).toMatchObject({ subscriptionId: 'sub_1', status: 'trialing' });
    expect(thanks(w)).toHaveLength(1);
  });

  it.each([
    ['unpaid', { payment_status: 'unpaid' }],
    ['not complete', { status: 'open' }],
    ['expired', { status: 'expired', payment_status: 'unpaid' }],
    ['a different amount (£3.99)', { amount_total: 399 }],
    ['a different amount (£499.00)', { amount_total: 49900 }],
    ['no amount at all', { amount_total: undefined }],
    ['a different currency', { currency: 'usd' }],
    ['no currency', { currency: undefined }],
    ['no customer', { customer: undefined }],
    ['no subscription', { subscription: undefined }],
    ['a payment-mode session', { mode: 'payment' }],
  ])('%s: nobody is given access, nothing is stored, nothing is sent', async (_name, over) => {
    const w = await world();
    const { post } = await server(w);
    const before = JSON.stringify(w.state().profile);
    expect((await post(ev('checkout.session.completed', session(w, over), T0 + 10))).statusCode).toBe(200);
    expect(w.sub()).toBeUndefined();
    expect(w.state().profile.paidAt).toBeUndefined();
    expect(JSON.stringify(w.state().profile)).toBe(before);
    expect(thanks(w)).toHaveLength(0);
    expect(w.phase()).not.toBe('paid');
  });

  it('a session that names no known person, or two different people, grants nothing', async () => {
    const w = await world();
    const other = await world();
    const { post } = await server(w);
    await post(ev('checkout.session.completed', session(w, { client_reference_id: 'u_nobody', metadata: {} }), T0 + 10));
    expect(w.sub()).toBeUndefined();
    // The user id says one person and the pay token another.
    await signUp(w.deps, { name: 'Alex', phone: '+447700900456', personaId: 'alex', consent: true }).then(async ({ userId }) => {
      const mixed = session(w, { client_reference_id: userId });
      await post(ev('checkout.session.completed', mixed, T0 + 11));
      expect(w.store.require(userId).profile.subscription).toBeUndefined();
      expect(w.store.require(userId).profile.paidAt).toBeUndefined();
      expect(w.sub()).toBeUndefined();
      expect(w.state().profile.paidAt).toBeUndefined();
      expect(thanks(w)).toHaveLength(0);
    });
    void other;
  });

  it('a Nigerian person whose price is not set cannot be granted access by any session', async () => {
    const w = await world({ phone: LAGOS_PHONE });
    const { post } = await server(w);
    await post(ev('checkout.session.completed', session(w, { amount_total: 300000, currency: 'ngn' }), T0 + 10));
    expect(w.sub()).toBeUndefined();
    expect(w.state().profile.paidAt).toBeUndefined();
  });

  it('the same payment again (a second event, the return page) never sends a second thanks', async () => {
    const w = await world();
    const { post } = await server(w);
    await post(ev('checkout.session.completed', session(w), T0 + 10));
    await post(ev('checkout.session.completed', session(w), T0 + 11));
    expect(thanks(w)).toHaveLength(1);
    expect(w.sub()?.subscriptionId).toBe('sub_1');
  });

  it('a later paid session from someone whose first subscription is still live changes nothing', async () => {
    const w = await world();
    const { post } = await server(w);
    await post(ev('checkout.session.completed', session(w), T0 + 10));
    await post(ev('checkout.session.completed', session(w, { subscription: 'sub_2', customer: 'cus_2' }), T0 + 20));
    expect(w.sub()).toMatchObject({ subscriptionId: 'sub_1', customerId: 'cus_1' });
  });
});

describe('1b. the return page checks the same things as the webhook', () => {
  async function pay(w: World, sessionBody: () => Record<string, unknown>) {
    const stripe = fakeStripe({ session: sessionBody });
    const app = fastify();
    await app.register(formbody);
    registerLinkRoutes(app, {
      deps: w.deps, providers: createProviders({}, globalThis.fetch as typeof fetch, () => w.deps.clock.now()), env: { STRIPE_SECRET_KEY: 'sk_test_x' },
      baseUrl: BASE, onBackground: () => {}, stripeFetch: stripe.f, log: (l) => { w.logs.push(l); },
    });
    return app;
  }

  it('a complete, paid session at our price: access begins with the same stored fields as the webhook', async () => {
    const w = await world();
    const app = await pay(w, () => session(w));
    const r = await app.inject({ method: 'GET', url: `/pay/${w.token()}?session_id=cs_test_abcdefghijkl` });
    expect(r.statusCode).toBe(200);
    expect(r.body).toContain('<title>All set</title>');
    expect(w.sub()).toMatchObject({ customerId: 'cus_1', subscriptionId: 'sub_1', status: 'active', cancelAtPeriodEnd: false });
    expect(thanks(w)).toHaveLength(1);
  });

  it.each([
    ['unpaid', { payment_status: 'unpaid' }],
    ['the wrong amount', { amount_total: 100 }],
    ['the wrong currency', { currency: 'eur' }],
  ])('a complete session that is %s does not give access (the person is sent to pay)', async (_n, over) => {
    const w = await world();
    const app = await pay(w, () => session(w, over));
    const r = await app.inject({ method: 'GET', url: `/pay/${w.token()}?session_id=cs_test_abcdefghijkl` });
    expect(w.sub()).toBeUndefined();
    expect(w.state().profile.paidAt).toBeUndefined();
    expect(thanks(w)).toHaveLength(0);
    expect(r.body).not.toContain('<title>All set</title>');
  });

  it("a session made for someone else's pay token does not give this person access", async () => {
    const w = await world();
    const app = await pay(w, () => session(w, { metadata: { stash_pay_token: 'some-other-persons-token' } }));
    await app.inject({ method: 'GET', url: `/pay/${w.token()}?session_id=cs_test_abcdefghijkl` });
    expect(w.sub()).toBeUndefined();
  });
});

describe('1c. restarting after access has ended', () => {
  it('the pay link of someone whose subscription has ended goes to a new checkout (it used to say "all set" because paidAt was set), carrying who they are', async () => {
    const w = await world();
    const { post } = await paid(w, { periodEnd: '2026-11-12T09:00:00Z' });
    await post(ev('customer.subscription.deleted', subObj(w, { status: 'canceled', current_period_end: unix('2026-11-12T09:00:00Z') }), T0 + 100));
    w.at('2026-11-13T09:00:00Z');
    const forms: string[] = [];
    const f = (async (_u: RequestInfo | URL, init?: RequestInit) => {
      forms.push(String(init?.body ?? ''));
      return new Response(JSON.stringify({ id: 'cs_test_abcdefghijkl', url: 'https://checkout.stripe.com/x' }), { status: 200 });
    }) as typeof fetch;
    const app = fastify();
    await app.register(formbody);
    registerLinkRoutes(app, {
      deps: w.deps, providers: createProviders({}, globalThis.fetch as typeof fetch, () => w.deps.clock.now()), env: { STRIPE_SECRET_KEY: 'sk_test_x' },
      baseUrl: BASE, onBackground: () => {}, stripeFetch: f, log: (l) => { w.logs.push(l); },
    });
    const r = await app.inject({ method: 'GET', url: `/pay/${w.token()}` });
    expect(r.statusCode).toBe(303);
    expect(r.headers.location).toBe('https://checkout.stripe.com/x');
    const p = new URLSearchParams(forms[0]);
    expect(p.get('line_items[0][price_data][unit_amount]')).toBe('499');
    expect(p.get('client_reference_id')).toBe(w.userId);
    expect(p.get('subscription_data[metadata][stash_user]')).toBe(w.userId);
    // Someone who still has access sees "all set" and is not sent to pay twice.
    const live = await world();
    await paid(live);
    const app2 = fastify();
    await app2.register(formbody);
    registerLinkRoutes(app2, { deps: live.deps, providers: createProviders({}, globalThis.fetch as typeof fetch, () => live.deps.clock.now()), env: { STRIPE_SECRET_KEY: 'sk_test_x' }, baseUrl: BASE, onBackground: () => {}, stripeFetch: f });
    const ok = await app2.inject({ method: 'GET', url: `/pay/${live.token()}` });
    expect(ok.statusCode).toBe(200);
    expect(ok.body).toContain('<title>All set</title>');
  });

  it('a person who has opted out (STOP) and then pays gets access but no thanks message', async () => {
    const w = await world();
    const { post } = await server(w);
    await w.text('STOP');
    const before = w.all().length;
    await post(ev('checkout.session.completed', session(w), T0 + 10));
    expect(w.sub()?.status).toBe('active');
    expect(w.all().length).toBe(before);
  });
});

// ---------------------------------------------------------------------------
// 2. one test per Stripe event
// ---------------------------------------------------------------------------

describe('2. customer.subscription.created', () => {
  it('a paying subscription at our price that names the person (stash_user) is adopted; the period end is stored; one thanks', async () => {
    const w = await world();
    const { post } = await server(w);
    await post(ev('customer.subscription.created', subObj(w), T0 + 10));
    expect(w.sub()).toMatchObject({ customerId: 'cus_1', subscriptionId: 'sub_1', status: 'active', cancelAtPeriodEnd: false, currentPeriodEnd: '2026-12-09T09:00:00.000Z' });
    expect(w.phase()).toBe('paid');
    expect(thanks(w)).toHaveLength(1);
  });

  it.each([
    ['at a different price', { items: { data: [{ price: { unit_amount: 100, currency: 'gbp' } }] } }],
    ['in a different currency', { items: { data: [{ price: { unit_amount: 499, currency: 'usd' } }] } }],
    ['with no price on it', { items: { data: [] } }],
    ['not yet paid (incomplete)', { status: 'incomplete' }],
    ['with no customer', { customer: undefined }],
  ])('a subscription %s is not adopted: no access', async (_n, over) => {
    const w = await world();
    const { post } = await server(w);
    await post(ev('customer.subscription.created', subObj(w, over), T0 + 10));
    expect(w.sub()).toBeUndefined();
    expect(w.state().profile.paidAt).toBeUndefined();
  });

  it('when the checkout came first, the created event only fills what is unknown (the period end) and never changes the state', async () => {
    const w = await world();
    const { post } = await server(w);
    await post(ev('checkout.session.completed', session(w), T0 + 10));
    expect(w.sub()?.currentPeriodEnd).toBeUndefined();
    await post(ev('customer.subscription.created', subObj(w, { status: 'incomplete' }), T0 + 10));
    expect(w.sub()).toMatchObject({ status: 'active', currentPeriodEnd: '2026-12-09T09:00:00.000Z' });
    expect(thanks(w)).toHaveLength(1);
  });
});

describe('2. customer.subscription.updated', () => {
  const periods = (iso: string) => ({ current_period_end: unix(iso) });

  it.each(['active', 'trialing'])('%s: access, whatever the date', async (status) => {
    const w = await world();
    const { post } = await paid(w);
    await post(ev('customer.subscription.updated', subObj(w, { status }), T0 + 100));
    expect(w.sub()?.status).toBe(status);
    w.at('2027-03-01T09:00:00Z');
    expect(w.phase()).toBe('paid');
  });

  it('past_due: access continues, one note is owed', async () => {
    const w = await world();
    const { post } = await paid(w);
    await post(ev('customer.subscription.updated', subObj(w, { status: 'past_due', latest_invoice: 'in_9' }), T0 + 100));
    expect(w.sub()).toMatchObject({ status: 'past_due', pastDueKey: 'in_9' });
    expect(w.phase()).toBe('paid');
  });

  it.each(['unpaid', 'canceled', 'incomplete_expired'])('%s: access runs to the end of the paid period, then stops', async (status) => {
    const w = await world();
    const { post } = await paid(w);
    await post(ev('customer.subscription.updated', subObj(w, { status, ...periods('2026-11-20T09:00:00Z') }), T0 + 100));
    expect(w.sub()?.status).toBe(status);
    w.at('2026-11-19T09:00:00Z');
    expect(w.phase()).toBe('paid');
    w.at('2026-11-20T09:00:01Z');
    expect(w.phase()).toBe('ended');
    expect((await w.text('hello'))[0].text).toContain('/pay/');
  });

  it('a lapsed subscription whose period is already over has no access at once', async () => {
    const w = await world();
    const { post } = await paid(w);
    await post(ev('customer.subscription.updated', subObj(w, { status: 'unpaid', ...periods('2026-11-01T09:00:00Z') }), T0 + 100));
    expect(w.phase()).toBe('ended');
  });

  it('incomplete: not paid yet, so it neither grants nor takes away', async () => {
    const w = await world();
    const { post } = await paid(w);
    await post(ev('customer.subscription.updated', subObj(w, { status: 'incomplete' }), T0 + 100));
    expect(w.sub()?.status).toBe('incomplete');
    expect(w.phase()).toBe('paid'); // paidAt is still a record of a payment: fail-safe for a payer
  });

  it('cancel_at_period_end: access carries on until the period ends, not before; resuming brings it back', async () => {
    const w = await world();
    const { post } = await paid(w);
    await post(ev('customer.subscription.updated', subObj(w, { cancel_at_period_end: true, ...periods('2026-11-20T09:00:00Z') }), T0 + 100));
    expect(w.sub()).toMatchObject({ status: 'active', cancelAtPeriodEnd: true, currentPeriodEnd: '2026-11-20T09:00:00.000Z' });
    w.at('2026-11-20T08:59:00Z');
    expect(w.phase()).toBe('paid');
    w.at('2026-11-20T09:00:00Z');
    expect(w.phase()).toBe('ended');
    await post(ev('customer.subscription.updated', subObj(w, { cancel_at_period_end: false, ...periods('2026-12-20T09:00:00Z') }), T0 + 200));
    expect(w.sub()?.cancelAtPeriodEnd).toBe(false);
    expect(w.phase()).toBe('paid');
  });

  it('a status we do not know changes nothing', async () => {
    const w = await world();
    const { post } = await paid(w);
    const before = JSON.stringify(w.sub());
    await post(ev('customer.subscription.updated', subObj(w, { status: 'paused' }), T0 + 100));
    expect(JSON.stringify(w.sub())).toBe(before);
  });
});

describe('2. customer.subscription.deleted', () => {
  it('marks it canceled; access runs to the end of the paid period, then stops', async () => {
    const w = await world();
    const { post } = await paid(w, { periodEnd: '2026-11-20T09:00:00Z' });
    await post(ev('customer.subscription.deleted', subObj(w, { status: 'canceled', current_period_end: unix('2026-11-20T09:00:00Z') }), T0 + 100));
    expect(w.sub()?.status).toBe('canceled');
    w.at('2026-11-15T09:00:00Z');
    expect(w.phase()).toBe('paid');
    w.at('2026-11-21T09:00:00Z');
    expect(w.phase()).toBe('ended');
  });

  it('for a subscription nobody has stored, nothing changes', async () => {
    const w = await world();
    const { post } = await paid(w);
    const before = JSON.stringify(w.state());
    await post(ev('customer.subscription.deleted', subObj(w, { id: 'sub_other', customer: 'cus_other', metadata: {} }), T0 + 100));
    expect(JSON.stringify(w.state())).toBe(before);
  });
});

describe('2. invoice.payment_failed', () => {
  it('a subscriber moves to past_due, keeps access, and one note is owed for that invoice', async () => {
    const w = await world();
    const { post } = await paid(w);
    await post(ev('invoice.payment_failed', invoice({ id: 'in_5' }), T0 + 100));
    expect(w.sub()).toMatchObject({ status: 'past_due', pastDueKey: 'in_5' });
    expect(w.phase()).toBe('paid');
  });

  it('a first payment that never went through (incomplete) is not "keep your updates": no note', async () => {
    const w = await world();
    const { post } = await server(w);
    await post(ev('customer.subscription.created', subObj(w, { status: 'incomplete' }), T0 + 10));
    await post(ev('invoice.payment_failed', invoice({ id: 'in_5' }), T0 + 20));
    expect(w.sub()?.pastDueKey).toBeUndefined();
  });

  it('for a subscription nobody has stored, nothing changes', async () => {
    const w = await world();
    const { post } = await paid(w);
    const before = JSON.stringify(w.state());
    await post(ev('invoice.payment_failed', invoice({ subscription: 'sub_other', customer: 'cus_other' }), T0 + 100));
    await post(ev('invoice.payment_failed', invoice({ subscription: undefined }), T0 + 101));
    expect(JSON.stringify(w.state())).toBe(before);
  });
});

describe('2. invoice.paid / invoice.payment_succeeded', () => {
  it.each(['invoice.paid', 'invoice.payment_succeeded'])('%s puts a past-due subscription right: active, the owed note is dropped, the period end moves on', async (type) => {
    const w = await world();
    const { post } = await paid(w);
    await post(ev('invoice.payment_failed', invoice({ id: 'in_5' }), T0 + 100));
    await post(ev(type, invoice({ id: 'in_5', lines: { data: [{ period: { end: unix('2027-01-09T09:00:00Z') } }] } }), T0 + 200));
    expect(w.sub()).toMatchObject({ status: 'active', currentPeriodEnd: '2027-01-09T09:00:00.000Z', lastInvoiceId: 'in_5' });
    expect(w.sub()?.pastDueKey).toBeUndefined();
  });

  it('a late paid invoice does not bring back a subscription that has ended', async () => {
    const w = await world();
    const { post } = await paid(w, { periodEnd: '2026-11-12T09:00:00Z' });
    await post(ev('customer.subscription.deleted', subObj(w, { status: 'canceled', current_period_end: unix('2026-11-12T09:00:00Z') }), T0 + 100));
    await post(ev('invoice.paid', invoice({ id: 'in_7' }), T0 + 200));
    expect(w.sub()?.status).toBe('canceled');
    w.at('2026-11-13T09:00:00Z');
    expect(w.phase()).toBe('ended');
  });

  it('the first payment of a subscription we only saw start gives access only for our amount', async () => {
    const w = await world();
    const { post } = await server(w);
    await post(ev('customer.subscription.created', subObj(w, { status: 'incomplete' }), T0 + 10));
    // The checkout adopts nothing here; make the record by hand the way a delayed first payment would leave it.
    const s = w.state();
    s.profile.subscription = { subscriptionId: 'sub_1', customerId: 'cus_1', status: 'incomplete', cancelAtPeriodEnd: false, eventAt: T0 + 10 };
    w.store.put(s);
    await post(ev('invoice.paid', invoice({ id: 'in_1', amount_paid: 100 }), T0 + 20));
    expect(w.sub()?.status).toBe('incomplete');
    await post(ev('invoice.paid', invoice({ id: 'in_1', amount_paid: 499 }), T0 + 21));
    expect(w.sub()?.status).toBe('active');
  });
});

describe('2. charge.refunded', () => {
  it('a full refund of the current payment ends access now, with one line', async () => {
    const w = await world();
    const { post } = await paid(w);
    expect(w.phase()).toBe('paid');
    await post(ev('charge.refunded', charge(), T0 + 100));
    expect(w.sub()?.refundedAt).toBeDefined();
    expect(w.phase()).toBe('ended');
    const reply = await w.text('hello');
    expect(reply).toHaveLength(1);
    expect(reply[0].text).toContain('refunded');
    expect(reply[0].text).toContain('/pay/');
  });

  it('Stripe\'s "refunded" flag counts as full even when the amounts are missing', async () => {
    const w = await world();
    const { post } = await paid(w);
    await post(ev('charge.refunded', charge({ amount: undefined, amount_refunded: undefined, refunded: true }), T0 + 100));
    expect(w.phase()).toBe('ended');
  });

  it('a partial refund changes nothing', async () => {
    const w = await world();
    const { post } = await paid(w);
    const before = JSON.stringify(w.state().profile);
    await post(ev('charge.refunded', charge({ amount_refunded: 200, refunded: false }), T0 + 100));
    expect(JSON.stringify(w.state().profile)).toBe(before);
    expect(w.phase()).toBe('paid');
  });

  it('a refund of an older month\'s invoice is not this payment: access stays', async () => {
    const w = await world();
    const { post } = await paid(w);
    await post(ev('invoice.paid', invoice({ id: 'in_2' }), T0 + 100));
    await post(ev('charge.refunded', charge({ invoice: 'in_1' }), T0 + 200));
    expect(w.sub()?.refundedAt).toBeUndefined();
    expect(w.phase()).toBe('paid');
  });

  describe('a charge that carries no invoice (Stripe API 2025-03-31 and later)', () => {
    const noInvoice = (over: Record<string, unknown> = {}) => charge({ invoice: undefined, ...over });
    const renewed = async (w: World) => {
      const s = await paid(w);
      // The December renewal: its paid invoice names its own charge and payment intent.
      await s.post(ev('invoice.paid', invoice({ id: 'in_2', charge: 'ch_dec', payment_intent: 'pi_dec' }), unix('2026-12-09T09:00:00Z')));
      return s;
    };

    it('a full refund of an OLDER charge (November\'s) leaves access, with a safe log line', async () => {
      const w = await world();
      const { post } = await renewed(w);
      await post(ev('charge.refunded', noInvoice({ id: 'ch_nov', payment_intent: 'pi_nov' }), unix('2026-12-10T09:00:00Z')));
      expect(w.sub()?.refundedAt).toBeUndefined();
      w.at('2026-12-10T10:00:00Z');
      expect(w.phase()).toBe('paid');
      await w.tick('2026-12-10T09:00:00Z');
      await w.tick('2026-12-10T18:00:00Z');
      expect(w.containing('was refunded')).toHaveLength(0);
      expect(w.logs.join('\n')).toContain('stripe charge.refunded for');
      expect(w.logs.join('\n')).toContain('refund not placed');
    });

    it.each([
      ['its charge id', { id: 'ch_dec', payment_intent: 'pi_other' }],
      ['its payment intent', { id: 'ch_new_name', payment_intent: 'pi_dec' }],
    ])('a full refund matched by %s still ends access now', async (_n, over) => {
      const w = await world();
      const { post } = await renewed(w);
      await post(ev('charge.refunded', noInvoice(over), unix('2026-12-10T09:00:00Z')));
      expect(w.sub()?.refundedAt).toBeDefined();
      w.at('2026-12-10T10:00:00Z');
      expect(w.phase()).toBe('ended');
    });

    it('the newer "payments" list on an invoice names the current payment too', async () => {
      const w = await world();
      const { post } = await paid(w);
      await post(ev('invoice.paid', invoice({ id: 'in_2', payments: { data: [{ payment: { type: 'payment_intent', payment_intent: 'pi_basil' } }] } }), T0 + 200));
      await post(ev('charge.refunded', noInvoice({ id: 'ch_x', payment_intent: 'pi_old' }), T0 + 300));
      expect(w.sub()?.refundedAt).toBeUndefined();
      await post(ev('charge.refunded', noInvoice({ id: 'ch_y', payment_intent: 'pi_basil' }), T0 + 301));
      expect(w.sub()?.refundedAt).toBeDefined();
    });

    it('when the current payment cannot be identified at all, a refund with no invoice is not placed: access stays', async () => {
      const w = await world();
      const { post } = await paid(w); // the checkout named an invoice but no charge
      await post(ev('charge.refunded', noInvoice({ id: 'ch_unknown' }), T0 + 300));
      expect(w.sub()?.refundedAt).toBeUndefined();
      expect(w.phase()).toBe('paid');
    });
  });

  // Stripe's current API (2025-03-31 "basil" on): a subscription Checkout Session has payment_intent null; an invoice names its subscription under
  // parent.subscription_details and carries no charge, payment_intent or payments in a webhook; a charge carries no invoice. A refund is tied to
  // the current invoice by asking Stripe (invoice_payments), which these tests mock.
  describe('on the current API shapes (no ids on the invoice, no invoice on the charge)', () => {
    const basilSession = (w: World) => session(w, { payment_intent: null });
    const basilInvoice = (over: Record<string, unknown> = {}) => invoice({ subscription: undefined, parent: { subscription_details: { subscription: 'sub_1' } }, ...over });
    const basilCharge = (over: Record<string, unknown> = {}) => charge({ invoice: undefined, id: 'ch_1', payment_intent: 'pi_1', ...over });
    const checkoutOnly = async (w: World) => {
      const s = await server(w);
      await s.post(ev('checkout.session.completed', basilSession(w), T0 + 10));
      await s.post(ev('invoice.paid', basilInvoice({ id: 'in_1' }), T0 + 11));
      return s;
    };
    const lookups = (w: World) => w.stripe.calls.filter((c) => c.url.includes('/invoice_payments'));

    it('(a) a checkout-only payer with a full refund of the current payment: Stripe says it paid the current invoice, access ends now, one line', async () => {
      const w = await world({ stripe: fakeStripe({ invoiceOf: { pi_1: 'in_1' } }) });
      const { post } = await checkoutOnly(w);
      expect(w.sub()?.paymentIds ?? []).toEqual([]); // nothing on the current API tells which charge is current
      await w.tick('2026-11-09T10:00:00Z');
      await post(ev('charge.refunded', basilCharge(), unix('2026-11-09T11:00:00Z')));
      expect(lookups(w)).toHaveLength(1);
      expect(lookups(w)[0].method).toBe('GET');
      const q = new URL(lookups(w)[0].url).searchParams;
      expect(q.get('payment[type]')).toBe('payment_intent');
      expect(q.get('payment[payment_intent]')).toBe('pi_1');
      expect(q.get('limit')).toBe('1');
      expect(w.sub()?.refundedAt).toBeDefined();
      w.at('2026-11-09T12:00:00Z');
      expect(w.phase()).toBe('ended');
      await w.tick('2026-11-09T18:00:00Z');
      expect(w.containing('was refunded')).toHaveLength(1);
      await post(ev('charge.refunded', basilCharge(), unix('2026-11-09T19:00:00Z'))); // Stripe sends a second event for the same refund
      await w.tick('2026-11-10T09:00:00Z');
      await w.tick('2026-11-10T18:00:00Z');
      expect(w.containing('was refunded')).toHaveLength(1);
    });

    it('(b) a renewal paid on in_2: a full refund of the November payment (its payment intent is in_1\'s) leaves access; the renewal\'s own refund ends it', async () => {
      const w = await world({ stripe: fakeStripe({ invoiceOf: { pi_1: 'in_1', pi_2: 'in_2' } }) });
      const { post } = await checkoutOnly(w);
      await post(ev('invoice.paid', basilInvoice({ id: 'in_2' }), unix('2026-12-09T09:00:00Z')));
      await post(ev('charge.refunded', basilCharge(), unix('2026-12-10T09:00:00Z')));
      expect(w.sub()?.refundedAt).toBeUndefined();
      w.at('2026-12-10T10:00:00Z');
      expect(w.phase()).toBe('paid');
      expect(w.logs.join('\n')).toContain('refund of an older invoice');
      await post(ev('charge.refunded', basilCharge({ id: 'ch_2', payment_intent: 'pi_2' }), unix('2026-12-10T11:00:00Z')));
      expect(w.sub()?.refundedAt).toBeDefined();
      expect(w.phase()).toBe('ended');
    });

    it('(c) Stripe answering 500 (or nothing, or something that is not an invoice id): access stays, and the log carries no Stripe text and no ids', async () => {
      const w = await world({ stripe: fakeStripe({ invoicePayments: 'down' }) });
      const { post } = await checkoutOnly(w);
      await post(ev('charge.refunded', basilCharge(), unix('2026-11-09T11:00:00Z')));
      expect(w.sub()?.refundedAt).toBeUndefined();
      expect(w.phase()).toBe('paid');
      const log = w.logs.join('\n');
      expect(log).toContain('stripe invoice lookup failed: StripeError (code api_error, status 500): Stripe had a problem');
      expect(log).toContain('refund not placed');
      for (const leak of ['secret detail', 'cus_leak', 'pi_leak', 'pi_1', 'in_1', 'cus_1', 'ch_1']) expect(log, leak).not.toContain(leak);
      const none = await world({ stripe: fakeStripe({ invoiceOf: {} }) });
      const n = await checkoutOnly(none);
      await n.post(ev('charge.refunded', basilCharge(), unix('2026-11-09T11:00:00Z')));
      expect(none.sub()?.refundedAt).toBeUndefined();
      const bad = await world({ stripe: fakeStripe({ invoiceOf: { pi_1: 'not an id!' } }) });
      const b = await checkoutOnly(bad);
      await b.post(ev('charge.refunded', basilCharge(), unix('2026-11-09T11:00:00Z')));
      expect(bad.sub()?.refundedAt).toBeUndefined();
      expect(bad.phase()).toBe('paid');
    });

    it('with no Stripe key (no way to ask) a refund that carries no invoice is not placed', async () => {
      const w = await world({ stripe: fakeStripe({ invoiceOf: { pi_1: 'in_1' } }) });
      const { post } = await checkoutOnly(w);
      w.deps.billing = undefined;
      await post(ev('charge.refunded', basilCharge(), unix('2026-11-09T11:00:00Z')));
      expect(w.sub()?.refundedAt).toBeUndefined();
    });

    it('(d) DELETE while Stripe is being asked: nothing is saved, nothing is sent', async () => {
      const g = gate();
      const stripe = fakeStripe({ invoiceOf: { pi_1: 'in_1' } });
      const slow = (async (input: RequestInfo | URL, init?: RequestInit) => { if (String(input).includes('/invoice_payments')) { g.hit(); await g.promise; } return stripe.f(input, init); }) as typeof fetch;
      const w = await world({ stripe: { ...stripe, f: slow } });
      const { post } = await checkoutOnly(w);
      const sentAfter: string[] = [];
      const res = post(ev('charge.refunded', basilCharge(), unix('2026-11-09T11:00:00Z')));
      await until(() => g.hits() > 0);
      await deleteEverything(w);
      const real = w.deps.send;
      w.deps.send = (async (...a: Parameters<typeof real>) => { sentAfter.push(a[1]); return real(...a); }) as typeof real;
      expect(w.store.get(w.userId)).toBeUndefined();
      g.open();
      expect((await res).statusCode).toBe(200);
      expect(w.store.get(w.userId)).toBeUndefined();
      expect(w.store.list().some((u) => u.profile.userId === w.userId)).toBe(false);
      expect(sentAfter).toEqual([]);
    });
  });

  it('a refund for a customer nobody has stored changes nothing; a payment after a refund (a new invoice) brings access back', async () => {
    // Task 8.3: a full refund now cancels the subscription at once. Only when that cancel FAILS can the same subscription invoice again,
    // so that is the case kept here (and the operator is told to cancel it by hand).
    const w = await world({ stripe: fakeStripe({ cancel: 'down' }) });
    const { post } = await paid(w);
    const before = JSON.stringify(w.state());
    await post(ev('charge.refunded', charge({ customer: 'cus_other' }), T0 + 100));
    expect(JSON.stringify(w.state())).toBe(before);
    await post(ev('charge.refunded', charge(), T0 + 110));
    expect(w.phase()).toBe('ended');
    expect(w.logs.filter((l) => l.startsWith('billing needs a manual cancel'))).toHaveLength(1);
    await post(ev('invoice.paid', invoice({ id: 'in_9' }), T0 + 200));
    expect(w.phase()).toBe('paid');
  });

  it('the early-access waitlist refund still works beside it (the route keeps both)', async () => {
    const w = await world();
    const { post } = await server(w);
    const res = await post(ev('charge.refunded', { id: 'ch_w', refunded: true, payment_intent: 'pi_waitlist_1', customer: 'cus_w' }, T0 + 5));
    expect(res.statusCode).toBe(200);
  });
});

// ---------------------------------------------------------------------------
// 3. out of order, twice, for nobody
// ---------------------------------------------------------------------------

describe('3. events out of order and twice', () => {
  it('a stale event never overwrites a newer state (cancelled, then an older "active" arrives)', async () => {
    const w = await world();
    const { post } = await paid(w);
    await post(ev('customer.subscription.updated', subObj(w, { status: 'canceled', current_period_end: unix('2026-11-12T09:00:00Z') }), T0 + 500));
    await post(ev('customer.subscription.updated', subObj(w, { status: 'active' }), T0 + 300));
    expect(w.sub()?.status).toBe('canceled');
    expect(w.sub()?.eventAt).toBe(T0 + 500);
    w.at('2026-11-13T09:00:00Z');
    expect(w.phase()).toBe('ended');
  });

  it('a stale payment_failed arriving after the invoice was paid does not make it past_due', async () => {
    const w = await world();
    const { post } = await paid(w);
    await post(ev('invoice.paid', invoice({ id: 'in_5' }), T0 + 500));
    await post(ev('invoice.payment_failed', invoice({ id: 'in_5' }), T0 + 300));
    expect(w.sub()?.status).toBe('active');
    expect(w.sub()?.pastDueKey).toBeUndefined();
  });

  it('the same event twice (the same id) is applied once; the same fact in a second event is harmless', async () => {
    const w = await world();
    const { post } = await server(w);
    const e = ev('checkout.session.completed', session(w), T0 + 10, 'evt_same');
    await post(e);
    await post(e);
    await post(ev('checkout.session.completed', session(w), T0 + 10));
    expect(thanks(w)).toHaveLength(1);
    const failed = ev('invoice.payment_failed', invoice({ id: 'in_5' }), T0 + 100, 'evt_pf');
    await post(failed);
    await post(failed);
    await post(ev('invoice.payment_failed', invoice({ id: 'in_5' }), T0 + 101)); // Stripe's retry of the same invoice
    expect(w.sub()).toMatchObject({ status: 'past_due', pastDueKey: 'in_5' });
  });

  it('events for nobody (unknown customer, unknown subscription, no ids) change nothing at all', async () => {
    const w = await world();
    const { post } = await paid(w);
    const before = JSON.stringify(w.store.list());
    const stranger = { customer: 'cus_stranger', subscription: 'sub_stranger' };
    for (const e of [
      ev('customer.subscription.created', subObj(w, { id: 'sub_stranger', customer: 'cus_stranger', metadata: {} }), T0 + 900),
      ev('customer.subscription.updated', subObj(w, { id: 'sub_stranger', customer: 'cus_stranger', status: 'canceled', metadata: {} }), T0 + 901),
      ev('customer.subscription.deleted', subObj(w, { id: 'sub_stranger', customer: 'cus_stranger', metadata: {} }), T0 + 902),
      ev('invoice.payment_failed', invoice(stranger), T0 + 903),
      ev('invoice.paid', invoice(stranger), T0 + 904),
      ev('invoice.payment_succeeded', invoice(stranger), T0 + 905),
      ev('charge.refunded', charge({ customer: 'cus_stranger' }), T0 + 906),
      ev('customer.subscription.updated', { status: 'canceled' }, T0 + 907),
      ev('invoice.paid', {}, T0 + 908),
      ev('charge.refunded', {}, T0 + 909),
    ]) expect((await post(e)).statusCode).toBe(200);
    expect(JSON.stringify(w.store.list())).toBe(before);
    expect(w.phase()).toBe('paid');
  });

  it('a subscription whose end arrived first (a retry after an outage) is not granted by its later created / checkout events', async () => {
    const w = await world();
    const { post } = await server(w);
    await post(ev('customer.subscription.deleted', subObj(w, { status: 'canceled', current_period_end: unix('2026-12-09T09:00:00Z') }), T0 + 100));
    await post(ev('customer.subscription.created', subObj(w), T0 + 10));
    await post(ev('checkout.session.completed', session(w), T0 + 11));
    expect(w.sub()).toBeUndefined();
    expect(w.state().profile.paidAt).toBeUndefined();
    expect(thanks(w)).toHaveLength(0);
    expect(w.phase()).not.toBe('paid');
    // A different subscription for the same person is a new start and is granted.
    await post(ev('checkout.session.completed', session(w, { subscription: 'sub_2', customer: 'cus_2' }), T0 + 200));
    expect(w.sub()?.subscriptionId).toBe('sub_2');
  });

  it('another subscription for a person who has a live one is not adopted', async () => {
    const w = await world();
    const { post } = await paid(w);
    await post(ev('customer.subscription.created', subObj(w, { id: 'sub_2', customer: 'cus_2' }), T0 + 100));
    expect(w.sub()?.subscriptionId).toBe('sub_1');
  });

  it('a person who has ended can start again: the new subscription replaces the old and is thanked once', async () => {
    const w = await world();
    const { post } = await paid(w, { periodEnd: '2026-11-12T09:00:00Z' });
    await post(ev('customer.subscription.deleted', subObj(w, { status: 'canceled', current_period_end: unix('2026-11-12T09:00:00Z') }), T0 + 100));
    w.at('2026-11-13T09:00:00Z');
    expect(w.phase()).toBe('ended');
    await post(ev('checkout.session.completed', session(w, { subscription: 'sub_2', customer: 'cus_2', invoice: 'in_20' }), unix('2026-11-13T09:00:00Z')));
    expect(w.sub()).toMatchObject({ subscriptionId: 'sub_2', customerId: 'cus_2', status: 'active' });
    expect(w.phase()).toBe('paid');
    expect(thanks(w)).toHaveLength(2);
    // An old event for the first subscription changes nothing now.
    await post(ev('customer.subscription.updated', subObj(w, { status: 'canceled' }), unix('2026-11-13T10:00:00Z')));
    expect(w.sub()?.subscriptionId).toBe('sub_2');
    expect(w.phase()).toBe('paid');
  });

  it('a handler that throws is answered 200 and logged by name only (the replay guard has the id; a retry would be dropped anyway)', async () => {
    const w = await world();
    const app = await buildServer({
      store: w.store, clock: w.deps.clock, handlers: {} as AppHandlers, webDir: tmpDir(), waitlist: createWaitlist(),
      env: { STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: WHSEC }, log: (l) => { w.logs.push(l); },
      onStripeEvent: async () => { throw Object.assign(new Error('boom cus_leak 4242'), { name: 'BoomError' }); },
    });
    const raw = JSON.stringify(ev('invoice.paid', invoice(), T0));
    const res = await app.inject({ method: 'POST', url: '/webhooks/stripe', payload: raw, headers: { 'content-type': 'application/json', 'stripe-signature': signStripePayload(raw, WHSEC, Math.floor(Date.now() / 1000)) } });
    expect(res.statusCode).toBe(200);
    expect(w.logs.join('\n')).toContain('stripe event handler failed: BoomError');
    expect(w.logs.join('\n')).not.toContain('cus_leak');
  });
});

// ---------------------------------------------------------------------------
// 4. access follows the subscription, through the real scheduler
// ---------------------------------------------------------------------------

describe('4. access through the scheduler', () => {
  it('cancel at period end: updates carry on until the period ends, then stop; the "ended" line goes once, and any text gets the way to restart', async () => {
    const w = await world();
    await paid(w, { periodEnd: '2026-11-18T12:00:00Z', cancelAtPeriodEnd: true });
    // Sunday 15 Nov, inside the paid period: the weekly review still goes.
    await w.tick('2026-11-15T09:00:00Z');
    const sun = await w.tick('2026-11-15T18:00:00Z');
    expect(sun.some((m) => m.kind === 'weekly_review')).toBe(true);
    expect(endedNote(w)).toHaveLength(0);
    // Sunday 22 Nov, after it: no review, and the one line saying so.
    await w.tick('2026-11-22T09:00:00Z');
    const after = await w.tick('2026-11-22T18:00:00Z');
    expect(after.some((m) => m.kind === 'weekly_review')).toBe(false);
    expect(endedNote(w)).toHaveLength(1);
    expect(endedNote(w)[0].text).toContain('/pay/');
    expect(endedNote(w)[0].text).toContain('£4.99 a month');
    expect(after.filter((m) => m.kind !== 'billing')).toHaveLength(0);
    // Never twice.
    for (const day of ['23', '24', '29']) { await w.tick(`2026-11-${day}T09:00:00Z`); await w.tick(`2026-11-${day}T18:00:00Z`); }
    expect(endedNote(w)).toHaveLength(1);
    // Any text gets the way to restart.
    const reply = await w.text('how much did I spend?');
    expect(reply[0].text).toContain('/pay/');
  });

  it('past due: access continues, ONE "update it here" note goes as that day\'s message with the billing link, never twice for the same invoice', async () => {
    const w = await world();
    const { post } = await paid(w);
    await w.tick('2026-11-10T09:00:00Z');
    await post(ev('invoice.payment_failed', invoice({ id: 'in_5' }), unix('2026-11-10T10:00:00Z')));
    await w.tick('2026-11-10T10:30:00Z');
    expect(failedNote(w)).toHaveLength(0); // not at once: it is the day's proactive message, at the next slot
    const evening = await w.tick('2026-11-10T18:00:00Z');
    expect(failedNote(w)).toHaveLength(1);
    const note = failedNote(w)[0];
    // D1 (SRV-1): the billing link carries its own token, never the pay token.
    expect(note.text).toContain(`${BASE}/billing/${w.state().profile.billingToken}`);
    expect(note.text).not.toContain(w.token());
    expect(note.text).not.toContain('/pay/');
    expect(evening.filter((m) => m.text.includes("didn't go through"))).toHaveLength(1);
    expect(w.phase()).toBe('paid');
    // Stripe retries the card: more events for the same invoice, then days of ticks.
    await post(ev('invoice.payment_failed', invoice({ id: 'in_5' }), unix('2026-11-11T10:00:00Z')));
    await post(ev('customer.subscription.updated', subObj(w, { status: 'past_due', latest_invoice: 'in_5' }), unix('2026-11-11T10:01:00Z')));
    for (const d of ['11', '12', '13']) { await w.tick(`2026-11-${d}T09:00:00Z`); await w.tick(`2026-11-${d}T18:00:00Z`); }
    expect(failedNote(w)).toHaveLength(1);
    // A NEW invoice failing is a new note.
    await post(ev('invoice.payment_failed', invoice({ id: 'in_6' }), unix('2026-11-13T19:00:00Z')));
    await w.tick('2026-11-14T09:00:00Z');
    await w.tick('2026-11-14T18:00:00Z');
    expect(failedNote(w)).toHaveLength(2);
  });

  it('past due, then paid before the note could go: it is not sent', async () => {
    const w = await world();
    const { post } = await paid(w);
    await w.tick('2026-11-10T09:00:00Z');
    await post(ev('invoice.payment_failed', invoice({ id: 'in_5' }), unix('2026-11-10T10:00:00Z')));
    await post(ev('invoice.paid', invoice({ id: 'in_5' }), unix('2026-11-10T11:00:00Z')));
    await w.tick('2026-11-10T18:00:00Z');
    expect(failedNote(w)).toHaveLength(0);
  });

  it('the note is never sent in quiet hours: it waits for the next slot', async () => {
    const w = await world();
    const { post } = await paid(w);
    await w.tick('2026-11-10T09:00:00Z');
    await post(ev('invoice.payment_failed', invoice({ id: 'in_5' }), unix('2026-11-10T21:50:00Z')));
    // The service was down all evening and comes back at 22:30 (quiet hours): nothing goes.
    await w.tick('2026-11-10T22:30:00Z');
    expect(failedNote(w)).toHaveLength(0);
    // Next morning 08:00 (outside quiet hours): it goes, once.
    await w.tick('2026-11-11T08:00:00Z');
    expect(failedNote(w)).toHaveLength(1);
    expect(new Date(failedNote(w)[0].at).getUTCHours()).toBeGreaterThanOrEqual(8);
  });

  it('it is that day\'s ONE proactive message: when the day has been used it waits for the next day', async () => {
    const w = await world();
    const { post } = await paid(w);
    await w.tick('2026-11-10T09:00:00Z');
    const s = w.state();
    s.flags.lastProactiveDay = '2026-11-10';
    w.store.put(s);
    await post(ev('invoice.payment_failed', invoice({ id: 'in_5' }), unix('2026-11-10T10:00:00Z')));
    await w.tick('2026-11-10T18:00:00Z');
    expect(failedNote(w)).toHaveLength(0);
    await w.tick('2026-11-11T08:00:00Z');
    await w.tick('2026-11-11T18:00:00Z');
    expect(failedNote(w)).toHaveLength(1);
  });

  it('a full refund: access ends now, one line says so (and how to restart), never twice', async () => {
    const w = await world();
    const { post } = await paid(w);
    await w.tick('2026-11-10T09:00:00Z');
    await post(ev('charge.refunded', charge(), unix('2026-11-10T10:00:00Z')));
    await w.tick('2026-11-10T18:00:00Z');
    expect(w.containing('was refunded')).toHaveLength(1);
    await w.tick('2026-11-11T09:00:00Z');
    await w.tick('2026-11-11T18:00:00Z');
    await w.tick('2026-11-15T18:00:00Z'); // the Sunday review does not go either
    expect(w.containing('was refunded')).toHaveLength(1);
    expect(w.all().some((m) => m.kind === 'weekly_review' && m.at > '2026-11-10T12:00')).toBe(false);
  });

  it('a partial refund, or a paid subscription with no trouble: no billing message at all', async () => {
    const w = await world();
    const { post } = await paid(w);
    await post(ev('charge.refunded', charge({ amount_refunded: 100, refunded: false }), unix('2026-11-10T10:00:00Z')));
    for (const d of ['10', '11', '12']) { await w.tick(`2026-11-${d}T09:00:00Z`); await w.tick(`2026-11-${d}T18:00:00Z`); }
    expect(billingNotes(w)).toHaveLength(0);
  });

  it('someone who has opted out (STOP) or paused is never sent a billing note, and START does not replay it', async () => {
    const w = await world();
    const { post } = await paid(w);
    await w.tick('2026-11-10T09:00:00Z');
    await w.text('STOP');
    await post(ev('invoice.payment_failed', invoice({ id: 'in_5' }), unix('2026-11-10T10:00:00Z')));
    await w.tick('2026-11-10T18:00:00Z');
    expect(failedNote(w)).toHaveLength(0);
    await w.text('START');
    await w.tick('2026-11-11T09:00:00Z');
    await w.tick('2026-11-11T18:00:00Z');
    expect(failedNote(w)).toHaveLength(0);

    const p = await world();
    const ps = await paid(p);
    await p.tick('2026-11-10T09:00:00Z');
    await p.text('pause');
    await ps.post(ev('invoice.payment_failed', invoice({ id: 'in_5' }), unix('2026-11-10T10:00:00Z')));
    await p.tick('2026-11-10T18:00:00Z');
    expect(failedNote(p)).toHaveLength(0);
  });

  it('someone who paid before subscriptions were tracked (only paidAt) keeps access', async () => {
    const w = await world();
    const s = w.state();
    s.profile.paidAt = '2026-10-01T10:00:00Z';
    w.store.put(s);
    w.at('2027-06-01T09:00:00Z');
    expect(w.phase()).toBe('paid');
    await w.tick('2027-06-01T09:00:00Z');
    expect(billingNotes(w)).toHaveLength(0);
  });

  it('an unpaid trial still ends the way it did (the trial copy, not the subscription copy)', async () => {
    const w = await world({ trialEnds: '2026-11-10T12:00:00Z' });
    w.at('2026-11-20T09:00:00Z');
    expect(w.phase()).toBe('ended');
    const reply = await w.text('hello');
    expect(reply[0].text).toContain('Your free week has ended');
  });
});

// ---------------------------------------------------------------------------
// 5. CANCEL and BILLING
// ---------------------------------------------------------------------------

describe('5. CANCEL and BILLING', () => {
  it.each(['BILLING', 'billing', 'Cancel', 'CANCEL!', 'cancel my subscription', 'Cancel my subscription please', 'manage my subscription', 'manage subscription',
    'manage billing', 'how do I cancel', 'how do i cancel my subscription?', 'I want to cancel', 'cancel stash', 'update my card'])(
    '"%s" opens the customer portal for the stored customer: one line, one link, nothing deleted, nobody opted out', async (text) => {
      const w = await world();
      await paid(w);
      const txnsBefore = w.state().txns.length;
      const reply = await w.text(text);
      expect(reply).toHaveLength(1);
      expect(reply[0].text).toContain('https://billing.stripe.com/p/session/test_portal_1');
      expect(reply[0].kind).toBe('billing');
      expect(checkMessage(reply[0].text, 'billing')).toEqual([]);
      const calls = w.stripe.portalCalls();
      expect(calls).toHaveLength(1);
      expect(calls[0].method).toBe('POST');
      expect(calls[0].url).toBe('https://api.stripe.com/v1/billing_portal/sessions');
      expect(calls[0].form.get('customer')).toBe('cus_1');
      expect(calls[0].form.get('return_url')).toBe(`${BASE}/billing/back`);
      const s = w.state();
      expect(s.profile.stopped).toBeFalsy();
      expect(s.profile.paused).toBe(false);
      expect(s.txns.length).toBe(txnsBefore);
      expect(s.profile.subscription?.customerId).toBe('cus_1');
    });

  it.each([
    'my plans got cancelled', 'cancel the gym', 'cancel my gym membership', 'I cancelled Netflix last week', 'can you cancel my account', 'cancel my account',
    'cancel this', 'the billing is wrong on my bank', 'billing me twice again', 'how do I cancel a direct debit to Netflix', 'please do not cancel',
    'cancelling my subscription to Spotify saved me £10',
  ])('"%s" is not a billing keyword: no portal call, no billing reply', async (text) => {
    const w = await world();
    await paid(w);
    const reply = await w.text(text);
    expect(w.stripe.portalCalls()).toHaveLength(0);
    expect(reply.some((m) => m.kind === 'billing')).toBe(false);
    expect(w.state().profile.stopped).toBeFalsy();
  });

  it('a bare CANCEL while a goal question is open still drops that goal (the router\'s rule); "cancel my subscription" still opens billing', async () => {
    const w = await world();
    await paid(w);
    await w.text('save for a holiday');
    expect(w.state().flow).toBeDefined();
    const a = await w.text('cancel');
    expect(a[0].text).toContain("I've dropped");
    expect(w.stripe.portalCalls()).toHaveLength(0);
    await w.text('save for a holiday');
    const b = await w.text('cancel my subscription');
    expect(b[0].text).toContain('https://billing.stripe.com');
  });

  it('while "delete my data" is waiting for DELETE, "cancel" still means keep my data (not billing)', async () => {
    const w = await world();
    await paid(w);
    await w.text('delete my data');
    const reply = await w.text('cancel');
    expect(reply[0].text).toContain('nothing was deleted');
    expect(w.stripe.portalCalls()).toHaveLength(0);
    expect(w.store.get(w.userId)).toBeDefined();
  });

  it('a person who never paid (trial running): one line saying there is nothing to cancel, no link, no Stripe call', async () => {
    const w = await world();
    const reply = await w.text('cancel my subscription');
    expect(reply).toHaveLength(1);
    expect(reply[0].text).toContain('nothing to cancel');
    expect(reply[0].text).not.toContain('http');
    expect(w.stripe.portalCalls()).toHaveLength(0);
  });

  it('a person who never paid and whose trial has ended: nothing to cancel, plus the pay link', async () => {
    const w = await world({ trialEnds: '2026-11-08T12:00:00Z' });
    w.at('2026-11-20T09:00:00Z');
    const reply = await w.text('BILLING');
    expect(reply).toHaveLength(1);
    expect(reply[0].text).toContain('nothing to cancel');
    expect(reply[0].text).toContain(`${BASE}/pay/${w.token()}`);
    expect(reply[0].text).toContain('£4.99 a month');
    expect(w.stripe.portalCalls()).toHaveLength(0);
  });

  it('someone who paid before customers were tracked (only paidAt) is a founder (task 8.3): one line, nothing to cancel, free until three months after launch', async () => {
    const w = await world();
    const s = w.state();
    s.profile.paidAt = '2026-10-01T10:00:00Z';
    w.store.put(s);
    const reply = await w.text('cancel my subscription');
    expect(reply).toHaveLength(1);
    expect(reply[0].text).toBe("There's nothing to cancel: you're on founder access, free until three months after Stash launches.");
    expect(w.stripe.portalCalls()).toHaveLength(0);
  });

  it('Stripe down: one honest line, and nothing of Stripe\'s own words or ids in the log', async () => {
    const w = await world({ stripe: fakeStripe({ portal: 'down' }) });
    await paid(w);
    const reply = await w.text('billing');
    expect(reply).toHaveLength(1);
    expect(reply[0].text).toContain("couldn't open");
    expect(reply[0].text).not.toContain('http');
    const log = w.logs.join('\n');
    expect(log).toContain('stripe portal failed');
    expect(log).not.toContain('secret detail');
    expect(log).not.toContain('cus_leak');
    expect(log).not.toContain('sk_test_leaky');
  });

  it('no Stripe key at all: the same honest line, no crash', async () => {
    const w = await world();
    await paid(w);
    w.deps.billing = undefined;
    const reply = await w.text('billing');
    expect(reply[0].text).toContain("couldn't open");
  });

  // Production readiness (R7-4): was "a stopped person is not answered at all". A paying person who texted STOP must still be able to
  // cancel, so BILLING is answered while stopped (as an 'optout' reply, the one kind the sender allows to a stopped number).
  it('a stopped person still gets the billing answer, as an opt-out kind', async () => {
    const w = await world();
    await paid(w);
    await w.text('STOP');
    const reply = await w.text('billing');
    expect(reply).toHaveLength(1);
    expect(reply[0].kind).toBe('optout');
    expect(w.stripe.portalCalls()).toHaveLength(1);
  });

  it('the billing link in a text opens a FRESH portal session when tapped (Stripe\'s own link is short-lived), and a stale token does not', async () => {
    const w = await world();
    const { post } = await paid(w);
    await post(ev('invoice.payment_failed', invoice({ id: 'in_5' }), unix('2026-11-10T10:00:00Z')));
    await w.tick('2026-11-10T09:00:00Z');
    await w.tick('2026-11-10T18:00:00Z');
    const link = /\/billing\/[^\s]+/.exec(failedNote(w)[0].text)![0];
    w.at('2026-11-10T09:05:00Z'); // D1: tapped soon after the 09:00 note (the link lives a day)
    const app = fastify();
    await app.register(formbody);
    registerLinkRoutes(app, {
      deps: w.deps, providers: createProviders({}, globalThis.fetch as typeof fetch, () => w.deps.clock.now()), env: { STRIPE_SECRET_KEY: 'sk_test_x' },
      baseUrl: BASE, onBackground: () => {}, stripeFetch: w.stripe.f, log: (l) => { w.logs.push(l); },
    });
    // Production readiness (R7-5): the GET is a page with one button and spends nothing; the tap (POST) opens Stripe.
    const g = await app.inject({ method: 'GET', url: link });
    expect(g.statusCode).toBe(200);
    expect(w.stripe.portalCalls()).toHaveLength(0);
    const r = await tap(app, link);
    expect(r.statusCode).toBe(200);
    expect(r.body).toContain('https://billing.stripe.com/p/session/test_portal_1');
    expect(w.stripe.portalCalls()).toHaveLength(1);
    expect((await app.inject({ method: 'GET', url: '/billing/not-a-real-token' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/billing/back' })).statusCode).toBe(200);
  });

  // Hardening D1 (SRV-1): the portal link is its own short-lived, single-use key; the pay token never opens it.
  it('D1: the billing link works once, the pay token never opens the portal, and a billing link lives a day', async () => {
    const w = await world();
    const { post } = await paid(w);
    await post(ev('invoice.payment_failed', invoice({ id: 'in_5' }), unix('2026-11-10T10:00:00Z')));
    await w.tick('2026-11-10T09:00:00Z');
    await w.tick('2026-11-10T18:00:00Z');
    const link = /\/billing\/[^\s]+/.exec(failedNote(w)[0].text)![0];
    w.at('2026-11-10T09:05:00Z'); // D1: tapped soon after the 09:00 note (the link lives 15 minutes)
    const app = fastify();
    await app.register(formbody);
    registerLinkRoutes(app, {
      deps: w.deps, providers: createProviders({}, globalThis.fetch as typeof fetch, () => w.deps.clock.now()), env: { STRIPE_SECRET_KEY: 'sk_test_x' },
      baseUrl: BASE, onBackground: () => {}, stripeFetch: w.stripe.f, log: (l) => { w.logs.push(l); },
    });
    // The pay token, live for 14 days, is refused on /billing.
    expect((await app.inject({ method: 'GET', url: `/billing/${w.token()}` })).statusCode).toBe(404);
    expect(w.stripe.portalCalls()).toHaveLength(0);
    // Production readiness (R7-5): a link preview (any GET, any number of times) and a post from another site never spend it.
    expect((await app.inject({ method: 'GET', url: link })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: link })).statusCode).toBe(200);
    const t = link.split('/').pop()!;
    const crossSite = await app.inject({ method: 'POST', url: link, headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }, payload: `t=${t}` });
    expect(crossSite.statusCode).toBe(403);
    expect(w.stripe.portalCalls()).toHaveLength(0);
    // First tap opens the portal; the same URL a second time is dead.
    expect((await tap(app, link)).statusCode).toBe(200);
    const again = await app.inject({ method: 'GET', url: link });
    expect(again.statusCode).toBe(404);
    expect(again.body).toContain("This link isn&#39;t working"); // D2: the shared dead-link page
    expect(w.stripe.portalCalls()).toHaveLength(1);
    // A fresh billing link opened three hours later still works (owner, 17 Nov: a day, for less friction)...
    const fresh = billingUrl(w.deps, w.state()).slice(BASE.length);
    w.at('2026-11-10T12:05:00Z');
    expect((await tap(app, fresh)).statusCode).toBe(200);
    expect(w.stripe.portalCalls()).toHaveLength(2);
    // ...and one not opened within a day is dead.
    const later = billingUrl(w.deps, w.state()).slice(BASE.length);
    w.at('2026-11-11T12:06:00Z');
    expect((await app.inject({ method: 'GET', url: later })).statusCode).toBe(404);
    expect((await tap(app, later)).statusCode).toBe(404);
    expect(w.stripe.portalCalls()).toHaveLength(2);
    await app.close();
  });
});

// ---------------------------------------------------------------------------
// 6. the simulator's "pretend I paid", env vars, logs
// ---------------------------------------------------------------------------

describe('6. pretend I paid, env vars and logs', () => {
  async function pages(env: Record<string, string | undefined>) {
    const w = await world();
    const app = asAdmin(fastify());
    await app.register(formbody);
    registerLinkRoutes(app, {
      deps: w.deps, providers: createProviders({ ...ADMIN_ENV, ...env }, globalThis.fetch as typeof fetch, () => w.deps.clock.now()), env: { ...ADMIN_ENV, ...env },
      baseUrl: BASE, onBackground: () => {}, log: (l) => { w.logs.push(l); },
    });
    return { w, app };
  }

  it('with SIMULATOR=1 and no Stripe key it sets the same fields the webhook would, and access follows', async () => {
    const { w, app } = await pages({});
    const r = await app.inject({ method: 'POST', url: `/pay/${w.token()}/test` });
    expect(r.statusCode).toBe(200);
    const sub = w.sub()!;
    expect(sub).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
    expect(sub.customerId).toMatch(/^cus_/);
    expect(sub.subscriptionId).toMatch(/^sub_/);
    expect(Date.parse(sub.currentPeriodEnd!)).toBeGreaterThan(w.deps.clock.now().getTime());
    expect(w.state().profile.paidAt).toBeDefined();
    expect(thanks(w)).toHaveLength(1);
    expect(w.phase()).toBe('paid');
    // A second press changes nothing and thanks no more.
    await app.inject({ method: 'POST', url: `/pay/${w.token()}/test` });
    expect(thanks(w)).toHaveLength(1);
  });

  it('without SIMULATOR the route does not exist (404) and nobody is marked paid', async () => {
    const w = await world();
    const app = fastify();
    await app.register(formbody);
    registerLinkRoutes(app, { deps: w.deps, providers: createProviders({}, globalThis.fetch as typeof fetch, () => w.deps.clock.now()), env: {}, baseUrl: BASE, onBackground: () => {} });
    const r = await app.inject({ method: 'POST', url: `/pay/${w.token()}/test` });
    expect(r.statusCode).toBe(404);
    expect(w.sub()).toBeUndefined();
    expect(w.state().profile.paidAt).toBeUndefined();
  });

  it('every Stripe env var the code reads is in .env.example, with no value filled in', () => {
    const example = readFileSync(join(__dirname, '..', '.env.example'), 'utf8');
    for (const name of ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PORTAL_RETURN_URL', 'PRICE_NG_MONTHLY']) {
      expect(example, name).toMatch(new RegExp(`^${name}=$`, 'm'));
    }
    expect(example).toContain('customer.subscription.updated');
    expect(example).toContain('invoice.payment_failed');
    expect(example).toContain('charge.refunded');
    const src = ['billing/portal.ts', 'billing/stripeEvents.ts', 'server/stripe.ts', 'server/linkRoutes.ts', 'server/routes.ts']
      .map((f) => { try { return readFileSync(join(__dirname, '..', 'src', f), 'utf8'); } catch { return ''; } }).join('\n');
    for (const m of src.matchAll(/env\.([A-Z][A-Z0-9_]{3,})/g)) {
      if (['SIMULATOR', 'ALLOW_TEST_PAY', 'ADMIN_SECRET', 'TRUST_PROXY', 'TRUELAYER_REDIRECT_URI', 'TWILIO_WHATSAPP_JOIN_TEXT'].includes(m[1])) continue;
      expect(example, m[1]).toContain(m[1]);
    }
  });

  it('the production wiring hands every subscription event to the checking handler (and no longer to the unchecked hook)', () => {
    const index = readFileSync(join(__dirname, '..', 'src', 'server', 'index.ts'), 'utf8');
    expect(index).toContain('handleStripeEvent');
    expect(index).toContain('onStripeEvent');
    expect(index).not.toMatch(/onSubscriptionPaid/);
  });

  it('log lines for events carry the type, a masked user and a fixed phrase, and nothing from Stripe: no ids, amounts, tokens or keys', async () => {
    const w = await world();
    const { post } = await server(w);
    await post(ev('checkout.session.completed', session(w), T0 + 10));
    await post(ev('checkout.session.completed', session(w, { amount_total: 399 }), T0 + 11));
    await post(ev('invoice.payment_failed', invoice({ id: 'in_5' }), T0 + 100));
    await post(ev('charge.refunded', charge({ customer: 'cus_stranger' }), T0 + 101));
    const log = w.logs.join('\n');
    expect(log).toContain('stripe checkout.session.completed');
    expect(log).toContain('stripe invoice.payment_failed');
    for (const secret of ['cus_1', 'sub_1', 'in_5', 'in_1', 'cs_test', w.token(), 'sk_test', WHSEC, '499', '399', 'sam@example']) expect(log, secret).not.toContain(secret);
  });

  it('every new line of copy passes the house rules and carries its link', () => {
    if (!billingCopy) return expect(billingCopy).not.toBeNull();
    const lines = [
      billingCopy.paymentFailed('https://x/billing/t'), billingCopy.subscriptionEnded('https://x/pay/t', '£4.99 a month'), billingCopy.refundedEnded('https://x/pay/t'),
      billingCopy.manage('https://x/p'), billingCopy.manageUnavailable(), billingCopy.manageByEmail(), billingCopy.nothingToCancel(null),
      billingCopy.nothingToCancel({ url: 'https://x/pay/t', price: '£4.99 a month' }),
    ];
    for (const l of lines) expect(checkMessage(l, 'billing'), l).toEqual([]);
    for (const l of lines) expect(l.split(/(?<=[.!?])\s+/).filter((s) => s.trim() !== '').length, l).toBeLessThanOrEqual(3);
  });

  it('"delete my data" tells a subscriber that deleting cancels the subscription (task 8.3), never to text BILLING; a lapsed one hears nothing of billing', async () => {
    const live = await world();
    await paid(live);
    const ask = (await live.text('delete my data'))[0].text;
    expect(ask).toContain('cancels your subscription');
    expect(ask).not.toContain('BILLING');
    const gone = await world();
    const { post } = await paid(gone);
    await post(ev('customer.subscription.deleted', subObj(gone, { status: 'canceled', current_period_end: unix('2026-11-09T08:00:00Z') }), T0 + 500));
    expect(gone.sub()?.status).toBe('canceled');
    const ask2 = (await gone.text('delete my data'))[0].text;
    expect(ask2).not.toMatch(/subscription|billing/i);
  });
});

// ---------------------------------------------------------------------------
// 7. the delete races
// ---------------------------------------------------------------------------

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
const deleteEverything = async (w: World) => {
  await handleInbound(w.deps, { userId: w.userId, text: 'delete my data', channel: 'simulator' });
  await handleInbound(w.deps, { userId: w.userId, text: 'DELETE', channel: 'simulator' });
};

describe('7. delete races: a slow call never puts a deleted person back', () => {
  it('the Stripe return page: DELETE while Stripe is being asked leaves nothing behind, sends nothing', async () => {
    const w = await world();
    const g = gate();
    const body = JSON.stringify(session(w)); // made now: the person is gone by the time Stripe answers
    const slow = (async () => {
      g.hit();
      await g.promise;
      return new Response(body, { status: 200 });
    }) as typeof fetch;
    const app = fastify();
    await app.register(formbody);
    registerLinkRoutes(app, {
      deps: w.deps, providers: createProviders({}, globalThis.fetch as typeof fetch, () => w.deps.clock.now()), env: { STRIPE_SECRET_KEY: 'sk_test_x' },
      baseUrl: BASE, onBackground: () => {}, stripeFetch: slow, log: (l) => { w.logs.push(l); },
    });
    const token = w.token();
    const page = app.inject({ method: 'GET', url: `/pay/${token}?session_id=cs_test_abcdefghijkl` });
    await until(() => g.hits() > 0);
    await deleteEverything(w);
    expect(w.store.get(w.userId)).toBeUndefined();
    g.open();
    const r = await page;
    expect(r.body).not.toContain('<title>All set</title>');
    expect(w.store.get(w.userId)).toBeUndefined();
    expect(w.store.list().some((u) => u.profile.userId === w.userId)).toBe(false);
  });

  it('the webhook: DELETE while the thanks is being sent leaves nothing behind', async () => {
    const w = await world();
    const g = gate();
    const real = w.deps.send;
    w.deps.send = (async (userId: string, kind: never, text: string) => {
      if (kind === 'trial' as never) { g.hit(); await g.promise; }
      return real(userId, kind, text);
    }) as typeof w.deps.send;
    const { post } = await server(w);
    const res = post(ev('checkout.session.completed', session(w), T0 + 10));
    await until(() => g.hits() > 0);
    w.deps.send = real;
    await deleteEverything(w);
    expect(w.store.get(w.userId)).toBeUndefined();
    g.open();
    await res.catch(() => undefined);
    expect(w.store.get(w.userId)).toBeUndefined();
    expect(w.store.list().some((u) => u.profile.userId === w.userId)).toBe(false);
  });

  it('CANCEL: DELETE while the portal is being opened sends nothing and saves nothing', async () => {
    const g = gate();
    const stripe = fakeStripe();
    // Only the portal is slow: the delete's own Stripe cancel (task 8.3) is not held by the gate.
    const slowFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/billing_portal/sessions')) { g.hit(); await g.promise; }
      return stripe.f(input, init);
    }) as typeof fetch;
    const w = await world({ stripe: { ...stripe, f: slowFetch } });
    await paid(w);
    if (portal) w.deps.billing = portal.createBilling({ env: { STRIPE_SECRET_KEY: 'sk_test_x' }, baseUrl: BASE, fetch: slowFetch });
    const reply = w.text('billing');
    await until(() => g.hits() > 0);
    await deleteEverything(w);
    g.open();
    expect(await reply.catch(() => [])).toEqual([]);
    expect(w.store.get(w.userId)).toBeUndefined();
  });

  it('bank link start: DELETE while the bank is being asked for the link page leaves nothing behind and sends the person nowhere', async () => {
    const w = await bankWorld({ clock: 'virtual', start: '2026-11-09T09:00:00Z' });
    const { userId: fresh } = await onboardUser(w.deps, { name: 'Alex', phone: '+447700900456', personaId: 'bank', consent: true, email: 'alex@example.com' });
    const token = w.store.require(fresh).onboarding!.linkToken;
    const g = gate();
    const providers = w.deps.bank!.providers;
    const real = providers.truelayer.start.bind(providers.truelayer);
    providers.truelayer.start = async (i) => { g.hit(); await g.promise; return real(i); };
    const app = fastify();
    await app.register(formbody);
    registerLinkRoutes(app, { deps: w.deps, providers, env: w.env, baseUrl: BASE, onBackground: () => {}, log: (l) => { w.logs.push(l); } });
    const page = app.inject({ method: 'GET', url: `/link/${token}` });
    await until(() => g.hits() > 0);
    await deleteEverything({ deps: w.deps, userId: fresh } as World);
    expect(w.store.get(fresh)).toBeUndefined();
    g.open();
    const r = await page;
    expect(r.statusCode).toBe(404);
    expect(r.headers.location).toBeUndefined();
    expect(w.store.get(fresh)).toBeUndefined();
    expect(w.store.list().some((u) => u.profile.userId === fresh)).toBe(false);
  });

  it('bank re-link start: the same', async () => {
    const w = await bankWorld({ clock: 'virtual', start: '2026-11-09T09:00:00Z' });
    const s = w.store.require(w.userId);
    s.bank!.status = 'needs_relink';
    s.bank!.relinkToken = newToken();
    s.bank!.relinkTokenAt = w.deps.clock.now().toISOString();
    w.store.put(s);
    const token = s.bank!.relinkToken!;
    const g = gate();
    const providers = w.deps.bank!.providers;
    const real = providers.truelayer.start.bind(providers.truelayer);
    providers.truelayer.start = async (i) => { g.hit(); await g.promise; return real(i); };
    const app = fastify();
    await app.register(formbody);
    registerLinkRoutes(app, { deps: w.deps, providers, env: w.env, baseUrl: BASE, onBackground: () => {}, log: (l) => { w.logs.push(l); } });
    const page = app.inject({ method: 'GET', url: `/link/${token}` });
    await until(() => g.hits() > 0);
    await deleteEverything({ deps: w.deps, userId: w.userId } as World);
    expect(w.store.get(w.userId)).toBeUndefined();
    g.open();
    const r = await page;
    expect(r.statusCode).toBe(404);
    expect(w.store.get(w.userId)).toBeUndefined();
    expect(w.store.list().some((u) => u.profile.userId === w.userId)).toBe(false);
  });
});
