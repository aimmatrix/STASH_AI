/**
 * useNetWorth — shared hook backing the new "Net Worth Hub" screen
 * (`app/net-worth.tsx`, owned by Cursor 1), the compact "Net Worth" tile
 * at the TOP of the dashboard (`app/(tabs)/index.tsx`, owned by Cursor 2),
 * and any future surface that needs the user's net-worth snapshot + history.
 *
 * Single source of truth for the NetWorthResponse shape — other agents may
 * mirror a local copy for now, but this hook's exported type is canonical.
 *
 * Caching strategy: results keyed by (userId, window) are stashed in a
 * module-level Map so re-entering a screen does NOT immediately re-fetch.
 * Cache entries expire after CACHE_TTL_MS (5 minutes). Mirrors the
 * `useCardInsights` / `useCashflowSummary` pattern verbatim.
 *
 * Errors do NOT clear the previously-successful data — the UI keeps showing
 * the last good response while surfacing `error`. This matches user
 * preference for resilient UI on flaky networks.
 *
 * NOTE on `historyAvailable`: snapshot-derived history only starts populating
 * once `bank_account_balance_snapshots` records exist for the user. The daily
 * snapshot job began writing rows when that feature shipped, so most users
 * will see `historyAvailable: false` for ≥1 day after launch. The screen
 * should fall back to a flat baseline in that case.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import {
    buildKey,
    getCache,
    setCache,
    hydrateCacheEntry,
    __resetMemoryCacheForTests as resetPersistentCache,
} from '../lib/cache/persistentCache';
import { isProRequiredError } from '../lib/functionsErrorInfo';

export type NetWorthWindow = '30d' | '90d' | '365d';

/**
 * Per-window change delta. `deltaPct` is null when `fromMinor` is zero (would
 * otherwise be division-by-zero), so consumers must null-check before
 * rendering a percentage.
 */
export interface NetWorthChangeEntry {
    fromMinor: number;
    toMinor: number;
    deltaMinor: number;
    deltaPct: number | null;
}

export interface NetWorthHistoryPoint {
    date: string;
    netWorthMinor: number;
    liquidMinor: number;
    debtMinor: number;
}

export interface NetWorthBreakdownLiquid {
    accountId?: string;
    accountType?: string;
    institutionName: string;
    accountName: string;
    balanceMinor: number;
    currency: string;
}

export interface NetWorthBreakdownDebt {
    accountId?: string;
    accountType?: string;
    institutionName: string;
    accountName: string;
    balanceMinor: number;
    currency: string;
    /** Present for CREDIT_CARD when the provider supplied a limit; null for LOAN. */
    limitMinor: number | null;
    /** Present for CREDIT_CARD with a positive limit; null for LOAN / unlimited cards. */
    utilization: number | null;
}

/** Coverage / freshness metadata — optional for legacy (pre-overhaul) responses. */
export interface NetWorthCoverage {
    accountCount: number;
    includedAccountCount: number;
    excludedAccountCount: number;
    /** Max `bank_connections.last_synced_at` across active connections, or null. */
    latestSyncedAt: string | null;
    /**
     * True when every included account had a balance snapshot by the selected
     * window start — required before comparison drivers are trustworthy.
     */
    historyComplete: boolean;
}

export interface NetWorthTopDriver {
    accountId: string;
    accountType: string;
    institutionName: string;
    accountName: string;
    /** Raw balance change in total currency (to − from). */
    deltaMinor: number;
    /**
     * Net-worth impact: liquid ↑ / debt ↓ → positive; liquid ↓ / debt ↑ → negative.
     */
    effectMinor: number;
}

/** Selected-window comparison — omitted when start-of-period coverage is incomplete. */
export interface NetWorthComparison {
    days: number;
    fromDate: string;
    toDate: string;
    netWorthDeltaMinor: number;
    liquidDeltaMinor: number;
    debtDeltaMinor: number;
    topDrivers: NetWorthTopDriver[];
}

/** Canonical response shape returned by the `net-worth` edge function. */
export interface NetWorthResponse {
    window: NetWorthWindow;
    asOfDate: string;
    netWorthMinor: number;
    liquidMinor: number;
    debtMinor: number;
    currency: string;
    history: NetWorthHistoryPoint[];
    change: {
        change7d: NetWorthChangeEntry | null;
        change30d: NetWorthChangeEntry | null;
        change90d: NetWorthChangeEntry | null;
    };
    breakdown: {
        liquid: NetWorthBreakdownLiquid[];
        debt: NetWorthBreakdownDebt[];
    };
    historyAvailable: boolean;
    /**
     * false => the server could NOT fetch live FX rates, so netWorthMinor /
     * liquidMinor / debtMinor / history are a raw sum across accounts held in
     * DIFFERENT currencies, labelled with whichever currency is most common.
     * The number is meaningless as a single figure. true => everything is
     * converted into the profile currency and safe to display.
     *
     * Undefined on responses from the pre-FX deployment of the `net-worth`
     * function (live v9 at time of writing), so consumers must treat
     * `undefined` as "unknown, assume fine" and only special-case an explicit
     * `false`. Once the FX build is deployed everywhere this can become
     * required.
     */
    fx_converted?: boolean;
    /**
     * Optional coverage metadata (overhaul). Absent on legacy responses —
     * consumers must not require it. When present, `accountCount === 0` (or
     * `includedAccountCount === 0`) means the numeric zeros are NOT a factual
     * net worth and must not be quoted by Atlas / shown as £0 wealth.
     */
    coverage?: NetWorthCoverage;
    /** Optional selected-window comparison; omitted when unreliable. */
    comparison?: NetWorthComparison;
}

