// supabase/functions/truelayer-auth-url/index.ts
//
// Builds the TrueLayer OAuth URL the client opens in the browser. Issues a
// short-lived signed `state` token bound to the user_id so we can verify the
// callback came from the same user (prevents OAuth CSRF + connection
// hijacking).
//
// Pro gate: connecting a bank is a Pro feature.

import { buildAuthUrl } from '../_shared/trueLayerClient.ts';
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

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        const { user } = await requireProUser(req);

        let providerFilter: string | undefined;
        try {
            const body = await req.json();
            if (body && typeof body.providerFilter === 'string') {
                providerFilter = body.providerFilter;
            }
        } catch {
            // body is optional
        }

        const state = await signState(user.id);
        const authUrl = buildAuthUrl(state, providerFilter);

        return new Response(JSON.stringify({ authUrl, state }), {
            status: 200,
            headers: { ...cors, 'Content-Type': 'application/json' },
        });
    } catch (err) {
        console.error('[truelayer-auth-url] error:', err instanceof Error ? err.message : err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return new Response(
            JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});
