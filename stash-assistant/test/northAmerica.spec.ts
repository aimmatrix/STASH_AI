// NORTH_AMERICA_BANKS_ENABLED (owner request, 17 Nov 2026): Canadian and US banks through Plaid. Off, everything is exactly as before
// (the UK and Nigeria only, the server refuses CA and US, Plaid refuses them); on, a +1 number is asked which country, Plaid links the
// bank in that country's dollars, money shows as "$", the price is $8.99 CAD / $6.99 USD a month, and what only works in the UK or Nigeria
// (send money, pay-back details, basket prices) says so in one line. Plaid is a fake fetch here: nothing reaches the network.
import { readFileSync } from 'node:fs';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fastify from 'fastify';
import formbody from '@fastify/formbody';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { completeLink } from '../src/brain/linking';
import { handleInbound } from '../src/brain/router';
import { trialStepToday } from '../src/brain/trial';
import { payeeAsk } from '../src/brain/payeeTurn';
import { queueBasketQuestion } from '../src/brain/basketAsk';
import { createProviders, providerForCountry } from '../src/bank';
import { createPlaid, plaidConfig } from '../src/bank/plaid';
import { COUNTRY_LIST, countryFromPhone, countryList, JOIN_UK_ONLY_LINE, parseCountryReply } from '../src/bank/countries';
import { bankCountryOf, marketCurrency } from '../src/bank/markets';
import { isSupportedMarket } from '../src/search/offers';
import { LinkError } from '../src/bank/types';
import { createVault, KEY_ENV } from '../src/bank/vault';
import { priceFor, priceForUser } from '../src/billing/price';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { buildServer, signupPhone, type AppHandlers } from '../src/server/routes';
import { foreignMoney, formatMoney, moneyMentions, parseMoney, threshold, withCurrency } from '../src/money';
import { currencyMismatch } from '../src/copy/afford';
import * as lc from '../src/copy/linking';
import * as payeeCopy from '../src/copy/payee';
import * as sendCopy from '../src/copy/sendMoney';
import type { Deps, Snapshot, UserState, UserView } from '../src/types';
import { ADMIN_ENV, asAdmin } from './support/admin';
import { TEST_KEY } from './support/fakeBank';

const fx = (name: string): Record<string, unknown> => JSON.parse(readFileSync(new URL(`./fixtures/plaid/${name}.json`, import.meta.url), 'utf8'));
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const KEYS = { PLAID_CLIENT_ID: 'plaid-client-0001', PLAID_SECRET: 'plaid-secret-zzzz-0002' };
const LINK_TOKEN = String(fx('link_token_create').link_token);
const TORONTO = '+14165550123';
const ON = { NORTH_AMERICA_BANKS_ENABLED: '1' };

/** The recorded balances with every account in `currency` (a Canadian or US sandbox bank). */
function balancesIn(currency: string, firstIn = currency): Record<string, unknown> {
  const b = fx('accounts_balance_get') as { accounts: { balances: Record<string, unknown> }[] };
  return {
    ...b,
    accounts: b.accounts.map((a, i) => ({ ...a, balances: { ...a.balances, iso_currency_code: i === 0 ? firstIn : currency } })),
  };
}

/** Plaid's sandbox as fixtures; `balances` replaces the balance answer. Every call is recorded. */
function fakePlaid(balances: Record<string, unknown> = balancesIn('CAD')) {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.host !== 'sandbox.plaid.com') throw new Error(`not Plaid: ${url.host}`);
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    calls.push({ path: url.pathname, body });
    switch (url.pathname) {
      case '/link/token/create': return ok(fx('link_token_create'));
      case '/link/token/get': return ok(fx('link_token_get'));
      case '/item/public_token/exchange': return ok(fx('item_public_token_exchange'));
      case '/accounts/balance/get': return ok(balances);
      case '/accounts/get': return ok(fx('accounts_get'));
      case '/auth/get': return ok(fx('auth_get'));
      case '/transactions/sync': return ok(fx(body.cursor ? 'transactions_sync_page2' : 'transactions_sync_page1'));
      case '/item/remove': return ok(fx('item_remove'));
      default: return new Response('{}', { status: 404 });
    }
  }) as typeof fetch;
  return { f, calls, paths: () => calls.map((c) => c.path) };
}

