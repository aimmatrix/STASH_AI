// BEST-KNOWN SOURCE, NOT VERIFIED against production (2026-10-10): the deployed bundle of "finexer-callback" v5 (deployed 2026-09-28T15:38:46Z)
// could not be fetched (Supabase MCP get_edge_function error -32603). This is feat/finexer-sandbox @4e1ba9dc, committed ~1 min after that deploy.
// Do NOT redeploy from this file without first diffing it against the live function.
// supabase/functions/finexer-callback/index.ts
//
// Completes a Finexer bank connection. The client posts the consent id it got
// back on stashai://finexer-callback?fx_consent=bc_…; this function:
//   1. proves the consent belongs to the caller (consent.customer must equal the
//      caller's row in finexer_customers — a forged or someone-else's consent
//      id fails here, which is why no signed `state` is needed),
//   2. requires status 'authorized',
//   3. persists one bank_connections row + one bank_accounts row per account,
//      seeding each balance.
//
// Idempotent: the auth session and the deep-link fallback route can both post
// the same consent; the second call returns the existing connection.
//
// Re-linking the same bank: Finexer keeps ONE bank_account object (same ba_ id)
// and moves it to the newest consent. attachConsentAccounts moves our existing
// row to the new connection (history stays on the account) and retires the
// emptied old connection. See _shared/finexerAccounts.ts.
//
// Finexer has no per-connection token: the consent id + ba_ ids are the durable
// handle and every call uses the app-level secret key. Ciphertext columns stay
// NULL, same as enable_banking.

import {
    FinexerError,
    type FinexerBankAccount,
    finexerEnvironment,
    getBalances,
    getConsent,
    getProvider,
    listBankAccountsForConsent,
} from '../_shared/finexerClient.ts';
import { fxToIso, pickFinexerBalances } from '../_shared/finexerMapping.ts';
import { attachConsentAccounts } from '../_shared/finexerAccounts.ts';
import {
    AuthError,
    authErrorResponse,
    requireProUser,
} from '../_shared/auth.ts';
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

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

const CONSENT_ID_RE = /^bc_[A-Za-z0-9]{6,64}$/;

// 'lloyds_personal' → 'Lloyds Personal' when the provider lookup fails.
function prettyProviderId(id: string | null): string {
    if (!id) return 'Connected Bank';
    return id.split('_').map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');
}

interface ExistingConnection {
    id: string;
    user_id: string;
    institution_name: string | null;
}

async function findExisting(serviceClient: SupabaseClient, consentId: string): Promise<ExistingConnection | null> {
    const { data } = await serviceClient
        .from('bank_connections')
        .select('id, user_id, institution_name')
        .eq('provider', 'finexer')
        .eq('provider_connection_id', consentId)
        .maybeSingle();
    return (data as ExistingConnection | null) ?? null;
}

