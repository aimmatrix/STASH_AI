// A shop that refuses Parallel's page reads (22 Nov 2026: Currys answered 403 / dropped every read, its pages filled a whole earbuds
// search, and the find came back empty). pipeline.ts gives such a shop up inside a find and runs one fallback search without it;
// search/hostHealth.ts remembers it across finds so the next searches leave it out.
import { describe, expect, it } from 'vitest';
import { runShoppingPipeline, PASS1_INSTRUCTION, MAX_PAGES_TO_VERIFY, type PipelineTraceEvent } from '../src/search/pipeline';
import { COLD_AFTER_FAILURES, COLD_FOR_MS, createHostHealth, isRefusal } from '../src/search/hostHealth';
import { buildSearchPayload, cleanDomains, payloadWithinBounds } from '../src/search/parallel';
import { sanitizeShoppingRequest } from '../src/search/offers';
import type { ShoppingRequestV1 } from '../src/search/contract';

function request(): ShoppingRequestV1 {
    const parsed = sanitizeShoppingRequest({
        v: 1, intent: 'find', query: 'wireless earbuds', mustHaves: [], quantity: 1,
        priceMin: null, priceMax: { minor: 5000, inclusive: true }, currency: 'GBP', country: 'GB', condition: 'new', budgetSource: 'stated',
    });
    if (!parsed.ok) throw new Error(parsed.error);
    return parsed.request;
}

const json = (body: unknown, status = 200) => ({ ok: status < 400, status, statusText: String(status), json: async () => body }) as unknown as Response;
const blocked = (n: number) => `https://www.blocked.co.uk/products/earbuds-${n}-10275${n}`;
const GOOD = ['https://www.goodshop.co.uk/products/earbuds-a', 'https://www.otherbuds.co.uk/p/earbuds-b', 'https://www.thirdaudio.co.uk/products/earbuds-c'];
const page = (n: number) => `# Wireless Earbuds Model ${n}\nIn stock\n£29.99\nFree delivery on this item\nAdd to basket`;

interface World {
    first: string[];
    fallback: string[];
}

function fake(w: World) {
    const searches: Record<string, unknown>[] = [];
    const reads: string[] = [];
    const impl = (async (input: string, init: RequestInit) => {
        const url = String(input);
        const body = JSON.parse(String(init.body ?? '{}'));
        if (url.endsWith('/v1/search')) {
            searches.push(body);
            const exclude: string[] = body.advanced_settings?.source_policy?.exclude_domains ?? [];
            const list = exclude.length && !body.advanced_settings?.source_policy?.include_domains ? w.fallback : w.first;
            return json({ results: list.filter((u) => !exclude.some((d) => new URL(u).hostname.endsWith(d))).map((u) => ({ url: u, title: 'Earbuds', excerpts: ['Wireless earbuds £29.99'] })) });
        }
        const target = body.urls[0] as string;
        reads.push(target);
        if (target.includes('blocked.co.uk')) return json({ results: [], errors: [{ url: target, error_type: 'http_error', http_status_code: 403 }] });
        const n = GOOD.indexOf(target);
        return json({ results: [{ url: target, title: 'Earbuds', excerpts: [page(n)], acquired_at: `${new Date().toISOString().slice(0, 10)}T00:00:00Z` }], errors: [] });
    }) as unknown as typeof fetch;
    const llm = {
        structured: async (system: string, user: string): Promise<unknown> => {
            if (system.startsWith(PASS1_INSTRUCTION)) {
                const n = (user.match(/\[SOURCE \d+\]/g) ?? []).length;
                return { candidates: Array.from({ length: n }, (_, i) => ({ sourceIndex: i, looksLikeProductPage: true, price: null, currency: null, priceText: null })) };
            }
            const idx = Number(/\[SOURCE (\d+)\]/.exec(user)?.[1] ?? 0);
            const m = /Model (\d+)/.exec(user)?.[1] ?? '0';
            return {
                offer: {
                    sourceIndex: idx, isProductPage: true, title: `Wireless Earbuds Model ${m}`, merchant: `Shop ${m}`, productKey: null, condition: 'new',
                    currency: 'GBP', itemPrice: 29.99, priceText: '£29.99', deliveryPrice: 0, deliveryText: 'Free delivery on this item', feesPrice: null,
                    feesIncomplete: false, availability: 'in_stock', variantMatch: 'match', meetsMustHaves: null, isAccessory: false, isWantedItem: true,
                    isAdultProduct: false, isInstallmentOnly: false, isAuction: false, conditionalPrice: false,
                },
            };
        },
    };
    return { impl, llm, searches, reads };
}

async function find(w: World, hostHealth?: ReturnType<typeof createHostHealth>) {
    const f = fake(w);
    const events: PipelineTraceEvent[] = [];
    const result = await runShoppingPipeline(request(), {
        parallelKey: 'P', llm: f.llm, fetchImpl: f.impl, trace: (e) => events.push(e), deadlineMs: 40_000, pageReadMs: 25_000, optionsResponseMs: 32_000, hostHealth,
    });
    return { result, events, ...f };
}

