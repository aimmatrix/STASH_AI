// One shape for every bank-linking provider, so swapping TrueLayer for Plaid
// in the UK (or adding a country) is a new file plus one line in index.ts.
import type { BankProviderId, CountryCode, CurrencyCode, IsoDay, Pence, TimeZone, Txn } from '../types';

export interface LinkedAccount {
  id: string;
  name: string;
  type: string;
  currency: CurrencyCode | string;
  balance: Pence | null;
  /** True when its transactions feed the budget (current accounts and cards; savings are not spending). */
  used: boolean;
  /** A credit card's issuer as the bank names it ('American Express'), so a payment to that card company is matched to it (engine/moves.ts). */
  issuer?: string;
  /**
   * Task 11.2: the account's own details as the provider gave them, digits only (TrueLayer account_number.sort_code / .number; Mono
   * account_number with the bank's name). In memory only, between finish() and bank/state.ts, which keeps them only SEALED and only
   * with SPLIT_ENABLED=1 (BankSync.payeeOffer). Never log them. NOT VERIFIED against the real providers.
   */
  own?: { sortCode: string; accountNumber: string } | { nuban: string; bankName: string };
}

export interface LinkedBank {
  provider: BankProviderId;
  institution: string;
  currency: CurrencyCode;
  accounts: LinkedAccount[];
  /** Transactions from the used accounts, mapped to the engine's shape, newest history first is fine. */
  txns: Txn[];
  /**
   * What the daily sync needs to read this bank again: TrueLayer's refresh token, Mono's account id. In memory only,
   * between finish() and the code that seals it into the store (bank/vault.ts). Never log it.
   */
  credential?: string;
  /** The user's own account names, so a move between them is not read as spending. */
  ownNames?: string[];
  /** Open item C1 (ACCOUNT_MASK_ENABLED=1, Plaid only): each account's last digits (Plaid's `mask`), never a full number. */
  ownMasks?: string[];
  /**
   * Run 8 task 18.1: when the provider says this consent will end, if it says (Plaid's consent_expiration_time, TrueLayer's
   * consent_expires_at). No provider fills it yet (task 18.3 can for Plaid). Kept only with BANK_REQUIRED=1 (bank/state.ts), and then
   * Stash asks for the re-approval REAPPROVE_WARN_DAYS before (brain/bankRequired.ts). NOT VERIFIED against the real providers.
   */
  consentExpiresAt?: string;
}

export interface SyncInput {
  /** The clear credential (opened from the vault for this call only). */
  credential: string;
  accounts: { id: string; type: string; name: string; issuer?: string }[];
  ownNames: string[];
  /** Open item C1: the linked accounts' last digits (bank state ownMasks); absent or [] reads exactly as before. */
  ownMasks?: string[];
  /** The first and last local day to read. A re-read of days already seen is expected: the caller de-duplicates. */
  from: IsoDay;
  to: IsoDay;
  /** The moment of this sync. A provider never asks for data later than it (TrueLayer can refuse a `to` in the future). */
  now?: Date;
  tz: TimeZone;
  /**
   * Called with a new credential THE MOMENT the provider hands one out (TrueLayer rotates the refresh token on every
   * refresh), before any other call is made, so a later failure cannot lose it. The caller stores it sealed.
   */
  onCredential?: (next: string) => void | Promise<void>;
  /**
   * BALANCE_ENABLED=1 only (sync.ts passes it; unset it is absent and no provider makes an extra call): also read each account's
   * balance, best effort. A balance that cannot be read never fails the sync.
   */
  balances?: true;
  /**
   * NORTH_AMERICA_BANKS_ENABLED: the person's currency when it is CAD or USD (sync.ts passes it only then), so a Plaid sync reports the
   * dollars it read. Absent (everyone else): exactly as before.
   */
  currency?: CurrencyCode;
}

export interface SyncResult {
  /** Booked and pending payments in the engine's shape (pending ones are flagged). */
  txns: Txn[];
  /** True when the provider's list of pending payments was read in full, so a pending payment missing from it is gone. */
  pendingComplete: boolean;
  /** A new credential when the provider rotated it (TrueLayer can issue a new refresh token). */
  credential?: string;
  /** The currency of the accounts read; the caller only merges a cash log with a payment in the same currency. */
  currency: CurrencyCode;
  /**
   * One entry (the HTTP status, when there was one) for each account that could not be read this time. The others still
   * count: one failing card never stops the current account's payments from landing. Absent or empty: every account was read.
   */
  failedAccounts?: (number | undefined)[];
  /** The provider's short error codes for those accounts (e.g. 'invalid_date_range'), for the operator log only. */
  failedCodes?: string[];
  /** TrueLayer's sandbox mock bank only: it repeats the same purchases in each of its accounts, so stored copies across accounts are taken out (bank/sync.ts). */
  sandboxMock?: true;
  /**
   * Run 9 task 21.2 (CONSENT_WARN_ENABLED=1 only): when the provider says this consent will end, read again at this sync (TrueLayer
   * /data/v1/me consent_expires_at). Absent when it was not asked or did not say. UNVERIFIED until Terra T-B4 sandbox check.
   */
  consentExpiresAt?: string;
  /**
   * Only when SyncInput.balances was asked: each account's balance in minor units (a card's owed amount negative; null = not given).
   * Absent when the provider could not read any. bank/balances.ts applySyncBalances puts them on the record.
   */
  balances?: { id: string; balance: Pence | null; currency: string }[];
}

