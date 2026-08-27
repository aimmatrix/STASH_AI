// supabase/functions/truelayer-auth-url/index.ts
//
// Builds the TrueLayer OAuth URL the client opens in the browser. Issues a
// short-lived signed `state` token bound to the user_id so we can verify the
// callback came from the same user (prevents OAuth CSRF + connection
// hijacking).
//
// Pro gate: connecting a bank is a Pro feature.

import { buildAuthUrl, TL_ENV } from '../_shared/trueLayerClient.ts';
import {
    AuthError,
    authErrorResponse,
    requireBenchAdmin,
    requireProUser,
} from '../_shared/auth.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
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
// Format: `${userId}.${nonce}.${exp}.${sigB64Url}`
async function signState(userId: string): Promise<string> {
    const keyB64 = Deno.env.get('TRUELAYER_STATE_SIGNING_KEY');
    if (!keyB64) throw new Error('TRUELAYER_STATE_SIGNING_KEY env var not set');

    const nonce = crypto.randomUUID();
    const exp = Math.floor(Date.now() / 1000) + 600; // 10-minute window
    const payload = `${userId}.${nonce}.${exp}`;

    const keyBytes = Uint8Array.from(atob(keyB64), c => c.charCodeAt(0));
    const cryptoKey = await crypto.subtle.importKey(
        'raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
    );
    const sig = await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(payload));
    const sigB64 = btoa(String.fromCharCode(...new Uint8Array(sig)))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return `${payload}.${sigB64}`;
}

// List of env vars this function needs. Reporting WHICH one is missing is far
// more useful than a generic "Internal error" — the function previously hid
// config drift behind opaque 500s, which is what users (and we) were chasing
// when bank link "just errored".
const REQUIRED_ENV: ReadonlyArray<string> = [
    'TRUELAYER_CLIENT_ID',
    'TRUELAYER_CLIENT_SECRET',
    'TRUELAYER_REDIRECT_URI',
    'TRUELAYER_STATE_SIGNING_KEY',
];

function findMissingEnv(): string[] {
    return REQUIRED_ENV.filter((name) => !Deno.env.get(name));
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        const missing = findMissingEnv();

        // Probe path — `POST { probe: true }` returns just the resolved env and
        // which required vars are missing, without burning a state token. Used
        // by the dev/admin to sanity-check that `TRUELAYER_ENV=live` is set
        // before turning on bank linking for real users. Admin-gated below
        // (requireBenchAdmin): the payload is ops posture (env name, which
        // secrets are unset, client_id), which anonymous traffic has no
        // business enumerating — this function deploys with verify_jwt=false,
        // so the gate here is the only gate. (Security audit 2026-08-27: this
        // branch previously returned before ANY auth check despite the old
        // comment claiming it was Pro-gated.)
        let probe = false;
        let providerFilter: string | undefined;
        let country: string | undefined;
        try {
            const body = await req.json();
            if (body && body.probe === true) probe = true;
            if (body && typeof body.providerFilter === 'string') {
                providerFilter = body.providerFilter;
            }
            if (body && body.country !== undefined && body.country !== null) {
                if (typeof body.country !== 'string' || !/^[A-Z]{2}$/.test(body.country)) {
                    return new Response(
                        JSON.stringify({ error: 'Invalid country: expected a 2-letter uppercase ISO alpha-2 code (e.g. "GB").' }),
                        { status: 400, headers: { ...cors, 'Content-Type': 'application/json' } },
                    );
                }
                country = body.country;
            }
        } catch {
            // body is optional
        }

        if (probe) {
            // Fail-closed admin allowlist (ADMIN_USER_IDS) — the probe's whole
            // audience. Returns env NAME ('live'|'sandbox'), which required-var
            // KEYS are unset, and the public client_id (never the secret).
            await requireBenchAdmin(req);
            return new Response(
                JSON.stringify({
                    env: TL_ENV,
                    missing_env: missing,
                    client_id: Deno.env.get('TRUELAYER_CLIENT_ID') ?? null,
                }),
                { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        if (missing.length > 0) {
            console.error('[truelayer-auth-url] missing env:', missing);
            return new Response(
                JSON.stringify({
                    error: `Bank linking is not configured on the server. Missing: ${missing.join(', ')}. Ask the admin to set these Supabase project secrets.`,
                }),
                { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        const { user } = await requireProUser(req);

        const state = await signState(user.id);
        // `country` is NOT folded into the signed state payload: the callback
        // (truelayer-callback/index.ts verifyState) hard-requires exactly 4
        // dot-separated parts (`userId.nonce.exp.sig`) and re-derives the HMAC
        // over `userId.nonce.exp`. Adding a 5th field would break that parsing
        // and signature check unless truelayer-callback is updated in lockstep,
        // which is out of scope here — country only affects which providers
        // TrueLayer's hosted picker shows, not anything the callback needs to
        // trust. So it's threaded straight into buildAuthUrl and dropped.
        const authUrl = buildAuthUrl(state, providerFilter, country);

        return new Response(JSON.stringify({ authUrl, state, env: TL_ENV }), {
            status: 200,
            headers: { ...cors, 'Content-Type': 'application/json' },
        });
    } catch (err) {
        console.error('[truelayer-auth-url] error:', err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return new Response(
            JSON.stringify({ error: 'Bank link prep failed. Please try again.' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});
