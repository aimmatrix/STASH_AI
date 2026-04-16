// supabase/functions/delete-user/index.ts
// Permanently deletes the authenticated caller's account using the Admin API.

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
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: getCorsHeaders(req) });
    }

    try {
        const authHeader = req.headers.get('Authorization');
        if (!authHeader) {
            return new Response(
                JSON.stringify({ error: 'Missing Authorization header' }),
                { status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
            );
        }

        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

        // Verify the caller's JWT and get their user ID
        const userClient = createClient(supabaseUrl, supabaseAnonKey, {
            global: { headers: { Authorization: authHeader } },
        });

        const { data: { user }, error: userError } = await userClient.auth.getUser();
        if (userError || !user) {
            return new Response(
                JSON.stringify({ error: `Unauthorized: ${userError?.message ?? 'no user'}` }),
                { status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
            );
        }

        // Call the Supabase Auth Admin REST API directly — more reliable in Deno than the JS client
        const deleteRes = await fetch(`${supabaseUrl}/auth/v1/admin/users/${user.id}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${supabaseServiceKey}`,
                'apikey': supabaseServiceKey,
            },
        });

        if (!deleteRes.ok) {
            const body = await deleteRes.text();
            return new Response(
                JSON.stringify({ error: `Admin API ${deleteRes.status}: ${body}` }),
                { status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
            );
        }

        return new Response(
            JSON.stringify({ success: true }),
            { status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
        );
    } catch (err: any) {
        return new Response(
            JSON.stringify({ error: err.message ?? 'Unexpected error' }),
            { status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
        );
    }
});
