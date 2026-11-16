// Run 8 task 18.3: Plaid as the UK bank provider, only with BANK_PROVIDER_GB=plaid. There are no Plaid keys, so every Plaid answer
// here is a recorded-shape fixture (test/fixtures/plaid, written from the example responses in Plaid's docs) served by a fake fetch.
// Nothing reaches the network (test/setup.ts makes the global fetch throw).
import { readFileSync } from 'node:fs';
import fastify, { type FastifyInstance } from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { completeLink } from '../src/brain/linking';
import { handleInbound } from '../src/brain/router';
import { bankRequiredTick, bankStanding } from '../src/brain/bankRequired';
import { createProviders, providerForCountry } from '../src/bank';
import { createPlaid, mapPlaidTxn, plaidConfig, plaidDay, plaidFailure, type PlaidTxn } from '../src/bank/plaid';
import { mergeFetched, syncBank } from '../src/bank/sync';
import { ConsentError, LinkError, SyncError, type LinkedBank, type SyncInput } from '../src/bank/types';
import { createVault, KEY_ENV } from '../src/bank/vault';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import type { Deps } from '../src/types';
import { ADMIN_ENV, asAdmin } from './support/admin';
import { TEST_KEY } from './support/fakeBank';

const fx = (name: string): Record<string, unknown> => JSON.parse(readFileSync(new URL(`./fixtures/plaid/${name}.json`, import.meta.url), 'utf8'));
const ok = (name: string) => new Response(JSON.stringify(fx(name)), { status: 200 });
const fail = (name: string, status = 400) => new Response(JSON.stringify(fx(name)), { status });

const KEYS = { PLAID_CLIENT_ID: 'plaid-client-0001', PLAID_SECRET: 'plaid-secret-zzzz-0002' };
const TL = { TRUELAYER_CLIENT_ID: 'sandbox-x', TRUELAYER_CLIENT_SECRET: 's', TRUELAYER_REDIRECT_URI: 'http://localhost:3000/callback' };
const ACCESS = String(fx('item_public_token_exchange').access_token);
const PUBLIC = 'public-sandbox-44ba202e-bf6b-45c6-a5ba-d526765626a9';
const LINK_TOKEN = String(fx('link_token_create').link_token);
const ACCOUNT_NO = '80000000';
const SORT_CODE = '040004';
const CURRENT = 'acc_current_0000000000000000001';
const CARD = 'acc_card_00000000000000000003';
const SAVINGS = 'acc_savings_0000000000000000002';

type Call = { path: string; body: Record<string, unknown>; headers: Record<string, string> };
type Handler = (body: Record<string, unknown>, n: number) => Response | Promise<Response>;

/** Plaid's sandbox as fixtures. `over` replaces one path's answer; every call is recorded. */
function fakePlaid(over: Record<string, Handler> = {}) {
  const calls: Call[] = [];
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.host !== 'sandbox.plaid.com') throw new Error(`not Plaid: ${url.host}`);
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    calls.push({ path: url.pathname, body, headers: init?.headers as Record<string, string> });
    const n = calls.filter((c) => c.path === url.pathname).length;
    if (over[url.pathname]) return over[url.pathname](body, n);
    switch (url.pathname) {
      case '/link/token/create': return ok('link_token_create');
      case '/link/token/get': return ok('link_token_get');
      case '/item/public_token/exchange': return ok('item_public_token_exchange');
      case '/accounts/balance/get': return ok('accounts_balance_get');
      case '/accounts/get': return ok('accounts_get');
      case '/auth/get': return ok('auth_get');
      case '/transactions/sync': return ok(body.cursor ? 'transactions_sync_page2' : 'transactions_sync_page1');
      case '/item/remove': return ok('item_remove');
      default: return new Response('{}', { status: 404 });
    }
  }) as typeof fetch;
  return { f, calls, paths: () => calls.map((c) => c.path) };
}

const finishArgs = { token: 't', callbackUrl: 'https://stash.test/link/t/back', query: {}, meta: { link_token: LINK_TOKEN } };
const noSleep = async () => {};

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

