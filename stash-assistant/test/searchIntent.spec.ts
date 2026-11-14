// Task 9.5. The first part is ported from __tests__/shoppingIntent.test.ts at 1b789c56 (the cases for the functions ported to
// src/search/intent.ts and the isSearchableQuery cases), adapted: no affordability engine here, so a request carries ONLY a typed
// cap (the app's "suggested ceiling" cases become "no cap at all"), and the market is the person's country code. Left out with
// the code they test: impactFor*, refineTemplateFor, shoppingRequestFromResult, impactFromResult, pilotCountryFor,
// verdictMoneyChanged (app screen code). The second part is new: recipient-aware item words and typed find sentences.
import { describe, expect, it } from 'vitest';
import { isSearchableQuery } from '../src/search/contract';
import {
    buildShoppingRequest,
    findRequestFromText,
    itemFromPhrase,
    majorToMinor,
    maskForSearch,
    parseAffordabilityData,
    sanitizeShoppingQuery,
    withoutPeople,
    type AtlasAffordabilityData,
} from '../src/search/intent';

const atlas = (over: Partial<AtlasAffordabilityData> = {}): AtlasAffordabilityData => ({
    price: null,
    item_query: 'headphones',
    item_label: 'headphones',
    ...over,
});

function build(a: AtlasAffordabilityData | null, extra: { currencyCode?: string; country?: string } = {}) {
    return buildShoppingRequest({ atlas: a, currencyCode: extra.currencyCode ?? 'GBP', country: extra.country ?? 'GB' });
}

function search(r: ReturnType<typeof build>) {
    if (r.kind !== 'search') throw new Error(`expected search, got skip:${r.reason}`);
    return r.request;
}

describe('parseAffordabilityData', () => {
    it('parses an OLD reply (price/item_query/item_label only) with every new field null', () => {
        const d = parseAffordabilityData({ price: 23.5, item_query: 'deliveroo', item_label: 'Deliveroo' });
        expect(d).toEqual({
            price: 23.5, item_query: 'deliveroo', item_label: 'Deliveroo',
            price_min: null, price_max: null, price_max_inclusive: null,
            intent: null, must_haves: null, condition: null,
        });
    });

    it('parses the new fields and rejects junk defensively', () => {
        const d = parseAffordabilityData({
            price: 'abc', item_query: 'x', item_label: null,
            price_min: '30', price_max: -5, price_max_inclusive: 'yes',
            intent: 'Browse-Later', must_haves: ['wireless', 'wireless', 7, '  USB-C  '], condition: 'refurbished',
        });
        expect(d).toMatchObject({
            price: null, price_min: 30, price_max: null, price_max_inclusive: null,
            intent: 'browse_later', must_haves: ['wireless', 'USB-C'], condition: 'refurbished_ok',
        });
    });

    it('returns null for no object', () => {
        expect(parseAffordabilityData(null)).toBeNull();
        expect(parseAffordabilityData('x')).toBeNull();
    });
});

describe('money in minor units', () => {
    it('is currency-aware (OMR has 3 decimals) and never produces zero or NaN', () => {
        expect(majorToMinor(49.99, 'GBP')).toBe(4999);
        expect(majorToMinor(0.29, 'GBP')).toBe(29);
        expect(majorToMinor(12.345, 'OMR')).toBe(12345);
        expect(majorToMinor(0, 'GBP')).toBeNull();
        expect(majorToMinor(NaN, 'GBP')).toBeNull();
        expect(majorToMinor('x', 'GBP')).toBeNull();
    });
});

describe('buildShoppingRequest — stated ranges', () => {
    it('"under £50" is an EXCLUSIVE cap', () => {
        const r = search(build(atlas({ price_max: 50, price_max_inclusive: false })));
        expect(r.priceMax).toEqual({ minor: 5000, inclusive: false });
        expect(r.budgetSource).toBe('stated');
        expect(r.priceMin).toBeNull();
    });

    it('"up to £50" is inclusive', () => {
        const r = search(build(atlas({ price_max: 50, price_max_inclusive: true })));
        expect(r.priceMax).toEqual({ minor: 5000, inclusive: true });
    });

    it('an unstated inclusivity is exclusive — never shows a result over the cap', () => {
        expect(search(build(atlas({ price_max: 50 }))).priceMax?.inclusive).toBe(false);
    });

    it('"£30–£50" keeps both bounds', () => {
        const r = search(build(atlas({ price_min: 30, price_max: 50, price_max_inclusive: true })));
        expect(r.priceMin).toEqual({ minor: 3000, inclusive: true });
        expect(r.priceMax).toEqual({ minor: 5000, inclusive: true });
    });

    it('an impossible range (min ≥ max) drops the min and keeps the cap', () => {
        const r = search(build(atlas({ price_min: 80, price_max: 50 })));
        expect(r.priceMin).toBeNull();
        expect(r.priceMax?.minor).toBe(5000);
    });

    it('"around £50" (a lone price on a find request) is a visible inclusive suggested cap — no widening', () => {
        const r = search(build(atlas({ price: 50, intent: 'find' })));
        expect(r.priceMax).toEqual({ minor: 5000, inclusive: true });
        expect(r.budgetSource).toBe('suggested');
    });

    it('converts OMR to baisa', () => {
        const r = search(build(atlas({ price_max: 12.5, price_max_inclusive: true }), { currencyCode: 'OMR', country: 'OM' }));
        expect(r.priceMax?.minor).toBe(12500);
        expect(r.country).toBe('OM');
    });

    it('a stated range searches as stated; no range searches with no cap at all (adapted: nothing is borrowed)', () => {
        const r = search(build(atlas({ price_max: 50, price_max_inclusive: false })));
        expect(r.budgetSource).toBe('stated');
        const open = search(build(atlas()));
        expect(open.priceMax).toBeNull();
        expect(open.budgetSource).toBe('unknown');
    });
});

