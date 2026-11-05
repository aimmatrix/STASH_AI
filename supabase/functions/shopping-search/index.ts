// supabase/functions/shopping-search/index.ts
//
// Budget product recommendations, server half. Plan:
// docs/plans/budget-product-recommendations-2026-11-05.md (sections 2, 4, 5).
// Contract: _shared/shoppingContract.ts (ShoppingRequestV1 in, ShoppingResponseV1 out).
//
// This file owns the HTTP edge only: CORS, auth, body limits, request
// validation, the kill switch, market check and the per-user daily cap. The
// search itself (Parallel search/extract, Gemini extraction, deterministic
// validation) is _shared/shoppingPipeline.ts, which scripts/shopping-eval/run.ts
// also drives. See that file for the privacy and no-cache rules.
//
// Logs carry durations and coarse counts, never the query.

import {
    AuthError,
    authErrorResponse,
    requireAuthenticatedUser,
} from '../_shared/auth.ts';
import { DEFAULT_SHOPPING_GEMINI_MODEL, runShoppingPipeline } from '../_shared/shoppingPipeline.ts';
import {
    PRO_DAILY_SEARCH_CEILING,
    isSupportedMarket,
    isUnmeteredQuota,
    sanitizeShoppingRequest,
} from '../_shared/shoppingOffers.ts';
import {
    SHOPPING_CONTRACT_VERSION,
    type RejectionReason,
    type ShoppingOfferV1,
    type ShoppingRequestV1,
    type ShoppingResponseV1,
    type ShoppingStatus,
} from '../_shared/shoppingContract.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

/** consume_free_action is key-agnostic (free_action_usage.action is plain text,
 *  no CHECK constraint), so this new key needs no migration. Pro users bypass
 *  the meter inside that RPC, as for every other free-metered action. */
const QUOTA_ACTION = 'shopping_search';
/** Per user per rolling 24h. One search costs up to ~$0.02 in Parallel plus Gemini. */
const DAILY_SEARCH_CAP = 15;
/** consume_free_action skips Pro users entirely, so they get a separate ceiling
 *  from rate_limit_hit (a text key and a window: no migration). The window is the
 *  UTC day, not rolling. */
const PRO_CEILING_BUCKET = 'shopping_search_pro';
const PRO_CEILING_WINDOW_SECS = 86_400;

const MAX_BODY_BYTES = 8_000;

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

function json(body: unknown, status: number, req: Request): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
}

// ── Response helpers ─────────────────────────────────────────────────────────

function response(
    requestId: string,
    startedAt: number,
    request: ShoppingRequestV1,
    status: ShoppingStatus,
    parts: {
        offers?: ShoppingOfferV1[];
        unconfirmedDelivery?: ShoppingOfferV1[];
        rejectedCounts?: Partial<Record<RejectionReason, number>>;
    } = {},
): ShoppingResponseV1 {
    return {
        v: SHOPPING_CONTRACT_VERSION,
        requestId,
        status,
        request,
        offers: parts.offers ?? [],
        unconfirmedDelivery: parts.unconfirmedDelivery ?? [],
        rejectedCounts: parts.rejectedCounts ?? {},
        elapsedMs: Date.now() - startedAt,
    };
}

function shoppingModelId(): string {
    const override = Deno.env.get('SHOPPING_GEMINI_MODEL')?.trim().replace(/^models\//, '').toLowerCase();
    if (override && /^gemini-[a-z0-9][a-z0-9.-]*$/.test(override)) return override;
    // Cheapest model that matched gemini-2.5-flash in the live eval (see the eval doc).
    return DEFAULT_SHOPPING_GEMINI_MODEL;
}

// ── Handler ──────────────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    const startedAt = Date.now();
    const requestId = crypto.randomUUID();

    try {
        const ctx = await requireAuthenticatedUser(req);

        let raw: unknown;
        try {
            const text = await req.text();
            if (text.length > MAX_BODY_BYTES) return json({ error: 'Request too large' }, 413, req);
            raw = JSON.parse(text);
        } catch {
            return json({ error: 'Invalid JSON body' }, 400, req);
        }
        const parsed = sanitizeShoppingRequest(raw);
        if (!parsed.ok) return json({ error: parsed.error }, 400, req);
        const request = parsed.request;
        const reply = (status: ShoppingStatus, parts?: Parameters<typeof response>[4]) =>
            json(response(requestId, startedAt, request, status, parts), 200, req);

        // ── Kill switch, then market: neither spends the user's daily cap ────
        const parallelKey = Deno.env.get('PARALLEL_API_KEY') ?? '';
        const geminiKey = Deno.env.get('GEMINI_API_KEY') ?? '';
        if (Deno.env.get('SHOPPING_SEARCH_ENABLED') !== 'true' || !parallelKey || !geminiKey) {
            return reply('disabled');
        }
        if (!isSupportedMarket(request.country, request.currency)) return reply('unsupported_market');

        // ── Per-user daily cap (fail-closed on infra errors, like ebay-product-search) ──
        try {
            const { data, error } = await ctx.serviceClient.rpc('consume_free_action', {
                p_user_id: ctx.user.id,
                p_action: QUOTA_ACTION,
                p_cap: DAILY_SEARCH_CAP,
            });
            if (error) {
                console.error('[shopping-search] quota RPC error (fail-closed)', { message: error.message });
                return json({ error: 'quota_check_unavailable' }, 503, req);
            }
            const quota = Array.isArray(data) ? data[0] : data;
            if (quota && quota.allowed === false) return reply('rate_limited');
            if (isUnmeteredQuota(quota, DAILY_SEARCH_CAP)) {
                const ceiling = await ctx.serviceClient.rpc('rate_limit_hit', {
                    p_bucket: PRO_CEILING_BUCKET,
                    p_ip: ctx.user.id,
                    p_limit: PRO_DAILY_SEARCH_CEILING,
                    p_window_secs: PRO_CEILING_WINDOW_SECS,
                });
                if (ceiling.error) {
                    console.error('[shopping-search] ceiling RPC error (fail-closed)', { message: ceiling.error.message });
                    return json({ error: 'quota_check_unavailable' }, 503, req);
                }
                if (ceiling.data === false) return reply('rate_limited');
            }
        } catch (e) {
            console.error('[shopping-search] quota consume failed (fail-closed)', {
                message: e instanceof Error ? e.message : String(e),
            });
            return json({ error: 'quota_check_unavailable' }, 503, req);
        }


        // ── Search ───────────────────────────────────────────────────────────
        const result = await runShoppingPipeline(request, {
            parallelKey,
            geminiKey,
            geminiModel: shoppingModelId(),
            startedAt,
        });
        console.log('[shopping-search] done', {
            requestId, status: result.status, ms: Date.now() - startedAt, timings: result.timings, counts: result.counts,
            offers: result.offers.length, unconfirmed: result.unconfirmedDelivery.length,
            rejected: result.rejectedCounts, ...result.extra,
        });
        return reply(result.status, {
            offers: result.offers,
            unconfirmedDelivery: result.unconfirmedDelivery,
            rejectedCounts: result.rejectedCounts,
        });
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        console.error('[shopping-search] unhandled', err instanceof Error ? err.message : 'unknown');
        return json({ error: 'Internal server error' }, 500, req);
    }
});