// ---------------------------------------------------------------------------
describe('choosing the provider: BANK_PROVIDER_GB unset or not plaid is today (TrueLayer)', () => {
  it('only BANK_PROVIDER_GB=plaid picks Plaid for the UK; Nigeria stays Mono', () => {
    for (const v of [undefined, '', 'truelayer', 'TrueLayer', ' truelayer ', 'plaidd', 'yes', '1']) {
      const env = { ...TL, ...KEYS, BANK_PROVIDER_GB: v };
      expect(providerForCountry(createProviders(env), 'GB', env).id, String(v)).toBe('truelayer');
    }
    const env = { ...TL, ...KEYS, BANK_PROVIDER_GB: 'plaid' };
    expect(providerForCountry(createProviders(env), 'GB', env).id).toBe('plaid');
    expect(providerForCountry(createProviders(env), 'NG', env).id).toBe('mono');
  });

  it('Plaid is "not set up" without both keys, and PLAID_ENV picks sandbox unless it says production', () => {
    expect(createProviders({}).plaid.configured).toBe(false);
    expect(createProviders({ PLAID_CLIENT_ID: 'x' }).plaid.configured).toBe(false);
    expect(createProviders(KEYS).plaid.configured).toBe(true);
    expect(plaidConfig({ ...KEYS })!.production).toBe(false);
    expect(plaidConfig({ ...KEYS, PLAID_ENV: 'sandbox' })!.production).toBe(false);
    expect(plaidConfig({ ...KEYS, PLAID_ENV: 'production' })!.production).toBe(true);
  });

  async function linkPage(env: Record<string, string | undefined>, f: typeof fetch) {
    const store = createStore();
    const clock = createClock('2026-11-14T09:00:00Z');
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test' };
    const app: FastifyInstance = asAdmin(fastify());
    await app.register(formbody);
    const full = { ...ADMIN_ENV, ...env };
    registerLinkRoutes(app, { deps, providers: createProviders(full, f, () => clock.now()), env: full, baseUrl: 'https://stash.test' });
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' });
    const token = store.require(userId).onboarding!.linkToken;
    const r = await app.inject({ method: 'GET', url: `/link/${token}` });
    const strip = (s: string) => s.split(token).join('TOKEN');
    return { status: r.statusCode, location: strip(String(r.headers.location ?? '')), body: strip(r.body), meta: store.require(userId).onboarding!.linkMeta };
  }

  it('the UK link page is byte-identical to today with BANK_PROVIDER_GB unset, truelayer or anything else, Plaid keys or not', async () => {
    const plaid = fakePlaid();
    const today = await linkPage({ ...TL }, plaid.f);
    expect(today.status).toBe(302);
    expect(today.location).toContain('truelayer');
    for (const v of [undefined, 'truelayer', 'foo', '']) {
      const got = await linkPage({ ...TL, ...KEYS, BANK_PROVIDER_GB: v }, plaid.f);
      expect(got, String(v)).toEqual(today);
    }
    // Without TrueLayer keys it is today's "not switched on yet", with or without Plaid keys.
    const off = await linkPage({}, plaid.f);
    expect(off.status).toBe(503);
    expect(await linkPage({ ...KEYS }, plaid.f)).toEqual(off);
    expect(plaid.calls).toHaveLength(0);
  });

  it('BANK_PROVIDER_GB=plaid without keys: the same "not switched on yet" page as before Plaid was built', async () => {
    const plaid = fakePlaid();
    const got = await linkPage({ ...TL, BANK_PROVIDER_GB: 'plaid' }, plaid.f);
    expect(got.status).toBe(503);
    expect(got.body).toContain('Not switched on yet');
    expect(plaid.calls).toHaveLength(0);
  });

  it('BANK_PROVIDER_GB=plaid with keys: the person is sent to Plaid\'s hosted Link, and its link_token is kept for the way back', async () => {
    const plaid = fakePlaid();
    const got = await linkPage({ ...TL, ...KEYS, BANK_PROVIDER_GB: 'plaid' }, plaid.f);
    expect(got.status).toBe(302);
    expect(got.location).toBe(fx('link_token_create').hosted_link_url);
    expect(got.meta).toEqual({ link_token: LINK_TOKEN });
  });
});

