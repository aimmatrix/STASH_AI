// Plaid UK Payment Initiation for "send £20 to Jay" (owner question 1, 16 Nov 2026; SEND_MONEY_ENABLED=1 only, brain/sendMoneyTurn.ts).
//
// SAFETY PRINCIPLE: Stash never moves money itself. These calls only SET UP a payment at Plaid and make a link for it; the money moves
// only when the person opens that link and approves the payment in their own bank's app (strong customer authentication at the bank).
// Nothing here can approve, change or repeat a payment, and Stash never holds money.
//
// Built from Plaid's public docs (Payment Initiation, UK and Europe) and checked against the shapes of their sandbox; the orchestrator
// confirmed /payment_initiation/recipient/create answers in our sandbox on 16 Nov 2026. Production needs Plaid's approval for Payment
// Initiation on the account (and an FCA position on payment initiation), which is not in place.
//   user        POST /user/create { client_user_id, identity: { name, phone_numbers } } -> user_id (live test 16 Nov 2026: Plaid
//               answers INVALID_FIELD "user_id is required" to a payment without it; idempotent per client_user_id)
//   recipient   POST /payment_initiation/recipient/create { name, bacs: { account, sort_code } } -> recipient_id (once per payee)
//   payment     POST /payment_initiation/payment/create { recipient_id, reference, amount: { currency: 'GBP', value } } -> payment_id
//   link        POST /link/token/create with products ['payment_initiation'], payment_initiation { payment_id } and hosted_link, as the
//               bank-linking flow (bank/plaid.ts start) -> hosted_link_url, the page where the person picks their bank and approves
//   status      POST /payment_initiation/payment/get { payment_id } -> status (PAYMENT_STATUS_...)
// PRIVACY: the sort code, account number and holder's name go to Plaid in the body only (never a URL), and never into an error or a
// log line: a failure carries Plaid's short error_code and the HTTP status, nothing else.
import type { Pence } from '../types';
import { featureOn } from '../features';
import { plaidBase, plaidUserRef, type PlaidConfig } from './plaid';
import { errorBody, errorStatus, fetchJson, type Fetch } from './types';

/** A Plaid call that did not work. `code` is Plaid's error_code (letters and underscores only) or the HTTP status; never a detail. */
export class PaymentError extends Error {
  constructor(public readonly code: string) {
    super(`Plaid payment call failed (${code})`);
  }
}

export interface PlaidPayments {
  /** The person at Plaid ("usr_…"), made once and the same on every call for the same client_user_id. Name and phone are theirs. */
  user(i: { userId: string; givenName: string; familyName?: string; phone: string }): Promise<string>;
  /** The payee at Plaid; its recipient_id is kept (sealed) so the next payment to them skips this. */
  createRecipient(i: { name: string; sortCode: string; accountNumber: string }): Promise<string>;
  /** A payment waiting for the person's approval at their bank. */
  createPayment(i: { recipientId: string; reference: string; amountMinor: Pence; plaidUserId: string }): Promise<string>;
  /** Plaid's hosted page where the person picks their bank and approves the payment. */
  approvalLink(i: { paymentId: string; plaidUserId: string; completionUrl: string }): Promise<string>;
  /** Plaid's status for the payment ('PAYMENT_STATUS_EXECUTED', ...), as given. */
  paymentStatus(paymentId: string): Promise<string>;
}

const codeOf = (err: unknown): string => {
  const body = errorBody(err) as { error_code?: unknown; error_message?: unknown } | null;
  const code = String(body?.error_code ?? '');
  // Live test 16 Nov: "INVALID_FIELD" alone did not say which field. The FIELD NAME only (letters, dots, underscores, from the start of
  // Plaid's message, e.g. "user_id is required" -> user_id), never a value: the message can echo what was sent.
  const field = String(body?.error_message ?? '').match(/^([a-z_][a-z0-9_.]{0,60})\b/i)?.[1];
  if (/^[A-Z_]{1,64}$/.test(code)) return field && /^[a-z_.]+$/.test(field) ? `${code}:${field}` : code;
  const status = errorStatus(err);
  return status ? `HTTP_${status}` : 'NO_ANSWER';
};

