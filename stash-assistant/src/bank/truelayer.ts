// TrueLayer (UK) Data API: hosted bank login -> code -> accounts, cards and 12
// months of transactions. Same auth URL rules as the app's
// supabase/functions/_shared/trueLayerClient.ts (sandbox needs the mock bank).
import { createHash } from 'node:crypto';
import type { Pence, Txn, TxnType } from '../types';
import { addDays, toIsoDay } from '../clock';
import { looksLikePerson, REFUND_WORDS } from '../engine/normalise';
import { lookupMerchant } from '../fixtures/merchants';
import { namesOwn, saysOwnMove } from './own';
import { consentWarnOn } from './consent';
import { ConsentError, errorBody, errorStatus, fetchJson, LinkError, SyncError, type BankProvider, type Fetch, type LinkedAccount } from './types';

export interface TrueLayerConfig { clientId: string; clientSecret: string; redirectUri: string; live: boolean }

export function trueLayerConfig(env: Record<string, string | undefined>): TrueLayerConfig | null {
  const clientId = env.TRUELAYER_CLIENT_ID?.trim();
  const clientSecret = env.TRUELAYER_CLIENT_SECRET?.trim();
  const redirectUri = env.TRUELAYER_REDIRECT_URI?.trim();
  if (!clientId || !clientSecret || !redirectUri) return null;
  return { clientId, clientSecret, redirectUri, live: env.TRUELAYER_ENV?.trim() === 'live' };
}

/**
 * Security run S1.1 (P3): the scopes TrueLayer is asked for, all Data API reads (verified 16 Nov 2026: these six are exactly what start()
 * asked for before this list existed). Nothing that starts `payments` or `mandates` is ever on it. FAIL-SAFE: createTrueLayer refuses to
 * build a link with any scope not on this list, and test/readOnlyBank.spec.ts pins it.
 */
export const TRUELAYER_ALLOWED_SCOPES: readonly string[] = ['info', 'accounts', 'balance', 'cards', 'transactions', 'offline_access'];
const SCOPES = 'info accounts balance cards transactions offline_access';

/**
 * Security run S1.1: the only TrueLayer addresses the adapter may call: the token exchange and refresh (/connect/token), the credential
 * delete ("delete my data", /api/delete) and Data API reads (/data/v1/...). Anything else (Payments API /v3/payments, mandates,
 * single-immediate-payments, a payouts host) is refused BEFORE any network call. FAIL-SAFE: refused, never passed through.
 */
export function trueLayerRequestProblem(url: string, method = 'GET'): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return 'TrueLayer address not allowed'; }
  const host = u.hostname;
  const authHost = host === 'auth.truelayer.com' || host === 'auth.truelayer-sandbox.com';
  const apiHost = host === 'api.truelayer.com' || host === 'api.truelayer-sandbox.com';
  if (/payment|mandate|payout/i.test(u.pathname)) return 'TrueLayer path not allowed';
  const m = method.toUpperCase();
  if (authHost && u.pathname === '/connect/token' && m === 'POST') return null;
  if (authHost && u.pathname === '/api/delete' && m === 'DELETE') return null;
  if (apiHost && u.pathname.startsWith('/data/v1/') && m === 'GET') return null;
  return 'TrueLayer path not allowed';
}

/** A fetch that runs trueLayerRequestProblem first and throws (without calling the real fetch) when it names a problem. */
export function trueLayerReadOnlyFetch(f: Fetch): Fetch {
  return ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const problem = trueLayerRequestProblem(url, init?.method ?? 'GET');
    if (problem) return Promise.reject(new Error(problem));
    return f(input, init);
  }) as Fetch;
}
const HISTORY_DAYS = 365;

interface TlAccount {
  account_id: string; account_type?: string; display_name?: string; currency?: string; provider?: { display_name?: string };
  /**
   * Task 11.2. NOT VERIFIED against the live API: TrueLayer's Data API account object is documented (as remembered) to carry the
   * account's own number, `{ number, sort_code, iban?, swift_bic? }`. Read only by tlOwnDetails, for the one "Use your Monzo account
   * ending 4821?" offer. Never logged.
   */
  account_number?: { number?: string; sort_code?: string; iban?: string; swift_bic?: string };
}

