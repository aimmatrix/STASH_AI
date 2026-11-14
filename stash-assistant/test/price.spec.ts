// Task 5.3: the price is per country (one function, billing/price.ts) and the pay link goes with the first Sunday review.
// GB: £4.99 a month, text unchanged. NG: ₦6,000 a month by default (task 8.3), PRICE_NG_MONTHLY (kobo) overrides it.
// The "no price at all" path (no pay link, no trial end) is kept for a country with no price; these tests stand Nigeria in for one by
// clearing its default (unpriced()), which is the only way a country has no price now.
import fastify from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, createRealClock, localAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { advanceTo, tickAll } from '../src/scheduler/scheduler';
import { trialPhase, trialStepToday, markPaid, updatesStopped } from '../src/brain/trial';
import { DEFAULT_MONTHLY_MINOR, GB_MONTHLY_PENCE, NG_MONTHLY_DEFAULT_KOBO, NG_MONTHLY_MAX_KOBO, priceFor, priceForUser } from '../src/billing/price';
import * as lc from '../src/copy/linking';
import { createProviders } from '../src/bank';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { ADMIN_ENV, asAdmin } from './support/admin';
import type { Deps, OutboundMessage, UserState } from '../src/types';

const UK_PHONE = '+447700900123';
const LAGOS_PHONE = '+2348012345678';
const LAGOS = 'Africa/Lagos';
const LONDON = 'Europe/London';
const NO_FEED = { everyday: false } as const;
const START = '2026-11-09T09:00:00Z'; // Monday
const BASE = 'https://stash.test';

beforeEach(() => { delete process.env.PRICE_NG_MONTHLY; DEFAULT_MONTHLY_MINOR.NG = NG_MONTHLY_DEFAULT_KOBO; });
afterEach(() => { delete process.env.PRICE_NG_MONTHLY; DEFAULT_MONTHLY_MINOR.NG = NG_MONTHLY_DEFAULT_KOBO; });
/** Nigeria standing in for a country with no price at all (the "price coming soon" path). PRICE_NG_MONTHLY still sets one. */
const unpriced = () => { DEFAULT_MONTHLY_MINOR.NG = null; };

const PROACTIVE = (m: OutboundMessage) => !['welcome', 'question', 'reply', 'answer_ack', 'goal_confirm', 'goal_update', 'system'].includes(m.kind);

async function world(o: { phone?: string; trialEnds: string; real?: boolean; startIso?: string }) {
  const startIso = o.startIso ?? START;
  let t = new Date(startIso).getTime();
  const store = createStore();
  const clock = o.real ? createRealClock(() => new Date(t)) : createClock(startIso);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: BASE };
  const { userId } = await signUp(deps, { name: 'Sam', phone: o.phone ?? UK_PHONE, personaId: 'sam', consent: true });
  const s = store.require(userId);
  for (const q of s.questions) q.status = 'answered';
  s.profile.trialEndsAt = o.trialEnds;
  delete s.profile.paidAt;
  store.put(s);
  const tz = o.phone === LAGOS_PHONE ? LAGOS : LONDON;
  if (o.real) await tickAll(deps, new Date(t), NO_FEED); // first sight
  return {
    store, deps, userId, tz,
    state: (): UserState => store.require(userId),
    goTo: async (iso: string) => { await advanceTo(deps, new Date(iso), NO_FEED); },
    /** Real clock: one tick at this instant. */
    tick: async (iso: string) => { t = new Date(iso).getTime(); return tickAll(deps, new Date(iso), NO_FEED); },
    /** Everything proactive sent on this local day. */
    day: (d: string) => store.require(userId).outbox.filter((m) => PROACTIVE(m) && m.kind !== 'over_alert' && m.kind !== 'daily_reminder'
      && m.at >= localAt(d, '00:00', tz).toISOString() && m.at < localAt(nextDay(d), '00:00', tz).toISOString()),
    all: () => store.require(userId).outbox,
  };
}
function nextDay(d: string): string {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + 1);
  return x.toISOString().slice(0, 10);
}
const payLinks = (ms: OutboundMessage[]) => ms.filter((m) => m.text.includes('/pay/')).length;

