// Shared TrueLayer Payments API v3 client for Stash edge functions.
//
// Payments API v3:
//   Sandbox: https://api.truelayer-sandbox.com / https://auth.truelayer-sandbox.com
//   Live:    https://api.truelayer.com         / https://auth.truelayer.com
//
// Env vars:
//   TRUELAYER_CLIENT_ID
//   TRUELAYER_CLIENT_SECRET
//   TRUELAYER_ENV                    'sandbox' | 'live'
//   TRUELAYER_PIS_KID                key id from Payments Settings
//   TRUELAYER_PIS_PRIVATE_KEY        P-521 private key PEM (PKCS8 preferred; SEC1 accepted)
//   TRUELAYER_PIS_RETURN_URI         registered HPP return URI, e.g. stashai://split-bill-payment
//
// TrueLayer request signatures are detached ES512 JWS values in Tl-Signature.

const ENV = (Deno.env.get('TRUELAYER_ENV') ?? 'sandbox').toLowerCase();
const IS_LIVE = ENV === 'live';

export const TL_PIS_AUTH_BASE = IS_LIVE
    ? 'https://auth.truelayer.com'
    : 'https://auth.truelayer-sandbox.com';

export const TL_PIS_API_BASE = IS_LIVE
    ? 'https://api.truelayer.com'
    : 'https://api.truelayer-sandbox.com';

export const TL_PIS_HPP_BASE = IS_LIVE
    ? 'https://payment.truelayer.com'
    : 'https://payment.truelayer-sandbox.com';

const ALLOWED_WEBHOOK_JKUS = new Set([
    'https://webhooks.truelayer.com/.well-known/jwks',
    'https://webhooks.truelayer-sandbox.com/.well-known/jwks',
]);

const textEncoder = new TextEncoder();

let cachedAccessToken: { token: string; expiresAtMs: number } | null = null;
let cachedSigningKey: CryptoKey | null = null;
let cachedWebhookJwks: { jku: string; keys: JsonWebKey[]; expiresAtMs: number } | null = null;

export type PisCurrency = 'GBP' | 'EUR';

export interface PisUser {
    id: string;
    name: string;
    email?: string;
    phone?: string;
}

export type PisBeneficiary =
    | {
        type: 'external_account';
        account_holder_name: string;
        account_identifier:
        | {
            type: 'sort_code_account_number';
            sort_code: string;
            account_number: string;
        }
        | {
            type: 'iban';
            iban: string;
        };
    }
    | {
        type: 'merchant_account';
        merchant_account_id: string;
        account_holder_name?: string;
    };

export interface CreatePaymentOptions {
    idempotencyKey?: string;
    user?: PisUser;
    metadata?: Record<string, string>;
    countryCode?: string;
    languageCode?: string;
}

export interface CreatePaymentResult {
    payment_id: string;
    resource_token: string;
    hpp_url: string;
}

export interface PaymentStatusResult {
    payment_id: string;
    status: string;
    amount_in_minor: number;
    currency: string;
    executed_at: string | null;
    settled_at: string | null;
    raw: Record<string, unknown>;
}

interface TokenResponse {
    access_token: string;
    expires_in: number;
    token_type: string;
    scope: string;
}

function requireEnv(name: string): string {
    const value = Deno.env.get(name);
    if (!value) throw new Error(`${name} env var not set`);
    return value;
}

function base64UrlEncode(bytes: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlEncodeString(value: string): string {
    return base64UrlEncode(textEncoder.encode(value));
}

function base64UrlDecode(value: string): Uint8Array {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}

function parseJsonObject(value: string): Record<string, unknown> {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Expected JSON object');
    }
    return parsed as Record<string, unknown>;
}

function pemToDer(pem: string): { label: string; der: Uint8Array } {
    const normalized = pem.trim().replace(/\\n/g, '\n');
    const match = normalized.match(/-----BEGIN ([^-]+)-----([\s\S]+?)-----END \1-----/);
    if (!match) throw new Error('Invalid PEM private key');

    const label = match[1];
    const body = match[2].replace(/\s+/g, '');
    return { label, der: Uint8Array.from(atob(body), c => c.charCodeAt(0)) };
}

