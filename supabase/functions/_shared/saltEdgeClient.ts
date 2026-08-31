// Shared Salt Edge Open Banking Gateway client for Stash edge functions.
//
// Account Information API (AIS) v6.
//   Base: https://www.saltedge.com/api/v6
//
// Env vars this module needs once a Test-access API key exists:
//   SALTEDGE_APP_ID   — from Settings → Applications → API keys
//   SALTEDGE_SECRET   — from Settings → Applications → API keys
// Neither is required yet — see saltedge-callback/index.ts, which is the
// only consumer of this file so far and needs neither (it only VERIFIES
// inbound callbacks, which uses Salt Edge's PUBLIC key below, not our own
// App-id/Secret). Anything that CALLS Salt Edge's API (creating a customer,
// creating a connect_url) is follow-up work gated on:
//   1. Test access being approved (request submitted 2026-08-31), and
//   2. An API key being generated on the dashboard once approved.
// Do not add SALTEDGE_APP_ID/SALTEDGE_SECRET to REQUIRED_ENV in any function
// until that work actually lands — an unused required-env check would make
// the callback function fail closed for no reason.

export const SALTEDGE_API_BASE = 'https://www.saltedge.com/api/v6';

// Salt Edge's callback-signing PUBLIC key (Signature-key-version: 6.0), as
// published at https://docs.saltedge.com/v6/#callbacks-signature (fetched
// 2026-08-31). This is not a secret — it's the public half of the keypair
// Salt Edge uses to sign every callback POST, so we can verify a callback
// really came from them. Safe to hardcode; rotates only if Salt Edge bumps
// the signature-key-version (check the Signature-key-version header if
// verification ever starts failing across the board).
const SALTEDGE_CALLBACK_PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA8qxSS5BmftHK/eyW+o98
NR89TyDmz1V8e6yyFdoMPddEYN4Bcidkk2whoJEc/T/AKghHQ9Nq+DuebnRYYcSJ
YT99VbR1PpIw2R9i8z+DZ79hoizy6z+rwxGANnJOr5BDF5HUKJ8uKS9yGRieojFv
Y9j+rxH6Fj6P90bO4d2igYYspKVoI3Zb3hWS0LrWN+JXAaW9qcOmQPTgO0WG0MUK
gB3NNMfN7gMIkl3chbaULiEgVciP2qZTIGb1b7IDr5+fA9oVVGaXiybdieGHIa4J
S7JNTf0JjWrIKd2DaczKULnghqNQsnoCu+S8BurEOJR5EN1BBfQBPlbSh+ru1zgZ
AQIDAQAB
-----END PUBLIC KEY-----`;

let cachedPublicKey: CryptoKey | null = null;

function pemToArrayBuffer(pem: string): ArrayBuffer {
    const base64 = pem
        .replace('-----BEGIN PUBLIC KEY-----', '')
        .replace('-----END PUBLIC KEY-----', '')
        .replace(/\s+/g, '');
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
}

async function getCallbackPublicKey(): Promise<CryptoKey> {
    if (cachedPublicKey) return cachedPublicKey;
    cachedPublicKey = await crypto.subtle.importKey(
        'spki',
        pemToArrayBuffer(SALTEDGE_CALLBACK_PUBLIC_KEY_PEM),
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify'],
    );
    return cachedPublicKey;
}

function base64ToBytes(b64: string): Uint8Array {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}

// Salt Edge signs `${callback_url}|${raw_post_body}` with their private key
// and sends the base64 signature in the `Signature` request header. This
// verifies that signature against their published public key.
//
// `callbackUrl` MUST be the exact, full URL Salt Edge was configured to POST
// to (the value you set as Success/Fail/Notify/etc. URL on the Callbacks
// settings page) — not just the request's pathname. A mismatch here (e.g.
// http vs https, trailing slash, wrong host) makes every signature fail
// verification even though the request genuinely came from Salt Edge.
export async function verifySaltEdgeCallbackSignature(
    signatureB64: string | null,
    callbackUrl: string,
    rawBody: string,
): Promise<boolean> {
    if (!signatureB64) return false;
    try {
        const key = await getCallbackPublicKey();
        const signatureBytes = base64ToBytes(signatureB64);
        const signedString = `${callbackUrl}|${rawBody}`;
        return await crypto.subtle.verify(
            'RSASSA-PKCS1-v1_5',
            key,
            signatureBytes,
            new TextEncoder().encode(signedString),
        );
    } catch (err) {
        console.error('[saltEdgeClient] signature verification error:', err);
        return false;
    }
}

// ─── Callback payload shapes ────────────────────────────────────────────────
// Documented at https://docs.saltedge.com/v6/#callbacks (fetched 2026-08-31).
// `stage` is 'fetching' | 'success' | 'error'; api_stage narrows further.

export interface SaltEdgeCallbackData {
    connection_id?: string;
    customer_id?: string;
    stage?: string;
    api_stage?: string;
    custom_fields?: Record<string, unknown>;
    duplicated_connection_id?: string;
    error_class?: string;
    error_message?: string;
}

export interface SaltEdgeCallbackPayload {
    data: SaltEdgeCallbackData;
    meta?: { version?: string; time?: string };
}

export function isSaltEdgeCallbackPayload(value: unknown): value is SaltEdgeCallbackPayload {
    if (!value || typeof value !== 'object') return false;
    const data = (value as { data?: unknown }).data;
    return !!data && typeof data === 'object';
}
