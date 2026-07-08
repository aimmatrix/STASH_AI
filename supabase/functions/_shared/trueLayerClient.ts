// Shared TrueLayer API client for Stash edge functions.
//
// TrueLayer Data API v1 (AIS — Account Information Services).
// Sandbox: https://auth.truelayer-sandbox.com / https://api.truelayer-sandbox.com
// Live:    https://auth.truelayer.com    / https://api.truelayer.com
//
// Env vars (all required, set in Supabase project secrets):
//   TRUELAYER_CLIENT_ID
//   TRUELAYER_CLIENT_SECRET
//   TRUELAYER_REDIRECT_URI         e.g. stashai://truelayer-callback
//   TRUELAYER_ENV                  'sandbox' | 'live'
//   TRUELAYER_TOKEN_ENC_KEY        base64-encoded 32 bytes (see cryptoTokens.ts)
//
// Scopes used:
//   info accounts balance transactions cards offline_access
// (offline_access = refresh tokens; required for periodic sync.)

const ENV = (Deno.env.get('TRUELAYER_ENV') ?? 'sandbox').toLowerCase();
const IS_LIVE = ENV === 'live';

// Exported so other functions (e.g. truelayer-auth-url's probe path) can
// surface the resolved env back to the client for ops sanity-checking.
export const TL_ENV: 'live' | 'sandbox' = IS_LIVE ? 'live' : 'sandbox';

export const TL_AUTH_BASE = IS_LIVE
    ? 'https://auth.truelayer.com'
    : 'https://auth.truelayer-sandbox.com';

export const TL_API_BASE = IS_LIVE
    ? 'https://api.truelayer.com'
    : 'https://api.truelayer-sandbox.com';

export const TL_SCOPES = [
    'info',
    'accounts',
    'balance',
    'transactions',
    'cards',
    'offline_access',
].join(' ');

function requireEnv(name: string): string {
    const v = Deno.env.get(name);
    if (!v) throw new Error(`${name} env var not set`);
    return v;
}

export interface TLTokens {
    access_token: string;
    refresh_token: string;
    expires_in: number; // seconds
    token_type: string;
    scope: string;
}

export interface TLAccount {
    account_id: string;
    account_type: string;
    display_name: string;
    currency: string;
    account_number?: {
        iban?: string;
        number?: string;
        sort_code?: string;
        swift_bic?: string;
    };
    provider: {
        provider_id: string;
        display_name: string;
        logo_uri?: string;
    };
    update_timestamp?: string;
}

export interface TLBalance {
    currency: string;
    available: number;
    current: number;
    overdraft?: number;
    update_timestamp: string;
}

export interface TLCard {
    account_id: string;
    card_network: string;
    card_type: string;
    currency: string;
    display_name: string;
    partial_card_number: string;
    name_on_card?: string;
    valid_from?: string;
    valid_to?: string;
    update_timestamp?: string;
    provider: {
        provider_id: string;
        display_name: string;
        logo_uri?: string;
    };
}

export interface TLCardBalance {
    currency: string;
    available: number;
    current: number;
    credit_limit: number;
    last_statement_balance?: number;
    last_statement_date?: string;
    payment_due?: number;
    payment_due_date?: string;
    update_timestamp: string;
}

export interface TLTransaction {
    transaction_id: string;
    timestamp: string;
    description: string;
    amount: number;
    currency: string;
    transaction_type: 'CREDIT' | 'DEBIT';
    transaction_category: string;
    transaction_classification?: string[];
    merchant_name?: string;
    running_balance?: { currency: string; amount: number };
    meta?: Record<string, unknown>;
}

