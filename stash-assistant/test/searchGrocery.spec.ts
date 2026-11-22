// Task 9.5: groceryPrice (src/search/grocery.ts). Parallel is a fake fetch over the offline fixtures in
// test/fixtures/search/grocery-pages.json; the model is a scripted structured() reply. Every price the tests accept is in the
// fixture page text, and every check that matters (the amount on the page, the loyalty words, the end date, a multibuy, the
// shop's name beside a comparison price, the copy's age) is made by code, whatever the model says.
import { describe, expect, it } from 'vitest';
import fixture from './fixtures/search/grocery-pages.json';
import {
    GROCERY_COMPARISON_DOMAINS,
    GroceryLookupFailed,
    buildGrocerySearchPayload,
    findGroceryShop,
    groceryPrice,
    groceryQuery,
    withoutContainer,
    PLAIN_GROCERY_BRANDS,
    namesShopBeside,
    offerNotCurrent,
    plainShelfPrice,
    productPageKey,
    packSizes,
    sizeDiffers,
    anotherShopsOwn,
    type GroceryReading,
    type GroceryTraceEvent,
} from '../src/search/grocery';
import { GROCERY_DEADLINE_MS, GROCERY_PAGE_READ_TIMEOUT_MS, OVERALL_DEADLINE_MS, PRICE_MAX_AGE_SECONDS } from '../src/search/pipeline';

type FixturePage = (typeof fixture.pages)['tesco-clubcard'];
/** Pages made in a test from a fixture page (rework round 1), by name. */
const extraPages: Record<string, FixturePage> = {};
type PageKey = keyof typeof fixture.pages | `extra:${string}`;
/** A Tesco milk page like the fixture, with its full text replaced. */
function tescoMilk(name: string, fullContent: string): `extra:${string}` {
    const base = fixture.pages['tesco-clubcard'];
    extraPages[name] = { ...base, url: `${base.url}${Object.keys(extraPages).length + 1}`, full_content: fullContent, excerpts: [fullContent] };
    return `extra:${name}`;
}
const TODAY = '2026-11-12';
const NOW = Date.parse('2026-11-12T10:00:00Z');

interface World {
    /** Search results, by fixture key or a raw url. */
    found: (PageKey | { url: string; title?: string })[];
    /** Pages the extract call can read. Absent = an error for that url. */
    readable?: PageKey[];
    /** Parallel's copy date. */
    acquiredAt?: string;
    searchStatus?: number;
    extractStatus?: number;
    hangSearch?: boolean;
    /** The model's readings, by the source index it was shown. */
    readings?: (sources: string[]) => GroceryReading[] | null;
}

function world(w: World) {
    const bodies: { url: string; body: Record<string, any> }[] = [];
    const modelCalls: { system: string; user: string }[] = [];
    const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body }) as unknown as Response;
    const page = (k: PageKey): FixturePage => (k.startsWith('extra:') ? extraPages[k.slice(6)] : fixture.pages[k as keyof typeof fixture.pages]);
    const fetchImpl = (async (input: string, init: RequestInit) => {
        const url = String(input);
        const body = JSON.parse(String(init.body));
        bodies.push({ url, body });
        if (url === 'https://api.parallel.ai/v1/search') {
            if (w.hangSearch) {
                return new Promise<Response>((_, reject) => init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
            }
            if (w.searchStatus) return json({}, w.searchStatus);
            return json({
                search_id: 's1',
                results: w.found.map((f) => (typeof f === 'string'
                    ? { url: page(f).url, title: page(f).title, publish_date: null, excerpts: page(f).excerpts }
                    : { url: f.url, title: f.title ?? 'x', publish_date: null, excerpts: ['x'] })),
                warnings: [], usage: [],
            });
        }
        if (url === 'https://api.parallel.ai/v1/extract') {
            if (w.extractStatus) return json({}, w.extractStatus);
            const results = [];
            const errors = [];
            for (const u of body.urls as string[]) {
                const k = (w.readable ?? []).find((key) => page(key).url === u);
                if (!k) { errors.push({ url: u, error_type: 'fetch_failed', http_status_code: 403 }); continue; }
                results.push({ url: u, title: page(k).title, publish_date: null, excerpts: page(k).excerpts, full_content: page(k).full_content, acquired_at: w.acquiredAt ?? fixture.acquired_at });
            }
            return json({ extract_id: 'e1', results, errors, warnings: [] });
        }
        throw new Error(`unexpected fetch ${url}`);
    }) as unknown as typeof fetch;
    const llm = {
        structured: async (system: string, user: string) => {
            modelCalls.push({ system, user });
            const sources = [...user.matchAll(/\[SOURCE (\d+)\] ([^:\n]+):/g)].map((m) => m[2]);
            const r = w.readings?.(sources);
            return r === null ? null : { readings: r ?? [] };
        },
    };
    const events: GroceryTraceEvent[] = [];
    const run = (item: string, shop: string, extra: { country?: string; today?: string; nowMs?: number; deadlineMs?: number } = {}) =>
        groceryPrice(
            { item, shop, country: extra.country ?? 'GB', today: extra.today ?? TODAY },
            { parallelKey: 'P', llm, fetchImpl, now: () => extra.nowMs ?? NOW, deadlineMs: extra.deadlineMs, trace: (e) => events.push(e) },
        );
    return { run, bodies, modelCalls, events };
}

