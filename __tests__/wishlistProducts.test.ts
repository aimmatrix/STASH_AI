/**
 * The "no fabricated product" guarantee.
 *
 * This codebase has been burned repeatedly by models emitting confident,
 * invented URLs — Gemini's googleSearch tool hands the model no real hrefs, so
 * every link it types is made up (see lib/wishlistSanitize.ts and the
 * env_grounded_gemini_urls_are_hallucinated note). Phase 3 solved that for
 * PROSE by stripping links. Products need a stronger rule, because a product
 * card's whole content is a price and a buy link.
 *
 * The rule: every price and every link rendered comes from a named eBay API
 * response field. These tests assert that the render path is structurally
 * incapable of doing otherwise — a model-shaped object is not cleaned up and
 * partially shown, it is rejected outright.
 *
 * Both halves are covered: the edge function's mapper and the client's render
 * guard. They are separate modules by design (the client one must survive a
 * deployed server that has drifted), so a regression in either is caught here.
 */

import {
    isEbayUrl,
    toRenderableProduct,
    toRenderableProducts,
} from '../lib/wishlistProductGuard';
import { toSearchQuery } from '../lib/wishlistSanitize';
import {
    normalizeEbayItem,
    normalizeEbayItems,
} from '../supabase/functions/_shared/ebayItem';
import {
    resolveMarketplace,
    SUPPORTED_MARKETPLACES,
} from '../supabase/functions/_shared/ebayMarketplace';
import { EbaySearchCache } from '../supabase/functions/_shared/ebaySearchCache';

const BAND = { minPrice: 100, maxPrice: 500, currency: 'GBP' };

/** A well-formed product exactly as the edge function emits it. */
function validProduct(overrides: Record<string, unknown> = {}) {
    return {
        itemId: 'v1|1234567890|0',
        title: 'Seiko 5 Automatic 40mm',
        priceValue: 189.99,
        priceCurrency: 'GBP',
        imageUrl: 'https://i.ebayimg.com/images/g/abc/s-l500.jpg',
        buyUrl: 'https://www.ebay.co.uk/itm/1234567890',
        affiliate: true,
        condition: 'Used',
        ...overrides,
    };
}

/** A raw eBay item_summary as the Browse API returns it. */
function validSummary(overrides: Record<string, unknown> = {}) {
    return {
        itemId: 'v1|1234567890|0',
        title: 'Seiko 5 Automatic 40mm',
        price: { value: '189.99', currency: 'GBP' },
        image: { imageUrl: 'https://i.ebayimg.com/images/g/abc/s-l500.jpg' },
        itemAffiliateWebUrl: 'https://www.ebay.co.uk/itm/1234567890?mkcid=1&campid=5338',
        itemWebUrl: 'https://www.ebay.co.uk/itm/1234567890',
        condition: 'Used',
        ...overrides,
    };
}

