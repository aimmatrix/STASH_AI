// Plaid (UK), run 8 task 18.3: chosen only with BANK_PROVIDER_GB=plaid (bank/countries.ts providerFor); TrueLayer stays the UK
// default and Mono stays for Nigeria. Built from Plaid's public docs (read 14 Nov 2026, pages listed in
// reports/PHASE-18-notes-18.3.md) and tested on recorded-shape fixtures. 16 Nov 2026: run for real against Plaid's SANDBOX with the
// demo's keys (scripts/plaid-sandbox-check.ts, `npm run check:plaid`): start, exchange, accounts, Auth sort codes, history, sync and
// /item/remove all work at Royal Bank of Plaid. The per-link completion_redirect_uri (/link/<token>/back) is accepted as is: Hosted
// Link's completion address does not need to be on the dashboard's Allowed redirect URIs (that list is for `redirect_uri`, unused
// here). Production (real UK banks) is not tried yet: it needs Plaid's production approval.
//
// The flow, polling only (no webhooks, so there is nothing unverified to accept):
//   start   POST /link/token/create with `hosted_link` (Plaid's hosted Link page, opened from the chat), GB, transactions (365 days)
//           and Auth where the bank supports it (required_if_supported_products: a bank without Auth can still be linked). The
//           link_token rides in `meta`; Plaid sends the person back to `completion_redirect_uri` (our /link/<token>/back) whether
//           they finished or left.
//   finish  POST /link/token/get -> the session's public_token (results.item_add_results, else the older on_success);
//           POST /item/public_token/exchange -> the access_token (the credential, sealed by bank/state.ts, never logged);
//           POST /accounts/balance/get (accounts, balances, item.consent_expiration_time -> LinkedBank.consentExpiresAt);
//           POST /auth/get (numbers.bacs: the sort code and account number for "how to pay me", in memory only, as task 11.2);
//           POST /transactions/sync with no cursor (the history).
//   sync    POST /transactions/sync with no cursor, every time: Plaid hands back the Item's whole current list, so a pending payment
//           missing from it is gone (pendingComplete) and nothing needs a stored cursor beside the credential. Rows are kept to the
//           asked days and the linked accounts.
//   revoke  POST /item/remove ("delete my data", and a link finished by someone who has gone or opted out).
//
// Plaid amounts are POSITIVE for money OUT (all products but Income), so the sign is flipped for Txn. "Needs approving again"
// (ITEM_LOGIN_REQUIRED and the other ITEM_ERRORs that only the person can fix) is a ConsentError, which starts task 18.1's grace
// period; a bank or Plaid outage (INSTITUTION_DOWN, INSTITUTION_NOT_RESPONDING, API_ERROR, a timeout) is a SyncError and never does.
import { createHash } from 'node:crypto';
import type { CountryCode, CurrencyCode, IsoDay, Pence, TimeZone, Txn } from '../types';
import { toLocalIsoDay } from '../clock';
import { cardNameOf, mapTrueLayerTxn, tlOwnDetails, type TlAccountRef, type TlTxn } from './truelayer';
import { refInText } from '../engine/splitMatch';
import { distinctive } from './banks';
import { namesInstitution } from '../engine/moves';
import { featureOn, northAmericaBanksOn } from '../features';
import { COUNTRIES } from './countries';
import { ConsentError, errorBody, errorStatus, fetchJson, LinkError, SyncError, type BankProvider, type Fetch, type LinkedAccount } from './types';

// Security run S1.1 (P3; since owner answer 192 of 16 Nov 2026 "Stash never moves money without your approval at your bank", and
// this adapter still never builds a payment: that is bank/plaidPayments.ts alone, behind SEND_MONEY_ENABLED=1): read-only by construction. Every Plaid request goes through `post` below
// (createPlaidPost), which refuses, BEFORE any network call, a path that is not on PLAID_ALLOWED_PATHS or a link request whose product
// lists hold anything not on PLAID_ALLOWED_PRODUCTS. FAIL-SAFE: a path or product not on the list is refused, never passed through.
// There is no "unsure" for money movement: Plaid's payment_initiation, transfer, bank_transfer, signal and processor products are never
// on either list (test/readOnlyBank.spec.ts pins both lists and scans src/ for any other Plaid path).
/** Every Plaid path the code calls today. The /sandbox/* tools and /transactions/refresh are used only by brain/sandboxTransfers.ts and
 * scripts/plaid-sandbox-check.ts, against Plaid's sandbox. /item/get is read-only and named by the security brief. */
export const PLAID_ALLOWED_PATHS: ReadonlySet<string> = new Set([
  '/link/token/create',
  '/link/token/get',
  '/item/public_token/exchange',
  '/item/get',
  '/item/remove',
  '/accounts/get',
  '/accounts/balance/get',
  '/auth/get',
  '/transactions/sync',
  '/transactions/refresh',
  '/sandbox/public_token/create',
  '/sandbox/transactions/create',
]);
/** The only products a link request may name (products, optional_products, required_if_supported_products,
 * additional_consented_products). All three are reads. */
export const PLAID_ALLOWED_PRODUCTS: ReadonlySet<string> = new Set(['transactions', 'auth', 'balance']);
/** Words that mark a Plaid money-movement or third-party product. Refused even if one were ever added to the allow-list by mistake. */
const PLAID_MONEY_WORDS = /payment|transfer|signal|processor/i;
const PRODUCT_FIELDS = ['products', 'optional_products', 'required_if_supported_products', 'additional_consented_products'] as const;