const reading = (over: Partial<GroceryReading> = {}): GroceryReading => ({
    sourceIndex: 0, isProductPage: true, isWantedItem: true, isAdultProduct: false,
    title: 'Tesco British Semi Skimmed Milk 2.272L, 4 Pints',
    price: 2.5, priceText: '£2.50', loyaltyPrice: 2.0, loyaltyText: '£2.00 Clubcard Price', ...over,
});

describe('groceryPrice: the shop\'s own page', () => {
    it('Tesco "£2.00 Clubcard Price £2.50": regular £2.50 and, apart, the Clubcard price £2.00', async () => {
        const w = world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], readings: () => [reading()] });
        const e = await w.run('semi skimmed milk', 'Tesco');
        expect(e).toEqual({
            amountMinor: 250, currency: 'GBP', loyaltyMinor: 200, loyaltyScheme: 'clubcard', source: 'search',
            seenDay: '2026-11-12', shop: 'Tesco', url: fixture.pages['tesco-clubcard'].url,
        });
    });

    it('a model that calls the Clubcard price the regular one gets nothing (no guess)', async () => {
        const w = world({
            found: ['tesco-clubcard'], readable: ['tesco-clubcard'],
            readings: () => [reading({ price: 2.0, priceText: '£2.00 Clubcard Price £2.50', loyaltyPrice: 2.5, loyaltyText: 'Clubcard Price £2.50' })],
        });
        expect(await w.run('semi skimmed milk', 'Tesco')).toBeNull();
    });

    it('a price not in the page text is rejected', async () => {
        const w = world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], readings: () => [reading({ price: 2.25, priceText: '£2.25' })] });
        expect(await w.run('semi skimmed milk', 'Tesco')).toBeNull();
        expect(w.events.some((e) => e.stage === 'reading' && e.outcome === 'missing_price')).toBe(true);
    });

    it('a quote that is on the page but holds another amount is rejected (the amount is checked in code)', async () => {
        const w = world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], readings: () => [reading({ price: 2.4, priceText: '£2.50' })] });
        expect(await w.run('semi skimmed milk', 'Tesco')).toBeNull();
    });

    it('another product\'s price in "You may also like" is not this product\'s price', async () => {
        const w = world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], readings: () => [reading({ price: 1.8, priceText: '£1.80', loyaltyPrice: null, loyaltyText: null })] });
        expect(await w.run('semi skimmed milk', 'Tesco')).toBeNull();
    });

    it('a per-litre price is not a unit price', async () => {
        const w = world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], readings: () => [reading({ price: 0.88, priceText: '£0.88/litre', loyaltyPrice: null })] });
        expect(await w.run('semi skimmed milk', 'Tesco')).toBeNull();
    });

    it('a loyalty price the page does not print is dropped; the regular one stays', async () => {
        const w = world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], readings: () => [reading({ loyaltyPrice: 1.8, loyaltyText: '£1.80 Clubcard Price' })] });
        const e = await w.run('semi skimmed milk', 'Tesco');
        expect(e?.amountMinor).toBe(250);
        expect(e?.loyaltyMinor).toBeUndefined();
        expect(e?.loyaltyScheme).toBeUndefined();
    });

    it('Sainsbury\'s "Nectar Price £4.50" beside £5.75: regular £5.75, Nectar £4.50', async () => {
        const w = world({
            found: ['sainsburys-nectar'], readable: ['sainsburys-nectar'],
            readings: () => [reading({ title: 'Lurpak Spreadable Slightly Salted Blend 500g', price: 5.75, priceText: '£5.75', loyaltyPrice: 4.5, loyaltyText: 'Nectar Price £4.50' })],
        });
        const e = await w.run('Lurpak spreadable', "Sainsbury's");
        expect(e).toMatchObject({ amountMinor: 575, loyaltyMinor: 450, loyaltyScheme: 'nectar', shop: "Sainsbury's", source: 'search' });
    });

    it('a Clubcard price is never read at Sainsbury\'s (only the shop\'s own scheme counts)', async () => {
        const w = world({
            found: ['tesco-clubcard'], readable: ['tesco-clubcard'],
            readings: () => [reading()],
        });
        // The Tesco page is not Sainsbury's own page and not a comparison page: it is never read for Sainsbury's.
        expect(await w.run('semi skimmed milk', "Sainsbury's")).toBeNull();
        expect(w.bodies.filter((b) => b.url.endsWith('/v1/extract'))).toHaveLength(0);
    });

    it('a multibuy "Any 2 for £4 Clubcard Price" is not a unit price: the regular price only', async () => {
        const w = world({
            found: ['tesco-multibuy'], readable: ['tesco-multibuy'],
            readings: () => [reading({ title: 'Heinz Baked Beanz In Tomato Sauce 4 X 415G', price: 2.5, priceText: '£2.50', loyaltyPrice: 2.0, loyaltyText: 'Any 2 for £4 Clubcard Price' })],
        });
        const e = await w.run('heinz baked beans', 'Tesco');
        expect(e?.amountMinor).toBe(250);
        expect(e?.loyaltyMinor).toBeUndefined();
    });

    it('a multibuy amount claimed as the regular price is rejected', async () => {
        const w = world({
            found: ['tesco-multibuy'], readable: ['tesco-multibuy'],
            readings: () => [reading({ title: 'Heinz Baked Beanz In Tomato Sauce 4 X 415G', price: 4, priceText: 'Any 2 for £4 Clubcard Price', loyaltyPrice: null, loyaltyText: null })],
        });
        expect(await w.run('heinz baked beans', 'Tesco')).toBeNull();
    });

    it('an expired Clubcard offer (printed end date 04/11/2026, today 12 Nov) is ignored: regular price only', async () => {
        const w = world({
            found: ['tesco-expired'], readable: ['tesco-expired'],
            readings: () => [reading({ title: 'Warburtons Medium Sliced White Bread 800G', price: 1.55, priceText: '£1.55', loyaltyPrice: 1.25, loyaltyText: '£1.25 Clubcard Price' })],
        });
        const e = await w.run('warburtons white bread', 'Tesco');
        expect(e?.amountMinor).toBe(155);
        expect(e?.loyaltyMinor).toBeUndefined();
        // The same page on 1 Nov, inside the offer: the Clubcard price counts.
        const before = world({
            found: ['tesco-expired'], readable: ['tesco-expired'], acquiredAt: '2026-11-01T08:00:00Z',
            readings: () => [reading({ title: 'Warburtons Medium Sliced White Bread 800G', price: 1.55, priceText: '£1.55', loyaltyPrice: 1.25, loyaltyText: '£1.25 Clubcard Price' })],
        });
        const nov1 = await before.run('warburtons white bread', 'Tesco', { today: '2026-11-01', nowMs: Date.parse('2026-11-01T10:00:00Z') });
        expect(nov1).toMatchObject({ amountMinor: 155, loyaltyMinor: 125, loyaltyScheme: 'clubcard' });
    });

    it('a copy older than a day is never used', async () => {
        const w = world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], acquiredAt: '2026-11-09T08:00:00Z', readings: () => [reading()] });
        expect(await w.run('semi skimmed milk', 'Tesco')).toBeNull();
    });

    it('yesterday\'s copy is used (a 24-hour-old copy can fall on yesterday), dated as seen that day', async () => {
        const w = world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], acquiredAt: '2026-11-11T18:00:00Z', readings: () => [reading()] });
        expect((await w.run('semi skimmed milk', 'Tesco'))?.seenDay).toBe('2026-11-11');
    });

    it('the wrong item, an unanswered adult flag, or a list page gets nothing', async () => {
        const read = async (r: GroceryReading) => world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], readings: () => [r] }).run('semi skimmed milk', 'Tesco');
        expect(await read(reading({ title: 'Cadbury Dairy Milk Chocolate' }))).toBeNull();
        expect(await read(reading({ isWantedItem: false }))).toBeNull();
        const { isAdultProduct: _a, ...noFlag } = reading();
        expect(await read(noFlag)).toBeNull();
        expect(await read(reading({ isProductPage: false }))).toBeNull();
    });
});