/**
 * Task 11.2: a UK current account's own sort code and account number as digits, only when both are plainly there (6 and 8 digits once
 * spaces and hyphens are taken out). Anything else: undefined, and no offer is made (FAIL-SAFE: never a guessed number).
 */
export function tlOwnDetails(n: TlAccount['account_number']): { sortCode: string; accountNumber: string } | undefined {
  const sortCode = String(n?.sort_code ?? '').replace(/[\s.-]/g, '');
  const accountNumber = String(n?.number ?? '').replace(/\s/g, '');
  return /^\d{6}$/.test(sortCode) && /^\d{8}$/.test(accountNumber) ? { sortCode, accountNumber } : undefined;
}
interface TlCard { account_id: string; card_type?: string; display_name?: string; currency?: string; provider?: { display_name?: string } }
interface TlBalance { current?: number; available?: number; credit_limit?: number; currency?: string }
export interface TlTxn {
  transaction_id: string; timestamp: string; description?: string; amount: number; currency?: string;
  transaction_type?: 'DEBIT' | 'CREDIT' | string; transaction_category?: string; merchant_name?: string;
  /** TrueLayer's own classification, e.g. ['Transfers'] (a hint beside transaction_category, never the only evidence). */
  transaction_classification?: string[];
  normalised_provider_transaction_id?: string;
  meta?: { provider_transaction_id?: string };
}

/**
 * TrueLayer's `to` for a window that must include `day`: the start of the next day, as a UTC time, so every payment on `day` is
 * asked for. Never later than `now`: a `to` in the future can be refused with a 400 (the demo's sandbox sync failed every account
 * on 15 Nov 2026 while `to` was tomorrow's date), so for today the window ends at this moment instead. The callers de-duplicate.
 */
export const trueLayerTo = (day: string, now: Date): string => {
  const next = `${addDays(day, 1)}T00:00:00Z`;
  return Date.parse(next) > now.getTime() ? `${now.toISOString().slice(0, 19)}Z` : next;
};

/** TrueLayer's error code from a refused call, only when it is a plain short code (never a description, a token or an id). */
function safeCode(err: unknown): string | undefined {
  const code = (errorBody(err) as { error?: unknown } | null)?.error;
  return typeof code === 'string' && /^[a-z_]{1,40}$/i.test(code) ? code.toLowerCase() : undefined;
}

const toMinor = (major: number): Pence => Math.round(major * 100);

/**
 * Which account a payment is on: a card's purchases count once, and what moves between accounts is matched later (engine/moves.ts).
 * `name` is a card's display name and issuer ('Platinum Cashback American Express'): a payment to that card company waits for it.
 */
export interface TlAccountRef { id: string; card: boolean; name?: string }

/** A card's name and issuer in one string, the way engine/moves.ts reads it. */
export const cardNameOf = (name?: string, issuer?: string): string | undefined => [name, issuer].filter((x) => x && x.trim()).join(' ').trim() || undefined;

/** A credit that says it pays a salary or wages is never read as money from a person. */
const PAY_WORDS = /\b(?:SALARY|WAGES|PAYROLL)\b/i;
/** The provider's categories that name a merchant's refund or a bank's correction (money back for something bought). */
const REFUND_CATEGORIES = new Set(['PURCHASE', 'CASHBACK', 'CORRECTION', 'REFUND']);
/** A credit that says it pays for work done on a platform: 'UBER EATS PAYOUT', 'DELIVEROO RIDER', 'JUST EAT COURIER', 'AMAZON FLEX', 'ETSY PAYOUT'. */
const PAYOUT_TEXT = /\b(?:PAYOUTS?|RIDER|RIDERS|COURIER|COURIERS|FLEX|EARNINGS|DRIVER|COMMISSION|FARES)\b/i;
/** A credit that says it gives money back ('AMAZON.CO.UK REFUND', 'ASOS.COM RETURN', 'REVERSAL TESCO'): the one REFUND_WORDS list. Checked before anything reads it as a person. */
const saysRefund = (text: string): boolean => REFUND_WORDS.test(text.toUpperCase());

