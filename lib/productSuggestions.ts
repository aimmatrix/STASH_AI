/**
 * lib/productSuggestions.ts — AI-powered product discovery + affiliate wiring.
 */

import { FEATURE_FLAGS } from '../constants/featureFlags';
import { countryByValue } from '../constants/Currencies';
import { invokeGeminiProxy } from './gemini_v2';
import { buildProductUrl, wrapAffiliate, AFFILIATE_DISCLOSURE } from './affiliate';

/**
 * How a pick sits against the user's discretionary pool.
 *  - 'comfortable': fits inside the pool they have until payday.
 *  - 'stretch':     real, relevant, and above that — shown with a label rather
 *                   than hidden, because "nothing found" is a worse answer than
 *                   "here is what this actually costs".
 */
export type ProductTier = 'comfortable' | 'stretch';

export interface ProductPick {
  name: string;
  estPrice: number;
  /** ISO code the price is quoted in (server echoes the requested currency). */
  currencyCode?: string;
  retailer: string;
  whyItFits: string;
  fitTag: 'green' | 'amber';
  tier: ProductTier;
  /** Where the card opens. Grounded source when we have one, else a search URL. */
  url: string;
  /** True when `url` came from a Google Search grounding chunk (a real listing). */
  grounded?: boolean;
  sponsored?: boolean;
}

export interface ProductDiscoveryParams {
  query: string;
  greenCeiling: number;
  amberCeiling: number;
  currencyCode: string;
  region?: string;
}

/**
 * Anything priced above (discretionary pool × this) is not a suggestion, it is
 * noise — a £900 pick against a £40 pool tells the user nothing. Everything
 * below it survives, tagged 'stretch'.
 */
const ABSURD_PRICE_MULTIPLE = 3;

/** Max picks rendered on the card. */
const MAX_PICKS = 4;

export interface ProductFetchResult {
  products: ProductPick[];
  /** True when the proxy call itself failed (network, 5xx, quota 429, bad JSON). */
  failed: boolean;
}

/**
 * Fetch AI-suggested products via the gemini-proxy product_discovery action.
 *
 * Price policy (rewritten 2026-08-08): the old code hard-dropped anything over
 * `amberCeiling × 1.05`. amberCeiling is daily-safe-to-spend × days-until-payday
 * — routinely smaller than a single real unit of whatever was asked about — so
 * the filter silently emptied the list and the affordability card rendered bare.
 * Now the pool only decides how a pick is LABELLED; only absurd outliers drop.
 */
