// Shared Enable Banking API client for Stash edge functions.
//
// Enable Banking is a PSD2 aggregator (2,700+ EEA banks, one API). Unlike
// TrueLayer's OAuth-per-connection model, Enable Banking authenticates every
// request with an APP-LEVEL RS256 JWT signed by a private key we hold. There
// is NO per-user access/refresh token: once the end user consents, the
// returned account `uid`s carry the consent, and we keep calling with the same
// app JWT until the consent's `valid_until` passes. See _shared/trueLayerClient.ts
// for the sibling provider.
//
// Env vars (set in Supabase project secrets):
//   ENABLEBANKING_APP_ID       application id — used as the JWT `kid`
//   ENABLEBANKING_PRIVATE_KEY  RS256 private key. Either a raw PKCS#8 PEM
//                              ("-----BEGIN PRIVATE KEY-----…") or that PEM
//                              base64-encoded (to dodge multiline-secret pain).
//   ENABLEBANKING_REDIRECT_URL default redirect the bank sends the user back
//                              to, e.g. stashai://enablebanking-callback. MUST
//                              be whitelisted on the app in the Control Panel.
//   ENABLEBANKING_ENV          'sandbox' | 'live' — informational only; the API
//                              host is the same, the app's own type decides
//                              whether it reaches ASPSP sandboxes or live banks.
//
// API host is constant for both sandbox and live apps.
const API_BASE = 'https://api.enablebanking.com';

const ENV = (Deno.env.get('ENABLEBANKING_ENV') ?? 'sandbox').toLowerCase();
export const EB_ENV: 'live' | 'sandbox' = ENV === 'live' ? 'live' : 'sandbox';

function requireEnv(name: string): string {
    const v = Deno.env.get(name);
    if (!v) throw new Error(`${name} env var not set`);
    return v;
}

// ─── JWT signing (RS256 via WebCrypto) ──────────────────────────────────────

const b64url = (bytes: Uint8Array): string => {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const b64urlStr = (s: string): string => b64url(new TextEncoder().encode(s));

function pemToPkcs8Der(privateKeyEnv: string): Uint8Array {
    // Accept either a raw PEM or a base64-encoded PEM blob.
    let pem = privateKeyEnv.trim();
    if (!pem.includes('BEGIN')) {
        // Assume the whole PEM was base64-encoded to survive as a single-line secret.
        pem = new TextDecoder().decode(
            Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)),
        );
    }
    const body = pem
        .replace(/-----BEGIN [^-]+-----/, '')
        .replace(/-----END [^-]+-----/, '')
        .replace(/\s+/g, '');
    return Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
}

let cachedKey: CryptoKey | null = null;
async function getSigningKey(): Promise<CryptoKey> {
    if (cachedKey) return cachedKey;
    const der = pemToPkcs8Der(requireEnv('ENABLEBANKING_PRIVATE_KEY'));
    cachedKey = await crypto.subtle.importKey(
        'pkcs8',
        der,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['sign'],
    );
    return cachedKey;
}

// Build a short-lived app-authorisation JWT. Expires in 1h (Enable Banking
// requires exp − iat ≤ 24h; we keep it tight since we mint one per request).
async function makeJwt(): Promise<string> {
    const appId = requireEnv('ENABLEBANKING_APP_ID');
    const iat = Math.floor(Date.now() / 1000);
    const header = { typ: 'JWT', alg: 'RS256', kid: appId };
    const body = {
        iss: 'enablebanking.com',
        aud: 'api.enablebanking.com',
        iat,
        exp: iat + 3600,
    };
    const signingInput = `${b64urlStr(JSON.stringify(header))}.${b64urlStr(JSON.stringify(body))}`;
    const key = await getSigningKey();
    const sig = await crypto.subtle.sign(
        { name: 'RSASSA-PKCS1-v1_5' },
        key,
        new TextEncoder().encode(signingInput),
    );
    return `${signingInput}.${b64url(new Uint8Array(sig))}`;
}

