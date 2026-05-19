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

import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useSWRQuery } from '../hooks/useSWRQuery';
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