describe('render path rejects model-supplied fields', () => {
    it('ignores a model-supplied `url` field entirely', () => {
        // The exact shape lib/productSuggestions.ts's ProductPick has: a model
        // object with `url` and `estPrice`. None of those names are read.
        const modelPick = {
            name: 'Omega Seamaster 300M',
            estPrice: 450,
            retailer: 'Chrono24',
            whyItFits: 'Within your budget!',
            url: 'https://www.chrono24.com/omega/seamaster-300m.htm',
        };

        expect(toRenderableProduct(modelPick, BAND)).toBeNull();
    });

    it('drops a product whose buyUrl was replaced with a fabricated link', () => {
        const tampered = validProduct({ buyUrl: 'https://www.chrono24.com/listing/999' });
        expect(toRenderableProduct(tampered, BAND)).toBeNull();
    });

    it('does not fall back to a model `url` when the real buyUrl is missing', () => {
        const noBuyUrl = validProduct({ buyUrl: undefined, url: 'https://www.ebay.co.uk/itm/1' });
        // `url` is an eBay-shaped URL here, so this fails only if the mapper
        // reads named fields rather than hunting for something usable.
        expect(toRenderableProduct(noBuyUrl, BAND)).toBeNull();
    });

    it('ignores model price fields and reads only the mapped one', () => {
        const priceless = validProduct({ priceValue: undefined, price: 250, estPrice: 250 });
        expect(toRenderableProduct(priceless, BAND)).toBeNull();
    });

    it('rejects a look-alike host that merely contains "ebay"', () => {
        expect(isEbayUrl('https://evil.example.com/?q=ebay.co.uk')).toBe(false);
        expect(isEbayUrl('https://ebay.co.uk.phishing.ru/itm/1')).toBe(false);
        expect(isEbayUrl('https://notebay.com/itm/1')).toBe(false);
    });

    it('accepts genuine eBay hosts, and only over https', () => {
        expect(isEbayUrl('https://www.ebay.co.uk/itm/1')).toBe(true);
        expect(isEbayUrl('https://www.ebay.de/itm/1')).toBe(true);
        expect(isEbayUrl('https://ebay.us/abc123')).toBe(true);
        expect(isEbayUrl('https://i.ebayimg.com/images/g/a/s-l500.jpg')).toBe(true);
        expect(isEbayUrl('http://www.ebay.co.uk/itm/1')).toBe(false);
    });

    it('keeps a genuine product intact', () => {
        const product = toRenderableProduct(validProduct(), BAND);
        expect(product).not.toBeNull();
        expect(product!.priceValue).toBe(189.99);
        expect(product!.buyUrl).toBe('https://www.ebay.co.uk/itm/1234567890');
        expect(product!.affiliate).toBe(true);
    });

    it('drops fabricated entries while keeping real ones in the same list', () => {
        const mixed = [
            validProduct(),
            { name: 'Rolex Submariner', estPrice: 300, url: 'https://chrono24.com/x' },
            validProduct({ itemId: 'v1|2|0', priceValue: 210, buyUrl: 'https://www.ebay.co.uk/itm/2' }),
        ];
        const out = toRenderableProducts(mixed, BAND);
        expect(out).toHaveLength(2);
        expect(out.every((p) => p.buyUrl.includes('ebay.co.uk'))).toBe(true);
    });

    it('deduplicates by itemId', () => {
        const dupes = [validProduct(), validProduct(), validProduct()];
        expect(toRenderableProducts(dupes, BAND)).toHaveLength(1);
    });

    it('returns an empty list for a non-array payload', () => {
        expect(toRenderableProducts(null, BAND)).toEqual([]);
        expect(toRenderableProducts({ products: [] }, BAND)).toEqual([]);
    });
});

describe('band and currency are enforced, never widened', () => {
    it('drops a product priced above the realistic ceiling', () => {
        expect(toRenderableProduct(validProduct({ priceValue: 500.01 }), BAND)).toBeNull();
    });

    it('drops a product priced below the floor', () => {
        expect(toRenderableProduct(validProduct({ priceValue: 99.99 }), BAND)).toBeNull();
    });

    it('keeps the exact band edges', () => {
        expect(toRenderableProduct(validProduct({ priceValue: 100 }), BAND)).not.toBeNull();
        expect(toRenderableProduct(validProduct({ priceValue: 500 }), BAND)).not.toBeNull();
    });

    it('drops a foreign-currency listing rather than converting it', () => {
        const eur = validProduct({ priceCurrency: 'EUR' });
        expect(toRenderableProduct(eur, BAND)).toBeNull();
    });
});

describe('edge function mapper (supabase/functions/_shared/ebayItem)', () => {
    const opts = { marketplaceCurrency: 'GBP', minPrice: 100, maxPrice: 500 };

    it('maps a real item_summary and prefers the affiliate link', () => {
        const mapped = normalizeEbayItem(validSummary(), opts);
        expect(mapped).not.toBeNull();
        expect(mapped!.buyUrl).toContain('campid=5338');
        expect(mapped!.affiliate).toBe(true);
        // eBay sends price.value as a decimal STRING.
        expect(mapped!.priceValue).toBe(189.99);
    });

    it('falls back to itemWebUrl and reports affiliate:false', () => {
        const mapped = normalizeEbayItem(validSummary({ itemAffiliateWebUrl: undefined }), opts);
        expect(mapped!.affiliate).toBe(false);
        expect(mapped!.buyUrl).toBe('https://www.ebay.co.uk/itm/1234567890');
    });

    it('drops an item whose price is not parseable as a number', () => {
        expect(normalizeEbayItem(validSummary({ price: { value: 'Call for price', currency: 'GBP' } }), opts))
            .toBeNull();
    });

    it('drops an item priced in another currency', () => {
        expect(normalizeEbayItem(validSummary({ price: { value: '189.99', currency: 'USD' } }), opts))
            .toBeNull();
    });

    it('sorts cheapest first and honours the limit', () => {
        const summaries = [
            validSummary({ itemId: 'a', price: { value: '400.00', currency: 'GBP' } }),
            validSummary({ itemId: 'b', price: { value: '150.00', currency: 'GBP' } }),
            validSummary({ itemId: 'c', price: { value: '275.00', currency: 'GBP' } }),
        ];
        const out = normalizeEbayItems(summaries, { ...opts, limit: 2 });
        expect(out).toHaveLength(2);
        expect(out[0].priceValue).toBeLessThan(out[1].priceValue);
    });

    it('nulls a non-eBay image rather than rendering a hotlinked one', () => {
        const mapped = normalizeEbayItem(
            validSummary({ image: { imageUrl: 'https://cdn.example.com/watch.jpg' } }),
            opts,
        );
        expect(mapped!.imageUrl).toBeNull();
    });
});

