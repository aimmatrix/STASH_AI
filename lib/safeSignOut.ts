// lib/safeSignOut.ts
//
// Profile sign-out without losing expenses the user saved offline.
//
// Sign-out wipes AsyncStorage, and the offline queue and its dead letter live
// there, so an expense the app already confirmed with "Saved offline" used to
// vanish silently (backlog B1). The order now is:
//   1. wait for any Quick Expense save still in flight, then try to sync the
//      queue, for a few seconds at most in all;
//   2. if rows are still unsynced (catch-up pilot: queued check-ins included), ask, naming the count;
//   3. sign out (offline-safe, see lib/signOutSession.ts);
//   4. only then clear storage, so a failed sign-out wipes nothing (B10).
// Only the signed-in account's rows are counted, and a flush still running is
// fenced off (beginSignOut) so it cannot park rows after the clear.
// Analytics never decide or delay anything here: `measureOfflineDiscard` starts
// on the line before the clear and is not awaited, so `offline_queue_discarded`
// reports rows only when the user chose "Sign out anyway".

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import { safeEmit } from './analyticsPolicy';
import { translateUiString } from './i18n/translationStore';
import {
    beginSignOut,
    countUnsyncedForUser,
    flushQueueSafe,
    measureOfflineDiscard,
    waitForLiveSaves,
} from './offlineQueue';
import { supabase } from './supabase';
import type { SignOutResult } from './signOutSession';

/** How long sign-out waits for the queue to sync before asking. */
export const SIGN_OUT_FLUSH_TIMEOUT_MS = 5000;
const FLUSH_POLL_MS = 400;

export type GuardedSignOutOutcome = 'signed_out' | 'kept' | 'failed';

/**
 * This account's expenses that would be destroyed: still queued, or parked
 * after failing. Another account's rows are never counted; a null `userId`
 * (identity unknown) counts every row so nothing is lost silently.
 */
export async function countUnsyncedExpenses(userId: string | null = null): Promise<number> {
    try {
        return await countUnsyncedForUser(userId);
    } catch {
        return 0;
    }
}

/** The signed-in user's id from the stored session (no network). Never throws. */
async function currentUserId(): Promise<string | null> {
    try {
        const { data } = await supabase.auth.getSession();
        return data?.session?.user?.id ?? null;
    } catch {
        return null;
    }
}

/** One sync attempt, abandoned after `timeoutMs`. Never throws. */
async function flushWithin(timeoutMs: number, userId: string | null): Promise<void> {
    if (!(timeoutMs > 0)) return;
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
            while (Date.now() < deadline && (await countUnsyncedExpenses(userId)) > 0) {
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
 * Catch-up pilot: check-in facts queued on this phone are destroyed by the clear too. Send them within what is left of
 * the budget, then return how many are still queued for this account. Flag off (or no account): reads and sends nothing
 * and returns 0. Required lazily so this module gains no static import of the catch-up stack. Never throws.
 */
async function flushCatchUpWithin(timeoutMs: number, userId: string | null): Promise<number> {
    if (!userId) return 0;
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        if (!(require('./catchUpPilotFlag') as typeof import('./catchUpPilotFlag')).catchUpPilotOn()) return 0;
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { flushCatchUpQueue } = require('./catchUp/sync') as typeof import('./catchUp/sync');
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { runtimeDeps } = require('./catchUp/runtime') as typeof import('./catchUp/runtime');
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { loadState } = require('./catchUp/storage') as typeof import('./catchUp/storage');
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { pendingOpCount } = require('./catchUp/storeModel') as typeof import('./catchUp/storeModel');
        if (timeoutMs > 0) {
            let timer: ReturnType<typeof setTimeout> | undefined;
            const timedOut = new Promise<'timeout'>((resolve) => { timer = setTimeout(() => resolve('timeout'), timeoutMs); });
            try {
                await Promise.race([flushCatchUpQueue(userId, runtimeDeps, { force: true }).then(() => undefined, () => undefined), timedOut]);
            } finally {
                if (timer) clearTimeout(timer);
            }
        }
        return pendingOpCount(await loadState(userId));
    } catch {
        return 0;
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
    /** The signed-in account; read from the stored session when omitted. */
    userId?: string | null;
    /** Total budget for waiting on live saves plus the sync attempt. */
    flushTimeoutMs?: number;
    confirmDiscard?: (count: number) => Promise<boolean>;
}): Promise<GuardedSignOutOutcome> {
    const budget = deps.flushTimeoutMs ?? SIGN_OUT_FLUSH_TIMEOUT_MS;
    const deadline = Date.now() + budget;
    const userId = deps.userId !== undefined ? deps.userId : await currentUserId();

    // A Quick Expense save still in flight holds its row (the flush skips it);
    // give it a moment to finish so it is not reported as unsynced. A hold
    // still active at the deadline is counted below, so the user is warned.
    await waitForLiveSaves(budget).catch(() => false);
    await flushWithin(Math.max(deadline - Date.now(), 0), userId);
    // Catch-up pilot only: queued check-ins are sent inside the same budget and counted below when they are not.
    const queuedCatchUps = await flushCatchUpWithin(Math.max(deadline - Date.now(), 0), userId);

    const unsynced = (await countUnsyncedExpenses(userId)) + queuedCatchUps;
    if (unsynced > 0) {
        const proceed = await (deps.confirmDiscard ?? confirmDiscardUnsynced)(unsynced);
        if (!proceed) return 'kept';
    }

    // From here a flush still running must not write this account's rows
    // back after the clear below.
    beginSignOut();
    const result = await deps.signOut();
    if (result?.error) return 'failed';
    // Again, for a flush that started while the sign-out was in progress.
    beginSignOut();

    // Analytics only, never awaited: it starts its queue reads now, before the
    // clear below, so it sees exactly the rows this clear destroys.
    safeEmit(() => measureOfflineDiscard('sign_out'));
    await AsyncStorage.clear().catch(() => {});
    return 'signed_out';
}