const START = { token: 't', callbackUrl: 'https://stash.test/link/t/back', userId: 'u_1', name: 'Sam' };

function world(env: Record<string, string> = {}) {
  const store = createStore();
  const clock = createClock('2026-11-14T15:00:00Z');
  const plaid = fakePlaid();
  const deps: Deps = {
    store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test',
    bank: { providers: createProviders({ ...KEYS, ...env }, plaid.f, () => clock.now()), vault: createVault({ [KEY_ENV]: TEST_KEY }) },
  };
  return { store, clock, deps, plaid };
}

const lastText = (s: UserState) => s.outbox[s.outbox.length - 1]?.text ?? '';

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

// ---------------------------------------------------------------------------
describe('switch off: exactly as before', () => {
  it('the country question is the two-option text, byte for byte, and Canada / the US are not read as a country', () => {
    expect(lc.askCountry({})).toBe('Which country do you bank in?\n1 The UK\n2 Nigeria');
    expect(lc.askCountry()).toBe('Which country do you bank in?\n1 The UK\n2 Nigeria');
    expect(countryList({})).toEqual(COUNTRY_LIST);
    for (const t of ['Canada', '3', 'the US', 'usa', '4']) expect(parseCountryReply(t, {}), t).toBeUndefined();
    expect(parseCountryReply('Nigeria', {})).toBe('NG');
    for (const v of ['0', 'true', '', ' 1']) expect(lc.askCountry({ NORTH_AMERICA_BANKS_ENABLED: v })).toBe('Which country do you bank in?\n1 The UK\n2 Nigeria');
  });

  // Production readiness (R7-10): "Canada" with the switch off is told once that only the UK and Nigeria work for now, then asked again.
  it('a +1 number decides nothing and is asked the two-option question; "Canada" is told once, then asked again', async () => {
    expect(countryFromPhone(TORONTO)).toBeUndefined();
    const w = world();
    const { userId } = await onboardUser(w.deps, { name: 'Sam', phone: TORONTO, personaId: 'bank', consent: true, email: 'sam@example.com' });
    const s = w.store.require(userId);
    expect(s.onboarding!.step).toBe('country');
    expect(lastText(s)).toBe('Which country do you bank in?\n1 The UK\n2 Nigeria');
    await handleInbound(w.deps, { userId, text: 'Canada', channel: 'simulator' });
    const after = w.store.require(userId);
    expect(after.onboarding!.step).toBe('country');
    expect(after.profile.country).toBeUndefined();
    expect(lastText(after)).toBe(lc.countryNotYet());
    await handleInbound(w.deps, { userId, text: 'Canada', channel: 'simulator' });
    expect(lastText(w.store.require(userId))).toBe('Which country do you bank in?\n1 The UK\n2 Nigeria');
  });

  it('Plaid refuses a Canadian or US link before any request', async () => {
    for (const country of ['CA', 'US'] as const) {
      const plaid = fakePlaid();
      await expect(createPlaid(plaidConfig(KEYS), plaid.f).start({ ...START, country })).rejects.toBeInstanceOf(LinkError);
      expect(plaid.calls).toEqual([]);
    }
  });

  it('a UK Plaid link asks for GB and keeps the meta it always had, with the switch on too', async () => {
    for (const env of [{}, ON] as Record<string, string>[]) {
      for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
      const plaid = fakePlaid();
      const got = await createPlaid(plaidConfig(KEYS), plaid.f).start({ ...START, country: 'GB' });
      expect(got.meta).toEqual({ link_token: LINK_TOKEN });
      expect(plaid.calls[0].body).toMatchObject({ language: 'en', country_codes: ['GB'] });
      vi.unstubAllEnvs();
    }
  });
});

