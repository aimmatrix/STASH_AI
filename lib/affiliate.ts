/**
 * lib/affiliate.ts — Affiliate URL helpers for product discovery.
 *
 * Env vars (set in .env / EAS secrets):
 *   EXPO_PUBLIC_SKIMLINKS_ID   — Skimlinks publisher ID (enables skimlinks redirect)
 *   EXPO_PUBLIC_AMAZON_ASSOC_TAG — Amazon Associates tag (appended on amazon.* URLs)
 */

const SKIMLINKS_ID = process.env.EXPO_PUBLIC_SKIMLINKS_ID ?? '';
const AMAZON_TAG = process.env.EXPO_PUBLIC_AMAZON_ASSOC_TAG ?? '';

export const AFFILIATE_DISCLOSURE =
  'STASH may earn a small commission, at no extra cost to you.';

/**
 * Amazon marketplace domain by ISO region/country code (profiles.region_code).
 * Points Amazon-retailer picks at the user's local store so the Associates tag
 * can attach. Countries with no Amazon storefront fall back to the nearest one.
 * Note: Amazon tags are per-marketplace — a single tag only earns on its own
 * domain unless OneLink is configured. Skimlinks monetizes all of these anyway.
 */
const AMAZON_DOMAINS: Record<string, string> = {
  GB: 'co.uk',
  US: 'com',
  CA: 'ca',
  DE: 'de',
  FR: 'fr',
  IT: 'it',
  ES: 'es',
  NL: 'nl',
  IE: 'co.uk', // no consumer amazon.ie storefront — UK store serves Ireland
  AE: 'ae',
  TR: 'com.tr',
  NG: 'co.uk', // no local Amazon → nearest English-language marketplace
  OM: 'ae', // no local Amazon → nearest GCC marketplace
};

const DEFAULT_AMAZON_DOMAIN = 'co.uk';

function amazonDomainFor(regionCode?: string): string {
  if (!regionCode) return DEFAULT_AMAZON_DOMAIN;
  return AMAZON_DOMAINS[regionCode.toUpperCase()] ?? DEFAULT_AMAZON_DOMAIN;
}

/** True when a retailer string denotes Amazon. */
function isAmazonRetailer(retailer?: string): boolean {
  return !!retailer && /amazon/i.test(retailer);
}

/**
 * Build a product URL.
 * - If p.url is an http(s) URL, return it as-is.
 * - If the retailer is Amazon, build an Amazon marketplace search URL for the
 *   user's region so the Associates tag can attach (via wrapAffiliate).
 * - Otherwise construct a Google Shopping search URL from name + retailer
 *   (Skimlinks monetizes the eventual retailer click-through).
 */
export function buildProductUrl(p: {
  name: string;
  retailer?: string;
  url?: string;
  regionCode?: string;
}): string {
  if (p.url && /^https?:\/\//i.test(p.url)) {
    return p.url;
  }
  if (isAmazonRetailer(p.retailer)) {
    const domain = amazonDomainFor(p.regionCode);
    return `https://www.amazon.${domain}/s?k=${encodeURIComponent(p.name)}`;
  }
  const query = [p.name, p.retailer].filter(Boolean).join(' ');
  return `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(query)}`;
}

/**
 * Wrap a product URL with an affiliate redirect if configured.
 * Priority: direct Amazon tag on amazon.* links > Skimlinks for everything else
 * > plain URL. Amazon goes direct because Skimlinks generally can't monetize
 * Amazon — wrapping an Amazon URL in Skimlinks would forfeit the commission.
 */
export function wrapAffiliate(url: string): string {
  // Amazon Associates — append the direct tag on amazon.* domains (if not already
  // present). Do this BEFORE Skimlinks so the Amazon commission isn't lost.
  if (AMAZON_TAG && /amazon\./i.test(url)) {
    const parsed = new URL(url);
    if (!parsed.searchParams.has('tag')) {
      parsed.searchParams.set('tag', AMAZON_TAG);
      return parsed.toString();
    }
    return url;
  }
  // Everything else — Skimlinks wraps any retailer URL (incl. Google Shopping).
  if (SKIMLINKS_ID) {
    return `https://go.skimresources.com/?id=${encodeURIComponent(SKIMLINKS_ID)}&url=${encodeURIComponent(url)}`;
  }
  return url;
}

/**
 * Returns true if at least one affiliate programme is configured.
 */
export function affiliateConfigured(): boolean {
  return !!(SKIMLINKS_ID || AMAZON_TAG);
}
