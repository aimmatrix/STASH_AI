import { queryKeywords, scopesForQuery } from '../supabase/functions/_shared/shoppingKeywords';
import { SEARCH_SCOPES } from '../supabase/functions/_shared/shoppingPipeline';
import {
    MIN_SAVED_OPTIONS,
    readSaved,
    reusableOptions,
    savedKey,
    savedModeFrom,
    savedUntil,
    writeSaved,
    type SavedResult,
} from '../supabase/functions/_shared/shoppingSaved';
import type { ShoppingOfferV1, ShoppingRequestV1 } from '../supabase/functions/_shared/shoppingContract';

const NOW = Date.parse('2026-11-06T10:00:00Z');

function request(over: Partial<ShoppingRequestV1> = {}): ShoppingRequestV1 {
    return {
        v: 1, intent: 'find', query: 'bag', mustHaves: [], quantity: 1, priceMin: null,
        priceMax: { minor: 6000, inclusive: true }, currency: 'GBP', country: 'GB', condition: 'new', budgetSource: 'stated',
        ...over,
    };
}

function offer(totalMinor: number | null, copyDay: string | undefined = '2026-11-06', item = totalMinor ?? 3000): ShoppingOfferV1 {
    return {
        id: `o${item}`, provider: 'parallel', url: `https://shop.example/${item}`, merchant: `Shop ${item}`, title: 'Bag',
        condition: 'new', quantity: 1, currency: 'GBP', itemPriceMinor: item, deliveryMinor: totalMinor === null ? null : 0,
        feesMinor: 0, totalMinor, totalComplete: totalMinor !== null, availability: 'in_stock', whyItFits: '',
        evidence: { priceText: '£', sourceObservedAt: null, retrievedAt: '2026-11-06T09:00:00.000Z', ...(copyDay ? { copyDay } : {}) },
        verification: 'price_found', affiliateUrl: null,
    };
}

const saved = (over: Partial<SavedResult> = {}): SavedResult => ({
    status: 'ok', priceMin: null, priceMax: { minor: 6000, inclusive: true },
    offers: [offer(2000), offer(3000), offer(5500)], unconfirmedDelivery: [], ...over,
});

describe('keywords', () => {
    it('treats wording differences as one search', () => {
        expect(queryKeywords('a bag')).toEqual(queryKeywords('Bags'));
        expect(queryKeywords('the black bag')).toEqual(queryKeywords('black bags'));
    });

    it('keeps the words that change the product', () => {
        expect(queryKeywords('baby monitor')).not.toEqual(queryKeywords('monitor'));
        expect(queryKeywords('black bag')).not.toEqual(queryKeywords('bag'));
        expect(queryKeywords('dress')).toEqual(['dress']);
        expect(queryKeywords('shirt dress')).not.toEqual(queryKeywords('dress shirt'));
        expect(queryKeywords('her watch')).not.toEqual(queryKeywords('his watch'));
        expect(queryKeywords('size 5.5 trainers')).not.toEqual(queryKeywords('size 5 trainers'));
    });
});

describe('which shop lists to search', () => {
    const scopes = (q: string) => scopesForQuery(q, SEARCH_SCOPES);

    it('skips lists that cannot sell the thing', () => {
        expect(scopes('headphones')).toEqual(['open', 'retail_tech_home']);
        expect(scopes('kettle')).not.toContain('retail_fashion');
    });

    it('goes by what the thing is, not what it goes with', () => {
        expect(scopes('laptop bag')).toEqual(SEARCH_SCOPES);
        expect(scopes('kettle for camping')).not.toContain('retail_fashion');
        expect(scopes('headphones with microphone')).toEqual(['open', 'retail_tech_home']);
    });

    it('searches everything for clothes, shoes, bags and beauty: John Lewis and M&S are on other lists', () => {
        for (const q of ['bag', 'shoes', 'winter coat', 'perfume']) expect(scopes(q)).toEqual(SEARCH_SCOPES);
    });

    it('does not take vitamin tablets for an iPad', () => {
        expect(scopes('vitamin d tablets')).toEqual(SEARCH_SCOPES);
    });

    it('searches everything when it does not know the thing', () => {
        expect(scopes('shoe rack')).toEqual(SEARCH_SCOPES);
        expect(scopes('tv stand')).toEqual(SEARCH_SCOPES);
        expect(scopes('garden gnome')).toEqual(SEARCH_SCOPES);
    });

    it('always keeps the open web', () => {
        for (const q of ['tv', 'kettle']) expect(scopes(q)).toContain('open');
    });
});

