// lib/banking/trueLayer.ts
//
// Client-side wrapper around the truelayer-* Supabase Edge Functions and the
// browser-based OAuth flow. The browser handoff uses expo-web-browser's
// auth session helper, which closes the in-app browser as soon as the deep
// link comes back.
//
// Flow:
//   1. Client calls truelayer-auth-url   → returns { authUrl, state }
//   2. Client opens authUrl in expo-web-browser auth session
//   3. TrueLayer redirects to TRUELAYER_REDIRECT_URI (e.g. stashai://truelayer-callback?code=...&state=...)
//   4. Client extracts code + state, calls truelayer-callback
//   5. truelayer-callback persists encrypted tokens + initial sync of accounts
//   6. Client calls truelayer-sync to pull balances + transactions

import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { currencyFractionDigits, currencyMinorUnitFactor } from '../../constants/Currencies';
import { supabase } from '../supabase';

export type BankConnectionStatus =
    | 'pending' | 'active' | 'expired' | 'revoked' | 'error';

export interface BankConnection {
    id: string;
    user_id: string;
    provider: 'truelayer' | 'plaid' | 'stripe_fc' | 'mono' | 'flutterwave' | 'manual' | 'enable_banking';
    institution_id: string | null;
    institution_name: string | null;
    institution_logo_url: string | null;
    status: BankConnectionStatus;
    last_error: string | null;
    last_error_at: string | null;
    last_synced_at: string | null;
    consent_expires_at: string | null;
    sync_in_progress: boolean;
    created_at: string;
    updated_at: string;
}

export interface BankAccount {
    id: string;
    connection_id: string;
    user_id: string;
    external_account_id: string;
    account_name: string | null;
    account_type: string | null;
    currency: string;
    balance_minor: number | null;
    available_balance_minor: number | null;
    overdraft_minor: number | null;
    credit_limit_minor: number | null;
    available_credit_minor: number | null;
    last_statement_balance_minor: number | null;
    last_statement_date: string | null;
    minimum_payment_minor: number | null;
    payment_due_date: string | null;
    apr: number | null;
    card_network: 'visa' | 'mastercard' | 'amex' | 'other' | null;
    card_name: string | null;
    account_number_last4: string | null;
    sort_code_last2: string | null;
    last_balance_at: string | null;
    last_transaction_at: string | null;
    is_hidden: boolean;
    is_manual?: boolean | null;
}

export interface SyncResult {
    synced: number;
    failed: number;
    errors: Array<{ connectionId: string; message: string }>;
    totals?: { accounts: number; transactions: number };
}

export class BankConnectError extends Error {
    constructor(
        message: string,
        public code: 'cancelled' | 'invalid_callback' | 'auth' | 'pro_required' | 'in_progress' | 'unknown',
        /** The provider's own `?error=` value (e.g. 'access_denied'), when it sent one. */
        public providerError?: string,
    ) {
        super(message);
        this.name = 'BankConnectError';
    }
}

// supabase-js wraps non-2xx responses in FunctionsHttpError whose `context` is
// the raw Response. Body the edge functions return looks like `{ error: "..." }`
// — without reading that, the caller only sees a generic "non-2xx status code"
// message, which is what was hiding the real failure cause from the user.
async function readEdgeErrorMessage(err: unknown): Promise<string | null> {
    if (!err || typeof err !== 'object') return null;
    const ctx = (err as any).context;
    if (!ctx) return null;
    try {
        // Some supabase-js paths give us a cloned Response; some give the body
        // stream already drained. Use .json() if available, fall back to text.
        if (typeof ctx.json === 'function') {
            const body = await ctx.clone().json().catch(async () => {
                const t = await ctx.clone().text().catch(() => null);
                return t ? { error: t } : null;
            });
            if (body && typeof body === 'object' && typeof body.error === 'string') {
                return body.error;
            }
            if (typeof body === 'string' && body.length) return body;
        }
        if (typeof ctx.text === 'function') {
            const t = await ctx.text().catch(() => null);
            if (t) return t.slice(0, 400);
        }
    } catch {
        /* swallow — caller falls back to generic message */
    }
    return null;
}

