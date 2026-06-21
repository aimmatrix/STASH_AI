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
 * Build a product URL.
 * - If p.url is an http(s) URL, return it as-is.
 * - Otherwise construct a Google Shopping search URL from name + retailer.
 */
export function buildProductUrl(p: { name: string; retailer?: string; url?: string }): string {
  if (p.url && /^https?:\/\//i.test(p.url)) {
    return p.url;
  }
  const query = [p.name, p.retailer].filter(Boolean).join(' ');
  return `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(query)}`;
}

/**
 * Wrap a product URL with an affiliate redirect if configured.
 * Priority: Skimlinks > Amazon Associates > plain URL
 */
export function wrapAffiliate(url: string): string {
  // Skimlinks — wraps any URL
  if (SKIMLINKS_ID) {
    return `https://go.skimresources.com/?id=${encodeURIComponent(SKIMLINKS_ID)}&url=${encodeURIComponent(url)}`;
  }
  // Amazon Associates — append tag only on amazon.* domains, only if not already present
  if (AMAZON_TAG && /amazon\./i.test(url)) {
    const parsed = new URL(url);
    if (!parsed.searchParams.has('tag')) {
      parsed.searchParams.set('tag', AMAZON_TAG);
      return parsed.toString();
    }
  }
  return url;
}

/**
 * Returns true if at least one affiliate programme is configured.
 */
export function affiliateConfigured(): boolean {
  return !!(SKIMLINKS_ID || AMAZON_TAG);
}
