// Task 9.5: the gates in front of every Parallel request (src/search/quota.ts, src/search/service.ts): the switch and the key,
// the person's daily counts, the service's daily ceiling, the auth/payment pause, and what the request bodies may carry. Every
// fetch is a fake; the "no fetch" cases use a fetch that fails the test if it is ever called.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSqliteStore, type SqliteStore } from '../src/store/sqlite';
import { createStore, newUserState } from '../src/store/store';
import type { LlmClient, Store, UserState } from '../src/types';
import type { ShoppingRequestV1 } from '../src/search/contract';
import { PASS1_INSTRUCTION } from '../src/search/pipeline';
import {
    AUTH_PAUSE_MS,
    countingFetch,
    globalFor,
    personLeft,
    searchKey,
    spendPerson,
    takeGlobalRequest,
    useFor,
} from '../src/search/quota';
import { SEARCH_REUSE, shareSearchPrices, findOptions, lookupGroceryPrice, mayReuse, type SearchDeps } from '../src/search/service';
import * as book from '../src/prices/book';
import { findRequestFromText } from '../src/search/intent';
import { searchLimits } from '../src/features';
import fixture from './fixtures/search/grocery-pages.json';

const DAY = '2026-11-12';
const NOW = Date.parse('2026-11-12T10:00:00Z');
const ON = { SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'pk-test', SHARE_SEARCH_PRICES: '1' };

function person(userId = 'u1'): UserState {
    return newUserState({
        userId, name: 'Priya Ramanathan', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London',
        dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
    }, []);
}

const KETTLE_URL = 'https://www.kettleshop.co.uk/products/quest-kettle';
const KETTLE_PAGE = '# Quest 1.7 Litre Electric Kettle\nIn stock\n£14.99\nStandard delivery £3.99 to UK mainland\nAdd to basket';

function kettleRequest(over: Partial<ShoppingRequestV1> = {}): ShoppingRequestV1 {
    return {
        v: 1, intent: 'find', query: 'electric kettle', mustHaves: [], quantity: 1, priceMin: null,
        priceMax: { minor: 2500, inclusive: true }, currency: 'GBP', country: 'GB', condition: 'new', budgetSource: 'stated', ...over,
    };
}

/** A Parallel that answers the kettle find and the Tesco milk lookup; it records every body. `status` makes every call fail. */
function parallel(o: { status?: number } = {}) {
    const bodies: { url: string; body: string }[] = [];
    const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body }) as unknown as Response;
    const impl = (async (input: string, init: RequestInit) => {
        const url = String(input);
        const body = String(init.body);
        bodies.push({ url, body });
        if (o.status) return json({ type: 'error', error: { message: 'x' } }, o.status);
        const b = JSON.parse(body);
        const grocery = /tesco/i.test(body);
        if (url.endsWith('/v1/search')) {
            return json({ results: grocery
                ? [{ url: fixture.pages['tesco-clubcard'].url, title: 'Milk', excerpts: ['£2.50'] }]
                : [{ url: KETTLE_URL, title: 'Kettle', publish_date: null, excerpts: ['Quest kettle £14.99 in stock'] }] });
        }
        if (url.endsWith('/v1/extract')) {
            const u = b.urls[0];
            return json({
                results: [u === KETTLE_URL
                    ? { url: u, title: 'Kettle', excerpts: [KETTLE_PAGE], acquired_at: '2026-11-12T09:00:00Z' }
                    : { url: u, title: fixture.pages['tesco-clubcard'].title, excerpts: fixture.pages['tesco-clubcard'].excerpts, full_content: fixture.pages['tesco-clubcard'].full_content, acquired_at: '2026-11-12T09:00:00Z' }],
                errors: [],
            });
        }
        throw new Error(`unexpected ${url}`);
    }) as unknown as typeof fetch;
    return { impl, bodies };
}

