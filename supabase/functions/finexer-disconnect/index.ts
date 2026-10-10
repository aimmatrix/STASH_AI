// BEST-KNOWN SOURCE, NOT VERIFIED against production (2026-10-10): the deployed bundle of "finexer-disconnect" v5 (deployed 2026-09-28T15:38:46Z)
// could not be fetched (Supabase MCP get_edge_function error -32603). This is feat/finexer-sandbox @4e1ba9dc, committed ~1 min after that deploy.
// Do NOT redeploy from this file without first diffing it against the live function.
// supabase/functions/finexer-disconnect/index.ts
//
// Disconnects a Finexer connection: revokes the consent AT FINEXER (so no more
// bank data is pulled — a user's withdrawal of consent has to actually stop
// access, not just hide it in our UI), then marks the row revoked and hides its
// accounts. Past transactions stay, same as truelayer-disconnect.
//
// Requires a signed-in user but NOT Pro: withdrawing consent must always be
// possible, including after a subscription lapses.

import { FinexerError, revokeConsent } from '../_shared/finexerClient.ts';
import {
    AuthError,
    authErrorResponse,
    requireAuthenticatedUser,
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

function json(body: unknown, status: number, cors: Record<string, string>): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...cors, 'Content-Type': 'application/json' },
    });
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        const ctx = await requireAuthenticatedUser(req);
        const { connectionId } = await req.json().catch(() => ({}));
        if (typeof connectionId !== 'string' || connectionId === '') {
            throw new AuthError(400, 'Missing or invalid connectionId');
        }

        const { data: conn, error: fetchErr } = await ctx.serviceClient
            .from('bank_connections')
            .select('id, provider_connection_id, status')
            .eq('id', connectionId)
            .eq('user_id', ctx.user.id)
            .eq('provider', 'finexer')
            .maybeSingle();
        if (fetchErr) throw new Error(`Failed to fetch connection: ${fetchErr.message}`);
        if (!conn) throw new AuthError(404, 'Connection not found');

        // Revoke at Finexer first. 404/409-style answers mean it is already
        // gone or cancelled — fine. Anything transient fails the request so
        // the user can retry, rather than silently leaving access live.
        if (conn.provider_connection_id) {
            try {
                await revokeConsent(conn.provider_connection_id as string);
            } catch (e) {
                const alreadyGone = e instanceof FinexerError && !e.isTransient && e.status !== 401;
                if (!alreadyGone) {
                    console.error('[finexer-disconnect] revoke failed:', e);
                    return json({ error: 'Could not reach Finexer to stop access. Please try again.' }, 502, cors);
                }
                console.warn('[finexer-disconnect] consent already inactive:', (e as FinexerError).status);
            }
        }

        const { error: updateErr } = await ctx.serviceClient
            .from('bank_connections')
            .update({ status: 'revoked', last_error: null, last_error_at: null, sync_in_progress: false })
            .eq('id', conn.id)
            .eq('user_id', ctx.user.id);
        if (updateErr) throw new Error(`Failed to mark revoked: ${updateErr.message}`);

        const { error: hideErr } = await ctx.serviceClient
            .from('bank_accounts')
            .update({ is_hidden: true })
            .eq('connection_id', conn.id)
            .eq('user_id', ctx.user.id);
        if (hideErr) console.error('[finexer-disconnect] hide linked accounts failed:', hideErr);

        return json({ ok: true }, 200, cors);
    } catch (err) {
        console.error('[finexer-disconnect] error:', err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return json({ error: 'Disconnect failed. Please try again.' }, 500, cors);
    }
});