async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
    const jwt = await makeJwt();
    const res = await fetch(`${API_BASE}${path}`, {
        method,
        headers: {
            Authorization: `Bearer ${jwt}`,
            ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!res.ok) {
        throw new Error(`Enable Banking ${method} ${path} failed: ${res.status} ${await res.text()}`);
    }
    return res.json() as Promise<T>;
}

// ─── Types (only the fields we consume) ─────────────────────────────────────

export interface EBAspsp {
    name: string;
    country: string;
    psu_types?: string[];
    logo?: string;
    maximum_consent_validity?: number; // seconds
}

export interface EBStartAuthResult {
    url: string;
    authorization_id: string;
    psu_id_hash: string;
}

export interface EBAccount {
    uid: string;
    name?: string;
    product?: string;
    currency: string;
    cash_account_type?: string; // CACC | SVGS | CARD | LOAN | …
    usage?: string; // PRIV | ORGA
    account_id?: { iban?: string; other?: { identification?: string } } | null;
}

export interface EBSession {
    session_id: string;
    accounts: EBAccount[];
    aspsp: { name: string; country: string };
    access: { valid_until: string; balances?: boolean; transactions?: boolean };
    psu_type?: string;
}

export interface EBBalance {
    name?: string;
    balance_amount: { currency: string; amount: string };
    balance_type: string; // CLBD | ITAV | XPCD | …
}

export interface EBTransaction {
    entry_reference?: string;
    transaction_amount: { currency: string; amount: string };
    credit_debit_indicator: 'CRDT' | 'DBIT';
    status: string; // BOOK | PDNG
    booking_date?: string;
    value_date?: string;
    creditor?: { name?: string } | null;
    debtor?: { name?: string } | null;
    remittance_information?: string[];
}

// ─── API calls ──────────────────────────────────────────────────────────────

export async function getAspsps(country: string): Promise<EBAspsp[]> {
    const json = await api<{ aspsps: EBAspsp[] }>('GET', `/aspsps?country=${encodeURIComponent(country)}`);
    return json.aspsps ?? [];
}

export async function startAuth(opts: {
    name: string;
    country: string;
    redirectUrl: string;
    state: string;
    psuType?: 'personal' | 'business';
    validUntil: string; // ISO
}): Promise<EBStartAuthResult> {
    return api<EBStartAuthResult>('POST', '/auth', {
        access: { valid_until: opts.validUntil },
        aspsp: { name: opts.name, country: opts.country },
        state: opts.state,
        redirect_url: opts.redirectUrl,
        psu_type: opts.psuType ?? 'personal',
    });
}

export async function createSession(code: string): Promise<EBSession> {
    return api<EBSession>('POST', '/sessions', { code });
}

export async function getBalances(accountUid: string): Promise<EBBalance[]> {
    const json = await api<{ balances: EBBalance[] }>('GET', `/accounts/${accountUid}/balances`);
    return json.balances ?? [];
}

// Fetch the account resource (GET /accounts/{uid}/details). Enable Banking
// returns the account fields (like EBAccount), and some ASPSPs nest them under
// `account`. We read cash_account_type defensively from either location so
// enablebanking-sync can self-heal a mis-stored account_type on the next sync.
export async function getAccountDetails(accountUid: string): Promise<EBAccount> {
    const json = await api<EBAccount & { account?: EBAccount }>(
        'GET',
        `/accounts/${accountUid}/details`,
    );
    const cashAccountType = json.cash_account_type ?? json.account?.cash_account_type;
    return { ...json, cash_account_type: cashAccountType };
}

export async function getTransactions(
    accountUid: string,
    opts?: { dateFrom?: string; continuationKey?: string },
): Promise<{ transactions: EBTransaction[]; continuation_key: string | null }> {
    const params = new URLSearchParams();
    if (opts?.dateFrom) params.set('date_from', opts.dateFrom);
    if (opts?.continuationKey) params.set('continuation_key', opts.continuationKey);
    const qs = params.toString() ? `?${params}` : '';
    return api<{ transactions: EBTransaction[]; continuation_key: string | null }>(
        'GET',
        `/accounts/${accountUid}/transactions${qs}`,
    );
}

// ─── Field mapping helpers (Enable Banking → our provider-agnostic schema) ──

// Map ISO 20022 cash_account_type to the bank_accounts.account_type vocabulary
// used by the TrueLayer path ('TRANSACTION'|'SAVINGS'|'CREDIT_CARD'|'LOAN').
//
// CARD deliberately maps to TRANSACTION, not CREDIT_CARD: ISO "CARD" means
// "account tied to a card" and covers plain debit cards (e.g. S-Pankki Visa).
// Enable Banking supplies no credit-limit/statement data either way, so
// classifying these as credit cards routes them into a credit-card UI that
// can never be populated. Matches the TrueLayer convention that linked
// open-banking card accounts stay TRANSACTION (lib/banking/trueLayer.ts).
export function mapAccountType(cashAccountType?: string): string {
    switch ((cashAccountType ?? '').toUpperCase()) {
        case 'SVGS': return 'SAVINGS';
        case 'LOAN': return 'LOAN';
        case 'CARD':
        case 'CACC':
        case 'TRAN':
        case 'CASH':
        default: return 'TRANSACTION';
    }
}

// Minor-unit exponents for the currencies we care about. Most are 2; the few
// zero-decimal ones (JPY, KRW, …) would silently 100× if we assumed 2.
// Mirrors the currency-aware minor-units concern in the truelayer-sync path.
const MINOR_EXPONENT: Readonly<Record<string, number>> = {
    JPY: 0, KRW: 0, CLP: 0, ISK: 0, HUF: 0, VND: 0,
    BHD: 3, KWD: 3, OMR: 3, TND: 3,
};

// Convert a decimal amount string ("61.55") to integer minor units, honouring
// the currency's exponent. Parses without float rounding error.
export function toMinor(amount: string, currency: string): number | null {
    if (amount == null) return null;
    const exp = MINOR_EXPONENT[(currency ?? '').toUpperCase()] ?? 2;
    const neg = amount.trim().startsWith('-');
    const [intPart, fracRaw = ''] = amount.trim().replace(/^[-+]/, '').split('.');
    const frac = (fracRaw + '0'.repeat(exp)).slice(0, exp);
    const digits = `${intPart}${frac}`.replace(/^0+(?=\d)/, '');
    const n = Number(digits);
    if (!Number.isFinite(n)) return null;
    return neg ? -n : n;
}

// Pick the most useful balance for our "current" / "available" columns.
// Priority: booked/closing for current, interim-available/expected for available.
export function pickBalances(balances: EBBalance[]): {
    current: EBBalance | null;
    available: EBBalance | null;
    currency: string | null;
} {
    const byType = (types: string[]) =>
        balances.find((b) => types.includes((b.balance_type ?? '').toUpperCase())) ?? null;
    const current = byType(['CLBD', 'PRCD', 'ITBD']) ?? balances[0] ?? null;
    const available = byType(['ITAV', 'XPCD', 'OPAV']) ?? null;
    const currency = current?.balance_amount?.currency ?? available?.balance_amount?.currency ?? null;
    return { current, available, currency };
}
