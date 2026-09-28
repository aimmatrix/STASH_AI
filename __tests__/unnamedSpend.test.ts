/**
 * An amount-only Quick Expense spend is filed under its category's name
 * (launch review 2026-09-27, 5.2). That name is not a merchant: it must never
 * become a recent chip or a "detected subscription" (review 2026-09-28).
 */
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/cache/persistentCache', () => ({
    buildKey: (...p: string[]) => p.join(':'),
    getCache: jest.fn(() => null),
    hydrateCacheEntry: jest.fn(async () => null),
    setCache: jest.fn(),
}));

import { isUnnamedSpend, unnamedSpendMerchant } from '../lib/unnamedSpend';
import { dedupeRecentMerchants } from '../lib/recentMerchants';

describe('isUnnamedSpend', () => {
    it('is true when the merchant is just the category name, any case or spacing', () => {
        expect(isUnnamedSpend('Food', 'Food')).toBe(true);
        expect(isUnnamedSpend('  food ', 'Food')).toBe(true);
        expect(isUnnamedSpend(unnamedSpendMerchant('Transport'), 'Transport')).toBe(true);
    });

    it('is false for a real merchant, or missing values', () => {
        expect(isUnnamedSpend('Tesco', 'Food')).toBe(false);
        expect(isUnnamedSpend('Food', 'Transport')).toBe(false);
        expect(isUnnamedSpend('', 'Food')).toBe(false);
        expect(isUnnamedSpend('Food', null)).toBe(false);
        expect(isUnnamedSpend(null, 'Food')).toBe(false);
    });
});

describe('recent chips skip amount-only spends', () => {
    it('drops rows whose merchant is their category, keeps real merchants', () => {
        const recents = dedupeRecentMerchants([
            { merchant: 'Food', category: 'Food', amount: -3.5 },
            { merchant: 'Greggs', category: 'Food', amount: -2.1 },
            { merchant: 'Transport', category: 'Transport', amount: -1.75 },
            { merchant: 'Bolt', category: 'Transport', amount: -6 },
        ]);
        expect(recents.map((r) => r.merchant)).toEqual(['Greggs', 'Bolt']);
    });
});
