import {
    dedupeRecentMerchants,
    filterRecentMerchants,
    formatRecentAmount,
    rememberRecentMerchant,
    RECENT_MERCHANTS_LIMIT,
} from '../lib/recentMerchants';
import { __resetMemoryCacheForTests } from '../lib/cache/persistentCache';

// jest.mock calls are hoisted above the imports by babel-jest.
jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(() => Promise.resolve(null)),
    setItem: jest.fn(() => Promise.resolve()),
    removeItem: jest.fn(() => Promise.resolve()),
    getAllKeys: jest.fn(() => Promise.resolve([])),
    multiRemove: jest.fn(() => Promise.resolve()),
    clear: jest.fn(() => Promise.resolve()),
}));


describe('dedupeRecentMerchants', () => {
    it('keeps the newest occurrence of each name, case-insensitively, with its category', () => {
        const out = dedupeRecentMerchants([
            { merchant: 'Pret', category: 'Food', amount: -3.4 },
            { merchant: 'TfL', category: 'Transport', amount: -2.8 },
            { merchant: 'pret ', category: 'Shopping', amount: -9 },
            { merchant: 'Tesco', category: 'Food', amount: -12.5 },
        ]);
        expect(out).toEqual([
            { merchant: 'Pret', category: 'Food', amount: 3.4 },
            { merchant: 'TfL', category: 'Transport', amount: 2.8 },
            { merchant: 'Tesco', category: 'Food', amount: 12.5 },
        ]);
    });

    it('skips blank names and caps at the limit', () => {
        const rows = [{ merchant: '   ', category: 'Food', amount: -1 }, { merchant: null, category: null, amount: null }];
        for (let i = 0; i < 20; i++) rows.push({ merchant: `Shop ${i}`, category: 'Shopping', amount: -i });
        const out = dedupeRecentMerchants(rows);
        expect(out).toHaveLength(RECENT_MERCHANTS_LIMIT);
        expect(out[0].merchant).toBe('Shop 0');
    });

    it('falls back to Other when a row has no category', () => {
        expect(dedupeRecentMerchants([{ merchant: 'Cash', category: null, amount: null }])).toEqual([
            { merchant: 'Cash', category: 'Other', amount: 0 },
        ]);
    });
});

describe('filterRecentMerchants', () => {
    const recents = [
        { merchant: 'Pret', category: 'Food', amount: 3.4 },
        { merchant: 'Tesco Express', category: 'Food', amount: 12 },
        { merchant: 'TfL', category: 'Transport', amount: 2.8 },
    ];

    it('returns everything when nothing is typed', () => {
        expect(filterRecentMerchants(recents, '')).toBe(recents);
        expect(filterRecentMerchants(recents, '   ')).toBe(recents);
    });

    it('matches typed text anywhere in the name, ignoring case', () => {
        expect(filterRecentMerchants(recents, 'ex').map((r) => r.merchant)).toEqual(['Tesco Express']);
        expect(filterRecentMerchants(recents, 'T').map((r) => r.merchant)).toEqual(['Pret', 'Tesco Express', 'TfL']);
    });

    it('hides a chip that exactly matches what is already typed', () => {
        expect(filterRecentMerchants(recents, 'pret')).toEqual([]);
    });
});

describe('rememberRecentMerchant', () => {
    beforeEach(() => __resetMemoryCacheForTests());

    it('puts the saved merchant first, with its latest amount, and dedupes an older entry', () => {
        rememberRecentMerchant('u1', 'TfL', 'Transport', 2.8);
        rememberRecentMerchant('u1', 'Pret', 'Food', 3.4);
        const next = rememberRecentMerchant('u1', 'tfl', 'Transport', 3.1);
        expect(next).toEqual([
            { merchant: 'tfl', category: 'Transport', amount: 3.1 },
            { merchant: 'Pret', category: 'Food', amount: 3.4 },
        ]);
    });
});

describe('formatRecentAmount', () => {
    it('shows 2 dp, drops a bare .00, and hides zero/invalid', () => {
        expect(formatRecentAmount(3.4)).toBe('3.40');
        expect(formatRecentAmount(5)).toBe('5');
        expect(formatRecentAmount(12.345)).toBe('12.35');
        expect(formatRecentAmount(0)).toBe('');
        expect(formatRecentAmount(NaN)).toBe('');
    });
});