describe('search queries are the only thing the model contributes', () => {
    it('keeps a clean product search', () => {
        expect(toSearchQuery('Seiko 5 automatic watch')).toBe('seiko 5 automatic watch');
    });

    it('strips a price the model put in the query', () => {
        // The band comes from the user's own projection and is applied by the
        // API filter. A price in the query would be the model asserting one.
        expect(toSearchQuery('seiko watch under £200')).toBe('seiko watch');
        expect(toSearchQuery('watch $1,499.99')).toBe('watch');
        expect(toSearchQuery('phone around 300 GBP')).toBe('phone');
    });

    it('strips a site name or URL from the query', () => {
        expect(toSearchQuery('seiko watch ebay.co.uk')).toBe('seiko watch');
        expect(toSearchQuery('check https://chrono24.com for omega')).toBe('check for omega');
    });

    it('drops search operators and punctuation', () => {
        expect(toSearchQuery('"seiko 5" -refurb site:ebay.co.uk')).toBe('seiko 5 refurb');
    });

    it('truncates a sentence to a searchable length', () => {
        const long = toSearchQuery(
            'You should look for a really good quality automatic dive watch from a Japanese brand',
        );
        expect(long!.split(' ')).toHaveLength(6);
    });

    it('returns null when nothing usable survives', () => {
        expect(toSearchQuery('')).toBeNull();
        expect(toSearchQuery('£200')).toBeNull();
        expect(toSearchQuery('https://example.com')).toBeNull();
        expect(toSearchQuery(null)).toBeNull();
        expect(toSearchQuery(42)).toBeNull();
    });
});