// ---------------------------------------------------------------------------
// 1. One function, per country
// ---------------------------------------------------------------------------

describe('priceFor: one price per country', () => {
  it('GB is £4.99 a month, 499 pence, GBP', () => {
    expect(priceFor('GB', {})).toEqual({ country: 'GB', currency: 'GBP', amountMinor: 499, line: '£4.99 a month' });
    expect(GB_MONTHLY_PENCE).toBe(499);
  });

  it('NG with no PRICE_NG_MONTHLY is the default, ₦6,000 a month (600000 kobo, NGN): never "no price" (task 8.3)', () => {
    const want = { country: 'NG', currency: 'NGN', amountMinor: 600000, line: '₦6,000 a month' };
    expect(priceFor('NG', {})).toEqual(want);
    expect(priceFor('NG', { PRICE_NG_MONTHLY: '' })).toEqual(want);
    expect(NG_MONTHLY_DEFAULT_KOBO).toBe(600000);
  });

  it('a country with no price at all (none by default) has none', () => {
    unpriced();
    expect(priceFor('NG', {})).toBeNull();
    expect(priceFor('NG', { PRICE_NG_MONTHLY: '300000' })?.amountMinor).toBe(300000);
  });

  it('NG with a value in kobo: the amount, NGN, and a ₦ line (whole naira)', () => {
    expect(priceFor('NG', { PRICE_NG_MONTHLY: '300000' })).toEqual({ country: 'NG', currency: 'NGN', amountMinor: 300000, line: '₦3,000 a month' });
    expect(priceFor('NG', { PRICE_NG_MONTHLY: ' 450000 ' })?.line).toBe('₦4,500 a month');
  });

  it.each(['abc', '0', '-5', '3000.50', '1e6', '30 000', 'free', '0x10', String(NG_MONTHLY_MAX_KOBO + 1), '999999999999'])(
    'NG with a value that is not a sane whole number of kobo (%s) is ignored: the default ₦6,000, never a doubtful price and never "no price"',
    (v) => { expect(priceFor('NG', { PRICE_NG_MONTHLY: v })).toEqual({ country: 'NG', currency: 'NGN', amountMinor: 600000, line: '₦6,000 a month' }); },
  );

  it('the price follows the person: country, then currency, then phone prefix; unknown is the UK', () => {
    process.env.PRICE_NG_MONTHLY = '300000';
    expect(priceForUser({ phone: LAGOS_PHONE })?.currency).toBe('NGN');
    expect(priceForUser({ phone: UK_PHONE })?.currency).toBe('GBP');
    expect(priceForUser({ phone: UK_PHONE, country: 'NG' })?.currency).toBe('NGN');
    expect(priceForUser({ phone: LAGOS_PHONE, currency: 'GBP' })?.currency).toBe('GBP');
    expect(priceForUser({ phone: '+15550100' })?.currency).toBe('GBP');
  });
});

describe('the texts take the price from the caller', () => {
  it('GB texts read exactly as before', () => {
    const p = priceFor('GB', {})!.line;
    expect(lc.trialEndsTomorrow(p)).toBe("Your free week ends tomorrow. If Stash is helping, it's £4.99 a month after that and you can cancel anytime. I'll send the link tomorrow.");
    expect(lc.trialEndsToday('U', p)).toBe('Your free week ends today. Keep Stash for £4.99 a month:\nU\nCancel anytime.');
    expect(lc.trialLinkLate('U', p)).toContain('Keep Stash for £4.99 a month:');
    expect(lc.trialEnded('U', p)).toContain('Keep Stash for £4.99 a month:');
    expect(lc.paid(p)).toBe("Thanks, you're all set. Stash is £4.99 a month and you can cancel anytime.");
  });

  it('NG texts carry the naira price and never a pound sign', () => {
    const p = priceFor('NG', { PRICE_NG_MONTHLY: '300000' })!.line;
    for (const text of [lc.trialEndsTomorrow(p), lc.trialEndsToday('U', p), lc.trialPayLinkEarly('U', p, 3, 'Wed 18 Nov'), lc.trialLinkLate('U', p), lc.trialEnded('U', p), lc.paid(p)]) {
      expect(text).toContain('₦3,000 a month');
      expect(text).not.toContain('£');
    }
  });

  it('the "price coming soon" line is one line with no figure and no link', () => {
    const t = lc.trialPricePending();
    expect(t.split('\n')).toHaveLength(1);
    expect(t).not.toMatch(/[£₦0-9]|http/);
    expect(lc.paid(null)).toBe("Thanks, you're all set.");
  });
});

