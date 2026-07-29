// supabase/functions/ebay-product-search/index.ts
//
// Real, buyable products inside the band the user can actually reach.
//
// ── The division of labour this function exists to enforce ───────────────────
//
// Gemini's only job in this feature is turning "a £500 watch" into good search
// QUERIES (lib/wishlistGuidance.ts, Phase 3). It never produces a price, a
// product name presented as available, or a URL.
//
// eBay is the only source of titles, prices, images and links. That split is
// enforced structurally, not by prompting: this function receives a query
// STRING and band NUMBERS, and everything it returns is built by
// _shared/ebayItem.ts out of named eBay response fields. There is no path by
// which a model-authored URL or price reaches a response body — see the header
// of that module.
//
// ── Why this is server-side ──────────────────────────────────────────────────
//
// EBAY_CLIENT_SECRET must never reach a device. The anon key ships in every
// binary, so the client can call this endpoint, but the eBay credentials and
// the EPN campaign id stay here.
//
// ── Caching strategy (rate limit: 5,000 Browse calls/day) ────────────────────
//
// Two independent caches, and one per-user meter:
//
//   1. OAuth token — one application token serves every user. Cached in module
//      memory until 60s before expiry (eBay tokens last ~2h), so token calls are
//      negligible rather than one-per-search.
//
//   2. Search results — keyed by marketplace + normalized query + price BUCKET,
//      never by user. Two users asking for "seiko watch" under £200 share one
//      upstream call. Bucketing the band (rather than keying on the exact
//      pennies of someone's projection) is what makes that sharing actually
//      happen: without it every user has a unique key and the cache never hits.
//
//      TTL is deliberately short (SEARCH_TTL_MS). A price is a point-in-time
//      fact and EPN terms require it to be presented as one, so the response
//      carries `fetchedAt` and the UI prints it. Caching for hours would mean
//      showing a stale number as current.
//
//   3. Per-user daily cap via consume_free_action — the same C8 meter the
//      gemini-proxy free actions use (migration 20260705100000). One user
//      hammering AI Suggest spends their own 20/day and stops, rather than the
//      shared 5,000.

import {
    AuthError,
    authErrorResponse,
    requireAuthenticatedUser,
} from '../_shared/auth.ts';
import { resolveMarketplace } from '../_shared/ebayMarketplace.ts';
import { normalizeEbayItems, type EbayProduct } from '../_shared/ebayItem.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

/** Per-user searches per rolling 24h. Well under the 5,000/day account budget
 *  even with every active user searching, and low enough that one user in a
 *  retry loop cannot spend the shared quota. */
const DAILY_SEARCH_CAP = 20;

/** How long a search result may be reused. Short on purpose — see the caching
 *  note above; a price shown as current must actually be current. */
const SEARCH_TTL_MS = 10 * 60 * 1000;

/** Cap the in-memory result cache so a long-lived instance cannot grow without
 *  bound on a wide spread of queries. */
const SEARCH_CACHE_MAX_ENTRIES = 200;

/** Results requested from eBay per search. We render fewer (see `limit`), but
 *  ask for more so that band/currency/link rejections in normalizeEbayItems
 *  still leave a full list. */
const EBAY_PAGE_SIZE = 50;
const MAX_RENDERED = 6;

const EBAY_OAUTH_URL = 'https://api.ebay.com/identity/oauth2/token';
const EBAY_BROWSE_URL = 'https://api.ebay.com/buy/browse/v1/item_summary/search';
const EBAY_SCOPE = 'https://api.ebay.com/oauth/api_scope';

/** Hard ceiling on the upstream calls so a slow eBay cannot pin an instance. */
const EBAY_TIMEOUT_MS = 7000;

interface RequestBody {
    query?: unknown;
    minPrice?: unknown;
    maxPrice?: unknown;
    currencyCode?: unknown;
    region?: unknown;
    limit?: unknown;
}

type SearchStatus = 'ok' | 'empty' | 'unsupported_market' | 'unavailable';