// ---------------------------------------------------------------------------
describe('the public sign-up', () => {
  const webDir = mkdtempSync(join(tmpdir(), 'stash-na-'));
  writeFileSync(join(webDir, 'waitlist.html'), '<h1>waitlist</h1>');
  afterAll(() => rmSync(webDir, { recursive: true, force: true }));

  async function boot(env: Record<string, string>) {
    const store = createStore();
    const clock = createClock('2026-11-11T12:00:00.000Z');
    const made: string[] = [];
    const no = () => { throw new Error('not used here'); };
    const handlers: AppHandlers = {
      onboard: async (i) => { made.push(i.phone); return { userId: 'u_x' } as never; },
      inbound: async () => no(), view: () => ({}) as UserView,
      scenario: async () => no(), setClock: async () => no(), advanceClock: async () => no(), reset: async () => no(),
      setWhatsApp: () => no(), setIMessage: () => no(),
    };
    const full = {
      PUBLIC_BASE_URL: 'https://stash.example.test', SIGNUP_ALLOWED_ORIGINS: 'https://stashai.example',
      ALLOWED_WHATSAPP_NUMBERS: '*', ...env,
    };
    const app = await buildServer({ store, clock, handlers, env: full, webDir });
    return { app, made };
  }
  const form = (over: Record<string, unknown> = {}) => ({
    name: 'Sam', phone: '(416) 555-0123', email: 'sam@example.com', app: 'whatsapp', country: 'CA', consent: true, ...over,
  });
  const post = (app: Awaited<ReturnType<typeof boot>>['app'], payload: object) => app.inject({
    method: 'POST', url: '/api/signup', remoteAddress: '203.0.113.9', headers: { 'content-type': 'application/json' }, payload,
  });

  it('off: the server refuses CA and US like any other country it does not serve', async () => {
    const { app, made } = await boot({});
    for (const country of ['CA', 'US', 'FR']) {
      const r = await post(app, form({ country }));
      expect(r.statusCode, country).toBe(400);
      expect(r.json().error).toBe('Choose the country you bank in.');
    }
    expect(made).toEqual([]);
  });

  it('on: the sign-up is still UK only (24 Nov 2026), and a national number becomes +1', async () => {
    const { app, made } = await boot(ON);
    for (const over of [{}, { country: 'US', phone: '1 201 555 0123', email: 'b@example.com' }, { country: 'GB', phone: '+1 201 555 0123' }]) {
      const r = await post(app, form(over));
      expect(r.statusCode).toBe(400);
      expect(r.json().error).toBe(JOIN_UK_ONLY_LINE);
    }
    expect((await post(app, form({ country: 'GB', phone: '07700 900123', email: 'c@example.com' }))).statusCode).toBe(200);
    await new Promise((r) => setTimeout(r, 0));
    expect(made.filter((phone) => !phone.startsWith('+44'))).toEqual([]); // nobody outside the UK is ever made an account
    expect(signupPhone('(416) 555-0123', 'CA')).toBe('+14165550123');
    expect(signupPhone('1-201-555-0123', 'US')).toBe('+12015550123');
    expect(signupPhone('07700 900123', 'GB')).toBe('+447700900123');
  });
});