// ---------------------------------------------------------------------------
describe('start: hosted Link for a UK bank', () => {
  it('asks for GB, transactions (365 days) and Auth where supported, with the way back, and sends nothing personal', async () => {
    // Security run S1.4: Auth (the sort code and number) is asked for only with SPLIT_ENABLED=1; the splits-off body is pinned in
    // test/readOnlyBank.spec.ts. Every assertion below is unchanged.
    vi.stubEnv('SPLIT_ENABLED', '1');
    const plaid = fakePlaid();
    const p = createPlaid(plaidConfig(KEYS), plaid.f);
    const got = await p.start({ token: 'tok', callbackUrl: 'https://stash.test/link/tok/back', userId: 'u_123', name: 'Sam Smith', email: 'sam@example.com', country: 'GB' });
    expect(got).toEqual({ url: fx('link_token_create').hosted_link_url, meta: { link_token: LINK_TOKEN } });
    const call = plaid.calls[0];
    expect(call.path).toBe('/link/token/create');
    expect(call.body).toMatchObject({
      client_name: 'Stash', language: 'en', country_codes: ['GB'], products: ['transactions'], required_if_supported_products: ['auth'],
      transactions: { days_requested: 365 }, hosted_link: { completion_redirect_uri: 'https://stash.test/link/tok/back' },
    });
    expect(call.headers).toMatchObject({ 'PLAID-CLIENT-ID': KEYS.PLAID_CLIENT_ID, 'PLAID-SECRET': KEYS.PLAID_SECRET });
    const sent = JSON.stringify(call.body);
    for (const s of ['Sam', 'sam@example.com', 'u_123', KEYS.PLAID_SECRET]) expect(sent).not.toContain(s);
    expect((call.body.user as { client_user_id: string }).client_user_id).toMatch(/^[0-9a-f]{32}$/);
  });

  it('a country other than the UK, missing keys, or no hosted link URL is a plain LinkError', async () => {
    const plaid = fakePlaid({ '/link/token/create': () => new Response(JSON.stringify({ link_token: 'x' })) });
    const start = { token: 't', callbackUrl: 'c', userId: 'u', name: 'n', country: 'GB' as const };
    await expect(createPlaid(plaidConfig(KEYS), fakePlaid().f).start({ ...start, country: 'NG' })).rejects.toBeInstanceOf(LinkError);
    await expect(createPlaid(null, fakePlaid().f).start(start)).rejects.toBeInstanceOf(LinkError);
    await expect(createPlaid(plaidConfig(KEYS), plaid.f).start(start)).rejects.toThrow("Plaid didn't give me a link");
  });
});

