// runShoppingPipeline (supabase/functions/_shared/shoppingPipeline.ts): the
// validate → search → extract → verify → select flow with Parallel and Gemini
// replaced by an injected fetch. Pins the behaviour moved out of
// shopping-search/index.ts and the failure modes the live eval cares about.

import { runShoppingPipeline, type PipelineTraceEvent } from '../supabase/functions/_shared/shoppingPipeline';
import { sanitizeShoppingRequest } from '../supabase/functions/_shared/shoppingOffers';
import type { ShoppingRequestV1 } from '../supabase/functions/_shared/shoppingContract';

function request(over: Record<string, unknown> = {}): ShoppingRequestV1 {
    const parsed = sanitizeShoppingRequest({
        v: 1, intent: 'find', query: 'electric kettle 1.7 litre', mustHaves: [], quantity: 1,
        priceMin: null, priceMax: { minor: 2500, inclusive: true },
        currency: 'GBP', country: 'GB', condition: 'new', budgetSource: 'stated', ...over,
    });
    if (!parsed.ok) throw new Error(parsed.error);
    return parsed.request;
}

const KETTLE_URL = 'https://www.kettleshop.co.uk/products/quest-kettle';
const OTHER_URL = 'https://www.homeware.co.uk/p/swan-kettle';
const KETTLE_PAGE = '# Quest 1.7 Litre Electric Kettle\nIn stock\n£14.99\nStandard delivery £3.99 to UK mainland\nAdd to basket';

interface World {
    searchResults?: { url: string; title?: string; excerpts: string[] }[];
    pages?: Record<string, string | 'hang' | 'fail'>;
    pass1?: unknown;
    pass2?: (index: number) => unknown;
    geminiStatus?: number;
}

function json(body: unknown, status = 200): Response {
    return { ok: status < 400, status, statusText: String(status), json: async () => body } as unknown as Response;
}

function fakeFetch(w: World) {
    const calls: string[] = [];
    const impl = (async (input: string, init: RequestInit) => {
        const url = String(input);
        calls.push(url);
        const body = JSON.parse(String(init.body ?? '{}'));
        if (url.endsWith('/v1/search')) {
            return json({ results: (w.searchResults ?? []).map((r) => ({ title: 'T', publish_date: null, ...r })) });
        }
        if (url.endsWith('/v1/extract')) {
            const target = body.urls[0] as string;
            const page = w.pages?.[target];
            if (page === 'hang') {
                return new Promise<Response>((_, reject) => {
                    init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
                });
            }
            if (page === undefined || page === 'fail') {
                return json({ results: [], errors: [{ url: target, error_type: 'timeout', http_status_code: null }] });
            }
            return json({ results: [{ url: target, title: 'Page', excerpts: [page], acquired_at: '2026-11-05T00:00:00Z' }], errors: [] });
        }
        if (url.includes('generativelanguage.googleapis.com')) {
            if (w.geminiStatus) return json({ error: { message: 'credits depleted' } }, w.geminiStatus);
            const isPass1 = Boolean(body.generationConfig?.responseSchema?.properties?.candidates);
            const text = String(body.contents?.[0]?.parts?.[0]?.text ?? '');
            const idx = Number(/\[SOURCE (\d+)\]/.exec(text)?.[1] ?? 0);
            const payload = isPass1 ? w.pass1 : w.pass2?.(idx);
            return json({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] }, finishReason: 'STOP' }] });
        }
        throw new Error(`unexpected fetch ${url}`);
    }) as unknown as typeof fetch;
    return { impl, calls };
}

const baseWorld = (): World => ({
    searchResults: [
        { url: KETTLE_URL, excerpts: ['Quest 1.7 Litre Electric Kettle now £14.99 in stock'] },
        { url: OTHER_URL, excerpts: ['Swan 1.7L kettle £19.99'] },
    ],
    pages: { [KETTLE_URL]: KETTLE_PAGE },
    pass1: {
        candidates: [
            { sourceIndex: 0, looksLikeProductPage: true, price: 14.99, currency: 'GBP', priceText: '£14.99' },
        ],
    },
    pass2: (index) => ({
        offer: {
            sourceIndex: index, isProductPage: true, title: 'Quest 1.7 Litre Electric Kettle', merchant: 'Kettle Shop',
            productKey: null, condition: 'new', currency: 'GBP', itemPrice: 14.99, priceText: '£14.99',
            deliveryPrice: 3.99, deliveryText: 'Standard delivery £3.99', feesPrice: null, feesIncomplete: false,
            availability: 'in_stock', variantMatch: 'match', meetsMustHaves: null, isAccessory: false,
            isInstallmentOnly: false, isAuction: false, conditionalPrice: false,
        },
    }),
});

const run = (w: World, req = request(), extra: Partial<Parameters<typeof runShoppingPipeline>[1]> = {}) => {
    const f = fakeFetch(w);
    const events: PipelineTraceEvent[] = [];
    return runShoppingPipeline(req, {
        parallelKey: 'P', geminiKey: 'G', geminiModel: 'gemini-2.5-flash', fetchImpl: f.impl,
        trace: (e) => events.push(e), ...extra,
    }).then((result) => ({ result, calls: f.calls, events }));
};