function encodeDerLength(length: number): Uint8Array {
    if (length < 128) return new Uint8Array([length]);

    const bytes: number[] = [];
    let remaining = length;
    while (remaining > 0) {
        bytes.unshift(remaining & 0xff);
        remaining >>= 8;
    }
    return new Uint8Array([0x80 | bytes.length, ...bytes]);
}

function derSequence(...parts: Uint8Array[]): Uint8Array {
    return derTag(0x30, concatBytes(...parts));
}

function derTag(tag: number, value: Uint8Array): Uint8Array {
    return concatBytes(new Uint8Array([tag]), encodeDerLength(value.length), value);
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
    const total = parts.reduce((sum, part) => sum + part.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
        out.set(part, offset);
        offset += part.length;
    }
    return out;
}

function wrapSec1EcPrivateKeyAsPkcs8(sec1Der: Uint8Array): Uint8Array {
    const version = new Uint8Array([0x02, 0x01, 0x00]);
    const idEcPublicKey = new Uint8Array([0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01]);
    const secp521r1 = new Uint8Array([0x06, 0x05, 0x2b, 0x81, 0x04, 0x00, 0x23]);
    const algorithmIdentifier = derSequence(idEcPublicKey, secp521r1);
    const privateKey = derTag(0x04, sec1Der);
    return derSequence(version, algorithmIdentifier, privateKey);
}

async function getSigningKey(): Promise<CryptoKey> {
    if (cachedSigningKey) return cachedSigningKey;

    const { label, der } = pemToDer(requireEnv('TRUELAYER_PIS_PRIVATE_KEY'));
    const pkcs8 = label === 'EC PRIVATE KEY' ? wrapSec1EcPrivateKeyAsPkcs8(der) : der;

    cachedSigningKey = await crypto.subtle.importKey(
        'pkcs8',
        pkcs8,
        { name: 'ECDSA', namedCurve: 'P-521' },
        false,
        ['sign'],
    );
    return cachedSigningKey;
}

function pathFromUrl(url: string): string {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/\/+$/, '');
    return path || '/';
}

function canonicalSignedPayload(input: {
    method: string;
    path: string;
    headers: Record<string, string>;
    signedHeaderNames: string[];
    body: string;
}): string {
    const lines = [`${input.method.toUpperCase()} ${input.path}`];
    for (const headerName of input.signedHeaderNames) {
        const value = input.headers[headerName];
        if (value == null) throw new Error(`Missing signed header ${headerName}`);
        lines.push(`${headerName}: ${value}`);
    }
    return `${lines.join('\n')}\n${input.body}`;
}

async function signRequest(input: {
    method: string;
    path: string;
    idempotencyKey: string;
    body: string;
}): Promise<string> {
    const kid = requireEnv('TRUELAYER_PIS_KID');
    const signedHeaderNames = ['Idempotency-Key'];
    const protectedHeader = {
        alg: 'ES512',
        kid,
        tl_version: '2',
        tl_headers: signedHeaderNames.join(','),
    };
    const payload = canonicalSignedPayload({
        method: input.method,
        path: input.path,
        headers: { 'Idempotency-Key': input.idempotencyKey },
        signedHeaderNames,
        body: input.body,
    });
    const protectedB64 = base64UrlEncodeString(JSON.stringify(protectedHeader));
    const payloadB64 = base64UrlEncodeString(payload);
    const signingInput = `${protectedB64}.${payloadB64}`;
    const signature = await crypto.subtle.sign(
        { name: 'ECDSA', hash: 'SHA-512' },
        await getSigningKey(),
        textEncoder.encode(signingInput),
    );
    return `${protectedB64}..${base64UrlEncode(new Uint8Array(signature))}`;
}