describe('the saved key', () => {
    const key = (r: ShoppingRequestV1, mode: 'user' | 'shared' = 'shared', user = 'u1') => savedKey(r, mode, user);

    it('matches on keywords whatever the price', async () => {
        expect(await key(request({ query: 'a bag' }))).toBe(await key(request({ query: 'bags', priceMax: null })));
    });

    it('never matches a different condition, market or must-have', async () => {
        const base = await key(request());
        expect(await key(request({ condition: 'used_ok' }))).not.toBe(base);
        expect(await key(request({ country: 'IE', currency: 'EUR' }))).not.toBe(base);
        expect(await key(request({ mustHaves: ['leather'] }))).not.toBe(base);
        expect(await key(request({ quantity: 2 }))).not.toBe(base);
    });

    it('keeps users apart only in user mode', async () => {
        expect(await key(request(), 'user', 'u1')).not.toBe(await key(request(), 'user', 'u2'));
        expect(await key(request(), 'shared', 'u1')).toBe(await key(request(), 'shared', 'u2'));
    });

    it('is a hash, so neither the user nor the words are stored', async () => {
        const k = await key(request({ query: 'bag' }), 'user', 'user-123');
        expect(k).toMatch(/^[0-9a-f]{64}$/);
    });
});

describe('when a saved price runs out', () => {
    it('stops at the end of the day the copy is dated, so never past 24 hours', () => {
        expect(savedUntil([offer(2000)], NOW)).toBe(Date.parse('2026-11-07T00:00:00Z'));
    });

    it('goes by the oldest copy', () => {
        expect(savedUntil([offer(2000, '2026-11-06'), offer(2100, '2026-11-05')], NOW)).toBeNull();
    });

    it('will not save a copy from yesterday', () => {
        expect(savedUntil([offer(2000, '2026-11-05')], NOW)).toBeNull();
    });

    it('will not trust a date ahead of today', () => {
        expect(savedUntil([offer(2000, '2026-11-08')], NOW)).toBeNull();
    });

    it('will not save a price with no date', () => {
        const undated = offer(2000);
        delete undated.evidence.copyDay;
        expect(savedUntil([offer(2100), undated], NOW)).toBeNull();
    });
});

describe('using a saved result', () => {
    it('answers the same limit', () => {
        expect(reusableOptions(saved(), request())?.offers).toHaveLength(3);
    });

    it('answers a lower limit, showing only what fits it', () => {
        const s = saved({ offers: [offer(2000), offer(3000), offer(3500), offer(5500)] });
        expect(reusableOptions(s, request({ priceMax: { minor: 4000, inclusive: true } }))?.offers.map((o) => o.totalMinor))
            .toEqual([2000, 3000, 3500]);
    });

    it('searches again when too few would fit', () => {
        expect(reusableOptions(saved(), request({ priceMax: { minor: 4000, inclusive: true } }))).toBeNull();
    });

    it('never answers a higher limit: nothing above the old one was looked at', () => {
        expect(reusableOptions(saved(), request({ priceMax: { minor: 7000, inclusive: true } }))).toBeNull();
        expect(reusableOptions(saved(), request({ priceMax: null }))).toBeNull();
    });

    it('never answers a floor lower than the one searched', () => {
        const s = saved({ priceMin: { minor: 1000, inclusive: true } });
        expect(reusableOptions(s, request())).toBeNull();
    });

    it('does not count "under £60" as covering "up to £60"', () => {
        const s = saved({ priceMax: { minor: 6000, inclusive: false } });
        expect(reusableOptions(s, request({ priceMax: { minor: 6000, inclusive: true } }))).toBeNull();
        expect(reusableOptions(s, request({ priceMax: { minor: 6000, inclusive: false } }))).not.toBeNull();
    });

    it('searches again when the options left all come from one shop', () => {
        const one = (minor: number) => ({ ...offer(minor), merchant: 'Same Shop' });
        expect(reusableOptions(saved({ offers: [one(2000), one(2100), one(2200)] }), request())).toBeNull();
    });

    it('holds an unconfirmed-delivery option to the limit on its known cost', () => {
        const s = saved({ offers: [offer(2000), offer(3000)], unconfirmedDelivery: [offer(null, '2026-11-06', 3500), offer(null, '2026-11-06', 5000)] });
        const r = reusableOptions(s, request({ priceMax: { minor: 4000, inclusive: true } }));
        expect(r?.unconfirmedDelivery.map((o) => o.itemPriceMinor)).toEqual([3500]);
    });
});