export interface StartInput {
  /** One-time token: the provider's state/ref, so the callback finds the user. */
  token: string;
  /** Where the provider sends the user back. */
  callbackUrl: string;
  userId: string;
  name: string;
  /** Their sign-up email (Mono requires one per customer). */
  email?: string;
  /** Their number (E.164): Lunch Flow refuses any number not on LUNCHFLOW_PHONES (bank/lunchflow.ts). */
  phone?: string;
  country: CountryCode;
  /** The bank the person picked on the link page, for a provider that has no bank list of its own (Fena: its provider external id). */
  bank?: string;
}

export interface FinishInput {
  token: string;
  callbackUrl: string;
  /** The callback's query string. */
  query: Record<string, string>;
  /** Saved from start(), e.g. Mono's customer id. */
  meta?: Record<string, string>;
  /** The user's own time zone (their "today" decides where a demo history ends). London when absent. */
  tz?: TimeZone;
}

export interface BankProvider {
  id: BankProviderId;
  /** 'TrueLayer', 'Mono'. */
  label: string;
  /** False when its keys are missing; the link page then says so plainly. */
  configured: boolean;
  /**
   * Only a provider with no bank list of its own (Fena): the banks the link page lists. The page asks for one before start(), and
   * start() is given the picked id (StartInput.bank). Absent: start() is called straight away, as for every other provider.
   */
  banks?(): Promise<{ id: string; name: string; popularity?: number }[]>;
  /** A URL to send the user to (the provider's hosted bank login). */
  start(i: StartInput): Promise<{ url: string; meta?: Record<string, string> }>;
  /** After the provider sends the user back: the accounts and transactions. Throws LinkError with a plain reason. */
  finish(i: FinishInput): Promise<LinkedBank>;
  /**
   * Reads the transactions since `from` from the linked bank, with no one at the screen. Throws ConsentError when the
   * bank says the consent has ended (they must link again), SyncError for anything that may pass (try again later).
   */
  sync(i: SyncInput): Promise<SyncResult>;
  /**
   * Ends Stash's access at the provider (task 5.1, "delete my data"): TrueLayer deletes the credential, Mono unlinks the account.
   * Given the clear credential for this call only. Resolves when the provider accepted it; rejects when it did not (the caller still
   * deletes everything of the user's own, and tells them to remove Stash in their banking app). UNVERIFIED against the live APIs.
   * Absent: the provider keeps no credential to revoke (the demo bank).
   */
  revoke?(credential: string): Promise<void>;
  /**
   * 3 Dec 2026 (Fena only): keeps a UK consent going for another 90 days with no trip to the bank (the person confirms with Stash, the
   * FCA's 90-day reconfirmation). Given the clear credential for this call only. Resolves with the new end date when the provider gave
   * one; rejects when it did not renew. Absent: the provider needs the bank's own approval again (the re-link link).
   */
  renew?(credential: string): Promise<{ consentExpiresAt?: string }>;
}

/** The bank no longer lets Stash read the account: the consent expired or was revoked. The user has to link again. */
export class ConsentError extends Error {
  constructor(message = 'The bank consent has ended.') { super(message); }
}

/** A sync that did not work for a reason that may pass (the bank is down, a timeout). Never carries a token or a URL. */
export class SyncError extends Error {
  constructor(message: string, readonly status?: number, readonly code?: string) { super(message); }
}

/** A linking problem in words a user can read ("You cancelled at your bank."). */
export class LinkError extends Error {
  constructor(message: string, readonly retryable = true) { super(message); }
}

export type Fetch = typeof fetch;

/** One call to a bank is given up on after this long (the call is abandoned, the sync fails and tries again next time). */
export const PROVIDER_TIMEOUT_MS = 20_000;

/** fetch + JSON with a readable error (no secrets in the message) and a time limit on the whole call. */
export async function fetchJson<T>(f: Fetch, url: string, init: RequestInit = {}): Promise<T> {
  const ctrl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { ctrl.abort(); reject(new Error(`${init.method ?? 'GET'} timed out`)); }, PROVIDER_TIMEOUT_MS);
  });
  const call = (async () => {
    const res = await f(url, { ...init, signal: ctrl.signal });
    return { res, text: await res.text() };
  })();
  call.catch(() => {}); // abandoned calls that fail later are not unhandled rejections
  try {
    const { res, text } = await Promise.race([call, timedOut]);
    let body: unknown = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text.slice(0, 200) }; }
    if (!res.ok) {
      const err = new Error(`${init.method ?? 'GET'} ${new URL(url).pathname} answered ${res.status}`) as Error & { status?: number; body?: unknown };
      err.status = res.status;
      err.body = body;
      throw err;
    }
    return body as T;
  } finally {
    clearTimeout(timer);
  }
}

/** The HTTP status carried by a fetchJson error, if it has one. */
export function errorStatus(err: unknown): number | undefined {
  const s = (err as { status?: unknown } | null)?.status;
  return typeof s === 'number' ? s : undefined;
}

/** The parsed body carried by a fetchJson error, if it has one. */
export function errorBody(err: unknown): unknown {
  return (err as { body?: unknown } | null)?.body;
}

/**
 * What to put in a log about a failed provider call: the provider and the status, nothing else. The raw message of a
 * fetch error names the path it asked for, and a path can hold the credential (Mono's account id).
 */
export function describeFailure(provider: string, err: unknown): string {
  if (err instanceof LinkError || err instanceof ConsentError) return `${provider}: ${err.constructor.name}`;
  const status = errorStatus(err);
  return `${provider}: ${status ? `answered ${status}` : 'no answer'}`;
}
