// lib/planChangedMarker.ts
//
// "This device changed the plans just now": one small AsyncStorage timestamp per
// user, written after every successful spend-plan write (lib/spendPlanStore: plan,
// edit, cancel, start a comeback, close one).
//
// Why it exists: when a Home refresh fails, hooks/useDashboardData restores the last
// good snapshot from the offline cache (kept up to 4 hours). If that snapshot was
// computed BEFORE the plan the user just saved, restoring it as current shows an
// allowance that ignores the plan. The dashboard compares the snapshot's computedAt
// with this marker and, when the snapshot is older, applies it heroStale ("Allowance
// unavailable") instead of as today's number. Nothing else about the offline cache
// changes, and with no marker (no plan was ever changed on this device) nothing
// changes at all.
//
// Per user, so another account on the same phone never inherits it, and cleared on
// SIGNED_OUT with the other per-user stores (context/AuthContext). Local only: a
// plan changed on another device is not seen here, which is the same limit the
// cache has always had. Every call is best-effort and never throws.

import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_PREFIX = '@stashai:spend_plan_changed_at_v1:';
const keyFor = (userId: string) => `${KEY_PREFIX}${userId}`;

/** Remember that this device changed `userId`'s plans at `at` (ms). */
export async function recordPlanChanged(userId: string | null | undefined, at: number = Date.now()): Promise<void> {
    if (!userId) return;
    try {
        await AsyncStorage.setItem(keyFor(userId), String(at));
    } catch {
        // best effort: the worst case is a stale snapshot shown as current, as before
    }
}

/** When this device last changed `userId`'s plans (ms), or null when it never has / unreadable. */
export async function getPlanChangedAt(userId: string | null | undefined): Promise<number | null> {
    if (!userId) return null;
    try {
        const raw = await AsyncStorage.getItem(keyFor(userId));
        if (raw == null) return null;
        const at = Number(raw);
        return Number.isFinite(at) && at > 0 ? at : null;
    } catch {
        return null;
    }
}

/**
 * True when this device changed `userId`'s plans AFTER a snapshot was computed (so the
 * snapshot cannot include that change). `computedAt` is when the fetch behind it
 * started; a snapshot with no computedAt predates the field, hence predates the
 * marker too. No marker, or an unreadable one, is false: nothing is claimed.
 */
export async function snapshotPredatesPlanChange(
    userId: string | null | undefined,
    computedAt: number | null | undefined,
): Promise<boolean> {
    const changedAt = await getPlanChangedAt(userId);
    if (changedAt == null) return false;
    const at = typeof computedAt === 'number' && Number.isFinite(computedAt) ? computedAt : 0;
    return at < changedAt;
}

/** SIGNED_OUT: drop every user's marker from this device. */
export async function clearPlanChangedMarkers(): Promise<void> {
    try {
        const keys = await AsyncStorage.getAllKeys();
        const mine = keys.filter((k) => k.startsWith(KEY_PREFIX));
        if (mine.length) await AsyncStorage.multiRemove(mine);
    } catch {
        // best effort
    }
}