/** A model that reads the kettle page and the Tesco milk page. */
function model(): LlmClient & { calls: number } {
    const m = {
        calls: 0,
        reply: async () => null,
        structured: async (system: string, user: string) => {
            m.calls++;
            if (system.startsWith(PASS1_INSTRUCTION)) return { candidates: [{ sourceIndex: 0, looksLikeProductPage: true, price: 14.99, currency: 'GBP', priceText: '£14.99' }] };
            if (/"readings"/.test(system)) {
                return { readings: [{ sourceIndex: 0, isProductPage: true, isWantedItem: true, isAdultProduct: false, title: 'Tesco British Semi Skimmed Milk 2.272L, 4 Pints', price: 2.5, priceText: '£2.50', loyaltyPrice: 2.0, loyaltyText: '£2.00 Clubcard Price' }] };
            }
            const idx = Number(/\[SOURCE (\d+)\]/.exec(user)?.[1] ?? 0);
            return {
                offer: {
                    sourceIndex: idx, isProductPage: true, title: 'Quest 1.7 Litre Electric Kettle', merchant: 'Kettle Shop', productKey: null,
                    condition: 'new', currency: 'GBP', itemPrice: 14.99, priceText: '£14.99', deliveryPrice: 3.99, deliveryText: 'Standard delivery £3.99',
                    feesPrice: null, feesIncomplete: false, availability: 'in_stock', variantMatch: 'match', meetsMustHaves: null, isAccessory: false,
                    isWantedItem: true, isAdultProduct: false, isInstallmentOnly: false, isAuction: false, conditionalPrice: false,
                },
            };
        },
    };
    return m as unknown as LlmClient & { calls: number };
}

/** A fetch that must never be called. */
const noFetch = (() => { throw new Error('a disabled path made a fetch'); }) as unknown as typeof fetch;

function deps(store: Store, over: Partial<SearchDeps> = {}): SearchDeps & { logs: string[] } {
    const logs: string[] = [];
    return { env: ON, store, llm: model(), fetchImpl: parallel().impl, now: () => NOW, log: (l) => logs.push(l), logs, ...over } as SearchDeps & { logs: string[] };
}

const milk = { item: 'semi skimmed milk', shop: 'Tesco', country: 'GB', today: DAY };

let store: Store;
beforeEach(() => { store = createStore(); store.put(person()); });

describe('off unless SEARCH_ENABLED=1 and a key: no fetch at all', () => {
    it.each([
        [{}],
        [{ SEARCH_ENABLED: '0', PARALLEL_API_KEY: 'pk' }],
        [{ SEARCH_ENABLED: 'true', PARALLEL_API_KEY: 'pk' }],
        [{ SEARCH_ENABLED: ' 1', PARALLEL_API_KEY: 'pk' }],
        [{ SEARCH_ENABLED: '1' }],
        [{ SEARCH_ENABLED: '1', PARALLEL_API_KEY: '   ' }],
        [{ PARALLEL_API_KEY: 'pk' }],
    ])('%j → disabled for both entries', async (env) => {
        const d = deps(store, { env, fetchImpl: noFetch });
        expect((await findOptions('u1', kettleRequest(), DAY, d)).status).toBe('disabled');
        expect((await lookupGroceryPrice('u1', milk, d)).status).toBe('disabled');
        expect(store.get('u1')?.searchUse).toBeUndefined();
    });

    it('with no model that can read pages it is disabled too, and spends nothing', async () => {
        for (const llm of [null, { reply: async () => null } as unknown as LlmClient]) {
            const d = deps(store, { llm, fetchImpl: noFetch });
            expect((await findOptions('u1', kettleRequest(), DAY, d)).status).toBe('disabled');
            expect((await lookupGroceryPrice('u1', milk, d)).status).toBe('disabled');
        }
        expect(store.get('u1')?.searchUse).toBeUndefined();
    });

    it('searchKey reads only SEARCH_ENABLED exactly "1" and a non-empty key', () => {
        expect(searchKey(ON)).toBe('pk-test');
        expect(searchKey({ SEARCH_ENABLED: '1', PARALLEL_API_KEY: ' pk ' })).toBe('pk');
        expect(searchKey({ SEARCH_ENABLED: 'yes', PARALLEL_API_KEY: 'pk' })).toBeNull();
    });

    it('rule B is two named constants, off', () => {
        // Run 9 (task 20.2, question 184): sharing is on only with SEARCH_ENABLED=1 and SHARE_SEARCH_PRICES exactly '1'.
        expect(shareSearchPrices({})).toBe(false);
        expect(shareSearchPrices({ SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'pk-test' })).toBe(false);
        expect(shareSearchPrices(ON)).toBe(true);
        expect(shareSearchPrices({ ...ON, SHARE_SEARCH_PRICES: '0' })).toBe(false);
        expect(SEARCH_REUSE).toBe('off');
    });
});

