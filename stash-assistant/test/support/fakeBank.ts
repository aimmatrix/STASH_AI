// Test helper (task 2.1): a fake TrueLayer and a fake Mono behind ONE injected fetch, plus a world with a
// user who linked a "bank" through them. Nothing here touches the network: the fetch is the only path out,
// and every call it receives is recorded so a test can say what was (and was not) asked of the banks.
import { createStore } from '../../src/store/store';
import { createClock, createRealClock, toLocalIsoDay } from '../../src/clock';
import { createRecordingSender } from '../../src/transport/outbox';
import { onboardUser } from '../../src/brain/onboard';
import { completeLink } from '../../src/brain/linking';
import { createProviders } from '../../src/bank';
import { createVault } from '../../src/bank/vault';
import { getPersona } from '../../src/fixtures/personas';
import type { Clock, Deps, Store, Txn } from '../../src/types';

/** Not a secret: a throwaway key for tests. */
export const TEST_KEY = '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff';
export const TL_REFRESH = 'rt-secret-1-aaaaaaaa';
export const TL_ROTATED = 'rt-secret-2-bbbbbbbb';
export const MONO_ACCOUNT = '6af1cafe0000000000000123';

/** One payment at the fake bank. Amounts are in major units (pounds), as the banks give them. */
export interface BankItem {
  id: string;
  /** The payment's own timestamp (decides its day). */
  at: string;
  desc: string;
  amount: number;
  type: 'DEBIT' | 'CREDIT';
  category?: string;
  /** The bank only shows the payment from this time on (a payment that arrives late). Always shown when left out. */
  appearsAt?: string;
  pending?: boolean;
  /** The bank's reference shared by a pending payment and its booked copy. */
  ref?: string;
  /** Which account or card it is on: 'cur' (the current account, the default) or a card id from FakeBank.cards. */
  account?: string;
  /** The bank's own merchant name for the payment (TrueLayer merchant_name). */
  merchant?: string;
}

export type BankMode = 'ok' | 'revoked' | 'expired' | 'down' | 'reauth' | 'hang' | 'datadown' | 'reauth200' | 'monogone';

export interface FakeBank {
  fetch: typeof fetch;
  /** Every request: 'METHOD host/path'. */
  calls: string[];
  /** Every request URL with its query, for tests that check what was asked. */
  urls: string[];
  items: BankItem[];
  /** Mono's payments (kobo), shown from the same rule. */
  /** Mono's payments; `id` may be left out (Mono rows without an id or _id). */
  monoItems: { id?: string; narration: string; amount: number; type: 'debit' | 'credit'; date: string; balance?: number; appearsAt?: string }[];
  /** TrueLayer cards listed besides the current account (ids). */
  cards: string[];
  /** The issuer TrueLayer lists for a card (its provider), by card id; 'MOCK BANK' when not set. */
  cardIssuers: Record<string, string>;
  /** Savings accounts listed besides the current account (their payments are not read: savings are not spending). */
  savings: { id: string; name: string }[];
  /** An account or card whose transaction calls answer this HTTP status (e.g. { crd: 404 }). */
  accountStatus: Record<string, number>;
  mode: BankMode;
  /** The refresh token the fake TrueLayer honours now. */
  refreshToken: string;
  /** When set, a refresh hands out this new refresh token (and the old one stops working). */
  rotateTo?: string;
  /** When true, EVERY refresh hands out a fresh refresh token (as TrueLayer does) and the old one stops working. */
  rotateEvery?: boolean;
  /** How many times the token endpoint was asked to refresh. */
  refreshes(): number;
  /** Request bodies that carried a refresh_token or code (so a test can check what was sent). */
  tokenBodies: string[];
  now: () => Date;
}

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