describe('groceryPrice: a comparison page, after the shop\'s own', () => {
    const hovis = (over: Partial<GroceryReading> = {}) => reading({
        title: 'Hovis Soft White Medium Bread 800g', price: 1.45, priceText: 'Tesco £1.45', loyaltyPrice: null, loyaltyText: null, ...over,
    });

    it('uses a comparison page that names the shop beside the price when the shop\'s page cannot be read', async () => {
        const w = world({
            found: [{ url: 'https://www.tesco.com/groceries/en-GB/products/300000001' }, 'trolley-comparison'],
            readable: ['trolley-comparison'],
            readings: (sources) => [hovis({ sourceIndex: sources.indexOf('comparison page') })],
        });
        const e = await w.run('hovis white bread', 'Tesco');
        expect(e).toMatchObject({ amountMinor: 145, shop: 'Tesco', source: 'search', url: fixture.pages['trolley-comparison'].url });
        expect(e?.loyaltyMinor).toBeUndefined();
    });

    it('another shop\'s price on the comparison page is not this shop\'s', async () => {
        const w = world({ found: ['trolley-comparison'], readable: ['trolley-comparison'], readings: () => [hovis({ price: 1.4, priceText: 'Asda £1.40' })] });
        expect(await w.run('hovis white bread', 'Tesco')).toBeNull();
        expect(w.events.some((e) => e.stage === 'reading' && e.outcome === 'not_beside_shop')).toBe(true);
    });

    it('the shop\'s own page wins over a comparison page', async () => {
        const w = world({
            found: ['trolley-comparison', 'tesco-clubcard'], readable: ['trolley-comparison', 'tesco-clubcard'],
            readings: (sources) => [
                hovis({ sourceIndex: sources.indexOf('comparison page'), title: 'Tesco British Semi Skimmed Milk 2.272L', price: 1.45 }),
                reading({ sourceIndex: sources.indexOf('Tesco page') }),
            ],
        });
        expect((await w.run('semi skimmed milk', 'Tesco'))?.url).toBe(fixture.pages['tesco-clubcard'].url);
    });

    it('namesShopBeside: the nearest shop name to the amount must be this shop\'s', () => {
        const tesco = findGroceryShop('Tesco')!;
        expect(namesShopBeside('Tesco £1.45', tesco, 145)).toBe(true);
        expect(namesShopBeside('Asda £1.40', tesco, 140)).toBe(false);
        expect(namesShopBeside("Sainsbury's £1.45 Tesco £1.50", tesco, 145)).toBe(false);
        expect(namesShopBeside('£1.45', tesco, 145)).toBe(false);
    });
});

