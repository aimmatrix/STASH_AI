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
 *   6. `refetch()` hits the network, sharing an already-running request.
 *
 * `enabled: false` (e.g. logged-out user) parks the hook in an idle state.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
    // A new scope also distinguishes A → B → A and disable → enable, so an
    // earlier request can never publish into a later visit to the same key.
    const scope = useMemo(() => ({ key, enabled }), [key, enabled]);
    const activeScope = useRef<typeof scope | null>(scope);
    activeScope.current = scope;
    const [state, setState] = useState<{
        scope: typeof scope;
        data: TData | null;
        isStale: boolean;
        isRefreshing: boolean;
        error: string | null;
    }>(() => ({
        scope,
        data: key && enabled ? getCache<TData>(key, ttlMs)?.data ?? null : null,
        isStale: key && enabled ? getCache<TData>(key, ttlMs)?.isStale ?? false : false,
        isRefreshing: false,
        error: null as string | null,
    }));
    const lifecycleVersion = useRef(0);
    const successfulFetches = useRef(0);
    const fetcherRef = useRef(fetcher);
    fetcherRef.current = fetcher;
    const inFlight = useRef<{ scope: typeof scope; promise: Promise<void> } | null>(null);

    const runFetch = useCallback((): Promise<void> => {
        if (!key || !enabled || activeScope.current !== scope) return Promise.resolve();
        if (inFlight.current?.scope === scope) return inFlight.current.promise;
        setState(previous => ({ ...previous, isRefreshing: true, error: null }));
        const currentFetcher = fetcherRef.current;
        const version = lifecycleVersion.current;
        const promise = Promise.resolve().then(currentFetcher).then(result => {
            if (activeScope.current !== scope || lifecycleVersion.current !== version) return;
            successfulFetches.current += 1;
            setCache<TData>(key, result);
            setState({ scope, data: result, isStale: false, isRefreshing: false, error: null });
        }).catch(err => {
            if (activeScope.current !== scope || lifecycleVersion.current !== version) return;
            setState(previous => ({
                ...previous,
                isRefreshing: false,
                error: err instanceof Error ? err.message : 'Failed to load',
            }));
        }).finally(() => {
            if (inFlight.current?.promise === promise) inFlight.current = null;
        });
        inFlight.current = { scope, promise };
        return promise;
    }, [key, enabled, scope]);

    useEffect(() => {
        activeScope.current = scope;
        let cancelled = false;
        const hit = key && enabled ? getCache<TData>(key, ttlMs) : null;
        setState({
            scope,
            data: hit?.data ?? null,
            isStale: hit?.isStale ?? false,
            isRefreshing: false,
            error: null,
        });
        if (key && enabled) {
            if (!hit) {
                const successes = successfulFetches.current;
                void hydrateCacheEntry<TData>(key, ttlMs).then(disk => {
                    if (cancelled || activeScope.current !== scope || successfulFetches.current !== successes || !disk) return;
                    setState(previous => ({ ...previous, data: disk.data, isStale: disk.isStale }));
                });
            }
            if (!hit || hit.isStale) void runFetch();
        }
        return () => {
            cancelled = true;
            lifecycleVersion.current += 1;
            activeScope.current = null;
            inFlight.current = null;
        };
    }, [key, enabled, ttlMs, scope, runFetch]);

    // Never render another user's or another filter's data, even during the
    // render before the key-change effect runs.
    const current = state.scope === scope && enabled && key ? state : null;
    const data = current?.data ?? null;
    const isRefreshing = current?.isRefreshing ?? false;
    return {
        data,
        isStale: current?.isStale ?? false,
        isRefreshing,
        isInitialLoading: data === null && isRefreshing,
        error: current?.error ?? null,
        refetch: runFetch,
    };
}
