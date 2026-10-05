// lib/dashboardCache.ts
//
// The offline copy of the Home dashboard: the last good snapshot, restored by
// hooks/useDashboardData when a refresh fails (error, hard timeout, 15 s guard).
// Kept in its own light module (AsyncStorage + localDay only) so context/AuthContext
// can clear it on sign-out without pulling in the whole offline queue; lib/offlineQueue
// re-exports these three functions, so existing imports keep working.
//
// OWNER. The snapshot is somebody's financial dashboard (balances, activity,
// allowance), so it is stored WITH the id of the account that fetched it and only ever
// served back to that same account. The key used to be global: on a shared phone, user A
// signs out, user B signs in, B's first refresh fails, and A's dashboard was restored for
// B. Now:
//   - cacheDashboardData(data, userId) writes an envelope { v: 2, owner, data } in ONE
//     value, so the owner and the data can never disagree;
//   - getCachedDashboardData(userId) returns null unless the cached owner === userId;
//   - a cache written before owners existed (the bare payload, no envelope) has an
//     UNKNOWN owner and is never served: it is dropped on first read;
//   - context/AuthContext clears everything on SIGNED_OUT (clearDashboardCache).
// The 4 hour max age and the new-local-day heroStale flag are unchanged.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSameLocalDay } from './localDay';

const CACHE_KEY = '@stashai_dashboard_cache';
const CACHE_TIMESTAMP_KEY = '@stashai_dashboard_cache_ts';

/** Maximum age of cached dashboard data (4 hours) */
const CACHE_MAX_AGE_MS = 4 * 60 * 60 * 1000;

/** Envelope version. A stored value without it is a legacy, owner-less cache. */
const ENVELOPE_VERSION = 2;

interface CacheEnvelope {
    v: typeof ENVELOPE_VERSION;
    owner: string;
    data: unknown;
}

function isEnvelope(value: unknown): value is CacheEnvelope {
    if (!value || typeof value !== 'object') return false;
    const e = value as Partial<CacheEnvelope>;
    return e.v === ENVELOPE_VERSION && typeof e.owner === 'string' && e.owner.length > 0 && 'data' in e;
}

/** Save dashboard data to the local cache, owned by `userId`. No owner, nothing is written. */
export async function cacheDashboardData(data: any, userId: string | null | undefined): Promise<void> {
    if (!userId) return;
    try {
        const envelope: CacheEnvelope = { v: ENVELOPE_VERSION, owner: userId, data };
        await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(envelope));
        await AsyncStorage.setItem(CACHE_TIMESTAMP_KEY, Date.now().toString());
    } catch {
        // Non-critical — silently fail
    }
}

/**
 * Load the cached dashboard data for `userId`. Returns null if the cache is stale,
 * empty, owned by anyone else, or from before owners were recorded (unknown owner).
 */
export async function getCachedDashboardData(userId: string | null | undefined): Promise<any | null> {
    if (!userId) return null;
    try {
        const [raw, ts] = await Promise.all([
            AsyncStorage.getItem(CACHE_KEY),
            AsyncStorage.getItem(CACHE_TIMESTAMP_KEY),
        ]);

        if (!raw || !ts) return null;

        const age = Date.now() - Number(ts);
        if (age > CACHE_MAX_AGE_MS) return null;

        const parsed = JSON.parse(raw);
        if (!isEnvelope(parsed)) {
            // Legacy bare payload: whose it is cannot be told, so it is never served. Drop it
            // so the previous account's figures do not sit on the device for the whole 4 hours.
            void clearDashboardCache();
            return null;
        }
        // Another account's snapshot is theirs alone: neither served nor deleted here (the
        // owner may sign back in and still be inside the window; sign-out clears it anyway).
        if (parsed.owner !== userId) return null;

        const cached = parsed.data as any;
        // The safe-to-spend figure belongs to one LOCAL day. A snapshot written
        // yesterday (00:00–04:00 is inside the 4h window) is still good for the
        // wallet, activity and budgets, but its "left today" is yesterday's:
        // flag it so the hero says "Allowance unavailable" instead of showing
        // it as today's number (audit B8c).
        if (cached && typeof cached === 'object' && !isSameLocalDay(Number(ts), Date.now())) {
            return { ...cached, heroStale: true };
        }
        return cached;
    } catch {
        return null;
    }
}

/** Clear the dashboard cache (every account's: it is one slot). Never throws. */
export async function clearDashboardCache(): Promise<void> {
    try {
        await AsyncStorage.multiRemove([CACHE_KEY, CACHE_TIMESTAMP_KEY]);
    } catch {
        // best effort
    }
}