async function getPaymentsAccessToken(): Promise<string> {
    const now = Date.now();
    if (cachedAccessToken && cachedAccessToken.expiresAtMs - now > 60_000) {
        return cachedAccessToken.token;
    }

    const body = new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: requireEnv('TRUELAYER_CLIENT_ID'),
        client_secret: requireEnv('TRUELAYER_CLIENT_SECRET'),
        scope: 'payments',
    });
    const res = await fetch(`${TL_PIS_AUTH_BASE}/connect/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
    });

    if (!res.ok) {
        throw new Error(`TrueLayer payments token failed: ${res.status} ${await res.text()}`);
    }

    const json = await res.json() as TokenResponse;
    cachedAccessToken = {
        token: json.access_token,
        expiresAtMs: now + Math.max(0, json.expires_in - 60) * 1000,
    };
    return json.access_token;
}

function defaultPaymentUser(): PisUser {
    return {
        id: crypto.randomUUID(),
        name: 'Stash AI User',
        email: Deno.env.get('TRUELAYER_PIS_DEFAULT_USER_EMAIL') ?? 'payments@stashai.co.uk',
    };
}

function buildFallbackHppUrl(paymentId: string, resourceToken: string): string {
    const returnUri = requireEnv('TRUELAYER_PIS_RETURN_URI');
    const hash = new URLSearchParams({
        payment_id: paymentId,
        resource_token: resourceToken,
        return_uri: returnUri,
    });
    return `${TL_PIS_HPP_BASE}/payments#${hash.toString()}`;
}

function normalizeCreatePaymentResponse(json: Record<string, unknown>): CreatePaymentResult {
    const paymentId = typeof json.id === 'string' ? json.id : '';
    const resourceToken = typeof json.resource_token === 'string' ? json.resource_token : '';
    const hostedPage = json.hosted_page && typeof json.hosted_page === 'object'
        ? json.hosted_page as Record<string, unknown>
        : null;
    const hppUrl =
        (hostedPage && typeof hostedPage.uri === 'string' ? hostedPage.uri : null)
        ?? (typeof json.hpp_url === 'string' ? json.hpp_url : null)
        ?? (paymentId && resourceToken ? buildFallbackHppUrl(paymentId, resourceToken) : '');

    if (!paymentId || !resourceToken || !hppUrl) {
        throw new Error('TrueLayer payment response missing id, resource_token, or hosted page URL');
    }
    return { payment_id: paymentId, resource_token: resourceToken, hpp_url: hppUrl };
}

export async function createPayment(
    amount_in_minor: number,
    currency: PisCurrency,
    beneficiary: PisBeneficiary,
    reference: string,
    options: CreatePaymentOptions = {},
): Promise<CreatePaymentResult> {
    if (!Number.isInteger(amount_in_minor) || amount_in_minor <= 0) {
        throw new Error('amount_in_minor must be a positive integer');
    }

    const url = `${TL_PIS_API_BASE}/v3/payments`;
    const path = pathFromUrl(url);
    const idempotencyKey = options.idempotencyKey ?? crypto.randomUUID();
    const body = JSON.stringify({
        amount_in_minor,
        currency,
        payment_method: {
            type: 'bank_transfer',
            provider_selection: {
                type: 'user_selected',
                scheme_selection: {
                    type: 'instant_only',
                    allow_remitter_fee: false,
                },
            },
            beneficiary: {
                ...beneficiary,
                statement_reference: reference,
            },
        },
        hosted_page: {
            country_code: options.countryCode ?? 'GB',
            language_code: options.languageCode ?? 'en',
            return_uri: requireEnv('TRUELAYER_PIS_RETURN_URI'),
            max_wait_for_result: 3,
        },
        user: options.user ?? defaultPaymentUser(),
        metadata: options.metadata,
    });
    const signature = await signRequest({ method: 'POST', path, idempotencyKey, body });
    const token = await getPaymentsAccessToken();

    const res = await fetch(url, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey,
            'Tl-Signature': signature,
        },
        body,
    });

    if (!res.ok) {
        throw new Error(`TrueLayer payment create failed: ${res.status} ${await res.text()}`);
    }

    return normalizeCreatePaymentResponse(parseJsonObject(await res.text()));
}

