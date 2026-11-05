import { FunctionsHttpError } from '@supabase/supabase-js';
import { SHOPPING_CLIENT_TIMEOUT_MS, classifyShoppingReply, getShoppingSuggestions, isSafeRetailerUrl, mapShoppingResponse, offerTargetUrl } from '../lib/productSuggestions';
import { OVERALL_DEADLINE_MS } from '../supabase/functions/_shared/shoppingPipeline';
import type { AffordabilityInput } from '../lib/affordability';
import type { ShoppingOfferV1, ShoppingRequestV1 } from '../supabase/functions/_shared/shoppingContract';

const mockInvokeAuthed = jest.fn();
const mockInvokeProxy = jest.fn();
let mockFlags = { productDiscovery: true, shoppingSearchV1: true };

jest.mock('../constants/featureFlags', () => ({
    get FEATURE_FLAGS() { return mockFlags; },
}));
jest.mock('../lib/functionAuth', () => ({
    invokeAuthedFunction: (...a: unknown[]) => mockInvokeAuthed(...a),
}));
jest.mock('../lib/gemini_v2', () => ({
    invokeGeminiProxy: (...a: unknown[]) => mockInvokeProxy(...a),
}));
jest.mock('../lib/affiliate', () => ({
    AFFILIATE_DISCLOSURE: 'DISCLOSURE',
    affiliateConfigured: () => true,
    wrapAffiliate: (u: string) => `https://go.example.com/?url=${encodeURIComponent(u)}`,
}));


const request = (over: Partial<ShoppingRequestV1> = {}): ShoppingRequestV1 => ({
    v: 1, intent: 'find', query: 'headphones', mustHaves: [], quantity: 1,
    priceMin: null, priceMax: { minor: 5000, inclusive: false },
    currency: 'GBP', country: 'GB', condition: 'new', budgetSource: 'stated', ...over,
});

const finances = (over: Partial<AffordabilityInput> = {}): AffordabilityInput => ({
    price: null, balance: 500, safeToSpendDaily: 10, daysUntilPayday: 10,
    committedBeforePayday: 0, currency: 'GBP', ...over,
});

let n = 0;
const offer = (over: Partial<ShoppingOfferV1> = {}): ShoppingOfferV1 => {
    n += 1;
    const itemPriceMinor = over.itemPriceMinor ?? 3000;
    const deliveryMinor = over.deliveryMinor === undefined ? 0 : over.deliveryMinor;
    return {
        id: `o${n}`, provider: 'parallel', url: `https://shop${n}.example.com/p/${n}`, merchant: `Shop ${n}`,
        title: `Headphones ${n}`, condition: 'new', quantity: 1, currency: 'GBP',
        itemPriceMinor, deliveryMinor, feesMinor: 0,
        totalMinor: deliveryMinor === null ? null : itemPriceMinor + deliveryMinor,
        totalComplete: deliveryMinor !== null, availability: 'in_stock', whyItFits: 'Wireless',
        evidence: { priceText: '£30', sourceObservedAt: null, retrievedAt: '2026-11-05T10:00:00Z' },
        verification: 'verified', affiliateUrl: null, ...over,
    };
};

const response = (over: Record<string, unknown> = {}) => ({
    v: 1, requestId: 'r', status: 'ok', request: request(), offers: [], unconfirmedDelivery: [],
    rejectedCounts: {}, elapsedMs: 10, ...over,
});

beforeEach(() => {
    jest.clearAllMocks();
    mockFlags = { productDiscovery: true, shoppingSearchV1: true };
    n = 0;
});