describe('buildShoppingRequest — evaluate intent', () => {
    it('the purchase price of an evaluate request is NOT a search cap (adapted: and no other cap is made up)', () => {
        const r = search(build(atlas({ price: 400, intent: 'evaluate' })));
        expect(r.intent).toBe('evaluate');
        expect(r.priceMax).toBeNull();
        expect(r.budgetSource).toBe('unknown');
    });

    it('infers evaluate from a lone price with no intent', () => {
        expect(search(build(atlas({ price: 400 }))).intent).toBe('evaluate');
    });
});

describe('buildShoppingRequest — other', () => {
    it('skips with nothing to search for, or an unplaceable market', () => {
        expect(build(atlas({ item_query: null, item_label: null }))).toEqual({ kind: 'skip', reason: 'no_query' });
        expect(build(atlas(), { currencyCode: 'XX', country: 'Nowhere' })).toEqual({ kind: 'skip', reason: 'unsupported_market' });
    });

    it('carries must-haves, condition and a sanitized query, never finances', () => {
        const r = search(build(atlas({ item_query: 'wireless headphones under £50', must_haves: ['wireless'], condition: 'used_ok', price_max: 50 })));
        expect(r.query).toBe('wireless headphones');
        expect(r.mustHaves).toEqual(['wireless']);
        expect(r.condition).toBe('used_ok');
        expect(Object.keys(r).sort()).toEqual(['budgetSource', 'condition', 'country', 'currency', 'intent', 'mustHaves', 'priceMax', 'priceMin', 'quantity', 'query', 'v']);
        expect(r.country).toBe('GB');
    });

    it('sanitizeShoppingQuery strips price words and leading articles', () => {
        expect(sanitizeShoppingQuery('a watch')).toBe('watch');
        expect(sanitizeShoppingQuery('trainers £30-£50')).toBe('trainers');
        expect(sanitizeShoppingQuery(null, 'New Balance trainers')).toBe('New Balance trainers');
        expect(sanitizeShoppingQuery('', null)).toBe('');
    });
});

describe('a request with no product in it', () => {
    it('is not searchable when it only names a person or a vague word', () => {
        for (const q of ['Girlfriend', 'my girlfriend', 'gift', 'a present for her', 'something nice', 'mum']) {
            expect(isSearchableQuery(q)).toBe(false);
        }
    });

    it('is searchable once a product is named, even beside a person', () => {
        for (const q of ['bag', 'kids shoes', "women's bag", 'baby monitor', 'gift box', 'Girlfriend Collective leggings']) {
            expect(isSearchableQuery(q)).toBe(true);
        }
    });

    it('buildShoppingRequest does not search a person or "a gift" (new: the app checked this in its edge function)', () => {
        expect(build(atlas({ item_query: 'my girlfriend', item_label: null }))).toEqual({ kind: 'skip', reason: 'no_query' });
    });
});

// ── New in task 9.5 ──────────────────────────────────────────────────────────

describe('itemFromPhrase: who it is for is not the item', () => {
    it.each([
        ['a bag for my girlfriend', 'bag'],
        ['my girlfriend a new bag', 'bag'],
        ['her some shoes', 'shoes'],
        ["my mum's birthday present", ''],
        ['running shoes', 'running shoes'],
        ['an air fryer', 'air fryer'],
        ['headphones up to £70', 'headphones'],
        ['iphone 15 for my brother', 'iphone 15'],
        ['a gift for her', ''],
        ['my girlfriend', ''],
        ['make up remover', 'make up remover'],
    ])('%j → %j', (phrase, item) => {
        expect(itemFromPhrase(phrase)).toBe(item);
    });
});