describe('groceryPrice: what it will not do', () => {
    it('an unknown shop, or a country outside GB, makes no request and gives no price', async () => {
        const w = world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], readings: () => [reading()] });
        expect(await w.run('milk', 'Corner Shop')).toBeNull();
        expect(await w.run('milk', 'Tesco', { country: 'NG' })).toBeNull();
        expect(await w.run('my girlfriend', 'Tesco')).toBeNull();
        expect(w.bodies).toHaveLength(0);
    });

    it('no product page in the search: no extract, no model call, no price', async () => {
        const w = world({ found: [{ url: 'https://www.tesco.com/groceries/en-GB/search?query=milk' }], readings: () => [reading()] });
        expect(await w.run('semi skimmed milk', 'Tesco')).toBeNull();
        expect(w.bodies.map((b) => b.url)).toEqual(['https://api.parallel.ai/v1/search']);
        expect(w.modelCalls).toHaveLength(0);
    });

    it('a search or model failure is thrown as a failure, never read as "no price"', async () => {
        await expect(world({ found: [], searchStatus: 500 }).run('milk', 'Tesco')).rejects.toBeInstanceOf(GroceryLookupFailed);
        await expect(world({ found: [], searchStatus: 402 }).run('milk', 'Tesco')).rejects.toMatchObject({ kind: 'payment_required', status: 402 });
        await expect(world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], readings: () => null }).run('semi skimmed milk', 'Tesco'))
            .rejects.toMatchObject({ kind: 'model' });
    });

    it('keeps to the deadline: a hung search ends as a timeout failure', async () => {
        const t0 = Date.now();
        await expect(world({ found: [], hangSearch: true }).run('milk', 'Tesco', { deadlineMs: 200 })).rejects.toMatchObject({ kind: 'timeout' });
        expect(Date.now() - t0).toBeLessThan(2_000);
        expect(OVERALL_DEADLINE_MS).toBe(15_000);
        expect(GROCERY_DEADLINE_MS).toBe(30_000);
    });

    it('a page read is given GROCERY_PAGE_READ_TIMEOUT_MS (Parallel is told a second less), not the 5 s that lost Tesco pages', async () => {
        const w = world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], readings: () => [reading()] });
        await w.run('semi skimmed milk', 'Tesco', { nowMs: Date.now() });
        const extract = w.bodies.find((b) => b.url.endsWith('/v1/extract'))!;
        expect(GROCERY_PAGE_READ_TIMEOUT_MS).toBe(25_000);
        expect(extract.body.advanced_settings.fetch_policy.timeout_seconds).toBe(24);
    });
});

describe('what leaves for Parallel', () => {
    it('only the item words, the shop and the country; a phone, an account number, an email or a person never do', async () => {
        const w = world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], readings: () => [reading()] });
        await w.run('semi skimmed milk for my mum 07700 900123 12345678 jo@example.com', 'Tesco');
        const wire = JSON.stringify(w.bodies.map((b) => b.body));
        expect(wire).not.toMatch(/07700|900123|12345678|example\.com|\bmum\b|\[(?:number|phone|email)\]/);
        const search = w.bodies.find((b) => b.url.endsWith('/v1/search'))!.body;
        expect(search.search_queries).toEqual(['semi skimmed milk Tesco', 'semi skimmed milk Tesco price']);
        expect(search.advanced_settings).toEqual({
            location: 'gb', max_results: 10, source_policy: { include_domains: ['tesco.com', ...GROCERY_COMPARISON_DOMAINS] },
        });
        expect(Object.keys(search).sort()).toEqual(['advanced_settings', 'max_chars_total', 'mode', 'objective', 'search_queries']);
    });

    it('the page read asks for a copy at most a day old and never a cached fallback', async () => {
        const w = world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], readings: () => [reading()] });
        await w.run('semi skimmed milk', 'Tesco');
        const extract = w.bodies.find((b) => b.url.endsWith('/v1/extract'))!.body;
        expect(extract.advanced_settings.fetch_policy).toMatchObject({ max_age_seconds: PRICE_MAX_AGE_SECONDS, disable_cache_fallback: true });
        expect(PRICE_MAX_AGE_SECONDS).toBe(86_400);
        expect(extract.urls).toEqual([fixture.pages['tesco-clubcard'].url]);
    });

    it('the payload builder reads only its three inputs', () => {
        const p = buildGrocerySearchPayload('milk', findGroceryShop('tesco')!, 'GB');
        expect(JSON.stringify(p)).not.toMatch(/undefined|null/);
    });
});