describe('the gates before a fetch, in the app\'s order', () => {
    it('a market outside GB, or a request naming no product, makes no fetch and spends nothing', async () => {
        const d = deps(store, { fetchImpl: noFetch });
        expect((await findOptions('u1', kettleRequest({ country: 'NG', currency: 'NGN' }), DAY, d)).status).toBe('unsupported_market');
        expect((await findOptions('u1', kettleRequest({ query: 'my girlfriend' }), DAY, d)).status).toBe('empty');
        expect((await lookupGroceryPrice('u1', { ...milk, country: 'NG' }, d)).status).toBe('unsupported_market');
        expect((await lookupGroceryPrice('u1', { ...milk, shop: 'Corner Shop' }, d)).status).toBe('empty');
        expect(store.get('u1')?.searchUse).toBeUndefined();
    });

    it('a find works end to end and spends one find; a lookup spends one price lookup', async () => {
        const d = deps(store);
        const found = await findOptions('u1', kettleRequest(), DAY, d);
        expect(found.status).toBe('ok');
        expect(found.offers.map((o) => o.totalMinor)).toEqual([1898]);
        const priced = await lookupGroceryPrice('u1', milk, d);
        expect(priced).toMatchObject({ status: 'ok', evidence: { amountMinor: 250, loyaltyMinor: 200, loyaltyScheme: 'clubcard', source: 'search' } });
        expect(store.get('u1')?.searchUse).toEqual({ day: DAY, finds: 1, priceLookups: 1 });
    });

    it('4 finds a day (the default since the 19 Nov 2026 spend caps), then rate_limited with no fetch; a new day starts again', async () => {
        const p = parallel();
        // Run 8: the same find 6 times would be answered from memory after the first (task 16.2); this counts searches (sharing off).
        const d = deps(store, { env: { ...ON, SHARE_SEARCH_PRICES: '0' }, fetchImpl: p.impl });
        for (let i = 0; i < 4; i++) expect((await findOptions('u1', kettleRequest(), DAY, d)).status).toBe('ok');
        const before = p.bodies.length;
        expect((await findOptions('u1', kettleRequest(), DAY, d)).status).toBe('rate_limited');
        expect(p.bodies.length).toBe(before);
        expect((await findOptions('u1', kettleRequest(), '2026-11-13', d)).status).toBe('ok');
    });

    it('20 price lookups a day, then rate_limited with no fetch', async () => {
        const p = parallel();
        // Run 8: the same item 21 times would be answered from the book after the first (task 16.1); this counts searches (sharing off).
        const d = deps(store, { env: { ...ON, SHARE_SEARCH_PRICES: '0' }, fetchImpl: p.impl });
        for (let i = 0; i < 20; i++) expect((await lookupGroceryPrice('u1', milk, d)).status).toBe('ok');
        const before = p.bodies.length;
        expect((await lookupGroceryPrice('u1', milk, d)).status).toBe('rate_limited');
        expect(p.bodies.length).toBe(before);
    });

    it('the env limits apply ("0" turns that kind off)', async () => {
        const d = deps(store, { env: { ...ON, SEARCH_PER_PERSON_DAY: '0' }, fetchImpl: noFetch });
        expect((await findOptions('u1', kettleRequest(), DAY, d)).status).toBe('rate_limited');
    });

    it('a search that failed on our side gives the person\'s count back; the service\'s ceiling is not given back', async () => {
        const d = deps(store, { fetchImpl: parallel({ status: 500 }).impl });
        expect((await findOptions('u1', kettleRequest(), DAY, d)).status).toBe('error');
        expect((await lookupGroceryPrice('u1', milk, d)).status).toBe('error');
        expect(store.get('u1')?.searchUse).toEqual({ day: DAY, finds: 0, priceLookups: 0 });
        expect(globalFor(store.getMeta().search, NOW).requests).toBeGreaterThan(0);
    });

    it('the service\'s daily ceiling counts every Parallel request; at it, search is disabled and the person keeps their count', async () => {
        const p = parallel();
        const env = { ...ON, PARALLEL_DAILY_CEILING: '2', SHARE_SEARCH_PRICES: '0' }; // run 8: counts searches, so the book is off (task 16.1)
        const d = deps(store, { env, fetchImpl: p.impl });
        expect((await lookupGroceryPrice('u1', milk, d)).status).toBe('ok'); // one search + one extract
        expect(globalFor(store.getMeta().search, NOW).requests).toBe(2);
        const before = p.bodies.length;
        expect((await lookupGroceryPrice('u1', milk, d)).status).toBe('disabled');
        expect(p.bodies.length).toBe(before);
        expect(store.get('u1')?.searchUse?.priceLookups).toBe(1);
        // Tomorrow (UTC) the ceiling starts again.
        expect((await lookupGroceryPrice('u1', { ...milk, today: '2026-11-13' }, { ...d, now: () => NOW + 86_400_000 })).status).toBe('ok');
    });

    // Production readiness (R7-6, Builder F): a FIND at the service's daily ceiling has its own status, so the reply says "tomorrow".
    it('a find at the service\'s daily ceiling is "ceiling": no request, the person keeps their count', async () => {
        const p = parallel();
        const env = { ...ON, PARALLEL_DAILY_CEILING: '2', SHARE_SEARCH_PRICES: '0' };
        const d = deps(store, { env, fetchImpl: p.impl });
        expect((await lookupGroceryPrice('u1', milk, d)).status).toBe('ok'); // spends the two requests
        const before = p.bodies.length;
        expect((await findOptions('u1', kettleRequest(), DAY, d)).status).toBe('ceiling');
        expect(p.bodies.length).toBe(before);
        expect(store.get('u1')?.searchUse?.finds ?? 0).toBe(0);
    });

    it('the ceiling holds mid-search: a request past it is never sent', async () => {
        const p = parallel();
        const limits = searchLimits({ PARALLEL_DAILY_CEILING: '1' });
        const c = countingFetch(p.impl, store, () => NOW, limits, () => {});
        await c.fetch('https://api.parallel.ai/v1/search', { method: 'POST', body: '{}' });
        await expect(c.fetch('https://api.parallel.ai/v1/search', { method: 'POST', body: '{}' })).rejects.toThrow(/ceiling/);
        expect(p.bodies).toHaveLength(1);
        expect(c.ceilingHit).toBe(true);
    });
});

