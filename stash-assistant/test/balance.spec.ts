// "What's my balance" (BALANCE_ENABLED=1 only): balances kept at the link, refreshed at each sync (Plaid /accounts/get, never the billed
// /accounts/balance/get; TrueLayer's balance call), the deterministic answer, and the switch off leaving everything as before.
// Every Plaid answer is a recorded-shape fixture served by a fake fetch; nothing reaches the network.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { completeLink } from '../src/brain/linking';
import { handleInbound } from '../src/brain/router';
import { createProviders } from '../src/bank';
import { syncBank } from '../src/bank/sync';
import { createTrueLayer, trueLayerConfig } from '../src/bank/truelayer';
import { applySyncBalances, balancesOf } from '../src/bank/balances';
import { balanceTurn, isBalanceQuestion } from '../src/brain/balanceTurn';
import { moneyFacts } from '../src/brain/openChat';
import { createVault, KEY_ENV } from '../src/bank/vault';
import type { BankSync, Deps, UserState } from '../src/types';
import type { SyncInput } from '../src/bank/types';
import { TEST_KEY } from './support/fakeBank';

const fx = (name: string): Record<string, unknown> => JSON.parse(readFileSync(new URL(`./fixtures/plaid/${name}.json`, import.meta.url), 'utf8'));
const ok = (name: string) => new Response(JSON.stringify(fx(name)), { status: 200 });
const KEYS = { PLAID_CLIENT_ID: 'plaid-client-0001', PLAID_SECRET: 'plaid-secret-zzzz-0002' };
const LINK_TOKEN = String(fx('link_token_create').link_token);
const CURRENT = 'acc_current_0000000000000000001';
const CARD = 'acc_card_00000000000000000003';
const finishArgs = { token: 't', callbackUrl: 'https://stash.test/link/t/back', query: {}, meta: { link_token: LINK_TOKEN } };

type Handler = (body: Record<string, unknown>, n: number) => Response;
function fakePlaid(over: Record<string, Handler> = {}) {
  const paths: string[] = [];
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    paths.push(url.pathname);
    const n = paths.filter((p) => p === url.pathname).length;
    if (over[url.pathname]) return over[url.pathname](body, n);
    switch (url.pathname) {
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
  return { f, paths };
}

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
  const link = async () => {
    await completeLink(deps, store.require(userId), await deps.bank!.providers.plaid.finish(finishArgs));
    const s = store.require(userId);
    s.onboarding!.step = 'done';
    for (const q of s.questions) q.status = 'answered';
    s.profile.paidAt = '2026-11-14T12:00:00Z';
    store.put(s);
  };
  const ask = async (text: string): Promise<string> => {
    await handleInbound(deps, { userId, text, channel: 'simulator' });
    return store.require(userId).outbox.at(-1)?.text ?? '';
  };
  return { store, clock, plaid, logs, deps, userId, link, ask };
}

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('BALANCE_ENABLED unset: exactly as before', () => {
  it('no balance on the record, no extra Plaid call at the sync, and "balance" is still the week status', async () => {
    const w = await world();
    await w.link();
    const bank = w.store.require(w.userId).bank!;
    expect(bank.balanceAt).toBeUndefined();
    for (const a of bank.accounts) expect(Object.keys(a).sort()).toEqual(expect.arrayContaining(['id', 'name', 'type']));
    for (const a of bank.accounts) { expect('balance' in a).toBe(false); expect('currency' in a).toBe(false); }
    await syncBank(w.deps, w.userId, new Date('2026-11-15T13:00:00Z'));
    expect(w.plaid.paths).not.toContain('/accounts/get');
    expect(w.store.require(w.userId).bank!.balanceAt).toBeUndefined();
    expect(balanceTurn(w.store.require(w.userId), "what's my balance", { now: new Date() })).toBeNull();
    const reply = await w.ask('balance');
    expect(reply).not.toMatch(/Your balance/);
  });
});