/**
 * TrueLayer's category -> how the engine reads the payment. What the bank does not say, the engine does not assume:
 *  - money in from what reads as a person (a Faster Payment from 'J SMITH') is a faster_payment, so Stash ASKS what it is;
 *  - money in is a refund only when it SAYS so (REFUND, REVERSAL, RETURN), has a refund-like category, or is on a credit card;
 *    anything else is a plain credit: a gig payout ('DELIVEROO RIDER', 'UBER EATS PAYOUT', 'AMAZON FLEX', 'EBAY PAYOUT') is pay;
 *  - a card account's purchases are 'card' and its credits 'refund' (its own payments are told apart in engine/moves.ts).
 */
function typeOf(t: TlTxn, signed: Pence, onCard: boolean): TxnType {
  const category = (t.transaction_category ?? '').toUpperCase();
  if (category === 'ATM' || category === 'CASH') return 'atm';
  if (onCard) return signed > 0 ? 'refund' : 'card';
  const text = `${t.description ?? ''} ${t.merchant_name ?? ''}`;
  // A shop's name on a credit (a gig payer: Deliveroo, Uber Eats, Amazon Flex, eBay) is never a friend, however much it reads like a name.
  const shopInfo = lookupMerchant(text.trim());
  const fromShop = !!shopInfo && (shopInfo.kind === undefined || shopInfo.kind === 'subscription');
  const notCredit = ['STANDING_ORDER', 'DIRECT_DEBIT', 'INTEREST', 'DIVIDEND'].includes(category);
  // Money back says so. Checked first: only this wording, a refund category or a card account makes a refund.
  if (signed > 0 && !PAY_WORDS.test(text) && !notCredit && saysRefund(text)) return 'refund';
  // Pay from a platform says so too ('PAYOUT', 'RIDER', 'COURIER', 'FLEX', 'EARNINGS'): income (counted or asked about), never a refund.
  if (signed > 0 && !notCredit && PAYOUT_TEXT.test(text)) return 'bacs';
  const person = signed > 0 && !fromShop && !PAY_WORDS.test(t.description ?? '')
    && looksLikePerson({ description: t.description ?? '', counterparty: t.merchant_name });
  switch (category) {
    case 'DIRECT_DEBIT': return 'direct_debit';
    case 'STANDING_ORDER': return 'standing_order';
    case 'TRANSFER': case 'BILL_PAYMENT': return 'faster_payment';
    case 'CREDIT': case 'INTEREST': case 'DIVIDEND': return signed > 0 ? (person ? 'faster_payment' : 'bacs') : 'card';
    default:
      if (signed <= 0) return 'card';
      if (REFUND_CATEGORIES.has(category)) return 'refund';
      if (person) return 'faster_payment';
      return /transfer/i.test((t.transaction_classification ?? []).join(' ')) ? 'faster_payment' : 'bacs';
  }
}

/** One TrueLayer transaction in the engine's shape. ownNames are the user's account names (moves between them are not spending). */
export function mapTrueLayerTxn(t: TlTxn, ownNames: string[] = [], account?: TlAccountRef): Txn {
  const abs = Math.abs(toMinor(t.amount));
  const signed = t.transaction_type === 'DEBIT' ? -abs : t.transaction_type === 'CREDIT' ? abs : toMinor(t.amount);
  const description = (t.description ?? t.merchant_name ?? 'Unknown').trim();
  // A move to the person's own account at a bank Stash can't see ("MONZO TOPUP"): only money out of a non-card account that is not
  // a purchase (bank/own.ts saysOwnMove, behind UK_OWN_WORDS_ARE_OWN; a person, shop or company payee is not one). A card purchase
  // is never one.
  const ownElsewhere = signed < 0 && account?.card !== true && (t.transaction_category ?? '').toUpperCase() !== 'PURCHASE'
    && saysOwnMove(description, t.merchant_name);
  const own = ownElsewhere || namesOwn(`${description} ${t.merchant_name ?? ''}`, ownNames);
  // The bank's own reference for the payment, when it gives one: a pending payment and its booked copy share it.
  const ref = t.normalised_provider_transaction_id ?? t.meta?.provider_transaction_id;
  const type = own ? 'transfer_own' : typeOf(t, signed, account?.card === true);
  // CARD_EVIDENCE_RULE: a card account's purchase, or a PURCHASE category, proves a card payment. Any other debit typed 'card' is the
  // fallback in typeOf (no category, an unknown one, CREDIT), so it is marked unproven. SAFE DIRECTION: unproven keeps a person-shaped key per user.
  const cardUnproven = type === 'card' && account?.card !== true && (t.transaction_category ?? '').toUpperCase() !== 'PURCHASE';
  return {
    id: `tl_${t.transaction_id}`,
    date: toIsoDay(new Date(t.timestamp)),
    amount: signed,
    description,
    ...(t.merchant_name ? { counterparty: t.merchant_name } : {}),
    type,
    ...(cardUnproven ? { cardProven: false as const } : {}),
    ...(ref ? { ref } : {}),
    ...(account ? { account: account.id } : {}),
    ...(account?.card ? { onCard: true as const } : {}),
    ...(account?.card && account.name ? { cardName: account.name } : {}),
  };
}