// ---------------------------------------------------------------------------
describe('switch on: a Canadian links through Plaid and sees dollars', () => {
  it('the country question lists all four; a +1 sign-up is asked, and "Canada" gives a Canadian bank link', async () => {
    vi.stubEnv('NORTH_AMERICA_BANKS_ENABLED', '1');
    expect(lc.askCountry()).toBe('Which country do you bank in?\n1 The UK\n2 Nigeria\n3 Canada\n4 The US');
    expect(parseCountryReply('3')).toBe('CA');
    expect(parseCountryReply("I'm in the US")).toBe('US');
    expect(parseCountryReply('usa')).toBe('US');
    expect(countryFromPhone(TORONTO)).toBeUndefined();

    const w = world(ON);
    expect(providerForCountry(w.deps.bank!.providers, 'CA', ON).id).toBe('plaid');
    const { userId } = await onboardUser(w.deps, { name: 'Sam', phone: TORONTO, personaId: 'bank', consent: true, email: 'sam@example.com' });
    expect(lastText(w.store.require(userId))).toBe(lc.askCountry());
    await handleInbound(w.deps, { userId, text: 'Canada', channel: 'simulator' });
    const s = w.store.require(userId);
    expect(s.onboarding!.step).toBe('link');
    expect(s.profile.country).toBe('CA');
    expect(s.profile.currency).toBe('CAD');
    expect(lastText(s)).toContain('/link/');
  });

  it('Plaid is asked for CA in English, and the country rides in meta', async () => {
    vi.stubEnv('NORTH_AMERICA_BANKS_ENABLED', '1');
    const plaid = fakePlaid();
    const got = await createPlaid(plaidConfig(KEYS), plaid.f).start({ ...START, country: 'CA' });
    expect(got.meta).toEqual({ link_token: LINK_TOKEN, country: 'CA' });
    expect(plaid.calls[0].path).toBe('/link/token/create');
    expect(plaid.calls[0].body).toMatchObject({ language: 'en', country_codes: ['CA'] });
    const us = fakePlaid();
    await createPlaid(plaidConfig(KEYS), us.f).start({ ...START, country: 'US' });
    expect(us.calls[0].body).toMatchObject({ country_codes: ['US'] });
  });

  it('a CAD sandbox link finishes in CAD, and the budget and digest show "$" figures', async () => {
    vi.stubEnv('NORTH_AMERICA_BANKS_ENABLED', '1');
    const w = world(ON);
    const { userId } = await onboardUser(w.deps, { name: 'Sam', phone: TORONTO, personaId: 'bank', consent: true, email: 'sam@example.com' });
    await handleInbound(w.deps, { userId, text: 'Canada', channel: 'simulator' });
    const linked = await w.deps.bank!.providers.plaid.finish({ token: 't', callbackUrl: 'x', query: {}, meta: { link_token: LINK_TOKEN, country: 'CA' } });
    expect(linked.currency).toBe('CAD');
    expect(linked.accounts.every((a) => a.currency === 'CAD')).toBe(true);
    const before = w.store.require(userId).outbox.length;
    await completeLink(w.deps, w.store.require(userId), linked);
    const s = w.store.require(userId);
    expect(s.profile.currency).toBe('CAD');
    const sent = s.outbox.slice(before).map((m) => m.text).join('\n');
    expect(sent).toMatch(/\$\d/);
    expect(sent).not.toMatch(/[£₦]/);

    // The home-country assumption: their bank points to Canada, so search runs in Canada, in CAD.
    expect(bankCountryOf(s)).toBe('CA');
    expect(marketCurrency(bankCountryOf(s))).toBe('CAD');
    expect(isSupportedMarket('CA', 'CAD', true)).toBe(true);
  });

  it('a USD account on a Canadian link is refused, and the new Item is removed', async () => {
    vi.stubEnv('NORTH_AMERICA_BANKS_ENABLED', '1');
    const plaid = fakePlaid(balancesIn('CAD', 'USD'));
    const p = createPlaid(plaidConfig(KEYS), plaid.f);
    await expect(p.finish({ token: 't', callbackUrl: 'x', query: {}, meta: { link_token: LINK_TOKEN, country: 'CA' } }))
      .rejects.toThrow("That's a USD account. For now I can only work with accounts in Canadian dollars.");
    expect(plaid.paths()).toContain('/item/remove');
  });

  it('CAD and USD thresholds and "$" formatting', () => {
    expect(threshold('bill_exact_below', 'CAD')).toBe(3500);
    expect(threshold('bill_exact_below', 'USD')).toBe(2500);
    expect(threshold('amount_cap', 'CAD')).toBe(175_000_000);
    expect(threshold('round_step', 'USD')).toBe(100);
    withCurrency('CAD', () => {
      expect(formatMoney(2050)).toBe('$21');
      expect(formatMoney(450)).toBe('$4.50');
      expect(parseMoney('$20 coffee')).toBe(2000);
      expect(parseMoney('15 bucks lunch')).toBe(1500);
      expect(moneyMentions('C$20')[0].currency).toBe('CAD');
      expect(foreignMoney('$20')).toBeNull();
      expect(foreignMoney('US$20')?.currency).toBe('USD');
      expect(foreignMoney('£20')?.currency).toBe('GBP');
    });
    withCurrency('USD', () => {
      expect(foreignMoney('$20')).toBeNull();
      expect(foreignMoney('C$20')?.currency).toBe('CAD');
    });
    // A pound person's '$' reads exactly as before: no amount with a sign, no currency line.
    withCurrency('GBP', () => {
      expect(moneyMentions('$20 coffee')).toEqual([]);
      expect(foreignMoney('US$20')).toBeNull();
    });
    expect(currencyMismatch({ typed: 'USD', mine: 'CAD', amount: 2000 })).toBe("Your Stash is in Canadian dollars, so I can't add US$20. Send it in $?");
  });
});

