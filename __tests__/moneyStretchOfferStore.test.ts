const mockStorage: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (key: string) => mockStorage[key] ?? null),
        setItem: jest.fn(async (key: string, value: string) => { mockStorage[key] = value; }),
        removeItem: jest.fn(async (key: string) => { delete mockStorage[key]; }),
    },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    MAX_OFFER_HISTORY,
    appendOfferRecord,
    clearOfferHistory,
    loadOfferHistory,
    normalizeOfferHistory,
    offerHistoryKey,
    recordOfferEvent,
} from '../lib/moneyStretch';

beforeEach(() => {
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    jest.clearAllMocks();
});

describe('offerStore', () => {
    it('records and loads newest first', async () => {
        await recordOfferEvent('u1', { type: 'shown', periodKey: 'cash:2026-11-19', at: 1000 });
        await recordOfferEvent('u1', { type: 'dismissed', periodKey: 'cash:2026-11-19', at: 2000 });
        const h = await loadOfferHistory('u1');
        expect(h?.map((r) => r.type)).toEqual(['dismissed', 'shown']);
    });

    it('is keyed per user', async () => {
        await recordOfferEvent('u1', { type: 'shown', periodKey: 'cash:x', at: 1 });
        expect(await loadOfferHistory('u2')).toEqual([]);
        expect(offerHistoryKey('u1')).not.toBe(offerHistoryKey('u2'));
    });

    it('keeps only the last ~20 entries', async () => {
        for (let i = 0; i < 30; i++) await recordOfferEvent('u1', { type: 'shown', periodKey: `cash:${i}`, at: i + 1 });
        const h = await loadOfferHistory('u1');
        expect(h).toHaveLength(MAX_OFFER_HISTORY);
        expect(h?.[0].periodKey).toBe('cash:29');
    });

    it('does not lose two quick writes', async () => {
        await Promise.all([
            recordOfferEvent('u1', { type: 'shown', periodKey: 'a', at: 1 }),
            recordOfferEvent('u1', { type: 'dismissed', periodKey: 'a', at: 2 }),
        ]);
        expect(await loadOfferHistory('u1')).toHaveLength(2);
    });

    it('a corrupt or unreadable store reads as null (policy stays quiet), not empty', async () => {
        mockStorage[offerHistoryKey('u1')] = '{not json';
        expect(await loadOfferHistory('u1')).toBeNull();
        (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('boom'));
        expect(await loadOfferHistory('u1')).toBeNull();
        expect(await loadOfferHistory('')).toBeNull();
    });

    it('a failed write resolves null and never throws', async () => {
        (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('full'));
        await expect(recordOfferEvent('u1', { type: 'shown', periodKey: 'a' })).resolves.toBeNull();
    });

    it('drops malformed entries', () => {
        expect(normalizeOfferHistory([{ type: 'shown', at: 1, periodKey: 'a' }, { type: 'bogus', at: 1, periodKey: 'a' }, null, { type: 'shown', at: 'x', periodKey: 'a' }, { type: 'shown', at: 1, periodKey: '' }]))
            .toHaveLength(1);
        expect(normalizeOfferHistory('nope')).toEqual([]);
        expect(appendOfferRecord([], { type: 'shown', at: 5, periodKey: 'a' })).toHaveLength(1);
    });

    it('clears', async () => {
        await recordOfferEvent('u1', { type: 'shown', periodKey: 'a' });
        await clearOfferHistory('u1');
        expect(await loadOfferHistory('u1')).toEqual([]);
    });
});