// ---------------------------------------------------------------------------
// 2. The pay page and the checkout
// ---------------------------------------------------------------------------

async function boot(env: Record<string, string | undefined>, phone: string, stripeFetch?: typeof fetch) {
  const store = createStore();
  const clock = createClock(START);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: BASE };
  const app = asAdmin(fastify());
  await app.register(formbody);
  registerLinkRoutes(app, {
    deps, providers: createProviders({ ...ADMIN_ENV, ...env }, globalThis.fetch as typeof fetch, () => clock.now()), env: { ...ADMIN_ENV, ...env }, baseUrl: BASE,
    onBackground: () => {}, stripeFetch,
  });
  const { userId } = await onboardUser(deps, { name: 'Sam', phone, personaId: 'bank', consent: true, email: 'sam@example.com' });
  const token = store.require(userId).profile.payToken!;
  return { store, deps, app, userId, token };
}

describe('the pay page and the Stripe checkout use the same price', () => {
  const capture = () => {
    const seen: string[] = [];
    const f = (async (_u: RequestInfo | URL, init?: RequestInit) => {
      seen.push(String(init?.body ?? ''));
      return new Response(JSON.stringify({ id: 'cs_test_abcdefghijkl', url: 'https://checkout.stripe.com/x' }), { status: 200 });
    }) as typeof fetch;
    return { seen, f };
  };

  it('GB page says £4.99 a month; GB checkout is 499 gbp', async () => {
    const { app, token } = await boot({}, UK_PHONE);
    expect((await app.inject({ method: 'GET', url: `/pay/${token}` })).body).toContain('Keep Stash for £4.99 a month');
    const { seen, f } = capture();
    const b = await boot({ STRIPE_SECRET_KEY: 'sk_test_x' }, UK_PHONE, f);
    expect((await b.app.inject({ method: 'GET', url: `/pay/${b.token}` })).statusCode).toBe(303);
    const p = new URLSearchParams(seen[0]);
    expect(p.get('line_items[0][price_data][currency]')).toBe('gbp');
    expect(p.get('line_items[0][price_data][unit_amount]')).toBe('499');
  });

  it('NG with a price: the page says the naira price, and the checkout is that amount in ngn', async () => {
    const env = { PRICE_NG_MONTHLY: '300000' };
    const page = await boot(env, LAGOS_PHONE);
    const body = (await page.app.inject({ method: 'GET', url: `/pay/${page.token}` })).body;
    expect(body).toContain('Keep Stash for ₦3,000 a month');
    expect(body).not.toContain('£');
    const { seen, f } = capture();
    const b = await boot({ ...env, STRIPE_SECRET_KEY: 'sk_test_x' }, LAGOS_PHONE, f);
    expect((await b.app.inject({ method: 'GET', url: `/pay/${b.token}` })).statusCode).toBe(303);
    const p = new URLSearchParams(seen[0]);
    expect(p.get('line_items[0][price_data][currency]')).toBe('ngn');
    expect(p.get('line_items[0][price_data][unit_amount]')).toBe('300000');
  });

  it('NG with no price: "coming soon", no price on the page, no test button, and Stripe is never called even with a key', async () => {
    unpriced();
    const { seen, f } = capture();
    const b = await boot({ STRIPE_SECRET_KEY: 'sk_test_x' }, LAGOS_PHONE, f);
    const r = await b.app.inject({ method: 'GET', url: `/pay/${b.token}` });
    expect(r.statusCode).toBe(503);
    expect(r.body).toContain('The price is coming soon');
    expect(r.body).not.toMatch(/£|₦\d|4\.99/);
    expect(seen).toEqual([]);
    const noStripe = await boot({}, LAGOS_PHONE);
    const r2 = await noStripe.app.inject({ method: 'GET', url: `/pay/${noStripe.token}` });
    expect(r2.body).toContain('The price is coming soon');
    expect(r2.body).not.toContain('Pretend I paid');
  });
});

