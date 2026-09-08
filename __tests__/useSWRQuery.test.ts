/**
 * __tests__/useSWRQuery.test.ts
 *
 * Coverage for useSWRQuery (hooks/useSWRQuery.ts):
 *   - Cold load: data starts null, becomes populated after fetcher resolves
 *   - Warm cache: synchronous hit, no fetcher call on mount
 *   - Stale-while-revalidate: stale hit returns data immediately AND triggers refetch
 *   - refetch() always hits the network even with a fresh cache
 *   - Error: preserves last-good data, exposes error
 *   - enabled=false: idle, fetcher not called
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
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useSWRQuery, type UseSWRQueryResult } from '../hooks/useSWRQuery';
import {
    setCache,
    getCache,
    __resetMemoryCacheForTests,
} from '../lib/cache/persistentCache';

const TTL = 60 * 1000;

describe('useSWRQuery', () => {
    beforeEach(() => {
        __resetMemoryCacheForTests();
        for (const k of Object.keys(asyncStore)) delete asyncStore[k];
        jest.useRealTimers();
    });

    it('cold load: null then populated', async () => {
        const fetcher = jest.fn().mockResolvedValue({ n: 1 });
        const { result } = renderHook(() =>
            useSWRQuery<{ n: number }>({ key: 'k', ttlMs: TTL, fetcher }),
        );

        expect(result.current.data).toBeNull();
        expect(result.current.isInitialLoading).toBe(true);

        await waitFor(() => expect(result.current.data).toEqual({ n: 1 }));
        expect(fetcher).toHaveBeenCalledTimes(1);
        expect(result.current.isRefreshing).toBe(false);
    });

    it('warm cache: sync data, no fetcher call', async () => {
        setCache('k', { n: 7 });
        const fetcher = jest.fn().mockResolvedValue({ n: 99 });
        const { result } = renderHook(() =>
            useSWRQuery<{ n: number }>({ key: 'k', ttlMs: TTL, fetcher }),
        );

        expect(result.current.data).toEqual({ n: 7 });
        expect(result.current.isStale).toBe(false);
        // Yield so any deferred effects run.
        await act(async () => {});
        expect(fetcher).not.toHaveBeenCalled();
    });

    it('stale-while-revalidate: returns stale data, fires refetch in background', async () => {
        // Use a tiny TTL and a real wait so the entry is provably aged past it.
        const SHORT_TTL = 5;
        setCache('k', { n: 1 });
        await new Promise((r) => setTimeout(r, 20));

        const fetcher = jest.fn().mockResolvedValue({ n: 2 });
        const { result } = renderHook(() =>
            useSWRQuery<{ n: number }>({ key: 'k', ttlMs: SHORT_TTL, fetcher }),
        );

        // Stale data shown immediately.
        expect(result.current.data).toEqual({ n: 1 });
        expect(result.current.isStale).toBe(true);

        await waitFor(() => expect(result.current.data).toEqual({ n: 2 }));
        expect(fetcher).toHaveBeenCalledTimes(1);
    });

    it('refetch() forces a network call even on fresh cache', async () => {
        setCache('k', { n: 1 });
        const fetcher = jest.fn().mockResolvedValue({ n: 2 });
        const { result } = renderHook(() =>
            useSWRQuery<{ n: number }>({ key: 'k', ttlMs: TTL, fetcher }),
        );

        await act(async () => {});
        expect(fetcher).not.toHaveBeenCalled();

        await act(async () => {
            await result.current.refetch();
        });
        expect(fetcher).toHaveBeenCalledTimes(1);
        expect(result.current.data).toEqual({ n: 2 });
    });

    it('preserves last-good data on error', async () => {
        setCache('k', { n: 1 });
        const fetcher = jest.fn().mockRejectedValue(new Error('flaky'));
        const { result } = renderHook(() =>
            useSWRQuery<{ n: number }>({ key: 'k', ttlMs: TTL, fetcher }),
        );

        await act(async () => {
            await result.current.refetch();
        });

        expect(result.current.data).toEqual({ n: 1 });
        expect(result.current.error).toBe('flaky');
    });

    it('enabled=false: idle, no fetcher call, null data', async () => {
        setCache('k', { n: 1 });
        const fetcher = jest.fn();
        const { result } = renderHook(() =>
            useSWRQuery({ key: 'k', ttlMs: TTL, fetcher, enabled: false }),
        );

        await act(async () => {});
        expect(fetcher).not.toHaveBeenCalled();
        expect(result.current.data).toBeNull();
    });

    it('null key: idle', async () => {
        const fetcher = jest.fn();
        renderHook(() => useSWRQuery({ key: null, ttlMs: TTL, fetcher }));
        await act(async () => {});
        expect(fetcher).not.toHaveBeenCalled();
    });
});

function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>(done => { resolve = done; });
    return { promise, resolve };
}

describe('query concurrency', () => {
    beforeEach(() => __resetMemoryCacheForTests());

    it('does not replace fresh results with a late disk snapshot', async () => {
        const disk = deferred<string>();
        (AsyncStorage.getItem as jest.Mock).mockImplementationOnce(() => disk.promise);
        const { result } = renderHook(() => useSWRQuery({ key: 'k', ttlMs: TTL, fetcher: async () => 20 }));
        await act(async () => {});
        expect(result.current.data).toBe(20);
        await act(async () => {
            disk.resolve(JSON.stringify({ v: 'v1', data: 10, timestamp: Date.now() - TTL }));
        });
        expect(result.current.data).toBe(20);
        expect(result.current.isStale).toBe(false);
    });

    it('shares a pending fetch across repeated refresh taps', async () => {
        const pending = deferred<number>();
        const fetcher = jest.fn(() => pending.promise);
        const { result } = renderHook(() => useSWRQuery({ key: 'k', ttlMs: TTL, fetcher }));
        let first!: Promise<void>;
        let second!: Promise<void>;
        act(() => { first = result.current.refetch(); second = result.current.refetch(); });
        await act(async () => { pending.resolve(12); await Promise.all([first, second]); });
        expect(fetcher).toHaveBeenCalledTimes(1);
        expect(result.current.data).toBe(12);
        expect(result.current.isRefreshing).toBe(false);
    });

    it('clears the previous account while a new account loads', async () => {
        setCache('a', 10);
        const pending = deferred<number>();
        const { result, rerender } = renderHook<UseSWRQueryResult<number>, { queryKey: string }>(({ queryKey }) =>
            useSWRQuery({ key: queryKey, ttlMs: TTL, fetcher: () => pending.promise }),
            { initialProps: { queryKey: 'a' } });
        expect(result.current.data).toBe(10);
        rerender({ queryKey: 'b' });
        expect(result.current.data).toBeNull();
        await act(async () => { pending.resolve(20); });
        expect(result.current.data).toBe(20);
    });

    it('ignores an earlier request when returning to the same key', async () => {
        const old = deferred<number>();
        const fresh = deferred<number>();
        const fetcher = jest.fn().mockImplementationOnce(() => old.promise).mockImplementation(() => fresh.promise);
        const { result, rerender } = renderHook<UseSWRQueryResult<number>, { enabled: boolean }>(({ enabled }) =>
            useSWRQuery<number>({ key: 'k', ttlMs: TTL, fetcher, enabled }),
            { initialProps: { enabled: true } });
        await act(async () => {});
        rerender({ enabled: false });
        await act(async () => { await result.current.refetch(); });
        expect(fetcher).toHaveBeenCalledTimes(1);
        rerender({ enabled: true });
        await act(async () => { fresh.resolve(20); });
        await act(async () => { old.resolve(10); });
        expect(result.current.data).toBe(20);
        expect(getCache('k', TTL)?.data).toBe(20);
    });

    it('does not publish or cache a request after unmount', async () => {
        const pending = deferred<number>();
        const { unmount } = renderHook(() => useSWRQuery({ key: 'k', ttlMs: TTL, fetcher: () => pending.promise }));
        unmount();
        await act(async () => { pending.resolve(10); });
        expect(getCache('k', TTL)).toBeNull();
    });
});