/** Why a Plaid request is refused, or null when it is allowed. Pure, so the guard test can call it directly. */
export function plaidRequestProblem(path: string, body: Record<string, unknown>): string | null {
  if (!PLAID_ALLOWED_PATHS.has(path) || PLAID_MONEY_WORDS.test(path)) return 'Plaid path not allowed';
  for (const field of PRODUCT_FIELDS) {
    const v = body[field];
    if (v === undefined) continue;
    if (!Array.isArray(v)) return 'Plaid product list not allowed';
    for (const p of v) if (typeof p !== 'string' || !PLAID_ALLOWED_PRODUCTS.has(p) || PLAID_MONEY_WORDS.test(p)) return 'Plaid product not allowed';
  }
  return null;
}

/**
 * The one way the adapter talks to Plaid: a JSON POST, the keys in Plaid's headers, the access token in the body (never in a URL).
 * Refuses (throws, without calling fetch) anything plaidRequestProblem names. The refusal text never carries the body or a key.
 */
export function createPlaidPost(cfg: PlaidConfig | null, f: Fetch = fetch) {
  const base = cfg?.production ? 'https://production.plaid.com' : 'https://sandbox.plaid.com';
  return <T>(path: string, body: Record<string, unknown>): Promise<T> => {
    const problem = plaidRequestProblem(path, body);
    if (problem) return Promise.reject(new Error(problem));
    return fetchJson<T>(f, `${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'PLAID-CLIENT-ID': cfg?.clientId ?? '', 'PLAID-SECRET': cfg?.secret ?? '' },
      body: JSON.stringify(body),
    });
  };
}

/**
 * Security run S1.4: Plaid's Auth product (the account's sort code and number) is asked for, and /auth/get called, only with
 * SPLIT_ENABLED=1, the one feature that uses those numbers ("Use your Monzo account ending 4821?" for a split). Not a new switch: it
 * follows SPLIT_ENABLED. FAIL-SAFE: unset (or anything but '1'), the link asks for transactions only and no account number is read.
 */
export function plaidAsksForAuth(env: Record<string, string | undefined> = process.env): boolean {
  return featureOn(env, 'SPLIT_ENABLED');
}

export interface PlaidConfig { clientId: string; secret: string; production: boolean }

/** PLAID_CLIENT_ID and PLAID_SECRET, both needed; PLAID_ENV=production for real banks, anything else is Plaid's sandbox. */
export function plaidConfig(env: Record<string, string | undefined>): PlaidConfig | null {
  const clientId = env.PLAID_CLIENT_ID?.trim();
  const secret = env.PLAID_SECRET?.trim();
  if (!clientId || !secret) return null;
  return { clientId, secret, production: env.PLAID_ENV?.trim().toLowerCase() === 'production' };
}

/** Plaid's client_user_id: a stable hash of the internal id, never a name, phone or email (bank linking and send money share it). */
export function plaidUserRef(userId: string): string {
  return createHash('sha256').update(`stash-plaid|${userId}`).digest('hex').slice(0, 32);
}

/** Plaid's address: production for real banks, else the sandbox. */
export function plaidBase(cfg: PlaidConfig | null): string {
  return cfg?.production ? 'https://production.plaid.com' : 'https://sandbox.plaid.com';
}

const HISTORY_DAYS = 365;
/** /transactions/sync page size (Plaid allows 1 to 500). */
const PAGE_SIZE = 500;
/** A stop against a provider that never says "last page". */
const MAX_PAGES = 40;
/** Plaid: a TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION means restarting the whole loop from its first cursor. */
const MAX_RESTARTS = 2;
const LONG_DAY = 'Europe/London';

/** Plaid's error body (every ITEM_ERROR and INSTITUTION_ERROR answers HTTP 400; the code, not the status, says which). */
interface PlaidErrorBody { error_type?: string; error_code?: string }

/**
 * ITEM_ERROR codes that only the person can put right, at their bank or by linking again: the consent ended or was withdrawn, the
 * login changed, the accounts were taken away. ITEM_LOGIN_REQUIRED is what an expired UK consent becomes (Plaid's OAuth guide).
 */
export const PLAID_CONSENT_CODES: ReadonlySet<string> = new Set([
  'ITEM_LOGIN_REQUIRED', 'ACCESS_NOT_GRANTED', 'INSUFFICIENT_CREDENTIALS', 'INVALID_CREDENTIALS', 'INVALID_UPDATED_USERNAME',
  'ITEM_LOCKED', 'ITEM_NOT_FOUND', 'PASSWORD_RESET_REQUIRED', 'USER_SETUP_REQUIRED', 'NO_ACCOUNTS', 'USER_PERMISSION_REVOKED',
]);

const plaidCode = (err: unknown): string => String((errorBody(err) as PlaidErrorBody | null)?.error_code ?? '');

/**
 * A failed Plaid call as the sync sees it: the person's consent (they must link again) or something that may pass. Only an ITEM_ERROR
 * whose code is in PLAID_CONSENT_CODES is consent; an outage (INSTITUTION_ERROR), an API_ERROR, a rate limit, a timeout or anything
 * unknown is a SyncError. The message carries the status and Plaid's code only, never a token or a URL.
 */
export function plaidFailure(err: unknown): ConsentError | SyncError {
  if (err instanceof ConsentError || err instanceof SyncError) return err;
  const body = errorBody(err) as PlaidErrorBody | null;
  if (body?.error_type === 'ITEM_ERROR' && PLAID_CONSENT_CODES.has(String(body.error_code))) return new ConsentError();
  const status = errorStatus(err);
  const code = /^[A-Z_]{1,64}$/.test(String(body?.error_code ?? '')) ? ` (${body!.error_code})` : '';
  return new SyncError(status ? `Plaid answered ${status}${code}` : 'Plaid could not be reached', status);
}

export interface PlaidAccount {
  account_id: string; name?: string; official_name?: string | null; mask?: string | null;
  type?: string; subtype?: string | null;
  balances?: { available?: number | null; current?: number | null; iso_currency_code?: string | null };
}
interface PlaidItem { institution_name?: string | null; consent_expiration_time?: string | null }

export interface PlaidTxn {
  transaction_id: string; account_id: string;
  /** Positive = money OUT of the account (Plaid's convention); negative = money in. */
  amount: number;
  iso_currency_code?: string | null;
  /** Posted day (or the day it happened, while pending), YYYY-MM-DD. */
  date: string;
  datetime?: string | null; authorized_date?: string | null; authorized_datetime?: string | null;
  pending?: boolean; pending_transaction_id?: string | null;
  name?: string | null; merchant_name?: string | null; original_description?: string | null;
  /** European banks: 'purchase', 'direct debit', 'standing order', 'atm', ... (null elsewhere). */
  transaction_code?: string | null;
  /** Plaid's category, v2 (16 Nov 2026 sandbox): primary 'TRANSFER_OUT', detailed 'TRANSFER_OUT_SAVINGS'. */
  personal_finance_category?: { primary?: string | null; detailed?: string | null } | null;
  /**
   * Who the money went to or came from, when Plaid knows: { name, type: 'merchant' | 'financial_institution' | 'payment_app' | ... }.
   * Empty for a payment to a person in the sandbox. Never logged.
   */
  counterparties?: { name?: string | null; type?: string | null }[] | null;
  /**
   * The bank's payment details (16 Nov 2026 sandbox: every field null; filled by some European banks). There is no `reference`:
   * the field is `reference_number`. Never logged.
   */
  payment_meta?: { payee?: string | null; payer?: string | null; by_order_of?: string | null; reference_number?: string | null } | null;
}

/**
 * Plaid's European transaction_code, as the TrueLayer category the shared mapper reads (truelayer.ts typeOf). A row with no code (Plaid
 * leaves it null for some banks, and for every sandbox-made row) is read from its personal_finance_category (noCodeCategory below).
 */
const CODE_TO_CATEGORY: Record<string, string> = {
  adjustment: 'CORRECTION', atm: 'ATM', 'bank charge': 'FEE_CHARGE', 'bill payment': 'BILL_PAYMENT', cash: 'CASH',
  cashback: 'CASHBACK', cheque: 'CHEQUE', 'direct debit': 'DIRECT_DEBIT', interest: 'INTEREST', purchase: 'PURCHASE',
  'standing order': 'STANDING_ORDER', transfer: 'TRANSFER',
};

/**
 * Plaid's v2 categories that say money in is cash or a cheque paid in, or a loan or cash advance paid out to them (Plaid's public
 * taxonomy: TRANSFER_IN_DEPOSIT, TRANSFER_IN_CASH_ADVANCES_AND_LOANS). Not from a person: a plain credit (bacs), never "Is this from
 * Alex?" or a split repayment by name.
 */
const PLAIN_CREDIT_DETAILED = new Set(['TRANSFER_IN_DEPOSIT', 'TRANSFER_IN_CASH_ADVANCES_AND_LOANS']);
/** Wording that says how the bank sent it, at the start of the text ('STANDING ORDER TO J SMITH RENT', 'DIRECT DEBIT EE'). */
const STANDING_ORDER_TEXT = /^\s*STANDING ORDER\b/i;
const DIRECT_DEBIT_TEXT = /^\s*DIRECT DEBIT\b/i;

/**
 * Run 10 task 27.3 (always on, Plaid only): the category a row with NO transaction_code is read as, from Plaid's own category (v2, as
 * the 16 Nov 2026 sandbox gave it: tests/fixtures/plaid-sandbox-transfers.json) and the bank's wording:
 *  - a cash machine withdrawal (detailed TRANSFER_OUT_WITHDRAWAL) is 'ATM' (cash), never a transfer (B2);
 *  - a loan or card payment (primary LOAN_PAYMENTS: LOAN_PAYMENTS_CREDIT_CARD_PAYMENT, ..._MORTGAGE_PAYMENT, ...) is 'BILL_PAYMENT'
 *    (a faster_payment), so a card payoff pairs with and waits for its card's credit, and a loan or mortgage is spending by the lender
 *    words (engine/moves.ts). It was a card purchase, so the payoff AND the card's purchases were both counted (B3);
 *  - 'STANDING ORDER ...' / 'DIRECT DEBIT ...' wording is that payment type (a bill candidate, engine/recurring.ts), not a card purchase,
 *    only when Plaid does NOT call it a transfer: a standing order Plaid files under TRANSFER_IN / TRANSFER_OUT stays a bank transfer, so a
 *    monthly standing order between two of their own linked accounts still pairs as one move (OWN_PAIR_RULE pairs transfers only; review
 *    of 993bb6cb, finding 1);
 *  - a cash or cheque deposit, or a loan paid out to them, is '' here and a plain credit (mapPlaidTxn, PLAIN_CREDIT_DETAILED);
 *  - any other TRANSFER_IN / TRANSFER_OUT is a bank transfer ('TRANSFER'), as since 16 Nov (d5c2f39c); everything else '' as before.
 * FAIL-SAFE: every one of these still counts money out as spending (or waits for a linked card's credit, then counts); none hides it.
 */
function noCodeCategory(t: PlaidTxn): string {
  const primary = String(t.personal_finance_category?.primary ?? '').toUpperCase();
  const detailed = String(t.personal_finance_category?.detailed ?? '').toUpperCase();
  const out = t.amount > 0;
  const text = t.name ?? t.original_description ?? '';
  if (out && detailed === 'TRANSFER_OUT_WITHDRAWAL') return 'ATM';
  if (out && primary === 'LOAN_PAYMENTS') return 'BILL_PAYMENT';
  const transfer = primary.startsWith('TRANSFER_');
  if (out && !transfer && STANDING_ORDER_TEXT.test(text)) return 'STANDING_ORDER';
  if (out && !transfer && DIRECT_DEBIT_TEXT.test(text)) return 'DIRECT_DEBIT';
  if (PLAIN_CREDIT_DETAILED.has(detailed)) return '';
  return transfer ? 'TRANSFER' : '';
}

/**
 * Review of 993bb6cb, finding 3: may this row name one of their own accounts (bank/own.ts namesOwn)? Money in: always. Money out: only a row that can be a move: a
 * transfer or standing order code, or with no code a TRANSFER_IN / TRANSFER_OUT category, or (no code and no category, as before) any
 * row. Never a fee, a loan or card payment, a purchase or pay: 'CLUB LLOYDS MONTHLY FEE' with an account whose official name is 'Club
 * Lloyds' is a fee, counted. FAIL-SAFE (money out): a row that may not name an own account is read by the usual rules, never hidden.
 */
const MOVE_CODES = new Set(['transfer', 'standing order']);
function mayNameOwn(t: PlaidTxn): boolean {
  // Money IN may always name an own account (review round 2): a credit "FROM EASY SAVER" read past its own name would be counted as
  // income, the unsafe way for money in. Only money out is limited, where a miss leaves the payment counted (the safe way).
  if (t.amount <= 0) return true;
  const code = String(t.transaction_code ?? '').trim().toLowerCase();
  if (code) return MOVE_CODES.has(code);
  const primary = String(t.personal_finance_category?.primary ?? '').toUpperCase();
  return !primary || primary.startsWith('TRANSFER_');
}

/**
 * Run 10 task 27.4 (always on, Plaid only): who the money went to or came from, in order: Plaid's merchant_name, then the bank's
 * payee (money out) or payer (money in) from payment_meta, then the first named counterparty. Undefined when none says. It becomes
 * the payment's counterparty (what the engine reads beside the description). Never logged.
 */
export function plaidCounterparty(t: PlaidTxn): string | undefined {
  const meta = t.amount > 0 ? t.payment_meta?.payee : t.payment_meta?.payer;
  const first = (t.counterparties ?? []).find((c) => typeof c?.name === 'string' && c.name.trim())?.name;
  return [t.merchant_name, meta, first].map((x) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim() : '')).find(Boolean);
}

/** A split share's own reference as written in a bank's reference ('STASH-AB12', 'STASH AB12', 'stashab12'). */
const STASH_REF = /(?<![A-Z0-9])STASH[\s-]?([A-Z0-9]{4})(?![A-Z0-9])/i;

/**
 * Run 10 task 27.4: a split repayment's reference ('STASH-AB12', split/rails.ts paymentReference) when it arrives only in Plaid's
 * payment_meta.reference_number, added to the description so engine/splitMatch.ts can read it. Only a Stash reference is added: any
 * other reference would change how the payee reads (a person's name followed by 'RENT NOV' no longer reads as a person) and the split
 * rules read nothing else. Nothing is added when the description already carries it.
 */
function withStashReference(description: string | undefined, t: PlaidTxn): string | undefined {
  const m = STASH_REF.exec(String(t.payment_meta?.reference_number ?? ''));
  if (!m) return description;
  const ref = `STASH-${m[1].toUpperCase()}`;
  if (description && refInText(description, ref)) return description;
  return description ? `${description} ${ref}` : ref;
}

const validStamp = (s: string | null | undefined): s is string => !!s && Number.isFinite(Date.parse(s));

/**
 * The day a payment belongs to, in the person's time zone: when it was authorised (the day they spent, which a pending payment and
 * its booked copy share), else when it posted. A timestamp is turned into their local day; a bare date is already a calendar day.
 */
export function plaidDay(t: PlaidTxn, tz: TimeZone = LONG_DAY): IsoDay {
  if (validStamp(t.authorized_datetime)) return toLocalIsoDay(new Date(t.authorized_datetime), tz);
  if (t.authorized_date) return t.authorized_date;
  if (validStamp(t.datetime)) return toLocalIsoDay(new Date(t.datetime), tz);
  return t.date;
}

/**
 * Open item C1 (task 27.6, owner question 7; ACCOUNT_MASK_ENABLED=1 only): each account's `mask`, the last digits Plaid shows (never a
 * full account number, so not a bank detail under task 11.2's rule). Only masks of 3 or 4 digits: a 2-digit mask would match a stranger's
 * account one time in a hundred. Unset: [] and nothing is kept.
 */
export function plaidOwnMasks(accounts: readonly Pick<PlaidAccount, 'mask'>[], env: Record<string, string | undefined> = process.env): string[] {
  if (!featureOn(env, 'ACCOUNT_MASK_ENABLED')) return [];
  const out: string[] = [];
  for (const a of accounts) {
    const m = String(a.mask ?? '').trim();
    if (/^\d{3,4}$/.test(m) && !out.includes(m)) out.push(m);
  }
  return out;
}

/**
 * Open item C1: the 8-digit account number in a transfer's text ("FASTER PAYMENT TO 12345678", "TFR 20-00-00 87654321") when it ends with
 * one of the person's own masks, else undefined. Two account numbers in the text: unsure, undefined (FAIL-SAFE: counted as before).
 */
export function ownNumberIn(text: string, masks: readonly string[]): string | undefined {
  if (masks.length === 0) return undefined;
  const numbers = text.match(/(?<!\d)\d{8}(?!\d)/g) ?? [];
  if (numbers.length !== 1) return undefined;
  return masks.some((m) => numbers[0].endsWith(m)) ? numbers[0] : undefined;
}

/**
 * One Plaid transaction in the engine's shape. The sign is flipped (Plaid: + is money out; Txn: + is money in). How it is read
 * (card, direct debit, refund, a person's transfer) is the TrueLayer mapper's, fed Plaid's European transaction_code as the category,
 * so the two UK providers read a payment the same way. A pending row keeps its own id as `ref`; its booked copy carries the same value
 * in pending_transaction_id, so bank/sync.ts lands them as one payment, exactly as TrueLayer's pending rows are handled.
 */
export function mapPlaidTxn(t: PlaidTxn, ownNames: string[] = [], account?: TlAccountRef, tz: TimeZone = LONG_DAY, ownMasks: readonly string[] = []): Txn {
  const primary = String(t.personal_finance_category?.primary ?? '').toUpperCase();
  const detailed = String(t.personal_finance_category?.detailed ?? '').toUpperCase();
  const code = CODE_TO_CATEGORY[String(t.transaction_code ?? '').toLowerCase()];
  // 27.3: a deposit or a loan paid out to them, with no code: a plain credit (not a person's payment, not a transfer).
  const plainCredit = code === undefined && t.amount < 0 && PLAIN_CREDIT_DETAILED.has(detailed);
  const who = plaidCounterparty(t);
  const asTl: TlTxn = {
    transaction_id: t.transaction_id,
    timestamp: '1970-01-01T00:00:00Z', // unused: the day is plaidDay's
    // Never the payee or payer (review of 993bb6cb, finding 2): those stay in `counterparty` only, which no model is shown.
    description: withStashReference((t.name ?? t.original_description ?? t.merchant_name ?? '').trim() || undefined, t) ?? 'Unknown',
    amount: Math.abs(t.amount),
    transaction_type: t.amount > 0 ? 'DEBIT' : 'CREDIT',
    transaction_category: code ?? noCodeCategory(t),
    ...(who ? { merchant_name: who } : {}),
    ...(primary.startsWith('TRANSFER_') && !plainCredit ? { transaction_classification: ['Transfers'] } : {}),
  };
  // Money out: only own names that stand as whole words (a miss leaves it counted, the safe way). Money in keeps matching a name
  // anywhere in its text, as before (review round 4: 'FROM EASYSAVER' read past 'Saver' became counted income, the unsafe way).
  const names = !mayNameOwn(t) ? [] : t.amount > 0 ? wholeWordNames(`${asTl.description ?? ''} ${asTl.merchant_name ?? ''}`, ownNames) : ownNames;
  // Open item C1: money out by transfer, naming no person or shop, to an account number ending with one of their own masks: their own.
  const ownNumber = t.amount > 0 && mayNameOwn(t) && !who ? ownNumberIn(asTl.description ?? '', ownMasks) : undefined;
  if (ownNumber) names.push(ownNumber);
  const base = mapTrueLayerTxn(asTl, names, account);
  const ref = t.pending ? t.transaction_id : t.pending_transaction_id ?? undefined;
  return {
    ...base,
    ...(plainCredit && base.type === 'faster_payment' ? { type: 'bacs' as const } : {}),
    id: `plaid_${t.transaction_id}`,
    date: plaidDay(t, tz),
    ...(ref ? { ref } : {}),
    ...(t.pending ? { pending: true } : {}),
  };
}

/** Words a bank's name carries besides the name itself ('Barclays Bank PLC', 'Nationwide Building Society'). */
const BANK_FILLER = new Set(['BANK', 'BANKING', 'PLC', 'LTD', 'LIMITED', 'UK', 'GB', 'BUILDING', 'SOCIETY', 'THE', 'OF', 'CO', 'GROUP']);

/**
 * Review round 3 (final review of 4ca96a36): is an account's official_name evidence that a payment naming it went to that account? Only
 * when it has two or more words, is distinctive (not only plain words such as 'Current Account'), and is more than a bank's own name:
 * an official name of 'Monzo', 'Nationwide' or 'Barclays Bank' is named by every payment to ANYONE at that bank ('TO NATIONWIDE
 * 12345678' must be asked about), and 'Saver' alone is part of other words and names. FAIL-SAFE: an official name not used leaves
 * the payment to the usual rules (counted, or asked), never hidden.
 */
function officialNameUsable(official: string): boolean {
  const words = official.toUpperCase().split(/[^A-Z0-9%&']+/).filter(Boolean);
  if (official.length <= 3 || words.length < 2 || !distinctive(official)) return false;
  const rest = words.filter((w) => !BANK_FILLER.has(w) && !namesInstitution(w));
  return rest.length > 0; // 'Club Lloyds' keeps 'Club'; 'Barclays Bank' keeps nothing
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/**
 * Review round 3 (money OUT only, review round 4): the own names this Plaid payment names as WHOLE words ('EASY SAVER' in 'TRANSFER TO EASY SAVER', never in 'TO
 * SQUEASY SAVER CLUB'). bank/own.ts namesOwn matches a name anywhere in the text (TrueLayer and Mono keep that); for Plaid only the
 * names that stand as whole words are passed to it. FAIL-SAFE: a name left out only leaves the payment to the usual rules.
 */
function wholeWordNames(text: string, ownNames: readonly string[]): string[] {
  return ownNames.filter((n) => {
    const name = n.replace(/\s+/g, ' ').trim();
    if (!name) return false;
    return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(name).replace(/ /g, '\\s+')}(?![\\p{L}\\p{N}])`, 'iu').test(text);
  });
}

