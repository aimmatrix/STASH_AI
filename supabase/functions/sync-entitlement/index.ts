// sync-entitlement — proactively reconcile a user's Pro entitlement.
//
// The client calls this the moment RevenueCat reports Pro on-device (e.g. right
// after a purchase / trial start, or on app foreground). It re-checks the
// entitlement SERVER-side against RevenueCat's REST API (un-spoofable, uses the
// secret key) and backfills profiles.is_pro so that:
//   • the SQL-level Pro gates (create_sub_goal, goal_chat_fetch, shared goals…)
//     which read profiles.is_pro directly — and can't reach RevenueCat — unlock,
//   • the profile UI / badges reflect Pro immediately,
// instead of waiting for the (eventually-consistent) RevenueCat webhook.
//
// This exists because profiles.is_pro is a SERVER-OWNED column: the
// guard_profile_entitlement_columns trigger no-ops client writes, so the client
// can no longer bridge the webhook-latency gap on its own. Returns { isPro } plus
// diagnostics { revenuecat, evidence, backfilled } (no ids, no money).
//
// Auth: the caller's JWT is required (requireAuthenticatedUser). A user can only
// ever reconcile THEIR OWN entitlement, and only RevenueCat's verdict grants Pro
// — so this is safe to expose to the client.

import {
    authErrorResponse,
    reconcileProEntitlementDetailed,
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
    };
}

const json = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    try {
        const ctx = await requireAuthenticatedUser(req);
        // Always ask RevenueCat here, so store evidence stays current; an unknown
        // answer falls back to the DB verdict.
        const outcome = await reconcileProEntitlementDetailed(ctx.serviceClient, ctx.user.id, { alwaysAskRevenueCat: true });
        // The extra fields say what the reconcile actually did (RevenueCat answered or not,
        // store evidence written or not). The app only reads isPro; the owner's sandbox
        // test (docs/ops/billing-sandbox-test-2026-10.md) reads the rest.
        console.log('[sync-entitlement]', JSON.stringify({
            isPro: outcome.isPro, revenuecat: outcome.revenuecat, evidence: outcome.evidence, backfilled: outcome.backfilled,
        }));
        return json(outcome, 200, req);
    } catch (err) {
        return authErrorResponse(err, getCorsHeaders(req));
    }
});