describe('the code checks on their own', () => {
    it('plainShelfPrice blanks the loyalty and multibuy parts before it reads a shelf price', () => {
        expect(plainShelfPrice('£2.00 Clubcard Price £2.50', 250, 'clubcard')).toBe(true);
        expect(plainShelfPrice('£2.00 Clubcard Price £2.50', 200, 'clubcard')).toBe(false);
        expect(plainShelfPrice('Any 2 for £4 Clubcard Price', 400, 'clubcard')).toBe(false);
        expect(plainShelfPrice('Meal deal £3.85', 385, null)).toBe(false);
        expect(plainShelfPrice('£1.75 Nectar Price £1.25', 175, 'nectar')).toBe(false);
        expect(plainShelfPrice('£1.75 Nectar Price £1.25', 125, 'nectar')).toBe(false);
        expect(plainShelfPrice('Was £3.00 now £2.50', 250, null)).toBe(true);
        expect(plainShelfPrice('Was £3.00 now £2.50', 300, null)).toBe(false);
    });

    it('offerNotCurrent reads end and start dates in the forms shops print', () => {
        expect(offerNotCurrent('Offer valid for delivery from 15/10/2026 until 04/11/2026', TODAY)).toBe(true);
        expect(offerNotCurrent('Offer valid for delivery from 05/11/2026 until 25/11/2026', TODAY)).toBe(false);
        expect(offerNotCurrent('Nectar Prices end 11/11/2026', TODAY)).toBe(true);
        expect(offerNotCurrent('Ends 12th November 2026', TODAY)).toBe(false);
        expect(offerNotCurrent('Ends 2 Nov', TODAY)).toBe(true);
        expect(offerNotCurrent('Offer starts 20/11/26', TODAY)).toBe(true);
        expect(offerNotCurrent('£2.00 Clubcard Price', TODAY)).toBe(false);
    });

    it('findGroceryShop knows the grocers by the names people and banks use, and nothing else', () => {
        expect(findGroceryShop('TESCO')?.key).toBe('tesco');
        expect(findGroceryShop('Sainsbury’s Local')?.key).toBe('sainsburys');
        expect(findGroceryShop('sainsburys')?.scheme).toBe('nectar');
        expect(findGroceryShop('M&S Food')?.key).toBe('mands');
        expect(findGroceryShop('Pret')).toBeNull();
    });
});

describe('rework round 1: offer dates and where the loyalty line sits', () => {
    const milkLines = (dateLine: string) => `# Tesco British Semi Skimmed Milk 2.272L, 4 Pints\n£2.00 Clubcard Price £2.50\n£0.88/litre\n${dateLine}\nAdd`;
    const regularOnly = async (pageKey: PageKey) => {
        const w = world({ found: [pageKey], readable: [pageKey], readings: () => [reading()] });
        return w.run('semi skimmed milk', 'Tesco');
    };

    it('"from 15/10/2026 - 04/11/2026" reads 04/11/2026 as the end: ended on 12 Nov, so the regular £2.50 only', async () => {
        const e = await regularOnly(tescoMilk('dash', milkLines('Offer valid for delivery from 15/10/2026 - 04/11/2026')));
        expect(e?.amountMinor).toBe(250);
        expect(e?.loyaltyMinor).toBeUndefined();
        expect(e?.loyaltyScheme).toBeUndefined();
    });

    it('"Offer ends 04/11" (no year) is this year\'s 4 Nov: ended, regular £2.50 only', async () => {
        const e = await regularOnly(tescoMilk('noyear', milkLines('Offer ends 04/11')));
        expect(e?.amountMinor).toBe(250);
        expect(e?.loyaltyMinor).toBeUndefined();
    });

    it('a date-like token on an offer line that cannot be read, or whose role is not clear, drops the loyalty price', async () => {
        for (const line of ['Offer valid 31/02/2026', 'Offer valid for delivery 05/11/2026 25/11/2026', 'Clubcard Price offer 13/45']) {
            const e = await regularOnly(tescoMilk(line, milkLines(line)));
            expect(e?.amountMinor, line).toBe(250);
            expect(e?.loyaltyMinor, line).toBeUndefined();
        }
    });

    it('a current offer in each new form keeps the Clubcard price', async () => {
        for (const line of ['Offer valid for delivery from 05/11/2026 - 25/11/2026', 'Offer ends 25/11', 'Offer valid until 25 Nov']) {
            const e = await regularOnly(tescoMilk(`ok ${line}`, milkLines(line)));
            expect(e?.loyaltyMinor, line).toBe(200);
        }
    });

    it('a neighbour\'s "£1.20 Clubcard Price £1.45" further down the page never attaches to this product', async () => {
        const page = tescoMilk('neighbour', [
            '# Tesco British Semi Skimmed Milk 2.272L, 4 Pints', '£2.50', '£0.88/litre', 'Quantity', 'Add',
            'Product description', 'Pasteurised semi skimmed milk.', 'Storage: keep refrigerated.', '£1.20 Clubcard Price £1.45',
        ].join('\n'));
        const w = world({ found: [page], readable: [page], readings: () => [reading({ loyaltyPrice: 1.2, loyaltyText: '£1.20 Clubcard Price' })] });
        const e = await w.run('semi skimmed milk', 'Tesco');
        expect(e?.amountMinor).toBe(250);
        expect(e?.loyaltyMinor).toBeUndefined();
    });

    it('a copy dated after today is seen today, never on a future day', async () => {
        const w = world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], acquiredAt: '2026-11-14T08:00:00Z', readings: () => [reading()] });
        expect((await w.run('semi skimmed milk', 'Tesco'))?.seenDay).toBe(TODAY);
    });

    it('offerNotCurrent: ranges, no-year dates and unreadable dates', () => {
        expect(offerNotCurrent('Offer valid for delivery from 15/10/2026 - 04/11/2026', TODAY)).toBe(true);
        expect(offerNotCurrent('Offer valid 01/11/2026 to 30/11/2026', TODAY)).toBe(false);
        expect(offerNotCurrent('Offer ends 04/11', TODAY)).toBe(true);
        expect(offerNotCurrent('Offer ends 30/11', TODAY)).toBe(false);
        expect(offerNotCurrent('Offer valid 31/02/2026', TODAY)).toBe(true);
        expect(offerNotCurrent('Offer runs 20/11/2026', TODAY)).toBe(true); // a date with no clear role
        expect(offerNotCurrent('£0.15/100g', TODAY)).toBe(false);
        expect(offerNotCurrent('Best before 01/11/2026', TODAY)).toBe(false); // not an offer line
    });
});

