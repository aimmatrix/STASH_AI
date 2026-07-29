// lib/wishlistProductGuard.ts
//
// The client half of the "no fabricated product" guarantee.
//
// Dependency-free on purpose, for the same reason lib/wishlistSanitize.ts is:
// this is the single most important rule in the feature to have under test, so
// it must be testable without dragging expo-modules-core into the module graph
// (see that file's header and the documented jest crash).
//
// ── Why the server check is not enough ───────────────────────────────────────
//
// supabase/functions/_shared/ebayItem.ts already builds every product out of
// named eBay fields, so a model-authored URL or price cannot reach a response
// body from there. This module exists because the requirement is about the
// RENDER path, and the render path is here — it must be structurally incapable
// of displaying a model-supplied URL or price regardless of what any upstream
// (a changed edge function, a stale deployed version, a future caller that
// hands the component a Gemini object by mistake) puts in front of it.
//
// So this re-derives the product from scratch by reading named fields, exactly
// as the server does. `toRenderableProducts` is the ONLY way to construct the
// type the product list renders, which makes "render a model-generated URL" an
// operation that does not exist rather than one we remember not to perform.

/**
 * A product the UI may render. Structurally identical to the edge function's
 * EbayProduct — deliberately, so drift between the two shows up as a type
 * error at the call site rather than as a missing field at runtime.
 *
 * There is no field here a language model could populate: no description, no
 * "why it fits", no secondary link. Prose belongs to the Phase 3 guidance card
 * (lib/wishlistGuidance.ts), which is separately sanitised and never carries a
 * price or a link.
 */
export interface RenderableProduct {
    itemId: string;
    title: string;
    priceValue: number;
    priceCurrency: string;
    imageUrl: string | null;
    buyUrl: string;
    affiliate: boolean;
    condition: string | null;
}

/**
 * Accept a URL only if it is on a real eBay host, over TLS.
 *
 * Host comparison, never substring: "https://evil.example.com/?ebay.co.uk"
 * contains the string but is not eBay. This is the check that makes a
 * fabricated link unrenderable — a model that emits `https://chrono24.com/...`
 * fails it and the whole item is dropped.
 */
export function isEbayUrl(value: unknown): value is string {
    if (typeof value !== 'string' || value.length === 0) return false;
    let host: string;
    try {
        const parsed = new URL(value);
        if (parsed.protocol !== 'https:') return false;
        host = parsed.hostname.toLowerCase();
    } catch {
        return false;
    }
    return (
        host === 'ebay.us'
        || host === 'ebay.com'
        || /(^|\.)ebay\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host)
        || /(^|\.)ebayimg\.com$/.test(host)
        || /(^|\.)ebaystatic\.com$/.test(host)
    );
}

function str(value: unknown): string | null {
    return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

export interface GuardBand {
    minPrice: number;
    maxPrice: number;
    /** The marketplace currency the server reported. A product priced in
     *  anything else is dropped rather than converted. */
    currency: string;
}

/**
 * Rebuild ONE product from an untrusted object, or null to drop it.
 *
 * Every `return null` below is a case where we cannot stand behind what would
 * be shown. Dropping an item is always the safe outcome: a shorter honest list
 * costs nothing, one invented listing costs the user money.
 */
export function toRenderableProduct(raw: unknown, band: GuardBand): RenderableProduct | null {
    if (!raw || typeof raw !== 'object') return null;
    const item = raw as Record<string, unknown>;

    const itemId = str(item.itemId);
    const title = str(item.title);
    if (!itemId || !title) return null;

    // Price must be a real number, in the marketplace's currency, in band.
    // Note this reads `priceValue`/`priceCurrency` — the server's mapped names.
    // A Gemini object carrying `price`, `estPrice` or `cost` has no field here
    // that this function reads, so it yields null on the very first check.
    const priceValue = Number(item.priceValue);
    const priceCurrency = str(item.priceCurrency);
    if (!Number.isFinite(priceValue) || priceValue <= 0) return null;
    if (!priceCurrency || priceCurrency.toUpperCase() !== band.currency.toUpperCase()) return null;
    if (priceValue < band.minPrice || priceValue > band.maxPrice) return null;

    // The link must be eBay's. `url`, `link` and `href` are not read at all.
    if (!isEbayUrl(item.buyUrl)) return null;

    return {
        itemId,
        title: title.slice(0, 160),
        priceValue,
        priceCurrency: priceCurrency.toUpperCase(),
        imageUrl: isEbayUrl(item.imageUrl) ? (item.imageUrl as string) : null,
        buyUrl: item.buyUrl as string,
        affiliate: item.affiliate === true,
        condition: str(item.condition),
    };
}

/** Rebuild a list, dropping everything that fails the guard. */
export function toRenderableProducts(raw: unknown, band: GuardBand): RenderableProduct[] {
    if (!Array.isArray(raw)) return [];
    const out: RenderableProduct[] = [];
    const seen = new Set<string>();
    for (const entry of raw) {
        const product = toRenderableProduct(entry, band);
        if (!product || seen.has(product.itemId)) continue;
        seen.add(product.itemId);
        out.push(product);
    }
    return out;
}