export function fakeBank(now: () => Date): FakeBank {
  const bank: FakeBank = {
    fetch: undefined as unknown as typeof fetch,
    calls: [], urls: [], items: [], monoItems: [], cards: [], cardIssuers: {}, savings: [], accountStatus: {}, mode: 'ok', refreshToken: TL_REFRESH, tokenBodies: [], now,
    refreshes: () => bank.calls.filter((c) => c.startsWith('POST') && c.endsWith('/connect/token')).length - bank.tokenBodies.filter((b) => b.includes('authorization_code')).length,
  };
  const visible = (appearsAt?: string) => !appearsAt || new Date(appearsAt).getTime() <= now().getTime();
  const tlTxn = (i: BankItem) => ({
    transaction_id: i.id, timestamp: i.at, description: i.desc, amount: i.amount, transaction_type: i.type,
    ...(i.category ? { transaction_category: i.category } : {}), currency: 'GBP',
    ...(i.merchant ? { merchant_name: i.merchant } : {}),
    ...(i.ref ? { meta: { provider_transaction_id: i.ref } } : {}),
  });

  bank.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input));
    bank.calls.push(`${init?.method ?? 'GET'} ${u.host}${u.pathname}`);
    bank.urls.push(`${u.host}${u.pathname}${u.search}`);
    const day = (s: string) => s.slice(0, 10);
    // A bank that accepts the connection and never answers.
    if (bank.mode === 'hang') return new Promise<Response>(() => {});

    // ---- TrueLayer ----
    if (u.host === 'auth.truelayer-sandbox.com' && u.pathname === '/connect/token') {
      const body = String(init?.body ?? '');
      bank.tokenBodies.push(body);
      const p = new URLSearchParams(body);
      if (p.get('grant_type') === 'authorization_code') return json({ access_token: 'at-1', refresh_token: bank.refreshToken });
      if (bank.mode === 'down') return json({ error: 'server_error' }, 500);
      if (bank.mode === 'revoked' || p.get('refresh_token') !== bank.refreshToken) return json({ error: 'invalid_grant' }, 400);
      if (bank.rotateEvery) { bank.refreshToken = `rt-gen-${bank.tokenBodies.length}-cccccccc`; return json({ access_token: 'at-2', refresh_token: bank.refreshToken }); }
      if (bank.rotateTo) { bank.refreshToken = bank.rotateTo; return json({ access_token: 'at-2', refresh_token: bank.refreshToken }); }
      return json({ access_token: 'at-2' });
    }
    if (u.host === 'api.truelayer-sandbox.com') {
      if (bank.mode === 'down' || bank.mode === 'datadown') return json({ error: 'server_error' }, 500);
      if (bank.mode === 'expired') return json({ error: 'invalid_token' }, 401);
      const path = u.pathname;
      if (path === '/data/v1/accounts') return json({ results: [
        { account_id: 'cur', account_type: 'TRANSACTION', display_name: 'CURRENT', currency: 'GBP', provider: { display_name: 'MOCK BANK' } },
        ...bank.savings.map((a) => ({ account_id: a.id, account_type: 'SAVINGS', display_name: a.name, currency: 'GBP', provider: { display_name: 'MOCK BANK' } })),
      ] });
      if (path === '/data/v1/cards') return json({ results: bank.cards.map((id) => ({ account_id: id, card_type: 'CREDIT', display_name: `CARD ${id}`, currency: 'GBP', provider: { display_name: bank.cardIssuers[id] ?? 'MOCK BANK' } })) });
      if (path.endsWith('/balance')) return json({ results: [{ current: 100 }] });
      const t = path.match(/^\/data\/v1\/(?:accounts|cards)\/([^/]+)\/transactions(\/pending)?$/);
      if (t && bank.accountStatus[t[1]]) return json({ error: bank.accountStatus[t[1]] === 400 ? 'invalid_date_range' : 'not_found' }, bank.accountStatus[t[1]]);
      const m = t && (t[1] === 'cur' || bank.cards.includes(t[1])) ? [t[0], t[2]] as const : null;
      if (m && t) {
        const from = u.searchParams.get('from') ?? '0000-00-00';
        // `to` is a time boundary: the start of the next day (a payment at it is NOT included), or for today "now" (a payment up to and
        // including that moment is). A plain date is read as the start of that day.
        const to = u.searchParams.get('to') ?? '9999-99-99';
        const toAt = Date.parse(to.includes('T') ? to : `${to}T00:00:00Z`);
        const upToNow = to.includes('T') && !to.endsWith('T00:00:00Z');
        const rows = bank.items.filter((i) => (i.account ?? 'cur') === t[1] && visible(i.appearsAt) && Boolean(i.pending) === Boolean(m[1]) && (m[1] ? true : day(i.at) >= from && (upToNow ? Date.parse(i.at) <= toAt : Date.parse(i.at) < toAt)));
        return json({ results: rows.map(tlTxn) });
      }
      return json({}, 404);
    }

    // ---- Mono ----
    if (u.host === 'api.withmono.com') {
      if (bank.mode === 'reauth') return json({ status: 'failed', message: 'Reauthorisation required for this account', code: 'REAUTHORISATION_REQUIRED' }, 403);
      if (bank.mode === 'down') return json({ message: 'down' }, 500);
      // UNVERIFIED shape: a 200 whose body says the account needs authorising again.
      if (bank.mode === 'reauth200') return json({ status: 'failed', message: 'Reauthorisation required', code: 'REAUTHORISATION_REQUIRED', data: null });
      // The account was unlinked at Mono.
      if (bank.mode === 'monogone') return json({ status: 'failed', message: 'Account not found' }, 404);
      const m = u.pathname.match(/^\/v2\/accounts\/([^/]+)\/transactions$/);
      if (m) {
        const page = Number(u.searchParams.get('page') ?? '1');
        const limit = Number(u.searchParams.get('limit') ?? '100');
        const dmy = (s: string | null, fallback: string) => (s ? s.split('-').reverse().join('-') : fallback);
        const from = dmy(u.searchParams.get('start'), '0000-00-00');
        const to = dmy(u.searchParams.get('end'), '9999-99-99');
        const rows = bank.monoItems.filter((i) => visible(i.appearsAt) && day(i.date) >= from && day(i.date) <= to);
        const slice = rows.slice((page - 1) * limit, page * limit);
        const more = page * limit < rows.length;
        return json({ status: 'successful', data: slice.map(({ appearsAt: _a, ...t }) => t), meta: { total: rows.length, page, next: more ? `page=${page + 1}` : null } });
      }
      return json({}, 404);
    }
    throw new Error(`The fake bank was asked for something it does not serve: ${u.host}${u.pathname}`);
  }) as typeof fetch;
  return bank;
}