// ---------------------------------------------------------------------------
describe('finish: public token -> access token, accounts, sort code, consent end, history', () => {
  it('maps the recorded answers into a LinkedBank', async () => {
    // Security run S1.4: Auth (the sort code and number) is asked for only with SPLIT_ENABLED=1; the splits-off body is pinned in
    // test/readOnlyBank.spec.ts. Every assertion below is unchanged.
    vi.stubEnv('SPLIT_ENABLED', '1');
    const plaid = fakePlaid();
    const linked = await createPlaid(plaidConfig(KEYS), plaid.f).finish(finishArgs);
    expect(plaid.paths()).toEqual(['/link/token/get', '/item/public_token/exchange', '/accounts/balance/get', '/auth/get', '/transactions/sync', '/transactions/sync']);
    expect(plaid.calls[1].body).toEqual({ public_token: PUBLIC });
    expect(linked.provider).toBe('plaid');
    expect(linked.institution).toBe('Monzo');
    expect(linked.currency).toBe('GBP');
    expect(linked.credential).toBe(ACCESS);
    expect(linked.consentExpiresAt).toBe('2027-02-12T09:04:05.000Z');
    expect(linked.accounts).toEqual([
      { id: CURRENT, name: 'Current Account', type: 'TRANSACTION', currency: 'GBP', balance: 121017, used: true, own: { sortCode: SORT_CODE, accountNumber: ACCOUNT_NO } },
      { id: SAVINGS, name: 'Rainy Day Pot', type: 'SAVINGS', currency: 'GBP', balance: 500000, used: false },
      // A card's positive balance is owed: money the person owes.
      { id: CARD, name: 'Credit Card', type: 'CREDIT_CARD', currency: 'GBP', balance: -40950, used: true, issuer: 'Monzo' },
    ]);
    // The savings account's rows are not spending; everything else is there once, signs flipped.
    const byId = Object.fromEntries(linked.txns.map((t) => [t.id, t]));
    expect(Object.keys(byId).sort()).toEqual(['plaid_txn_card_amazon_0005', 'plaid_txn_octopus_0004', 'plaid_txn_old_0007', 'plaid_txn_pret_pending_0003', 'plaid_txn_salary_0002', 'plaid_txn_tesco_0001']);
    expect(byId.plaid_txn_tesco_0001).toMatchObject({ amount: -1234, type: 'card', date: '2026-11-10', counterparty: 'Tesco', account: CURRENT });
    expect(byId.plaid_txn_salary_0002).toMatchObject({ amount: 150000, type: 'bacs', date: '2026-11-07' });
    expect(byId.plaid_txn_octopus_0004).toMatchObject({ amount: -4599, type: 'direct_debit' });
    expect(byId.plaid_txn_card_amazon_0005).toMatchObject({ amount: -2500, type: 'card', onCard: true, cardName: 'Credit Card Monzo', date: '2026-11-08' });
    expect(byId.plaid_txn_pret_pending_0003).toMatchObject({ amount: -450, pending: true, ref: 'txn_pret_pending_0003' });
  });

  it('a bank without Auth still links, with no sort code (no "how to pay me" offer); no live balance falls back to the cached list', async () => {
    const plaid = fakePlaid({
      '/auth/get': () => fail('error_item_not_found'),
      '/accounts/balance/get': () => fail('error_api_error', 500),
    });
    const linked = await createPlaid(plaidConfig(KEYS), plaid.f).finish(finishArgs);
    expect(linked.accounts).toEqual([{ id: CURRENT, name: 'Current Account', type: 'TRANSACTION', currency: 'GBP', balance: 120000, used: true }]);
    expect(linked.consentExpiresAt).toBeUndefined();
  });

  it('a session that ended without a bank is "cancelled"; no link_token, a failed exchange: plain LinkErrors', async () => {
    const p = (over: Record<string, Handler>) => createPlaid(plaidConfig(KEYS), fakePlaid(over).f, { sleep: noSleep });
    await expect(p({ '/link/token/get': () => ok('link_token_get_exit') }).finish(finishArgs)).rejects.toThrow('You left before a bank was linked.');
    await expect(p({}).finish({ ...finishArgs, meta: undefined })).rejects.toBeInstanceOf(LinkError);
    await expect(p({ '/item/public_token/exchange': () => fail('error_item_not_found') }).finish(finishArgs)).rejects.toThrow('That link expired before it finished.');
    // Plaid has not finished the session yet: asked again a few times, then a plain "didn't finish".
    const waiting = fakePlaid({ '/link/token/get': () => new Response(JSON.stringify({ link_sessions: [{ started_at: '2026-11-14T09:00:00Z' }] })) });
    await expect(createPlaid(plaidConfig(KEYS), waiting.f, { sleep: noSleep, pollTries: 3 }).finish(finishArgs)).rejects.toThrow("Your bank didn't finish the link.");
    expect(waiting.paths()).toEqual(['/link/token/get', '/link/token/get', '/link/token/get']);
  });

  it('a link that fails after the exchange removes the new Item at Plaid (nothing is left reading their bank)', async () => {
    const plaid = fakePlaid({ '/accounts/balance/get': () => fail('error_item_login_required') });
    await expect(createPlaid(plaidConfig(KEYS), plaid.f).finish(finishArgs)).rejects.toBeInstanceOf(LinkError);
    expect(plaid.calls.at(-1)).toMatchObject({ path: '/item/remove', body: { access_token: ACCESS } });
  });

  it('history not ready yet: asked again until it is', async () => {
    const plaid = fakePlaid({ '/transactions/sync': (b, n) => (n === 1 ? ok('transactions_sync_not_ready') : ok(b.cursor ? 'transactions_sync_page2' : 'transactions_sync_page1')) });
    const linked = await createPlaid(plaidConfig(KEYS), plaid.f, { sleep: noSleep }).finish(finishArgs);
    expect(linked.txns.length).toBe(6);
  });
});

