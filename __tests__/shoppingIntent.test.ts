import { isSearchableQuery } from '../supabase/functions/_shared/shoppingContract';
import { evaluateAffordability } from '../lib/affordability';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { extractPurchase } from '../supabase/functions/_shared/purchaseCheck';
import type { AffordabilityInput } from '../lib/affordability';
import {
    buildShoppingRequest,
    impactForOffer,
    impactForShoppingOffer,
    impactForShoppingOfferUsing,
    impactFromResult,
    majorToMinor,
    parseAffordabilityData,
    pilotCountryFor,
    moneyStampOf,
    refineTemplateFor,
    verdictMoneyChanged,
    sanitizeShoppingQuery,
    shoppingRequestFromResult,
} from '../lib/shoppingIntent';
import { parseAffordabilityResult } from '../lib/affordabilityResult';
import type { AffordabilityResultV1 } from '../lib/affordabilityResult';
import type { AtlasAffordabilityData } from '../lib/shoppingIntent';

// pool = 10/day × 10 days = 100; greenCeiling = 60; solvency needs balance − P ≥ 0 + 20.
const input = (over: Partial<AffordabilityInput> = {}): AffordabilityInput => ({
    price: null,
    balance: 500,
    safeToSpendDaily: 10,
    daysUntilPayday: 10,
    committedBeforePayday: 0,
    currency: 'GBP',
    ...over,
});

const atlas = (over: Partial<AtlasAffordabilityData> = {}): AtlasAffordabilityData => ({
    price: null,
    item_query: 'headphones',
    item_label: 'headphones',
    ...over,
});

function build(a: AtlasAffordabilityData | null, ai: AffordabilityInput | null = input(), extra: { currencyCode?: string; region?: string | null } = {}) {
    return buildShoppingRequest({
        atlas: a,
        currencyCode: extra.currencyCode ?? 'GBP',
        region: extra.region === undefined ? 'United Kingdom' : extra.region,
        affordabilityInput: ai,
        result: ai ? evaluateAffordability(ai) : null,
    });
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

    it('enforces a stated cap even when the wallet could cover far more', () => {
        const rich = input({ balance: 100000, safeToSpendDaily: 500 });
        const r = search(build(atlas({ price_max: 50, price_max_inclusive: false }), rich));
        expect(r.priceMax).toEqual({ minor: 5000, inclusive: false });
        expect(r.budgetSource).toBe('stated');
    });

    it('converts OMR to baisa', () => {
        const omr = input({ currency: 'OMR' });
        const r = search(build(atlas({ price_max: 12.5, price_max_inclusive: true }), omr, { currencyCode: 'OMR', region: 'Oman' }));
        expect(r.priceMax?.minor).toBe(12500);
        expect(r.country).toBe('OM');
    });

    it('a stated range with UNKNOWN finances still searches, source stated, no suggested cap', () => {
        const r = search(build(atlas({ price_max: 50, price_max_inclusive: false }), null));
        expect(r.budgetSource).toBe('stated');
        const open = search(build(atlas(), null));
        expect(open.priceMax).toBeNull();
        expect(open.budgetSource).toBe('unknown');
    });
});

describe('buildShoppingRequest — evaluate intent', () => {
    it('the purchase price of an evaluate request is NOT a search cap', () => {
        const r = search(build(atlas({ price: 400, intent: 'evaluate' })));
        expect(r.intent).toBe('evaluate');
        // Capped only by the affordability engine's suggested ceiling, never by £400.
        expect(r.priceMax?.minor).not.toBe(40000);
        expect(r.priceMax).toEqual({ minor: 6000, inclusive: true });
        expect(r.budgetSource).toBe('suggested');
    });

    it('with unknown finances an evaluate request carries no cap at all', () => {
        const r = search(build(atlas({ price: 400, intent: 'evaluate' }), null));
        expect(r.priceMax).toBeNull();
        expect(r.budgetSource).toBe('unknown');
    });

    it('infers evaluate from a lone price with no intent', () => {
        expect(search(build(atlas({ price: 400 }), null)).intent).toBe('evaluate');
    });
});

