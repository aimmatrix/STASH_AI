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
import { refundDailySearch } from '../_shared/shoppingQuota.ts';
import { readSaved, reusableOptions, savedKey, savedModeFrom, writeSaved } from '../_shared/shoppingSaved.ts';
import {
    GLOBAL_DAILY_SEARCH_CEILING,
    PRO_DAILY_SEARCH_CEILING,
    ceilingVerdict,
    isSupportedMarket,
    quotaVerdict,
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
const CEILING_WINDOW_SECS = 86_400;
/** One counter for everyone, so the whole service has a daily spend limit whoever is
 *  calling. rate_limit_hit's p_ip is any text key. */
const GLOBAL_CEILING_BUCKET = 'shopping_search_global';
const GLOBAL_CEILING_KEY = 'global';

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
        // "girlfriend" or "a gift" names no product: searching it can only find nonsense, so spend nothing.
        if (!isSearchableQuery(request.query)) return reply('empty');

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

        // Set once the user's daily count is spent, so a search they got nothing from can give it back.
        let spentDailySearch = false;
        const refund = async () => {
            if (spentDailySearch) await refundDailySearch(ctx.serviceClient, ctx.user.id, QUOTA_ACTION);
        };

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
            const quota = quotaVerdict(data, DAILY_SEARCH_CAP);
            if (quota === 'unavailable') {
                console.error('[shopping-search] quota RPC gave no answer (fail-closed)');
                return json({ error: 'quota_check_unavailable' }, 503, req);
            }
            if (quota === 'denied') return reply('rate_limited');
            spentDailySearch = quota === 'metered';
            if (quota === 'unmetered') {
                const ceiling = ceilingVerdict(await ctx.serviceClient.rpc('rate_limit_hit', {
                    p_bucket: PRO_CEILING_BUCKET,
                    p_ip: ctx.user.id,
                    p_limit: PRO_DAILY_SEARCH_CEILING,
                    p_window_secs: CEILING_WINDOW_SECS,
                }));
                if (ceiling === 'unavailable') {
                    console.error('[shopping-search] ceiling RPC failed (fail-closed)');
                    return json({ error: 'quota_check_unavailable' }, 503, req);
                }
                if (ceiling === 'denied') return reply('rate_limited');
            }
            // After the per-user checks, so a user already over their own cap cannot use this up for everyone.
            const global = ceilingVerdict(await ctx.serviceClient.rpc('rate_limit_hit', {
                p_bucket: GLOBAL_CEILING_BUCKET,
                p_ip: GLOBAL_CEILING_KEY,
                p_limit: GLOBAL_DAILY_SEARCH_CEILING,
                p_window_secs: CEILING_WINDOW_SECS,
            }));
            if (global === 'unavailable') {
                console.error('[shopping-search] global ceiling RPC failed (fail-closed)');
                await refund();
                return json({ error: 'quota_check_unavailable' }, 503, req);
            }
            if (global === 'denied') {
                // The service is out for today, not this user: "you've used your searches" would be untrue.
                await refund();
                return reply('disabled');
            }
        } catch (e) {
            console.error('[shopping-search] quota consume failed (fail-closed)', {
                message: e instanceof Error ? e.message : String(e),
            });
            await refund();
            return json({ error: 'quota_check_unavailable' }, 503, req);
        }


        // ── Search ───────────────────────────────────────────────────────────
        let result: Awaited<ReturnType<typeof runShoppingPipeline>>;
        try {
            result = await runShoppingPipeline(request, {
                parallelKey,
                geminiKey,
                geminiModel: shoppingModelId(),
                startedAt,
                pageMaxAgeSeconds: PRICE_MAX_AGE_SECONDS,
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