/** Pence as Plaid's amount value (pounds, two places at most): 2000 -> 20, 1250 -> 12.5. */
export const plaidValue = (minor: Pence): number => Math.round(minor) / 100;

/**
 * The ONLY Plaid paths this module may call (owner answer 192: P3 is "Stash never moves money without your approval at your bank").
 * They are refused, before any network call, unless SEND_MONEY_ENABLED is exactly '1', and a link token here may name no product but
 * payment_initiation. This module has its own fetch helper, so bank/plaid.ts createPlaidPost's read-only guard does not cover it.
 */
export const PLAID_PAYMENT_PATHS: ReadonlySet<string> = new Set([
  '/user/create', '/user/update', '/payment_initiation/recipient/create', '/payment_initiation/payment/create',
  '/payment_initiation/payment/get', '/link/token/create',
]);

/** Why a payment call is refused, or null when it may go. Pure. */
export function paymentRequestProblem(path: string, body: Record<string, unknown>, env: Record<string, string | undefined> = process.env): string | null {
  if (!featureOn(env, 'SEND_MONEY_ENABLED')) return 'sending money is switched off';
  if (!PLAID_PAYMENT_PATHS.has(path)) return 'Plaid path not allowed';
  if (path === '/link/token/create') {
    const products = body.products;
    if (!Array.isArray(products) || products.length !== 1 || products[0] !== 'payment_initiation') return 'Plaid product not allowed';
  }
  return null;
}