/**
 * The person's own account names, so a payment naming one is a move between their accounts (bank/own.ts namesOwn; only on rows that
 * can be a move, mayNameOwn). Each account's `name`, as before, except a name that is one plain word ('Account', 'Card', 'Joint'),
 * which would match any text holding that word; and (run 10 task 27.6) its `official_name` ('Plaid Gold Standard 0% Interest
 * Checking') only when officialNameUsable says so, for used and unused accounts alike. Two-word plain names ('Current Account') stay, as before: two of their accounts
 * may both be called that, and a standing order between them names it (review of 993bb6cb, finding 1).
 */
export function plaidOwnNames(accounts: readonly Pick<PlaidAccount, 'name' | 'official_name'>[]): string[] {
  const out: string[] = [];
  const add = (n: string) => { if (!out.some((x) => x.toLowerCase() === n.toLowerCase())) out.push(n); };
  for (const a of accounts) {
    const name = (a.name ?? '').replace(/\s+/g, ' ').trim();
    if (name && (distinctive(name) || name.includes(' '))) add(name);
    const official = (a.official_name ?? '').replace(/\s+/g, ' ').trim();
    if (officialNameUsable(official)) add(official);
  }
  return out;
}

/** Which accounts feed the budget: current accounts (and the like) and credit cards; savings, ISAs, loans and investments do not. */
const SPENDING_SUBTYPES = new Set(['checking', 'cash management', 'prepaid', 'paypal', '']);
export function plaidAccountKind(a: Pick<PlaidAccount, 'type' | 'subtype'>): { used: boolean; type: string } {
  const type = String(a.type ?? '').toLowerCase();
  const subtype = String(a.subtype ?? '').toLowerCase();
  if (type === 'credit') return { used: true, type: 'CREDIT_CARD' };
  if (type === 'depository' && SPENDING_SUBTYPES.has(subtype)) return { used: true, type: 'TRANSACTION' };
  return { used: false, type: (subtype || type || 'other').toUpperCase() };
}

