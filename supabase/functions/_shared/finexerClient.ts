// BEST-KNOWN SOURCE, NOT VERIFIED against production (2026-10-10): shared module of the Finexer v5 functions; see supabase/functions/finexer-connect/index.ts header.
// supabase/functions/_shared/finexerClient.ts
//
// Thin client for the Finexer API (UK FCA-authorised AISP/PISP, FRN 925695).
// Docs are behind a dashboard login; the parts this client relies on are
// summarised in docs/finexer-setup.md.
//
// Auth: HTTP Basic with the secret key as the USERNAME and an empty password
// ("KEY:" base64-encoded). Sandbox and production share one host; the key
// decides the environment (a sandbox key only sees sandbox banks).
//
// Bodies are form-encoded (the API reference documents `-d key=value`, with
// `scopes[]=…` arrays and `metadata[key]=…` maps), not JSON.
//
// FINEXER_SECRET_KEY is read lazily (per request), never at module top, so a
// missing secret surfaces as a clear per-call error instead of a boot crash.

const DEFAULT_API_BASE = 'https://api.finexer.com';
const REQUEST_TIMEOUT_MS = 20_000;

export class FinexerError extends Error {
    constructor(
        message: string,
        public readonly status: number,
        public readonly type: string | null = null,
        public readonly code: string | null = null,
        public readonly retryAfterMs: number | null = null,
    ) {
        super(message);
        this.name = 'FinexerError';
    }
    get isRateLimited(): boolean {
        return this.status === 429;
    }
    /** Worth retrying on a later sync: rate limits, Finexer/bank outages, network. */
    get isTransient(): boolean {
        return this.status === 429 || this.status >= 500;
    }
    /** Short code safe to store in bank_connections.last_error (shown in the UI). */
    get shortCode(): string {
        if (this.status === 429) return 'finexer_rate_limited';
        if (this.status >= 500) return 'finexer_unavailable';
        if (this.status === 401) return 'finexer_auth';
        return `finexer_${this.status}`;
    }
}

// 'sandbox' | 'live', from the key prefix (sandbox keys start `sksb_`). Stored
// on finexer_customers so swapping FINEXER_SECRET_KEY to the live key never
// hands a sandbox customer id to the live API.
export function finexerEnvironment(): 'sandbox' | 'live' {
    return (Deno.env.get('FINEXER_SECRET_KEY') ?? '').startsWith('sksb_') ? 'sandbox' : 'live';
}

function apiBase(): string {
    return (Deno.env.get('FINEXER_API_BASE') ?? DEFAULT_API_BASE).replace(/\/+$/, '');
}

function authHeader(): string {
    const key = Deno.env.get('FINEXER_SECRET_KEY');
    if (!key) throw new FinexerError('FINEXER_SECRET_KEY is not set', 500, 'config_error');
    return `Basic ${btoa(`${key}:`)}`;
}

type FormValue = string | number | boolean | null | undefined | string[] | Record<string, string>;

// { scopes: ['a','b'], metadata: { k: 'v' }, customer: 'cus_x' }
//   → scopes[]=a&scopes[]=b&metadata[k]=v&customer=cus_x
export function formEncode(body: Record<string, FormValue>): string {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(body)) {
        if (value == null) continue;
        if (Array.isArray(value)) {
            for (const v of value) params.append(`${key}[]`, String(v));
        } else if (typeof value === 'object') {
            for (const [k, v] of Object.entries(value)) {
                if (v != null) params.append(`${key}[${k}]`, String(v));
            }
        } else {
            params.append(key, String(value));
        }
    }
    return params.toString();
}

const MAX_429_RETRIES = 2;
const MAX_RETRY_WAIT_MS = 4000;

function sleep(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms));
}