// ─── OAuth: exchange authorization code for tokens ──────────────────────────
export async function exchangeAuthCode(code: string): Promise<TLTokens> {
    const body = new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: requireEnv('TRUELAYER_CLIENT_ID'),
        client_secret: requireEnv('TRUELAYER_CLIENT_SECRET'),
        redirect_uri: requireEnv('TRUELAYER_REDIRECT_URI'),
        code,
    });
    const res = await fetch(`${TL_AUTH_BASE}/connect/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
    });
    if (!res.ok) {
        throw new Error(`TrueLayer token exchange failed: ${res.status} ${await res.text()}`);
    }
    return res.json();
}

// ─── OAuth: refresh an expired access token ────────────────────────────────
export async function refreshAccessToken(refreshToken: string): Promise<TLTokens> {
    const body = new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: requireEnv('TRUELAYER_CLIENT_ID'),
        client_secret: requireEnv('TRUELAYER_CLIENT_SECRET'),
        refresh_token: refreshToken,
    });
    const res = await fetch(`${TL_AUTH_BASE}/connect/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
    });
    if (!res.ok) {
        throw new Error(`TrueLayer token refresh failed: ${res.status} ${await res.text()}`);
    }
    return res.json();
}

// ─── OAuth: revoke a refresh token (used on disconnect) ────────────────────
export async function revokeAccessToken(accessToken: string): Promise<void> {
    // TrueLayer's /api/delete invalidates the entire connection.
    const res = await fetch(`${TL_API_BASE}/data/v1/me`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok && res.status !== 404) {
        throw new Error(`TrueLayer revoke failed: ${res.status} ${await res.text()}`);
    }
}

// ─── Data: list accounts on a connection ───────────────────────────────────
export async function listAccounts(accessToken: string): Promise<TLAccount[]> {
    const res = await fetch(`${TL_API_BASE}/data/v1/accounts`, {
        headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
        throw new Error(`TrueLayer accounts fetch failed: ${res.status} ${await res.text()}`);
    }
    const json = await res.json();
    return json.results ?? [];
}

// ─── Data: get balance for one account ─────────────────────────────────────
export async function getAccountBalance(
    accessToken: string,
    accountId: string,
): Promise<TLBalance | null> {
    const res = await fetch(
        `${TL_API_BASE}/data/v1/accounts/${accountId}/balance`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!res.ok) {
        throw new Error(`TrueLayer balance failed: ${res.status} ${await res.text()}`);
    }
    const json = await res.json();
    return (json.results ?? [])[0] ?? null;
}

// ─── Data: list transactions for one account ───────────────────────────────
// Optional `from` (ISO date) restricts to a window. TrueLayer caps at ~90d
// historical for most institutions on a fresh consent.
export async function listTransactions(
    accessToken: string,
    accountId: string,
    fromIso?: string,
    toIso?: string,
): Promise<TLTransaction[]> {
    const params = new URLSearchParams();
    if (fromIso) params.set('from', fromIso);
    if (toIso) params.set('to', toIso);
    const url = `${TL_API_BASE}/data/v1/accounts/${accountId}/transactions${params.toString() ? `?${params}` : ''}`;
    const res = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
        throw new Error(`TrueLayer transactions failed: ${res.status} ${await res.text()}`);
    }
    const json = await res.json();
    return json.results ?? [];
}

// ─── Data: list cards on a connection ──────────────────────────────────────
export async function listCards(accessToken: string): Promise<TLCard[]> {
    const res = await fetch(`${TL_API_BASE}/data/v1/cards`, {
        headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
        throw new Error(`TrueLayer cards fetch failed: ${res.status} ${await res.text()}`);
    }
    const json = await res.json();
    return json.results ?? [];
}

// ─── Data: get balance for one card ────────────────────────────────────────
export async function getCardBalance(
    accessToken: string,
    cardId: string,
): Promise<TLCardBalance | null> {
    const res = await fetch(
        `${TL_API_BASE}/data/v1/cards/${cardId}/balance`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!res.ok) {
        throw new Error(`TrueLayer card balance failed: ${res.status} ${await res.text()}`);
    }
    const json = await res.json();
    return (json.results ?? [])[0] ?? null;
}

// ─── Data: list transactions for one card ──────────────────────────────────
export async function listCardTransactions(
    accessToken: string,
    cardId: string,
    fromIso?: string,
    toIso?: string,
): Promise<TLTransaction[]> {
    const params = new URLSearchParams();
    if (fromIso) params.set('from', fromIso);
    if (toIso) params.set('to', toIso);
    const url = `${TL_API_BASE}/data/v1/cards/${cardId}/transactions${params.toString() ? `?${params}` : ''}`;
    const res = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
        throw new Error(`TrueLayer card transactions failed: ${res.status} ${await res.text()}`);
    }
    const json = await res.json();
    return json.results ?? [];
}

