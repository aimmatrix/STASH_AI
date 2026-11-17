// Task 8.3 (run 5): billing changes.
//   1  the Nigerian price: ₦6,000 by default, PRICE_NG_MONTHLY overrides, a malformed override falls back to the default (never "no price")
//   2  founders and the launch date: who is a founder (exact phone / email, paidAt only), betaOpen, three calendar months, access in the
//      four launch cases, the pay page, CANCEL, and the end-of-free flow through the real scheduler (notice, link, follow-up, stop)
//   3  "delete my data" cancels the subscription at Stripe first (ok, failing, timing out), and never points to BILLING
//   4  a full refund cancels the subscription; the refund line has a restart link only when that cancel went through
//   5  every Stripe call has a timeout (one named constant)
//   6  the PaymentProvider seam
// No network: Stripe is a fake fetch. Money is whole minor units.
import fastify from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, createRealClock, localAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { payUrl } from '../src/brain/linking';
import { tickAll } from '../src/scheduler/scheduler';
import { settleTrialPrice, trialDue, trialPhase, updatesStopped } from '../src/brain/trial';
import { priceFor } from '../src/billing/price';
import { accessOf, billingRuns } from '../src/billing/subscription';
import {
  FOUNDER_MATCH_BY_EMAIL, addCalendarMonths, betaOpen, founderEndDay, founderList, founderListFrom, isFounder, launchDate, parseBuyersCsv, setFounderList,
} from '../src/billing/founders';
import { createBilling } from '../src/billing/portal';
import { paymentProvider } from '../src/billing/provider';
import { handleStripeEvent } from '../src/billing/stripeEvents';
import {
  cancelSubscriptionNow, createCheckoutSession, createPortalSession, invoiceOfPayment, retrieveCheckoutSession, STRIPE_TIMEOUT_MS, stripeConfig,
} from '../src/server/stripe';
import { listBuyers, toCsv, type Buyer } from '../src/server/earlyAccessBuyers';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { createProviders } from '../src/bank';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { ADMIN_ENV, asAdmin } from './support/admin';
import type { Deps, OutboundMessage, SubscriptionRecord, UserState } from '../src/types';

const UK_PHONE = '+447700900123';
const LAGOS_PHONE = '+2348012345678';
const BASE = 'https://stash.test';
const START = '2026-11-09T09:00:00Z'; // Monday
const NO_FEED = { everyday: false } as const;
const CFG = stripeConfig({ STRIPE_SECRET_KEY: 'sk_test_x' })!;
const NOBODY = founderListFrom([]);

beforeEach(() => {
  delete process.env.PRICE_NG_MONTHLY;
  delete process.env.LAUNCH_DATE;
  setFounderList(NOBODY);
});
afterEach(() => {
  delete process.env.PRICE_NG_MONTHLY;
  delete process.env.LAUNCH_DATE;
  setFounderList(NOBODY);
  vi.restoreAllMocks();
});

const PROACTIVE = (m: OutboundMessage) => !['welcome', 'question', 'reply', 'answer_ack', 'goal_confirm', 'goal_update', 'system', 'billing', 'optout'].includes(m.kind);
const payLinks = (ms: OutboundMessage[]) => ms.filter((m) => m.text.includes('/pay/')).length;

/** A fake Stripe: every call recorded (with its abort signal); DELETE /subscriptions answers `cancel`. */
function fakeStripe(o: { cancel?: 'ok' | 'down' | 'hang'; onCancel?: () => void } = {}) {
  const calls: { method: string; url: string; body: string; signal: AbortSignal | null | undefined }[] = [];
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ method, url, body: String(init?.body ?? ''), signal: init?.signal });
    if (method === 'DELETE' && url.includes('/subscriptions/')) {
      o.onCancel?.();
      if (o.cancel === 'hang') {
        return new Promise<Response>((_, reject) => { init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)); });
      }
      if (o.cancel === 'down') return new Response(JSON.stringify({ error: { message: 'secret detail about cus_leak sk_test_leaky', code: 'api_error' } }), { status: 500 });
      return new Response(JSON.stringify({ id: url.split('/').pop(), status: 'canceled' }), { status: 200 });
    }
    if (url.endsWith('/checkout/sessions')) return new Response(JSON.stringify({ id: 'cs_test_abcdefghijkl', url: 'https://checkout.stripe.com/x' }), { status: 200 });
    if (url.endsWith('/billing_portal/sessions')) return new Response(JSON.stringify({ url: 'https://billing.stripe.com/p/session/x' }), { status: 200 });
    return new Response(JSON.stringify({ error: { message: 'nope' } }), { status: 404 });
  }) as typeof fetch;
  // Hardening B9: a delete also deletes the Stripe customer (DELETE /v1/customers/…); a cancel is a DELETE of a subscription only.
  return { f, calls, cancels: () => calls.filter((c) => c.method === 'DELETE' && c.url.includes('/subscriptions/')) };
}

const SUB = (over: Partial<SubscriptionRecord> = {}): SubscriptionRecord => ({
  customerId: 'cus_1', subscriptionId: 'sub_1', status: 'active', cancelAtPeriodEnd: false, eventAt: 0,
  currentPeriodEnd: '2026-12-09T09:00:00.000Z', lastInvoiceId: 'in_1', ...over,
});