const toMinor = (major: number): Pence => Math.round(major * 100);

/**
 * An account's current balance in minor units as Stash keeps it: a credit account's positive balance is what is owed, so negative.
 * Review fix (17 Nov 2026, finding 8a): Plaid gives a credit account in credit as a NEGATIVE current balance (the lender owes them);
 * that is kept positive (in credit), never folded into "owed" as -Math.abs did.
 */
export function plaidBalance(a: PlaidAccount): Pence | null {
  const current = a.balances?.current;
  if (typeof current !== 'number' || !Number.isFinite(current)) return null;
  return plaidAccountKind(a).type === 'CREDIT_CARD' ? 0 - toMinor(current) : toMinor(current);
}

export function createPlaid(
  cfg: PlaidConfig | null,
  f: Fetch = fetch,
  o: { sleep?: (ms: number) => Promise<void>; pollTries?: number; env?: Record<string, string | undefined> } = {},
): BankProvider {
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const tries = Math.max(1, o.pollTries ?? 5);
  /** Read at each call, as bank/state.ts reads SPLIT_ENABLED for the payee offer, so the two can never disagree. */
  const asksForAuth = () => plaidAsksForAuth(o.env ?? process.env);
  /** Every Plaid call is a JSON POST through the read-only guard (createPlaidPost). */
  const post = createPlaidPost(cfg, f);

  /**
   * The Item's whole transaction list (no cursor): every page, restarted from the top when Plaid says the list changed mid-way.
   * `complete` is true only when Plaid says its update has run (INITIAL or HISTORICAL_UPDATE_COMPLETE): only then is a missing pending
   * payment really gone.
   */
  async function readAll(access: string): Promise<{ rows: PlaidTxn[]; complete: boolean; notReady: boolean }> {
    for (let attempt = 0; ; attempt++) {
      const rows = new Map<string, PlaidTxn>();
      let cursor: string | undefined;
      try {
        for (let page = 0; page < MAX_PAGES; page++) {
          const body = await post<{ added?: PlaidTxn[]; modified?: PlaidTxn[]; has_more?: boolean; next_cursor?: string; transactions_update_status?: string }>(
            '/transactions/sync', { access_token: access, count: PAGE_SIZE, ...(cursor ? { cursor } : {}) },
          );
          for (const t of [...(body?.added ?? []), ...(body?.modified ?? [])]) if (t?.transaction_id) rows.set(t.transaction_id, t);
          const status = String(body?.transactions_update_status ?? '');
          if (!body?.has_more || !body.next_cursor) {
            return { rows: [...rows.values()], complete: status === 'INITIAL_UPDATE_COMPLETE' || status === 'HISTORICAL_UPDATE_COMPLETE', notReady: status === 'NOT_READY' };
          }
          cursor = body.next_cursor;
        }
        throw new SyncError('Plaid kept paging');
      } catch (err) {
        if (plaidCode(err) === 'TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION' && attempt < MAX_RESTARTS) continue;
        throw err;
      }
    }
  }

  /** Best effort: an Item made by a link that then failed is removed, so nothing is left reading their bank. */
  const drop = async (access: string): Promise<void> => {
    try { await post('/item/remove', { access_token: access }); } catch { /* the link failed anyway; nothing to tell */ }
  };

  return {
    id: 'plaid',
    label: 'Plaid',
    configured: cfg !== null,

    async start(i) {
      if (!cfg) throw new LinkError('UK bank linking is not set up yet.', false);
      // NORTH_AMERICA_BANKS_ENABLED=1: Canadian and US banks too (English Link; a GB link is exactly as before). Unset: UK only.
      const northAmerica = (i.country === 'CA' || i.country === 'US') && northAmericaBanksOn();
      if (i.country !== 'GB' && !northAmerica) throw new LinkError('Plaid links UK banks only here.', false);
      const body = await post<{ link_token?: string; hosted_link_url?: string }>('/link/token/create', {
        client_name: 'Stash',
        language: 'en',
        country_codes: [i.country],
        // Plaid asks for no personal data here: a stable hash of the internal id, never a name, phone or email.
        user: { client_user_id: plaidUserRef(i.userId) },
        products: ['transactions'],
        // S1.4: Auth only when splits can use it (same key order as before, so with SPLIT_ENABLED=1 the body is unchanged).
        ...(asksForAuth() ? { required_if_supported_products: ['auth'] } : {}),
        transactions: { days_requested: HISTORY_DAYS },
        hosted_link: { completion_redirect_uri: i.callbackUrl },
      });
      if (!body?.hosted_link_url || !body.link_token) throw new LinkError("Plaid didn't give me a link. Try again in a minute.");
      // The country rides with the link (CA/US only, so a UK link's meta is as before): finish reads the accounts in its currency.
      return { url: body.hosted_link_url, meta: { link_token: body.link_token, ...(northAmerica ? { country: i.country } : {}) } };
    },

    async finish(i) {
      if (!cfg) throw new LinkError('UK bank linking is not set up yet.', false);
      const linkToken = i.meta?.link_token;
      if (!linkToken) throw new LinkError("I couldn't find the start of this link. Use the link again from the start.");
      // A CA or US link (start put the country in meta) reads its accounts in dollars; anything else is the UK, as before.
      const linkCountry: CountryCode = i.meta?.country === 'CA' || i.meta?.country === 'US' ? i.meta.country : 'GB';
      const home: CurrencyCode = COUNTRIES[linkCountry].currency;

      // Plaid sends them back whether they finished or left: the session itself says which.
      type Session = { finished_at?: string | null; results?: { item_add_results?: { public_token?: string; institution?: { name?: string } | null }[] }; on_success?: { public_token?: string } | null; exit?: { error?: unknown } | null };
      let publicToken: string | undefined;
      let institution: string | undefined;
      let finished: Session | undefined;
      for (let n = 0; n < tries && !publicToken; n++) {
        if (n > 0) await sleep(2000);
        let sessions: Session[];
        try {
          sessions = (await post<{ link_sessions?: Session[] }>('/link/token/get', { link_token: linkToken }))?.link_sessions ?? [];
        } catch {
          throw new LinkError("The bank link didn't finish. Try again in a minute.");
        }
        for (const s of [...sessions].reverse()) {
          const added = s.results?.item_add_results?.find((r) => r?.public_token);
          const token = added?.public_token ?? s.on_success?.public_token;
          if (token) { publicToken = token; institution = added?.institution?.name ?? undefined; break; }
          if (s.finished_at) finished ??= s;
        }
        if (!publicToken && finished) break;
      }
      if (!publicToken) {
        if (finished && !finished.exit?.error) throw new LinkError('You left before a bank was linked.');
        throw new LinkError("Your bank didn't finish the link.");
      }

      let access: string;
      try {
        access = (await post<{ access_token?: string }>('/item/public_token/exchange', { public_token: publicToken }))?.access_token ?? '';
      } catch {
        throw new LinkError('That link expired before it finished.');
      }
      if (!access) throw new LinkError('That link expired before it finished.');

      try {
        const tz = i.tz ?? LONG_DAY;
        let accounts: PlaidAccount[];
        let item: PlaidItem | null;
        try {
          const b = await post<{ accounts?: PlaidAccount[]; item?: PlaidItem }>('/accounts/balance/get', { access_token: access });
          accounts = b?.accounts ?? [];
          item = b?.item ?? null;
        } catch (err) {
          if (plaidFailure(err) instanceof ConsentError) throw err;
          // Live balances are a separate Plaid product: the cached list still names the accounts.
          const b = await post<{ accounts?: PlaidAccount[]; item?: PlaidItem }>('/accounts/get', { access_token: access });
          accounts = b?.accounts ?? [];
          item = b?.item ?? null;
        }
        // Task 11.2: the account's own sort code and number (Auth, where the bank supports it). Nothing else depends on it.
        // S1.4: read only with SPLIT_ENABLED=1; unset, /auth/get is never called and no account number is read.
        type Bacs = { account_id?: string; account?: string; sort_code?: string };
        const bacs: Bacs[] = !asksForAuth() ? [] : await post<{ numbers?: { bacs?: Bacs[] } }>('/auth/get', { access_token: access })
          .then((b) => b?.numbers?.bacs ?? [])
          .catch(() => [] as Bacs[]);

        let read = await readAll(access);
        for (let n = 1; n < tries && read.notReady; n++) { await sleep(3000); read = await readAll(access); }

        const bankName = (item?.institution_name ?? institution ?? '').trim() || 'your bank';
        const ownNames = plaidOwnNames(accounts);
        const ownMasks = plaidOwnMasks(accounts);
        // CA / US: an account in another currency (a US-dollar account at a Canadian bank) is refused, as Mono refuses a non-naira one,
        // and the new Item is removed (the catch below). A UK link reads exactly as before.
        if (linkCountry !== 'GB') {
          const other = accounts.map((a) => a.balances?.iso_currency_code).find((c) => !!c && c !== home);
          if (other) throw new LinkError(`That's a ${other} account. For now I can only work with accounts in ${home === 'CAD' ? 'Canadian' : 'US'} dollars.`);
        }
        const linked: LinkedAccount[] = [];
        const refs = new Map<string, TlAccountRef>();
        for (const a of accounts) {
          const kind = plaidAccountKind(a);
          const card = kind.type === 'CREDIT_CARD';
          // Plaid: a credit account's positive balance is what is owed, so it is money the person owes (negative), as TrueLayer's cards.
          const balance = plaidBalance(a);
          const n = bacs.find((x) => x.account_id === a.account_id);
          const own = kind.used && !card && n ? tlOwnDetails({ number: n.account, sort_code: n.sort_code }) : undefined;
          linked.push({
            id: a.account_id, name: a.name ?? (card ? 'Card' : 'Account'), type: kind.type,
            currency: a.balances?.iso_currency_code ?? home, balance, used: kind.used,
            ...(card && bankName !== 'your bank' ? { issuer: bankName } : {}), ...(own ? { own } : {}),
          });
          if (kind.used) {
            const name = card ? cardNameOf(a.name, bankName) : undefined;
            refs.set(a.account_id, { id: a.account_id, card, ...(name ? { name } : {}) });
          }
        }
        if (linked.length === 0) throw new LinkError("Your bank linked, but I couldn't see any accounts.");

        const seen = new Set<string>();
        const txns = read.rows
          .filter((t) => refs.has(t.account_id))
          .map((t) => mapPlaidTxn(t, ownNames, refs.get(t.account_id), tz, ownMasks))
          .filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
        const ends = item?.consent_expiration_time;
        return {
          provider: 'plaid',
          institution: bankName,
          currency: home,
          accounts: linked,
          txns,
          credential: access,
          ownNames,
          ...(ownMasks.length ? { ownMasks } : {}),
          ...(validStamp(ends) ? { consentExpiresAt: new Date(ends).toISOString() } : {}),
        };
      } catch (err) {
        await drop(access);
        if (err instanceof LinkError) throw err;
        throw new LinkError(plaidFailure(err) instanceof ConsentError ? "Your bank didn't give access. Try the link again." : "Your bank didn't answer. Try again in a minute.");
      }
    },

    async sync(i) {
      if (!cfg) throw new SyncError('UK bank linking is not set up.');
      let read: Awaited<ReturnType<typeof readAll>>;
      try { read = await readAll(i.credential); } catch (err) { throw plaidFailure(err); }
      const refs = new Map<string, TlAccountRef>(i.accounts.map((a) => {
        const card = a.type === 'CREDIT_CARD';
        const name = card ? cardNameOf(a.name, a.issuer) : undefined;
        return [a.id, { id: a.id, card, ...(name ? { name } : {}) }];
      }));
      const seen = new Set<string>();
      const txns = read.rows
        .filter((t) => refs.has(t.account_id))
        .map((t) => mapPlaidTxn(t, i.ownNames, refs.get(t.account_id), i.tz, i.ownMasks ?? []))
        .filter((t) => t.date >= i.from && t.date <= i.to)
        .filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
      // BALANCE_ENABLED=1 only (i.balances): /accounts/get's cached balances, free with Transactions. /accounts/balance/get is a live
      // read Plaid bills per call in production, so it is never used here. FAIL-SAFE: no balances is never a failed sync.
      let balances: { id: string; balance: Pence | null; currency: string }[] | undefined;
      if (i.balances) {
        try {
          const b = await post<{ accounts?: PlaidAccount[] }>('/accounts/get', { access_token: i.credential });
          balances = (b?.accounts ?? []).filter((a) => refs.has(a.account_id))
            .map((a) => ({ id: a.account_id, balance: plaidBalance(a), currency: a.balances?.iso_currency_code ?? (i.currency ?? 'GBP') }));
        } catch { balances = undefined; }
      }
      return { txns, pendingComplete: read.complete, currency: i.currency ?? 'GBP', ...(balances && balances.length > 0 ? { balances } : {}) };
    },

    /**
     * "Delete my data" (and a link finished by someone who has gone): POST /item/remove. An Item Plaid no longer knows
     * (ITEM_NOT_FOUND, INVALID_ACCESS_TOKEN) is already removed, which is what was asked for. Never logs the token.
     */
    async revoke(credential) {
      if (!cfg) throw new SyncError('UK bank linking is not set up.');
      try {
        await post('/item/remove', { access_token: credential });
      } catch (err) {
        const code = plaidCode(err);
        if (code === 'ITEM_NOT_FOUND' || code === 'INVALID_ACCESS_TOKEN') return;
        const status = errorStatus(err);
        throw new SyncError(status ? `Plaid answered ${status}` : 'Plaid could not be reached', status);
      }
    },
  };
}