export async function getAffiliateProducts(p: ProductDiscoveryParams): Promise<ProductFetchResult> {
  if (!FEATURE_FLAGS.productDiscovery) return { products: [], failed: false };

  // Suggestions are additive UI — any proxy failure (network, server, or the
  // free-tier daily quota 429) must degrade to "no suggestions", never throw
  // into the affordability flow. It is reported, though: `failed` is what lets
  // the card say so instead of rendering nothing at all.
  let raw: unknown;
  try {
    raw = await invokeGeminiProxy('product_discovery', {
      query: p.query,
      greenCeiling: p.greenCeiling,
      amberCeiling: p.amberCeiling,
      currencyCode: p.currencyCode,
      region: p.region ?? '',
    });
  } catch {
    return { products: [], failed: true };
  }

  let parsed: { products?: any[] };
  try {
    const src = typeof raw === 'string' ? raw : JSON.stringify(raw);
    parsed = JSON.parse(src);
  } catch {
    return { products: [], failed: true };
  }

  if (!Array.isArray(parsed?.products)) return { products: [], failed: true };

  // Resolve the user's Amazon marketplace from their stored country (region).
  const regionCode = countryByValue(p.region)?.code;

  // The discretionary pool until payday. greenCeiling is pool × comfortFactor,
  // so max() is just defensive against the two arriving in either order.
  const pool = Math.max(0, Number(p.amberCeiling) || 0, Number(p.greenCeiling) || 0);
  // A one-off purchase reasonably reaches the whole pool, not just the
  // day-to-day comfortable slice — that headroom is the point of the rewrite.
  const comfortableCeiling = pool;
  const absurdCeiling = pool > 0 ? pool * ABSURD_PRICE_MULTIPLE : Infinity;

  const results: ProductPick[] = [];
  for (const item of parsed.products) {
    const estPrice = Number(item?.est_price) || 0;
    // Only genuine outliers are dropped. With no budget signal at all
    // (absurdCeiling === Infinity) nothing is dropped.
    if (estPrice > absurdCeiling) continue;

    const name = String(item?.name ?? '');
    if (!name) continue;
    const retailer = String(item?.merchant ?? item?.retailer ?? '');
    const whyItFits = String(item?.why_it_fits ?? '');
    const currencyCode = String(item?.currency ?? p.currencyCode ?? '').toUpperCase() || undefined;

    // Tier by the pool. With no pool figure we make no claim — 'comfortable'
    // renders no badge, so an unknown budget stays silent rather than lying.
    const tier: ProductTier =
      comfortableCeiling > 0 && estPrice > comfortableCeiling ? 'stretch' : 'comfortable';
    const fitTag: 'green' | 'amber' = tier === 'comfortable' ? 'green' : 'amber';

    // Grounded links only. `link` is a groundingChunks[].web.uri the server
    // passed through; a model-typed URL never reaches us and must never be
    // trusted if it somehow does — hence the explicit http(s) check.
    const groundedLink = typeof item?.link === 'string' && /^https?:\/\//i.test(item.link)
      ? item.link
      : null;
    // Grounded URIs are vertex redirects; wrapping one in an affiliate
    // redirect would break the hop and monetize nothing, so only the
    // constructed search URLs get wrapped.
    const url = groundedLink ?? wrapAffiliate(buildProductUrl({ name, retailer, regionCode }));

    results.push({
      name,
      estPrice,
      currencyCode,
      retailer,
      whyItFits,
      fitTag,
      tier,
      url,
      grounded: !!groundedLink,
    });
    if (results.length >= MAX_PICKS) break;
  }

  // Comfortable picks first — a stretch option is context, not the lead.
  results.sort((a, b) => (a.tier === b.tier ? a.estPrice - b.estPrice : a.tier === 'comfortable' ? -1 : 1));

  return { products: results, failed: false };
}

/**
 * Fetch sponsored product slots (Thrad integration — keys not yet configured).
 * Only shown to free-tier users when sponsoredProducts flag is enabled.
 *
 * TODO Thrad keys — wire EXPO_PUBLIC_THRAD_KEY + EXPO_PUBLIC_THRAD_PLACEMENT
 * when the Thrad partnership goes live. This is an integration stub only.
 */
export async function getSponsoredProducts(
  p: ProductDiscoveryParams,
  opts: { isFreeTier: boolean },
): Promise<ProductPick[]> {
  if (!FEATURE_FLAGS.sponsoredProducts || !opts.isFreeTier) return [];

  // No Thrad keys yet — return empty. Post-filter must exclude financial products.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const _financialProductPattern = /loan|credit|bnpl|finance|klarna|clearpay/i;

  return [];
}

/**
 * Aggregate affiliate + sponsored products.
 * Never throws — but DOES report failure, so the card can say "couldn't fetch"
 * rather than silently collapsing its product section (the original bug).
 */
export async function getProductSuggestions(
  p: ProductDiscoveryParams,
  opts: { isFreeTier: boolean },
): Promise<{ products: ProductPick[]; sponsored: ProductPick[]; disclosure: string; failed: boolean }> {
  try {
    const [affiliate, sponsored] = await Promise.all([
      getAffiliateProducts(p),
      getSponsoredProducts(p, opts),
    ]);
    return {
      products: affiliate.products,
      sponsored,
      disclosure: AFFILIATE_DISCLOSURE,
      failed: affiliate.failed,
    };
  } catch {
    return { products: [], sponsored: [], disclosure: AFFILIATE_DISCLOSURE, failed: true };
  }
}
