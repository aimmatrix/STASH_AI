// supabase/functions/enablebanking-auth-url/index.ts
//
// Prepares an Enable Banking account-information consent. Three POST modes:
//   { probe: true }            → resolved env + which required secrets are unset
//                                (no auth gate; returns no secrets)
//   { mode: 'aspsps', country }→ list banks available for a country (Pro-gated;
//                                needs the app JWT, so it must run server-side)
//   { aspsp: { name, country } } (default) → start the consent flow: mints a
//                                signed `state` bound to the user, calls
//                                POST /auth, returns the bank consent `url`.
//
// Sibling of truelayer-auth-url — same shape (probe path, signed-state CSRF
// guard, missing-env surfacing), adapted to Enable Banking's no-OAuth model.

import { getAspsps, startAuth, EB_ENV } from '../_shared/enableBankingClient.ts';
import {
    AuthError,
    authErrorResponse,
    requireProUser,
} from '../_shared/auth.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

// Sign `state` with HMAC-SHA256(STATE_SIGNING_KEY, userId|nonce|exp).
// Format: `${userId}.${nonce}.${exp}.${sigB64Url}` — verified in the callback.
async function signState(userId: string): Promise<string> {
    const keyB64 = Deno.env.get('ENABLEBANKING_STATE_SIGNING_KEY');
    if (!keyB64) throw new Error('ENABLEBANKING_STATE_SIGNING_KEY env var not set');

    const nonce = crypto.randomUUID();
    const exp = Math.floor(Date.now() / 1000) + 600; // 10-minute window
    const payload = `${userId}.${nonce}.${exp}`;

    const keyBytes = Uint8Array.from(atob(keyB64), (c) => c.charCodeAt(0));
    const cryptoKey = await crypto.subtle.importKey(
        'raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
    );
    const sig = await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(payload));
    const sigB64 = btoa(String.fromCharCode(...new Uint8Array(sig)))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return `${payload}.${sigB64}`;
}

const REQUIRED_ENV: ReadonlyArray<string> = [
    'ENABLEBANKING_APP_ID',
    'ENABLEBANKING_PRIVATE_KEY',
    'ENABLEBANKING_REDIRECT_URL',
    'ENABLEBANKING_STATE_SIGNING_KEY',
];

function findMissingEnv(): string[] {
    return REQUIRED_ENV.filter((name) => !Deno.env.get(name));
}

function isIsoAlpha2(v: unknown): v is string {
    return typeof v === 'string' && /^[A-Z]{2}$/.test(v);
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        const missing = findMissingEnv();

        let body: Record<string, unknown> = {};
        try {
            body = (await req.json()) ?? {};
        } catch {
            // body optional
        }

        // ── Probe: no auth gate, returns no secrets ──────────────────────────
        if (body.probe === true) {
            return new Response(
                JSON.stringify({
                    env: EB_ENV,
                    missing_env: missing,
                    app_id: Deno.env.get('ENABLEBANKING_APP_ID') ?? null,
                    redirect_url: Deno.env.get('ENABLEBANKING_REDIRECT_URL') ?? null,
                }),
                { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        if (missing.length > 0) {
            console.error('[enablebanking-auth-url] missing env:', missing);
            return new Response(
                JSON.stringify({
                    error: `Enable Banking is not configured on the server. Missing: ${missing.join(', ')}. Ask the admin to set these Supabase project secrets.`,
                }),
                { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        // Everything past here is Pro-gated.
        const { user } = await requireProUser(req);

        // ── Mode: list ASPSPs for a country ──────────────────────────────────
        if (body.mode === 'aspsps') {
            if (!isIsoAlpha2(body.country)) {
                return new Response(
                    JSON.stringify({ error: 'Invalid country: expected a 2-letter uppercase ISO alpha-2 code (e.g. "FI").' }),
                    { status: 400, headers: { ...cors, 'Content-Type': 'application/json' } },
                );
            }
            const aspsps = await getAspsps(body.country);
            return new Response(
                JSON.stringify({ aspsps }),
                { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        // ── Default: start the consent flow ──────────────────────────────────
        const aspsp = body.aspsp as { name?: unknown; country?: unknown } | undefined;
        if (!aspsp || typeof aspsp.name !== 'string' || !isIsoAlpha2(aspsp.country)) {
            return new Response(
                JSON.stringify({ error: 'Expected { aspsp: { name: string, country: ISO-alpha2 } }.' }),
                { status: 400, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        const psuType = body.psuType === 'business' ? 'business' : 'personal';
        const state = await signState(user.id);
        // 90-day PSD2 consent window (the ASPSP may cap this lower; Enable
        // Banking clamps it to the bank's maximum automatically).
        const validUntil = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();

        const result = await startAuth({
            name: aspsp.name,
            country: aspsp.country,
            redirectUrl: Deno.env.get('ENABLEBANKING_REDIRECT_URL')!,
            state,
            psuType,
            validUntil,
        });

        return new Response(
            JSON.stringify({ authUrl: result.url, state, env: EB_ENV }),
            { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error('[enablebanking-auth-url] error:', msg);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return new Response(
            JSON.stringify({ error: `Enable Banking link prep failed: ${msg}` }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});