interface SearchResponse {
    status: SearchStatus;
    products: EbayProduct[];
    /** ISO instant the prices were read from eBay. The UI must show this. */
    fetchedAt: string;
    /** Echoed so the UI can say "nothing between £X and £Y" without recomputing. */
    minPrice: number;
    maxPrice: number;
    currency: string | null;
}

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

// ── OAuth token cache ────────────────────────────────────────────────────────

let cachedToken: { value: string; expiresAt: number } | null = null;

/**
 * Application access token (client_credentials). Shared across all users —
 * Browse is public data, so there is no user context to bind.
 *
 * Throws on failure; the caller degrades to 'unavailable' rather than pretending
 * there were no results, because "eBay is down" and "nothing in your band" are
 * different answers and the user deserves the right one.
 */
async function getEbayToken(clientId: string, clientSecret: string): Promise<string> {
    const now = Date.now();
    if (cachedToken && cachedToken.expiresAt > now) return cachedToken.value;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), EBAY_TIMEOUT_MS);
    try {
        const res = await fetch(EBAY_OAUTH_URL, {
            method: 'POST',
            headers: {
                // btoa is fine here: client id/secret are ASCII by eBay's own spec.
                Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: `grant_type=client_credentials&scope=${encodeURIComponent(EBAY_SCOPE)}`,
            signal: controller.signal,
        });

        if (!res.ok) {
            const detail = await res.text().catch(() => '');
            throw new Error(`eBay token ${res.status}: ${detail.slice(0, 200)}`);
        }

        const body = await res.json();
        const token = typeof body?.access_token === 'string' ? body.access_token : null;
        const expiresIn = Number(body?.expires_in);
        if (!token) throw new Error('eBay token response had no access_token');

        cachedToken = {
            value: token,
            // Refresh a minute early so an in-flight request never uses a token
            // that expires mid-call.
            expiresAt: now + (Number.isFinite(expiresIn) ? expiresIn * 1000 : 7200_000) - 60_000,
        };
        return token;
    } finally {
        clearTimeout(timer);
    }
}

// ── Result cache (per query, never per user) ─────────────────────────────────

const searchCache = new Map<string, { at: number; products: EbayProduct[] }>();

/**
 * Round the band outward to a coarse bucket so that users with near-identical
 * projections share a cache entry. Without this, every user's band is unique to
 * the penny and the cache would never hit.
 *
 * Rounds OUTWARD (floor the min, ceil the max) so the cached upstream result is
 * always a superset of what any user in the bucket needs; the exact per-user
 * band is then applied locally by normalizeEbayItems, which re-checks every
 * price. So bucketing widens the FETCH, never the answer the user sees.
 */
function bucketBand(min: number, max: number): { lo: number; hi: number } {
    const step = max <= 100 ? 10 : max <= 1000 ? 50 : 250;
    return {
        lo: Math.max(0, Math.floor(min / step) * step),
        hi: Math.ceil(max / step) * step,
    };
}

function cacheKey(marketplace: string, query: string, lo: number, hi: number): string {
    return `${marketplace}|${query.toLowerCase().replace(/\s+/g, ' ').trim()}|${lo}-${hi}`;
}

function readCache(key: string): EbayProduct[] | null {
    const hit = searchCache.get(key);
    if (!hit) return null;
    if (Date.now() - hit.at > SEARCH_TTL_MS) {
        searchCache.delete(key);
        return null;
    }
    return hit.products;
}

function writeCache(key: string, products: EbayProduct[]): void {
    // Cheapest possible eviction: drop the oldest inserted key. Map preserves
    // insertion order, and this cache is a latency/quota optimisation rather
    // than a correctness mechanism, so exact LRU is not worth the bookkeeping.
    if (searchCache.size >= SEARCH_CACHE_MAX_ENTRIES) {
        const oldest = searchCache.keys().next().value;
        if (oldest !== undefined) searchCache.delete(oldest);
    }
    searchCache.set(key, { at: Date.now(), products });
}

// ── Browse call ──────────────────────────────────────────────────────────────