describe('BALANCE_ENABLED=1: kept, refreshed, answered', () => {
  it('the link keeps each used account\'s balance (card as owed) and when it was read', async () => {
    vi.stubEnv('BALANCE_ENABLED', '1');
    const w = await world();
    await w.link();
    const bank = w.store.require(w.userId).bank!;
    expect(bank.accounts).toEqual([
      expect.objectContaining({ id: CURRENT, balance: 121017, currency: 'GBP' }),
      expect.objectContaining({ id: CARD, balance: -40950, currency: 'GBP' }),
    ]);
    expect(bank.balanceAt).toBe('2026-11-14T12:00:00.000Z');
  });

  it('the sync refreshes them from /accounts/get (never the billed /accounts/balance/get); an account it does not list keeps its figure', async () => {
    vi.stubEnv('BALANCE_ENABLED', '1');
    const w = await world();
    await w.link();
    const before = w.plaid.paths.filter((p) => p === '/accounts/balance/get').length;
    await syncBank(w.deps, w.userId, new Date('2026-11-15T13:00:00Z'));
    expect(w.plaid.paths.filter((p) => p === '/accounts/balance/get').length).toBe(before);
    expect(w.plaid.paths).toContain('/accounts/get');
    const bank = w.store.require(w.userId).bank!;
    expect(bank.accounts.find((a) => a.id === CURRENT)!.balance).toBe(120000);
    expect(bank.accounts.find((a) => a.id === CARD)!.balance).toBe(-40950);
    expect(bank.balanceAt).toBe('2026-11-15T13:00:00.000Z');
  });

  it('a failed balance read never fails the sync and keeps the held figures', async () => {
    vi.stubEnv('BALANCE_ENABLED', '1');
    const w = await world({ '/accounts/get': () => new Response('{"error_type":"API_ERROR","error_code":"INTERNAL_SERVER_ERROR"}', { status: 500 }) });
    await w.link();
    const res = await syncBank(w.deps, w.userId, new Date('2026-11-15T13:00:00Z'));
    expect(res.status).not.toBe('failed');
    const bank = w.store.require(w.userId).bank!;
    expect(bank.accounts.find((a) => a.id === CURRENT)!.balance).toBe(121017);
    expect(bank.balanceAt).toBe('2026-11-14T12:00:00.000Z');
  });

  it('answers the balance questions from the stored figures, with the total and the card as owed', async () => {
    vi.stubEnv('BALANCE_ENABLED', '1');
    const w = await world();
    await w.link();
    const reply = await w.ask("what's my balance?");
    // (Money talk, 1 Dec 2026: one account and a card are two plain sentences, the money first; the card is never taken off it.)
    expect(reply).toContain('You have £1,210.17 in your Monzo Current Account');
    expect(reply).toContain('You owe £409.50 on your Monzo Credit Card.');
    expect(reply).not.toContain('As of');
    expect(await w.ask('balance')).toContain('£1,210.17');
    expect(await w.ask('how much is in my account')).toContain('£1,210.17');
  });

  it('says when the figures are over an hour old', () => {
    vi.stubEnv('BALANCE_ENABLED', '1');
    const state = withBanks([{ id: 'a', type: 'TRANSACTION', name: 'Current', balance: 5000, currency: 'GBP' }], '2026-11-14T09:14:00Z');
    // (Owner phone test, 17 Nov 2026: the time is always said; the day too when it was not today.)
    // (Money talk, 1 Dec 2026: one account is one sentence, "You have £50.00 in your Current (as of 9:14am).")
    expect(balanceTurn(state, 'balance?', { now: new Date('2026-11-14T12:00:00Z') })).toBe('You have £50.00 in your Current (as of 9:14am).');
    expect(balanceTurn(state, 'balance?', { now: new Date('2026-11-15T12:00:00Z') })).toContain('(as of 9:14am Sat 14 Nov).');
  });

  it('no bank, or a bank with no balance yet: one honest line', () => {
    vi.stubEnv('BALANCE_ENABLED', '1');
    const none = withBanks(null);
    expect(balanceTurn(none, "what's my balance", { now: new Date() })).toMatch(/without a linked bank/);
    const old = withBanks([{ id: 'a', type: 'TRANSACTION', name: 'Current' }]);
    expect(balanceTurn(old, "what's my balance", { now: new Date() })).toMatch(/don't have your balance yet/);
  });

  it('several banks: each named, current accounts added up, cards never added in; a bank with none yet is said', () => {
    vi.stubEnv('BALANCE_ENABLED', '1');
    const state = withBanks([{ id: 'a', type: 'TRANSACTION', name: 'Current Account', balance: 10000, currency: 'GBP' }], '2026-11-14T11:30:00Z', 'Monzo');
    state.moreBanks = [
      bank([{ id: 'b', type: 'TRANSACTION', name: 'Everyday', balance: 2550, currency: 'GBP' }, { id: 'c', type: 'CREDIT_CARD', name: 'Card', balance: -1000, currency: 'GBP' }], '2026-11-14T11:40:00Z', 'Barclays'),
      bank([{ id: 'd', type: 'TRANSACTION', name: 'Joint' }], undefined, 'Lloyds'),
    ];
    const reply = balanceTurn(state, 'what is my balance', { now: new Date('2026-11-14T12:00:00Z') })!;
    // (Owner phone test, 17 Nov 2026: each bank a heading, its accounts under it to the penny, then the total and what is owed.)
    expect(reply).toContain('Monzo\n• Current Account: £100.00');
    expect(reply).toContain('Barclays\n• Everyday: £25.50\n• Card: £10.00 owed');
    expect(reply).toContain('£125.50 in total, as of 11:30am.');
    expect(reply).toContain('You owe £10.00 on your card. That isn\'t taken off the total.');
    expect(reply).toContain("I don't have a balance from Lloyds yet");
    expect(balancesOf(state).rows).toHaveLength(3);
  });

  it('applySyncBalances touches only accounts the record holds', () => {
    const rec = bank([{ id: 'a', type: 'TRANSACTION', name: 'Current', balance: 1, currency: 'GBP' }]);
    expect(applySyncBalances(rec, [{ id: 'zz', balance: 5, currency: 'GBP' }], new Date('2026-11-14T12:00:00Z'))).toBe(false);
    expect(rec.balanceAt).toBeUndefined();
    expect(applySyncBalances(rec, [{ id: 'a', balance: 7, currency: 'GBP' }], new Date('2026-11-14T12:00:00Z'))).toBe(true);
    expect(rec.accounts[0].balance).toBe(7);
  });

  it('TrueLayer\'s sync reads each account\'s balance only when asked, cards as owed', async () => {
    const calls: string[] = [];
    const f = (async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(new URL(url).pathname);
      if (url.includes('/connect/token')) return new Response(JSON.stringify({ access_token: 'acc' }), { status: 200 });
      if (url.endsWith('/balance')) return new Response(JSON.stringify({ results: [{ current: url.includes('/cards/') ? 42.5 : 99.99, currency: 'GBP' }] }), { status: 200 });
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    }) as typeof fetch;
    const tl = createTrueLayer(trueLayerConfig({ TRUELAYER_CLIENT_ID: 'sandbox-x', TRUELAYER_CLIENT_SECRET: 's', TRUELAYER_REDIRECT_URI: 'http://localhost:3000/callback' }), f);
    const input: SyncInput = { credential: 'r', accounts: [{ id: 'acc1', type: 'TRANSACTION', name: 'Current' }, { id: 'card1', type: 'CREDIT_CARD', name: 'Card' }], ownNames: [], from: '2026-11-01', to: '2026-11-14', tz: 'Europe/London' };
    const plain = await tl.sync(input);
    expect(plain.balances).toBeUndefined();
    expect(calls.some((p) => p.endsWith('/balance'))).toBe(false);
    const withBal = await tl.sync({ ...input, balances: true });
    expect(withBal.balances).toEqual([{ id: 'acc1', balance: 9999, currency: 'GBP' }, { id: 'card1', balance: -4250, currency: 'GBP' }]);
  });

  it('open chat facts carry the balances only with the switch on', () => {
    const state = withBanks([{ id: 'a', type: 'TRANSACTION', name: 'Current', balance: 5000, currency: 'GBP' }], '2026-11-14T11:00:00Z');
    const snap = fakeSnap();
    expect(moneyFacts(state, snap).prompt.bankBalancesAsLastRead).toBeUndefined();
    vi.stubEnv('BALANCE_ENABLED', '1');
    expect(moneyFacts(state, snap).prompt.bankBalancesAsLastRead).toEqual([{ bank: 'your bank', account: 'Current', balance: '£50' }]);
  });

  it('no balance figure in any log', async () => {
    vi.stubEnv('BALANCE_ENABLED', '1');
    const w = await world();
    await w.link();
    await syncBank(w.deps, w.userId, new Date('2026-11-15T13:00:00Z'));
    await w.ask("what's my balance");
    for (const figure of ['1210.17', '1,210.17', '121017', '409.5', '40950', '120000', '1,200']) expect(w.logs.join('\n')).not.toContain(figure);
  });
});