// ---------------------------------------------------------------------------
describe('mapping a transaction', () => {
  const row = (over: Partial<PlaidTxn>): PlaidTxn => ({ transaction_id: 'x1', account_id: CURRENT, amount: 10, date: '2026-11-10', ...over });

  it('no transaction_code: a TRANSFER_OUT / TRANSFER_IN row is a bank transfer, never a card purchase (16 Nov sandbox probe)', () => {
    const acct = { id: CURRENT, card: false };
    const out = mapPlaidTxn(row({ amount: 25, name: 'FASTER PAYMENT TO JAMIE SMITH', transaction_code: null, personal_finance_category: { primary: 'TRANSFER_OUT', detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER' } }), [], acct);
    expect(out.type).toBe('faster_payment');
    expect(out.amount).toBe(-2500);
    const shop = mapPlaidTxn(row({ amount: 12.5, name: 'TESCO STORES 3492', merchant_name: 'Tesco', transaction_code: null, personal_finance_category: { primary: 'FOOD_AND_DRINK' } }), [], acct);
    expect(shop.type).toBe('card');
    // A code, when there is one, still wins.
    expect(mapPlaidTxn(row({ amount: 9, name: 'NETFLIX', transaction_code: 'direct debit', personal_finance_category: { primary: 'TRANSFER_OUT' } }), [], acct).type).toBe('direct_debit');
  });

  it('Plaid\'s positive amount is money OUT: the sign is flipped for Txn', () => {
    expect(mapPlaidTxn(row({ amount: 12.34, name: 'TESCO', transaction_code: 'purchase' })).amount).toBe(-1234);
    expect(mapPlaidTxn(row({ amount: -1500, name: 'ACME SALARY' })).amount).toBe(150000);
    expect(mapPlaidTxn(row({ amount: 72.1, name: 'X' })).amount).toBe(-7210);
    expect(mapPlaidTxn(row({ amount: -0.01, name: 'INTEREST', transaction_code: 'interest' })).amount).toBe(1);
    expect(mapPlaidTxn(row({ amount: -20, name: 'AMAZON.CO.UK REFUND', merchant_name: 'Amazon' })).type).toBe('refund');
    expect(mapPlaidTxn(row({ amount: 40, name: 'CASH MACHINE', transaction_code: 'atm' })).type).toBe('atm');
    expect(mapPlaidTxn(row({ amount: 9, name: 'GYM', transaction_code: 'standing order' })).type).toBe('standing_order');
  });

  it('dates are the person\'s local day: authorised time first, then the authorised date, then the posted time, then the date', () => {
    const late = row({ authorized_datetime: '2026-11-10T23:30:00Z', date: '2026-11-12' });
    expect(plaidDay(late, 'Europe/London')).toBe('2026-11-10');
    expect(plaidDay(late, 'Africa/Lagos')).toBe('2026-11-11');
    expect(mapPlaidTxn(row({ authorized_datetime: '2026-07-10T23:30:00Z' }), [], undefined, 'Europe/London').date).toBe('2026-07-11'); // BST
    expect(plaidDay(row({ authorized_date: '2026-11-09', datetime: '2026-11-11T23:30:00Z' }), 'Africa/Lagos')).toBe('2026-11-09');
    expect(plaidDay(row({ datetime: '2026-11-11T23:30:00Z' }), 'Africa/Lagos')).toBe('2026-11-12');
    expect(plaidDay(row({ datetime: 'not a time', date: '2026-11-05' }))).toBe('2026-11-05');
  });

  it('a pending row and its booked copy are one payment when the sync lands them (as TrueLayer\'s pending rows are)', () => {
    const pending = mapPlaidTxn((fx('transactions_sync_page1').added as PlaidTxn[])[2]);
    const booked = mapPlaidTxn((fx('transactions_sync_booked').added as PlaidTxn[])[0]);
    expect(pending).toMatchObject({ pending: true, ref: 'txn_pret_pending_0003', date: '2026-11-12' });
    expect(booked.pending).toBeUndefined();
    expect(booked).toMatchObject({ ref: 'txn_pret_pending_0003', date: '2026-11-12', amount: -450 });
    const m = mergeFetched([pending], [booked], { pendingComplete: true, mergeCash: false, today: '2026-11-14' });
    expect(m.added).toEqual([]);
    expect(m.kept).toHaveLength(1);
    expect(m.kept[0]).toMatchObject({ id: 'plaid_txn_pret_booked_0008', supersedes: ['plaid_txn_pret_pending_0003'] });
    // The bank still listing the hold beside the booked copy never counts it twice.
    expect(mergeFetched(m.kept, [pending, booked], { pendingComplete: true, mergeCash: false }).added).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
describe('sync: the whole list, kept to the asked days and the linked accounts', () => {
  const accounts = [
    { id: CURRENT, type: 'TRANSACTION', name: 'Current Account' },
    { id: CARD, type: 'CREDIT_CARD', name: 'Credit Card', issuer: 'Monzo' },
  ];
  const input: SyncInput = { credential: ACCESS, accounts, ownNames: [], from: '2026-11-01', to: '2026-11-14', tz: 'Europe/London' };

  it('reads every page with no cursor, the access token in the body, and says the pending list is complete', async () => {
    const plaid = fakePlaid();
    const res = await createPlaid(plaidConfig(KEYS), plaid.f).sync(input);
    expect(plaid.paths()).toEqual(['/transactions/sync', '/transactions/sync']);
    expect(plaid.calls[0].body).toEqual({ access_token: ACCESS, count: 500 });
    expect(plaid.calls[1].body.cursor).toBe(fx('transactions_sync_page1').next_cursor);
    expect(res.pendingComplete).toBe(true);
    expect(res.currency).toBe('GBP');
    // The 2025 row is outside the days asked; the savings row is not a linked account.
    expect(res.txns.map((t) => t.id).sort()).toEqual(['plaid_txn_card_amazon_0005', 'plaid_txn_octopus_0004', 'plaid_txn_pret_pending_0003', 'plaid_txn_salary_0002', 'plaid_txn_tesco_0001']);
  });

  it('history not ready: nothing claimed complete, so no stored pending payment is dropped', async () => {
    const res = await createPlaid(plaidConfig(KEYS), fakePlaid({ '/transactions/sync': () => ok('transactions_sync_not_ready') }).f).sync(input);
    expect(res).toEqual({ txns: [], pendingComplete: false, currency: 'GBP' });
  });

  it('the list changing mid-read starts the read again from the top, as Plaid says to', async () => {
    const plaid = fakePlaid({ '/transactions/sync': (b, n) => (n === 2 ? fail('error_sync_mutation') : ok(b.cursor ? 'transactions_sync_page2' : 'transactions_sync_page1')) });
    const res = await createPlaid(plaidConfig(KEYS), plaid.f).sync(input);
    expect(plaid.calls.map((c) => c.body.cursor ?? null)).toEqual([null, fx('transactions_sync_page1').next_cursor, null, fx('transactions_sync_page1').next_cursor]);
    expect(res.txns).toHaveLength(5);
  });

  it('"needs approving again" is a ConsentError; an outage, a Plaid error or no answer never is', async () => {
    const run = (h: Handler) => createPlaid(plaidConfig(KEYS), fakePlaid({ '/transactions/sync': h }).f).sync(input);
    await expect(run(() => fail('error_item_login_required'))).rejects.toBeInstanceOf(ConsentError);
    await expect(run(() => fail('error_item_not_found'))).rejects.toBeInstanceOf(ConsentError);
    for (const name of ['error_institution_down', 'error_institution_not_responding']) {
      const err = await run(() => fail(name)).catch((e: unknown) => e);
      expect(err, name).toBeInstanceOf(SyncError);
      expect(err, name).not.toBeInstanceOf(ConsentError);
    }
    await expect(run(() => fail('error_api_error', 500))).rejects.toBeInstanceOf(SyncError);
    await expect(run(() => new Response('<html>busy</html>', { status: 503 }))).rejects.toBeInstanceOf(SyncError);
    await expect(run(() => { throw new TypeError('fetch failed'); })).rejects.toBeInstanceOf(SyncError);
    // A consent code that is not an ITEM_ERROR is not consent either.
    expect(plaidFailure(Object.assign(new Error('x'), { status: 400, body: { error_type: 'INSTITUTION_ERROR', error_code: 'ITEM_LOGIN_REQUIRED' } }))).toBeInstanceOf(SyncError);
  });
});

// ---------------------------------------------------------------------------
describe('a Plaid-linked person, end to end (grace period, consent end, removal, logs)', () => {
  async function world(over: Record<string, Handler> = {}) {
    const store = createStore();
    const clock = createClock('2026-11-14T12:00:00Z');
    const plaid = fakePlaid(over);
    const logs: string[] = [];
    const env = { ...KEYS, BANK_PROVIDER_GB: 'plaid', [KEY_ENV]: TEST_KEY };
    const deps: Deps = {
      store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test', log: (l) => { logs.push(l); },
      bank: { providers: createProviders(env, plaid.f, () => clock.now()), vault: createVault({ [KEY_ENV]: TEST_KEY }) },
    };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' });
    return { store, clock, plaid, logs, deps, userId, env };
  }
  const link = async (w: Awaited<ReturnType<typeof world>>): Promise<LinkedBank> => {
    const linked = await w.deps.bank!.providers.plaid.finish(finishArgs);
    await completeLink(w.deps, w.store.require(w.userId), linked);
    const s = w.store.require(w.userId);
    s.onboarding!.step = 'done';
    for (const q of s.questions) q.status = 'answered';
    s.profile.paidAt = '2026-11-14T12:00:00Z';
    w.store.put(s);
    return linked;
  };

  it('the access token is kept only sealed; consentExpiresAt is kept with BANK_REQUIRED=1 and the 18.1 ask fires before it', async () => {
    vi.stubEnv('BANK_REQUIRED', '1');
    const w = await world();
    await link(w);
    const bank = w.store.require(w.userId).bank!;
    expect(bank.provider).toBe('plaid');
    expect(bank.credential).toBeDefined();
    expect(bank.credential).not.toContain(ACCESS);
    expect(w.deps.bank!.vault.open(bank.credential!, w.userId)).toBe(ACCESS);
    expect(bank.accounts.map((a) => a.id)).toEqual([CURRENT, CARD]);
    expect(bank.consentExpiresAt).toBe('2027-02-12T09:04:05.000Z');
    const env = { BANK_REQUIRED: '1' };
    expect(bankRequiredTick(w.store.require(w.userId), new Date('2027-01-20T13:00:00Z'), env)).toBe(false);
    expect(bankRequiredTick(w.store.require(w.userId), new Date('2027-02-06T13:00:00Z'), env)).toBe(true);
  });

  it('with BANK_REQUIRED unset the bank record is as before (no consent end kept)', async () => {
    const w = await world();
    await link(w);
    expect(w.store.require(w.userId).bank!.consentExpiresAt).toBeUndefined();
  });

  it('ITEM_LOGIN_REQUIRED at the daily sync: needs_relink, which starts the grace period; an outage leaves the link working', async () => {
    const env = { BANK_REQUIRED: '1' };
    const outage = await world({ '/transactions/sync': (b, n) => (n <= 2 ? ok(b.cursor ? 'transactions_sync_page2' : 'transactions_sync_page1') : fail('error_institution_down')) });
    await link(outage);
    expect((await syncBank(outage.deps, outage.userId, new Date('2026-11-15T13:00:00Z'))).status).toBe('failed');
    expect(outage.store.require(outage.userId).bank!.status).toBe('ok');
    expect(bankStanding(outage.store.require(outage.userId), new Date('2026-11-15T13:00:00Z'), env).kind).toBe('linked');

    const expired = await world({ '/transactions/sync': (b, n) => (n <= 2 ? ok(b.cursor ? 'transactions_sync_page2' : 'transactions_sync_page1') : fail('error_item_login_required')) });
    await link(expired);
    expect((await syncBank(expired.deps, expired.userId, new Date('2026-11-15T13:00:00Z'))).status).toBe('needs_relink');
    expect(expired.store.require(expired.userId).bank!.status).toBe('needs_relink');
    expect(bankStanding(expired.store.require(expired.userId), new Date('2026-11-15T13:00:00Z'), env).kind).toBe('grace');
  });

  it('"delete my data" removes the Item at Plaid (/item/remove with the access token)', async () => {
    const w = await world();
    await link(w);
    await handleInbound(w.deps, { userId: w.userId, text: 'delete my data', channel: 'simulator' });
    await handleInbound(w.deps, { userId: w.userId, text: 'DELETE', channel: 'simulator' });
    expect(w.store.get(w.userId)).toBeUndefined();
    expect(w.plaid.calls.at(-1)).toMatchObject({ path: '/item/remove', body: { access_token: ACCESS } });
  });

  it('a link finished after STOP is removed at Plaid and nothing is kept', async () => {
    const w = await world();
    await handleInbound(w.deps, { userId: w.userId, text: 'STOP', channel: 'simulator' });
    const linked = await w.deps.bank!.providers.plaid.finish(finishArgs);
    await completeLink(w.deps, w.store.require(w.userId), linked);
    expect(w.store.require(w.userId).bank).toBeUndefined();
    expect(w.plaid.calls.at(-1)).toMatchObject({ path: '/item/remove', body: { access_token: ACCESS } });
  });

  it('removal at Plaid: an Item already gone counts as removed; an outage is reported as not done', async () => {
    const p = (h: Handler) => createPlaid(plaidConfig(KEYS), fakePlaid({ '/item/remove': h }).f);
    await expect(p(() => ok('item_remove')).revoke!(ACCESS)).resolves.toBeUndefined();
    await expect(p(() => fail('error_item_not_found')).revoke!(ACCESS)).resolves.toBeUndefined();
    await expect(p(() => fail('error_institution_down')).revoke!(ACCESS)).rejects.toBeInstanceOf(SyncError);
  });

  it('no token, account number, sort code or key in any log, on the good path and every failing one', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const secrets = [ACCESS, PUBLIC, ACCOUNT_NO, SORT_CODE, KEYS.PLAID_SECRET, LINK_TOKEN];
    const lines: string[] = [];

    // Through the real link pages: a good link, then a link whose bank refuses after the exchange.
    for (const over of [{}, { '/accounts/balance/get': () => fail('error_item_login_required') }] as Record<string, Handler>[]) {
      const w = await world(over);
      const app: FastifyInstance = asAdmin(fastify());
      await app.register(formbody);
      const pending: Promise<void>[] = [];
      registerLinkRoutes(app, { deps: w.deps, providers: w.deps.bank!.providers, env: { ...ADMIN_ENV, ...w.env }, baseUrl: 'https://stash.test', log: (l) => lines.push(l), onBackground: (p) => { pending.push(p); } });
      const token = w.store.require(w.userId).onboarding!.linkToken;
      expect((await app.inject({ method: 'GET', url: `/link/${token}` })).statusCode).toBe(302);
      const back = await app.inject({ method: 'GET', url: `/link/${token}/back` });
      await Promise.all(pending);
      lines.push(back.body, ...w.logs);
    }
    // The daily sync failing every way, then a delete whose removal fails.
    for (const name of ['error_item_login_required', 'error_institution_down', 'error_api_error']) {
      const w = await world({ '/transactions/sync': (b, n) => (n <= 2 ? ok(b.cursor ? 'transactions_sync_page2' : 'transactions_sync_page1') : fail(name)), '/item/remove': () => fail('error_api_error', 500) });
      await link(w);
      await syncBank(w.deps, w.userId, new Date('2026-11-15T13:00:00Z'));
      await handleInbound(w.deps, { userId: w.userId, text: 'delete my data', channel: 'simulator' });
      await handleInbound(w.deps, { userId: w.userId, text: 'DELETE', channel: 'simulator' });
      lines.push(...w.logs);
    }
    for (const s of spies) for (const call of s.mock.calls) lines.push(call.map(String).join(' '));
    expect(lines.length).toBeGreaterThan(0);
    const blob = lines.join('\n');
    for (const s of secrets) expect(blob, `leaked ${s.slice(0, 6)}…`).not.toContain(s);
  });
});
