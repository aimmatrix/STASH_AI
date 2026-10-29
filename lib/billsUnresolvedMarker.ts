// lib/billsUnresolvedMarker.ts
//
// "A refresh just found required bills it could not cover": one small AsyncStorage
// timestamp per user, written by hooks/useDashboardData when a pass fails because a
// bill table could not be read or a bill could not be converted
// (lib/commitmentInventory isUnresolvedCommitmentError), and cleared by the next
// successful pass (whose inventory, by construction, resolved every bill).
//
// Why it exists (review R2, 28 Oct): a failed refresh restores the last good snapshot
// from the offline cache (kept up to 4 hours) or keeps the one already on screen. A
// snapshot computed BEFORE that failure reserves nothing for the bill the failure
// is about, so presenting it as current offers that bill's money as spendable. The
// dashboard compares the snapshot's computedAt with this marker and, when the
// snapshot is not newer, applies it heroStale ("Allowance unavailable") instead.
// Persisted, so a relaunch that is then offline does not restore the old figure as
// current either. The rest of the cached dashboard (balances, activity) is unchanged.
//
// Same shape as lib/planChangedMarker: per user, cleared on SIGNED_OUT
// (context/AuthContext), best-effort and never throws.

import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_PREFIX = '@stashai:bills_unresolved_at_v1:';
const keyFor = (userId: string) => `${KEY_PREFIX}${userId}`;

/** Remember that a refresh for `userId` at `at` (ms) found required bills it could not cover. */
export async function recordBillsUnresolved(userId: string | null | undefined, at: number = Date.now()): Promise<void> {
    if (!userId) return;
    try {
        await AsyncStorage.setItem(keyFor(userId), String(at));
    } catch {
        // best effort: the in-memory flag in useDashboardData still covers this session
    }
}

/** When a refresh last found `userId`'s required bills unresolved (ms), or null. */
export async function getBillsUnresolvedAt(userId: string | null | undefined): Promise<number | null> {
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

/** A successful pass covered every bill: drop `userId`'s marker. */
export async function clearBillsUnresolved(userId: string | null | undefined): Promise<void> {
    if (!userId) return;
    try {
        await AsyncStorage.removeItem(keyFor(userId));
    } catch {
        // best effort: a later successful snapshot is newer than the marker anyway
    }
}

/**
 * True when a snapshot computed at `computedAt` is not newer than the failure at
 * `unresolvedAt`, so it cannot include the bill that failure is about. A snapshot
 * with no computedAt predates the field, hence the marker. No marker is false.
 */
export function snapshotPredatesBillsUnresolved(
    computedAt: number | null | undefined,
    unresolvedAt: number | null | undefined,
): boolean {
    if (unresolvedAt == null) return false;
    const at = typeof computedAt === 'number' && Number.isFinite(computedAt) ? computedAt : 0;
    return at <= unresolvedAt;
}

/** SIGNED_OUT: drop every user's marker from this device. */
export async function clearBillsUnresolvedMarkers(): Promise<void> {
    try {
        const keys = await AsyncStorage.getAllKeys();
        const mine = keys.filter((k) => k.startsWith(KEY_PREFIX));
        if (mine.length) await AsyncStorage.multiRemove(mine);
    } catch {
        // best effort
    }
}