export function createPlaidPayments(cfg: PlaidConfig, f: Fetch = fetch, env: Record<string, string | undefined> = process.env): PlaidPayments {
  const base = plaidBase(cfg);
  const post = async <T>(path: string, body: Record<string, unknown>): Promise<T> => {
    const problem = paymentRequestProblem(path, body, env);
    if (problem) throw new PaymentError('REFUSED');
    try {
      return await fetchJson<T>(f, `${base}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'PLAID-CLIENT-ID': cfg.clientId, 'PLAID-SECRET': cfg.secret },
        body: JSON.stringify(body),
      });
    } catch (err) {
      throw new PaymentError(codeOf(err));
    }
  };
  const need = (v: unknown): string => {
    if (typeof v !== 'string' || !v) throw new PaymentError('EMPTY_ANSWER');
    return v;
  };
  return {
    async user(i) {
      const b = await post<{ user_id?: string }>('/user/create', {
        // As the bank link: a stable hash of the internal id, never a name, phone or email.
        client_user_id: plaidUserRef(i.userId),
        identity: { name: { given_name: i.givenName.trim() || 'Customer', ...(i.familyName?.trim() ? { family_name: i.familyName.trim() } : {}) }, phone_numbers: [{ data: i.phone, primary: true }] },
      });
      const userId = need(b?.user_id);
      // Existing bank-link users may have no identity. /user/create is idempotent
      // and does not merge these fields into an existing user; update explicitly.
      // Fail closed: a rejected identity update must prevent payment creation.
      await post('/user/update', {
        user_id: userId,
        identity: { name: { given_name: i.givenName.trim() || 'Customer', ...(i.familyName?.trim() ? { family_name: i.familyName.trim() } : {}) }, phone_numbers: [{ data: i.phone, primary: true }] },
      });
      return userId;
    },
    async createRecipient(i) {
      const b = await post<{ recipient_id?: string }>('/payment_initiation/recipient/create', {
        name: i.name, bacs: { account: i.accountNumber, sort_code: i.sortCode },
      });
      return need(b?.recipient_id);
    },
    async createPayment(i) {
      const b = await post<{ payment_id?: string }>('/payment_initiation/payment/create', {
        recipient_id: i.recipientId, user_id: i.plaidUserId, reference: i.reference, amount: { currency: 'GBP', value: plaidValue(i.amountMinor) },
      });
      return need(b?.payment_id);
    },
    async approvalLink(i) {
      const b = await post<{ hosted_link_url?: string; link_token?: string }>('/link/token/create', {
        client_name: 'Stash',
        language: 'en',
        country_codes: ['GB'],
        user_id: i.plaidUserId, // Plaid: required for Payment Initiation on new integrations (instead of `user`)
        products: ['payment_initiation'],
        payment_initiation: { payment_id: i.paymentId },
        hosted_link: { completion_redirect_uri: i.completionUrl },
      });
      const url = need(b?.hosted_link_url);
      if (!/^https:\/\//i.test(url)) throw new PaymentError('BAD_LINK');
      return url;
    },
    async paymentStatus(paymentId) {
      const b = await post<{ status?: string }>('/payment_initiation/payment/get', { payment_id: paymentId });
      return String(b?.status ?? '');
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Hardening R6 (DAT-6): "delete my data" removes the person's Plaid user
// ---------------------------------------------------------------------------------------------------------------------------------

/**
 * The ONLY Plaid paths the delete path may call, kept apart from PLAID_PAYMENT_PATHS on purpose: `/user/remove` is never reachable from
 * send money. Plaid (docs, checked 17 Nov 2026): `/user/remove` "deletes a user_id or user_token and associated information, including
 * any Items associated with the user". `/user/create` is used here ONLY as a lookup: with the same client_user_id it gives back the
 * user_id send money made (it is idempotent per client_user_id, live test 16 Nov 2026), and nothing else is sent (no name, no phone).
 * Plaid has NO call to delete a payment-initiation recipient: those stay at Plaid under Plaid's own retention (docs/privacy-additions.md).
 * Removing a user moves no money, so this does not need SEND_MONEY_ENABLED: someone who sent money while it was on is still removed after.
 */
export const PLAID_DELETE_PATHS: ReadonlySet<string> = new Set(['/user/create', '/user/remove']);

/** Why a delete-path call is refused, or null when it may go. Pure. A lookup may carry the client_user_id and nothing else. */
export function deleteRequestProblem(path: string, body: Record<string, unknown>): string | null {
  if (!PLAID_DELETE_PATHS.has(path)) return 'Plaid path not allowed';
  const keys = Object.keys(body).sort().join(',');
  if (path === '/user/create' && keys !== 'client_user_id') return 'a lookup sends the client_user_id only';
  if (path === '/user/remove' && keys !== 'user_id') return 'a removal sends the user_id only';
  return null;
}

/**
 * Removes the Plaid user that send money made for this person (bank/plaid.ts plaidUserRef is the client_user_id; the caller keeps
 * nothing else). Throws PaymentError (Plaid's code only) when either call fails, so the caller can keep it for the daily retry.
 * UNVERIFIED against Plaid's sandbox for /user/remove (written from Plaid's documentation).
 */
export async function removePlaidUser(cfg: PlaidConfig, clientUserId: string, f: Fetch = fetch): Promise<void> {
  const base = plaidBase(cfg);
  const post = async <T>(path: string, body: Record<string, unknown>): Promise<T> => {
    if (deleteRequestProblem(path, body)) throw new PaymentError('REFUSED');
    try {
      return await fetchJson<T>(f, `${base}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'PLAID-CLIENT-ID': cfg.clientId, 'PLAID-SECRET': cfg.secret },
        body: JSON.stringify(body),
      });
    } catch (err) {
      throw new PaymentError(codeOf(err));
    }
  };
  if (!/^[a-f0-9]{32}$/.test(clientUserId)) throw new PaymentError('BAD_REF');
  const found = await post<{ user_id?: string }>('/user/create', { client_user_id: clientUserId });
  const userId = found?.user_id;
  if (typeof userId !== 'string' || !userId) throw new PaymentError('EMPTY_ANSWER');
  await post('/user/remove', { user_id: userId });
}
