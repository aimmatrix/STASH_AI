// supabase/functions/_shared/plaidClient.ts
//
// Thin Plaid REST client for the edge functions. Sibling of trueLayerClient.ts
// and enableBankingClient.ts — same shape (env resolution, typed helpers, no
// SDK dependency), adapted to Plaid's flat POST-with-credentials-in-body API.
//
// Auth model: unlike TrueLayer/Enable Banking there is no OAuth dance for US
// server-to-server calls — every request carries `client_id` + `secret` in the
// JSON body. The per-user grant is the `access_token` returned by
// /item/public_token/exchange, which we store encrypted in
// bank_connections.access_token_ciphertext (AES-GCM, see cryptoTokens.ts).
//
// We deliberately use **Hosted Link** rather than Plaid's React Native SDK:
// hosted_link returns a plain https URL we open with expo-web-browser, so the
// whole flow stays OTA-updatable. The native SDK would need an EAS rebuild —
// the same trap that currently blocks Stripe Financial Connections
// (see lib/featureFlags.ts:112-121).

const PLAID_HOSTS: Record<string, string> = {
    sandbox: 'https://sandbox.plaid.com',
    production: 'https://production.plaid.com',
};

/** 'sandbox' | 'production'. Defaults to sandbox so a missing env var can never
 *  accidentally hit live banking data. */
export const PLAID_ENV: string = (() => {
    const raw = (Deno.env.get('PLAID_ENV') ?? 'sandbox').trim().toLowerCase();
    return raw in PLAID_HOSTS ? raw : 'sandbox';
})();

export const PLAID_HOST: string = PLAID_HOSTS[PLAID_ENV];

/** Secrets required for any authenticated Plaid call. Surfaced by the probe
 *  path in plaid-link-token so setup problems are diagnosable without logs. */
export const PLAID_REQUIRED_ENV: ReadonlyArray<string> = [
    'PLAID_CLIENT_ID',
    'PLAID_SECRET',
];

export function findMissingPlaidEnv(): string[] {
    return PLAID_REQUIRED_ENV.filter((name) => !Deno.env.get(name));
}

/** Plaid returns a structured error body on every 4xx. Preserve the codes —
 *  `error_code` is what callers branch on (e.g. ITEM_LOGIN_REQUIRED). */
export class PlaidError extends Error {
    constructor(
        message: string,
        readonly status: number,
        readonly errorCode: string | null,
        readonly errorType: string | null,
        readonly requestId: string | null,
    ) {
        super(message);
        this.name = 'PlaidError';
    }
}