describe('runShoppingPipeline', () => {
    it('returns a verified offer whose URL is ours and whose total includes delivery', async () => {
        const { result, calls } = await run(baseWorld());
        expect(result.status).toBe('ok');
        expect(result.offers).toHaveLength(1);
        const o = result.offers[0];
        expect(o.url).toBe(KETTLE_URL);
        expect(o.itemPriceMinor).toBe(1499);
        expect(o.deliveryMinor).toBe(399);
        expect(o.totalMinor).toBe(1898);
        expect(o.totalComplete).toBe(true);
        // No cache fallback and a single extract per page.
        expect(calls.filter((c) => c.endsWith('/v1/extract'))).toHaveLength(1);
        expect(result.timings.firstAcceptedMs).toBeGreaterThanOrEqual(0);
    });

    it('rejects an offer whose price plus delivery breaks the cap (never shown)', async () => {
        const w = baseWorld();
        const { result } = await run(w, request({ priceMax: { minor: 1800, inclusive: true } }));
        // 14.99 passes the pass-1 screen (<= 18.00) but 14.99 + 3.99 does not.
        expect(result.offers).toHaveLength(0);
        expect(result.unconfirmedDelivery).toHaveLength(0);
        expect(result.rejectedCounts.over_max).toBe(1);
        expect(result.status).toBe('empty');
    });

    it('unknown delivery goes to unconfirmedDelivery, never to offers', async () => {
        const w = baseWorld();
        const p2 = w.pass2!;
        w.pass2 = (i) => {
            const r = p2(i) as { offer: Record<string, unknown> };
            return { offer: { ...r.offer, deliveryPrice: null, deliveryText: null } };
        };
        const { result } = await run(w);
        expect(result.offers).toHaveLength(0);
        expect(result.unconfirmedDelivery).toHaveLength(1);
        expect(result.unconfirmedDelivery[0].deliveryMinor).toBeNull();
        expect(result.unconfirmedDelivery[0].totalMinor).toBeNull();
        expect(result.status).toBe('ok');
    });

    it('drops a price the page does not show (hallucinated quote)', async () => {
        const w = baseWorld();
        const p2 = w.pass2!;
        w.pass2 = (i) => {
            const r = p2(i) as { offer: Record<string, unknown> };
            return { offer: { ...r.offer, itemPrice: 9.99, priceText: '£9.99' } };
        };
        const { result } = await run(w);
        expect(result.offers).toHaveLength(0);
        expect(result.rejectedCounts.missing_price).toBe(1);
    });

    it('a model-supplied URL is never used: the index maps to the search result URL', async () => {
        const w = baseWorld();
        w.pass1 = { candidates: [{ sourceIndex: 1, looksLikeProductPage: true, price: 19.99, currency: 'GBP', priceText: '£19.99', url: 'https://evil.example/p' }] };
        w.pages = { [OTHER_URL]: 'Swan kettle\nIn stock\n£19.99\nDelivery £3.99' };
        w.pass2 = (i) => ({
            offer: {
                sourceIndex: i, isProductPage: true, title: 'Swan kettle', merchant: 'Homeware', productKey: null, condition: 'new',
                currency: 'GBP', itemPrice: 19.99, priceText: '£19.99', deliveryPrice: 3.99, deliveryText: 'Delivery £3.99',
                feesPrice: null, feesIncomplete: false, availability: 'in_stock', variantMatch: 'match', meetsMustHaves: null,
                isAccessory: false, isInstallmentOnly: false, isAuction: false, conditionalPrice: false,
                url: 'https://evil.example/p',
            },
        });
        const { result } = await run(w);
        expect(result.offers.map((o) => o.url)).toEqual([OTHER_URL]);
    });

    it('a Parallel search failure is an error with the stage recorded, not an empty result', async () => {
        const f = { impl: (async () => json({}, 429)) as unknown as typeof fetch };
        const result = await runShoppingPipeline(request(), { parallelKey: 'P', geminiKey: 'G', geminiModel: 'gemini-2.5-flash', fetchImpl: f.impl });
        expect(result.status).toBe('error');
        expect(result.extra).toMatchObject({ stage: 'search', kind: 'rate_limited' });
    });

    it('a Gemini failure (e.g. 402 credits depleted) is an error at pass1, with the HTTP status in the trace only', async () => {
        const { result, events } = await run({ ...baseWorld(), geminiStatus: 402 });
        expect(result.status).toBe('error');
        expect(result.extra).toMatchObject({ stage: 'pass1' });
        const t = events.find((e) => e.stage === 'pass1');
        expect(t && 'error' in t ? t.error : '').toMatch(/402/);
    });

    it('no search results is empty; no product-page candidates is empty', async () => {
        expect((await run({ ...baseWorld(), searchResults: [] })).result.status).toBe('empty');
        expect((await run({ ...baseWorld(), pass1: { candidates: [] } })).result.status).toBe('empty');
    });

    it('every page unreadable is an error ("try again"), not "nothing exists"', async () => {
        const { result } = await run({ ...baseWorld(), pages: { [KETTLE_URL]: 'fail' } });
        expect(result.status).toBe('error');
        expect(result.counts.pagesFailed).toBe(1);
    });

    it('deadline: a hung page is abandoned and the verified one still returns as partial', async () => {
        const w = baseWorld();
        w.searchResults = [
            { url: KETTLE_URL, excerpts: ['Quest kettle £14.99'] },
            { url: OTHER_URL, excerpts: ['Swan kettle £19.99'] },
        ];
        w.pass1 = {
            candidates: [
                { sourceIndex: 0, looksLikeProductPage: true, price: 14.99, currency: 'GBP', priceText: '£14.99' },
                { sourceIndex: 1, looksLikeProductPage: true, price: 19.99, currency: 'GBP', priceText: '£19.99' },
            ],
        };
        w.pages = { [KETTLE_URL]: KETTLE_PAGE, [OTHER_URL]: 'hang' };
        const t0 = Date.now();
        const { result } = await run(w, request(), { deadlineMs: 2000 });
        expect(Date.now() - t0).toBeLessThan(3500);
        expect(result.status).toBe('partial');
        expect(result.offers.map((o) => o.url)).toEqual([KETTLE_URL]);
    });
});
