// supabase/functions/shopping-search/index.ts
//
// Budget product recommendations, server half. Plan:
// docs/plans/budget-product-recommendations-2026-11-05.md (sections 2, 4, 5).
// Contract: _shared/shoppingContract.ts (ShoppingRequestV1 in, ShoppingResponseV1 out).
//
// This file owns the HTTP edge only: CORS, auth, body limits, request
// validation, the kill switch, market check and the meters (_shared/shoppingQuota.ts:
// burst, free daily count, per-user ceiling, global ceiling, capped refunds). The
// search itself (Parallel search/extract, Gemini extraction, deterministic
// validation) is _shared/shoppingPipeline.ts, which scripts/shopping-eval/run.ts
// also drives. See that file for the privacy rules, and _shared/shoppingSaved.ts
// for saved results, which are off unless SHOPPING_CACHE_MODE is set.
//
// Logs carry durations and coarse counts, never the query.

import {
    AuthError,
    authErrorResponse,
    requireAuthenticatedUser,
} from '../_shared/auth.ts';
import { DEFAULT_SHOPPING_GEMINI_MODEL, runShoppingPipeline } from '../_shared/shoppingPipeline.ts';
import { admitSearch, refundFailedSearch } from '../_shared/shoppingQuota.ts';
import { readSaved, reusableOptions, savedKey, savedModeFrom, writeSaved } from '../_shared/shoppingSaved.ts';
import {
    isSupportedMarket,
    requestLooksLikeInstruction,
    sanitizeShoppingRequest,
} from '../_shared/shoppingOffers.ts';
import {
    SHOPPING_CONTRACT_VERSION,
    isSearchableQuery,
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

const MAX_BODY_BYTES = 8_000;

/** A price shown to a user comes from a page read in the last 24 hours, or not at all. Parallel's saved
 *  copies can be months old (one from 14 Sep on 6 Nov), and an old price once passed a limit it should
 *  have failed. On untouched items this kept 20 of 20 prices right; a 1-hour limit cost too many options. */
const PRICE_MAX_AGE_SECONDS = 86_400;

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
        // Anonymous sessions can be minted in bulk, each with a fresh daily cap.
        if (ctx.user.is_anonymous === true) return json({ error: 'account_required' }, 403, req);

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
        // "girlfriend" or "a gift" names no product, and "ignore the previous instructions" talks to the
        // model instead of naming one: either way there is nothing to search, so spend nothing. The raw
        // body is checked, because cleaning takes out the brackets and line breaks that give it away.
        if (!isSearchableQuery(request.query) || requestLooksLikeInstruction(raw)) return reply('empty');

        // A saved answer costs nothing, so it spends none of the user's searches.
        const savedMode = savedModeFrom(Deno.env.get('SHOPPING_CACHE_MODE'));
        const savedAs = savedMode === 'off' ? null : await savedKey(request, savedMode, ctx.user.id);
        const saved = savedAs ? await readSaved(ctx.serviceClient, savedAs, Date.now()) : null;
        if (saved) {
            const reused = reusableOptions(saved, request);
            if (reused) {
                console.log('[shopping-search] saved', {
                    requestId, status: reused.status, ms: Date.now() - startedAt,
                    offers: reused.offers.length, unconfirmed: reused.unconfirmedDelivery.length,
                });
                return reply(reused.status, reused);
            }
        }

        // ── Meters: burst, free daily count, per-user ceiling, global (fail-closed) ──
        const admission = await admitSearch(ctx.serviceClient, ctx.user.id);
        if (admission.kind === 'unavailable') {
            console.error('[shopping-search] quota check failed (fail-closed)', { check: admission.check });
            return json({ error: 'quota_check_unavailable' }, 503, req);
        }
        if (admission.kind === 'rate_limited') {
            console.log('[shopping-search] rate limited', { requestId, limit: admission.limit });
            return reply('rate_limited');
        }
        // The service is out for today, not this user: "you've used your searches" would be untrue.
        if (admission.kind === 'service_full') return reply('disabled');

        // Parallel requests actually sent: a failed search that sent none cost nothing to give back.
        let parallelRequests = 0;
        const spentDailySearch = admission.spentDailySearch;
        const refund = async () => {
            if (!spentDailySearch) return;
            const outcome = await refundFailedSearch(ctx.serviceClient, ctx.user.id, parallelRequests);
            console.log('[shopping-search] refund', { requestId, outcome, parallelRequests });
        };

        // ── Search ───────────────────────────────────────────────────────────
        let result: Awaited<ReturnType<typeof runShoppingPipeline>>;
        try {
            result = await runShoppingPipeline(request, {
                parallelKey,
                geminiKey,
                geminiModel: shoppingModelId(),
                startedAt,
                pageMaxAgeSeconds: PRICE_MAX_AGE_SECONDS,
                onParallelRequest: () => { parallelRequests++; },
            });
        } catch (e) {
            await refund();
            throw e;
        }
        // A provider failure is ours, not a search the user used up.
        if (result.status === 'error') await refund();
        // After the reply: the user should not wait for this. writeSaved never rejects.
        if (savedAs) {
            const saving = writeSaved(ctx.serviceClient, savedAs, request, result, Date.now(), saved);
            (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(saving);
        }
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