describe('mapShoppingResponse — the range is enforced on the client too', () => {
    it('"under £50": £50.00 and £50.01 never surface as a confirmed match', () => {
        const state = mapShoppingResponse(response({
            offers: [
                offer({ itemPriceMinor: 5001, deliveryMinor: 0 }),
                offer({ itemPriceMinor: 5000, deliveryMinor: 0 }),
                offer({ itemPriceMinor: 4999, deliveryMinor: 0 }),
            ],
        }), request(), finances());
        expect(state.offers.map((o) => o.itemPriceMinor)).toEqual([4999]);
        expect(state.unconfirmedDelivery).toEqual([]);
    });

    it('"up to £50" admits exactly £50.00', () => {
        const state = mapShoppingResponse(
            response({ offers: [offer({ itemPriceMinor: 5000, deliveryMinor: 0 })] }),
            request({ priceMax: { minor: 5000, inclusive: true } }), finances());
        expect(state.offers).toHaveLength(1);
    });

    it('£48 + £4 delivery is not a confirmed match and is not shown as "delivery unconfirmed" either', () => {
        const state = mapShoppingResponse(response({
            offers: [offer({ itemPriceMinor: 4800, deliveryMinor: 400 })],
            unconfirmedDelivery: [offer({ itemPriceMinor: 4800, deliveryMinor: 400 })],
        }), request(), finances());
        expect(state.offers).toEqual([]);
        expect(state.unconfirmedDelivery).toEqual([]);
        expect(state.status).toBe('empty');
    });

    it('£48 with delivery NOT confirmed is demoted to unconfirmedDelivery, never offers', () => {
        const state = mapShoppingResponse(response({
            offers: [offer({ itemPriceMinor: 4800, deliveryMinor: null, totalComplete: true })],
        }), request(), finances());
        expect(state.offers).toEqual([]);
        expect(state.unconfirmedDelivery).toHaveLength(1);
        expect(state.unconfirmedDelivery[0].totalComplete).toBe(false);
        expect(state.unconfirmedDelivery[0].impact.kind).not.toBe('safe');
    });

    it('£40 + £3.99 delivery with an incomplete total (fee unconfirmed) carries no safe/tight impact', () => {
        const state = mapShoppingResponse(response({
            offers: [offer({ itemPriceMinor: 4000, deliveryMinor: 399, totalComplete: false })],
        }), request(), finances());
        expect(state.offers).toEqual([]);
        expect(state.unconfirmedDelivery).toHaveLength(1);
        expect(state.unconfirmedDelivery[0].totalComplete).toBe(false);
        expect(state.unconfirmedDelivery[0].impact.kind).toBe('unknown');
    });

    it('enforces the lower bound and the currency', () => {
        const state = mapShoppingResponse(response({
            offers: [
                offer({ itemPriceMinor: 2900, deliveryMinor: 0 }),
                offer({ itemPriceMinor: 3000, deliveryMinor: 0 }),
                offer({ itemPriceMinor: 4000, deliveryMinor: 0, currency: 'USD' }),
            ],
        }), request({ priceMin: { minor: 3000, inclusive: true } }), finances());
        expect(state.offers.map((o) => o.itemPriceMinor)).toEqual([3000]);
    });

    it('an unknown / zero / non-integer price never becomes £0 — the offer is dropped', () => {
        const bad = [
            { ...offer(), itemPriceMinor: undefined },
            { ...offer(), itemPriceMinor: 0 },
            { ...offer(), itemPriceMinor: -5 },
            { ...offer(), itemPriceMinor: 12.5 },
            { ...offer(), itemPriceMinor: '30' },
            { ...offer(), itemPriceMinor: null },
        ];
        const state = mapShoppingResponse(response({ offers: bad }), request(), finances());
        expect(state.offers).toEqual([]);
        expect(state.status).toBe('empty');
    });

    it('drops a server total that disagrees with its parts, and unsafe URLs', () => {
        const state = mapShoppingResponse(response({
            offers: [
                { ...offer({ itemPriceMinor: 3000, deliveryMinor: 0 }), totalMinor: 100 },
                offer({ url: 'http://insecure.example.com/p' }),
                offer({ url: 'https://user:pw@shop.example.com/p' }),
                offer({ url: 'https://127.0.0.1/p' }),
                offer({ url: 'https://localhost/p' }),
            ],
        }), request(), finances());
        expect(state.offers).toEqual([]);
    });

    it('keeps the server ranking: affiliate wrapping never reorders', () => {
        const state = mapShoppingResponse(response({
            offers: [offer({ itemPriceMinor: 4500 }), offer({ itemPriceMinor: 1500 }), offer({ itemPriceMinor: 3000 })],
        }), request(), finances());
        expect(state.offers.map((o) => o.itemPriceMinor)).toEqual([4500, 1500, 3000]);
        expect(state.offers.every((o) => o.affiliateUrl?.startsWith('https://go.example.com/'))).toBe(true);
        expect(state.disclosure).toBe('DISCLOSURE');
    });

    it('limits to 4 offers and 2 unconfirmed', () => {
        const state = mapShoppingResponse(response({
            offers: Array.from({ length: 7 }, () => offer({ itemPriceMinor: 2000 })),
            unconfirmedDelivery: Array.from({ length: 5 }, () => offer({ itemPriceMinor: 2000, deliveryMinor: null })),
        }), request(), finances());
        expect(state.offers).toHaveLength(4);
        expect(state.unconfirmedDelivery).toHaveLength(2);
    });

    it('attaches impact per offer; unknown finances never says safe; zero pool never says safe', () => {
        const ok = mapShoppingResponse(response({ offers: [offer({ itemPriceMinor: 3000 })] }), request(), finances());
        expect(ok.offers[0].impact.kind).toBe('safe');
        const unknown = mapShoppingResponse(response({ offers: [offer({ itemPriceMinor: 3000 })] }), request(), null);
        expect(unknown.offers[0].impact).toEqual({ kind: 'unknown', remainingAfter: null });
        const zero = mapShoppingResponse(response({ offers: [offer({ itemPriceMinor: 3000 })] }), request(), finances({ safeToSpendDaily: 0 }));
        expect(zero.offers[0].impact.kind).toBe('save_first');
        const breach = mapShoppingResponse(response({ offers: [offer({ itemPriceMinor: 3000 })] }), request(), finances({ balance: 40 }));
        expect(breach.offers[0].impact.kind).toBe('save_first');
    });

    it('rejects a malformed or wrong-version body as an error', () => {
        expect(mapShoppingResponse(null, request(), null).status).toBe('error');
        expect(mapShoppingResponse({ v: 2, status: 'ok' }, request(), null).status).toBe('error');
        expect(mapShoppingResponse({ v: 1, status: 'weird' }, request(), null).status).toBe('error');
    });

    it('passes non-ok statuses through with no offers', () => {
        for (const status of ['rate_limited', 'unsupported_market', 'error'] as const) {
            const s = mapShoppingResponse(response({ status, offers: [offer()] }), request(), finances());
            expect(s.status).toBe(status);
            expect(s.offers).toEqual([]);
        }
    });

    it('keeps partial as partial', () => {
        expect(mapShoppingResponse(response({ status: 'partial', offers: [offer()] }), request(), finances()).status).toBe('partial');
    });
});

