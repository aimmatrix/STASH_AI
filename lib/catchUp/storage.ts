// lib/catchUp/storage.ts
//
// Durable on-device storage for one account's check-in state. One AsyncStorage
// key PER ACCOUNT, so work queued under one login is structurally out of reach of
// another (and each op also carries its owner; see sync.ts). Every write is a
// read-modify-write of one JSON blob, so they run one at a time through a lock,
// like lib/offlineQueue.ts does for the expense queue.
//
// Deliberately separate from the expense queue: a no-spend or review fact is never
// encoded as an OfflineTransaction.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { emptyState, parseState } from './storeModel';
import type { LocalState } from './types';

export const CATCHUP_STORAGE_PREFIX = '@stashai_catchup_v1:';
export const CATCHUP_CHANGED_EVENT = 'catchup:changed';

export interface CatchUpStorage {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
}

export const defaultStorage: CatchUpStorage = AsyncStorage;

export function catchUpStorageKey(userId: string): string {
    return `${CATCHUP_STORAGE_PREFIX}${userId}`;
}

/** Writers run one at a time, in call order (see lib/offlineQueue.ts withQueueLock). */
let lock: Promise<unknown> = Promise.resolve();
function withLock<T>(fn: () => Promise<T>): Promise<T> {
    const run = lock.then(fn, fn);
    lock = run.catch(() => undefined);
    return run;
}

/** Read the state for `userId`. Missing, corrupt or another account's blob → empty. Never throws. */
export async function loadState(userId: string, storage: CatchUpStorage = defaultStorage): Promise<LocalState> {
    try {
        return parseState(await storage.getItem(catchUpStorageKey(userId)), userId);
    } catch {
        return emptyState(userId);
    }
}

/**
 * Apply `fn` to the stored state under the lock and persist the result.
 * Rejects if the write fails (so the caller knows nothing was made durable).
 * `fn` may return the same object to mean "no change" (nothing is written).
 */
export function mutateState<R>(
    userId: string,
    fn: (state: LocalState) => { state: LocalState; result: R },
    storage: CatchUpStorage = defaultStorage,
): Promise<R> {
    return withLock(async () => {
        const current = await loadState(userId, storage);
        const { state, result } = fn(current);
        if (state !== current) {
            await storage.setItem(catchUpStorageKey(userId), JSON.stringify(state));
            DeviceEventEmitter.emit(CATCHUP_CHANGED_EVENT, { userId });
        }
        return result;
    });
}