// ---------------------------------------------------------------------------
// 3. Nigeria with no price: no link, no end
// ---------------------------------------------------------------------------

describe('Nigeria with no price set', () => {
  beforeEach(unpriced);
  it('has no trial end, sends one "coming soon" line the day before, and never a pay link or a price; updates carry on', async () => {
    // Trial would end Wed 18 Nov: the notice (Tue 17) is its own message.
    const w = await world({ phone: LAGOS_PHONE, trialEnds: '2026-11-18T12:00:00.000Z' });
    await w.goTo('2026-11-30T12:00:00Z');
    const all = w.all();
    expect(payLinks(all)).toBe(0);
    expect(all.some((m) => /a month|4\.99/.test(m.text))).toBe(false); // (a review shows the person's own money; only the price is checked)
    const trial = all.filter((m) => m.kind === 'trial' || m.text.includes('free week'));
    expect(trial).toHaveLength(1);
    expect(trial[0].text).toBe(lc.trialPricePending());
    expect(trial[0].at).toBe(localAt('2026-11-17', '18:00', LAGOS).toISOString()); // the day before, 18:00 Lagos
    // Access does not end: the Sunday reviews after the trial's end are still sent.
    expect(all.filter((m) => m.kind === 'weekly_review' && m.at > '2026-11-19')).toHaveLength(2);
    expect(trialPhase(w.state().profile, new Date('2026-11-30T12:00:00Z'))).toBe('none');
    const r = await handleInbound(w.deps, { userId: w.userId, text: 'how am I doing?', channel: 'simulator' });
    expect(r.map((m) => m.text).join(' ')).not.toContain('Your free week has ended');
  });

  it('the coming-soon line rides on the Sunday review when the day before is a Sunday: one message', async () => {
    const w = await world({ phone: LAGOS_PHONE, trialEnds: '2026-11-16T12:00:00.000Z' });
    await w.goTo('2026-11-15T23:00:00Z');
    const day = w.day('2026-11-15');
    expect(day.map((m) => m.kind)).toEqual(['weekly_review']);
    expect(day[0].text).toContain(lc.trialPricePending());
  });

  it('once PRICE_NG_MONTHLY is set the same account gets the pay link in naira with the first Sunday review', async () => {
    process.env.PRICE_NG_MONTHLY = '300000';
    const w = await world({ phone: LAGOS_PHONE, trialEnds: '2026-11-16T12:00:00.000Z' });
    await w.goTo('2026-11-15T23:00:00Z');
    const [m] = w.day('2026-11-15');
    expect(m.kind).toBe('weekly_review');
    expect(m.text).toContain('₦3,000 a month');
    expect(m.text).toContain('/pay/');
    expect(m.text).not.toContain('4.99');
  });

  it('paying: the thanks does not name a price when the country has none', async () => {
    const w = await world({ phone: LAGOS_PHONE, trialEnds: '2026-11-16T12:00:00.000Z' });
    await markPaid(w.deps, w.state());
    expect(w.all().at(-1)!.text).toBe("Thanks, you're all set.");
  });
});

// ---------------------------------------------------------------------------
// 4. Pay-link timing: with the first Sunday review inside the trial
// ---------------------------------------------------------------------------