describe('search cache never reports a band it did not check', () => {
    const T0 = 1_700_000_000_000;
    const KEY = EbaySearchCache.key('EBAY_GB', 'seiko watch', 250, 1250);

    function cache() {
        return new EbaySearchCache({ ttlMs: 10 * 60 * 1000, maxEntries: 3 });
    }

    /** Products priced ascending, as normalizeEbayItems returns them. */
    function priced(...values: number[]) {
        return values.map((priceValue, i) => ({
            itemId: `id-${i}`,
            title: 'Seiko',
            priceValue,
            priceCurrency: 'GBP',
            imageUrl: null,
            buyUrl: 'https://www.ebay.co.uk/itm/1',
            affiliate: true,
            condition: null,
        }));
    }

    it('serves any sub-band from a complete result', () => {
        const c = cache();
        c.write(KEY, priced(300, 400), { complete: true, bucketHi: 1250, now: T0 });
        // Complete means we hold the whole bucket, so a high sub-band is a
        // genuine empty rather than an unchecked one.
        expect(c.read(KEY, 1250, T0)).toHaveLength(2);
        expect(c.read(KEY, 500, T0)).toHaveLength(2);
    });

    it('refuses a sub-band above what a truncated page actually saw', () => {
        const c = cache();
        // A full page came back and the cheapest 50 were all under £500. We know
        // nothing about £500–£1250 — reusing this entry there would tell the
        // user their range is empty when we never looked.
        c.write(KEY, priced(260, 310, 480), { complete: false, bucketHi: 1250, now: T0 });

        expect(c.read(KEY, 1250, T0)).toBeNull();
        expect(c.read(KEY, 481, T0)).toBeNull();
        // At or below the observed ceiling the entry is a genuine superset.
        expect(c.read(KEY, 480, T0)).toHaveLength(3);
        expect(c.read(KEY, 400, T0)).toHaveLength(3);
    });

    it('never serves a truncated empty result', () => {
        const c = cache();
        c.write(KEY, [], { complete: false, bucketHi: 1250, now: T0 });
        expect(c.read(KEY, 100, T0)).toBeNull();
    });

    it('serves a complete empty result — that is a real answer', () => {
        const c = cache();
        c.write(KEY, [], { complete: true, bucketHi: 1250, now: T0 });
        expect(c.read(KEY, 1250, T0)).toEqual([]);
    });

    it('expires entries after the TTL so prices are never shown stale', () => {
        const c = cache();
        c.write(KEY, priced(300), { complete: true, bucketHi: 1250, now: T0 });
        expect(c.read(KEY, 1250, T0 + 9 * 60 * 1000)).toHaveLength(1);
        expect(c.read(KEY, 1250, T0 + 11 * 60 * 1000)).toBeNull();
    });

    it('evicts the oldest entry past maxEntries', () => {
        const c = cache();
        for (let i = 0; i < 5; i++) {
            c.write(`k${i}`, priced(300), { complete: true, bucketHi: 1250, now: T0 });
        }
        expect(c.size).toBe(3);
        expect(c.read('k0', 1250, T0)).toBeNull();
        expect(c.read('k4', 1250, T0)).toHaveLength(1);
    });

    it('buckets bands outward so near-identical projections share a key', () => {
        // Two users whose realistic figures differ by a few pounds must land on
        // one key, or the cache never hits and every search costs a call.
        expect(EbaySearchCache.bucket(120, 287)).toEqual({ lo: 100, hi: 300 });
        expect(EbaySearchCache.bucket(122, 291)).toEqual({ lo: 100, hi: 300 });
        // And the bucket always contains the requested band.
        const { lo, hi } = EbaySearchCache.bucket(122, 291);
        expect(lo).toBeLessThanOrEqual(122);
        expect(hi).toBeGreaterThanOrEqual(291);
    });

    it('normalizes query casing and spacing into the key', () => {
        expect(EbaySearchCache.key('EBAY_GB', '  Seiko   Watch ', 100, 300))
            .toBe(EbaySearchCache.key('EBAY_GB', 'seiko watch', 100, 300));
    });
});

describe('marketplace resolution', () => {
    it('maps single-currency markets', () => {
        expect(resolveMarketplace('GBP')).toEqual({ id: 'EBAY_GB', currency: 'GBP' });
        expect(resolveMarketplace('USD')).toEqual({ id: 'EBAY_US', currency: 'USD' });
        expect(resolveMarketplace('gbp')).toEqual({ id: 'EBAY_GB', currency: 'GBP' });
    });

    it('uses region to disambiguate the euro markets', () => {
        expect(resolveMarketplace('EUR', 'DE')!.id).toBe('EBAY_DE');
        expect(resolveMarketplace('EUR', 'fr')!.id).toBe('EBAY_FR');
        expect(resolveMarketplace('EUR', 'IE')!.id).toBe('EBAY_IE');
    });

    it('returns null for a euro user whose region we cannot place', () => {
        // Guessing ebay.de here would show German listings and German shipping
        // to, say, a Finnish user as though they were local.
        expect(resolveMarketplace('EUR', 'FI')).toBeNull();
        expect(resolveMarketplace('EUR', null)).toBeNull();
    });

    it('returns null for currencies eBay runs no marketplace in', () => {
        // Stash ships in these; eBay does not. The caller degrades to the
        // Phase 3 category guidance rather than quoting GBP at them.
        for (const currency of ['NGN', 'AED', 'OMR', 'TRY']) {
            expect(resolveMarketplace(currency)).toBeNull();
        }
    });

    it('returns null rather than throwing on junk input', () => {
        expect(resolveMarketplace(null)).toBeNull();
        expect(resolveMarketplace('')).toBeNull();
        expect(resolveMarketplace(undefined, 'DE')).toBeNull();
    });

    it('never lists a marketplace twice', () => {
        expect(new Set(SUPPORTED_MARKETPLACES).size).toBe(SUPPORTED_MARKETPLACES.length);
    });
});
