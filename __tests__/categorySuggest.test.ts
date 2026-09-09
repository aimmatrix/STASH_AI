import { isKnownCategory, suggestCategory, suggestCategorySync } from '../lib/categorySuggest';

// jest.mock calls are hoisted above the imports by babel-jest.
jest.mock('../lib/merchantCategoryCache', () => ({ getCachedCategory: jest.fn(() => Promise.resolve(null)) }));

const recents = [
    { merchant: 'Costa Coffee', category: 'Food', amount: 2.9 },
    { merchant: 'Boots', category: 'Health', amount: 6.5 },
    { merchant: 'Weird Shop', category: 'NotARealCategory', amount: 1 },
];

describe('suggestCategorySync', () => {
    it('reuses the category of an exact recent match, ignoring case and spaces', () => {
        expect(suggestCategorySync('  costa coffee ', recents)).toEqual({ category: 'Food', source: 'recent' });
    });

    it('matches a recent name by prefix once 3+ chars are typed', () => {
        expect(suggestCategorySync('boo', recents)).toEqual({ category: 'Health', source: 'recent' });
        expect(suggestCategorySync('bo', recents)).toBeNull();
    });

    it('falls back to keyword rules', () => {
        expect(suggestCategorySync('Uber trip', recents)).toEqual({ category: 'Transport', source: 'rule' });
        expect(suggestCategorySync('Tesco', [])).toEqual({ category: 'Food', source: 'rule' });
    });

    it('returns null for empty, too-short, or unknown names', () => {
        expect(suggestCategorySync('', recents)).toBeNull();
        expect(suggestCategorySync('zz', recents)).toBeNull();
        expect(suggestCategorySync('Blorptastic Ltd', recents)).toBeNull();
    });

    it('ignores a recent whose category is not one of ours', () => {
        expect(suggestCategorySync('Weird Shop', recents)).toBeNull();
    });
});

describe('suggestCategory (async, with learned cache)', () => {
    it('prefers an exact recent over the learned cache', async () => {
        const lookup = jest.fn(async () => 'Shopping');
        await expect(suggestCategory('Costa Coffee', recents, lookup)).resolves.toEqual({ category: 'Food', source: 'recent' });
        expect(lookup).not.toHaveBeenCalled();
    });

    it('uses the learned cache before prefix matches and rules', async () => {
        const lookup = jest.fn(async () => 'Entertainment');
        await expect(suggestCategory('Boots Opticians', recents, lookup)).resolves.toEqual({
            category: 'Entertainment',
            source: 'learned',
        });
    });

    it('skips the cache for very short input and ignores unknown learned categories', async () => {
        const lookup = jest.fn(async () => 'Bogus');
        await expect(suggestCategory('ub', recents, lookup)).resolves.toBeNull();
        expect(lookup).not.toHaveBeenCalled();
        await expect(suggestCategory('uber', recents, lookup)).resolves.toEqual({ category: 'Transport', source: 'rule' });
    });

    it('survives a throwing cache lookup', async () => {
        const lookup = jest.fn(async () => { throw new Error('storage'); });
        await expect(suggestCategory('Pret', recents, lookup)).resolves.toEqual({ category: 'Food', source: 'rule' });
    });
});

describe('isKnownCategory', () => {
    it('accepts canonical names only', () => {
        expect(isKnownCategory('Food')).toBe(true);
        expect(isKnownCategory('food')).toBe(false);
        expect(isKnownCategory(null)).toBe(false);
    });
});