// The 40 req / 5 s limit is shared by every user of the app, so a short burst
// can 429 an innocent sync. Retry those with backoff (honouring a short
// Retry-After). Callers can opt out — POST /sync's 429 means "once per hour",
// which no short wait fixes.
async function request<T>(
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    opts: {
        query?: Record<string, string | number | undefined>;
        form?: Record<string, FormValue>;
        retry429?: boolean;
    } = {},
): Promise<T> {
    for (let attempt = 0; ; attempt++) {
        try {
            return await requestOnce<T>(method, path, opts);
        } catch (e) {
            const retryable = e instanceof FinexerError && e.isRateLimited
                && opts.retry429 !== false && attempt < MAX_429_RETRIES;
            if (!retryable) throw e;
            const hinted = (e as FinexerError).retryAfterMs;
            const wait = hinted != null ? hinted : 1000 * (attempt + 1) + Math.floor(Math.random() * 250);
            if (wait > MAX_RETRY_WAIT_MS) throw e;
            await sleep(wait);
        }
    }
}

async function requestOnce<T>(
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    opts: { query?: Record<string, string | number | undefined>; form?: Record<string, FormValue> },
): Promise<T> {
    const url = new URL(`${apiBase()}${path}`);
    for (const [k, v] of Object.entries(opts.query ?? {})) {
        if (v !== undefined) url.searchParams.set(k, String(v));
    }
    const headers: Record<string, string> = {
        Authorization: authHeader(),
        Accept: 'application/json',
    };
    let body: string | undefined;
    if (opts.form) {
        headers['Content-Type'] = 'application/x-www-form-urlencoded';
        body = formEncode(opts.form);
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
    let res: Response;
    try {
        res = await fetch(url.toString(), { method, headers, body, signal: ctrl.signal });
    } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        throw new FinexerError(`Finexer ${method} ${path} network error: ${msg}`, 502, 'network_error');
    } finally {
        clearTimeout(timer);
    }

    const text = await res.text();
    let json: unknown = null;
    try {
        json = text ? JSON.parse(text) : null;
    } catch {
        json = null;
    }

    if (!res.ok) {
        const err = (json as { error?: { message?: string; type?: string; code?: string } } | null)?.error;
        const retryAfter = Number(res.headers.get('Retry-After'));
        throw new FinexerError(
            `Finexer ${method} ${path} → ${res.status}: ${err?.message ?? text.slice(0, 200)}`,
            res.status,
            err?.type ?? null,
            err?.code ?? null,
            Number.isFinite(retryAfter) && retryAfter >= 0 ? retryAfter * 1000 : null,
        );
    }
    return json as T;
}

// ─── Object types (only the fields this integration reads) ─────────────────

export interface FinexerCustomer {
    id: string;
    object: 'customer';
    name: string;
    email: string;
}

export type FinexerConsentStatus = 'new' | 'pending' | 'authorized' | 'failed' | 'expired' | 'canceled';

export interface FinexerConsent {
    id: string;
    object: 'consent';
    provider: string | null;
    customer: string | null;
    status: FinexerConsentStatus;
    expiry_date: string | null;
    retro_date: string | null;
    authed_at: string | null;
    failure_code: string | null;
    failure_message: string | null;
    redirect?: { return_url?: string | null; consent_url?: string | null } | null;
    metadata?: Record<string, string>;
}

export interface FinexerBankAccount {
    id: string;
    object: 'bank_account';
    holder_name: string | null;
    nickname: string | null;
    currency: string;
    type: string;
    class: string | null;
    provider: string | null;
    consent: string | null;
    customer: string | null;
    fingerprint: string;
    identification?: {
        sort_code?: string | null;
        account_number?: string | null;
        iban?: string | null;
        pan?: string | null;
    } | null;
}

export interface FinexerBalance {
    current: number | null;
    available: number | null;
    currency: string;
    synced_at: string | null;
    overdraft?: { limit?: number | null; type?: string | null } | null;
    type: 'actual' | 'interim' | string;
}

export interface FinexerTransaction {
    id: string;
    object: 'transaction';
    timestamp: string;
    amount: number;
    currency: string;
    type: 'debit' | 'credit';
    reference: string | null;
    description: string | null;
    merchant: string | null;
    status: 'booked' | 'pending';
    metadata?: Record<string, unknown>;
}

export interface FinexerProvider {
    id: string;
    name: string;
    logo_url?: string | null;
    roles?: string[];
    health_status?: string;
}

