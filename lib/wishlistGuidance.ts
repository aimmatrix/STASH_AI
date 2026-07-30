// lib/wishlistGuidance.ts
//
// "AI Suggest" — what can you realistically get for this money, by this date?
//
// ── WHAT THIS IS NOT ─────────────────────────────────────────────────────────
//
// It is NOT a shopping feature. There is no product API behind it, so it does
// not return buyable items, live prices, stock, or links. It returns price-band
// and product-type guidance: at £3,000 in September you are looking at THIS
// category, these model families, here is what to look for and what to give up.
//
// ── The link rule (non-negotiable) ───────────────────────────────────────────
//
// This codebase has hit the same failure repeatedly and it is documented: when
// Gemini is given the googleSearch tool it receives NO real hrefs, so every URL
// it types is invented. Only `groundingChunks[].web.uri` values are real.
//
// So this action uses NO grounding at all, asks for NO links, and — because a
// prompt instruction is a request rather than a guarantee — `stripLinks()`
// below removes anything URL-shaped from every string before it can reach a
// component. Three independent layers, because the failure mode (a confident
// fabricated link to a product that does not exist at a price that is not real)
// is exactly the kind a user would act on.
//
// Shipping v1 with zero links is the CORRECT outcome, not a limitation to
// apologise for in the UI.

import { invokeGeminiProxy } from './gemini_v2';
import { stripLinks, toSearchQuery } from './wishlistSanitize';

// Re-exported so callers have one import for the feature. The implementation
// lives in the pure module so it can be unit-tested without expo-modules-core.
export { stripLinks, toSearchQuery };

export interface GuidanceBand {
    /** e.g. "Entry" / "Mid" / "Stretch" — the model's own labelling. */
    label: string;
    /** Approximate band edges in the user's currency. ALWAYS rendered as a
     *  range with an "approximate" qualifier — never as a quoted price. */
    from: number;
    to: number;
    /** What this money actually buys, in category/family terms. */
    whatYouGet: string;
    /** What to check before committing. */
    lookFor: string;
    /** What has to give at this price. */
    compromise: string;
}

export interface WishlistGuidance {
    /** One honest sentence about this budget for this item. */
    verdict: string;
    bands: GuidanceBand[];
    /** What to steer clear of at this price. Empty string when not returned. */
    avoid: string;
    /**
     * Marketplace search strings — the ONLY machine-read thing the model
     * produces in this feature, and the entirety of its role in finding real
     * products (lib/wishlistProducts.ts feeds these to the eBay edge function).
     *
     * Each has been through toSearchQuery(), so it carries no link, no price
     * and no site name. Empty when the model returned nothing usable, in which
     * case the caller shows guidance alone — the Phase 3 behaviour.
     */
    searchQueries: string[];
}

export interface WishlistGuidanceParams {
    /** The item the user wants ("a watch"). */
    itemName: string;
    /** Their own description, if they wrote one. */
    itemNote?: string | null;
    /** What they said it costs — the aspiration. */
    askingPrice: number;
    /** What the reality check says they will realistically have. THIS is the
     *  number the guidance is actually built around. */
    realisticAmount: number;
    currencyCode: string;
    /** ISO date, for "by September" framing. */
    targetDate?: string | null;
    /** profiles.region — steers availability language, nothing more. */
    region?: string | null;
    /** UI language, so the answer comes back in the user's language. */
    language?: string | null;
}

function toBand(raw: any): GuidanceBand | null {
    const from = Number(raw?.from);
    const to = Number(raw?.to);
    if (!Number.isFinite(from) || !Number.isFinite(to)) return null;

    const band: GuidanceBand = {
        label: stripLinks(raw?.label).slice(0, 40),
        from: Math.max(0, from),
        to: Math.max(0, to),
        whatYouGet: stripLinks(raw?.what_you_get).slice(0, 300),
        lookFor: stripLinks(raw?.look_for).slice(0, 300),
        compromise: stripLinks(raw?.compromise).slice(0, 300),
    };
    // A band with no prose is a rendering artefact, not guidance.
    return band.whatYouGet ? band : null;
}

/**
 * Fetch price-band guidance. Returns null on ANY failure.
 *
 * Additive UI: a network error, a quota 429, or a malformed response must
 * degrade to "no suggestion available" and never throw into the wishlist
 * screen — the reality check above it is the part that matters, and it must
 * still render.
 */
export async function getWishlistGuidance(
    p: WishlistGuidanceParams,
): Promise<WishlistGuidance | null> {
    let raw: unknown;
    try {
        raw = await invokeGeminiProxy('wishlist_guidance', {
            itemName: p.itemName,
            itemNote: p.itemNote ?? '',
            askingPrice: p.askingPrice,
            realisticAmount: p.realisticAmount,
            currencyCode: p.currencyCode,
            targetDate: p.targetDate ?? '',
            region: p.region ?? '',
            language: p.language ?? 'en',
        });
    } catch {
        return null;
    }

    let parsed: {
        verdict?: unknown;
        bands?: unknown;
        avoid?: unknown;
        search_queries?: unknown;
    };
    try {
        parsed = JSON.parse(typeof raw === 'string' ? raw : JSON.stringify(raw));
    } catch {
        return null;
    }

    const bands = Array.isArray(parsed?.bands)
        ? parsed.bands.map(toBand).filter((b): b is GuidanceBand => b !== null).slice(0, 3)
        : [];

    // Four is plenty: each one costs an upstream product call, and beyond the
    // first couple the model is padding rather than adding an angle.
    const searchQueries = Array.isArray(parsed?.search_queries)
        ? Array.from(
            new Set(
                parsed.search_queries
                    .map(toSearchQuery)
                    .filter((q): q is string => q !== null),
            ),
        ).slice(0, 4)
        : [];

    const verdict = stripLinks(parsed?.verdict).slice(0, 400);
    // Nothing usable came back — treat as no suggestion rather than rendering an
    // empty card that looks like a broken feature.
    //
    // Search queries count as usable on their own: they are what fetches the
    // real listings, which are the more valuable half of the answer. Returning
    // null just because the prose came back empty would throw away a perfectly
    // good product search.
    if (!verdict && bands.length === 0 && searchQueries.length === 0) return null;

    return {
        verdict,
        bands,
        avoid: stripLinks(parsed?.avoid).slice(0, 300),
        searchQueries,
    };
}