describe('a shop that refuses its page reads', () => {
    it('is given up inside the find, and one fallback search without it finds the other shops', async () => {
        const { result, events, searches, reads } = await find({ first: Array.from({ length: 10 }, (_, i) => blocked(i)), fallback: GOOD });
        expect(events).toContainEqual(expect.objectContaining({ stage: 'give_up', host: 'blocked.co.uk' }));
        // The first batch of readers starts at once; the rest of that shop's pages are never read.
        expect(reads.filter((u) => u.includes('blocked')).length).toBeLessThanOrEqual(MAX_PAGES_TO_VERIFY);
        const fallback = searches.filter((s) => (s.advanced_settings as { source_policy?: { exclude_domains?: string[] } }).source_policy?.exclude_domains);
        expect(fallback).toHaveLength(1);
        expect((fallback[0].advanced_settings as { source_policy: unknown }).source_policy).toEqual({ exclude_domains: ['blocked.co.uk'] });
        expect(result.status === 'ok' || result.status === 'partial').toBe(true);
        expect(result.offers.map((o) => new URL(o.url).hostname).sort()).toEqual(GOOD.map((u) => new URL(u).hostname).sort());
        expect(result.offers.every((o) => o.itemPriceMinor === 2999)).toBe(true);
    });

    it('runs no fallback search while other shops can still make a choice', async () => {
        const { searches, events, result } = await find({ first: [blocked(1), blocked(2), ...GOOD], fallback: [] });
        expect(searches.some((s) => (s.advanced_settings as { source_policy?: { exclude_domains?: string[] } }).source_policy?.exclude_domains)).toBe(false);
        expect(events.some((e) => e.stage === 'recovery')).toBe(false);
        expect(result.offers).toHaveLength(3);
    });

    it('is remembered across finds: the next find leaves it out of its searches and never reads it', async () => {
        const health = createHostHealth();
        const w = { first: Array.from({ length: 10 }, (_, i) => blocked(i)), fallback: GOOD };
        await find(w, health);
        expect(health.isCold('blocked.co.uk', Date.now())).toBe(true);
        const second = await find({ first: [...Array.from({ length: 4 }, (_, i) => blocked(i)), ...GOOD], fallback: [] }, health);
        expect(second.reads.some((u) => u.includes('blocked'))).toBe(false);
        const open = second.searches.find((s) => !(s.advanced_settings as { source_policy?: { include_domains?: string[] } }).source_policy?.include_domains);
        expect((open?.advanced_settings as { source_policy?: unknown }).source_policy).toEqual({ exclude_domains: ['blocked.co.uk'] });
        expect(second.result.offers).toHaveLength(3);
    });
});

describe('hostHealth', () => {
    it('goes cold after COLD_AFTER_FAILURES refusals with no read that worked, warms on a read that works or when the window passes', () => {
        const h = createHostHealth();
        const t = 1_000_000;
        for (let i = 0; i < COLD_AFTER_FAILURES - 1; i++) h.failed('shop.co.uk', t + i);
        expect(h.isCold('shop.co.uk', t + 10)).toBe(false);
        h.failed('shop.co.uk', t + 20);
        expect(h.isCold('shop.co.uk', t + 30)).toBe(true);
        expect(h.coldHosts(t + 30)).toEqual(['shop.co.uk']);
        expect(h.isCold('shop.co.uk', t + 20 + COLD_FOR_MS)).toBe(false);
        for (let i = 0; i < COLD_AFTER_FAILURES; i++) h.failed('other.co.uk', t + i);
        h.worked('other.co.uk', t + 5);
        expect(h.isCold('other.co.uk', t + 6)).toBe(false);
    });
    it.each([
        ['UnreadablePage: unreadable http_error 403', true],
        ['unreadable network_error', true],
        ['parallel timeout', true],
        ['unreadable http_error 404', false],
        ['unreadable different_page', false],
        ['unreadable stale_copy', false],
        ['no_time', false],
    ])('isRefusal(%s) is %s', (reason, want) => {
        expect(isRefusal(reason)).toBe(want);
    });
});

describe('searches that leave shops out', () => {
    const input = { query: 'wireless earbuds', mustHaves: [], condition: 'new' as const, priceMin: null, priceMax: null, currency: 'GBP', country: 'GB' };
    it('the open web gets exclude_domains; a list scope just drops the shop from its list', () => {
        const open = buildSearchPayload(input, 'open', ['www.Currys.co.uk', 'bad domain', 'currys.co.uk']);
        expect(open.advanced_settings.source_policy).toEqual({ exclude_domains: ['currys.co.uk'] });
        expect(payloadWithinBounds('/v1/search', open)).toBe(true);
        const list = buildSearchPayload(input, 'retail_tech_home', ['currys.co.uk']);
        expect(list.advanced_settings.source_policy?.include_domains).not.toContain('currys.co.uk');
        expect(list.advanced_settings.source_policy?.include_domains).toContain('johnlewis.com');
        expect(list.advanced_settings.source_policy).not.toHaveProperty('exclude_domains');
    });
    it('only well-formed shop domains, at most 8, ever leave', () => {
        expect(cleanDomains(['a.co.uk', 'javascript:alert(1)', 'x', ...Array.from({ length: 12 }, (_, i) => `s${i}.com`)])).toHaveLength(8);
        const bad = buildSearchPayload(input, 'open');
        (bad.advanced_settings as Record<string, unknown>).source_policy = { exclude_domains: ['not a domain'] };
        expect(payloadWithinBounds('/v1/search', bad)).toBe(false);
    });
});