/** A person in a store with a recording sender; Stripe behind deps.billing. */
async function person(o: { phone?: string; stripe?: ReturnType<typeof fakeStripe>; sub?: SubscriptionRecord; paidAt?: string; real?: boolean; trialEnds?: string; email?: string } = {}) {
  let t = new Date(START).getTime();
  const store = createStore();
  const clock = o.real ? createRealClock(() => new Date(t)) : createClock(START);
  const logs: string[] = [];
  const stripe = o.stripe ?? fakeStripe({ cancel: 'ok' });
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: BASE, log: (l) => { logs.push(l); } };
  deps.billing = createBilling({ env: { STRIPE_SECRET_KEY: 'sk_test_x' }, baseUrl: BASE, fetch: stripe.f });
  const { userId } = await signUp(deps, { name: 'Sam', phone: o.phone ?? UK_PHONE, personaId: 'sam', consent: true });
  const s = store.require(userId);
  for (const q of s.questions) q.status = 'answered';
  s.profile.trialEndsAt = o.trialEnds ?? '2026-11-16T12:00:00.000Z';
  delete s.profile.paidAt;
  if (o.paidAt) s.profile.paidAt = o.paidAt;
  if (o.sub) s.profile.subscription = o.sub;
  if (o.email) s.profile.email = o.email;
  store.put(s);
  if (o.real) await tickAll(deps, new Date(t), NO_FEED); // first sight
  return {
    store, deps, userId, logs, stripe,
    state: (): UserState => store.require(userId),
    text: (raw: string) => handleInbound(deps, { userId, text: raw, channel: 'simulator' }),
    tick: async (iso: string) => { t = new Date(iso).getTime(); return tickAll(deps, new Date(iso), NO_FEED); },
    all: () => store.require(userId).outbox,
  };
}

/** The pay page and checkout, as in production, on a virtual clock at `now`. */
async function payPage(o: { phone: string; env?: Record<string, string>; now?: string; paidAt?: string; stripe?: boolean }) {
  const store = createStore();
  const clock = createClock(o.now ?? START);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: BASE };
  const seen: URLSearchParams[] = [];
  const f = (async (_u: RequestInfo | URL, init?: RequestInit) => {
    seen.push(new URLSearchParams(String(init?.body ?? '')));
    return new Response(JSON.stringify({ id: 'cs_test_abcdefghijkl', url: 'https://checkout.stripe.com/x' }), { status: 200 });
  }) as typeof fetch;
  const env = { ...ADMIN_ENV, ...(o.stripe === false ? {} : { STRIPE_SECRET_KEY: 'sk_test_x' }), ...(o.env ?? {}) };
  const app = asAdmin(fastify());
  await app.register(formbody);
  registerLinkRoutes(app, { deps, providers: createProviders(env, globalThis.fetch as typeof fetch, () => clock.now()), env, baseUrl: BASE, onBackground: () => {}, stripeFetch: f });
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: o.phone, personaId: 'bank', consent: true, email: 'sam@example.com' });
  if (o.paidAt) { const s = store.require(userId); s.profile.paidAt = o.paidAt; store.put(s); }
  const token = store.require(userId).profile.payToken!;
  const res = await app.inject({ method: 'GET', url: `/pay/${token}` });
  return { res, seen, store, userId };
}

// ---------------------------------------------------------------------------
// 1. The Nigerian price
// ---------------------------------------------------------------------------

