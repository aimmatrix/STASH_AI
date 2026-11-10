import { ITEM_CHOICE_LABELS, adjustedRequest, itemChoices, itemOptions, priceChoices, sameItem } from '../lib/shoppingAdjust';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import type { ShoppingRequestV1 } from '../supabase/functions/_shared/shoppingContract';

const REQUEST: ShoppingRequestV1 = {
    v: 1, intent: 'find', query: 'shoes', mustHaves: [], quantity: 1, priceMin: null,
    priceMax: { minor: 6000, inclusive: true }, currency: 'GBP', country: 'GB', condition: 'new', budgetSource: 'suggested',
};

describe('price choices', () => {
    it('offer round lower limits and end at the limit the verdict allows', () => {
        expect(priceChoices(6000)).toEqual([2000, 4000, 6000]);
        expect(priceChoices(9409)).toEqual([3500, 6500, 9409]);
        expect(priceChoices(20000)).toEqual([8000, 14000, 20000]);
    });
    it('skip steps too small to be worth a tap', () => {
        expect(priceChoices(1000)).toEqual([500, 1000]);
        expect(priceChoices(400)).toEqual([400]);
    });
});

describe('item choices', () => {
    it('match singular and plural, and whole words only', () => {
        expect(itemChoices('shoe')).toEqual(itemChoices('Shoes'));
        expect(itemChoices('new bag')).toContain('Handbags');
        expect(itemChoices('baguette')).toEqual([]);
    });
    it('are empty for an item we have nothing narrower for', () => {
        expect(itemChoices('kettle')).toEqual([]);
    });
});

describe('item options', () => {
    it('lead with what was asked for, then the narrower kinds', () => {
        expect(itemOptions('shoes')).toEqual(['Shoes', 'Trainers', 'Boots', 'Sandals', 'Smart shoes']);
    });
    it.each(['running trainers', 'Running Trainers', 'white trainers', 'chelsea boots', 'smart shoes'])(
        'never repeat the item when it is already one of the kinds: %s', (query) => {
            const options = itemOptions(query);
            expect(new Set(options.map((o) => o.toLowerCase())).size).toBe(options.length);
            expect(options[0]).toBe(query.charAt(0).toUpperCase() + query.slice(1));
        },
    );
    it('compares ignoring case and spacing', () => {
        expect(sameItem(' White trainers', 'white TRAINERS ')).toBe(true);
        expect(sameItem('Trainers', 'White trainers')).toBe(false);
    });
});

describe('the next request', () => {
    it('counts a lower limit as chosen by the user', () => {
        const next = adjustedRequest(REQUEST, REQUEST, { priceMaxMinor: 4000 });
        expect(next.priceMax).toEqual({ minor: 4000, inclusive: true });
        expect(next.budgetSource).toBe('stated');
    });
    it('keeps a limit from the spending ceiling on our server when it is put back', () => {
        const lowered = adjustedRequest(REQUEST, REQUEST, { priceMaxMinor: 4000 });
        expect(adjustedRequest(lowered, REQUEST, { priceMaxMinor: 6000 }).budgetSource).toBe('suggested');
    });
    it('can never go above what the verdict allows', () => {
        expect(adjustedRequest(REQUEST, REQUEST, { priceMaxMinor: 9000 }).priceMax?.minor).toBe(6000);
    });
    it('keeps the limit when only the item changes, and the item when only the limit does', () => {
        const lowered = adjustedRequest(REQUEST, REQUEST, { priceMaxMinor: 4000 });
        const next = adjustedRequest(lowered, REQUEST, { query: 'Boots' });
        expect(next.query).toBe('Boots');
        expect(next.priceMax?.minor).toBe(4000);
    });
});

describe('every chip label', () => {
    it.each(SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en'))('%s has them all', (code) => {
        const table = getAutoTranslations(code) ?? {};
        for (const label of [...ITEM_CHOICE_LABELS, 'Up to {amount}', 'Something else']) expect(table[label]).toBeTruthy();
    });
});
