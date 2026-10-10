// BEST-KNOWN SOURCE, NOT VERIFIED against production (2026-10-10): the deployed bundle of "finexer-connect" v5 (deployed 2026-09-28T15:38:46Z)
// could not be fetched (Supabase MCP get_edge_function error -32603). This is feat/finexer-sandbox @4e1ba9dc, committed ~1 min after that deploy.
// Do NOT redeploy from this file without first diffing it against the live function.
// supabase/functions/finexer-connect/index.ts
//
// Starts a Finexer bank connection. Ensures the caller has a Finexer customer
// (one per Stash user, mapped in public.finexer_customers), creates a consent
// for it and returns the hosted consent URL. The user picks their bank on
// Finexer's own page, so the app needs no bank picker.
//
// Return URL: FINEXER_RETURN_URL (default stashai://finexer-callback). Finexer
// 302s straight to the app deep link with ?fx_consent=bc_…; no https bounce
// function is needed (unlike Enable Banking). The client posts that consent id
// to finexer-callback, which proves ownership by checking the consent's
// customer against this user's mapping — so no signed `state` is required.
//
// Customers are pseudonymous: no real name or email leaves Stash. Finexer
// requires both fields but does not verify the email.
//
// `{ probe: true }` (no auth) reports whether the server is configured.

import {
    createConsent,
    createCustomer,
    FinexerError,
    finexerEnvironment,
} from '../_shared/finexerClient.ts';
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

const REQUIRED_ENV: ReadonlyArray<string> = ['FINEXER_SECRET_KEY'];
const DEFAULT_RETURN_URL = 'stashai://finexer-callback';
// Consents longer than 90 days need an in-app "still happy to share?"
// reconfirmation every 90 days (renewed_at) or Finexer pauses the feed. We
// have no such UX, so ask for 89 days and let the user re-link on expiry,
// same as Enable Banking.
const CONSENT_DAYS = 89;

function findMissingEnv(): string[] {
    return REQUIRED_ENV.filter((name) => !Deno.env.get(name));
}

function json(body: unknown, status: number, cors: Record<string, string>): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...cors, 'Content-Type': 'application/json' },
    });
}

// One Finexer customer per user PER ENVIRONMENT: sandbox and live are separate
// Finexer accounts, so a sandbox cus_ id means nothing to the live API.
async function ensureCustomer(serviceClient: SupabaseClient, userId: string): Promise<string> {
    const environment = finexerEnvironment();
    const { data: existing, error: selErr } = await serviceClient
        .from('finexer_customers')
        .select('customer_id')
        .eq('user_id', userId)
        .eq('environment', environment)
        .maybeSingle();
    if (selErr) throw new Error(`finexer_customers lookup failed: ${selErr.message}`);
    if (existing?.customer_id) return existing.customer_id as string;

    const customer = await createCustomer({
        name: 'Stash AI user',
        email: `u-${userId}@customers.stashai.co.uk`,
        metadata: { stash_user_id: userId },
    });

    const { error: insErr } = await serviceClient
        .from('finexer_customers')
        .insert({ user_id: userId, environment, customer_id: customer.id });
    if (insErr) {
        // 23505 = a concurrent connect for the same user won the race. Use the
        // winner's customer; the extra Finexer customer is an unused orphan.
        if ((insErr as { code?: string }).code === '23505') {
            const { data: winner } = await serviceClient
                .from('finexer_customers')
                .select('customer_id')
                .eq('user_id', userId)
                .eq('environment', environment)
                .maybeSingle();
            if (winner?.customer_id) return winner.customer_id as string;
        }
        throw new Error(`finexer_customers insert failed: ${insErr.message}`);
    }
    return customer.id;
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    let body: Record<string, unknown> = {};
    try {
        body = await req.json();
    } catch {
        body = {};
    }

    const missing = findMissingEnv();
    if (body?.probe === true) {
        return json({ configured: missing.length === 0, missing }, 200, cors);
    }

    try {
        if (missing.length > 0) {
            console.error('[finexer-connect] missing env:', missing);
            return json({ error: `Finexer is not configured on the server. Missing: ${missing.join(', ')}.` }, 500, cors);
        }

        const ctx = await requireProUser(req);
        const customerId = await ensureCustomer(ctx.serviceClient, ctx.user.id);

        const expiry = new Date(Date.now() + CONSENT_DAYS * 86400_000).toISOString().slice(0, 10);
        const consent = await createConsent({
            customer: customerId,
            returnUrl: Deno.env.get('FINEXER_RETURN_URL') ?? DEFAULT_RETURN_URL,
            expiryDate: expiry,
            metadata: { stash_user_id: ctx.user.id },
        });

        const consentUrl = consent.redirect?.consent_url;
        // Created with a customer the consent should be 'pending'; accept 'new'
        // too as long as Finexer handed back a consent page.
        if (!consentUrl || (consent.status !== 'pending' && consent.status !== 'new')) {
            console.error('[finexer-connect] consent not pending', consent.id, consent.status);
            throw new AuthError(502, 'Finexer did not return a consent page. Please try again.');
        }

        return json({ consentId: consent.id, consentUrl }, 200, cors);
    } catch (err) {
        console.error('[finexer-connect] error:', err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        if (err instanceof FinexerError && err.isRateLimited) {
            return json({ error: 'Too many requests. Wait a moment and try again.' }, 429, cors);
        }
        return json({ error: 'Could not start the bank connection. Please try again.' }, 500, cors);
    }
});