/**
 * Whether a NetWorthResponse is safe to display / quote as the user's linked
 * net worth. Legacy responses without `coverage` remain supported (only an
 * explicit fx_converted:false or a post-overhaul empty coverage blocks them).
 */
export function isNetWorthAvailable(data: NetWorthResponse | null | undefined): boolean {
    if (!data) return false;
    if (data.fx_converted === false) return false;
    if (data.coverage) {
        if (data.coverage.accountCount === 0) return false;
        if (data.coverage.includedAccountCount === 0) return false;
    }
    return true;
}

export interface UseNetWorthResult {
    data: NetWorthResponse | null;
    loading: boolean;
    error: string | null;
    proRequired: boolean;
    refetch: () => Promise<void>;
}

/** 5-minute TTL on the in-memory cache. Mirrors useCardInsights / useCashflowSummary. */
export const CACHE_TTL_MS = 5 * 60 * 1000;

function cacheKey(userId: string, window: NetWorthWindow): string {
    return buildKey(userId, 'net-worth', window);
}

/**
 * Exposed for tests so the cache can be wiped between cases.
 * Not for app code — production callers should let TTL handle expiry.
 */
export function __resetNetWorthCacheForTests(): void {
    resetPersistentCache();
}

export function useNetWorth(window: NetWorthWindow = '30d'): UseNetWorthResult {
    const { user } = useAuth();
    const userId = user?.id ?? null;

    const [data, setData] = useState<NetWorthResponse | null>(null);
    const [loading, setLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [proRequired, setProRequired] = useState<boolean>(false);

    // Track the active (userId, window) so a stale in-flight fetch
    // can't overwrite state after the caller swaps targets.
    const activeKeyRef = useRef<string | null>(null);

    const fetchNetWorth = useCallback(
        async (force: boolean): Promise<void> => {
            if (!userId) {
                // Idle state — no fetch when the user is not logged in.
                activeKeyRef.current = null;
                setData(null);
                setLoading(false);
                setError(null);
                setProRequired(false);
                return;
            }

            const key = cacheKey(userId, window);
            activeKeyRef.current = key;

            // Cache check (skipped on force=true so refetch() always hits the network).
            if (!force) {
                const cached = getCache<NetWorthResponse>(key, CACHE_TTL_MS);
                if (cached && !cached.isStale) {
                    setData(cached.data);
                    setLoading(false);
                    setError(null);
                    setProRequired(false);
                    return;
                }
            }

            setLoading(true);
            setError(null);
            setProRequired(false);

            try {
                const { data: fnData, error: fnError } = await supabase.functions.invoke<NetWorthResponse>(
                    'net-worth',
                    { body: { window } },
                );

                // Bail if the caller has moved on to a different (userId, window).
                if (activeKeyRef.current !== key) return;

                if (fnError) {
                    if (await isProRequiredError(fnError)) {
                        setProRequired(true);
                        setLoading(false);
                        return;
                    }
                    // Preserve previously-successful data on error.
                    setError(fnError.message || 'Failed to load net worth');
                    setLoading(false);
                    return;
                }

                if (!fnData) {
                    setError('Failed to load net worth');
                    setLoading(false);
                    return;
                }

                setCache<NetWorthResponse>(key, fnData);
                setData(fnData);
                setProRequired(false);
                setLoading(false);
            } catch (err) {
                if (activeKeyRef.current !== key) return;
                if (await isProRequiredError(err)) {
                    setProRequired(true);
                    setLoading(false);
                    return;
                }
                // Preserve `data` — do not clear on error.
                setError(err instanceof Error ? err.message : 'Failed to load net worth');
                setLoading(false);
            }
        },
        [userId, window],
    );

    useEffect(() => {
        // Reset error state on identifier change so stale errors do not bleed
        // across users/windows. Data is intentionally preserved by fetchNetWorth
        // when a cache hit lands; here we synchronously hydrate from cache (if
        // present) so the consumer never sees an empty flash on a re-mount.
        if (!userId) {
            setData(null);
            setLoading(false);
            setError(null);
            setProRequired(false);
            return;
        }
        const key = cacheKey(userId, window);
        const cached = getCache<NetWorthResponse>(key, CACHE_TTL_MS);
        if (cached && !cached.isStale) {
            setData(cached.data);
        } else if (!cached) {
            void hydrateCacheEntry<NetWorthResponse>(key, CACHE_TTL_MS).then((disk) => {
                if (disk && activeKeyRef.current === key) setData(disk.data);
            });
        }
        // Fire the fetch — fetchNetWorth itself short-circuits on a fresh cache hit.
        void fetchNetWorth(false);
    }, [userId, window, fetchNetWorth]);

    const refetch = useCallback(async (): Promise<void> => {
        await fetchNetWorth(true);
    }, [fetchNetWorth]);

    return { data, loading, error, proRequired, refetch };
}