describe('401 / 402 / 403 switch search off for an hour, with one operator line and no query text', () => {
    it.each([401, 402, 403])('%i', async (status) => {
        const d = deps(store, { fetchImpl: parallel({ status }).impl });
        expect((await findOptions('u1', kettleRequest({ query: 'secret kettle words' }), DAY, d)).status).toBe('error');
        expect(d.logs).toHaveLength(1);
        expect(d.logs[0]).toContain(String(status));
        expect(d.logs[0]).not.toMatch(/secret|kettle|u1|Priya|7700/);
        // Off now, for both entries, with no fetch.
        const off = { ...d, fetchImpl: noFetch };
        expect((await findOptions('u1', kettleRequest(), DAY, off)).status).toBe('disabled');
        expect((await lookupGroceryPrice('u1', milk, off)).status).toBe('disabled');
        expect(d.logs).toHaveLength(1);
        // An hour later it is on again.
        const later = { ...d, fetchImpl: parallel().impl, now: () => NOW + AUTH_PAUSE_MS + 1 };
        expect((await findOptions('u1', kettleRequest(), DAY, later)).status).toBe('ok');
    });

    it('a 429 or a 500 does not pause search', async () => {
        for (const status of [429, 500]) {
            const d = deps(store, { fetchImpl: parallel({ status }).impl });
            await findOptions('u1', kettleRequest(), DAY, d);
            expect(d.logs).toEqual([]);
            expect(globalFor(store.getMeta().search, NOW).pausedUntilMs).toBeUndefined();
        }
    });
});