const CATEGORY: Record<string, string | undefined> = {
  card: 'PURCHASE', direct_debit: 'DIRECT_DEBIT', standing_order: 'STANDING_ORDER', faster_payment: 'TRANSFER',
  bacs: 'CREDIT', atm: 'ATM', transfer_own: 'TRANSFER',
};

/** A persona's 12 months as payments at the fake bank, so the budget has real income and bills to work from. */
export function historyAsBankItems(personaId: string, endDay: string): BankItem[] {
  return getPersona(personaId)!.history(endDay).map((t: Txn, n): BankItem => ({
    id: `h${n}`, at: `${t.date}T09:00:00Z`, desc: t.description, amount: Math.abs(t.amount) / 100,
    type: t.amount < 0 ? 'DEBIT' : 'CREDIT', ...(CATEGORY[t.type] ? { category: CATEGORY[t.type] } : {}),
  }));
}

export interface BankWorld {
  store: Store;
  deps: Deps;
  clock: Clock;
  bank: FakeBank;
  userId: string;
  logs: string[];
  setNow(iso: string): void;
  env: Record<string, string | undefined>;
}

export interface BankWorldOptions {
  /** 'real': the clock reads wall time that the test moves with setNow (tick with tickAll); 'virtual': advanceTo. */
  clock: 'virtual' | 'real';
  start: string;
  /** Leave the key out: nothing can be stored encrypted (and this is not the simulator). */
  noKey?: boolean;
  persona?: string;
  /** Payments that appear at the bank after they linked (besides the persona's history that the link reads). */
  extra?: BankItem[];
  /** Replaces the persona's 12 months with exactly these payments (and a card or savings account the test names). */
  history?: BankItem[];
  /** Set up the fake bank before the link reads it (cards, savings accounts). */
  setup?: (bank: FakeBank) => void;
  /** Leave the questions Stash found waiting (by default they are marked answered, to keep a test quiet). */
  keepQuestions?: boolean;
  /** Paid, so the trial's messages stay out of the way. Default true. */
  paid?: boolean;
  /** Runs after sign-up and before the bank link completes (e.g. cash logs typed while linking). */
  beforeLink?: (deps: Deps, userId: string, bank: FakeBank) => Promise<void>;
}