/**
 * Owner demo, 15 Nov 2026: TrueLayer's SANDBOX mock bank lists the same purchases (same day, amount and wording) in each of its
 * accounts and cards, so one ASDA £32 was counted five times. In the sandbox only, a purchase is kept from the first account that lists
 * it; the same purchase in another account is dropped. Two identical purchases in ONE account both stay. Never used with a live bank.
 */
export function oneCopyAcrossAccounts(txns: readonly Txn[]): Txn[] {
  const owner = new Map<string, string | undefined>();
  return txns.filter((t) => {
    const key = `${t.date}|${t.amount}|${t.description}`;
    if (!owner.has(key)) { owner.set(key, t.account); return true; }
    return owner.get(key) === t.account;
  });
}

/** A pending payment: the same shape, flagged. Pending items can come without an id, so one is made from what they say. */
export function mapTrueLayerPending(t: TlTxn, accountId: string, ownNames: string[] = [], card = false, cardName?: string): Txn {
  const base = mapTrueLayerTxn(t, ownNames, { id: accountId, card, ...(cardName ? { name: cardName } : {}) });
  const id = t.transaction_id
    ? base.id
    : `tlp_${createHash('sha256').update(`${accountId}|${t.timestamp}|${t.amount}|${t.description ?? ''}`).digest('hex').slice(0, 16)}`;
  return { ...base, id, pending: true };
}

/** TrueLayer's answer to a call, as the sync sees it: the consent is over, or something that may pass. */
function sortOut(err: unknown, where: 'token' | 'data'): Error {
  const status = errorStatus(err);
  const code = String((errorBody(err) as { error?: unknown } | null)?.error ?? '').toLowerCase();
  // A refresh token the bank no longer honours (expired after 90 days, or revoked): the user must link again.
  if (code === 'invalid_grant') return new ConsentError();
  // On a data call, 401 is an access the bank has ended; 403 sca_exceeded is the bank asking for a fresh approval.
  if (where === 'data' && (status === 401 || (status === 403 && code === 'sca_exceeded'))) return new ConsentError();
  return new SyncError(status ? `TrueLayer answered ${status}` : 'TrueLayer could not be reached', status, safeCode(err));
}

