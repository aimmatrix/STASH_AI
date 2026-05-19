/**
 * useCardInsights — shared hook backing both the credit-card detail screen
 * (`app/credit-card/[id].tsx`, owned by Cursor 1) and the "Cards at a glance"
 * summary on `app/connected-accounts.tsx` (owned by Cursor 2).
 *
 * Single source of truth for the CardInsights shape — Cursor 1 mirrors a
 * local copy for now; this hook's exported type is canonical.
 *
 * Caching strategy: results keyed by (bankAccountId, window) are stashed in
 * a module-level Map so re-entering a screen does NOT immediately re-fetch.
 * Cache entries expire after CACHE_TTL_MS (5 minutes).
 *
 * Errors do NOT clear the previously-successful data — the UI keeps showing
 * the last good response while surfacing `error`.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
    buildKey,
    getCache,
    setCache,
    hydrateCacheEntry,
    __resetMemoryCacheForTests as resetPersistentCache,
} from '../lib/cache/persistentCache';

/** Canonical response shape returned by the `card-insights` edge function. */
export interface CardInsights {
    window: '30d' | '90d';
    totalSpendMinor: number;
    transactionCount: number;
    avgDailySpendMinor: number;
    categoryBreakdown: Array<{ category: string; spendMinor: number; pct: number }>;
    topMerchants: Array<{ name: string; spendMinor: number; count: number }>;
    largestTransactions: Array<{
        id: string;
        amount: number;
        merchant: string | null;
        description: string;
        date: string;
        category: string | null;
    }>;
    utilizationTrend: Array<{ date: string; ratio: number | null }>;
    statementDelta: {
        previousMinor: number | null;
        currentMinor: number;
        deltaPct: number | null;
    } | null;
}

export type CardInsightsWindow = '30d' | '90d';

export interface UseCardInsightsResult {
    data: CardInsights | null;
    loading: boolean;
    error: string | null;
    refetch: () => Promise<void>;
}

/** 5-minute TTL on the in-memory cache. */
export const CACHE_TTL_MS = 5 * 60 * 1000;

function cacheKey(bankAccountId: string, window: CardInsightsWindow): string {
    // bankAccountId is globally unique; no per-user prefix needed.
    return buildKey('shared', 'card-insights', bankAccountId, window);
}

/**
 * Exposed for tests so the cache can be wiped between cases.
 * Not for app code — production callers should let TTL handle expiry.
 */
export function __resetCardInsightsCacheForTests(): void {
    resetPersistentCache();
}

export function useCardInsights(
    bankAccountId: string | null | undefined,
    window: CardInsightsWindow,
): UseCardInsightsResult {
    const [data, setData] = useState<CardInsights | null>(null);
    const [loading, setLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    // Track the active (bankAccountId, window) so a stale in-flight fetch
    // can't overwrite state after the caller swaps targets.
    const activeKeyRef = useRef<string | null>(null);

    const fetchInsights = useCallback(
        async (force: boolean): Promise<void> => {
            if (!bankAccountId) {
                // Idle state — no fetch when bankAccountId is null/undefined.
                activeKeyRef.current = null;
                setData(null);
                setLoading(false);
                setError(null);
                return;
            }

            const key = cacheKey(bankAccountId, window);
            activeKeyRef.current = key;

            // Cache check (skipped on force=true so refetch() always hits the network).
            if (!force) {
                const cached = getCache<CardInsights>(key, CACHE_TTL_MS);
                if (cached && !cached.isStale) {
                    setData(cached.data);
                    setLoading(false);
                    setError(null);
                    return;
                }
            }

            setLoading(true);
            setError(null);

            try {
                const { data: fnData, error: fnError } = await supabase.functions.invoke<CardInsights>(
                    'card-insights',
                    { body: { bankAccountId, window } },
                );

                // Bail if the caller has moved on to a different (id, window).
                if (activeKeyRef.current !== key) return;

                if (fnError) {
                    // Preserve previously-successful data on error.
                    setError(fnError.message || 'Failed to load card insights');
                    setLoading(false);
                    return;
                }

                if (!fnData) {
                    setError('Failed to load card insights');
                    setLoading(false);
                    return;
                }

                setCache<CardInsights>(key, fnData);
                setData(fnData);
                setLoading(false);
            } catch (err) {
                if (activeKeyRef.current !== key) return;
                // Preserve `data` — do not clear on error.
                setError(err instanceof Error ? err.message : 'Failed to load card insights');
                setLoading(false);
            }
        },
        [bankAccountId, window],
    );

    useEffect(() => {
        // Reset error state on identifier change so stale errors do not bleed
        // across cards/windows. Data is intentionally preserved by fetchInsights
        // when a cache hit lands; here we synchronously hydrate from cache (if
        // present) so the consumer never sees an empty flash on a re-mount.
        if (!bankAccountId) {
            setData(null);
            setLoading(false);
            setError(null);
            return;
        }
        const key = cacheKey(bankAccountId, window);
        const cached = getCache<CardInsights>(key, CACHE_TTL_MS);
        if (cached && !cached.isStale) {
            setData(cached.data);
        } else if (!cached) {
            void hydrateCacheEntry<CardInsights>(key, CACHE_TTL_MS).then((disk) => {
                if (disk && activeKeyRef.current === key) setData(disk.data);
            });
        }
        // Fire the fetch — fetchInsights itself short-circuits on a fresh cache hit.
        void fetchInsights(false);
    }, [bankAccountId, window, fetchInsights]);

    const refetch = useCallback(async (): Promise<void> => {
        await fetchInsights(true);
    }, [fetchInsights]);

    return { data, loading, error, refetch };
}