describe('isSafeRetailerUrl', () => {
    it('accepts public https only', () => {
        expect(isSafeRetailerUrl('https://www.currys.co.uk/p/1')).toBe(true);
        expect(isSafeRetailerUrl('http://www.currys.co.uk/p/1')).toBe(false);
        expect(isSafeRetailerUrl('javascript:alert(1)')).toBe(false);
        expect(isSafeRetailerUrl('https://192.168.1.4/x')).toBe(false);
        expect(isSafeRetailerUrl('https://intranet/x')).toBe(false);
        expect(isSafeRetailerUrl(undefined)).toBe(false);
    });

    it('matches private suffixes at the end of the host only', () => {
        expect(isSafeRetailerUrl('https://www.localbikeshop.co.uk/p/1')).toBe(true);
        expect(isSafeRetailerUrl('https://shop.internalcomponents.com/p/1')).toBe(true);
        expect(isSafeRetailerUrl('https://printer.local/x')).toBe(false);
        expect(isSafeRetailerUrl('https://db.corp.internal/x')).toBe(false);
        expect(isSafeRetailerUrl('https://localhost/x')).toBe(false);
    });
});

describe('getShoppingSuggestions — new path (shoppingSearchV1)', () => {
    it('invokes the shopping-search function with the request and echoes requestKey', async () => {
        mockInvokeAuthed.mockResolvedValue({ data: response({ offers: [offer()] }), error: null });
        const res = await getShoppingSuggestions({ request: request(), affordabilityInput: finances(), requestKey: 'm1:3' });
        expect(mockInvokeAuthed).toHaveBeenCalledWith('shopping-search', expect.objectContaining({ body: request() }));
        expect(res.requestKey).toBe('m1:3');
        expect(res.state.status).toBe('ok');
        expect(res.state.source).toBe('shopping_search');
    });

    it('empty search → empty, network failure → error, 429 → rate_limited, 402 → rate_limited', async () => {
        mockInvokeAuthed.mockResolvedValueOnce({ data: response({ status: 'empty' }), error: null });
        expect((await getShoppingSuggestions({ request: request(), affordabilityInput: null })).state.status).toBe('empty');

        mockInvokeAuthed.mockRejectedValueOnce(new Error('Network request failed'));
        expect((await getShoppingSuggestions({ request: request(), affordabilityInput: null })).state.status).toBe('error');

        mockInvokeAuthed.mockResolvedValueOnce({ data: null, error: new FunctionsHttpError({ status: 500 }) });
        expect((await getShoppingSuggestions({ request: request(), affordabilityInput: null })).state.status).toBe('error');

        mockInvokeAuthed.mockResolvedValueOnce({ data: null, error: new FunctionsHttpError({ status: 429 }) });
        expect((await getShoppingSuggestions({ request: request(), affordabilityInput: null })).state.status).toBe('rate_limited');

        mockInvokeAuthed.mockResolvedValueOnce({ data: null, error: new FunctionsHttpError({ status: 402 }) });
        expect((await getShoppingSuggestions({ request: request(), affordabilityInput: null })).state.status).toBe('rate_limited');
    });

    it('lets the caller discard a late reply: each call echoes its own key', async () => {
        let resolveSlow: (v: unknown) => void = () => {};
        mockInvokeAuthed.mockImplementationOnce(() => new Promise((r) => { resolveSlow = r; }));
        mockInvokeAuthed.mockResolvedValueOnce({ data: response({ offers: [offer()] }), error: null });
        const slow = getShoppingSuggestions({ request: request(), affordabilityInput: null, requestKey: 'm:1' });
        const fast = await getShoppingSuggestions({ request: request(), affordabilityInput: null, requestKey: 'm:2' });
        resolveSlow({ data: response({ status: 'empty' }), error: null });
        const late = await slow;
        expect(fast.requestKey).toBe('m:2');
        expect(late.requestKey).toBe('m:1');
        expect(late.requestKey).not.toBe(fast.requestKey);
    });
});