export interface FinexerSync {
    synced_from: string | null;
    synced_to: string | null;
    status: 'idle' | 'running' | string;
}

interface FinexerList<T> {
    count: number;
    data: T[];
    paging?: { total?: number; next?: string | null; prev?: string | null };
}

// ─── Endpoints ──────────────────────────────────────────────────────────────

export function createCustomer(input: {
    name: string;
    email: string;
    metadata?: Record<string, string>;
}): Promise<FinexerCustomer> {
    return request<FinexerCustomer>('POST', '/customers', {
        form: { name: input.name, email: input.email, currency: 'gbp', metadata: input.metadata },
    });
}

export function createConsent(input: {
    customer: string;
    returnUrl: string;
    /** YYYY-MM-DD. Kept ≤ 90 days out so no renewed_at reconfirmation is needed. */
    expiryDate: string;
    provider?: string;
    metadata?: Record<string, string>;
}): Promise<FinexerConsent> {
    return request<FinexerConsent>('POST', '/consents', {
        form: {
            customer: input.customer,
            return_url: input.returnUrl,
            expiry_date: input.expiryDate,
            provider: input.provider,
            scopes: ['accounts', 'balance', 'transactions'],
            metadata: input.metadata,
        },
    });
}

export function getConsent(id: string): Promise<FinexerConsent> {
    return request<FinexerConsent>('GET', `/consents/${encodeURIComponent(id)}`);
}

export function revokeConsent(id: string): Promise<FinexerConsent> {
    return request<FinexerConsent>('POST', `/consents/${encodeURIComponent(id)}/revoke`);
}

const PAGE_LIMIT = 100;

async function listAll<T>(
    path: string,
    query: Record<string, string | undefined>,
    maxItems: number,
): Promise<T[]> {
    const out: T[] = [];
    let offset = 0;
    while (out.length < maxItems) {
        const page = await request<FinexerList<T>>('GET', path, {
            query: { ...query, limit: PAGE_LIMIT, offset },
        });
        const data = page?.data ?? [];
        if (data.length === 0) break;
        out.push(...data);
        offset += data.length;
        const total = page?.paging?.total;
        // Trust paging.total when present (a server-side limit cap below
        // PAGE_LIMIT must not end the walk after one page); otherwise a short
        // page is the last one.
        if (typeof total === 'number') {
            if (offset >= total) break;
        } else if (data.length < PAGE_LIMIT) {
            break;
        }
    }
    return out.slice(0, maxItems);
}

export function listBankAccountsForConsent(consentId: string): Promise<FinexerBankAccount[]> {
    return listAll<FinexerBankAccount>('/bank_accounts', { consent: consentId }, 200);
}

export async function getBalances(bankAccountId: string): Promise<FinexerBalance[]> {
    const res = await request<FinexerList<FinexerBalance>>(
        'GET',
        `/bank_accounts/${encodeURIComponent(bankAccountId)}/balance`,
    );
    return res?.data ?? [];
}

export function syncBankAccount(bankAccountId: string): Promise<FinexerSync> {
    return request<FinexerSync>('POST', `/bank_accounts/${encodeURIComponent(bankAccountId)}/sync`, {
        retry429: false,
    });
}

/** One page of booked transactions, newest-CREATED first (Finexer's order). */
export async function listTransactionsPage(
    bankAccountId: string,
    offset: number,
): Promise<{ data: FinexerTransaction[]; total: number | null }> {
    const page = await request<FinexerList<FinexerTransaction>>(
        'GET',
        `/bank_accounts/${encodeURIComponent(bankAccountId)}/transactions`,
        { query: { status: 'booked', limit: PAGE_LIMIT, offset } },
    );
    return { data: page?.data ?? [], total: typeof page?.paging?.total === 'number' ? page.paging.total : null };
}

export async function getProvider(id: string): Promise<FinexerProvider | null> {
    try {
        return await request<FinexerProvider>('GET', `/providers/${encodeURIComponent(id)}`);
    } catch {
        return null;
    }
}

export function listProviders(): Promise<FinexerProvider[]> {
    return listAll<FinexerProvider>('/providers', {}, 500);
}