async function plaidPost<T>(path: string, body: Record<string, unknown>): Promise<T> {
    const clientId = Deno.env.get('PLAID_CLIENT_ID');
    const secret = Deno.env.get('PLAID_SECRET');
    if (!clientId || !secret) {
        throw new Error('PLAID_CLIENT_ID / PLAID_SECRET not set — cannot call Plaid');
    }

    const res = await fetch(`${PLAID_HOST}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: clientId, secret, ...body }),
    });

    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
        json = text ? JSON.parse(text) : {};
    } catch {
        // fall through — non-JSON body is itself the error detail
    }

    if (!res.ok) {
        const errorCode = typeof json.error_code === 'string' ? json.error_code : null;
        const errorType = typeof json.error_type === 'string' ? json.error_type : null;
        const requestId = typeof json.request_id === 'string' ? json.request_id : null;
        const display = typeof json.error_message === 'string' ? json.error_message : text.slice(0, 300);
        // NEVER log the request body — it contains client_id/secret/access_token.
        console.error(`[plaidClient] ${path} → ${res.status} ${errorCode ?? 'unknown'} (request_id=${requestId ?? 'n/a'})`);
        throw new PlaidError(display || `Plaid ${path} failed`, res.status, errorCode, errorType, requestId);
    }

    return json as T;
}

// ── /link/token/create ──────────────────────────────────────────────────────

export interface CreateHostedLinkTokenArgs {
    /** Stable per-user id. Plaid links sessions by this, so it must be the
     *  Supabase auth user id, never an email or anything rotating. */
    clientUserId: string;
    /** ISO-3166 alpha-2 list, e.g. ['GB'] or ['US']. */
    countryCodes: string[];
    /** Plaid products to request, e.g. ['transactions']. */
    products: string[];
    /** Where Plaid POSTs item/transaction events. */
    webhook: string;
    /** https URL Plaid sends the browser to when Hosted Link finishes. MUST be
     *  registered under Allowed redirect URIs in the Plaid dashboard. */
    completionRedirectUri: string;
    language?: string;
}

export interface LinkTokenResponse {
    link_token: string;
    expiration: string;
    hosted_link_url: string;
    request_id?: string;
}

export function createHostedLinkToken(args: CreateHostedLinkTokenArgs): Promise<LinkTokenResponse> {
    return plaidPost<LinkTokenResponse>('/link/token/create', {
        client_name: 'Stash AI',
        language: args.language ?? 'en',
        country_codes: args.countryCodes,
        user: { client_user_id: args.clientUserId },
        products: args.products,
        webhook: args.webhook,
        // Hosted Link handles the OAuth handoff itself, so we do NOT pass a
        // top-level `redirect_uri` — that parameter is for the native/web SDKs.
        // `completion_redirect_uri` still has to be an allow-listed URI.
        hosted_link: { completion_redirect_uri: args.completionRedirectUri },
    });
}

// ── /link/token/get ─────────────────────────────────────────────────────────
// How we retrieve the public_token WITHOUT it ever touching the client: after
// Hosted Link finishes we look the session up by its link_token and read the
// item_add_results out of it.

export interface LinkSessionItemAddResult {
    public_token?: string;
    institution?: { institution_id?: string; name?: string } | null;
    accounts?: Array<{ id?: string; name?: string; mask?: string; type?: string; subtype?: string }>;
}

export interface LinkTokenGetResponse {
    link_token: string;
    created_at?: string;
    expiration?: string;
    link_sessions?: Array<{
        link_session_id?: string;
        finished_at?: string | null;
        results?: { item_add_results?: LinkSessionItemAddResult[] } | null;
    }>;
}

export function getLinkToken(linkToken: string): Promise<LinkTokenGetResponse> {
    return plaidPost<LinkTokenGetResponse>('/link/token/get', { link_token: linkToken });
}

/** Pull the first completed item-add out of a /link/token/get response.
 *  Returns null when the user hasn't finished (or abandoned) the session. */
export function firstFinishedItemAdd(res: LinkTokenGetResponse): LinkSessionItemAddResult | null {
    for (const session of res.link_sessions ?? []) {
        if (!session.finished_at) continue;
        for (const add of session.results?.item_add_results ?? []) {
            if (typeof add.public_token === 'string' && add.public_token.length > 0) return add;
        }
    }
    return null;
}

// ── /item/public_token/exchange ─────────────────────────────────────────────

export interface ExchangeResponse {
    access_token: string;
    item_id: string;
    request_id?: string;
}

export function exchangePublicToken(publicToken: string): Promise<ExchangeResponse> {
    return plaidPost<ExchangeResponse>('/item/public_token/exchange', { public_token: publicToken });
}

// ── /accounts/get ───────────────────────────────────────────────────────────

export interface PlaidAccount {
    account_id: string;
    name?: string | null;
    official_name?: string | null;
    mask?: string | null;
    type?: string | null;
    subtype?: string | null;
    balances?: {
        current?: number | null;
        available?: number | null;
        limit?: number | null;
        iso_currency_code?: string | null;
        unofficial_currency_code?: string | null;
    } | null;
}

export interface AccountsGetResponse {
    accounts: PlaidAccount[];
    item?: { item_id?: string; institution_id?: string | null } | null;
    request_id?: string;
}

export function getAccounts(accessToken: string): Promise<AccountsGetResponse> {
    return plaidPost<AccountsGetResponse>('/accounts/get', { access_token: accessToken });
}

// ── /institutions/get_by_id ─────────────────────────────────────────────────

export interface InstitutionResponse {
    institution: { institution_id: string; name?: string; logo?: string | null };
}

export function getInstitution(institutionId: string, countryCodes: string[]): Promise<InstitutionResponse> {
    return plaidPost<InstitutionResponse>('/institutions/get_by_id', {
        institution_id: institutionId,
        country_codes: countryCodes,
        options: { include_optional_metadata: true },
    });
}

// ── /webhook_verification_key/get ───────────────────────────────────────────
// Plaid signs webhooks with a JWT in the `Plaid-Verification` header. The
// verifying JWK is fetched by the JWT's `kid`. See plaid-webhook/index.ts.

export interface VerificationKeyResponse {
    key: {
        kid: string;
        kty: string;
        crv: string;
        x: string;
        y: string;
        alg: string;
        use: string;
        expired_at?: number | null;
    };
}

export function getWebhookVerificationKey(keyId: string): Promise<VerificationKeyResponse> {
    return plaidPost<VerificationKeyResponse>('/webhook_verification_key/get', { key_id: keyId });
}