describe('counts hold across a restart (SQLite store)', () => {
    let dir: string;
    let file: string;
    const open: SqliteStore[] = [];
    const KEY = { STORE_KEY: '8f1c2d3e4a5b60718293a4b5c6d7e8f9a0b1c2d3e4f5061728394a5b6c7d8e9f' };
    const sqlite = () => { const s = createSqliteStore({ file, env: KEY }); open.push(s); return s; };
    beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'stash-search-')); file = join(dir, 'stash.sqlite'); });
    afterEach(() => { for (const s of open.splice(0)) { try { s.close(); } catch { /* closed */ } } rmSync(dir, { recursive: true, force: true }); });

    it('the person\'s finds, the service\'s requests and a pause survive closing and opening the database', async () => {
        const a = sqlite();
        a.put(person());
        // Run 8 (task 16.2): sharing off, so each of the same 4 finds searches and counts (on, the last 3 come from memory).
        const OFF = { ...ON, SHARE_SEARCH_PRICES: '0' };
        const d = deps(a, { env: OFF });
        for (let i = 0; i < 4; i++) await findOptions('u1', kettleRequest(), DAY, d);
        const made = globalFor(a.getMeta().search, NOW).requests;
        expect(made).toBeGreaterThan(0);
        a.close();

        const b = sqlite();
        expect(b.get('u1')?.searchUse).toEqual({ day: DAY, finds: 4, priceLookups: 0 });
        expect(globalFor(b.getMeta().search, NOW).requests).toBe(made);
        expect((await findOptions('u1', kettleRequest(), DAY, deps(b, { env: OFF, fetchImpl: noFetch }))).status).toBe('rate_limited');

        // A pause set before a restart is still on after it.
        b.put(person('u2'));
        await findOptions('u2', kettleRequest(), DAY, deps(b, { fetchImpl: parallel({ status: 402 }).impl }));
        b.close();
        const c = sqlite();
        expect(globalFor(c.getMeta().search, NOW).pausedUntilMs).toBe(NOW + AUTH_PAUSE_MS);
        expect((await lookupGroceryPrice('u2', milk, deps(c, { fetchImpl: noFetch }))).status).toBe('disabled');
    });

    it('the count is saved before the first request leaves (a crash mid-search keeps it spent)', async () => {
        const a = sqlite();
        a.put(person());
        let seenOnDisk: unknown = 'not checked';
        const crashing = (async () => {
            // The process dies while the first request is out: re-open the file the way a restart would.
            a.close();
            const b = sqlite();
            seenOnDisk = { use: b.get('u1')?.searchUse, requests: globalFor(b.getMeta().search, NOW).requests };
            b.close();
            throw new Error('process died');
        }) as unknown as typeof fetch;
        await lookupGroceryPrice('u1', milk, deps(a, { fetchImpl: crashing })).catch(() => {});
        expect(seenOnDisk).toEqual({ use: { day: DAY, finds: 0, priceLookups: 1 }, requests: 1 });
    });
});

