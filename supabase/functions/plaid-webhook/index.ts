// supabase/functions/plaid-webhook/index.ts
//
// Receives Plaid webhooks (item state changes + transaction availability).
//
// AUTH: not JWT-from-Supabase — Plaid POSTs directly, so this function is
// declared `verify_jwt = false` and does its own verification, exactly like
// saltedge-callback does with its Signature header. Plaid's scheme is:
//   1. `Plaid-Verification` header holds an ES256 JWT.
//   2. The JWT's `kid` names a public JWK, fetched from
//      /webhook_verification_key/get (cached here per-instance).
//   3. The JWT's `request_body_sha256` claim must equal SHA-256 of the RAW body.
//   4. `iat` must be recent (replay window).
// Failing any of those → 401, and we do NOT act on the payload.
//
// Deploy with:  supabase functions deploy plaid-webhook --no-verify-jwt

import { getWebhookVerificationKey, PLAID_ENV } from '../_shared/plaidClient.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

/** Plaid recommends rejecting anything older than 5 minutes. */
const MAX_IAT_AGE_SECONDS = 5 * 60;

function base64UrlDecode(input: string): Uint8Array {
    const b64 = input.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

function base64UrlDecodeJson(input: string): Record<string, unknown> {
    return JSON.parse(new TextDecoder().decode(base64UrlDecode(input)));
}

async function sha256Hex(input: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Length-independent constant-time compare, so a mismatched hash can't be
 *  probed byte-by-byte via timing. */
function timingSafeEqual(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
}

// Per-instance JWK cache. Plaid rotates keys, so cache by kid and never treat a
// cache miss as fatal — we just re-fetch.
const jwkCache = new Map<string, CryptoKey>();

async function verificationKey(kid: string): Promise<CryptoKey> {
    const cached = jwkCache.get(kid);
    if (cached) return cached;

    const { key } = await getWebhookVerificationKey(kid);
    if (key.alg !== 'ES256' || key.kty !== 'EC' || key.crv !== 'P-256') {
        throw new Error(`Unexpected Plaid JWK shape: alg=${key.alg} kty=${key.kty} crv=${key.crv}`);
    }
    const cryptoKey = await crypto.subtle.importKey(
        'jwk',
        { kty: key.kty, crv: key.crv, x: key.x, y: key.y, ext: true },
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['verify'],
    );
    jwkCache.set(kid, cryptoKey);
    return cryptoKey;
}

/** Full Plaid webhook verification. Returns true only if every check passes. */
async function verifyPlaidWebhook(jwtHeaderValue: string, rawBody: string): Promise<boolean> {
    const parts = jwtHeaderValue.split('.');
    if (parts.length !== 3) return false;
    const [headerB64, payloadB64, sigB64] = parts;

    let header: Record<string, unknown>;
    let payload: Record<string, unknown>;
    try {
        header = base64UrlDecodeJson(headerB64);
        payload = base64UrlDecodeJson(payloadB64);
    } catch {
        return false;
    }

    // Pin the algorithm — never trust `alg` from the token to select the
    // verifier (that's the classic JWT algorithm-confusion hole).
    if (header.alg !== 'ES256') return false;
    const kid = header.kid;
    if (typeof kid !== 'string' || kid.length === 0) return false;

    let key: CryptoKey;
    try {
        key = await verificationKey(kid);
    } catch (e) {
        console.error('[plaid-webhook] key fetch failed:', e);
        return false;
    }

    const signature = base64UrlDecode(sigB64);
    const signed = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const sigOk = await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        key,
        signature,
        signed,
    );
    if (!sigOk) return false;

    // Replay window.
    const iat = payload.iat;
    if (typeof iat !== 'number') return false;
    if (Math.floor(Date.now() / 1000) - iat > MAX_IAT_AGE_SECONDS) {
        console.error('[plaid-webhook] rejected stale webhook, iat age exceeded');
        return false;
    }

    // Body binding — this is what stops a valid JWT being replayed over a
    // different payload.
    const claimed = payload.request_body_sha256;
    if (typeof claimed !== 'string') return false;
    const actual = await sha256Hex(rawBody);
    return timingSafeEqual(claimed.toLowerCase(), actual);
}

function serviceClient() {
    const url = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !serviceKey) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set');
    return createClient(url, serviceKey, { auth: { persistSession: false } });
}

