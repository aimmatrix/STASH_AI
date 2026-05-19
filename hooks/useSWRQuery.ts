/**
 * useSWRQuery — generic stale-while-revalidate hook.
 *
 * Behavior:
 *   1. On mount: sync read from memory cache. If hit, render data immediately
 *      with `isStale` indicating freshness.
 *   2. If no memory hit, also kicks off an async hydrate from AsyncStorage —
 *      if disk has it, `data` populates without ever showing a skeleton.
 *   3. If no cache OR cache is stale, fires the fetcher in the background.
 *   4. On success: cache updated, `data` refreshed, `isRefreshing` false.
 *   5. On error: `data` preserved (last-good behavior), `error` set.
 *   6. `refetch()` always hits the network.
 *
 * `enabled: false` (e.g. logged-out user) parks the hook in an idle state.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    getCache,
    hydrateCacheEntry,
    setCache,
} from '../lib/cache/persistentCache';

export interface UseSWRQueryArgs<TData> {
    /** Fully-namespaced cache key (use buildKey() to construct). */
    key: string | null;
    /** Time-to-live for the cache entry in milliseconds. */
    ttlMs: number;
    /** The actual data fetcher. */
    fetcher: () => Promise<TData>;
    /** When false, the hook idles (does not fetch, returns null data). */
    enabled?: boolean;
}

export interface UseSWRQueryResult<TData> {
    data: TData | null;
    /** True when the only data shown is older than ttlMs. */
    isStale: boolean;
    /** True while a background or initial fetch is in flight. */
    isRefreshing: boolean;
    /** True when no data has ever been shown AND a fetch is in flight (cold-load). */
    isInitialLoading: boolean;
    error: string | null;
    refetch: () => Promise<void>;
}

export function useSWRQuery<TData>({
    key,
    ttlMs,
    fetcher,
    enabled = true,
}: UseSWRQueryArgs<TData>): UseSWRQueryResult<TData> {
    const [data, setData] = useState<TData | null>(() => {
        if (!key || !enabled) return null;
        const hit = getCache<TData>(key, ttlMs);
        return hit?.data ?? null;
    });
    const [isStale, setIsStale] = useState<boolean>(() => {
        if (!key || !enabled) return false;
        const hit = getCache<TData>(key, ttlMs);
        return hit ? hit.isStale : false;
    });
    const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    // Guard against stale fetches resolving after the key changed.
    const activeKeyRef = useRef<string | null>(key);
    activeKeyRef.current = key;

    const fetcherRef = useRef(fetcher);
    fetcherRef.current = fetcher;

    const runFetch = useCallback(
        async (forKey: string): Promise<void> => {
            setIsRefreshing(true);
            setError(null);
            try {
                const result = await fetcherRef.current();
                if (activeKeyRef.current !== forKey) return;
                setCache<TData>(forKey, result);
                setData(result);
                setIsStale(false);
                setIsRefreshing(false);
            } catch (err) {
                if (activeKeyRef.current !== forKey) return;
                setError(err instanceof Error ? err.message : 'Failed to load');
                setIsRefreshing(false);
            }
        },
        [],
    );

    useEffect(() => {
        if (!key || !enabled) {
            setData(null);
            setIsStale(false);
            setIsRefreshing(false);
            setError(null);
            return;
        }

        const hit = getCache<TData>(key, ttlMs);
        if (hit) {
            setData(hit.data);
            setIsStale(hit.isStale);
            // Refresh in background if stale; otherwise nothing to do.
            if (hit.isStale) void runFetch(key);
            return;
        }

        // No memory hit. Try AsyncStorage in parallel with a fresh fetch.
        let cancelled = false;
        (async () => {
            const disk = await hydrateCacheEntry<TData>(key, ttlMs);
            if (cancelled || activeKeyRef.current !== key) return;
            if (disk) {
                setData(disk.data);
                setIsStale(disk.isStale);
            }
        })();

        void runFetch(key);

        return () => {
            cancelled = true;
        };
    }, [key, enabled, ttlMs, runFetch]);

    const refetch = useCallback(async (): Promise<void> => {
        if (!key) return;
        await runFetch(key);
    }, [key, runFetch]);

    const isInitialLoading = data === null && isRefreshing;

    return { data, isStale, isRefreshing, isInitialLoading, error, refetch };
}
