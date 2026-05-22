// supabase/functions/truelayer-disconnect/index.ts
//
// Revokes a TrueLayer connection at the provider, marks the row 'revoked',
// clears stored tokens, AND hides the linked bank_accounts so the dashboard
// account carousel + Net Worth + Total Balance stop counting balances that
// are no longer being synced. Transaction history is preserved: transactions
// keep their bank_account_id and the bank_accounts row itself is not deleted,
// only flagged is_hidden=true. Users who later reconnect get fresh accounts;
// the old hidden ones stay for referential integrity on past transactions.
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

        // Hide the linked bank_accounts so they drop out of the dashboard
        // carousel + Net Worth + Total Balance. Reads in useDashboardData
        // already filter on is_hidden=false; flipping the flag here is what
        // makes revoked connections stop inflating the totals. Rows are kept
        // (not deleted) so the linked transactions retain a valid FK.
        const { error: hideErr } = await ctx.serviceClient
            .from('bank_accounts')
            .update({ is_hidden: true })
            .eq('connection_id', connectionId)
            .eq('user_id', ctx.user.id);

        if (hideErr) {
            // Non-fatal: the connection is already revoked at the provider and
            // in our table; leaving the accounts visible is a UX issue, not a
            // security one. Log loudly so we notice and can backfill later.
            console.error('[truelayer-disconnect] hide linked accounts failed:', hideErr);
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