describe('a known brand written with a possessive is part of the product (found by the live check, 17 Nov 2026)', () => {
    it('groceryQuery keeps the brand, and still takes any other leading possessive off as a person\'s', () => {
        expect(groceryQuery("McVitie's digestives 400g")).toBe("McVitie's digestives 400g");
        expect(groceryQuery("some Kellogg's cornflakes")).toBe("Kellogg's cornflakes");
        expect(groceryQuery("Ben & Jerry's ice cream")).toBe("Ben & Jerry's ice cream");
        expect(groceryQuery("Jacob's cream crackers")).toBe("Jacob's cream crackers");
        // Not brands: a person's, as before.
        expect(groceryQuery("Tom's yoghurts")).toBe('yoghurts');
        expect(groceryQuery("Jacob's cake")).toBe('cake'); // "Jacob's" is the brand only before its own products
        expect(groceryQuery("Siobhan's cake")).toBe('cake');
        // A brand alone names no product.
        expect(groceryQuery("Kellogg's")).toBe('');
    });

    it('a branded item is never priced from another brand\'s product, or the shop\'s own', async () => {
        const read = (title: string) => world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], readings: () => [reading({ title })] }).run("McVitie's digestives 400g", 'Tesco');
        // The live case: Tesco's own digestives at 65p answered a McVitie's line.
        expect(await read('Tesco Digestive Biscuits 400G')).toBeNull();
        expect(await read('Fox\'s Digestives 400G')).toBeNull();
        expect(await read("McVitie's Digestives The Original 400G")).not.toBeNull();
        expect(await read('Mcvities Digestives 400G')).not.toBeNull(); // the brand written without its apostrophe
    });

    it('a brand written without a possessive (Heinz, Lurpak) is required in the product\'s name too', async () => {
        const read = (item: string, title: string) => world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], readings: () => [reading({ title })] }).run(item, 'Tesco');
        expect(await read('heinz baked beans', 'Tesco Baked Beans In Tomato Sauce 4X420g')).toBeNull();
        expect(await read('heinz baked beans', 'Branston Baked Beans 4X410g')).toBeNull();
        expect(await read('heinz baked beans', 'Heinz Baked Beanz 4 X 415G')).not.toBeNull();
        expect(await read('lurpak spreadable', 'Tesco Spreadable Slightly Salted 500G')).toBeNull();
        expect(await read('lurpak spreadable', 'Lurpak Spreadable Slightly Salted Butter 500G')).not.toBeNull();
        expect(await read('coca cola zero', 'Coca-Cola Zero Sugar 8 X 330Ml')).not.toBeNull(); // written with or without the hyphen
        expect(await read('pg tips tea bags', 'Yorkshire Tea 160 Tea Bags')).toBeNull();
    });

    it('a brand word never stands for a kind of food: a plain item still matches any brand\'s product', async () => {
        const read = (item: string, title: string) => world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], readings: () => [reading({ title })] }).run(item, 'Tesco');
        expect(await read('baked beans', 'Heinz Baked Beanz 4 X 415G')).not.toBeNull();
        expect(await read('spreadable butter', 'Lurpak Spreadable Slightly Salted Butter 500G')).not.toBeNull();
        for (const w of ['plenty', 'finish', 'comfort', 'kettle', 'birds', 'velvet', 'clover']) expect(PLAIN_GROCERY_BRANDS, w).not.toContain(w);
        for (const b of PLAIN_GROCERY_BRANDS) expect(['milk', 'bread', 'eggs', 'butter', 'cheese', 'tea', 'coffee', 'beans', 'rice', 'pasta', 'sugar', 'water', 'juice', 'crisps', 'chocolate', 'cereal'], b).not.toContain(b);
    });

    it('an item with no brand is matched as before', async () => {
        const read = (title: string) => world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], readings: () => [reading({ title })] }).run('digestives 400g', 'Tesco');
        expect(await read('Tesco Digestive Biscuits 400G')).not.toBeNull();
    });
});