async function searchEbay(opts: {
    token: string;
    marketplaceId: string;
    campaignId: string | null;
    query: string;
    lo: number;
    hi: number;
    currency: string;
}): Promise<unknown> {
    const params = new URLSearchParams({
        q: opts.query,
        limit: String(EBAY_PAGE_SIZE),
        // Fixed-price only: an auction's current bid is not a price the user can
        // pay, so quoting it as one would be the same lie as a fabricated price.
        filter: [
            `price:[${opts.lo}..${opts.hi}]`,
            `priceCurrency:${opts.currency}`,
            'buyingOptions:{FIXED_PRICE}',
        ].join(','),
        sort: 'price',
    });

    const headers: Record<string, string> = {
        Authorization: `Bearer ${opts.token}`,
        'X-EBAY-C-MARKETPLACE-ID': opts.marketplaceId,
        'Content-Type': 'application/json',
    };

    // EPN attribution. With this header eBay returns itemAffiliateWebUrl on each
    // summary; without it only itemWebUrl, and the link earns nothing. Sending
    // it is what makes the outbound links compliant with the network's terms.
    if (opts.campaignId) {
        headers['X-EBAY-C-ENDUSERCTX'] = `affiliateCampaignId=${opts.campaignId}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), EBAY_TIMEOUT_MS);
    try {
        const res = await fetch(`${EBAY_BROWSE_URL}?${params.toString()}`, { headers, signal: controller.signal });
        if (!res.ok) {
            const detail = await res.text().catch(() => '');
            throw new Error(`eBay browse ${res.status}: ${detail.slice(0, 200)}`);
        }
        const body = await res.json();
        return body?.itemSummaries;
    } finally {
        clearTimeout(timer);
    }
}

// ── Handler ──────────────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    try {
        const ctx = await requireAuthenticatedUser(req);

        let body: RequestBody = {};
        try {
            body = await req.json();
        } catch {
            return json({ error: 'Invalid JSON body' }, 400, req);
        }

        const query = String(body.query ?? '').trim().slice(0, 120);
        const minPrice = Number(body.minPrice);
        const maxPrice = Number(body.maxPrice);
        const currencyCode = String(body.currencyCode ?? '').trim().toUpperCase();
        const region = body.region == null ? null : String(body.region).trim();
        const limit = Math.min(
            MAX_RENDERED,
            Math.max(1, Number.isFinite(Number(body.limit)) ? Number(body.limit) : MAX_RENDERED),
        );

        if (!query) return json({ error: 'query is required' }, 400, req);
        if (!Number.isFinite(minPrice) || !Number.isFinite(maxPrice)) {
            return json({ error: 'minPrice and maxPrice must be numbers' }, 400, req);
        }
        if (maxPrice <= 0 || minPrice < 0 || minPrice > maxPrice) {
            return json({ error: 'invalid price band' }, 400, req);
        }

        // ── Market gate, BEFORE spending any quota ───────────────────────────
        //
        // A user eBay cannot serve gets the Phase 3 answer, and does not burn
        // one of their 20 daily searches discovering that.
        const marketplace = resolveMarketplace(currencyCode, region);
        if (!marketplace) {
            const payload: SearchResponse = {
                status: 'unsupported_market',
                products: [],
                fetchedAt: new Date().toISOString(),
                minPrice,
                maxPrice,
                currency: currencyCode || null,
            };
            return json(payload, 200, req);
        }

        // ── Credentials ──────────────────────────────────────────────────────
        const clientId = Deno.env.get('EBAY_CLIENT_ID');
        const clientSecret = Deno.env.get('EBAY_CLIENT_SECRET');
        const campaignId = Deno.env.get('EBAY_EPN_CAMPAIGN_ID') ?? null;
        if (!clientId || !clientSecret) {
            // Not configured is an operational state, not a user-facing error:
            // the app degrades to category guidance exactly as it does for an
            // unsupported market.
            console.warn('[ebay-product-search] EBAY_CLIENT_ID/SECRET not set — returning unavailable');
            const payload: SearchResponse = {
                status: 'unavailable',
                products: [],
                fetchedAt: new Date().toISOString(),
                minPrice,
                maxPrice,
                currency: marketplace.currency,
            };
            return json(payload, 200, req);
        }

        const { lo, hi } = bucketBand(minPrice, maxPrice);
        const key = cacheKey(marketplace.id, query, lo, hi);

        // A cache hit costs eBay nothing, so it must not cost the user one of
        // their 20 daily searches either — checked before the meter.
        const cached = readCache(key);
        if (cached) {
            const payload: SearchResponse = {
                status: cached.length > 0 ? 'ok' : 'empty',
                // Re-filter to THIS user's exact band: the cache entry was
                // fetched for a rounded bucket that may be wider.
                products: cached
                    .filter((p) => p.priceValue >= minPrice && p.priceValue <= maxPrice)
                    .slice(0, limit),
                fetchedAt: new Date(searchCache.get(key)?.at ?? Date.now()).toISOString(),
                minPrice,
                maxPrice,
                currency: marketplace.currency,
            };
            return json(payload, 200, req);
        }

        // ── Per-user daily cap (C8 meter) ────────────────────────────────────
        // Fail-closed on infra errors, matching gemini-proxy: a broken meter must
        // not become an open door onto a shared 5,000/day budget.
        try {
            const { data, error } = await ctx.serviceClient.rpc('consume_free_action', {
                p_user_id: ctx.user.id,
                p_action: 'ebay_product_search',
                p_cap: DAILY_SEARCH_CAP,
            });
            if (error) {
                console.error('[ebay-product-search] quota RPC error (fail-closed)', {
                    userId: ctx.user.id,
                    message: error.message,
                });
                return json({ error: 'quota_check_unavailable' }, 503, req);
            }
            const quota = Array.isArray(data) ? data[0] : data;
            if (quota && quota.allowed === false) {
                return json({
                    error: 'free_quota_exceeded',
                    used: quota.used,
                    limit: quota.cap,
                    resetAt: quota.reset_at,
                }, 429, req);
            }
        } catch (e) {
            console.error('[ebay-product-search] quota consume failed (fail-closed)', {
                userId: ctx.user.id,
                message: e instanceof Error ? e.message : String(e),
            });
            return json({ error: 'quota_check_unavailable' }, 503, req);
        }

        // ── Upstream ─────────────────────────────────────────────────────────
        let summaries: unknown;
        try {
            const token = await getEbayToken(clientId, clientSecret);
            summaries = await searchEbay({
                token,
                marketplaceId: marketplace.id,
                campaignId,
                query,
                lo,
                hi,
                currency: marketplace.currency,
            });
        } catch (e) {
            // Drop a cached token on auth failure so the next call re-mints it
            // rather than replaying a revoked one.
            cachedToken = null;
            console.error('[ebay-product-search] upstream failed', {
                marketplace: marketplace.id,
                message: e instanceof Error ? e.message : String(e),
            });
            const payload: SearchResponse = {
                status: 'unavailable',
                products: [],
                fetchedAt: new Date().toISOString(),
                minPrice,
                maxPrice,
                currency: marketplace.currency,
            };
            return json(payload, 200, req);
        }

        // Normalize against the BUCKET, cache that, then narrow to the user's
        // exact band — so the shared entry stays reusable by the next user.
        const bucketProducts = normalizeEbayItems(summaries, {
            marketplaceCurrency: marketplace.currency,
            minPrice: lo,
            maxPrice: hi,
            limit: EBAY_PAGE_SIZE,
        });
        writeCache(key, bucketProducts);

        const products = bucketProducts
            .filter((p) => p.priceValue >= minPrice && p.priceValue <= maxPrice)
            .slice(0, limit);

        // The empty case is a real answer, not a failure. We do NOT widen the
        // band to fill the screen — the whole point of the feature is telling
        // the user the truth about what their money reaches.
        const payload: SearchResponse = {
            status: products.length > 0 ? 'ok' : 'empty',
            products,
            fetchedAt: new Date().toISOString(),
            minPrice,
            maxPrice,
            currency: marketplace.currency,
        };
        return json(payload, 200, req);
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        console.error('[ebay-product-search] unhandled', err instanceof Error ? err.message : err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});
