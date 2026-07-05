/**
 * lib/productSuggestions.ts — AI-powered product discovery + affiliate wiring.
 */

import { FEATURE_FLAGS } from '../constants/featureFlags';
import { countryByValue } from '../constants/Currencies';
import { invokeGeminiProxy } from './gemini_v2';
import { buildProductUrl, wrapAffiliate, AFFILIATE_DISCLOSURE } from './affiliate';

export interface ProductPick {
  name: string;
  estPrice: number;
  retailer: string;
  whyItFits: string;
  fitTag: 'green' | 'amber';
  url: string;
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
 * Fetch AI-suggested affiliate products via the gemini-proxy product_discovery action.
 * Returns up to 4 products within amberCeiling × 1.05.
 */
export async function getAffiliateProducts(p: ProductDiscoveryParams): Promise<ProductPick[]> {
  if (!FEATURE_FLAGS.productDiscovery) return [];

  // Suggestions are additive UI — any proxy failure (network, server, or the
  // free-tier daily quota 429) must degrade to "no suggestions", never throw
  // into the affordability flow.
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
    return [];
  }

  let parsed: { products?: any[] };
  try {
    const src = typeof raw === 'string' ? raw : JSON.stringify(raw);
    parsed = JSON.parse(src);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed?.products)) return [];

  // Resolve the user's Amazon marketplace from their stored country (region).
  const regionCode = countryByValue(p.region)?.code;

  const results: ProductPick[] = [];
  for (const item of parsed.products) {
    const estPrice = Number(item?.est_price) || 0;
    // Safety: drop anything significantly over amber ceiling
    if (estPrice > p.amberCeiling * 1.05) continue;

    const name = String(item?.name ?? '');
    const retailer = String(item?.retailer ?? '');
    const whyItFits = String(item?.why_it_fits ?? '');
    const fitTag: 'green' | 'amber' = estPrice <= p.greenCeiling ? 'green' : 'amber';
    const url = wrapAffiliate(buildProductUrl({ name, retailer, regionCode }));

    results.push({ name, estPrice, retailer, whyItFits, fitTag, url });
    if (results.length >= 4) break;
  }

  return results;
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
 * Never throws — returns empties on any error.
 */
export async function getProductSuggestions(
  p: ProductDiscoveryParams,
  opts: { isFreeTier: boolean },
): Promise<{ products: ProductPick[]; sponsored: ProductPick[]; disclosure: string }> {
  try {
    const [products, sponsored] = await Promise.all([
      getAffiliateProducts(p),
      getSponsoredProducts(p, opts),
    ]);
    return { products, sponsored, disclosure: AFFILIATE_DISCLOSURE };
  } catch {
    return { products: [], sponsored: [], disclosure: AFFILIATE_DISCLOSURE };
  }
}