// ─── Country → TrueLayer provider-filter tokens ─────────────────────────────
// Bank linking is UK-only while `bankLinking` is behind a feature flag
// (lib/featureFlags.ts isBankLinkingEnabled()). This table is what lets the
// flag flip to non-UK/EU markets without another round of client changes —
// it's wired end-to-end now (client → truelayer-auth-url → buildAuthUrl) but
// UNVALIDATED: every token below MUST be checked against TrueLayer's current
// provider docs (https://docs.truelayer.com/docs/providers) before the flag
// is turned on for a given country. Provider IDs/categories drift as
// TrueLayer onboards or drops institutions and standards (STET, XS2A, etc.).
const COUNTRY_PROVIDER_FILTERS: Readonly<Record<string, string>> = {
    GB: 'uk-ob-all uk-oauth-all',
    IE: 'ie-ob-all',
    FR: 'fr-ob-all fr-stet-all',
    DE: 'de-ob-all de-xs2a-all',
    ES: 'es-ob-all es-xs2a-all',
    IT: 'it-ob-all it-cbi-all',
    NL: 'nl-ob-all nl-xs2a-all',
    PT: 'pt-ob-all pt-sibs-all',
    PL: 'pl-ob-all pl-polishapi-all',
    BE: 'be-ob-all be-xs2a-all',
    AT: 'at-ob-all at-xs2a-all',
    FI: 'fi-ob-all',
    LT: 'lt-ob-all',
};

// ─── OAuth: build the authorisation URL ────────────────────────────────────
// TrueLayer's hosted login UI is picky:
//   - On SANDBOX the bank list is empty unless `enable_mock=true` AND
//     the `uk-cs-mock` provider is in the `providers` filter — without these
//     the login UI shows a generic "Bad Request error" and dead-ends.
//   - On LIVE we don't want the mock bank or credential-sharing providers
//     (those are sandbox-only test categories), so the toggles flip.
//   - `enable_oauth_providers` + `enable_open_banking_providers` must be
//     explicitly opted in; some client_ids ship with all categories disabled
//     by default, which also produces "Bad Request" on the hosted UI.
//
// `country` is an optional ISO alpha-2 code (e.g. 'FR'). Unknown or missing
// countries fall back to the original UK-only filter for backwards
// compatibility. `providerFilter`, when given, wins over both — it's the
// escape hatch already used by the probe/admin path.
//
// Reference: TrueLayer Data API quickstart auth URL fields.
export function buildAuthUrl(state: string, providerFilter?: string, country?: string): string {
    const ukProviders = IS_LIVE
        ? 'uk-ob-all uk-oauth-all'
        : 'uk-cs-mock uk-ob-all uk-oauth-all';

    const normalisedCountry = country?.toUpperCase();
    const countryProviders = normalisedCountry ? COUNTRY_PROVIDER_FILTERS[normalisedCountry] : undefined;

    let defaultProviders: string;
    if (!countryProviders || normalisedCountry === 'GB') {
        // No country, unknown country, or explicitly GB — use the UK filter,
        // which alone carries the sandbox mock-bank token.
        defaultProviders = ukProviders;
    } else {
        defaultProviders = countryProviders;
    }

    const params = new URLSearchParams({
        response_type: 'code',
        client_id: requireEnv('TRUELAYER_CLIENT_ID'),
        scope: TL_SCOPES,
        redirect_uri: requireEnv('TRUELAYER_REDIRECT_URI'),
        state,
        providers: providerFilter ?? defaultProviders,
        // Sandbox needs the mock category visible AND the mock provider above.
        enable_mock: IS_LIVE ? 'false' : 'true',
        enable_oauth_providers: 'true',
        enable_open_banking_providers: 'true',
        enable_credentials_sharing_providers: 'false',
    });
    return `${TL_AUTH_BASE}/?${params.toString()}`;
}