describe('what leaves for Parallel (privacy lines)', () => {
    it('a find sends the item words, a typed range, the country; never the person\'s name, phone, or anything of their plan', async () => {
        const s = createStore();
        const p0 = person();
        p0.profile.email = 'priya@example.com';
        s.put(p0);
        const p = parallel();
        await findOptions('u1', kettleRequest({ priceMax: { minor: 2500, inclusive: true } }), DAY, deps(s, { fetchImpl: p.impl }));
        const wire = p.bodies.map((b) => b.body).join('\n');
        expect(wire).toContain('electric kettle');
        expect(wire).toContain('£25');
        expect(wire).not.toMatch(/Priya|Ramanathan|7700|900123|example\.com|u1/);
    });

    it('a cap the person did not type (suggested) never goes to Parallel, and is still enforced', async () => {
        const p = parallel();
        const r = await findOptions('u1', kettleRequest({ budgetSource: 'suggested', priceMax: { minor: 1234, inclusive: true } }), DAY, deps(store, { fetchImpl: p.impl }));
        expect(p.bodies.map((b) => b.body).join(' ')).not.toMatch(/12\.34|1234/);
        expect(r.offers).toEqual([]);
    });

    it('extra fields on a request (a user id, a balance, chat text) never ride along', async () => {
        const p = parallel();
        const dirty = { ...kettleRequest(), userId: 'user-123', balance: 987654, chat: 'my salary is £3000' } as unknown as ShoppingRequestV1;
        await findOptions('u1', dirty, DAY, deps(store, { fetchImpl: p.impl }));
        expect(p.bodies.map((b) => b.body).join(' ')).not.toMatch(/user-123|987654|salary|£3000/);
    });

    it('an account number or phone typed into the item is masked before it can leave', async () => {
        const p = parallel();
        await findOptions('u1', kettleRequest({ query: 'kettle 40-12-34 12345678' }), DAY, deps(store, { fetchImpl: p.impl }));
        await lookupGroceryPrice('u1', { ...milk, item: 'milk 07700 900123' }, deps(store, { fetchImpl: p.impl }));
        const wire = p.bodies.map((b) => b.body).join(' ');
        expect(wire).not.toMatch(/40-12-34|12345678|07700|900123|\[number\]|\[phone\]/);
    });
});

describe('the pure counters', () => {
    const limits = searchLimits({});
    it('useFor starts a new day at zero and reads a broken count as spent', () => {
        expect(useFor(undefined, DAY)).toEqual({ day: DAY, finds: 0, priceLookups: 0 });
        expect(useFor({ day: '2026-11-11', finds: 5, priceLookups: 20 }, DAY)).toEqual({ day: DAY, finds: 0, priceLookups: 0 });
        expect(personLeft({ day: DAY, finds: Number.NaN, priceLookups: 0 }, DAY, 'finds', limits)).toBe(0);
        expect(personLeft({ day: DAY, finds: -3, priceLookups: 0 } as never, DAY, 'finds', limits)).toBe(0);
    });

    it('spendPerson never spends past the limit, nor for someone not in the store', () => {
        expect(spendPerson(store, 'nobody', DAY, 'finds', 1, limits)).toBe(false);
        expect(spendPerson(store, 'u1', DAY, 'priceLookups', 21, limits)).toBe(false);
        expect(spendPerson(store, 'u1', DAY, 'priceLookups', 20, limits)).toBe(true);
        expect(spendPerson(store, 'u1', DAY, 'priceLookups', 1, limits)).toBe(false);
    });

    it('takeGlobalRequest stops at the ceiling and a broken count reads as spent', () => {
        const one = searchLimits({ PARALLEL_DAILY_CEILING: '1' });
        expect(takeGlobalRequest(store, NOW, one)).toBe(true);
        expect(takeGlobalRequest(store, NOW, one)).toBe(false);
        store.setMeta({ search: { day: DAY, requests: Number.NaN } });
        expect(takeGlobalRequest(store, NOW, limits)).toBe(false);
    });
});