async function describeExisting(serviceClient: SupabaseClient, conn: ExistingConnection) {
    const { count } = await serviceClient
        .from('bank_accounts')
        .select('id', { count: 'exact', head: true })
        .eq('connection_id', conn.id)
        .eq('is_hidden', false);
    return {
        connectionId: conn.id,
        institutionName: conn.institution_name ?? 'Connected Bank',
        accountCount: count ?? 0,
    };
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        if (!Deno.env.get('FINEXER_SECRET_KEY')) {
            console.error('[finexer-callback] missing env: FINEXER_SECRET_KEY');
            return json({ error: 'Finexer is not configured on the server. Missing: FINEXER_SECRET_KEY.' }, 500, cors);
        }

        const ctx = await requireProUser(req);
        const { consentId } = await req.json().catch(() => ({}));
        if (typeof consentId !== 'string' || !CONSENT_ID_RE.test(consentId)) {
            throw new AuthError(400, 'Missing or invalid consentId');
        }

        const { data: mapping, error: mapErr } = await ctx.serviceClient
            .from('finexer_customers')
            .select('customer_id')
            .eq('user_id', ctx.user.id)
            .eq('environment', finexerEnvironment())
            .maybeSingle();
        if (mapErr) throw new Error(`finexer_customers lookup failed: ${mapErr.message}`);
        if (!mapping?.customer_id) throw new AuthError(404, 'No bank connection in progress. Start again.');

        const consent = await getConsent(consentId);
        if (consent.customer !== mapping.customer_id) {
            console.warn('[finexer-callback] consent/customer mismatch', { consentId, user: ctx.user.id });
            throw new AuthError(403, 'This bank connection does not belong to your account.');
        }
        if (consent.status !== 'authorized') {
            const msg = consent.status === 'canceled'
                ? 'The bank connection was cancelled.'
                : consent.status === 'pending'
                    ? 'The bank has not confirmed access yet. Try again in a moment.'
                    : `The bank connection did not complete (${consent.failure_code ?? consent.status}).`;
            throw new AuthError(409, msg);
        }

        // Idempotency: the same consent may be posted twice (auth session +
        // deep-link fallback).
        const existing = await findExisting(ctx.serviceClient, consentId);
        if (existing) {
            if (existing.user_id !== ctx.user.id) throw new AuthError(403, 'This bank connection does not belong to your account.');
            return json(await describeExisting(ctx.serviceClient, existing), 200, cors);
        }

        // List the accounts BEFORE persisting anything: if Finexer can't list
        // them yet, nothing is written and the user (or the deep-link route)
        // can simply retry with the same consent. finexer-sync re-lists every
        // run too, so accounts that appear later still attach.
        const accounts: FinexerBankAccount[] = await listBankAccountsForConsent(consentId);

        const provider = consent.provider ? await getProvider(consent.provider) : null;
        const institutionName = provider?.name ?? prettyProviderId(consent.provider);
        const consentExpiresAt = fxToIso(consent.expiry_date)
            ?? new Date(Date.now() + 89 * 86400_000).toISOString();

        const { data: connection, error: insertErr } = await ctx.serviceClient
            .from('bank_connections')
            .insert({
                user_id: ctx.user.id,
                provider: 'finexer',
                provider_connection_id: consentId, // not a bearer credential on its own
                institution_id: consent.provider,
                institution_name: institutionName,
                institution_logo_url: provider?.logo_url ?? null,
                status: 'active',
                access_token_ciphertext: null,
                refresh_token_ciphertext: null,
                token_expires_at: null,
                consent_expires_at: consentExpiresAt,
            })
            .select('id')
            .single();
        if (insertErr || !connection) {
            // 23505: a concurrent callback for the same consent won the race.
            if ((insertErr as { code?: string } | null)?.code === '23505') {
                const winner = await findExisting(ctx.serviceClient, consentId);
                if (winner && winner.user_id === ctx.user.id) {
                    return json(await describeExisting(ctx.serviceClient, winner), 200, cors);
                }
            }
            console.error('[finexer-callback] insert failed:', insertErr);
            throw new AuthError(500, 'Failed to persist connection');
        }

        await attachConsentAccounts(ctx.serviceClient, ctx.user.id, connection.id, accounts);

        // Seed balances. One account failing must not fail the link —
        // finexer-sync refreshes every balance anyway.
        const { data: rows } = await ctx.serviceClient
            .from('bank_accounts')
            .select('id, external_account_id, currency, account_type')
            .eq('connection_id', connection.id);
        for (const r of (rows ?? []) as Array<{ id: string; external_account_id: string; currency: string; account_type: string }>) {
            try {
                const picked = pickFinexerBalances(await getBalances(r.external_account_id), r.currency, r.account_type);
                await ctx.serviceClient
                    .from('bank_accounts')
                    .update({
                        currency: picked.currency,
                        balance_minor: picked.balanceMinor,
                        available_balance_minor: picked.availableMinor,
                        overdraft_minor: picked.overdraftMinor,
                        last_balance_at: picked.balanceMinor != null ? new Date().toISOString() : null,
                    })
                    .eq('id', r.id);
            } catch (e) {
                console.error('[finexer-callback] balance fetch failed for', r.external_account_id, e);
            }
        }

        return json({ connectionId: connection.id, institutionName, accountCount: accounts.length }, 200, cors);
    } catch (err) {
        console.error('[finexer-callback] error:', err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        if (err instanceof FinexerError && err.status === 404) {
            return json({ error: 'Bank connection not found. Start again.' }, 404, cors);
        }
        return json({ error: 'Finexer link callback failed. Please try again.' }, 500, cors);
    }
});