describe('client timeout', () => {
    it('is longer than the server deadline, with room for a 10 s session refresh', () => {
        expect(OVERALL_DEADLINE_MS).toBe(15_000);
        expect(SHOPPING_CLIENT_TIMEOUT_MS).toBeGreaterThan(OVERALL_DEADLINE_MS);
        expect(SHOPPING_CLIENT_TIMEOUT_MS).toBeGreaterThanOrEqual(OVERALL_DEADLINE_MS + 10_000);
    });

    it('a hung call settles as an error (never forever) and aborts the request', async () => {
        jest.useFakeTimers();
        try {
            let signal: AbortSignal | undefined;
            mockInvokeAuthed.mockImplementationOnce((_name: string, opts: { signal: AbortSignal }) => {
                signal = opts.signal;
                return new Promise(() => undefined);
            });
            const pending = getShoppingSuggestions({ request: request(), affordabilityInput: null, requestKey: 'm:9' });
            await jest.advanceTimersByTimeAsync(SHOPPING_CLIENT_TIMEOUT_MS - 1);
            expect(signal?.aborted).toBe(false);
            await jest.advanceTimersByTimeAsync(2);
            const res = await pending;
            expect(res.state.status).toBe('error');
            expect(res.requestKey).toBe('m:9');
            expect(signal?.aborted).toBe(true);
        } finally {
            jest.useRealTimers();
        }
    });
});