export function createTrueLayer(cfg: TrueLayerConfig | null, rawFetch: Fetch = fetch, now: () => Date = () => new Date()): BankProvider {
  // S1.1: every call below goes through the read-only guard.
  const f = trueLayerReadOnlyFetch(rawFetch);
  const authBase = cfg?.live ? 'https://auth.truelayer.com' : 'https://auth.truelayer-sandbox.com';
  const apiBase = cfg?.live ? 'https://api.truelayer.com' : 'https://api.truelayer-sandbox.com';

  async function list<T>(token: string, path: string): Promise<T[]> {
    const body = await fetchJson<{ results?: T[] }>(f, `${apiBase}${path}`, { headers: { authorization: `Bearer ${token}` } });
    return body?.results ?? [];
  }

  /**
   * Run 9 task 21.2 (CONSENT_WARN_ENABLED=1 only; unset, never called): when this consent ends, from GET /data/v1/me
   * ({ results: [{ consent_status, consent_created_at, consent_expires_at: '2020-08-24T14:44:40.077Z', provider: {...} }] }, as TrueLayer's
   * public docs showed on 15 Nov 2026). UNVERIFIED until Terra T-B4 sandbox check. Any failure, or no usable date, is undefined: a failed
   * /me call never fails the link or the sync (the end is then estimated, bank/consent.ts).
   */
  async function readConsentEnd(token: string): Promise<string | undefined> {
    if (!consentWarnOn()) return undefined;
    try {
      const [me] = await list<{ consent_expires_at?: unknown }>(token, '/data/v1/me');
      const end = typeof me?.consent_expires_at === 'string' ? me.consent_expires_at : undefined;
      return end && Number.isFinite(Date.parse(end)) ? new Date(end).toISOString() : undefined;
    } catch {
      return undefined;
    }
  }

  return {
    id: 'truelayer',
    label: 'TrueLayer',
    configured: cfg !== null,

    async start(i) {
      if (!cfg) throw new LinkError('UK bank linking is not set up yet.', false);
      // S1.1 FAIL-SAFE: a scope not on the read-only list is refused, never sent to the bank login.
      if (SCOPES.split(' ').some((sc) => !TRUELAYER_ALLOWED_SCOPES.includes(sc))) throw new LinkError('UK bank linking is not set up yet.', false);
      const params = new URLSearchParams({
        response_type: 'code',
        client_id: cfg.clientId,
        scope: SCOPES,
        redirect_uri: cfg.redirectUri,
        state: i.token,
        providers: cfg.live ? 'uk-ob-all uk-oauth-all' : 'uk-cs-mock uk-ob-all uk-oauth-all',
        enable_mock: cfg.live ? 'false' : 'true',
        enable_oauth_providers: 'true',
        enable_open_banking_providers: 'true',
        enable_credentials_sharing_providers: 'false',
      });
      return { url: `${authBase}/?${params}` };
    },

    async finish(i) {
      if (!cfg) throw new LinkError('UK bank linking is not set up yet.', false);
      if (i.query.error) {
        throw new LinkError(i.query.error === 'access_denied' ? 'You cancelled at your bank.' : "Your bank didn't finish the link.");
      }
      if (!i.query.code) throw new LinkError("Your bank didn't send the link back.");

      let access: string;
      let refresh: string | undefined;
      try {
        const tokens = await fetchJson<{ access_token: string; refresh_token?: string }>(f, `${authBase}/connect/token`, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            grant_type: 'authorization_code', client_id: cfg.clientId, client_secret: cfg.clientSecret,
            redirect_uri: cfg.redirectUri, code: i.query.code,
          }),
        });
        access = tokens.access_token;
        refresh = tokens.refresh_token;
      } catch {
        throw new LinkError('That link expired before it finished.');
      }

      const accounts = await list<TlAccount>(access, '/data/v1/accounts');
      const cards = await list<TlCard>(access, '/data/v1/cards').catch(() => [] as TlCard[]);
      const ownNames = [...accounts, ...cards].map((a) => a.display_name ?? '').filter(Boolean);
      const to = toIsoDay(now());
      const from = toIsoDay(new Date(now().getTime() - HISTORY_DAYS * 86_400_000));

      const linked: LinkedAccount[] = [];
      const txns: Txn[] = [];
      const pull = async (kind: 'accounts' | 'cards', id: string): Promise<{ balance: Pence | null; txns: TlTxn[] }> => {
        const [bal] = await list<TlBalance>(access, `/data/v1/${kind}/${id}/balance`).catch(() => [] as TlBalance[]);
        const items = await list<TlTxn>(access, `/data/v1/${kind}/${id}/transactions?from=${from}&to=${to}`).catch(() => [] as TlTxn[]);
        // (A card's figure is read by trueLayerCardBalance: owed unless the data proves it is in credit.)
        if (kind === 'cards') return { balance: bal ? trueLayerCardBalance(bal) : null, txns: items };
        return { balance: bal?.current !== undefined ? toMinor(bal.current) : null, txns: items };
      };

      for (const a of accounts) {
        const used = (a.account_type ?? 'TRANSACTION').toUpperCase() === 'TRANSACTION';
        const got = await pull('accounts', a.account_id);
        const own = used ? tlOwnDetails(a.account_number) : undefined; // task 11.2: a current account's own details, in memory only
        linked.push({ id: a.account_id, name: a.display_name ?? 'Account', type: a.account_type ?? 'TRANSACTION', currency: a.currency ?? 'GBP', balance: got.balance, used, ...(own ? { own } : {}) });
        if (used) txns.push(...got.txns.map((t) => mapTrueLayerTxn(t, ownNames, { id: a.account_id, card: false })));
      }
      for (const c of cards) {
        const got = await pull('cards', c.account_id);
        const issuer = c.provider?.display_name?.trim();
        linked.push({ id: c.account_id, name: c.display_name ?? 'Card', type: 'CREDIT_CARD', currency: c.currency ?? 'GBP', balance: got.balance, used: true, ...(issuer ? { issuer } : {}) });
        const name = cardNameOf(c.display_name, issuer);
        txns.push(...got.txns.map((t) => mapTrueLayerTxn(t, ownNames, { id: c.account_id, card: true, ...(name ? { name } : {}) })));
      }
      if (linked.length === 0) throw new LinkError("Your bank linked, but I couldn't see any accounts.");

      const seen = new Set<string>();
      const consentEnd = await readConsentEnd(access); // run 9 task 21.2: UNVERIFIED until Terra T-B4 sandbox check
      return {
        provider: 'truelayer',
        institution: accounts[0]?.provider?.display_name ?? cards[0]?.provider?.display_name ?? 'your bank',
        currency: 'GBP',
        accounts: linked,
        txns: (cfg.live ? (x: Txn[]) => x : oneCopyAcrossAccounts)(txns.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)))),
        ...(refresh ? { credential: refresh } : {}),
        ownNames,
        ...(consentEnd ? { consentExpiresAt: consentEnd } : {}),
      };
    },

    async sync(i) {
      if (!cfg) throw new SyncError('UK bank linking is not set up.');
      let access: string;
      let rotated: string | undefined;
      try {
        const tokens = await fetchJson<{ access_token: string; refresh_token?: string }>(f, `${authBase}/connect/token`, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            grant_type: 'refresh_token', client_id: cfg.clientId, client_secret: cfg.clientSecret, refresh_token: i.credential,
          }),
        });
        access = tokens.access_token;
        if (tokens.refresh_token && tokens.refresh_token !== i.credential) rotated = tokens.refresh_token;
      } catch (err) {
        throw sortOut(err, 'token');
      }
      // The old token is dead the moment a new one is issued: keep the new one before anything else can fail.
      if (rotated) await i.onCredential?.(rotated);
      if (!access) throw new SyncError('TrueLayer sent no access token');

      const get = async <T>(path: string): Promise<T[]> => {
        try { return await list<T>(access, path); } catch (err) { throw sortOut(err, 'data'); }
      };
      const range = `from=${i.from}&to=${encodeURIComponent(trueLayerTo(i.to, i.now ?? now()))}`;
      const txns: Txn[] = [];
      const failedAccounts: (number | undefined)[] = [];
      const failedCodes = new Set<string>();
      let pendingComplete = true;
      for (const a of i.accounts) {
        const kind = a.type === 'CREDIT_CARD' ? 'cards' : 'accounts';
        const cardName = kind === 'cards' ? cardNameOf(a.name, a.issuer) : undefined;
        // One account the bank cannot read (a closed card answering 404, a timeout) never stops the others. Its pending payments
        // were not read either, so the pending list is not complete. A consent that has ended still ends the whole sync.
        try {
          txns.push(...(await get<TlTxn>(`/data/v1/${kind}/${a.id}/transactions?${range}`)).map((t) => mapTrueLayerTxn(t, i.ownNames, { id: a.id, card: kind === 'cards', ...(cardName ? { name: cardName } : {}) })));
        } catch (err) {
          if (err instanceof ConsentError) throw err;
          failedAccounts.push(err instanceof SyncError ? err.status : undefined);
          if (err instanceof SyncError && err.code) failedCodes.add(err.code);
          pendingComplete = false;
          continue;
        }
        try {
          txns.push(...(await get<TlTxn>(`/data/v1/${kind}/${a.id}/transactions/pending`)).map((t) => mapTrueLayerPending(t, a.id, i.ownNames, kind === 'cards', cardName)));
        } catch (err) {
          if (err instanceof ConsentError) throw err;
          pendingComplete = false; // not every bank offers pending payments: the booked ones still count
        }
      }
      // BALANCE_ENABLED=1 only (i.balances): each account's balance, the same call the link makes (a card's is owed, so negative).
      // FAIL-SAFE: an account whose balance cannot be read is left out; the sync itself never fails for it.
      const balances: { id: string; balance: Pence | null; currency: string }[] = [];
      if (i.balances) {
        for (const a of i.accounts) {
          const card = a.type === 'CREDIT_CARD';
          try {
            const [bal] = await list<TlBalance>(access, `/data/v1/${card ? 'cards' : 'accounts'}/${a.id}/balance`);
            if (!bal) continue;
            const minor = typeof bal.current === 'number' ? toMinor(bal.current) : null;
            // (Second review, finding 3: a card is owed unless the data proves it is in credit: trueLayerCardBalance.)
            balances.push({ id: a.id, balance: card ? trueLayerCardBalance(bal) : minor, currency: bal.currency ?? 'GBP' });
          } catch { /* left out: the held balance stays */ }
        }
      }
      const seen = new Set<string>();
      const consentEnd = await readConsentEnd(access); // run 9 task 21.2: UNVERIFIED until Terra T-B4 sandbox check
      return {
        ...(balances.length > 0 ? { balances } : {}),
        txns: (cfg.live ? (x: Txn[]) => x : oneCopyAcrossAccounts)(txns.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)))),
        ...(cfg.live ? {} : { sandboxMock: true as const }),
        pendingComplete,
        ...(consentEnd ? { consentExpiresAt: consentEnd } : {}),
        currency: 'GBP',
        ...(rotated ? { credential: rotated } : {}),
        ...(failedAccounts.length > 0 ? { failedAccounts } : {}),
        ...(failedCodes.size > 0 ? { failedCodes: [...failedCodes] } : {}),
      };
    },

    /**
     * "Delete my data": the refresh token is exchanged for an access token, then TrueLayer is asked to delete the credential
     * (DELETE {auth}/api/delete with the access token). UNVERIFIED against the live API: the path and the refresh-first step follow
     * TrueLayer's "Delete credentials" docs as remembered, and are covered by a mocked test only. A token that is already dead
     * (invalid_grant) means the consent is already gone, which is what was asked for. Never logs a token.
     */
    async revoke(credential) {
      if (!cfg) throw new SyncError('UK bank linking is not set up.');
      let access: string;
      try {
        const tokens = await fetchJson<{ access_token?: string }>(f, `${authBase}/connect/token`, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ grant_type: 'refresh_token', client_id: cfg.clientId, client_secret: cfg.clientSecret, refresh_token: credential }),
        });
        access = tokens?.access_token ?? '';
      } catch (err) {
        if (sortOut(err, 'token') instanceof ConsentError) return;
        throw new SyncError('TrueLayer could not be reached');
      }
      if (!access) throw new SyncError('TrueLayer sent no access token');
      try {
        await fetchJson<unknown>(f, `${authBase}/api/delete`, { method: 'DELETE', headers: { authorization: `Bearer ${access}` } });
      } catch (err) {
        const status = errorStatus(err);
        throw new SyncError(status ? `TrueLayer answered ${status}` : 'TrueLayer could not be reached', status);
      }
    },
  };
}

/**
 * Second review (17 Nov 2026, finding 3): a TrueLayer card's balance as Stash keeps it (negative = owed, positive = in credit).
 * TrueLayer documents a card's `current` as the amount spent on the card (positive when owed) but does not say what sign a card IN
 * CREDIT has, and a provider that sends an owed card as negative would otherwise show debt as "£X in credit". So a card is in credit
 * only when the data PROVES it: `available` greater than `credit_limit` (both given), and then by exactly that difference. Anything
 * else is owed (or nothing), exactly as before the accounts work: -|current|. Plaid documents the sign and keeps its own reading
 * (bank/plaid.ts plaidBalance).
 */
export function trueLayerCardBalance(bal: Pick<TlBalance, 'current' | 'available' | 'credit_limit'>): Pence | null {
  const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
  if (num(bal.available) && num(bal.credit_limit) && toMinor(bal.available) > toMinor(bal.credit_limit)) return toMinor(bal.available) - toMinor(bal.credit_limit);
  if (!num(bal.current)) return null;
  const owed = Math.abs(toMinor(bal.current));
  return owed === 0 ? 0 : -owed;
}