describe('which texts are balance questions', () => {
  it.each([
    "what's my balance", 'whats my balance?', 'balance', 'my balance', 'Balance?', 'bank balance', 'show me my balances', 'check my balance',
    'how much is in my account', 'how much money do I have', 'how much have I got in my bank', 'can you tell me my balance',
  ])('"%s" is', (t) => { expect(isBalanceQuestion(t)).toBe(true); });

  it.each([
    'my balance is £300', "I've got £20 in my account", 'balance is 300', 'my balance is low', 'how much have I got left',
    'how much can I spend today', 'how much do I have left this week', 'spent £5 on a balance bike', 'how much have I spent',
  ])('"%s" is not', (t) => { expect(isBalanceQuestion(t)).toBe(false); });
});

// ---------------------------------------------------------------------------

function bank(accounts: BankSync['accounts'], balanceAt?: string, institution?: string): BankSync {
  return { provider: 'plaid', accounts, ownNames: [], status: 'ok', ...(balanceAt ? { balanceAt } : {}), ...(institution ? { institution } : {}) };
}

function withBanks(accounts: BankSync['accounts'] | null, balanceAt?: string, institution?: string): UserState {
  const store = createStore();
  const s = { profile: { userId: 'u1', name: 'Sam', phone: '+447700900123', currency: 'GBP', country: 'GB' }, txns: [], goals: [], questions: [], outbox: [] } as unknown as UserState;
  if (accounts) s.bank = bank(accounts, balanceAt, institution);
  void store;
  return s;
}

function fakeSnap() {
  return {
    today: '2026-11-14',
    plan: { weekStart: '2026-11-09' },
    analysis: { obligations: [], incomes: [], txns: [] },
  } as unknown as Parameters<typeof moneyFacts>[1];
}