describe('1. Nigeria: ₦6,000 a month by default, through Stripe', () => {
  it('default: the checkout is 600000 kobo in ngn, monthly; the page shows ₦6,000 a month', async () => {
    const { res, seen } = await payPage({ phone: LAGOS_PHONE });
    expect(res.statusCode).toBe(303);
    expect(seen[0].get('line_items[0][price_data][unit_amount]')).toBe('600000');
    expect(seen[0].get('line_items[0][price_data][currency]')).toBe('ngn');
    expect(seen[0].get('line_items[0][price_data][recurring][interval]')).toBe('month');
    const page = await payPage({ phone: LAGOS_PHONE, stripe: false });
    expect(page.res.body).toContain('Keep Stash for ₦6,000 a month');
    expect(page.res.body).not.toContain('coming soon');
  });

  it('PRICE_NG_MONTHLY overrides it: 750000 kobo is what the checkout charges', async () => {
    const { seen } = await payPage({ phone: LAGOS_PHONE, env: { PRICE_NG_MONTHLY: '750000' } });
    expect(seen[0].get('line_items[0][price_data][unit_amount]')).toBe('750000');
    expect(seen[0].get('line_items[0][price_data][currency]')).toBe('ngn');
  });

  it.each(['6000.00', 'six thousand', '0', '-600000', '999999999999'])('a malformed override (%s) falls back to the default 600000, never to "no price"', async (v) => {
    const { res, seen } = await payPage({ phone: LAGOS_PHONE, env: { PRICE_NG_MONTHLY: v } });
    expect(res.statusCode).toBe(303);
    expect(seen[0].get('line_items[0][price_data][unit_amount]')).toBe('600000');
    expect(seen[0].get('line_items[0][price_data][currency]')).toBe('ngn');
  });

  it('the trial texts for a Nigerian show ₦6,000 a month and a pay link (there is no unpriced country by default)', async () => {
    const w = await person({ phone: LAGOS_PHONE, trialEnds: '2026-11-18T12:00:00.000Z' });
    const notice = trialDue(w.deps, w.state(), localAt('2026-11-17', '18:00', 'Africa/Lagos'));
    expect(notice?.text).toContain('₦6,000 a month');
    const link = trialDue(w.deps, w.state(), localAt('2026-11-18', '18:00', 'Africa/Lagos'));
    expect(link?.text).toContain('₦6,000 a month');
    expect(link?.text).toContain('/pay/');
    expect(priceFor('NG', {})?.line).toBe('₦6,000 a month');
  });

  it('someone already marked unpriced whose trial end passed long ago gets the pay link before access ends (settleTrialPrice)', async () => {
    const lagos = (d: string, hhmm: string) => localAt(d, hhmm, 'Africa/Lagos').toISOString();
    const w = await person({ phone: LAGOS_PHONE, real: true, trialEnds: '2026-11-01T12:00:00.000Z' });
    const s = w.state();
    s.flags.trialUnpriced = true; // marked while Nigeria had no price
    w.store.put(s);
    await w.tick(lagos('2026-11-09', '13:00'));
    expect(w.state().flags.trialUnpriced).toBe(false);
    expect(updatesStopped(w.state().profile, new Date(lagos('2026-11-09', '13:01')))).toBe(false);
    const out = await w.tick(lagos('2026-11-09', '18:00'));
    expect(payLinks(out)).toBe(1);
    expect(out.map((m) => m.text).join(' ')).toContain('₦6,000 a month');
    expect(updatesStopped(w.state().profile, new Date(lagos('2026-11-10', '12:00')))).toBe(false);
    expect(updatesStopped(w.state().profile, new Date(lagos('2026-11-11', '12:00')))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 2. Founders and the launch date
// ---------------------------------------------------------------------------

describe('2a. who is a founder', () => {
  const buyers: Buyer[] = [
    { sessionId: 'cs_1', paidAt: '2026-08-01T10:00:00.000Z', email: 'Ada@Example.com', phone: '+44 7700 900123', app: 'whatsapp', amount: 499, currency: 'gbp', refunded: false },
    { sessionId: 'cs_2', paidAt: '2026-08-02T10:00:00.000Z', email: 'gone@example.com', phone: '+447700900999', app: 'whatsapp', amount: 499, currency: 'gbp', refunded: true },
    { sessionId: 'cs_3', paidAt: '2026-08-03T10:00:00.000Z', email: null, phone: '+2348012345678', app: 'imessage', amount: 499, currency: 'gbp', refunded: false },
  ];
  const list = parseBuyersCsv(toCsv(buyers));
  const p = (o: { phone?: string; email?: string; paidAt?: string; subscription?: SubscriptionRecord }) => ({ phone: o.phone ?? '+447700900555', ...o });

  it('a paid-waitlist buyer by exact phone (E.164 after normalising); by email (trimmed, any case) only with FOUNDER_MATCH_BY_EMAIL', () => {
    expect(isFounder(p({ phone: '+447700900123' }), list)).toBe(true);
    expect(isFounder(p({ phone: '+2348012345678' }), list)).toBe(true);
    // Task 8.2 rework: an email is never verified, so by default it matches nobody (owner question).
    expect(FOUNDER_MATCH_BY_EMAIL).toBe(false);
    expect(isFounder(p({ email: ' ada@example.COM ' }), list)).toBe(false);
    expect(isFounder(p({ email: ' ada@example.COM ' }), list, true)).toBe(true);
  });

  it('never a partial match, and a refunded buyer is not one', () => {
    expect(isFounder(p({ phone: '+44770090012' }), list)).toBe(false);
    expect(isFounder(p({ phone: '+4477009001234' }), list)).toBe(false);
    expect(isFounder(p({ email: 'ada@example.co' }), list, true)).toBe(false);
    expect(isFounder(p({ email: 'xada@example.com' }), list, true)).toBe(false);
    expect(isFounder(p({ phone: '+447700900999', email: 'gone@example.com' }), list, true)).toBe(false);
  });

  it('someone with paidAt only (paid before subscriptions were tracked) is a founder; a subscriber is not', () => {
    expect(isFounder(p({ paidAt: '2026-10-01T10:00:00Z' }), NOBODY)).toBe(true);
    expect(isFounder(p({ paidAt: '2026-10-01T10:00:00Z', subscription: SUB() }), NOBODY)).toBe(false);
    expect(isFounder(p({}), NOBODY)).toBe(false);
  });

  it('the buyers file is read from EARLY_ACCESS_BUYERS_FILE; a missing file is nobody', async () => {
    const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { tmpdir } = await import('node:os');
    const dir = mkdtempSync(join(tmpdir(), 'stash-founders-'));
    try {
      const file = join(dir, 'buyers.csv');
      writeFileSync(file, toCsv(buyers));
      setFounderList(null);
      expect(founderList({ EARLY_ACCESS_BUYERS_FILE: file }).phones.has('+447700900123')).toBe(true);
      expect(founderList({ EARLY_ACCESS_BUYERS_FILE: join(dir, 'missing.csv') }).phones.size).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('2b. the launch date', () => {
  it('betaOpen: unset or not a real day = beta; in the future = beta; begun = not', () => {
    const now = new Date('2026-11-09T09:00:00Z');
    expect(betaOpen(now, {})).toBe(true);
    expect(betaOpen(now, { LAUNCH_DATE: '2027-02-30' })).toBe(true);
    expect(betaOpen(now, { LAUNCH_DATE: 'soon' })).toBe(true);
    expect(betaOpen(now, { LAUNCH_DATE: '2026-12-01' })).toBe(true);
    expect(betaOpen(now, { LAUNCH_DATE: '2026-11-09' })).toBe(false);
    expect(betaOpen(now, { LAUNCH_DATE: '2026-09-01' })).toBe(false);
    expect(launchDate({ LAUNCH_DATE: ' 2027-01-15 ' })).toBe('2027-01-15');
  });

  it('three CALENDAR months; a day the month does not have moves later, never earlier', () => {
    expect(addCalendarMonths('2027-01-15', 3)).toBe('2027-04-15');
    expect(addCalendarMonths('2026-11-30', 3)).toBe('2027-03-01');
    expect(addCalendarMonths('2027-01-31', 1)).toBe('2027-03-01');
    expect(addCalendarMonths('2026-10-31', 3)).toBe('2027-01-31');
    expect(founderEndDay({ LAUNCH_DATE: '2027-01-15' })).toBe('2027-04-15');
    expect(founderEndDay({})).toBeNull();
  });
});

describe('2c. founder access in the four launch cases (a paidAt-only founder and a waitlist founder)', () => {
  const NOW = new Date(START); // Mon 9 Nov 2026
  const paidAtOnly = { phone: UK_PHONE, paidAt: '2026-08-01T10:00:00Z' };
  const waitlist = { phone: LAGOS_PHONE, email: 'ada@example.com' };
  // Matched by phone (FOUNDER_MATCH_BY_EMAIL is false: the email alone would not count; see 2a).
  beforeEach(() => { setFounderList(founderListFrom([{ phone: LAGOS_PHONE, email: 'ada@example.com' }])); });

  it('launch date unset (the beta): free, even years on', () => {
    expect(accessOf(paidAtOnly, NOW, {})).toEqual({ access: true, state: 'founder' });
    expect(accessOf(waitlist, new Date('2029-01-01T12:00:00Z'), {})).toEqual({ access: true, state: 'founder' });
  });

  it('launch date in the future: free', () => {
    expect(accessOf(paidAtOnly, NOW, { LAUNCH_DATE: '2027-01-15' }).state).toBe('founder');
    expect(accessOf(waitlist, NOW, { LAUNCH_DATE: '2027-01-15' }).state).toBe('founder');
  });

  it('launch date past by two months: still free (the free period runs three)', () => {
    expect(accessOf(paidAtOnly, NOW, { LAUNCH_DATE: '2026-09-09' }).state).toBe('founder');
    expect(accessOf(waitlist, NOW, { LAUNCH_DATE: '2026-09-09' }).state).toBe('founder');
  });

  it('launch date past by three months and a day: no longer free (and never charged: billingRuns stays false until they subscribe)', () => {
    expect(accessOf(paidAtOnly, NOW, { LAUNCH_DATE: '2026-08-08' })).toEqual({ access: false, state: 'none' });
    expect(accessOf(waitlist, NOW, { LAUNCH_DATE: '2026-08-08' })).toEqual({ access: false, state: 'none' });
    expect(billingRuns(paidAtOnly, NOW)).toBe(false);
  });

  it('the last free day is the local day three months on: free the day before it, not from it', () => {
    const env = { LAUNCH_DATE: '2026-08-10' }; // last free day Tue 10 Nov
    expect(accessOf(paidAtOnly, new Date('2026-11-09T23:59:00Z'), env).state).toBe('founder');
    expect(accessOf(paidAtOnly, new Date('2026-11-10T00:01:00Z'), env).state).toBe('none');
  });
});

describe('2d. the pay page never charges a founder early, then charges the normal price', () => {
  beforeEach(() => { setFounderList(founderListFrom([{ phone: LAGOS_PHONE }])); });
  const cases: [string, Record<string, string>][] = [['unset', {}], ['in the future', { LAUNCH_DATE: '2027-01-15' }], ['past by two months', { LAUNCH_DATE: '2026-09-09' }]];

  it.each(cases)('launch date %s: "nothing to pay", no checkout made', async (_n, env) => {
    const ng = await payPage({ phone: LAGOS_PHONE, env });
    expect(ng.res.statusCode).toBe(200);
    expect(ng.res.body).toContain('founder access');
    expect(ng.seen).toEqual([]);
    const uk = await payPage({ phone: UK_PHONE, env, paidAt: '2026-08-01T10:00:00Z' });
    expect(uk.res.body).toContain('founder access');
    expect(uk.seen).toEqual([]);
  });

  it('the page names the end date once there is one', async () => {
    const ng = await payPage({ phone: LAGOS_PHONE, env: { LAUNCH_DATE: '2027-01-15' } });
    expect(ng.res.body).toContain('free for you until 15 April 2027');
  });

  it('launch date past by three months and a day: the normal checkout at their country\'s price', async () => {
    const env = { LAUNCH_DATE: '2026-08-08' };
    const ng = await payPage({ phone: LAGOS_PHONE, env });
    expect(ng.res.statusCode).toBe(303);
    expect(ng.seen[0].get('line_items[0][price_data][unit_amount]')).toBe('600000');
    expect(ng.seen[0].get('line_items[0][price_data][currency]')).toBe('ngn');
    const uk = await payPage({ phone: UK_PHONE, env, paidAt: '2026-08-01T10:00:00Z' });
    expect(uk.res.statusCode).toBe(303);
    expect(uk.seen[0].get('line_items[0][price_data][unit_amount]')).toBe('499');
    expect(uk.seen[0].get('line_items[0][price_data][currency]')).toBe('gbp');
  });
});

describe('2e. CANCEL from a founder with no subscription', () => {
  it('launch date unset: nothing to cancel, free until three months after launch (no date); no Stripe call', async () => {
    const w = await person({ paidAt: '2026-08-01T10:00:00Z' });
    const r = await w.text('cancel');
    expect(r).toHaveLength(1);
    expect(r[0].text).toBe("There's nothing to cancel: you're on founder access, free until three months after Stash launches.");
    expect(w.stripe.calls).toEqual([]);
  });

  it('launch date set: the line names the last free day', async () => {
    process.env.LAUNCH_DATE = '2027-01-15';
    setFounderList(founderListFrom([{ phone: UK_PHONE }]));
    const w = await person({});
    const r = await w.text('cancel my subscription');
    expect(r.map((m) => m.text)).toEqual(["There's nothing to cancel: you're on founder access, free until 15 April 2027."]);
  });
});

describe('2f. the end of the free months, through the real scheduler', () => {
  // LAUNCH_DATE 20 Aug: a founder's last free day is Fri 20 Nov (London). The waitlist founder signed up on Mon 9 Nov with the usual
  // seven-day trial (ending Mon 16 Nov), which must not apply: no link with the Sunday review, no end on the 16th.
  const london = (d: string, hhmm: string) => localAt(d, hhmm, 'Europe/London').toISOString();
  async function run(until: string) {
    process.env.LAUNCH_DATE = '2026-08-20';
    setFounderList(founderListFrom([{ phone: UK_PHONE }]));
    const w = await person({ real: true });
    for (let d = '2026-11-09'; d <= until; d = new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)) {
      for (const hhmm of ['08:00', '13:00', '18:00', '20:30', '21:40']) {
        const at = new Date(Date.parse(london(d, hhmm)) + 30_000).toISOString();
        if (at > START) await w.tick(at);
      }
    }
    return w;
  }
  const on = (w: Awaited<ReturnType<typeof person>>, d: string) =>
    w.all().filter((m) => PROACTIVE(m) && m.at >= london(d, '00:00') && m.at < london(d, '23:59'));

  it('no link before the last free day; the notice the day before, the link that day, the follow-up the day after; updates stop only after that', async () => {
    const w = await run('2026-11-23');
    const before = w.all().filter((m) => m.at < london('2026-11-20', '00:00'));
    expect(payLinks(before)).toBe(0);
    const notice = on(w, '2026-11-19').filter((m) => m.text.includes('founder months end tomorrow'));
    expect(notice).toHaveLength(1);
    expect(notice[0].text).toContain('£4.99 a month');
    const link = on(w, '2026-11-20').filter((m) => m.text.includes('/pay/'));
    expect(link).toHaveLength(1);
    expect(link[0].text).toContain('founder months end today');
    expect(on(w, '2026-11-21').filter((m) => m.text.includes('did the payment go through OK?'))).toHaveLength(1);
    for (const d of ['2026-11-15', '2026-11-19', '2026-11-20', '2026-11-21']) expect(on(w, d).length).toBeLessThanOrEqual(1); // the day's one message
    expect(trialPhase(w.state().profile, new Date(london('2026-11-19', '12:00')))).toBe('trial');
    expect(updatesStopped(w.state().profile, new Date(london('2026-11-16', '12:00')))).toBe(false);
    expect(updatesStopped(w.state().profile, new Date(london('2026-11-21', '12:00')))).toBe(false);
    expect(updatesStopped(w.state().profile, new Date(london('2026-11-22', '12:00')))).toBe(true);
    const after = await w.text('hello');
    expect(after[0].text).toContain('free founder months have ended');
    expect(after[0].text).toContain('/pay/');
  });

  it('in the beta (no LAUNCH_DATE) a founder gets no trial message and no link at all, and updates carry on', async () => {
    setFounderList(founderListFrom([{ phone: UK_PHONE }]));
    const w = await person({ real: true });
    for (const d of ['2026-11-15', '2026-11-16', '2026-11-17', '2026-11-18']) await w.tick(london(d, '18:00'));
    expect(payLinks(w.all())).toBe(0);
    expect(w.all().some((m) => m.kind === 'trial')).toBe(false);
    expect(updatesStopped(w.state().profile, new Date(london('2026-11-30', '12:00')))).toBe(false);
    expect(settleTrialPrice(w.state(), new Date(london('2026-11-30', '12:00')))).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// 3. Delete my data cancels the subscription
// ---------------------------------------------------------------------------

describe('3. "delete my data" cancels the Stripe subscription at once', () => {
  it('cancel ok: DELETE /v1/subscriptions/sub_1 while the record still exists, then everything goes; the confirmation says so and never says BILLING', async () => {
    let existedAtCancel: boolean | undefined;
    let w!: Awaited<ReturnType<typeof person>>;
    const stripe = fakeStripe({ cancel: 'ok', onCancel: () => { existedAtCancel = w.store.get(w.userId) !== undefined; } });
    w = await person({ stripe, sub: SUB(), paidAt: '2026-11-01T10:00:00Z' });
    const ask = await w.text('delete my data');
    expect(ask[0].text).toContain('cancels your subscription');
    const done = await w.text('DELETE');
    expect(stripe.cancels().map((c) => c.url)).toEqual(['https://api.stripe.com/v1/subscriptions/sub_1']);
    expect(existedAtCancel).toBe(true);
    expect(w.store.get(w.userId)).toBeUndefined();
    expect(done).toHaveLength(1);
    expect(done[0].text).toContain("Your subscription is cancelled, so you won't be charged again.");
    expect(done[0].text).not.toContain('BILLING');
    expect(w.logs.some((l) => l.includes('manual cancel'))).toBe(false);
  });

  it('cancel fails: the delete still completes, and ONE operator line says billing needs a manual cancel (no secret, phone, email or Stripe words)', async () => {
    const w = await person({ stripe: fakeStripe({ cancel: 'down' }), sub: SUB(), email: 'sam@example.com' });
    await w.text('delete my data');
    const done = await w.text('DELETE');
    expect(w.store.get(w.userId)).toBeUndefined();
    expect(done[0].text).not.toContain('BILLING');
    expect(done[0].text).toContain('support@stashai.co.uk');
    const lines = w.logs.filter((l) => l.includes('manual cancel'));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^billing needs a manual cancel: delete, subscription sub_1/);
    expect(lines[0]).not.toMatch(/\+44|7700900123|sam@example\.com|sk_test|secret detail|cus_leak/);
  });

  it('cancel times out (STRIPE_TIMEOUT_MS): the delete still completes, with the operator line', async () => {
    const real = AbortSignal.timeout.bind(AbortSignal);
    const spy = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => real(20));
    const w = await person({ stripe: fakeStripe({ cancel: 'hang' }), sub: SUB() });
    await w.text('delete my data');
    await w.text('DELETE');
    expect(spy).toHaveBeenCalledWith(STRIPE_TIMEOUT_MS);
    expect(w.store.get(w.userId)).toBeUndefined();
    expect(w.logs.filter((l) => l.startsWith('billing needs a manual cancel: delete, subscription sub_1'))).toHaveLength(1);
  });

  it('no Stripe call for someone with nothing live (a founder, a cancelled subscription, a simulated one)', async () => {
    for (const o of [{ paidAt: '2026-08-01T10:00:00Z' }, { sub: SUB({ status: 'canceled' }) }, { sub: SUB({ subscriptionId: 'sub_sim_abc' }) }]) {
      const stripe = fakeStripe({ cancel: 'ok' });
      const w = await person({ stripe, ...o });
      await w.text('delete my data');
      const done = await w.text('DELETE');
      expect(stripe.cancels()).toEqual([]);
      expect(done[0].text).not.toMatch(/BILLING|subscription/);
      expect(w.store.get(w.userId)).toBeUndefined();
    }
  });
});

// ---------------------------------------------------------------------------
// 4. A full refund cancels the subscription
// ---------------------------------------------------------------------------

describe('4. a full refund cancels the subscription at once', () => {
  const refund = (w: Awaited<ReturnType<typeof person>>) => handleStripeEvent(w.deps, {}, {
    id: 'evt_r', type: 'charge.refunded', created: Math.floor(Date.parse(START) / 1000) + 100,
    data: { object: { id: 'ch_1', customer: 'cus_1', amount: 499, amount_refunded: 499, refunded: true, invoice: 'in_1' } },
  });

  it('cancel ok: DELETE /v1/subscriptions/sub_1; access ends; the refund line carries the restart link', async () => {
    const w = await person({ sub: SUB(), paidAt: '2026-11-01T10:00:00Z' });
    expect(await refund(w)).toBe('applied');
    expect(w.stripe.cancels().map((c) => c.url)).toEqual(['https://api.stripe.com/v1/subscriptions/sub_1']);
    expect(w.state().profile.subscription?.status).toBe('canceled');
    expect(accessOf(w.state().profile, new Date(START)).access).toBe(false);
    const r = await w.text('hello');
    expect(r[0].text).toContain('refunded');
    expect(r[0].text).toContain('/pay/');
  });

  it('cancel fails: no restart link anywhere (a second subscription could start), the pay page takes no payment, one operator line', async () => {
    const w = await person({ stripe: fakeStripe({ cancel: 'down' }), sub: SUB(), paidAt: '2026-11-01T10:00:00Z' });
    await refund(w);
    expect(w.state().profile.subscription?.status).toBe('active');
    expect(w.logs.filter((l) => l.startsWith('billing needs a manual cancel: refund, subscription sub_1'))).toHaveLength(1);
    const r = await w.text('hello');
    expect(r[0].text).toContain('refunded');
    expect(r[0].text).not.toContain('/pay/');
    expect(r[0].text).toContain('support@stashai.co.uk');
    await w.tick('2026-11-09T18:30:00Z');
    expect(w.all().filter((m) => m.text.includes('was refunded') && m.text.includes('/pay/'))).toHaveLength(0);
    // The pay page: no checkout while the refunded subscription may still be live.
    const seen: string[] = [];
    const f = (async (_u: RequestInfo | URL, init?: RequestInit) => { seen.push(String(init?.body)); return new Response('{}', { status: 200 }); }) as typeof fetch;
    const app = asAdmin(fastify());
    await app.register(formbody);
    const env = { ...ADMIN_ENV, STRIPE_SECRET_KEY: 'sk_test_x' };
    registerLinkRoutes(app, { deps: w.deps, providers: createProviders(env, globalThis.fetch as typeof fetch, () => w.deps.clock.now()), env, baseUrl: BASE, onBackground: () => {}, stripeFetch: f });
    payUrl(w.deps, w.state()); // the pay link they hold from earlier
    const token = w.state().profile.payToken!;
    const page = await app.inject({ method: 'GET', url: `/pay/${token}` });
    expect(page.statusCode).toBe(409);
    expect(page.body).toContain('support@stashai.co.uk');
    expect(seen).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// 5. Timeouts
// ---------------------------------------------------------------------------

describe('5. every Stripe call has a timeout', () => {
  it('the constant is about 8 seconds', () => {
    expect(STRIPE_TIMEOUT_MS).toBe(8_000);
  });

  it('checkout, its read-back, the portal, cancel, the refund lookup, the waitlist checkout and the buyers list all pass an abort signal of STRIPE_TIMEOUT_MS', async () => {
    const spy = vi.spyOn(AbortSignal, 'timeout');
    const s = fakeStripe({ cancel: 'ok' });
    const listF = (async (input: RequestInfo | URL, init?: RequestInit) => {
      s.calls.push({ method: 'GET', url: String(input), body: '', signal: init?.signal });
      const url = String(input);
      if (url.includes('/payment_links')) return new Response(JSON.stringify({ data: [{ id: 'plink_1', url: 'https://buy.stripe.com/x' }], has_more: false }), { status: 200 });
      return new Response(JSON.stringify({ data: [], has_more: false }), { status: 200 });
    }) as typeof fetch;
    const p = createBilling({ env: { STRIPE_SECRET_KEY: 'sk_test_x' }, baseUrl: BASE, fetch: s.f })!;
    await p.createCheckout({ token: 't', userId: 'u', baseUrl: BASE, price: { currency: 'NGN', amountMinor: 600000 } });
    await p.checkoutSession('cs_test_abcdefghijkl').catch(() => {});
    await p.portalUrl('cus_1');
    await p.cancelSubscription('sub_1');
    await p.invoiceOfPayment('pi_1').catch(() => {});
    await createCheckoutSession(CFG, { entryId: 'e1', baseUrl: BASE, attempt: 0 }, s.f);
    await retrieveCheckoutSession(CFG, 'cs_test_abcdefghijkl', s.f).catch(() => {});
    await listBuyers('sk_test_x', listF, 'https://buy.stripe.com/x');
    expect(s.calls.length).toBeGreaterThanOrEqual(9);
    for (const c of s.calls) expect(c.signal).toBeInstanceOf(AbortSignal);
    expect(spy.mock.calls.length).toBe(s.calls.length);
    for (const call of spy.mock.calls) expect(call[0]).toBe(STRIPE_TIMEOUT_MS);
  });

  it('a Stripe that never answers is given up on (the call rejects instead of hanging)', async () => {
    const real = AbortSignal.timeout.bind(AbortSignal);
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => real(20));
    const hang = (async (_u: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
    })) as typeof fetch;
    await expect(createPortalSession(CFG, { customerId: 'cus_1', returnUrl: `${BASE}/billing/back` }, hang)).rejects.toThrow();
    await expect(cancelSubscriptionNow(CFG, 'sub_1', hang)).rejects.toThrow();
    await expect(invoiceOfPayment(CFG, 'pi_1', hang)).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// 6. The PaymentProvider seam
// ---------------------------------------------------------------------------

describe('6. one PaymentProvider, Stripe the only one', () => {
  it('createBilling is a full provider (checkout, read-back, portal, cancel, refund lookup); none without a key', () => {
    const p = createBilling({ env: { STRIPE_SECRET_KEY: 'sk_test_x' }, baseUrl: BASE })!;
    expect(p.id).toBe('stripe');
    for (const k of ['createCheckout', 'checkoutSession', 'portalUrl', 'cancelSubscription', 'invoiceOfPayment'] as const) expect(typeof p[k]).toBe('function');
    expect(createBilling({ env: {}, baseUrl: BASE })).toBeUndefined();
    expect(paymentProvider({ billing: p })).toBe(p);
  });

  it('a billing object that is not a full provider is treated as none (a cancel logs the operator line, never pretends)', async () => {
    const w = await person({ sub: SUB() });
    w.deps.billing = { portalUrl: async () => 'https://x', invoiceOfPayment: async () => null };
    expect(paymentProvider(w.deps)).toBeUndefined();
    await w.text('delete my data');
    await w.text('DELETE');
    expect(w.store.get(w.userId)).toBeUndefined();
    expect(w.logs.filter((l) => l.startsWith('billing needs a manual cancel: delete, subscription sub_1, payments not set up'))).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// 7. WhatsApp outside the 24-hour window (task 8.1 templates): the sends of this task go as approved templates
// ---------------------------------------------------------------------------

describe('7. outside the WhatsApp window, every billing send carries its template', () => {
  /** deps.send wrapped: every call's template recorded; the route says the window is closed (template only, all approved). */
  function windowClosed(deps: Deps) {
    const seen: { kind: string; text: string; template?: { name: string; vars: string[] } }[] = [];
    const real = deps.send;
    const send = (async (userId, kind, text, opts) => {
      seen.push({ kind, text, ...(opts?.template ? { template: opts.template } : {}) });
      return real(userId, kind, text, opts);
    }) as Deps['send'];
    send.route = () => ({ via: 'template', lang: 'en_GB', usedToday: false, ready: () => true });
    deps.send = send;
    return seen;
  }

  it('markPaid (a webhook, maybe hours after their last text): the thanks goes with the stash_paid_thanks template and their price', async () => {
    const { markPaid } = await import('../src/brain/trial');
    const w = await person({ phone: LAGOS_PHONE });
    const seen = windowClosed(w.deps);
    await markPaid(w.deps, w.state(), SUB());
    expect(seen).toHaveLength(1);
    expect(seen[0].template).toEqual({ name: 'stash_paid_thanks', vars: ['₦6,000 a month'] });
    expect(seen[0].text).toContain('₦6,000 a month');
  });

  it('a refund whose cancel failed: the scheduler sends the no-restart template (no pay button), once', async () => {
    const w = await person({ stripe: fakeStripe({ cancel: 'down' }), sub: SUB(), paidAt: '2026-11-01T10:00:00Z', real: true });
    await handleStripeEvent(w.deps, {}, {
      id: 'evt_r2', type: 'charge.refunded', created: Math.floor(Date.parse(START) / 1000) + 100,
      data: { object: { id: 'ch_1', customer: 'cus_1', amount: 499, amount_refunded: 499, refunded: true, invoice: 'in_1' } },
    });
    const seen = windowClosed(w.deps);
    await w.tick('2026-11-09T18:30:00Z');
    await w.tick('2026-11-10T18:30:00Z');
    const refunds = seen.filter((m) => m.template?.name.startsWith('stash_refund_ended'));
    expect(refunds.map((m) => m.template)).toEqual([{ name: 'stash_refund_ended_no_restart', vars: [] }]);
    expect(seen.some((m) => !m.template)).toBe(false); // no free text outside the window
  });

  it('a refund whose cancel went through: the template with the restart button', async () => {
    const w = await person({ sub: SUB(), paidAt: '2026-11-01T10:00:00Z', real: true });
    await handleStripeEvent(w.deps, {}, {
      id: 'evt_r3', type: 'charge.refunded', created: Math.floor(Date.parse(START) / 1000) + 100,
      data: { object: { id: 'ch_1', customer: 'cus_1', amount: 499, amount_refunded: 499, refunded: true, invoice: 'in_1' } },
    });
    payUrl(w.deps, w.state());
    const seen = windowClosed(w.deps);
    await w.tick('2026-11-09T18:30:00Z');
    expect(seen.map((m) => m.template?.name)).toEqual(['stash_refund_ended']);
  });

  it('the founder end flow: notice, pay link and follow-up go as the founder templates, one a day, never free text', async () => {
    process.env.LAUNCH_DATE = '2026-08-20'; // last free day Fri 20 Nov
    setFounderList(founderListFrom([{ phone: UK_PHONE }]));
    const w = await person({ real: true });
    payUrl(w.deps, w.state());
    const seen = windowClosed(w.deps);
    const london = (d: string, hhmm: string) => localAt(d, hhmm, 'Europe/London').toISOString();
    for (const d of ['2026-11-19', '2026-11-20', '2026-11-21']) await w.tick(london(d, '18:05'));
    expect(seen.some((m) => !m.template)).toBe(false);
    const names = seen.map((m) => m.template!.name);
    expect(names).toEqual(['stash_founder_ends_tomorrow', 'stash_founder_pay_link', 'stash_payment_check']);
    expect(seen[0].template!.vars).toContain('£4.99 a month');
  });
});

// ---------------------------------------------------------------------------
// 8. Rework 1: a founder whose end had already passed when Stash first sees them (or when LAUNCH_DATE is first set)
// ---------------------------------------------------------------------------

describe('8. a late founder gets the notice and the pay link before updates stop', () => {
  const london = (d: string, hhmm: string) => localAt(d, hhmm, 'Europe/London').toISOString();
  const days = (from: string, to: string) => {
    const out: string[] = [];
    for (let d = from; d <= to; d = new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)) out.push(d);
    return out;
  };
  /** Ticks through the days at the usual slot times; returns the first day updates were stopped (12:00), and the outbox. */
  async function through(w: Awaited<ReturnType<typeof person>>, from: string, to: string) {
    let stoppedOn: string | null = null;
    for (const d of days(from, to)) {
      for (const hhmm of ['08:00', '13:00', '18:00', '20:30', '21:40']) {
        const at = new Date(Date.parse(london(d, hhmm)) + 30_000).toISOString();
        if (at > START) await w.tick(at);
      }
      if (!stoppedOn && updatesStopped(w.state().profile, new Date(london(d, '12:00')))) stoppedOn = d;
    }
    return stoppedOn;
  }
  const firstLinkDay = (w: Awaited<ReturnType<typeof person>>) => w.all().find((m) => m.text.includes('/pay/'))?.at.slice(0, 10) ?? null;
  const asPaidAtOnly = (w: Awaited<ReturnType<typeof person>>) => { const s = w.state(); delete s.profile.trialEndsAt; s.profile.paidAt = '2026-07-01T10:00:00Z'; w.store.put(s); };

  it('probe 1: a buyer who signs up 9 Nov with LAUNCH_DATE 2026-06-01 (last free day 1 Sep) is not ended: their own free week runs, the link goes, then the stop', async () => {
    process.env.LAUNCH_DATE = '2026-06-01';
    setFounderList(founderListFrom([{ phone: UK_PHONE }]));
    const fresh = await person({});
    expect(trialPhase(fresh.state().profile, new Date(START))).toBe('trial');
    expect(updatesStopped(fresh.state().profile, new Date(START))).toBe(false);
    const w = await person({ real: true });
    const stoppedOn = await through(w, '2026-11-09', '2026-11-19');
    expect(firstLinkDay(w)).toBe('2026-11-16'); // their own last free day
    expect(w.all().some((m) => m.text.includes('end tomorrow') && m.at.startsWith('2026-11-15'))).toBe(true);
    expect(stoppedOn).toBe('2026-11-18');
    const r = await w.text('hello');
    expect(r[0].text).toContain('/pay/');
  });

  it('probe 2: paidAt only with LAUNCH_DATE 2026-08-07 (last free day 7 Nov, already past): the end moves to tomorrow; notice today, link tomorrow, then the stop', async () => {
    process.env.LAUNCH_DATE = '2026-08-07';
    const fresh = await person({});
    asPaidAtOnly(fresh);
    expect(trialPhase(fresh.state().profile, new Date(START))).toBe('trial'); // never 'ended' before the end is set and the link has gone
    const w = await person({ real: true });
    asPaidAtOnly(w);
    const stoppedOn = await through(w, '2026-11-09', '2026-11-14');
    expect(w.all().filter((m) => m.text.includes('founder months end tomorrow')).map((m) => m.at.slice(0, 10))).toEqual(['2026-11-09']);
    expect(firstLinkDay(w)).toBe('2026-11-10');
    expect(stoppedOn).toBe('2026-11-12');
  });

  // The buyer's own free week (ending 16 Nov) is later than "tomorrow", so it is their end; the paidAt-only person has none, so tomorrow is.
  it.each([
    ['a buyer', false, { notice: '2026-11-15', link: '2026-11-16', stop: '2026-11-18' }],
    ['a paidAt-only person', true, { notice: '2026-11-13', link: '2026-11-14', stop: '2026-11-16' }],
  ] as const)('LAUNCH_DATE first set long after their end: %s gets the notice and the link before updates stop', async (_n, paidAtOnly, want) => {
    setFounderList(founderListFrom(paidAtOnly ? [] : [{ phone: UK_PHONE }]));
    const w = await person({ real: true });
    if (paidAtOnly) asPaidAtOnly(w);
    expect(await through(w, '2026-11-09', '2026-11-12')).toBeNull(); // the beta: free, nothing sent
    expect(payLinks(w.all())).toBe(0);
    process.env.LAUNCH_DATE = '2026-07-01'; // last free day 1 Oct: long past
    expect(updatesStopped(w.state().profile, new Date(london('2026-11-13', '07:00')))).toBe(false);
    const stoppedOn = await through(w, '2026-11-13', '2026-11-19');
    expect(w.all().filter((m) => m.text.includes('founder months end tomorrow')).map((m) => m.at.slice(0, 10))).toEqual([want.notice]);
    expect(firstLinkDay(w)).toBe(want.link);
    expect(stoppedOn).toBe(want.stop);
  });

  it('set at 22:00 (quiet hours): the end moves to the day after tomorrow, so the notice still goes the next evening, before the link', async () => {
    process.env.LAUNCH_DATE = '2026-08-07';
    const w = await person({ real: true, trialEnds: '2026-11-01T12:00:00.000Z' });
    asPaidAtOnly(w);
    await w.tick(london('2026-11-09', '22:00'));
    expect(w.state().profile.trialEndsAt).toBe(localAt('2026-11-11', '12:00', 'Europe/London').toISOString());
    const stoppedOn = await through(w, '2026-11-10', '2026-11-14');
    expect(firstLinkDay(w)).toBe('2026-11-11');
    expect(stoppedOn).toBe('2026-11-13');
  });
});
