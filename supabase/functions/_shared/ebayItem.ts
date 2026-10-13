// recovered from production 2026-10-10, version 27 (edge function "ebay-product-search"; body below this header is the deployed source, unchanged)
// supabase/functions/_shared/ebayItem.ts
//
// The eBay → Stash product mapping, and the guarantee that nothing else can
// get through it.
//
// ── Why this module is an allowlist, not a transform ─────────────────────────
//
// Phase 3 shipped lib/wishlistSanitize.ts, which STRIPS fabricated links out of
// model prose. That is the right tool there, because the prose is legitimately
// model-authored and only the links are not.
//
// Here the requirement is stronger and the tool is different. A product card
// shows a price and a buy link, and BOTH must originate from an eBay API
// response — never from Gemini, which in this feature only ever produces search
// queries. Stripping is the wrong shape for that: it asks "does this look bad?"
// when the question is "did this come from eBay?".
//
// So this reads a fixed set of eBay response fields by name and constructs a
// fresh object. A field the mapper does not name cannot appear in the output no
// matter what is in the input — a `url`, `price`, or `affiliateUrl` key
// injected anywhere upstream is not stripped, it is simply never read. On top
// of that, three independent checks reject the ITEM outright (rather than
// cleaning it):
//
//   1. the buy link must be on a real eBay domain,
//   2. the price must be a finite number in the marketplace's own currency,
//   3. the price must sit inside the requested band.
//
// Any of those failing drops the item. Dropping is always safe here: showing
// four honest results instead of five costs nothing, whereas showing one
// invented result is the exact failure this whole architecture exists to
// prevent.

/**
 * A product as the app is allowed to render it. Every field is copied from a
 * named eBay response field by `normalizeEbayItem`.
 *
 * Note what is absent: there is no free-text field a model could populate, and
 * no second URL or price. The render path (components/WishlistProducts.tsx)
 * accepts this type and nothing else, so "display a model-generated URL" is not
 * an available operation rather than a discouraged one.
 */
export interface EbayProduct {
    /** eBay's own item id — used as the React key and for dedupe. */
    itemId: string;
    /** item_summary.title, verbatim. */
    title: string;
    /** item_summary.price.value, as a number. */
    priceValue: number;
    /** item_summary.price.currency. Always equals the marketplace currency —
     *  an item priced in anything else is rejected, not converted. */
    priceCurrency: string;
    /** item_summary.image.imageUrl, or null. Must be an eBay-hosted image. */
    imageUrl: string | null;
    /** item_summary.itemAffiliateWebUrl when the EPN campaign id is configured,
     *  else itemWebUrl. Always an ebay.* URL — see isEbayUrl. */
    buyUrl: string;
    /** True when buyUrl carries EPN attribution. Surfaced so the UI can render
     *  the affiliate disclosure only when it is actually warranted. */
    affiliate: boolean;
    /** item_summary.condition ("New", "Used"), or null. */
    condition: string | null;
}

/**
 * Hosts we accept a buy link on.
 *
 * eBay returns links on country domains (ebay.co.uk, ebay.de) and on the
 * affiliate redirector (rover.ebay.com, ebay.us for shortened EPN links). The
 * check is on the HOST — a substring match would accept
 * "https://evil.example.com/?q=ebay.co.uk".
 */
function isEbayUrl(value: unknown): value is string {
    if (typeof value !== 'string' || value.length === 0) return false;
    let host: string;
    try {
        const parsed = new URL(value);
        // http would downgrade the link; eBay serves everything over TLS.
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

export interface NormalizeOptions {
    /** The marketplace's currency. A listing in any other currency is dropped
     *  rather than converted — an FX rate we invented would be a made-up price
     *  wearing a real one's clothes. */
    marketplaceCurrency: string;
    /** Inclusive band edges, in marketplaceCurrency. */
    minPrice: number;
    maxPrice: number;
}

/** Read a nested string without trusting any intermediate node's type. */
function str(value: unknown): string | null {
    return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/**
 * Map ONE eBay item_summary into an EbayProduct, or null to drop it.
 *
 * Returning null (rather than a partial card) is deliberate: every rejection
 * path here is a case where we cannot stand behind the price or the link.
 */
export function normalizeEbayItem(raw: unknown, opts: NormalizeOptions): EbayProduct | null {
    if (!raw || typeof raw !== 'object') return null;
    const item = raw as Record<string, unknown>;

    const itemId = str(item.itemId);
    const title = str(item.title);
    if (!itemId || !title) return null;

    // ── Price: must be eBay's, in the marketplace's currency, inside the band ──
    const priceNode = item.price;
    if (!priceNode || typeof priceNode !== 'object') return null;
    const price = priceNode as Record<string, unknown>;

    // eBay sends value as a decimal STRING ("249.99"). Number() on a non-numeric
    // string yields NaN, which the isFinite check below rejects.
    const priceValue = Number(price.value);
    const priceCurrency = str(price.currency);
    if (!Number.isFinite(priceValue) || priceValue <= 0) return null;
    if (!priceCurrency || priceCurrency.toUpperCase() !== opts.marketplaceCurrency.toUpperCase()) {
        return null;
    }
    // Band check. The Browse API filter should already have done this; repeating
    // it locally means a filter we got wrong shows fewer results rather than
    // results the user cannot afford — which is the whole point of the feature.
    if (priceValue < opts.minPrice || priceValue > opts.maxPrice) return null;

    // ── Link: affiliate form preferred, and it must be a real eBay URL ────────
    const affiliateUrl = item.itemAffiliateWebUrl;
    const plainUrl = item.itemWebUrl;
    const affiliate = isEbayUrl(affiliateUrl);
    const buyUrl = affiliate ? (affiliateUrl as string) : (isEbayUrl(plainUrl) ? (plainUrl as string) : null);
    if (!buyUrl) return null;

    const imageNode = item.image;
    const rawImage = imageNode && typeof imageNode === 'object'
        ? (imageNode as Record<string, unknown>).imageUrl
        : null;

    return {
        itemId,
        title: title.slice(0, 160),
        priceValue,
        priceCurrency: priceCurrency.toUpperCase(),
        imageUrl: isEbayUrl(rawImage) ? (rawImage as string) : null,
        buyUrl,
        affiliate,
        condition: str(item.condition),
    };
}

/**
 * Map a full Browse API response.
 *
 * `limit` caps what we render; deduping by itemId first stops a seller who has
 * listed the same watch eight times from filling the whole list.
 */
export function normalizeEbayItems(
    itemSummaries: unknown,
    opts: NormalizeOptions & { limit: number },
): EbayProduct[] {
    if (!Array.isArray(itemSummaries)) return [];

    const seen = new Set<string>();
    const out: EbayProduct[] = [];
    for (const raw of itemSummaries) {
        const product = normalizeEbayItem(raw, opts);
        if (!product || seen.has(product.itemId)) continue;
        seen.add(product.itemId);
        out.push(product);
        if (out.length >= opts.limit) break;
    }
    // Cheapest first: the user is here because money is the constraint.
    return out.sort((a, b) => a.priceValue - b.priceValue);
}
