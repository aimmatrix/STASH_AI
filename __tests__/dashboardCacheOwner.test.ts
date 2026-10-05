/**
 * lib/dashboardCache: the offline Home snapshot belongs to the account that fetched it.
 *
 * The key used to be global, and clearDashboardCache had no caller: on a shared phone
 * user A signs out, user B signs in, B's first refresh fails, and the catch path restored
 * A's cached financial dashboard for B. Now the snapshot is stored with its owner and only
 * served back to that owner; a cache from before owners existed has an unknown owner and is
 * never served; sign-out clears it. The 4 h max age and the new-day heroStale flag are intact.
 */
jest.mock('@react-native-community/netinfo', () => ({
    __esModule: true,
    default: { addEventListener: jest.fn(), fetch: jest.fn() },
}));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundup: jest.fn() }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { cacheDashboardData, clearDashboardCache, getCachedDashboardData } from '../lib/dashboardCache';

const CACHE_KEY = '@stashai_dashboard_cache';
const TS_KEY = '@stashai_dashboard_cache_ts';
const A = { walletBalance: 100, recentTransactions: [{ id: 't1', merchant: "A's private shop" }] };
const NOON = new Date(2026, 9, 5, 12, 0, 0);

beforeEach(async () => {
    jest.useFakeTimers({ now: NOON });
    await AsyncStorage.clear();
});
afterEach(() => jest.useRealTimers());

describe('the cache is served only to its owner', () => {
    it("user A's cache is never restored for user B", async () => {
        await cacheDashboardData(A, 'user-a');
        expect(await getCachedDashboardData('user-b')).toBeNull();
    });

    it("B getting nothing does not delete A's snapshot: A signing straight back in still gets it", async () => {
        await cacheDashboardData(A, 'user-a');
        expect(await getCachedDashboardData('user-b')).toBeNull();
        expect(await getCachedDashboardData('user-a')).toEqual(A);
    });

    it('the same user is still restored', async () => {
        await cacheDashboardData(A, 'user-a');
        expect(await getCachedDashboardData('user-a')).toEqual(A);
    });

    it('a new write by B replaces A\'s snapshot (one slot): A no longer gets it', async () => {
        await cacheDashboardData(A, 'user-a');
        await cacheDashboardData({ walletBalance: 5 }, 'user-b');
        expect(await getCachedDashboardData('user-a')).toBeNull();
        expect(await getCachedDashboardData('user-b')).toEqual({ walletBalance: 5 });
    });

    it('no user id: nothing is read and nothing is written', async () => {
        await cacheDashboardData(A, 'user-a');
        expect(await getCachedDashboardData(null)).toBeNull();
        expect(await getCachedDashboardData(undefined)).toBeNull();
        expect(await getCachedDashboardData('')).toBeNull();
        await clearDashboardCache();
        await cacheDashboardData(A, null);
        await cacheDashboardData(A, '');
        expect(await AsyncStorage.getItem(CACHE_KEY)).toBeNull();
    });

    it('the owner and the data are one value, so they cannot disagree', async () => {
        await cacheDashboardData(A, 'user-a');
        const stored = JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) as string);
        expect(stored).toEqual({ v: 2, owner: 'user-a', data: A });
    });
});

describe('a cache from before owners were recorded has an unknown owner', () => {
    const seedLegacy = async () => {
        await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(A)); // the bare payload, as it used to be written
        await AsyncStorage.setItem(TS_KEY, String(NOON.getTime()));
    };

    it('is not restored for anyone, including whoever wrote it', async () => {
        await seedLegacy();
        expect(await getCachedDashboardData('user-a')).toBeNull();
        await seedLegacy();
        expect(await getCachedDashboardData('user-b')).toBeNull();
    });

    it('is dropped on first read, so the old account\'s figures do not sit on the device', async () => {
        await seedLegacy();
        await getCachedDashboardData('user-b');
        await Promise.resolve();
        expect(await AsyncStorage.getItem(CACHE_KEY)).toBeNull();
        expect(await AsyncStorage.getItem(TS_KEY)).toBeNull();
    });

    it('a malformed or half-written envelope is treated the same way', async () => {
        for (const bad of [{ v: 2, data: A }, { v: 2, owner: '', data: A }, { v: 1, owner: 'user-a', data: A }, { owner: 'user-a', data: A }, 'nope', 7]) {
            await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(bad));
            await AsyncStorage.setItem(TS_KEY, String(NOON.getTime()));
            expect(await getCachedDashboardData('user-a')).toBeNull();
        }
    });

    it('a corrupt (non-JSON) value is null, never a throw', async () => {
        await AsyncStorage.setItem(CACHE_KEY, '{not json');
        await AsyncStorage.setItem(TS_KEY, String(NOON.getTime()));
        await expect(getCachedDashboardData('user-a')).resolves.toBeNull();
    });
});

describe('sign-out clears it', () => {
    it('clearDashboardCache removes the snapshot and its timestamp', async () => {
        await cacheDashboardData(A, 'user-a');
        await clearDashboardCache();
        expect(await getCachedDashboardData('user-a')).toBeNull();
        expect(await AsyncStorage.getItem(CACHE_KEY)).toBeNull();
        expect(await AsyncStorage.getItem(TS_KEY)).toBeNull();
    });

    it('never throws when storage fails', async () => {
        const spy = jest.spyOn(AsyncStorage, 'multiRemove').mockRejectedValueOnce(new Error('disk'));
        await expect(clearDashboardCache()).resolves.toBeUndefined();
        spy.mockRestore();
    });

    it('context/AuthContext calls it in the SIGNED_OUT handler', () => {
        const auth = require('fs').readFileSync(require('path').join(__dirname, '..', 'context', 'AuthContext.tsx'), 'utf8') as string;
        const block = auth.slice(auth.indexOf("if (_event === 'SIGNED_OUT')"));
        expect(block.slice(0, 3500)).toContain('clearDashboardCache()');
        expect(auth).toContain("from '../lib/dashboardCache'");
    });
});

describe('the existing guards are intact', () => {
    it('older than 4 hours is still dropped outright, even for the owner', async () => {
        await cacheDashboardData(A, 'user-a');
        jest.setSystemTime(NOON.getTime() + 4 * 60 * 60 * 1000 + 1000);
        expect(await getCachedDashboardData('user-a')).toBeNull();
    });

    it('written yesterday, still inside the window: served to the owner WITH heroStale', async () => {
        jest.setSystemTime(new Date(2026, 9, 5, 23, 30, 0));
        await cacheDashboardData(A, 'user-a');
        jest.setSystemTime(new Date(2026, 9, 6, 1, 0, 0));
        expect(await getCachedDashboardData('user-a')).toMatchObject({ walletBalance: 100, heroStale: true });
        // ...and still nothing for anyone else.
        expect(await getCachedDashboardData('user-b')).toBeNull();
    });

    it('lib/offlineQueue re-exports the same functions the hook imports', () => {
        const queue = jest.requireActual('../lib/offlineQueue');
        expect(queue.getCachedDashboardData).toBe(getCachedDashboardData);
        expect(queue.cacheDashboardData).toBe(cacheDashboardData);
        expect(queue.clearDashboardCache).toBe(clearDashboardCache);
    });
});