describe('the pay link goes with the first Sunday review inside the trial', () => {
  it('Sunday 3 days before the end: the review carries the link (one message), the day before says "use the link", the last day sends nothing, the day after checks it went through', async () => {
    const w = await world({ trialEnds: '2026-11-18T12:00:00.000Z' }); // ends Wed 18 Nov; first Sunday is 15 Nov
    await w.goTo('2026-11-19T23:00:00Z');
    const sun = w.day('2026-11-15');
    expect(sun.map((m) => m.kind)).toEqual(['weekly_review']);
    expect(sun[0].text).toContain('Your free week ends on Wed 18 Nov. Keep Stash for £4.99 a month:');
    expect(sun[0].text).toMatch(/https:\/\/stash\.test\/pay\/\S+/);
    expect(payLinks(sun)).toBe(1);
    expect(w.state().flags.trialLinkSent).toBe(true);

    const tue = w.day('2026-11-17');
    expect(tue.map((m) => m.kind)).toEqual(['trial']);
    expect(tue[0].text).toContain('Use the link I sent on Sunday');
    expect(tue[0].text).not.toContain('/pay/');
    expect(tue[0].text).not.toContain("I'll send the link tomorrow");

    expect(w.day('2026-11-18')).toEqual([]); // the last day: the link already went
    const thu = w.day('2026-11-19');
    expect(thu.map((m) => m.kind)).toEqual(['trial']);
    expect(thu[0].text).toContain('did the payment go through OK?');
    // Exactly one first-link message in the whole run, and never two proactive messages on a day.
    expect(payLinks(w.all().filter((m) => !m.text.includes('did the payment go through')))).toBe(1);
    for (const d of ['2026-11-15', '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19']) expect(w.day(d).length).toBeLessThanOrEqual(1);
  });

  it('Sunday is the day before the last day: the link is also the notice, one message, nothing on the last day', async () => {
    const w = await world({ trialEnds: '2026-11-16T12:00:00.000Z' });
    await w.goTo('2026-11-17T23:00:00Z');
    const sun = w.day('2026-11-15');
    expect(sun.map((m) => m.kind)).toEqual(['weekly_review']);
    expect(sun[0].text).toContain('Your free week ends tomorrow. Keep Stash for £4.99 a month:');
    expect(payLinks(sun)).toBe(1);
    expect(w.state().flags.trialNoticeSent).toBe(true);
    expect(w.day('2026-11-16')).toEqual([]);
    expect(w.day('2026-11-17').map((m) => m.kind)).toEqual(['trial']); // the follow-up
  });

  it('the last day is a Sunday: one message only, the review with the link ("ends today")', async () => {
    // Signed up on Sunday 8 Nov: that Sunday is the sign-up day (no link then), the next Sunday 15 Nov is the last day.
    const w = await world({ startIso: '2026-11-08T09:00:00Z', trialEnds: '2026-11-15T09:00:00.000Z' });
    await w.goTo('2026-11-16T23:00:00Z');
    expect(w.day('2026-11-08').filter((m) => m.text.includes('/pay/'))).toEqual([]);
    const last = w.day('2026-11-15');
    expect(last.map((m) => m.kind)).toEqual(['weekly_review']);
    expect(last[0].text).toContain('Your free week ends today. Keep Stash for £4.99 a month:');
    expect(payLinks(last)).toBe(1);
  });

  it('the notice day, the Sunday and the last day each carry at most one message, and one link in all, across every sign-up weekday', async () => {
    for (let k = 0; k < 7; k++) {
      const signup = new Date(Date.UTC(2026, 10, 9 + k, 9)); // Mon 9 Nov ... Sun 15 Nov
      const end = new Date(signup.getTime() + 7 * 86_400_000);
      const w = await world({ startIso: signup.toISOString(), trialEnds: end.toISOString() });
      await w.goTo(new Date(end.getTime() + 3 * 86_400_000).toISOString());
      const firstLinks = w.all().filter((m) => m.text.includes('/pay/') && !m.text.includes('did the payment go through') && !m.text.includes('payment didn'));
      expect(firstLinks, `sign-up +${k}`).toHaveLength(1);
      for (let d = 0; d <= 10; d++) {
        const day = new Date(signup.getTime() + d * 86_400_000).toISOString().slice(0, 10);
        expect(w.day(day).length, `sign-up +${k}, ${day}`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('real clock: ticking again, or later the same evening, never sends the link twice', async () => {
    const w = await world({ real: true, trialEnds: '2026-11-18T12:00:00.000Z' });
    const out = await w.tick(localAt('2026-11-15', '18:00', LONDON).toISOString());
    expect(out.map((m) => m.kind)).toEqual(['weekly_review']);
    expect(payLinks(out)).toBe(1);
    expect(await w.tick(localAt('2026-11-15', '18:01', LONDON).toISOString())).toEqual([]);
    expect(await w.tick(localAt('2026-11-15', '19:30', LONDON).toISOString())).toEqual([]);
    expect(await w.tick(localAt('2026-11-15', '20:30', LONDON).toISOString())).toEqual([]);
    expect(payLinks(w.all())).toBe(1);
  });

  it('real clock, quiet hours: a Sunday review that was missed past its grace window does not send the link at night; the last day still carries it', async () => {
    const w = await world({ real: true, trialEnds: '2026-11-18T12:00:00.000Z' });
    expect(await w.tick(localAt('2026-11-15', '21:40', LONDON).toISOString())).toEqual([]);
    expect(w.state().flags.trialLinkSent).toBeFalsy();
    const last = await w.tick(localAt('2026-11-18', '18:00', LONDON).toISOString());
    expect(last.map((m) => m.kind)).toEqual(['trial']);
    expect(last[0].text).toContain('Your free week ends today');
    expect(payLinks(last)).toBe(1);
  });

  it('a paused user is sent nothing, and a paid one gets no link', async () => {
    const paused = await world({ trialEnds: '2026-11-18T12:00:00.000Z' });
    const s = paused.state();
    s.profile.paused = true;
    paused.store.put(s);
    await paused.goTo('2026-11-16T23:00:00Z');
    expect(payLinks(paused.all())).toBe(0);
    const paid = await world({ trialEnds: '2026-11-18T12:00:00.000Z' });
    const p = paid.state();
    p.profile.paidAt = '2026-11-10T10:00:00.000Z';
    paid.store.put(p);
    await paid.goTo('2026-11-16T23:00:00Z');
    expect(payLinks(paid.all())).toBe(0);
  });
});

describe('trialStepToday: when the link is due', () => {
  const stateFor = async (trialEnds: string, flags: Partial<UserState['flags']> = {}) => {
    const w = await world({ trialEnds });
    const s = w.state();
    Object.assign(s.flags, flags);
    return s;
  };

  it('the first Sunday gives the link only when that day\'s review is going out', async () => {
    const s = await stateFor('2026-11-18T12:00:00.000Z');
    expect(trialStepToday(s, '2026-11-15', { review: true })).toBe('link');
    expect(trialStepToday(s, '2026-11-15')).toBeNull();
    expect(trialStepToday(s, '2026-11-15', { review: false })).toBeNull();
  });

  it('it is the first Sunday only: a link already sent is never due again, and a second Sunday inside the window does not exist', async () => {
    const sent = await stateFor('2026-11-18T12:00:00.000Z', { trialLinkSent: true });
    expect(trialStepToday(sent, '2026-11-15', { review: true })).toBeNull();
    expect(trialStepToday(sent, '2026-11-18')).toBeNull();
    const s = await stateFor('2026-11-25T12:00:00.000Z'); // ends Wed 25 Nov: Sunday 22 Nov is the one, 15 Nov is outside the 7 days
    expect(trialStepToday(s, '2026-11-15', { review: true })).toBeNull();
    expect(trialStepToday(s, '2026-11-22', { review: true })).toBe('link');
  });

  it('with no review that Sunday the last day carries the link, as before', async () => {
    const s = await stateFor('2026-11-18T12:00:00.000Z');
    expect(trialStepToday(s, '2026-11-17')).toBe('notice');
    expect(trialStepToday(s, '2026-11-18')).toBe('link');
  });

  it('trust rule: a number that has not texted Stash first on its app gets no early link (it would never be delivered); the last day is unchanged', async () => {
    const untrusted = await stateFor('2026-11-18T12:00:00.000Z', { sendToWhatsApp: true, channel: 'whatsapp' });
    expect(trialStepToday(untrusted, '2026-11-15', { review: true })).toBeNull();
    expect(trialStepToday(untrusted, '2026-11-18')).toBe('link');
    const trusted = await stateFor('2026-11-18T12:00:00.000Z', { sendToWhatsApp: true, channel: 'whatsapp', lastInboundAt: '2026-11-10T10:00:00.000Z' });
    expect(trialStepToday(trusted, '2026-11-15', { review: true })).toBe('link');
    const im = await stateFor('2026-11-18T12:00:00.000Z', { sendToIMessage: true, channel: 'imessage' });
    expect(trialStepToday(im, '2026-11-15', { review: true })).toBeNull();
    const imTrusted = await stateFor('2026-11-18T12:00:00.000Z', { sendToIMessage: true, channel: 'imessage', lastIMessageAt: '2026-11-10T10:00:00.000Z' });
    expect(trialStepToday(imTrusted, '2026-11-15', { review: true })).toBe('link');
  });

  it('no price (Nigeria, nothing set): never a link, only the day-before notice', async () => {
    unpriced();
    const w = await world({ phone: LAGOS_PHONE, trialEnds: '2026-11-18T12:00:00.000Z' });
    const s = w.state();
    expect(trialStepToday(s, '2026-11-15', { review: true })).toBeNull();
    expect(trialStepToday(s, '2026-11-17')).toBe('notice');
    expect(trialStepToday(s, '2026-11-18')).toBeNull();
    expect(trialStepToday(s, '2026-11-19')).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 5. A price set AFTER an unpriced trial's end passed: never end access before a payable link has gone
// ---------------------------------------------------------------------------

describe('a price set after the unpriced trial would have ended', () => {
  beforeEach(unpriced);
  /** Signed up Wed 11 Nov 09:00 Lagos (08:00Z), trial end Wed 18 Nov; the real clock ticks through to `until`, no price set. */
  async function unpricedWorld(until: string) {
    const w = await world({ phone: LAGOS_PHONE, real: true, startIso: '2026-11-11T08:00:00Z', trialEnds: '2026-11-18T08:00:00.000Z' });
    const stops: number[] = [];
    for (let d = '2026-11-11'; d <= until.slice(0, 10); d = nextDay(d)) {
      for (const hhmm of ['08:00', '13:00', '18:00', '20:30', '21:40']) stops.push(localAt(d, hhmm, LAGOS).getTime() + 30_000);
    }
    for (const t of stops.filter((x) => x > new Date('2026-11-11T08:00:00Z').getTime() && x < new Date(until).getTime())) await w.tick(new Date(t).toISOString());
    return w;
  }
  const lagos = (d: string, hhmm: string) => localAt(d, hhmm, LAGOS).toISOString();

  it('no price through the end (updates carry on, no link); then the price is set at 10:00 on 20 Nov: the link goes that evening, updates continue until a day after it', async () => {
    const w = await unpricedWorld(lagos('2026-11-20', '10:00'));
    expect(payLinks(w.all())).toBe(0);
    expect(updatesStopped(w.state().profile, new Date(lagos('2026-11-20', '10:00')))).toBe(false);
    process.env.PRICE_NG_MONTHLY = '300000';
    expect(await w.tick(lagos('2026-11-20', '10:01'))).toEqual([]); // nothing in the morning; not stopped
    expect(updatesStopped(w.state().profile, new Date(lagos('2026-11-20', '10:01')))).toBe(false);
    const out = await w.tick(lagos('2026-11-20', '18:00'));
    expect(out.map((m) => m.kind)).toEqual(['trial']);
    expect(out[0].text).toContain('₦3,000 a month');
    expect(payLinks(out)).toBe(1);
    expect(w.day('2026-11-20')).toHaveLength(1); // the day's one message
    // The grace: still not stopped the next day (the follow-up goes), stopped only after that.
    expect(updatesStopped(w.state().profile, new Date(lagos('2026-11-21', '12:00')))).toBe(false);
    const next = await w.tick(lagos('2026-11-21', '18:00'));
    expect(next.map((m) => m.kind)).toEqual(['trial']);
    expect(next[0].text).toContain('did the payment go through OK?');
    expect(updatesStopped(w.state().profile, new Date(lagos('2026-11-22', '12:00')))).toBe(true);
    expect(payLinks(w.all().filter((m) => !m.text.includes('did the payment go through')))).toBe(1);
  });

  it('the same when the price is set much later (25 Nov)', async () => {
    const w = await unpricedWorld(lagos('2026-11-25', '10:00'));
    process.env.PRICE_NG_MONTHLY = '300000';
    await w.tick(lagos('2026-11-25', '10:01'));
    expect(updatesStopped(w.state().profile, new Date(lagos('2026-11-25', '10:02')))).toBe(false);
    const out = await w.tick(lagos('2026-11-25', '18:00'));
    expect(out.map((m) => m.kind)).toEqual(['trial']);
    expect(payLinks(out)).toBe(1);
  });

  it('set at 22:00 on 19 Nov (quiet hours): nothing at night; the link goes the next evening, as the day\'s one message, before updates stop', async () => {
    const w = await unpricedWorld(lagos('2026-11-19', '22:00'));
    process.env.PRICE_NG_MONTHLY = '300000';
    expect(await w.tick(lagos('2026-11-19', '22:00'))).toEqual([]);
    expect(updatesStopped(w.state().profile, new Date(lagos('2026-11-19', '22:01')))).toBe(false);
    expect(await w.tick(lagos('2026-11-20', '08:00'))).toEqual([]);
    expect(updatesStopped(w.state().profile, new Date(lagos('2026-11-20', '12:00')))).toBe(false);
    const evening = await w.tick(lagos('2026-11-20', '18:00'));
    expect(payLinks(evening)).toBe(1);
    expect(w.day('2026-11-20')).toHaveLength(1);
  });

  it('set at 19:30, after the evening slot: the link goes with the 20:30 slot as the day\'s one message', async () => {
    const w = await unpricedWorld(lagos('2026-11-20', '19:00'));
    process.env.PRICE_NG_MONTHLY = '300000';
    expect(await w.tick(lagos('2026-11-20', '19:30'))).toEqual([]);
    expect(updatesStopped(w.state().profile, new Date(lagos('2026-11-20', '19:31')))).toBe(false);
    const out = await w.tick(lagos('2026-11-20', '20:30'));
    expect(out.map((m) => m.kind)).toEqual(['trial']);
    expect(payLinks(out)).toBe(1);
    expect(w.day('2026-11-20')).toHaveLength(1);
  });

  it('a price set while the trial is still running changes nothing: the normal schedule (and a restarted end is not made twice)', async () => {
    const w = await unpricedWorld(lagos('2026-11-14', '10:00'));
    const end = w.state().profile.trialEndsAt;
    process.env.PRICE_NG_MONTHLY = '300000';
    await w.tick(lagos('2026-11-14', '10:01'));
    expect(w.state().profile.trialEndsAt).toBe(end);
    expect(w.state().flags.trialUnpriced).toBe(false);
    const sun = await w.tick(lagos('2026-11-15', '18:00')); // the first Sunday: the link with the review
    expect(sun.map((m) => m.kind)).toEqual(['weekly_review']);
    expect(payLinks(sun)).toBe(1);
  });

  it('a user who had a price all along is never restarted: an ended GB trial stays ended', async () => {
    const w = await world({ real: true, trialEnds: '2026-11-10T12:00:00.000Z', startIso: '2026-11-11T09:00:00Z' });
    const s = w.state();
    s.flags.trialLinkSent = true;
    s.flags.trialFollowUpSent = true;
    w.store.put(s);
    await w.tick('2026-11-20T10:00:00Z');
    expect(w.state().profile.trialEndsAt).toBe('2026-11-10T12:00:00.000Z');
    expect(updatesStopped(w.state().profile, new Date('2026-11-20T10:00:00Z'))).toBe(true);
  });
});