// ---------------------------------------------------------------------------
describe('switch on: what does not work there yet', () => {
  async function canadian(env: Record<string, string> = {}) {
    vi.stubEnv('NORTH_AMERICA_BANKS_ENABLED', '1');
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    const w = world({ ...ON, ...env });
    const { userId } = await onboardUser(w.deps, { name: 'Sam', phone: TORONTO, personaId: 'bank', consent: true, email: 'sam@example.com' });
    await handleInbound(w.deps, { userId, text: 'Canada', channel: 'simulator' });
    const linked = await w.deps.bank!.providers.plaid.finish({ token: 't', callbackUrl: 'x', query: {}, meta: { link_token: LINK_TOKEN, country: 'CA' } });
    await completeLink(w.deps, w.store.require(userId), linked);
    const s = w.store.require(userId);
    s.onboarding!.step = 'done';
    for (const q of s.questions) q.status = 'answered';
    w.store.put(s);
    return { ...w, userId };
  }

  it('priced: $8.99 CAD / $6.99 USD a month, the trial ends with a pay link, the pay page shows the price and checks out in their currency', async () => {
    expect(priceFor('CA')).toMatchObject({ currency: 'CAD', amountMinor: 899, line: '$8.99 a month' });
    expect(priceFor('US')).toMatchObject({ currency: 'USD', amountMinor: 699, line: '$6.99 a month' });
    expect(priceForUser({ phone: TORONTO, country: 'CA' })?.currency).toBe('CAD');
    expect(priceForUser({ phone: '+12015550123', currency: 'USD' })?.currency).toBe('USD');
    const w = await canadian();
    const s = w.store.require(w.userId);
    s.profile.trialEndsAt = '2026-11-18T17:00:00.000Z';
    delete s.profile.paidAt;
    expect(trialStepToday(s, '2026-11-18')).not.toBeNull();

    const app = asAdmin(fastify());
    await app.register(formbody);
    const stripe: string[] = [];
    registerLinkRoutes(app, {
      deps: w.deps, providers: w.deps.bank!.providers, env: { ...ADMIN_ENV, ...ON, STRIPE_SECRET_KEY: 'sk_test_x' }, baseUrl: 'https://stash.test',
      onBackground: () => {}, stripeFetch: (async (_u: RequestInfo | URL, init?: RequestInit) => {
        stripe.push(String(init?.body)); return ok({ id: 'cs_1', url: 'https://checkout.stripe.test/cs_1' });
      }) as typeof fetch,
    });
    const r = await app.inject({ method: 'GET', url: `/pay/${s.profile.payToken}` });
    expect(r.statusCode).toBe(303);
    expect(r.body).not.toContain('coming soon');
    expect(stripe.join('&')).toMatch(/currency[^=]*=cad/i);
    expect(stripe.join('&')).toMatch(/unit_amount[^=]*=899/);
  });

  it('send money: one honest line, nothing set up at Plaid', async () => {
    const w = await canadian({ SEND_MONEY_ENABLED: '1' });
    const before = w.plaid.calls.length;
    await handleInbound(w.deps, { userId: w.userId, text: 'send $20 to Jay', channel: 'simulator' });
    expect(lastText(w.store.require(w.userId))).toBe(sendCopy.notHere('Canadian banks'));
    expect(w.plaid.calls.length).toBe(before);
  });

  it('pay-back details: the split line and "add my bank details" say they are not here yet; no sort code is asked for', async () => {
    const w = await canadian({ SPLIT_ENABLED: '1' });
    const s = w.store.require(w.userId);
    expect(payeeAsk(s, { now: w.clock.now(), asking: false })).toEqual({ text: payeeCopy.NOT_HERE, asks: false });
    await handleInbound(w.deps, { userId: w.userId, text: 'add my bank details', channel: 'simulator' });
    const after = w.store.require(w.userId);
    expect(lastText(after)).toBe(payeeCopy.NOT_HERE);
    expect(after.outbox.some((m) => /sort code/i.test(m.text))).toBe(false);
  });

  it('basket prices: no basket question at all (no UK shop is searched)', async () => {
    const w = await canadian({ BASKETS_ENABLED: '1' });
    const s = w.store.require(w.userId);
    expect(queueBasketQuestion(s, {} as Snapshot, s.txns, w.clock.now(), { env: { BASKETS_ENABLED: '1' } })).toBeNull();
  });
});