/** A user who linked a fake TrueLayer bank through the real link path (finish, then completeLink) and is settled in. */
export async function bankWorld(o: BankWorldOptions): Promise<BankWorld> {
  let t = new Date(o.start).getTime();
  const store = createStore();
  const virtual = createClock(o.start);
  const clock: Clock = o.clock === 'real' ? createRealClock(() => new Date(t)) : virtual;
  const now = () => clock.now();
  const bank = fakeBank(now);
  const env: Record<string, string | undefined> = {
    TRUELAYER_CLIENT_ID: 'sandbox-x', TRUELAYER_CLIENT_SECRET: 's', TRUELAYER_REDIRECT_URI: 'http://localhost:3000/callback',
    MONO_SECRET_KEY: 'test_sk_x', ...(o.noKey ? {} : { BANK_TOKEN_KEY: TEST_KEY }),
  };
  const logs: string[] = [];
  const deps: Deps = {
    store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test',
    log: (l) => { logs.push(l); },
    bank: { providers: createProviders(env, bank.fetch, now), vault: createVault(env.BANK_TOKEN_KEY ? { BANK_TOKEN_KEY: env.BANK_TOKEN_KEY } : {}) },
  };
  const day0 = toLocalIsoDay(now());
  o.setup?.(bank);
  bank.items.push(...(o.history ?? historyAsBankItems(o.persona ?? 'sam', day0)));
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' });
  await o.beforeLink?.(deps, userId, bank);
  const linked = await deps.bank!.providers.truelayer.finish({ token: 't', callbackUrl: '', query: { code: 'c' } });
  await completeLink(deps, store.require(userId), linked);
  // Payments that show up at the bank AFTER they linked: the sync is what brings them in.
  bank.items.push(...(o.extra ?? []));
  const state = store.require(userId);
  state.onboarding!.step = 'done';
  if (!o.keepQuestions) for (const q of state.questions) q.status = 'answered';
  if (o.paid !== false) state.profile.paidAt = new Date(o.start).toISOString();
  store.put(state);
  return { store, deps, clock, bank, userId, logs, env, setNow: (iso) => { t = new Date(iso).getTime(); virtual.set(iso); } };
}

/** A second (or third) user linked to the same fake bank, through the same real path. */
export async function addBankUser(w: BankWorld, phone: string): Promise<string> {
  const { userId } = await onboardUser(w.deps, { name: 'Alex', phone, personaId: 'bank', consent: true, email: 'alex@example.com' });
  const linked = await w.deps.bank!.providers.truelayer.finish({ token: 't', callbackUrl: '', query: { code: 'c' } });
  await completeLink(w.deps, w.store.require(userId), linked);
  const state = w.store.require(userId);
  state.onboarding!.step = 'done';
  for (const q of state.questions) q.status = 'answered';
  state.profile.paidAt = w.clock.now().toISOString();
  w.store.put(state);
  return userId;
}
