// supabase/functions/truelayer-disconnect/index.ts
//
// Revokes a TrueLayer connection at the provider, marks the row 'revoked',
// and clears stored tokens. Bank_accounts + linked transactions are left in
// place so historical data stays visible (transactions.bank_account_id has
// ON DELETE SET NULL, so cascade-deleting later still keeps history).
//
// Body: { connectionId: string }

import { revokeAccessToken } from '../_shared/trueLayerClient.ts';
import { decryptToken } from '../_shared/cryptoTokens.ts';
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

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        const ctx = await requireProUser(req);
        const { connectionId } = await req.json();
        if (!connectionId || typeof connectionId !== 'string') {
            throw new AuthError(400, 'Missing or invalid connectionId');
        }

        const { data: conn, error: fetchErr } = await ctx.serviceClient
            .from('bank_connections')
            .select('id, user_id, access_token_ciphertext, status')
            .eq('id', connectionId)
            .eq('user_id', ctx.user.id)
            .maybeSingle();

        if (fetchErr) throw new Error(`Failed to fetch connection: ${fetchErr.message}`);
        if (!conn) throw new AuthError(404, 'Connection not found');

        // Best-effort provider revoke (don't block on failure — we still want to
        // clear our side).
        if (conn.access_token_ciphertext) {
            try {
                const accessToken = await decryptToken(conn.access_token_ciphertext);
                await revokeAccessToken(accessToken);
            } catch (e) {
                console.error('[truelayer-disconnect] provider revoke failed:', e);
            }
        }

        const { error: updateErr } = await ctx.serviceClient
            .from('bank_connections')
            .update({
                status: 'revoked',
                access_token_ciphertext: null,
                refresh_token_ciphertext: null,
                token_expires_at: null,
                last_error: null,
                last_error_at: null,
            })
            .eq('id', connectionId);

        if (updateErr) {
            console.error('[truelayer-disconnect] update failed:', updateErr);
            throw new Error(`Failed to mark revoked: ${updateErr.message}`);
        }

        return new Response(JSON.stringify({ ok: true }), {
            status: 200, headers: { ...cors, 'Content-Type': 'application/json' },
        });
    } catch (err) {
        console.error('[truelayer-disconnect] error:', err instanceof Error ? err.message : err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return new Response(
            JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});
