// supabase/functions/enablebanking-callback/index.ts
//
// Consent callback handler. Receives `code` + `state` (the client pulled them
// off the redirect URL), verifies the state HMAC, exchanges the code for a
// session via POST /sessions, persists a bank_connections row + one
// bank_accounts row per authorised account, and seeds each account's balance.
//
// Enable Banking has no per-connection OAuth token: the session_id + account
// uids ARE the durable handle, and every later data call re-signs the
// app-level JWT. So access_token_ciphertext / refresh_token_ciphertext stay
// NULL for enable_banking rows — there is nothing user-specific to encrypt.
//
// State verification prevents an attacker who intercepts the code from binding
// it to their own user_id (the state was signed for the original user only).

import {
    createSession,
    getBalances,
    mapAccountType,
    pickBalances,
    toMinor,
} from '../_shared/enableBankingClient.ts';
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

async function verifyState(state: string, userId: string): Promise<boolean> {
    const parts = state.split('.');
    if (parts.length !== 4) return false;
    const [stateUserId, nonce, expStr, sigB64] = parts;
    if (stateUserId !== userId) return false;

    const exp = parseInt(expStr, 10);
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;

    const keyB64 = Deno.env.get('ENABLEBANKING_STATE_SIGNING_KEY');
    if (!keyB64) return false;

    const keyBytes = Uint8Array.from(atob(keyB64), (c) => c.charCodeAt(0));
    const cryptoKey = await crypto.subtle.importKey(
        'raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'],
    );
    const sig = Uint8Array.from(
        atob(sigB64.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(sigB64.length / 4) * 4, '=')),
        (c) => c.charCodeAt(0),
    );
    return crypto.subtle.verify(
        'HMAC',
        cryptoKey,
        sig,
        new TextEncoder().encode(`${stateUserId}.${nonce}.${expStr}`),
    );
}

const REQUIRED_ENV: ReadonlyArray<string> = [
    'ENABLEBANKING_APP_ID',
    'ENABLEBANKING_PRIVATE_KEY',
    'ENABLEBANKING_STATE_SIGNING_KEY',
];

function findMissingEnv(): string[] {
    return REQUIRED_ENV.filter((name) => !Deno.env.get(name));
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        const missing = findMissingEnv();
        if (missing.length > 0) {
            console.error('[enablebanking-callback] missing env:', missing);
            return new Response(
                JSON.stringify({
                    error: `Enable Banking is not configured on the server. Missing: ${missing.join(', ')}.`,
                }),
                { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        const ctx = await requireProUser(req);
        const { code, state } = await req.json();

        if (!code || typeof code !== 'string') {
            throw new AuthError(400, 'Missing or invalid code');
        }
        if (!state || typeof state !== 'string') {
            throw new AuthError(400, 'Missing or invalid state');
        }

        const stateOk = await verifyState(state, ctx.user.id);
        if (!stateOk) throw new AuthError(401, 'State verification failed');

        // Exchange the code for a session (+ the list of authorised accounts).
        const session = await createSession(code);
        const accounts = session.accounts ?? [];

        const institutionName = session.aspsp?.name ?? 'Connected Bank';
        const institutionId = session.aspsp
            ? `${session.aspsp.name}:${session.aspsp.country}`
            : null;
        // Enable Banking returns the consent window on the session; fall back to
        // the PSD2 90-day default if absent.
        const consentExpiresAt = session.access?.valid_until
            ?? new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();

        const { data: connection, error: insertErr } = await ctx.serviceClient
            .from('bank_connections')
            .insert({
                user_id: ctx.user.id,
                provider: 'enable_banking',
                provider_connection_id: session.session_id, // not a bearer credential on its own
                institution_id: institutionId,
                institution_name: institutionName,
                institution_logo_url: null,
                status: 'active',
                // No per-connection tokens for Enable Banking — auth is the
                // app-level JWT re-signed per request. Leave ciphertext NULL.
                access_token_ciphertext: null,
                refresh_token_ciphertext: null,
                token_expires_at: null,
                consent_expires_at: consentExpiresAt,
            })
            .select('id')
            .single();

        if (insertErr || !connection) {
            console.error('[enablebanking-callback] insert failed:', insertErr);
            throw new AuthError(500, `Failed to persist connection: ${insertErr?.message}`);
        }

        // Upsert accounts and seed each balance.
        for (const a of accounts) {
            let balanceMinor: number | null = null;
            let availableMinor: number | null = null;
            let currency = a.currency;
            try {
                const balances = await getBalances(a.uid);
                const picked = pickBalances(balances);
                currency = picked.currency ?? a.currency;
                if (picked.current) {
                    balanceMinor = toMinor(picked.current.balance_amount.amount, currency);
                }
                if (picked.available) {
                    availableMinor = toMinor(picked.available.balance_amount.amount, currency);
                }
            } catch (e) {
                // A single account's balance failing shouldn't abort the whole
                // connection — the row still links, sync can backfill later.
                console.error('[enablebanking-callback] balance fetch failed for', a.uid, e);
            }

            await ctx.serviceClient.from('bank_accounts').upsert({
                connection_id: connection.id,
                user_id: ctx.user.id,
                external_account_id: a.uid,
                account_name: a.name ?? a.product ?? 'Account',
                account_type: mapAccountType(a.cash_account_type),
                currency,
                balance_minor: balanceMinor,
                available_balance_minor: availableMinor,
                last_balance_at: balanceMinor != null ? new Date().toISOString() : null,
            }, { onConflict: 'connection_id,external_account_id' });
        }

        return new Response(
            JSON.stringify({
                connectionId: connection.id,
                institutionName,
                accountCount: accounts.length,
            }),
            { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error('[enablebanking-callback] error:', msg);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return new Response(
            JSON.stringify({ error: `Enable Banking link callback failed: ${msg}` }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});