describe('buildShoppingRequest — open-ended "what can I afford"', () => {
    it('suggests the existing greenCeiling, visibly, inclusive', () => {
        const ai = input();
        const r = search(build(atlas(), ai));
        expect(r.priceMax).toEqual({ minor: Math.round(evaluateAffordability(ai).greenCeiling * 100), inclusive: true });
        expect(r.budgetSource).toBe('suggested');
    });

    it('zero spending capacity → no buy-now search', () => {
        const r = build(atlas(), input({ safeToSpendDaily: 0 }));
        expect(r).toEqual({ kind: 'skip', reason: 'no_capacity' });
    });

    it('a bills/buffer breach at the suggested cap → no buy-now search', () => {
        // Pool 100 → cap 60, but balance 70 − 60 = 10 < buffer 20.
        const r = build(atlas(), input({ balance: 70 }));
        expect(r).toEqual({ kind: 'skip', reason: 'no_capacity' });
    });

    it('explicit browse_later with zero capacity still searches, with no cap and no buy-now claim', () => {
        const r = search(build(atlas({ intent: 'browse_later' }), input({ safeToSpendDaily: 0 })));
        expect(r.intent).toBe('browse_later');
        expect(r.priceMax).toBeNull();
    });
});

describe('buildShoppingRequest — other', () => {
    it('skips with nothing to search for, or an unplaceable market', () => {
        expect(build(atlas({ item_query: null, item_label: null }))).toEqual({ kind: 'skip', reason: 'no_query' });
        expect(build(atlas(), input(), { currencyCode: 'XXX', region: 'Nowhere' })).toEqual({ kind: 'skip', reason: 'unsupported_market' });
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

describe('impactForOffer — never falsely reassuring', () => {
    it('green with no breach is safe, with remaining spending money', () => {
        const r = impactForOffer(30, input());
        expect(r).toEqual({ kind: 'safe', remainingAfter: 70 });
    });

    it('amber is tight', () => {
        expect(impactForOffer(80, input()).kind).toBe('tight');
    });

    it('over the pool is save_first', () => {
        expect(impactForOffer(150, input())).toEqual({ kind: 'save_first', remainingAfter: null });
    });

    it('a bill/buffer breach is save_first even when the pool would cover it', () => {
        // £30 is inside the pool (£100) but balance 40 − 30 = 10 < committed 0 + buffer 20.
        const ai = input({ balance: 40 });
        expect(evaluateAffordability({ ...ai, price: 30 }).breachesCommitted).toBe(true);
        expect(impactForOffer(30, ai).kind).toBe('save_first');
        // And committed bills: balance 100, bills 90 → breach.
        expect(impactForOffer(5, input({ balance: 100, committedBeforePayday: 90 })).kind).toBe('save_first');
    });

    it('a zero pool never yields safe', () => {
        const r = impactForOffer(1, input({ safeToSpendDaily: 0 }));
        expect(r.kind).toBe('save_first');
        expect(r.kind).not.toBe('safe');
    });

    it('unknown / missing context never yields safe', () => {
        expect(impactForOffer(10, null).kind).toBe('unknown');
        expect(impactForOffer(10, undefined).kind).toBe('unknown');
        expect(impactForOffer(10, input({ balance: NaN })).kind).toBe('unknown');
        expect(impactForOffer(NaN, input()).kind).toBe('unknown');
        expect(impactForOffer(0, input()).kind).toBe('unknown');
    });

    it('uses the same engine input as the card: the verdict matches evaluateAffordability', () => {
        const ai = input();
        for (const p of [10, 59, 61, 99, 101]) {
            const v = evaluateAffordability({ ...ai, price: p }).verdict;
            const k = impactForOffer(p, ai).kind;
            expect(k).toBe(v === 'green' ? 'safe' : v === 'amber' ? 'tight' : 'save_first');
        }
    });
});

describe('impactForShoppingOffer', () => {
    const base = { currency: 'GBP', itemPriceMinor: 2000, feesMinor: 0, totalComplete: true };

    it('scores the complete total', () => {
        expect(impactForShoppingOffer({ ...base, totalMinor: 2400 }, input()).kind).toBe('safe');
        expect(impactForShoppingOffer({ ...base, totalMinor: 9000 }, input()).kind).toBe('tight');
    });

    it('a total that is known but not complete is never scored as safe or tight', () => {
        const partial = { ...base, totalMinor: 2400, totalComplete: false };
        expect(impactForShoppingOffer(partial, input()).kind).toBe('unknown');
        expect(impactForShoppingOffer({ ...partial, totalMinor: 9000 }, input()).kind).toBe('unknown');
    });

    it('unconfirmed delivery is never "safe" — only a definite save_first survives', () => {
        expect(impactForShoppingOffer({ ...base, totalMinor: null, totalComplete: false }, input()).kind).toBe('unknown');
        expect(impactForShoppingOffer({ ...base, itemPriceMinor: 20000, totalMinor: null, totalComplete: false }, input()).kind).toBe('save_first');
    });

    it('a currency mismatch is unknown', () => {
        expect(impactForShoppingOffer({ ...base, currency: 'USD', totalMinor: 2000 }, input()).kind).toBe('unknown');
    });
});

describe('refineTemplateFor', () => {
    const fmt = (n: number) => `£${n}`;
    const req = (over: any) => ({ ...search(build(atlas({ price_max: 50, price_max_inclusive: false }))), ...over });

    it('asks about the cap, or just the item when there is none', () => {
        expect(refineTemplateFor(req({}), fmt)).toEqual({ template: 'Can I afford {item} for {amount}?', tokens: { '{item}': 'headphones', '{amount}': '£50' } });
        expect(refineTemplateFor(req({ priceMin: { minor: 3000, inclusive: true } }), fmt).tokens['{amount}' as '{item}']).toBe('£50');
        expect(refineTemplateFor(req({ priceMax: null }), fmt).template).toBe('Can I afford {item}?');
    });

    // "Find options" only lives on a verdict card, so the sent text must be a purchase to the server.
    it.each(['en', ...SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en')])('%s: sending the prefill gets a verdict at that price', (code) => {
        const tpl = refineTemplateFor(req({}), fmt);
        const table: Record<string, string> = code === 'en' ? {} : getAutoTranslations(code as (typeof SUPPORTED_LANGUAGE_CODES)[number]) ?? {};
        const text = String(table[tpl.template] ?? tpl.template)
            .split('{item}').join('headphones').split('{amount}').join('£50');
        const purchase = extractPurchase(text, 'GBP', '2026-11-05', { conversational: true, history: [] });
        expect(purchase?.price).toBe(50);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// The live verdict card (affordability_result.v1) → "Find options"
// ─────────────────────────────────────────────────────────────────────────────

const verdict = (over: Record<string, unknown> = {}): AffordabilityResultV1 => {
    const r = parseAffordabilityResult({
        version: 1, verdict: 'yes', currency: 'GBP', item: 'wireless headphones', price: 40, per: 'once',
        split_ways: null, your_share: null, window: 'until_next_money', window_days: 10, window_budget: 100,
        left_after: 60, per_day_after: 6, ceiling: 100, next_money_date: null, wait_until: null,
        daily_impact: null, yearly_cost: null, reason_code: 'fits_until_next_money', ...over,
    });
    if (!r) throw new Error('fixture failed to parse');
    return r;
};
const GB = { country: 'GB' };

describe('shoppingRequestFromResult — whose number is the cap', () => {
    it("treats the item's own price as stated", () => {
        const r = shoppingRequestFromResult(verdict({ price: 40, ceiling: 100 }), GB);
        expect(r?.budgetSource).toBe('stated');
        expect(r?.priceMax?.minor).toBe(4000);
    });
    it('marks a cap taken from the spending ceiling as suggested', () => {
        const r = shoppingRequestFromResult(verdict({ price: 400, ceiling: 100 }), GB);
        expect(r?.budgetSource).toBe('suggested');
        expect(r?.priceMax?.minor).toBe(10000);
    });
});

describe('shoppingRequestFromResult — when there is no button', () => {
    it('builds a find request for a named one-off in GBP/GB', () => {
        expect(shoppingRequestFromResult(verdict(), GB)).toEqual({
            v: 1, intent: 'find', query: 'wireless headphones', mustHaves: [], quantity: 1,
            priceMin: null, priceMax: { minor: 4000, inclusive: true },
            currency: 'GBP', country: 'GB', condition: 'new', budgetSource: 'stated',
        });
    });

    it('no item (or a blank one) → null', () => {
        expect(shoppingRequestFromResult(verdict({ item: null }), GB)).toBeNull();
        expect(shoppingRequestFromResult(verdict({ item: '   ' }), GB)).toBeNull();
    });

    it.each(['day', 'week', 'month'])('a recurring cost (per %s) → null', (per) => {
        expect(shoppingRequestFromResult(verdict({ per, daily_impact: 2, yearly_cost: 700 }), GB)).toBeNull();
    });

    it('a split price → null', () => {
        expect(shoppingRequestFromResult(verdict({ split_ways: 3, your_share: 13.33 }), GB)).toBeNull();
    });

    it('outside the UK pilot (non-GBP, or a non-GB country) → null', () => {
        expect(shoppingRequestFromResult(verdict({ currency: 'EUR' }), GB)).toBeNull();
        expect(shoppingRequestFromResult(verdict(), { country: 'FR' })).toBeNull();
        expect(shoppingRequestFromResult(verdict(), { country: null })).toBeNull();
        expect(shoppingRequestFromResult(verdict(), { country: undefined })).toBeNull();
    });

    it('zero, negative or missing ceiling is save-first → null (a priced verdict too)', () => {
        expect(shoppingRequestFromResult(verdict({ ceiling: 0 }), GB)).toBeNull();
        expect(shoppingRequestFromResult(verdict({ ceiling: -12 }), GB)).toBeNull();
        expect(shoppingRequestFromResult(verdict({ ceiling: null }), GB)).toBeNull();
        expect(shoppingRequestFromResult(verdict({ verdict: 'not_yet', ceiling: 0, left_after: null }), GB)).toBeNull();
    });
});

describe('shoppingRequestFromResult — the cap', () => {
    it('price below the ceiling → the price is the cap (never suggest more than they asked about)', () => {
        const req = shoppingRequestFromResult(verdict({ price: 40, ceiling: 100 }), GB);
        expect(req?.priceMax).toEqual({ minor: 4000, inclusive: true });
    });

    it('price above the ceiling → the ceiling is the cap: not_yet, ceiling £30, £50 item caps at £30', () => {
        const req = shoppingRequestFromResult(
            verdict({ verdict: 'not_yet', price: 50, ceiling: 30, window_budget: 30, left_after: null }), GB,
        );
        expect(req?.priceMax).toEqual({ minor: 3000, inclusive: true });
        expect(req?.budgetSource).toBe('suggested');
    });

    it('price equal to the ceiling → that amount, inclusive', () => {
        expect(shoppingRequestFromResult(verdict({ price: 30, ceiling: 30 }), GB)?.priceMax).toEqual({ minor: 3000, inclusive: true });
    });

    it('no stated price (spend-up-to answer) → the ceiling is the cap', () => {
        const req = shoppingRequestFromResult(
            verdict({ verdict: 'no_price', price: null, ceiling: 42.5, left_after: null, per_day_after: null }), GB,
        );
        expect(req?.priceMax).toEqual({ minor: 4250, inclusive: true });
    });

    it('keeps pence exact (no float drift)', () => {
        expect(shoppingRequestFromResult(verdict({ price: 19.99, ceiling: 100 }), GB)?.priceMax?.minor).toBe(1999);
    });

    it('strips price words the item may carry', () => {
        expect(shoppingRequestFromResult(verdict({ item: 'headphones under £50' }), GB)?.query).toBe('headphones');
    });
});

describe('impactFromResult — from the server numbers, never falsely reassuring', () => {
    it('inside the window with room to spare → safe, with what is left', () => {
        expect(impactFromResult(40, verdict())).toEqual({ kind: 'safe', remainingAfter: 60, scope: 'payday' });
    });

    it('inside the window but under ~10% left → tight', () => {
        expect(impactFromResult(95, verdict())).toEqual({ kind: 'tight', remainingAfter: 5, scope: 'payday' });
        expect(impactFromResult(100, verdict())).toEqual({ kind: 'tight', remainingAfter: 0, scope: 'payday' });
    });

    it('exactly 10% left is safe', () => {
        expect(impactFromResult(90, verdict()).kind).toBe('safe');
    });

    it('over the ceiling → save_first with no figure', () => {
        expect(impactFromResult(100.01, verdict())).toEqual({ kind: 'save_first', remainingAfter: null });
        expect(impactFromResult(250, verdict())).toEqual({ kind: 'save_first', remainingAfter: null });
    });

    it('a null window_budget is unknown, never safe', () => {
        expect(impactFromResult(10, verdict({ window_budget: null }))).toEqual({ kind: 'unknown', remainingAfter: null });
        expect(impactFromResult(10, verdict({ window_budget: null, ceiling: 100 })).kind).toBe('unknown');
    });

    it('a bad total is unknown', () => {
        for (const bad of [0, -5, NaN, Infinity]) {
            expect(impactFromResult(bad, verdict()).kind).toBe('unknown');
        }
    });

    it('borrowing from later days (ceiling above today\'s budget) is tight, not safe', () => {
        // Judged as today: window_budget = what is left today, ceiling = until next money.
        const r = verdict({ window: 'today', window_days: 1, window_budget: 8, ceiling: 120, price: 60 });
        expect(impactFromResult(60, r)).toEqual({ kind: 'tight', remainingAfter: 60, scope: 'payday' });
        expect(impactFromResult(130, r).kind).toBe('save_first');
    });

    it('a small purchase inside today\'s own room is safe and reports the room left to payday', () => {
        const r = verdict({ window: 'today', window_days: 1, window_budget: 8, ceiling: 120, price: 5 });
        expect(impactFromResult(5, r)).toEqual({ kind: 'safe', remainingAfter: 115, scope: 'payday' });
    });

    it('no ceiling on the result falls back to the window budget', () => {
        const r = { ...verdict(), ceiling: null } as AffordabilityResultV1;
        expect(impactFromResult(60, r)).toEqual({ kind: 'safe', remainingAfter: 40, scope: 'payday' });
        expect(impactFromResult(101, r).kind).toBe('save_first');
    });

    it('a negative window budget never yields safe', () => {
        const r = verdict({ window_budget: -20, ceiling: -20, verdict: 'not_yet', left_after: null });
        expect(impactFromResult(10, r).kind).toBe('save_first');
    });
});

describe('impactFromResult scope — what "leaves £X" is left of', () => {
    it('a weekend verdict is the weekend budget, a date or no-price verdict is "this budget"', () => {
        const weekend = verdict({ window: 'weekend', window_budget: 60, ceiling: 60 });
        expect(impactFromResult(40, weekend)).toEqual({ kind: 'safe', remainingAfter: 20, scope: 'weekend' });
        const date = verdict({ window: 'date', window_budget: 60, ceiling: 60 });
        expect(impactFromResult(40, date).scope).toBe('budget');
        const noPrice = verdict({ window: 'today', verdict: 'no_price', price: null, window_budget: 60, ceiling: 60 });
        expect(impactFromResult(40, noPrice).scope).toBe('budget');
    });

    it('an until-next-money or priced today verdict is payday', () => {
        expect(impactFromResult(40, verdict({ window: 'until_next_money' })).scope).toBe('payday');
        expect(impactFromResult(40, verdict({ window: 'today' })).scope).toBe('payday');
        expect(impactFromResult(40, verdict({ window: 'unspecified' })).scope).toBe('payday');
    });
});

describe('impactForShoppingOfferUsing — same offer rules, any scorer', () => {
    const r = verdict();
    const score = (o: { itemPriceMinor: number; feesMinor: number; totalMinor: number | null; currency?: string; totalComplete?: boolean }) =>
        impactForShoppingOfferUsing(
            { currency: 'GBP', totalComplete: o.totalMinor !== null, ...o },
            'GBP',
            (t) => impactFromResult(t, r),
        );

    it('scores a complete total', () => {
        expect(score({ itemPriceMinor: 3500, feesMinor: 0, totalMinor: 4000 }).kind).toBe('safe');
        expect(score({ itemPriceMinor: 9900, feesMinor: 0, totalMinor: 10400 }).kind).toBe('save_first');
    });

    it('unconfirmed delivery: only a definite save_first survives, a pass is unknown', () => {
        expect(score({ itemPriceMinor: 3500, feesMinor: 0, totalMinor: null }).kind).toBe('unknown');
        expect(score({ itemPriceMinor: 10500, feesMinor: 0, totalMinor: null }).kind).toBe('save_first');
    });

    it('a £40 item with £3.99 delivery but an unconfirmed fee (total incomplete) gets no pass', () => {
        expect(score({ itemPriceMinor: 4000, feesMinor: 0, totalMinor: 4399, totalComplete: false }).kind).toBe('unknown');
        // ...but a definite overrun on the known part still stands.
        expect(score({ itemPriceMinor: 10000, feesMinor: 0, totalMinor: 10399, totalComplete: false }).kind).toBe('save_first');
    });

    it('another currency is unknown', () => {
        expect(score({ itemPriceMinor: 3500, feesMinor: 0, totalMinor: 4000, currency: 'EUR' }).kind).toBe('unknown');
    });
});

describe('pilotCountryFor — only UK shoppers get the button', () => {
    const buttonFor = (region: string | null | undefined, currency = 'GBP') =>
        shoppingRequestFromResult(verdict({ currency }), { country: pilotCountryFor(region, currency) }) !== null;

    it('the chosen country wins over the wallet currency: a GBP wallet set to Nigeria gets no button', () => {
        expect(buttonFor('United Kingdom')).toBe(true);
        expect(buttonFor('Nigeria')).toBe(false);
        expect(buttonFor('Ireland')).toBe(false);
        expect(buttonFor('United States')).toBe(false);
    });

    it('a non-GBP wallet gets no button even in the UK', () => {
        expect(buttonFor('United Kingdom', 'NGN')).toBe(false);
        expect(buttonFor('United Kingdom', 'EUR')).toBe(false);
        expect(buttonFor('Nigeria', 'NGN')).toBe(false);
        expect(buttonFor('UAE', 'AED')).toBe(false);
    });

    it('with no country chosen (null, blank, the context placeholder) the GBP wallet stands in', () => {
        for (const region of [null, undefined, '', '  ', 'Unknown']) expect(buttonFor(region)).toBe(true);
        expect(buttonFor('Unknown', 'NGN')).toBe(false);
        expect(buttonFor(null, 'EUR')).toBe(false);
    });

    it('a country value we cannot place hides the feature rather than guessing', () => {
        expect(pilotCountryFor('Europe', 'GBP')).toBeNull();
        expect(pilotCountryFor('Narnia', 'GBP')).toBeNull();
        expect(buttonFor('Europe')).toBe(false);
    });
});

describe('verdictMoneyChanged', () => {
    const ctx = { safeToSpend: 100, walletBalance: 500, todaySpending: 10 };

    it('is false until the figures differ from when the verdict was first shown', () => {
        const seen: Record<string, string> = {};
        expect(verdictMoneyChanged(seen, 'm1', moneyStampOf(ctx))).toBe(false);
        expect(verdictMoneyChanged(seen, 'm1', moneyStampOf({ ...ctx }))).toBe(false);
        expect(verdictMoneyChanged(seen, 'm1', moneyStampOf({ ...ctx, safeToSpend: 40 }))).toBe(true);
    });

    it('a verdict first shown after the spend starts from the new figures', () => {
        const seen: Record<string, string> = {};
        verdictMoneyChanged(seen, 'm1', moneyStampOf(ctx));
        expect(verdictMoneyChanged(seen, 'm2', moneyStampOf({ ...ctx, safeToSpend: 40 }))).toBe(false);
    });

    it('no context yet is not a change', () => {
        const seen: Record<string, string> = {};
        expect(verdictMoneyChanged(seen, 'm1', moneyStampOf(null))).toBe(false);
        expect(verdictMoneyChanged(seen, 'm1', moneyStampOf(ctx))).toBe(false);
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
});
