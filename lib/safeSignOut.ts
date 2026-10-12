// lib/safeSignOut.ts
//
// Profile sign-out without losing expenses the user saved offline.
//
// Sign-out wipes AsyncStorage, and the offline queue and its dead letter live
// there, so an expense the app already confirmed with "Saved offline" used to
// vanish silently (backlog B1). The order now is:
//   1. try to sync the queue, for a few seconds at most;
//   2. if rows are still unsynced, ask, naming the count;
//   3. sign out (offline-safe, see lib/signOutSession.ts);
//   4. only then clear storage, so a failed sign-out wipes nothing (B10).
// Analytics never decide or delay anything here: `measureOfflineDiscard` starts
// on the line before the clear and is not awaited, so `offline_queue_discarded`
// reports rows only when the user chose "Sign out anyway".

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import { safeEmit } from './analyticsPolicy';
import { translateUiString } from './i18n/translationStore';
import { flushQueueSafe, getDeadLetterCount, getPendingCount, measureOfflineDiscard } from './offlineQueue';
import { supabase } from './supabase';
import type { SignOutResult } from './signOutSession';

/** How long sign-out waits for the queue to sync before asking. */
export const SIGN_OUT_FLUSH_TIMEOUT_MS = 5000;
const FLUSH_POLL_MS = 400;

export type GuardedSignOutOutcome = 'signed_out' | 'kept' | 'failed';

/** Expenses that would be destroyed: still queued, or parked after failing. */
export async function countUnsyncedExpenses(): Promise<number> {
    try {
        const [pending, parked] = await Promise.all([getPendingCount(), getDeadLetterCount()]);
        return pending + parked;
    } catch {
        return 0;
    }
}

/** One sync attempt, abandoned after `timeoutMs`. Never throws. */
async function flushWithin(timeoutMs: number): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<'timeout'>((resolve) => {
        timer = setTimeout(() => resolve('timeout'), timeoutMs);
    });
    try {
        const attempt = flushQueueSafe(supabase, undefined, { ignoreBackoff: true, trigger: 'user' })
            .then((r) => r, () => null);
        const result = await Promise.race([attempt, timedOut]);
        // Another sync already owns the lock: let it finish inside the same budget.
        if (result && result !== 'timeout' && !result.started) {
            while (Date.now() < deadline && (await countUnsyncedExpenses()) > 0) {
                await Promise.race([
                    new Promise((resolve) => setTimeout(resolve, Math.min(FLUSH_POLL_MS, Math.max(deadline - Date.now(), 0)))),
                    timedOut,
                ]);
            }
        }
    } finally {
        if (timer) clearTimeout(timer);
    }
}

/**
 * "2 expenses haven't synced yet. Sign out anyway and lose them?" Keeping the
 * user signed in is the primary action; closing the dialog means the same.
 */
export function confirmDiscardUnsynced(count: number): Promise<boolean> {
    return new Promise((resolve) => {
        const message = count === 1
            ? translateUiString("1 expense hasn't synced yet. Sign out anyway and lose it?")
            : translateUiString("{count} expenses haven't synced yet. Sign out anyway and lose them?")
                .replace('{count}', String(count));
        Alert.alert(
            translateUiString('Not synced yet'),
            message,
            [
                { text: translateUiString('Keep me signed in'), style: 'cancel', onPress: () => resolve(false) },
                { text: translateUiString('Sign out anyway'), style: 'destructive', onPress: () => resolve(true) },
            ],
            { cancelable: true, onDismiss: () => resolve(false) },
        );
    });
}

export async function guardedSignOut(deps: {
    /** Ends the session; `error` set means nothing was signed out. */
    signOut: () => Promise<SignOutResult | void>;
    flushTimeoutMs?: number;
    confirmDiscard?: (count: number) => Promise<boolean>;
}): Promise<GuardedSignOutOutcome> {
    await flushWithin(deps.flushTimeoutMs ?? SIGN_OUT_FLUSH_TIMEOUT_MS);

    const unsynced = await countUnsyncedExpenses();
    if (unsynced > 0) {
        const proceed = await (deps.confirmDiscard ?? confirmDiscardUnsynced)(unsynced);
        if (!proceed) return 'kept';
    }

    const result = await deps.signOut();
    if (result?.error) return 'failed';

    // Analytics only, never awaited: it starts its queue reads now, before the
    // clear below, so it sees exactly the rows this clear destroys.
    safeEmit(() => measureOfflineDiscard('sign_out'));
    await AsyncStorage.clear().catch(() => {});
    return 'signed_out';
}
