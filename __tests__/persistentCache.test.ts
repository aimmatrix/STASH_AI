/**
 * __tests__/persistentCache.test.ts
 *
 * Coverage for the shared persistent cache (lib/cache/persistentCache.ts):
 *   - getCache returns null when no entry
 *   - setCache + getCache round-trip with isStale=false inside TTL
 *   - getCache marks entry stale once TTL elapses
 *   - invalidate wipes matching memory entries (and calls AsyncStorage.multiRemove)
 *   - snapshot/restore round-trip (used by optimisticMutate)
 *   - hydrateCache repopulates memory from AsyncStorage
 *   - hydrateCache returns null on schema-version mismatch
 *   - buildKey produces stable, namespaced keys
 */

const asyncStore: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn((k: string) => Promise.resolve(asyncStore[k] ?? null)),
        setItem: jest.fn((k: string, v: string) => {
            asyncStore[k] = v;
            return Promise.resolve();
        }),
        removeItem: jest.fn((k: string) => {
            delete asyncStore[k];
            return Promise.resolve();
        }),
        getAllKeys: jest.fn(() => Promise.resolve(Object.keys(asyncStore))),
        multiRemove: jest.fn((keys: string[]) => {
            for (const k of keys) delete asyncStore[k];
            return Promise.resolve();
        }),
        clear: jest.fn(() => {
            for (const k of Object.keys(asyncStore)) delete asyncStore[k];
            return Promise.resolve();
        }),
    },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';

import {
    buildKey,
    getCache,
    setCache,
    invalidate,
    snapshot,
    restore,
    hydrateCache,
    __resetMemoryCacheForTests,
    __NAMESPACE_FOR_TESTS,
} from '../lib/cache/persistentCache';

const TTL = 5 * 60 * 1000; // 5 min

describe('persistentCache', () => {
    beforeEach(() => {
        __resetMemoryCacheForTests();
        for (const k of Object.keys(asyncStore)) delete asyncStore[k];
        jest.useRealTimers();
    });

    it('buildKey returns a stable namespaced key', () => {
        const k = buildKey('user-1', 'cashflow', 'current');
        expect(k).toBe(`${__NAMESPACE_FOR_TESTS}user-1:cashflow:current`);
    });

    it('returns null when no entry exists', () => {
        expect(getCache('missing', TTL)).toBeNull();
    });

    it('returns data with isStale=false inside TTL', () => {
        setCache('k', { hello: 'world' });
        const hit = getCache<{ hello: string }>('k', TTL);
        expect(hit?.data).toEqual({ hello: 'world' });
        expect(hit?.isStale).toBe(false);
    });

    it('marks entry stale after TTL elapses', () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2026-05-13T10:00:00Z'));
        setCache('k', 42);
        // Advance just past TTL.
        jest.setSystemTime(new Date(Date.now() + TTL + 1));
        const hit = getCache<number>('k', TTL);
        expect(hit?.data).toBe(42);
        expect(hit?.isStale).toBe(true);
    });

    it('invalidate wipes matching memory and disk entries', async () => {
        setCache('swr:v1:user-1:cashflow:current', 1);
        setCache('swr:v1:user-1:net-worth:30d', 2);
        setCache('swr:v1:user-2:cashflow:current', 3);

        await invalidate('swr:v1:user-1:');

        expect(getCache('swr:v1:user-1:cashflow:current', TTL)).toBeNull();
        expect(getCache('swr:v1:user-1:net-worth:30d', TTL)).toBeNull();
        expect(getCache<number>('swr:v1:user-2:cashflow:current', TTL)?.data).toBe(3);
    });

    it('snapshot + restore round-trip preserves data and timestamp', () => {
        setCache('k', { v: 1 });
        const snap = snapshot<{ v: number }>('k');
        expect(snap?.data).toEqual({ v: 1 });

        setCache('k', { v: 2 });
        expect(getCache<{ v: number }>('k', TTL)?.data).toEqual({ v: 2 });

        restore('k', snap);
        expect(getCache<{ v: number }>('k', TTL)?.data).toEqual({ v: 1 });
    });

    it('restore(null) deletes the entry', () => {
        setCache('k', { v: 1 });
        restore('k', null);
        expect(getCache('k', TTL)).toBeNull();
    });

    it('hydrateCache repopulates memory from AsyncStorage', async () => {
        // Reset BEFORE priming — __resetMemoryCacheForTests also wipes
        // AsyncStorage to keep tests isolated.
        __resetMemoryCacheForTests();
        asyncStore['k-disk'] = JSON.stringify({ v: 'v1', data: { hi: 'there' }, timestamp: Date.now() });
        const out = await hydrateCache<{ hi: string }>('k-disk');
        expect(out).toEqual({ hi: 'there' });
        // Memory now warm.
        expect(getCache<{ hi: string }>('k-disk', TTL)?.data).toEqual({ hi: 'there' });
    });

    it('hydrateCache returns null on schema-version mismatch and drops the entry', async () => {
        asyncStore['k-bad'] = JSON.stringify({ v: 'v0', data: 'old', timestamp: Date.now() });
        const out = await hydrateCache('k-bad');
        expect(out).toBeNull();
        expect(asyncStore['k-bad']).toBeUndefined();
    });
});


describe('disk read races', () => {
    beforeEach(() => __resetMemoryCacheForTests());

    it('keeps a network write that finishes before an older disk read', async () => {
        let resolve!: (raw: string) => void;
        (AsyncStorage.getItem as jest.Mock).mockImplementationOnce(() => new Promise(done => { resolve = done; }));
        const reading = hydrateCache<number>('race');
        setCache('race', 20);
        resolve(JSON.stringify({ v: 'v1', data: 10, timestamp: Date.now() - TTL }));
        expect(await reading).toBe(20);
        expect(getCache('race', TTL)?.data).toBe(20);
    });

    it('does not resurrect data invalidated during a disk read', async () => {
        let resolve!: (raw: string) => void;
        (AsyncStorage.getItem as jest.Mock).mockImplementationOnce(() => new Promise(done => { resolve = done; }));
        const reading = hydrateCache<number>('race');
        await invalidate('race');
        resolve(JSON.stringify({ v: 'v1', data: 10, timestamp: Date.now() }));
        expect(await reading).toBeNull();
        expect(getCache('race', TTL)).toBeNull();
    });
});