export async function getPaymentStatus(payment_id: string): Promise<PaymentStatusResult> {
    if (!payment_id) throw new Error('payment_id is required');

    const res = await fetch(`${TL_PIS_API_BASE}/v3/payments/${encodeURIComponent(payment_id)}`, {
        headers: { Authorization: `Bearer ${await getPaymentsAccessToken()}` },
    });

    if (!res.ok) {
        throw new Error(`TrueLayer payment status failed: ${res.status} ${await res.text()}`);
    }

    const raw = parseJsonObject(await res.text());
    return {
        payment_id: typeof raw.id === 'string' ? raw.id : payment_id,
        status: typeof raw.status === 'string' ? raw.status : 'unknown',
        amount_in_minor: typeof raw.amount_in_minor === 'number' ? raw.amount_in_minor : 0,
        currency: typeof raw.currency === 'string' ? raw.currency : '',
        executed_at: typeof raw.executed_at === 'string' ? raw.executed_at : null,
        settled_at: typeof raw.settled_at === 'string' ? raw.settled_at : null,
        raw,
    };
}

function getHeaderValue(headers: Headers, name: string): string | null {
    return headers.get(name) ?? headers.get(name.toLowerCase()) ?? headers.get(name.toUpperCase());
}

function signedHeadersFromJoseHeader(header: Record<string, unknown>): string[] {
    const tlHeaders = typeof header.tl_headers === 'string' ? header.tl_headers : '';
    return tlHeaders
        .split(',')
        .map(part => part.trim())
        .filter(Boolean);
}

async function fetchWebhookJwks(jku: string): Promise<JsonWebKey[]> {
    const now = Date.now();
    if (cachedWebhookJwks && cachedWebhookJwks.jku === jku && cachedWebhookJwks.expiresAtMs > now) {
        return cachedWebhookJwks.keys;
    }

    const res = await fetch(jku);
    if (!res.ok) throw new Error(`TrueLayer webhook JWKS fetch failed: ${res.status}`);

    const json = parseJsonObject(await res.text());
    const keys = Array.isArray(json.keys) ? json.keys as JsonWebKey[] : [];
    cachedWebhookJwks = { jku, keys, expiresAtMs: now + 60 * 60 * 1000 };
    return keys;
}

export async function verifyWebhookSignature(
    headers: Headers,
    body: string,
    path = Deno.env.get('TRUELAYER_PIS_WEBHOOK_PATH') ?? '/truelayer-pis-webhook',
): Promise<boolean> {
    const signatureHeader = getHeaderValue(headers, 'Tl-Signature');
    if (!signatureHeader) return false;

    const parts = signatureHeader.split('.');
    if (parts.length !== 3 || parts[1] !== '') return false;

    const joseHeader = parseJsonObject(new TextDecoder().decode(base64UrlDecode(parts[0])));
    if (joseHeader.alg !== 'ES512' || joseHeader.tl_version !== '2') return false;

    const jku = typeof joseHeader.jku === 'string' ? joseHeader.jku : '';
    if (!ALLOWED_WEBHOOK_JKUS.has(jku)) return false;

    const kid = typeof joseHeader.kid === 'string' ? joseHeader.kid : '';
    const jwks = await fetchWebhookJwks(jku);
    const jwk = jwks.find(key => key.kid === kid);
    if (!jwk) return false;

    const signedHeaderNames = signedHeadersFromJoseHeader(joseHeader);
    const canonicalHeaders: Record<string, string> = {};
    for (const headerName of signedHeaderNames) {
        const value = getHeaderValue(headers, headerName);
        if (value == null) return false;
        canonicalHeaders[headerName] = value;
    }

    const payload = canonicalSignedPayload({
        method: 'POST',
        path,
        headers: canonicalHeaders,
        signedHeaderNames,
        body,
    });
    const signingInput = `${parts[0]}.${base64UrlEncodeString(payload)}`;
    const key = await crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'ECDSA', namedCurve: 'P-521' },
        false,
        ['verify'],
    );

    return crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-512' },
        key,
        base64UrlDecode(parts[2]),
        textEncoder.encode(signingInput),
    );
}
