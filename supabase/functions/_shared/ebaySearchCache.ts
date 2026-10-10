// recovered from production 2026-10-10, version 27 (edge function "ebay-product-search"; body below this header is the deployed source, unchanged)
// supabase/functions/_shared/ebaySearchCache.ts
//
// The per-query result cache, extracted from the ebay-product-search handler so
// its coverage rule can be unit-tested. Pure apart from an injected clock.
//
// ── Why a cache entry cannot always serve a sub-band ─────────────────────────
//
// Entries are keyed by a price BUCKET (a band rounded outward) so that users
// with near-identical projections share one upstream call — without that, every
// user's band is unique to the penny and the cache never hits.
//
// But eBay is asked for one page, cheapest-first. If a full page comes back, the
// entry holds only the cheapest slice of the bucket. Reusing it as though it
// covered the whole bucket produces a FALSE EMPTY: a £250–£1250 bucket whose 50
// cheapest hits are all under £500 would tell a user whose band is £500–£1250
// that nothing exists in their range, when we simply never looked there.
//
// That is the worst failure this feature can have — the empty state is the one
// the product promises is honest. So an entry records whether it is `complete`
// (a short page, so the whole bucket is held) and, if not, the highest price it
// actually observed. It may only serve requests that end at or below that.

import type { EbayProduct } from './ebayItem.ts';

export interface CacheEntry {
    at: number;
    products: EbayProduct[];
    /** A short page came back, so this holds everything in the bucket. */
    complete: boolean;
    /** The most expensive price this entry can vouch for. */
    coveredUpTo: number;
}

export interface EbaySearchCacheOptions {
    ttlMs: number;
    maxEntries: number;
}

export class EbaySearchCache {
    private readonly entries = new Map<string, CacheEntry>();

    constructor(private readonly opts: EbaySearchCacheOptions) {}

    /** Bucket key: marketplace + normalized query + rounded band. */
    static key(marketplace: string, query: string, lo: number, hi: number): string {
        return `${marketplace}|${query.toLowerCase().replace(/\s+/g, ' ').trim()}|${lo}-${hi}`;
    }

    /**
     * Round a band outward to a coarse bucket so near-identical bands share an
     * entry. Outward (floor the min, ceil the max) so the fetched set is always
     * a superset of what any user in the bucket needs; the exact per-user band
     * is re-applied by the caller. Bucketing widens the FETCH, never the answer.
     */
    static bucket(min: number, max: number): { lo: number; hi: number } {
        const step = max <= 100 ? 10 : max <= 1000 ? 50 : 250;
        return {
            lo: Math.max(0, Math.floor(min / step) * step),
            hi: Math.ceil(max / step) * step,
        };
    }

    /**
     * Products for this key, or null to go upstream.
     *
     * `requestedMax` is required — an entry may serve one user's band and not
     * another's from the same bucket. See the header.
     */
    read(key: string, requestedMax: number, now: number): EbayProduct[] | null {
        const hit = this.entries.get(key);
        if (!hit) return null;

        if (now - hit.at > this.opts.ttlMs) {
            this.entries.delete(key);
            return null;
        }
        if (!hit.complete && requestedMax > hit.coveredUpTo) return null;

        return hit.products;
    }

    /** When these prices were read, for the response's `fetchedAt`. */
    fetchedAt(key: string): number | null {
        return this.entries.get(key)?.at ?? null;
    }

    /**
     * `products` must be sorted ascending by price (normalizeEbayItems does
     * this) — the last element is what the entry can vouch for when truncated.
     */
    write(
        key: string,
        products: EbayProduct[],
        opts: { complete: boolean; bucketHi: number; now: number },
    ): void {
        // Cheapest possible eviction: drop the oldest inserted key. Map preserves
        // insertion order, and this cache is a latency/quota optimisation rather
        // than a correctness mechanism, so exact LRU is not worth the bookkeeping.
        if (this.entries.size >= this.opts.maxEntries) {
            const oldest = this.entries.keys().next().value;
            if (oldest !== undefined) this.entries.delete(oldest);
        }

        const coveredUpTo = opts.complete
            ? opts.bucketHi
            : (products.length > 0 ? products[products.length - 1].priceValue : 0);

        this.entries.set(key, { at: opts.now, products, complete: opts.complete, coveredUpTo });
    }

    /** Test/introspection helper. */
    get size(): number {
        return this.entries.size;
    }
}