describe('offerTargetUrl — only https opens', () => {
    it('prefers a valid affiliate link, else the retailer URL', () => {
        expect(offerTargetUrl({ url: 'https://shop.example.com/p/1', affiliateUrl: 'https://go.example.com/?u=1' })).toBe('https://go.example.com/?u=1');
        expect(offerTargetUrl({ url: 'https://shop.example.com/p/1', affiliateUrl: null })).toBe('https://shop.example.com/p/1');
    });

    it('falls back to the retailer URL when the affiliate link is not a safe https URL', () => {
        expect(offerTargetUrl({ url: 'https://shop.example.com/p/1', affiliateUrl: 'http://go.example.com/x' })).toBe('https://shop.example.com/p/1');
        expect(offerTargetUrl({ url: 'https://shop.example.com/p/1', affiliateUrl: 'javascript:alert(1)' })).toBe('https://shop.example.com/p/1');
    });

    it('opens nothing when no https URL is left', () => {
        for (const url of ['http://shop.example.com', 'javascript:alert(1)', 'intent://x', 'file:///etc/passwd', 'https://user:pw@shop.example.com/', 'https://10.0.0.1/x', '', undefined, 42]) {
            expect({ url, target: offerTargetUrl({ url, affiliateUrl: null }) }).toEqual({ url, target: null });
        }
    });
});

describe('getShoppingSuggestions — impact function (verdict card "Find options")', () => {
    const impactForTotal = jest.fn((total: number) =>
        total <= 40 ? { kind: 'safe' as const, remainingAfter: 100 - total } : { kind: 'save_first' as const, remainingAfter: null });

    it('scores offers with the supplied function and needs no affordabilityInput', async () => {
        mockInvokeAuthed.mockResolvedValue({
            data: response({ offers: [offer({ itemPriceMinor: 3500, deliveryMinor: 0 }), offer({ itemPriceMinor: 4500, deliveryMinor: 0 })] }),
            error: null,
        });
        const { state } = await getShoppingSuggestions({
            request: request({ priceMax: { minor: 5000, inclusive: true } }),
            impactForTotal, shoppingSearchOnly: true, requestKey: 'm:1',
        });
        expect(state.source).toBe('shopping_search');
        expect(state.offers.map((o) => o.impact)).toEqual([
            { kind: 'safe', remainingAfter: 65 },
            { kind: 'save_first', remainingAfter: null },
        ]);
        expect(impactForTotal).toHaveBeenCalledWith(35);
        expect(impactForTotal).toHaveBeenCalledWith(45);
    });

    it('unconfirmed delivery through the function: a pass is unknown, never safe', async () => {
        mockInvokeAuthed.mockResolvedValue({
            data: response({ unconfirmedDelivery: [offer({ itemPriceMinor: 3000, deliveryMinor: null })] }),
            error: null,
        });
        const { state } = await getShoppingSuggestions({ request: request(), impactForTotal, shoppingSearchOnly: true });
        expect(state.unconfirmedDelivery[0].impact.kind).toBe('unknown');
    });

    it('flag on: the legacy product_discovery action is never called, with or without shoppingSearchOnly', async () => {
        mockInvokeAuthed.mockResolvedValue({ data: response({ offers: [offer()] }), error: null });
        for (const shoppingSearchOnly of [true, false]) {
            const { state } = await getShoppingSuggestions({ request: request(), impactForTotal, shoppingSearchOnly });
            expect(state.source).toBe('shopping_search');
        }
        expect(mockInvokeProxy).not.toHaveBeenCalled();
        expect(mockInvokeAuthed).toHaveBeenCalledTimes(2);
    });

    it('a server "disabled" reaches the caller as disabled (no offers, no fall back to the legacy action)', async () => {
        mockInvokeAuthed.mockResolvedValue({ data: response({ status: 'disabled' }), error: null });
        const { state } = await getShoppingSuggestions({ request: request(), impactForTotal, shoppingSearchOnly: true });
        expect(state.status).toBe('disabled');
        expect(state.offers).toEqual([]);
        expect(mockInvokeProxy).not.toHaveBeenCalled();
    });

    it('shoppingSearchOnly + flag off: disabled, the legacy product_discovery action is never called', async () => {
        mockFlags = { productDiscovery: true, shoppingSearchV1: false };
        const { state } = await getShoppingSuggestions({ request: request(), impactForTotal, shoppingSearchOnly: true });
        expect(state.status).toBe('disabled');
        expect(mockInvokeProxy).not.toHaveBeenCalled();
        expect(mockInvokeAuthed).not.toHaveBeenCalled();
    });
});

