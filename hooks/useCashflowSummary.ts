/**
 * useCashflowSummary — shared hook backing the new "Cashflow Hub" screen
 * (`app/cashflow.tsx`, owned by Cursor 1), the compact "Cashflow" tile
 * on the dashboard (`app/(tabs)/index.tsx`, owned by Cursor 2), and any
 * future surface that needs the user's current/previous pay-cycle rollup.
 *
 * Single source of truth for the CashflowSummary shape — other agents may
 * mirror a local copy for now, but this hook's exported type is canonical.
 *
 * Caching strategy: results keyed by (userId, cycle) are stashed in a
 * module-level Map so re-entering a screen does NOT immediately re-fetch.
 * Cache entries expire after CACHE_TTL_MS (5 minutes). Mirrors the
 * `useCardInsights` pattern verbatim — see that hook for prior art.
 *
 * Errors do NOT clear the previously-successful data — the UI keeps showing
 * the last good response while surfacing `error`. This matches user
 * preference for resilient UI on flaky networks.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

/** Canonical response shape returned by the `cashflow-summary` edge function. */
export interface CashflowSummary {
    cycle: 'current' | 'previous';
    cycleStart: string;
    cycleEnd: string;
    daysElapsed: number;
    daysRemaining: number;
    income: {
        expectedMinor: number;
        actualMinor: number;
        deltaMinor: number;
    };
    expenses: {
        totalMinor: number;
        byCategory: Array<{ category: string; spendMinor: number; pct: number }>;
        dailyAvgMinor: number;
        largestMerchants: Array<{ name: string; spendMinor: number; count: number }>;
    };
    subscriptions: {
        monthlyEstMinor: number;
        dueThisCycle: Array<{
            id: string;
            name: string;
            amountMinor: number;
            nextBillingDate: string;
            billingDay: number | null;
        }>;
    };
    comparison: {
        previousIncomeMinor: number;
        previousExpensesMinor: number;
        expensesDeltaPct: number | null;
        topGrowingCategory: { category: string; deltaPct: number } | null;
    } | null;
    safeToSpendPerDayMinor: number | null;
}

export type CashflowCycle = 'current' | 'previous';

export interface UseCashflowSummaryResult {
    data: CashflowSummary | null;
    loading: boolean;
    error: string | null;
    refetch: () => Promise<void>;
}

/** 5-minute TTL on the in-memory cache. Mirrors useCardInsights. */
export const CACHE_TTL_MS = 5 * 60 * 1000;

interface CacheEntry {
    data: CashflowSummary;
    timestamp: number;
}

/** Module-level cache shared across all hook callers. */
const cache: Map<string, CacheEntry> = new Map();

function cacheKey(userId: string, cycle: CashflowCycle): string {
    return `${userId}::${cycle}`;
}

/**
 * Exposed for tests so the cache can be wiped between cases.
 * Not for app code — production callers should let TTL handle expiry.
 */
export function __resetCashflowSummaryCacheForTests(): void {
    cache.clear();
}

export function useCashflowSummary(
    cycle: CashflowCycle = 'current',
): UseCashflowSummaryResult {
    const { user } = useAuth();
    const userId = user?.id ?? null;

    const [data, setData] = useState<CashflowSummary | null>(null);
    const [loading, setLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    // Track the active (userId, cycle) so a stale in-flight fetch
    // can't overwrite state after the caller swaps targets.
    const activeKeyRef = useRef<string | null>(null);

    const fetchSummary = useCallback(
        async (force: boolean): Promise<void> => {
            if (!userId) {
                // Idle state — no fetch when the user is not logged in.
                activeKeyRef.current = null;
                setData(null);
                setLoading(false);
                setError(null);
                return;
            }

            const key = cacheKey(userId, cycle);
            activeKeyRef.current = key;

            // Cache check (skipped on force=true so refetch() always hits the network).
            if (!force) {
                const cached = cache.get(key);
                if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
                    setData(cached.data);
                    setLoading(false);
                    setError(null);
                    return;
                }
            }

            setLoading(true);
            setError(null);

            try {
                const { data: fnData, error: fnError } = await supabase.functions.invoke<CashflowSummary>(
                    'cashflow-summary',
                    { body: { cycle } },
                );

                // Bail if the caller has moved on to a different (userId, cycle).
                if (activeKeyRef.current !== key) return;

                if (fnError) {
                    // Preserve previously-successful data on error.
                    setError(fnError.message || 'Failed to load cashflow summary');
                    setLoading(false);
                    return;
                }

                if (!fnData) {
                    setError('Failed to load cashflow summary');
                    setLoading(false);
                    return;
                }

                cache.set(key, { data: fnData, timestamp: Date.now() });
                setData(fnData);
                setLoading(false);
            } catch (err) {
                if (activeKeyRef.current !== key) return;
                // Preserve `data` — do not clear on error.
                setError(err instanceof Error ? err.message : 'Failed to load cashflow summary');
                setLoading(false);
            }
        },
        [userId, cycle],
    );

    useEffect(() => {
        // Reset error state on identifier change so stale errors do not bleed
        // across users/cycles. Data is intentionally preserved by fetchSummary
        // when a cache hit lands; here we synchronously hydrate from cache (if
        // present) so the consumer never sees an empty flash on a re-mount.
        if (!userId) {
            setData(null);
            setLoading(false);
            setError(null);
            return;
        }
        const key = cacheKey(userId, cycle);
        const cached = cache.get(key);
        if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
            setData(cached.data);
        }
        // Fire the fetch — fetchSummary itself short-circuits on a fresh cache hit.
        void fetchSummary(false);
    }, [userId, cycle, fetchSummary]);

    const refetch = useCallback(async (): Promise<void> => {
        await fetchSummary(true);
    }, [fetchSummary]);

    return { data, loading, error, refetch };
}