async function invoke<T>(fn: string, body?: unknown): Promise<T> {
    const { data, error } = await supabase.functions.invoke<T>(fn, { body: body ?? {} });
    if (error) {
        const status = (error as any).status ?? (error as any).context?.status;
        const serverMsg = await readEdgeErrorMessage(error);
        if (status === 402) {
            throw new BankConnectError(serverMsg || 'Pro required', 'pro_required');
        }
        if (status === 401) {
            throw new BankConnectError(serverMsg || 'Auth failed', 'auth');
        }
        const headline = serverMsg
            || error.message
            || `Edge fn ${fn} failed${status ? ` (status ${status})` : ''}`;
        if (__DEV__) {
            console.warn(`[truelayer] ${fn} failed: status=${status ?? '?'} msg=${headline}`);
        }
        throw new BankConnectError(headline, 'unknown');
    }
    if (!data) throw new BankConnectError(`Edge fn ${fn} returned empty body`, 'unknown');
    return data;
}

export interface ConnectTrueLayerOptions {
    providerFilter?: string;
    /** ISO alpha-2 country code (e.g. 'FR'). Undefined lets the server default to UK. */
    country?: string;
    /** Called just before the bank's page opens (the user-driven part starts). */
    onBrowserOpen?: () => void;
    /** Called when the bank's page handed the app a callback (the edge calls resume). */
    onBrowserReturn?: () => void;
    /**
     * Abandon the link BEFORE the bank page opens. Checked when the auth-url
     * edge call comes back and again immediately before the browser is opened;
     * aborting while that call is pending rejects at once (code 'cancelled')
     * and frees the single-flight slot. Once the bank page is open this has no
     * effect: that page belongs to the person. Only the call that started the
     * flow is heard; a joiner's signal never cancels someone else's link.
     */
    signal?: AbortSignal;
}

export type ConnectTrueLayerResult = { connectionId: string; institutionName: string; accountCount: number };

// One link at a time. A second call for the SAME country while one is running
// joins it instead of opening a second bank page: the redirect code is
// single-use, so two flows could only fight over it. A call for a DIFFERENT
// country is refused (code 'in_progress'): joining would hand the caller a
// bank in a country it did not ask for.
let connectInFlight: Promise<ConnectTrueLayerResult> | null = null;
let connectInFlightCountry = '';

// What the in-app auth session has already consumed, so the fallback route
// (app/truelayer-callback.tsx) can tell "my redirect, already handled" from a
// genuine stray deep link. On Android the redirect also reaches expo-router and
// mounts the route; if the in-app flow already failed on it (denied, state
// mismatch, missing code) the flow has cleared its in-flight slot by then.
const CALLBACK_SETTLE_WINDOW_MS = 10_000;
const MAX_HANDLED_STATES = 20;
const handledCallbackStates: string[] = [];
let lastFlowSettledAt = 0;

function rememberHandledState(state: unknown) {
    if (typeof state !== 'string' || !state) return;
    if (!handledCallbackStates.includes(state)) handledCallbackStates.push(state);
    while (handledCallbackStates.length > MAX_HANDLED_STATES) handledCallbackStates.shift();
}

/** True while a connectTrueLayer flow owns the callback (the fallback route must not re-run it). */
export function isTrueLayerConnectInFlight(): boolean {
    return connectInFlight !== null;
}

/**
 * Did the in-app session already handle this redirect? True when its `state`
 * was consumed by a flow here, or when any flow that reached the bank page
 * settled in the last 10 seconds (a provider error redirect may carry no state).
 */
export function wasTrueLayerCallbackHandled(state?: string): boolean {
    if (typeof state === 'string' && state && handledCallbackStates.includes(state)) return true;
    return lastFlowSettledAt > 0 && Date.now() - lastFlowSettledAt < CALLBACK_SETTLE_WINDOW_MS;
}

function cancelledError(): BankConnectError {
    return new BankConnectError('Bank link cancelled before the bank page opened.', 'cancelled');
}

/** Rejects as cancelled the moment `signal` aborts; the pending work is left to finish unobserved. */
function raceAbort<T>(work: Promise<T>, signal?: AbortSignal): Promise<T> {
    if (!signal) return work;
    return new Promise<T>((resolve, reject) => {
        const onAbort = () => reject(cancelledError());
        if (signal.aborted) { work.catch(() => {}); onAbort(); return; }
        signal.addEventListener('abort', onAbort, { once: true });
        work.then(
            (value) => { signal.removeEventListener('abort', onAbort); resolve(value); },
            (error) => { signal.removeEventListener('abort', onAbort); reject(error); },
        );
    });
}

/**
 * Kicks off the full TrueLayer connect flow and resolves with the new
 * connection id when the callback function has persisted everything.
 * Single-flight: a concurrent call for the same country shares one flow (and
 * its callbacks/options); a concurrent call for another country is refused.
 */