Deno.serve(async (req: Request) => {
    if (req.method !== 'POST') {
        return new Response(JSON.stringify({ error: 'Method not allowed' }), {
            status: 405,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    // Read the body ONCE as text — the hash must be over the exact bytes Plaid
    // signed, so we must not re-serialise before verifying.
    const rawBody = await req.text();

    const verificationHeader = req.headers.get('Plaid-Verification');
    if (!verificationHeader) {
        console.error('[plaid-webhook] missing Plaid-Verification header');
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    const verified = await verifyPlaidWebhook(verificationHeader, rawBody);
    if (!verified) {
        console.error('[plaid-webhook] verification failed');
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    let payload: Record<string, unknown>;
    try {
        payload = JSON.parse(rawBody);
    } catch {
        return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    const webhookType = String(payload.webhook_type ?? '');
    const webhookCode = String(payload.webhook_code ?? '');
    const itemId = typeof payload.item_id === 'string' ? payload.item_id : null;

    console.log(`[plaid-webhook] ${webhookType}/${webhookCode} item=${itemId ?? 'n/a'} env=${PLAID_ENV}`);

    // Always 200 past this point: Plaid retries non-2xx, and a payload we don't
    // handle yet is not a failure. Mirrors saltedge-callback's contract.
    const ok = (outcome: string, extra: Record<string, unknown> = {}) =>
        new Response(JSON.stringify({ ok: true, outcome, ...extra }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
        });

    if (!itemId) return ok('ignored', { reason: 'no item_id' });

    let db;
    try {
        db = serviceClient();
    } catch (e) {
        console.error('[plaid-webhook] db client failed:', e);
        return new Response(JSON.stringify({ error: 'Internal error' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    const { data: connection, error: lookupErr } = await db
        .from('bank_connections')
        .select('id, user_id, status')
        .eq('provider', 'plaid')
        .eq('provider_connection_id', itemId)
        .maybeSingle();

    if (lookupErr) {
        console.error('[plaid-webhook] lookup failed:', lookupErr);
        return new Response(JSON.stringify({ error: 'Internal error' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }
    if (!connection) return ok('ignored', { reason: 'unknown item_id' });

    // ── ITEM: connection health ─────────────────────────────────────────────
    if (webhookType === 'ITEM') {
        if (webhookCode === 'ERROR') {
            const err = payload.error as Record<string, unknown> | null;
            const code = typeof err?.error_code === 'string' ? err.error_code : 'ITEM_ERROR';
            // ITEM_LOGIN_REQUIRED means the user must re-authenticate; anything
            // else is a transient/provider fault we surface but don't expire.
            const status = code === 'ITEM_LOGIN_REQUIRED' ? 'expired' : 'error';
            await db.from('bank_connections')
                .update({ status, last_error: code, last_error_at: new Date().toISOString() })
                .eq('id', connection.id);
            return ok(status, { code });
        }
        if (webhookCode === 'PENDING_EXPIRATION' || webhookCode === 'PENDING_DISCONNECT') {
            await db.from('bank_connections')
                .update({ last_error: webhookCode, last_error_at: new Date().toISOString() })
                .eq('id', connection.id);
            return ok('pending_expiration');
        }
        if (webhookCode === 'USER_PERMISSION_REVOKED' || webhookCode === 'USER_ACCOUNT_REVOKED') {
            await db.from('bank_connections')
                .update({ status: 'revoked', last_error: webhookCode, last_error_at: new Date().toISOString() })
                .eq('id', connection.id);
            return ok('revoked');
        }
        if (webhookCode === 'LOGIN_REPAIRED') {
            await db.from('bank_connections')
                .update({ status: 'active', last_error: null, last_error_at: null })
                .eq('id', connection.id);
            return ok('active');
        }
        return ok('ignored', { reason: `unhandled ITEM/${webhookCode}` });
    }

    // ── TRANSACTIONS: new data available ────────────────────────────────────
    // We only record that data is waiting. The actual pull lives in a separate
    // plaid-sync function (not yet built) so this handler stays fast and
    // idempotent — Plaid retries on timeout, and a slow sync here would double-run.
    if (webhookType === 'TRANSACTIONS') {
        if (webhookCode === 'SYNC_UPDATES_AVAILABLE' || webhookCode === 'DEFAULT_UPDATE'
            || webhookCode === 'INITIAL_UPDATE' || webhookCode === 'HISTORICAL_UPDATE') {
            await db.from('bank_connections')
                .update({ last_error: null, last_error_at: null })
                .eq('id', connection.id);
            return ok('transactions_available', { code: webhookCode });
        }
        return ok('ignored', { reason: `unhandled TRANSACTIONS/${webhookCode}` });
    }

    return ok('ignored', { reason: `unhandled ${webhookType}/${webhookCode}` });
});