describe('findRequestFromText: only a typed cap shapes the search', () => {
    const find = (text: string, currency = 'GBP', country = 'GB') => findRequestFromText({ text, currency, country });
    const req = (text: string) => search(find(text));

    it('"find me running shoes under £60": exclusive typed cap', () => {
        const r = req('find me running shoes under £60');
        expect(r.query).toBe('running shoes');
        expect(r.priceMax).toEqual({ minor: 6000, inclusive: false });
        expect(r.budgetSource).toBe('stated');
    });

    it('"any good headphones up to £40": inclusive typed cap', () => {
        const r = req('any good headphones up to £40');
        expect(r.query).toBe('headphones');
        expect(r.priceMax).toEqual({ minor: 4000, inclusive: true });
    });

    it('"where\'s cheapest for an air fryer": no cap at all', () => {
        const r = req("where's cheapest for an air fryer");
        expect(r.query).toBe('air fryer');
        expect(r.priceMax).toBeNull();
        expect(r.priceMin).toBeNull();
        expect(r.budgetSource).toBe('unknown');
    });

    it('"find a bag for my girlfriend, £30-£50": both bounds, and the item is the bag', () => {
        const r = req('find a bag for my girlfriend, £30-£50');
        expect(r.query).toBe('bag');
        expect(r.priceMin).toEqual({ minor: 3000, inclusive: true });
        expect(r.priceMax).toEqual({ minor: 5000, inclusive: true });
        expect(r.budgetSource).toBe('stated');
    });

    it('"between £30 and £50" is a range', () => {
        const r = req('find me a kettle between £30 and £50');
        expect(r.query).toBe('kettle');
        expect([r.priceMin?.minor, r.priceMax?.minor]).toEqual([3000, 5000]);
    });

    it('"around £50" is enforced but marked suggested (it never goes to Parallel)', () => {
        const r = req('find me headphones around £50');
        expect(r.priceMax).toEqual({ minor: 5000, inclusive: true });
        expect(r.budgetSource).toBe('suggested');
    });

    it('a cap in another currency is not turned into a cap (FAIL-SAFE: skip and ask)', () => {
        expect(find('find me shoes under $60')).toEqual({ kind: 'skip', reason: 'foreign_currency' });
        expect(find('find me shoes under £60', 'NGN', 'NG')).toEqual({ kind: 'skip', reason: 'foreign_currency' });
    });

    it('a stray amount that no phrase reads is not guessed into a cap', () => {
        expect(find('find me shoes, I have £60 left')).toEqual({ kind: 'skip', reason: 'unclear_amount' });
    });

    it('a request that only names a person is a skip, never a search', () => {
        expect(find('find something for my girlfriend')).toEqual({ kind: 'skip', reason: 'no_query' });
    });

    it('an account number, phone or email in the sentence never reaches the query', () => {
        const r = req('find me a phone case 07700 900123 jo@example.com 12345678');
        expect(r.query).toBe('phone case');
        expect(JSON.stringify(r)).not.toMatch(/07700|900123|example|12345678|\[(?:number|phone|email)\]/);
    });

    it('maskForSearch drops account-like text instead of sending a "[number]" word', () => {
        expect(maskForSearch('milk 40-12-34 12345678')).toBe('milk');
    });
});

describe('rework round 1: a person\'s name is never the item', () => {
    const find = (text: string) => findRequestFromText({ text, currency: 'GBP', country: 'GB' });
    it.each([
        ['find Sarah Jones a bag under £50', 'bag'],
        ['get Tom a scarf up to £20', 'scarf'],
        ['find Priya some trainers under £60', 'trainers'],
        ['find sarah jones a bag under £50', 'bag'],
        ["find Tom's girlfriend a necklace", 'necklace'],
        ["find Sarah's son some football boots", 'football boots'],
    ])('%j searches %j', (text, query) => {
        const r = find(text);
        expect(r.kind === 'search' ? r.request.query : r).toBe(query);
    });

    it.each([
        'find Sarah a birthday present under £30',
        'get Tom something nice',
        'find Sarah Jones a gift',
        "find Priya's christmas present",
    ])('%j names no product: skipped, nothing searched', (text) => {
        expect(find(text)).toEqual({ kind: 'skip', reason: 'no_query' });
    });

    it('kinds of product keep their possessive; brand names stay whole', () => {
        expect(itemFromPhrase("women's running shoes")).toBe("women's running shoes");
        expect(itemFromPhrase("kids' wellies")).toBe('kids wellies');
        expect(withoutPeople('New Balance trainers')).toBe('New Balance trainers');
        expect(withoutPeople("Sarah's bag")).toBe('bag');
        expect(withoutPeople('Sarah Jones a bag')).toBe('bag');
    });

    it('a model\'s item with a name in front of it is cut before a request is built', () => {
        const r = build(atlas({ item_query: "Sarah's new laptop bag", item_label: null }));
        expect(r.kind === 'search' ? r.request.query : r).toBe('new laptop bag');
        expect(build(atlas({ item_query: 'Tom a present', item_label: null }))).toEqual({ kind: 'skip', reason: 'no_query' });
    });
});

describe('rework round 1: a name before a describing word', () => {
    it.each([['get Tom nice socks', 'socks'], ['find Sarah cheap headphones under £40', 'headphones']])('%j searches %j', (text, query) => {
        const r = findRequestFromText({ text, currency: 'GBP', country: 'GB' });
        expect(r.kind === 'search' ? r.request.query : r).toBe(query);
    });
});

describe('rework round 1: describing words alone do not eat the item', () => {
    it.each([['find headphones good enough for running', 'headphones good enough'], ['find running shoes cheap', 'running shoes']])('%j searches %j', (text, query) => {
        const r = findRequestFromText({ text, currency: 'GBP', country: 'GB' });
        expect(r.kind === 'search' ? r.request.query : r).toBe(query);
    });
});