export function connectTrueLayer(opts?: ConnectTrueLayerOptions): Promise<ConnectTrueLayerResult> {
    const country = opts?.country ?? '';
    if (connectInFlight) {
        if (country === connectInFlightCountry) return connectInFlight;
        return Promise.reject(new BankConnectError('A bank link is already in progress.', 'in_progress'));
    }
    const run: Promise<ConnectTrueLayerResult> = runTrueLayerConnect(opts).finally(() => {
        if (connectInFlight === run) { connectInFlight = null; connectInFlightCountry = ''; }
    });
    connectInFlight = run;
    connectInFlightCountry = country;
    return run;
}

async function runTrueLayerConnect(opts?: ConnectTrueLayerOptions): Promise<ConnectTrueLayerResult> {
    const authUrlBody: { providerFilter?: string; country?: string } = {};
    if (opts?.providerFilter) authUrlBody.providerFilter = opts.providerFilter;
    if (opts?.country) authUrlBody.country = opts.country;
    if (opts?.signal?.aborted) throw cancelledError();
    const { authUrl, state } = await raceAbort(
        invoke<{ authUrl: string; state: string }>('truelayer-auth-url', authUrlBody),
        opts?.signal,
    );
    // The caller gave up while the address was being fetched: do not open a page nobody is waiting for.
    if (opts?.signal?.aborted) throw cancelledError();

    // We rely on the bundle's `expo.scheme` ('stashai') matching the server's
    // TRUELAYER_REDIRECT_URI (stashai://truelayer-callback). The auth-url's
    // own redirect_uri is built server-side, so this returnUrl is only what
    // expo-web-browser watches for as the auth-session terminator.
    const returnUrl = Linking.createURL('truelayer-callback');

    if (__DEV__) {
        // No URLs: they carry the state and, on return, the single-use code.
        console.log('[truelayer] opening auth flow');
    }

    try { opts?.onBrowserOpen?.(); } catch { /* observer only */ }
    // Re-checked after the observer: it may be the thing that gave up.
    if (opts?.signal?.aborted) throw cancelledError();
    try {
        return await finishAfterBrowser(authUrl, returnUrl, state, opts);
    } finally {
        // Set before the single-flight slot clears, so the fallback route sees
        // "a flow just settled" whichever way this one ended.
        lastFlowSettledAt = Date.now();
    }
}

async function finishAfterBrowser(
    authUrl: string,
    returnUrl: string,
    state: string,
    opts?: ConnectTrueLayerOptions,
): Promise<ConnectTrueLayerResult> {
    const result = await WebBrowser.openAuthSessionAsync(authUrl, returnUrl);

    if (__DEV__) {
        console.log('[truelayer] auth session result', { type: result.type });
    }

    if (result.type === 'cancel' || result.type === 'dismiss') {
        throw new BankConnectError('Bank link cancelled before completion. If the TrueLayer page actually loaded and you finished signing in, double-check that the server-side TRUELAYER_REDIRECT_URI exactly matches what is whitelisted in the TrueLayer console (stashai://truelayer-callback).', 'cancelled');
    }
    if (result.type !== 'success' || !result.url) {
        throw new BankConnectError(`Auth session ended without a callback URL (type=${result.type})`, 'invalid_callback');
    }

    // TrueLayer sometimes redirects with an error in the query string
    // (e.g. ?error=access_denied&error_description=...). Surface that to the
    // caller instead of silently treating it as a state mismatch.
    const parsed = Linking.parse(result.url);
    const params = parsed.queryParams ?? {};
    // This session consumed that redirect, whatever it turns out to say.
    rememberHandledState(params.state);
    const errCode = typeof params.error === 'string' ? params.error : null;
    const errDesc = typeof params.error_description === 'string' ? params.error_description : null;
    if (errCode || errDesc) {
        throw new BankConnectError(
            `TrueLayer returned an error: ${errCode ?? 'unknown'}${errDesc ? ` — ${errDesc}` : ''}`,
            'invalid_callback',
            errCode ? errCode.slice(0, 64) : undefined,
        );
    }

    const code = params.code;
    const callbackState = params.state;
    if (typeof code !== 'string' || typeof callbackState !== 'string') {
        // Do NOT embed the callback URL — it can carry a partial code/state that
        // would then propagate to alerts and crash reporting.
        throw new BankConnectError(
            'Callback missing code or state. Please try connecting your bank again.',
            'invalid_callback',
        );
    }
    if (callbackState !== state) {
        throw new BankConnectError('Callback state mismatch — your link request expired or was tampered with. Try again.', 'invalid_callback');
    }

    try { opts?.onBrowserReturn?.(); } catch { /* observer only */ }
    return invoke<ConnectTrueLayerResult>(
        'truelayer-callback',
        { code, state: callbackState },
    );
}

