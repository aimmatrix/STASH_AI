// recovered from production 2026-10-10, version 27 (edge function "ebay-product-search"; body below this header is the deployed source, unchanged)
// supabase/functions/_shared/ebayMarketplace.ts
//
// Which eBay marketplace (if any) can serve this user, and in what currency.
//
// Pure and dependency-free so jest can cover it directly (same pattern as
// _shared/runwayMath.ts and _shared/challengeEval.ts, both imported by tests).
//
// ── Why this can return null ─────────────────────────────────────────────────
//
// Stash ships in countries eBay does not run a marketplace in — Nigeria, the
// UAE, Oman, Turkey. For those users there is no honest way to show a price:
// quoting a GBP listing to someone whose whole app is in NGN is worse than
// showing nothing, because the number looks like it applies to them. So this
// returns null and the caller degrades to the category-guidance behaviour that
// shipped in Phase 3 (lib/wishlistGuidance.ts), which needs no marketplace.
//
// Never "fall back to EBAY_GB". That is the foreign-currency bug, not a
// fallback.

export interface EbayMarketplace {
    /** The X-EBAY-C-MARKETPLACE-ID header value. */
    id: string;
    /** The currency listings on this marketplace are denominated in. Results
     *  whose price is in any other currency are dropped by normalizeEbayItem. */
    currency: string;
}

/**
 * Currency → marketplace, for the single-currency cases.
 *
 * Keyed by currency rather than country because the user's *currency* is what
 * every price in this feature is compared against: the affordable band comes
 * out of lib/wishlistProjection.ts in the user's home currency, so a listing is
 * only comparable if it is priced in that same currency.
 */
const BY_CURRENCY: Readonly<Record<string, EbayMarketplace>> = {
    GBP: { id: 'EBAY_GB', currency: 'GBP' },
    USD: { id: 'EBAY_US', currency: 'USD' },
    CAD: { id: 'EBAY_CA', currency: 'CAD' },
    AUD: { id: 'EBAY_AU', currency: 'AUD' },
    CHF: { id: 'EBAY_CH', currency: 'CHF' },
    PLN: { id: 'EBAY_PL', currency: 'PLN' },
};

/**
 * The euro is the one currency that does not identify a marketplace on its own
 * — eBay runs six of them in EUR. Region picks the right one so a French user
 * gets ebay.fr stock and French-language titles rather than ebay.de.
 */
const EUR_BY_REGION: Readonly<Record<string, EbayMarketplace>> = {
    DE: { id: 'EBAY_DE', currency: 'EUR' },
    FR: { id: 'EBAY_FR', currency: 'EUR' },
    IT: { id: 'EBAY_IT', currency: 'EUR' },
    ES: { id: 'EBAY_ES', currency: 'EUR' },
    NL: { id: 'EBAY_NL', currency: 'EUR' },
    IE: { id: 'EBAY_IE', currency: 'EUR' },
    AT: { id: 'EBAY_AT', currency: 'EUR' },
    BE: { id: 'EBAY_BE', currency: 'EUR' },
};

/**
 * Resolve the marketplace for a user, or null when eBay cannot serve them.
 *
 * `region` is only consulted for EUR (see EUR_BY_REGION). A EUR user whose
 * region we do not recognise resolves to null rather than to a guess: picking
 * ebay.de for an unknown European would show German-language listings and
 * German shipping costs as though they were local.
 */
export function resolveMarketplace(
    currencyCode: string | null | undefined,
    region?: string | null,
): EbayMarketplace | null {
    const currency = String(currencyCode ?? '').trim().toUpperCase();
    if (!currency) return null;

    if (currency === 'EUR') {
        const r = String(region ?? '').trim().toUpperCase();
        return EUR_BY_REGION[r] ?? null;
    }

    return BY_CURRENCY[currency] ?? null;
}

/** Every marketplace this feature can serve — exported for tests and logging. */
export const SUPPORTED_MARKETPLACES: readonly string[] = [
    ...Object.values(BY_CURRENCY).map((m) => m.id),
    ...Object.values(EUR_BY_REGION).map((m) => m.id),
];
