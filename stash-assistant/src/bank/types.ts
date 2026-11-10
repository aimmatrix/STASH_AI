// One shape for every bank-linking provider, so swapping TrueLayer for Plaid
// in the UK (or adding a country) is a new file plus one line in index.ts.
import type { BankProviderId, CountryCode, CurrencyCode, Pence, TimeZone, Txn } from '../types';

export interface LinkedAccount {
  id: string;
  name: string;
  type: string;
  currency: CurrencyCode | string;
  balance: Pence | null;
  /** True when its transactions feed the budget (current accounts and cards; savings are not spending). */
  used: boolean;
}

export interface LinkedBank {
  provider: BankProviderId;
  institution: string;
  currency: CurrencyCode;
  accounts: LinkedAccount[];
  /** Transactions from the used accounts, mapped to the engine's shape, newest history first is fine. */
  txns: Txn[];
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
  country: CountryCode;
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
  /** A URL to send the user to (the provider's hosted bank login). */
  start(i: StartInput): Promise<{ url: string; meta?: Record<string, string> }>;
  /** After the provider sends the user back: the accounts and transactions. Throws LinkError with a plain reason. */
  finish(i: FinishInput): Promise<LinkedBank>;
}

/** A linking problem in words a user can read ("You cancelled at your bank."). */
export class LinkError extends Error {
  constructor(message: string, readonly retryable = true) { super(message); }
}

export type Fetch = typeof fetch;

/** fetch + JSON with a readable error (no secrets in the message). */
export async function fetchJson<T>(f: Fetch, url: string, init: RequestInit = {}): Promise<T> {
  const res = await f(url, init);
  const text = await res.text();
  let body: unknown = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text.slice(0, 200) }; }
  if (!res.ok) {
    const err = new Error(`${init.method ?? 'GET'} ${new URL(url).pathname} answered ${res.status}`) as Error & { status?: number; body?: unknown };
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body as T;
}