describe('a container or measure is never searched in place of the thing (found by the live check, 17 Nov 2026)', () => {
    it('"a loaf of bread" is bread; "2 pints of milk" is milk, with its size', () => {
        for (const [typed, searched] of [
            ['a loaf of bread', 'bread'], ['tin of heinz beans', 'heinz beans'], ['bottle of coke', 'coke'], ['a pack of bananas', 'bananas'],
            ['bag of sugar', 'sugar'], ['big bag of rice', 'rice'], ['two tins of tomatoes', 'tomatoes'], ['box of eggs', 'eggs'],
            ["tin of McVitie's biscuits", "McVitie's biscuits"],
            ['2 pints of milk', 'milk 2 pints'], ['a pint of milk', 'milk 1 pint'], ['2 litres of coke', 'coke 2 litres'], ['500g of mince', 'mince 500g'],
        ] as const) expect(groceryQuery(typed), typed).toBe(searched);
        expect(withoutContainer('half a pint of cream')).toBe('cream 0.5 pint');
    });

    it('a thing that only looks like one is left alone', () => {
        for (const same of ['milk', 'pot noodle', 'semi skimmed milk 2.272l', 'free range eggs 12 pack', 'bag']) expect(groceryQuery(same), same).toBe(same);
        expect(withoutContainer('a bag of')).toBe('a bag of'); // nothing after "of"
    });
});

describe('rework round 1: a person\'s name never leaves', () => {
    it('groceryQuery("Tom\'s yoghurts") searches "yoghurts", and no name reaches Parallel or the model', async () => {
        expect(groceryQuery("Tom's yoghurts")).toBe('yoghurts');
        const w = world({ found: ['tesco-clubcard'], readable: ['tesco-clubcard'], readings: () => [] });
        await w.run("Tom's yoghurts", 'Tesco');
        const wire = [...w.bodies.map((b) => JSON.stringify(b.body)), ...w.modelCalls.map((c) => c.user)].join(' ');
        expect(wire).toContain('yoghurts');
        expect(wire).not.toMatch(/\bTom\b/);
    });
});


describe('one product is read once, whatever address the search gives it (found by the live check, 17 Nov 2026)', () => {
    it('Tesco\'s /groceries/ and /shop/ copies of one product take one page slot, so the second slot reads another product', async () => {
        const milk = fixture.pages['tesco-clubcard'];
        const shopCopy = milk.url.replace('/groceries/en-GB/', '/shop/en-GB/');
        const w = world({ found: ['tesco-clubcard', { url: shopCopy }, 'tesco-multibuy'], readable: ['tesco-clubcard'], readings: () => [reading()] });
        await w.run('semi skimmed milk', 'Tesco');
        const extract = w.bodies.find((b) => b.url.endsWith('/v1/extract'))!;
        expect(extract.body.urls).toEqual([milk.url, fixture.pages['tesco-multibuy'].url]);
    });

    it('the key is the product number when there is one, else the path', () => {
        expect(productPageKey('https://www.tesco.com/groceries/en-GB/products/254889250')).toBe(productPageKey('https://www.tesco.com/shop/en-GB/products/254889250/'));
        expect(productPageKey('https://www.asda.com/groceries/product/x/x/5832636')).toBe(productPageKey('https://www.asda.com/groceries/product/undefined/asda-chicken-breast-fillets-600g/5832636'));
        expect(productPageKey('https://www.tesco.com/groceries/en-GB/products/254889250')).not.toBe(productPageKey('https://www.tesco.com/groceries/en-GB/products/323643868'));
        expect(productPageKey('https://www.sainsburys.co.uk/gol-ui/product/lurpak-500g')).not.toBe(productPageKey('https://www.sainsburys.co.uk/gol-ui/product/lurpak-250g'));
        expect(productPageKey('https://www.lidl.co.uk/p/woodcote-6-large-free-range-eggs/p10006472')).not.toBe(productPageKey('https://www.lidl.co.uk/p/woodcote-6-very-large-free-range-eggs/p10006473'));
    });
});

