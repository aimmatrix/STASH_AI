// recovered from production 2026-10-10, version 56 (edge function "truelayer-auth"; body below this header is the deployed source, unchanged)
// supabase/functions/truelayer-auth/index.ts
// Generates a TrueLayer OAuth authorisation URL for the authenticated user.
// The client calls this, gets a URL back, and opens it in a browser.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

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
    };
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

    try {
        const authHeader = req.headers.get('Authorization');
        if (!authHeader) {
            return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
                status: 401, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
            });
        }

        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
        const clientId = Deno.env.get('TRUELAYER_CLIENT_ID');
        const clientSecret = Deno.env.get('TRUELAYER_CLIENT_SECRET');
        const redirectUri = Deno.env.get('TRUELAYER_REDIRECT_URI');

        // Validate env vars are set
        const missing: string[] = [];
        if (!clientId) missing.push('TRUELAYER_CLIENT_ID');
        if (!clientSecret) missing.push('TRUELAYER_CLIENT_SECRET');
        if (!redirectUri) missing.push('TRUELAYER_REDIRECT_URI');
        if (missing.length > 0) {
            console.error('truelayer-auth: Missing env vars:', missing.join(', '));
            return new Response(JSON.stringify({ error: `Server misconfigured: missing ${missing.join(', ')}` }), {
                status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
            });
        }

        console.log('truelayer-auth: client_id prefix:', clientId!.substring(0, 10), 'redirect_uri:', redirectUri);

        const userClient = createClient(supabaseUrl, supabaseAnonKey, {
            global: { headers: { Authorization: authHeader } },
        });

        const { data: { user }, error: authError } = await userClient.auth.getUser();
        if (authError || !user) {
            return new Response(JSON.stringify({ error: 'Invalid or expired session' }), {
                status: 401, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
            });
        }

        // State encodes the user ID so the callback can identify the user
        const state = btoa(JSON.stringify({ user_id: user.id }));

        const params = new URLSearchParams({
            response_type: 'code',
            client_id: clientId,
            redirect_uri: redirectUri,
            scope: 'info accounts balance transactions offline_access',
            providers: 'uk-ob-all uk-oauth-all',
            state,
        });

        const authUrl = `https://auth.truelayer.com/?${params.toString()}`;

        return new Response(JSON.stringify({ url: authUrl }), {
            status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        });

    } catch (err: any) {
        console.error('truelayer-auth error:', err.message);
        return new Response(JSON.stringify({ error: err.message || 'Internal server error' }), {
            status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        });
    }
});
