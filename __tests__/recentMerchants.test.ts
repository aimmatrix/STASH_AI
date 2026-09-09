import {
    dedupeRecentMerchants,
    filterRecentMerchants,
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
            { merchant: 'Pret', category: 'Food' },
            { merchant: 'TfL', category: 'Transport' },
            { merchant: 'pret ', category: 'Shopping' },
            { merchant: 'Tesco', category: 'Food' },
        ]);
        expect(out).toEqual([
            { merchant: 'Pret', category: 'Food' },
            { merchant: 'TfL', category: 'Transport' },
            { merchant: 'Tesco', category: 'Food' },
        ]);
    });

    it('skips blank names and caps at the limit', () => {
        const rows = [{ merchant: '   ', category: 'Food' }, { merchant: null, category: null }];
        for (let i = 0; i < 20; i++) rows.push({ merchant: `Shop ${i}`, category: 'Shopping' });
        const out = dedupeRecentMerchants(rows);
        expect(out).toHaveLength(RECENT_MERCHANTS_LIMIT);
        expect(out[0].merchant).toBe('Shop 0');
    });

    it('falls back to Other when a row has no category', () => {
        expect(dedupeRecentMerchants([{ merchant: 'Cash', category: null }])).toEqual([
            { merchant: 'Cash', category: 'Other' },
        ]);
    });
});

describe('filterRecentMerchants', () => {
    const recents = [
        { merchant: 'Pret', category: 'Food' },
        { merchant: 'Tesco Express', category: 'Food' },
        { merchant: 'TfL', category: 'Transport' },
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

    it('puts the saved merchant first and dedupes an older entry for it', () => {
        rememberRecentMerchant('u1', 'TfL', 'Transport');
        rememberRecentMerchant('u1', 'Pret', 'Food');
        const next = rememberRecentMerchant('u1', 'tfl', 'Transport');
        expect(next.map((r) => r.merchant)).toEqual(['tfl', 'Pret']);
    });
});