describe('getShoppingSuggestions — legacy path (product_discovery)', () => {
    beforeEach(() => { mockFlags = { productDiscovery: true, shoppingSearchV1: false }; });

    const pick = (name: string, est_price: unknown, over: Record<string, unknown> = {}) => ({
        name, merchant: 'Argos', merchant_domain: 'argos.co.uk', est_price, currency: 'GBP',
        why_it_fits: 'Cheap', link: `https://retailer.example.com/${encodeURIComponent(name)}`, ...over,
    });
    const reply = (products: unknown[]) => JSON.stringify({ products, grounded: true, sources: [] });

    it('calls product_discovery and puts picks ONLY in unconfirmedDelivery as price_found with null delivery', async () => {
        mockInvokeProxy.mockResolvedValue(reply([pick('A', 30)]));
        const { state } = await getShoppingSuggestions({ request: request(), affordabilityInput: finances(), greenCeiling: 60, amberCeiling: 100, region: 'United Kingdom' });
        expect(mockInvokeProxy).toHaveBeenCalledWith('product_discovery', expect.objectContaining({ query: 'headphones', currencyCode: 'GBP' }));
        expect(state.source).toBe('legacy_product_discovery');
        expect(state.offers).toEqual([]);
        expect(state.unconfirmedDelivery).toHaveLength(1);
        expect(state.unconfirmedDelivery[0]).toMatchObject({ verification: 'price_found', deliveryMinor: null, totalComplete: false, itemPriceMinor: 3000 });
        expect(state.unconfirmedDelivery[0].affiliateUrl).toBeNull();
    });

    it('a missing / invalid price drops the pick — never £0', async () => {
        mockInvokeProxy.mockResolvedValue(reply([pick('A', undefined), pick('B', 0), pick('C', 'n/a'), pick('D', -3), pick('E', null)]));
        const { state } = await getShoppingSuggestions({ request: request(), affordabilityInput: null });
        expect(state.unconfirmedDelivery).toEqual([]);
        expect(state.status).toBe('empty');
    });

    it('filters by the stated range on item price ("under £50" excludes £50 and £50.01)', async () => {
        mockInvokeProxy.mockResolvedValue(reply([pick('A', 50), pick('B', 50.01), pick('C', 49.99), pick('D', 20, { currency: 'USD' })]));
        const { state } = await getShoppingSuggestions({ request: request(), affordabilityInput: null });
        expect(state.unconfirmedDelivery.map((o) => o.itemPriceMinor)).toEqual([4999]);
    });

    it('sorts BEFORE limiting: the best picks survive even when listed last', async () => {
        mockInvokeProxy.mockResolvedValue(reply([
            pick('P45', 45), pick('P44', 44), pick('P43', 43), pick('P42', 42), pick('P10', 10), pick('P12', 12),
        ]));
        const { state } = await getShoppingSuggestions({ request: request(), affordabilityInput: finances() });
        // Limit is 2; the cheapest/kindest two come from the END of the list.
        expect(state.unconfirmedDelivery.map((o) => o.title)).toEqual(['P10', 'P12']);
    });

    it('drops a pick with no grounded https link (no search-URL fallback beside an exact price)', async () => {
        mockInvokeProxy.mockResolvedValue(reply([pick('A', 30, { link: undefined }), pick('B', 30, { link: 'http://x.example.com' })]));
        expect((await getShoppingSuggestions({ request: request(), affordabilityInput: null })).state.status).toBe('empty');
    });

    it('empty successful result → empty; garbage → error; proxy failure → error; quota → rate_limited', async () => {
        mockInvokeProxy.mockResolvedValueOnce(reply([]));
        expect((await getShoppingSuggestions({ request: request(), affordabilityInput: null })).state.status).toBe('empty');

        mockInvokeProxy.mockResolvedValueOnce('not json');
        expect((await getShoppingSuggestions({ request: request(), affordabilityInput: null })).state.status).toBe('error');

        mockInvokeProxy.mockResolvedValueOnce(JSON.stringify({ nope: 1 }));
        expect((await getShoppingSuggestions({ request: request(), affordabilityInput: null })).state.status).toBe('error');

        mockInvokeProxy.mockRejectedValueOnce(new Error('SERVICE_UNAVAILABLE'));
        expect((await getShoppingSuggestions({ request: request(), affordabilityInput: null })).state.status).toBe('error');

        mockInvokeProxy.mockRejectedValueOnce(new Error('RATE_LIMIT'));
        expect((await getShoppingSuggestions({ request: request(), affordabilityInput: null })).state.status).toBe('rate_limited');
    });

    it('is disabled when both flags are off', async () => {
        mockFlags = { productDiscovery: false, shoppingSearchV1: false };
        const { state } = await getShoppingSuggestions({ request: request(), affordabilityInput: null });
        expect(state.status).toBe('disabled');
        expect(mockInvokeProxy).not.toHaveBeenCalled();
    });
});