describe('rework round 1: names never leave, and nothing is reused', () => {
    /** The model fake, recording every prompt it is shown. */
    const recording = () => {
        const m = model();
        const prompts: string[] = [];
        const inner = m.structured!.bind(m);
        m.structured = async (system: string, user: string) => { prompts.push(user); return inner(system, user); };
        return { m, prompts };
    };

    it.each([
        ['find Sarah Jones a bag under £50', 'bag'],
        ['get Tom a scarf up to £20', 'scarf'],
        ['find Priya some trainers under £60', 'trainers'],
    ])('%j sends %j and no name to Parallel or the model', async (text, query) => {
        const built = findRequestFromText({ text, currency: 'GBP', country: 'GB' });
        expect(built.kind).toBe('search');
        if (built.kind !== 'search') return;
        expect(built.request.query).toBe(query);
        const p = parallel();
        const { m, prompts } = recording();
        await findOptions('u1', built.request, DAY, deps(store, { fetchImpl: p.impl, llm: m }));
        expect(p.bodies.length).toBeGreaterThan(0);
        const wire = [...p.bodies.map((b) => b.body), ...prompts].join(' ');
        expect(wire).toContain(query);
        expect(wire).not.toMatch(/Sarah|Jones|\bTom\b|Priya/);
    });

    it('"find Sarah a birthday present under £30" is skipped: nothing is sent', () => {
        expect(findRequestFromText({ text: 'find Sarah a birthday present under £30', currency: 'GBP', country: 'GB' })).toEqual({ kind: 'skip', reason: 'no_query' });
    });

    it('a request that still carries a name in front is cut in the pipeline before anything leaves', async () => {
        const p = parallel();
        const { m, prompts } = recording();
        await findOptions('u1', kettleRequest({ query: "Sarah's electric kettle" }), DAY, deps(store, { fetchImpl: p.impl, llm: m }));
        const wire = [...p.bodies.map((b) => b.body), ...prompts].join(' ');
        expect(wire).toContain('electric kettle');
        expect(wire).not.toMatch(/Sarah/);
        const none = parallel();
        expect((await findOptions('u1', kettleRequest({ query: 'Tom a present' }), DAY, deps(store, { fetchImpl: none.impl }))).status).toBe('empty');
        expect(none.bodies).toEqual([]);
    });

    it('a grocery item with a possessive in front sends only the item', async () => {
        const p = parallel();
        const { m, prompts } = recording();
        await lookupGroceryPrice('u1', { ...milk, item: "Tom's semi skimmed milk" }, deps(store, { fetchImpl: p.impl, llm: m }));
        const wire = [...p.bodies.map((b) => b.body), ...prompts].join(' ');
        expect(wire).toContain('semi skimmed milk');
        expect(wire).not.toMatch(/\bTom\b/);
    });

    it('SHARE_SEARCH_PRICES is the price book\'s own switch, and SEARCH_REUSE off means an earlier result is never read', async () => {
        expect(shareSearchPrices).toBe(book.shareSearchPrices);
        expect(mayReuse()).toBe(false);
        const asked: string[] = [];
        const earlier = {
            find: () => { asked.push('find'); return { status: 'ok' as const, offers: [], unconfirmedDelivery: [], request: null }; },
            grocery: () => { asked.push('grocery'); return { status: 'ok' as const, evidence: null }; },
        };
        const p = parallel();
        const d = deps(store, { fetchImpl: p.impl, earlier });
        expect((await findOptions('u1', kettleRequest(), DAY, d)).offers).toHaveLength(1);
        expect((await lookupGroceryPrice('u1', milk, d)).evidence?.amountMinor).toBe(250);
        expect(asked).toEqual([]);
        expect(p.bodies.some((b) => b.url.endsWith('/v1/search'))).toBe(true);
        expect(store.get('u1')?.searchUse).toEqual({ day: DAY, finds: 1, priceLookups: 1 });
    });
});