export async function syncBankConnections(connectionId?: string): Promise<SyncResult> {
    return invoke<SyncResult>(
        'truelayer-sync',
        connectionId ? { connectionId } : {},
    );
}

export async function disconnectBankConnection(connectionId: string): Promise<void> {
    await invoke<{ ok: boolean }>('truelayer-disconnect', { connectionId });
}

export function formatBalance(minor: number | null, currency: string): string {
    if (minor == null) return '—';
    const code = currency || 'GBP';
    // Currency-aware scale: x100 for 2-decimal currencies, x1000 for OMR (baisa).
    const major = minor / currencyMinorUnitFactor(code);
    const digits = currencyFractionDigits(code);
    // Locale-less (device default) rather than hardcoded 'en-GB' — with
    // non-UK bank linking, a user in e.g. France shouldn't get UK-formatted
    // numbers just because this string constant said so. `style: 'currency'`
    // + explicit currency code still drives the symbol/placement; only digit
    // grouping/decimal punctuation follow the device locale.
    return new Intl.NumberFormat(undefined, {
        style: 'currency', currency: code,
        // Set explicitly (per ISO 4217 minor unit) rather than relying on the
        // engine's ICU data to infer 3dp for OMR — matches getCurrencyFormatter
        // in constants/Currencies.ts, which exists for the same reason on Hermes.
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
    }).format(major);
}

/**
 * Human-readable label for an account's raw account_type (e.g. 'TRANSACTION',
 * 'CREDIT_CARD') — used anywhere a screen shows account type to the user
 * instead of the raw enum value.
 */
export function humanizeAccountType(type: string | null | undefined): string {
    switch (type) {
        case 'TRANSACTION':
            return 'Current';
        case 'SAVINGS':
            return 'Savings';
        case 'CREDIT_CARD':
            return 'Credit card';
        case 'LOAN':
            return 'Loan';
        default:
            return 'Account';
    }
}

export function isCreditCard(account: BankAccount): boolean;
export function isCreditCard(account: { account_type: string | null }): boolean;
export function isCreditCard(account: { account_type: string | null }): boolean {
    return account.account_type === 'CREDIT_CARD';
}

/**
 * Debit cards live in bank_accounts with account_type='DEBIT_CARD' — currently
 * only created via the manual debit-card flow. TrueLayer doesn't surface debit
 * cards as separate objects (the current account row IS the debit card from
 * Open Banking's POV), so the linked path keeps account_type='TRANSACTION'.
 * Treat DEBIT_CARD as liquid (it's your own money, not debt).
 */
export function isDebitCard(account: BankAccount): boolean;
export function isDebitCard(account: { account_type: string | null }): boolean;
export function isDebitCard(account: { account_type: string | null }): boolean {
    return account.account_type === 'DEBIT_CARD';
}

/**
 * True for any "card" surface — credit OR debit. Useful when grouping the
 * CARDS dashboard tile, where both types share the visual treatment.
 */
export function isAnyCard(account: BankAccount): boolean;
export function isAnyCard(account: { account_type: string | null }): boolean;
export function isAnyCard(account: { account_type: string | null }): boolean {
    return isCreditCard(account) || isDebitCard(account);
}

export function creditUtilization(account: BankAccount): number | null;
export function creditUtilization(
    balanceMinor: number | null,
    limitMinor: number | null,
): { ratio: number; percent: number; barColor: string };
/**
 * Credit utilisation fill colour — same tier breakpoints as CategoryBudgetProgress
 * (emerald → amber → rose as usage approaches the limit).
 */
export function creditUtilization(
    accountOrBalance: BankAccount | number | null,
    limitMinor?: number | null,
): number | null | { ratio: number; percent: number; barColor: string } {
    if (typeof accountOrBalance === 'object' && accountOrBalance !== null) {
        if (!isCreditCard(accountOrBalance) || !accountOrBalance.credit_limit_minor || accountOrBalance.credit_limit_minor === 0) {
            return null;
        }
        return Math.min(1, Math.max(0, (accountOrBalance.balance_minor ?? 0) / accountOrBalance.credit_limit_minor));
    }

    const emerald = '#10B981';
    if (limitMinor == null || limitMinor <= 0) {
        return { ratio: 0, percent: 0, barColor: emerald };
    }
    const used = Math.max(0, Number(accountOrBalance) || 0);
    const ratio = Math.min(used / limitMinor, 1);
    const percent = Math.round(ratio * 100);
    let barColor = emerald;
    if (percent >= 90) barColor = '#EF4444';
    else if (percent >= 70) barColor = '#F59E0B';
    return { ratio, percent, barColor };
}