describe('gemini-proxy product_discovery (source guard)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const src: string = require('fs').readFileSync(require('path').join(__dirname, '../supabase/functions/gemini-proxy/index.ts'), 'utf8');
    const body = src.slice(src.indexOf("case 'product_discovery'"), src.indexOf("case 'find_money'"));

    it('no longer hard-codes student wording', () => {
        expect(body).not.toMatch(/student/i);
    });

    it('drops items without a valid positive price instead of emitting est_price 0', () => {
        expect(body).toMatch(/\.filter\(\(p: any\) => !!p\.name && p\.est_price != null && p\.est_price > 0\)/);
        expect(body).not.toMatch(/estPrice > 0 \? estPrice : 0/);
    });
});

describe('classifyShoppingReply — a loading state always ends', () => {
    const base = {
        mounted: true, latestRevision: 2, revision: 2, echoedKey: 'm1:2', requestKey: 'm1:2',
        startedAccountId: 'user-1', currentAccountId: 'user-1',
    };

    it('applies a reply for the latest revision, the same request and the same account', () => {
        expect(classifyShoppingReply(base)).toBe('apply');
    });

    it('ignores a reply after the screen is gone, or when a newer search owns the card', () => {
        expect(classifyShoppingReply({ ...base, mounted: false })).toBe('ignore');
        expect(classifyShoppingReply({ ...base, latestRevision: 3 })).toBe('ignore');
    });

    it('fails (so Try again shows) when the signed-in account changed or the reply is for another request', () => {
        expect(classifyShoppingReply({ ...base, currentAccountId: 'user-2' })).toBe('fail');
        expect(classifyShoppingReply({ ...base, currentAccountId: null })).toBe('fail');
        expect(classifyShoppingReply({ ...base, echoedKey: 'm9:1' })).toBe('fail');
        expect(classifyShoppingReply({ ...base, echoedKey: undefined })).toBe('fail');
    });

    it('a search tapped while chat context is still loading is not an account change', () => {
        // The old check compared contextRequestRef.accountId: null at tap, set once context landed.
        // The signed-in id is known from the start, so both sides match.
        expect(classifyShoppingReply({ ...base, startedAccountId: 'user-1', currentAccountId: 'user-1' })).toBe('apply');
    });
});
