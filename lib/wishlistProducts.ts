// lib/wishlistProducts.ts
//
// Real, buyable products inside the band the reality check says is reachable.
//
// The IO half of the feature. Everything that decides what may be RENDERED
// lives in lib/wishlistProductGuard.ts (pure, unit-tested); this module only
// carries the call to the edge function and the status plumbing.
//
// ── Division of labour ───────────────────────────────────────────────────────
//
// Gemini (lib/wishlistGuidance.ts) → search queries and category framing.
// eBay (supabase/functions/ebay-product-search) → titles, prices, images, links.
//
// Nothing crosses. The query string handed to `getWishlistProducts` may be
// model-authored; the products that come back may not be. Credentials never
// reach the device — the edge function holds them.

import { invokeEdgeFunction } from './edgeFunctions';
import {
    toRenderableProducts,
    type GuardBand,
    type RenderableProduct,
} from './wishlistProductGuard';

export type { RenderableProduct } from './wishlistProductGuard';

/**
 * Why a product list is empty. The UI says something different for each, and
 * conflating them is how "we couldn't reach eBay" gets shown to a user as
 * "nothing exists in your budget".
 */
export type WishlistProductsStatus =
    /** Real results, in band. */
    | 'ok'
    /** eBay served the market and had nothing in the band. An ANSWER, not a
     *  failure — and never a reason to widen the band. */
    | 'empty'
    /** eBay runs no marketplace in the user's currency/region. Fall back to the
     *  Phase 3 category guidance rather than quoting foreign-currency prices. */
    | 'unsupported_market'
    /** Credentials missing, eBay down, quota spent, or a malformed response.
     *  Also the Phase 3 fallback, but for an operational reason. */
    | 'unavailable';

export interface WishlistProductsResult {
    status: WishlistProductsStatus;
    products: RenderableProduct[];
    /**
     * When these prices were read from eBay.
     *
     * EPN terms treat a price as point-in-time, so this is not optional
     * decoration: the UI prints it next to the results, and a caller that
     * cannot show it should not show the prices either.
     */
    fetchedAt: Date;
    /** The band actually searched, echoed for the empty-case copy. */
    minPrice: number;
    maxPrice: number;
    currency: string | null;
}

export interface WishlistProductsParams {
    /** Search terms. May be model-authored — see the header. */
    query: string;
    /** Band floor. */
    minPrice: number;
    /**
     * Band ceiling — the REALISTIC number from lib/wishlistProjection.ts
     * (`projectedAmount`), never the user's asking price. Passing the
     * aspiration here would show them things they still cannot afford, which
     * is the failure the reality check exists to prevent.
     */
    maxPrice: number;
    currencyCode: string;
    /** profiles.region — disambiguates the EUR marketplaces. */
    region?: string | null;
    limit?: number;
}

interface RawResponse {
    status?: unknown;
    products?: unknown;
    fetchedAt?: unknown;
    minPrice?: unknown;
    maxPrice?: unknown;
    currency?: unknown;
}

function asStatus(value: unknown): WishlistProductsStatus {
    return value === 'ok' || value === 'empty' || value === 'unsupported_market'
        ? value
        : 'unavailable';
}

/** An empty result in a given status — the single shape every failure returns. */
function none(
    status: WishlistProductsStatus,
    p: Pick<WishlistProductsParams, 'minPrice' | 'maxPrice' | 'currencyCode'>,
): WishlistProductsResult {
    return {
        status,
        products: [],
        fetchedAt: new Date(),
        minPrice: p.minPrice,
        maxPrice: p.maxPrice,
        currency: p.currencyCode || null,
    };
}

/**
 * Fetch products in band. Never throws.
 *
 * This sits below an additive UI section: a network error, a spent quota or a
 * malformed body must degrade to "no products" and leave the reality check —
 * the part that actually answers the user's question — rendering above it.
 */
export async function getWishlistProducts(
    p: WishlistProductsParams,
): Promise<WishlistProductsResult> {
    // Guard the band locally so a nonsensical request never reaches the meter:
    // a spent daily search on a query that could not have returned anything is
    // a worse outcome than an early return.
    if (!p.query.trim() || !Number.isFinite(p.maxPrice) || p.maxPrice <= 0) {
        return none('unavailable', p);
    }
    const minPrice = Math.max(0, Number.isFinite(p.minPrice) ? p.minPrice : 0);
    if (minPrice > p.maxPrice) return none('unavailable', p);

    let raw: RawResponse;
    try {
        raw = await invokeEdgeFunction<RawResponse>('ebay-product-search', {
            query: p.query.trim(),
            minPrice,
            maxPrice: p.maxPrice,
            currencyCode: p.currencyCode,
            region: p.region ?? '',
            limit: p.limit,
        });
    } catch {
        return none('unavailable', p);
    }

    const status = asStatus(raw?.status);
    const currency = typeof raw?.currency === 'string' && raw.currency ? raw.currency : p.currencyCode;

    // Re-derive every product locally. The server already did this, but the
    // render path owns the guarantee — see lib/wishlistProductGuard.ts.
    const band: GuardBand = { minPrice, maxPrice: p.maxPrice, currency };
    const products = status === 'ok' ? toRenderableProducts(raw?.products, band) : [];

    // A response that claimed results but had none survive the guard is an
    // empty band, not a success with zero rows.
    const resolved: WishlistProductsStatus = status === 'ok' && products.length === 0 ? 'empty' : status;

    const fetchedAtRaw = typeof raw?.fetchedAt === 'string' ? new Date(raw.fetchedAt) : null;

    return {
        status: resolved,
        products,
        // An unparseable timestamp falls back to now rather than to null: the
        // UI must always be able to state when the prices were read.
        fetchedAt: fetchedAtRaw && !Number.isNaN(fetchedAtRaw.getTime()) ? fetchedAtRaw : new Date(),
        minPrice,
        maxPrice: p.maxPrice,
        currency,
    };
}
