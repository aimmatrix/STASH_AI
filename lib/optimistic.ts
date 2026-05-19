/**
 * optimisticMutate — patches caches optimistically, runs the server call,
 * and rolls back on failure.
 *
 * Pattern:
 *   1. Snapshot every cache key listed in `patches`.
 *   2. Apply each patch synchronously (UI re-renders).
 *   3. Run the server call.
 *   4. On success: leave the patches in place. (SWR will reconcile on next
 *      mount/focus.)
 *   5. On failure: restore every snapshot, call onError (defaults to Alert).
 *
 * Multi-key patching is atomic from the UI's perspective — either all caches
 * are patched or none are (after rollback).
 */
import { Alert } from 'react-native';
import { snapshot, setCache, restore } from './cache/persistentCache';

export interface OptimisticPatch<TData> {
    key: string;
    /** Receives the current cached value (or null if cache is empty) and returns the patched value. */
    patch: (current: TData | null) => TData;
}

export interface OptimisticMutateArgs<TServerResult> {
    /** List of caches to patch and roll back. */
    patches: OptimisticPatch<any>[];
    /** The server call. Resolves on success, rejects on failure. */
    serverCall: () => Promise<TServerResult>;
    /** Custom error handler. Defaults to Alert.alert with `errorTitle` / `errorMessage`. */
    onError?: (err: Error) => void;
    errorTitle?: string;
    errorMessage?: string;
}

export type OptimisticResult<T> = { ok: true; result: T } | { ok: false; error: Error };

export async function optimisticMutate<TServerResult>({
    patches,
    serverCall,
    onError,
    errorTitle = "Couldn't save",
    errorMessage = 'Please try again.',
}: OptimisticMutateArgs<TServerResult>): Promise<OptimisticResult<TServerResult>> {
    // 1. Snapshot.
    const snapshots = patches.map((p) => ({ key: p.key, entry: snapshot<unknown>(p.key) }));

    // 2. Apply patches.
    for (const p of patches) {
        const current = snapshots.find((s) => s.key === p.key)?.entry?.data ?? null;
        const next = p.patch(current);
        setCache(p.key, next);
    }

    try {
        // 3. Run the server call.
        const result = await serverCall();
        return { ok: true, result };
    } catch (err) {
        // 4. Roll back every snapshot.
        for (const s of snapshots) {
            restore(s.key, s.entry);
        }
        const error = err instanceof Error ? err : new Error(String(err));
        if (onError) {
            onError(error);
        } else {
            Alert.alert(errorTitle, errorMessage);
        }
        return { ok: false, error };
    }
}