describe('the store', () => {
    function fakeStore(row: unknown = null, failing = false) {
        const calls: { upsert?: Record<string, unknown>; deleted?: string } = {};
        const store = {
            from: () => ({
                select: () => ({ eq: () => ({ gt: () => ({ maybeSingle: async () => {
                    if (failing) throw new Error('down');
                    return { data: row, error: null };
                } }) }) }),
                upsert: async (r: Record<string, unknown>) => {
                    calls.upsert = r;
                    return { error: failing ? { message: 'down' } : null };
                },
                delete: () => ({ lt: async (_c: string, v: string) => { calls.deleted = v; return { error: null }; } }),
            }),
        };
        return { store, calls };
    }
    const three = { status: 'ok' as const, offers: [offer(2000), offer(2100), offer(2200)], unconfirmedDelivery: [] };

    beforeEach(() => { jest.spyOn(console, 'error').mockImplementation(() => {}); });
    afterEach(() => { jest.restoreAllMocks(); });

    it('saves a full result until it runs out, and clears expired rows', async () => {
        const { store, calls } = fakeStore();
        expect(await writeSaved(store, 'k', request(), three, NOW)).toBe(true);
        expect(calls.upsert?.expires_at).toBe('2026-11-07T00:00:00.000Z');
        expect(calls.deleted).toBe(new Date(NOW).toISOString());
    });

    it('stores no query and no user', async () => {
        const { store, calls } = fakeStore();
        await writeSaved(store, 'k', request({ query: 'secret words' }), three, NOW);
        expect(JSON.stringify(calls.upsert)).not.toContain('secret words');
        expect(Object.keys(calls.upsert ?? {})).not.toContain('user_id');
    });

    it(`does not save fewer than ${MIN_SAVED_OPTIONS} options, or a failed search`, async () => {
        const { store, calls } = fakeStore();
        expect(await writeSaved(store, 'k', request(), { ...three, offers: three.offers.slice(0, 2) }, NOW)).toBe(false);
        expect(await writeSaved(store, 'k', request(), { ...three, status: 'error' }, NOW)).toBe(false);
        expect(calls.upsert).toBeUndefined();
    });

    it('does not save one shop\'s options', async () => {
        const { store, calls } = fakeStore();
        const same = three.offers.map((o) => ({ ...o, merchant: 'Same Shop' }));
        expect(await writeSaved(store, 'k', request(), { ...three, offers: same }, NOW)).toBe(false);
        expect(calls.upsert).toBeUndefined();
    });

    it('never writes down a limit the user did not state', async () => {
        const { store, calls } = fakeStore();
        expect(await writeSaved(store, 'k', request({ budgetSource: 'suggested' }), three, NOW)).toBe(false);
        expect(calls.upsert).toBeUndefined();
    });

    it('keeps a wider saved result when a narrower search finishes', async () => {
        const { store, calls } = fakeStore();
        const narrower = request({ priceMax: { minor: 4000, inclusive: true } });
        expect(await writeSaved(store, 'k', narrower, three, NOW, saved())).toBe(false);
        expect(calls.upsert).toBeUndefined();
    });

    it('replaces a narrower saved result with a wider one', async () => {
        const { store, calls } = fakeStore();
        const narrow = saved({ priceMax: { minor: 4000, inclusive: true } });
        expect(await writeSaved(store, 'k', request(), three, NOW, narrow)).toBe(true);
        expect(calls.upsert?.price_max).toEqual({ minor: 6000, inclusive: true });
    });

    it('treats a failed read or write as nothing saved, never as a failed search', async () => {
        const { store } = fakeStore(null, true);
        await expect(readSaved(store, 'k', NOW)).resolves.toBeNull();
        await expect(writeSaved(store, 'k', request(), three, NOW)).resolves.toBe(false);
    });

    it('reads a row back into a result', async () => {
        const row = { status: 'ok', price_min: null, price_max: { minor: 6000, inclusive: true }, offers: three.offers, unconfirmed: [] };
        expect((await readSaved(fakeStore(row).store, 'k', NOW))?.offers).toHaveLength(3);
    });
});

describe('the switch', () => {
    it('is off unless set to a known mode', () => {
        expect(savedModeFrom(undefined)).toBe('off');
        expect(savedModeFrom('')).toBe('off');
        expect(savedModeFrom('true')).toBe('off');
        expect(savedModeFrom('shared')).toBe('shared');
        expect(savedModeFrom('user')).toBe('user');
    });
});