describe('a size the page contradicts is another product (found by the live check, 17 Nov 2026)', () => {
    const ALDI_PINT = ['# British Whole Milk 3.7% Fat', '568 ml (£1.50/1 L)', '(£1.50/1 L)', '£0.85', '## Product Details'].join('\n');
    const ALDI_2L = ['# Filtered British Whole Milk', '2 l (£0.85/1 L)', '(£0.85/1 L)', '£1.69'].join('\n');

    it('reads pack sizes, never a unit price', () => {
        expect(packSizes('Tesco British Semi Skimmed Milk 2.272L, 4 Pints')).toEqual({ volume: [2272, 2273], weight: [] });
        expect(packSizes('Heinz Baked Beans 4X415g')).toEqual({ volume: [], weight: [415] });
        expect(packSizes('568 ml (£1.50/1 L)')).toEqual({ volume: [568], weight: [] });
        expect(packSizes('£0.74 £0.09 per 100g')).toEqual({ volume: [], weight: [] });
        expect(packSizes('Coca-Cola Zero Sugar 8 X 330Ml')).toEqual({ volume: [330], weight: [] });
        expect(packSizes('PG Tips 160 tea bags')).toEqual({ volume: [], weight: [] });
    });

    it('"whole milk 2 pints": a 568 ml page and a 2 litre page are refused; a 1.136L page is not', () => {
        expect(sizeDiffers('whole milk 2 pints', 'British Whole Milk 3.7% Fat', ALDI_PINT, 3)).toBe(true);
        expect(sizeDiffers('whole milk 2 pints', 'Filtered British Whole Milk', ALDI_2L, 3)).toBe(true);
        expect(sizeDiffers('whole milk 2 pints', 'Tesco British Whole Milk 1.136L, 2 Pints', '£1.30', 0)).toBe(false);
        expect(sizeDiffers('semi skimmed milk 2.272l', 'Tesco British Semi Skimmed Milk 2.272L, 4 Pints', '£1.75', 0)).toBe(false);
    });

    it('no size in the item, or none on the page, or another kind of size: not refused for it', () => {
        expect(sizeDiffers('whole milk', 'British Whole Milk', ALDI_PINT, 3)).toBe(false);
        expect(sizeDiffers('whole milk 2 pints', 'British Whole Milk', 'Fresh and tasty\n£0.85', 1)).toBe(false);
        expect(sizeDiffers('cheddar 400g', 'Mature Cheddar 1L', '£3.20', 0)).toBe(false);
        expect(sizeDiffers('chicken breast fillets 650g', 'ASDA Chicken Breast Fillets 600g', '£4.60', 0)).toBe(true);
    });

    it('through groceryPrice: the model calling the 568 ml page "2 pints" gets no price', async () => {
        const page = tescoMilk('pint', ['# Tesco British Whole Milk 568Ml, 1 Pint', '£0.85', '£1.50/litre'].join('\n'));
        const w = world({
            found: [page], readable: [page],
            readings: () => [reading({ title: 'Tesco British Whole Milk 2 Pints', price: 0.85, priceText: '£0.85', loyaltyPrice: null, loyaltyText: null })],
        });
        expect(await w.run('whole milk 2 pints', 'Tesco')).toBeNull();
        expect(w.events.some((e) => e.stage === 'reading' && e.outcome === 'wrong_item')).toBe(true);
    });
});

describe('Lidl and other shops (found by the live check, 17 Nov 2026)', () => {
    it('a comparison page for another shop\'s own brand is not read', () => {
        const lidl = findGroceryShop('Lidl')!;
        expect(anotherShopsOwn('ASDA British Whole Milk (6pts) - Compare Prices', lidl)).toBe(true);
        expect(anotherShopsOwn("Sainsbury's Soft Medium Sliced White Bread (800g)", lidl)).toBe(true);
        expect(anotherShopsOwn('Warburtons Medium Sliced White Bread Loaf (400g)', lidl)).toBe(false);
        expect(anotherShopsOwn('Tesco British Whole Milk (568ml, 1pt)', findGroceryShop('Tesco')!)).toBe(false);
    });

    it('pages with no amount at all ("See in store for price") are not sent to the model', async () => {
        const page = tescoMilk('instore', ['# Woodcote 6 Large Free Range Eggs', 'See in store for price'].join('\n'));
        const w = world({ found: [page], readable: [page], readings: () => [reading()] });
        expect(await w.run('free range eggs', 'Tesco')).toBeNull();
        expect(w.modelCalls).toHaveLength(0);
    });
});

describe('Tesco buylists are not product pages (found by the live check, 17 Nov 2026)', () => {
    it('a /buylists/ promotion page is not read as the product', async () => {
        const w = world({ found: [{ url: 'https://www.tesco.com/shop/en-GB/buylists/arla-lurpak-spreadable-21tw48/arla' }], readings: () => [reading()] });
        expect(await w.run('Lurpak spreadable 500g', 'Tesco')).toBeNull();
        expect(w.bodies.some((b) => b.url.endsWith('/v1/extract'))).toBe(false);
    });
});
