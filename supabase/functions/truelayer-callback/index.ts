// supabase/functions/truelayer-callback/index.ts
//
// OAuth callback handler. Receives `code` + `state` from the client (which
// extracted them from the deep link), verifies the state HMAC, exchanges the
// code for tokens, encrypts them, persists a bank_connections row, and kicks
// off the initial sync.
//
// State verification prevents an attacker who intercepts the code from
// associating it with their own user_id (the state was signed for the
// original user only).

import { exchangeAuthCode, listAccounts, listCards, type TLCard } from '../_shared/trueLayerClient.ts';
import { encryptToken } from '../_shared/cryptoTokens.ts';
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

function normaliseCardNetwork(cardNetwork: string): 'visa' | 'mastercard' | 'amex' | 'other' {
    const network = cardNetwork.toLowerCase();
    if (network.includes('visa')) return 'visa';
    if (network.includes('master')) return 'mastercard';
    if (network.includes('amex')) return 'amex';
    return 'other';
}

async function verifyState(state: string, userId: string): Promise<boolean> {
    const parts = state.split('.');
    if (parts.length !== 4) return false;
    const [stateUserId, nonce, expStr, sigB64] = parts;
    if (stateUserId !== userId) return false;

    const exp = parseInt(expStr, 10);
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;

    const keyB64 = Deno.env.get('TRUELAYER_STATE_SIGNING_KEY');
    if (!keyB64) return false;

    const keyBytes = Uint8Array.from(atob(keyB64), c => c.charCodeAt(0));
    const cryptoKey = await crypto.subtle.importKey(
        'raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'],
    );
    const sig = Uint8Array.from(
        atob(sigB64.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(sigB64.length / 4) * 4, '=')),
        c => c.charCodeAt(0),
    );
    return crypto.subtle.verify(
        'HMAC',
        cryptoKey,
        sig,
        new TextEncoder().encode(`${stateUserId}.${nonce}.${expStr}`),
    );
}

const REQUIRED_ENV: ReadonlyArray<string> = [
    'TRUELAYER_CLIENT_ID',
    'TRUELAYER_CLIENT_SECRET',
    'TRUELAYER_REDIRECT_URI',
    'TRUELAYER_STATE_SIGNING_KEY',
    'TRUELAYER_TOKEN_ENC_KEY',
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
            console.error('[truelayer-callback] missing env:', missing);
            return new Response(
                JSON.stringify({
                    error: `Bank linking is not configured on the server. Missing: ${missing.join(', ')}.`,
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

        // Exchange code for tokens
        const tokens = await exchangeAuthCode(code);

        // Pull account list immediately so we can record institution metadata
        // and report success with a quick summary.
        let accounts;
        try {
            accounts = await listAccounts(tokens.access_token);
        } catch (e) {
            console.error('[truelayer-callback] account list failed:', e);
            accounts = [];
        }

        const firstAccount = accounts[0];
        const institutionId = firstAccount?.provider?.provider_id ?? null;
        const institutionName = firstAccount?.provider?.display_name ?? 'Connected Bank';
        const institutionLogo = firstAccount?.provider?.logo_uri ?? null;

        const accessEnc = await encryptToken(tokens.access_token);
        const refreshEnc = await encryptToken(tokens.refresh_token);

        const tokenExpiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString();
        // PSD2: 90-day consent window from issuance
        const consentExpiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();

        const { data: connection, error: insertErr } = await ctx.serviceClient
            .from('bank_connections')
            .insert({
                user_id: ctx.user.id,
                provider: 'truelayer',
                provider_connection_id: null,
                institution_id: institutionId,
                institution_name: institutionName,
                institution_logo_url: institutionLogo,
                status: 'active',
                access_token_ciphertext: accessEnc,
                refresh_token_ciphertext: refreshEnc,
                token_expires_at: tokenExpiresAt,
                consent_expires_at: consentExpiresAt,
            })
            .select('id')
            .single();

        if (insertErr || !connection) {
            console.error('[truelayer-callback] insert failed:', insertErr);
            throw new AuthError(500, `Failed to persist connection: ${insertErr?.message}`);
        }

        // Upsert account rows
        for (const a of accounts) {
            await ctx.serviceClient.from('bank_accounts').upsert({
                connection_id: connection.id,
                user_id: ctx.user.id,
                external_account_id: a.account_id,
                account_name: a.display_name,
                account_type: a.account_type,
                currency: a.currency,
                account_number_last4: a.account_number?.number?.slice(-4) ?? null,
                sort_code_last2: a.account_number?.sort_code?.slice(-2) ?? null,
            }, { onConflict: 'connection_id,external_account_id' });
        }

        let cards: TLCard[] = [];
        try {
            cards = await listCards(tokens.access_token);
        } catch (e) {
            console.error('[truelayer-callback] card list failed:', e);
            cards = [];
        }

        for (const c of cards) {
            await ctx.serviceClient.from('bank_accounts').upsert({
                connection_id: connection.id,
                user_id: ctx.user.id,
                external_account_id: c.account_id,
                account_name: c.display_name,
                account_type: 'CREDIT_CARD',
                currency: c.currency,
                account_number_last4: c.partial_card_number,
                sort_code_last2: null,
                card_network: normaliseCardNetwork(c.card_network),
                card_name: c.name_on_card ?? c.display_name,
            }, { onConflict: 'connection_id,external_account_id' });
        }

        return new Response(
            JSON.stringify({
                connectionId: connection.id,
                institutionName,
                accountCount: accounts.length + cards.length,
            }),
            { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error('[truelayer-callback] error:', msg);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        // TrueLayer's API errors come back as
        //   "TrueLayer token exchange failed: 400 {\"error\":\"invalid_grant\"}"
        // — keep that detail in the response so the client can present a real
        // root-cause instead of a generic "Internal error".
        return new Response(
            JSON.stringify({ error: `Bank link callback failed: ${msg}` }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});
