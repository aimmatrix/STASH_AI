/**
 * Offline Queue — stores transactions locally when the device is offline
 * and syncs them to Supabase when connectivity is restored.
 *
 * Flow:
 *  1. User adds expense while offline → saved to AsyncStorage queue
 *  2. NetInfo detects reconnection → flushQueue() runs
 *  3. Each queued item is inserted into Supabase
 *  4. Successfully synced items are removed from the queue
 *  5. Dashboard refetch is triggered after sync completes
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import {
    emitDashboardInvalidate,
    emitOfflineQueueChanged,
    emitOfflineSyncStatus,
    syncStatusFromResult,
    type OfflineSyncResult,
} from './offlineEvents';
import { maybeSweepRoundup } from './roundupSweep';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface OfflineTransaction {
    /** Client-side UUID so we can deduplicate */
    localId: string;
    user_id: string;
    amount: number;
    merchant: string;
    category: string;
    created_at: string;
    /** Timestamp when this was queued */
    queued_at: string;
    /**
     * Optional fields preserved through the flush so per-card spend totals
     * and Atlas/Solon context stay correct. Older queued rows (pre-fix)
     * default these on flush (type derives from amount sign).
     */
    bank_account_id?: string | null;
    description?: string | null;
    type?: 'income' | 'expense' | 'transfer';
    /**
     * Set true for audit-trail-only rows whose wallet balance was already
     * moved elsewhere (e.g. lib/wallet.ts pot transfers via RPC) — flushQueue
     * must insert the transaction row but skip the adjust_wallet_balance RPC,
     * otherwise the balance delta would be applied a second time.
     */
    skipWalletAdjust?: boolean;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const QUEUE_KEY = '@stashai_offline_queue';
const CACHE_KEY = '@stashai_dashboard_cache';
const CACHE_TIMESTAMP_KEY = '@stashai_dashboard_cache_ts';

/** Maximum age of cached dashboard data (4 hours) */
const CACHE_MAX_AGE_MS = 4 * 60 * 60 * 1000;

// ─── Queue Operations ────────────────────────────────────────────────────────

/** Read the current offline queue */
export async function getQueue(): Promise<OfflineTransaction[]> {
    try {
        const raw = await AsyncStorage.getItem(QUEUE_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

/** Add a transaction to the offline queue */
export async function enqueue(txn: OfflineTransaction): Promise<void> {
    const queue = await getQueue();
    queue.push(txn);
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    emitOfflineQueueChanged();
}

/** Remove a single item from the queue by localId.
 *  Pass `{ silent: true }` during a batch flush to avoid N UI refreshes —
 *  the flush emits a single queue-changed at the end.
 */
export async function dequeue(
    localId: string,
    opts?: { silent?: boolean },
): Promise<void> {
    const queue = await getQueue();
    const filtered = queue.filter(t => t.localId !== localId);
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(filtered));
    if (!opts?.silent) emitOfflineQueueChanged();
}

/** Clear the entire queue (used after successful full sync) */
export async function clearQueue(): Promise<void> {
    await AsyncStorage.removeItem(QUEUE_KEY);
    emitOfflineQueueChanged();
}

/** Get the number of pending items */
export async function getPendingCount(): Promise<number> {
    const queue = await getQueue();
    return queue.length;
}

// ─── Sync Engine ─────────────────────────────────────────────────────────────

type SyncCallback = (synced: number, failed: number) => void;

export type FlushQueueResult = OfflineSyncResult;

/**
 * Flush queued offline transactions to Supabase.
 * Returns { synced, failed } counts. Failed items stay queued (never counted as synced).
 */
export async function flushQueue(
    supabase: any,
    onComplete?: SyncCallback,
): Promise<FlushQueueResult> {
    const queue = await getQueue();
    if (queue.length === 0) {
        emitOfflineSyncStatus({ phase: 'idle' });
        return { synced: 0, failed: 0 };
    }

    let synced = 0;
    let failed = 0;

    emitOfflineSyncStatus({ phase: 'syncing', pending: queue.length });

    // Validate that queued transactions belong to the current authenticated user
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
        console.warn('[OfflineQueue] No authenticated user — skipping sync.');
        // Preserve queue — do not count as failed sync of user data
        emitOfflineSyncStatus({ phase: 'idle' });
        return { synced: 0, failed: 0 };
    }

    for (const txn of queue) {
        // Skip transactions that don't belong to the current user (e.g. account switch while offline).
        // Leave them queued for the correct user — not a sync failure for this session.
        if (txn.user_id !== user.id) {
            console.warn('[OfflineQueue] Skipping transaction for different user:', txn.localId);
            continue;
        }

        try {
            const derivedType: 'income' | 'expense' | 'transfer' = txn.type
                ?? (Number(txn.amount) < 0 ? 'expense' : 'income');

            const insertPayload: Record<string, unknown> = {
                user_id: txn.user_id,
                amount: txn.amount,
                merchant: txn.merchant,
                category: txn.category,
                created_at: txn.created_at,
                type: derivedType,
            };
            if (txn.bank_account_id) insertPayload.bank_account_id = txn.bank_account_id;
            if (txn.description) insertPayload.description = txn.description;

            const { error } = await supabase.from('transactions').insert(insertPayload);

            if (error) {
                console.warn('[OfflineQueue] Failed to sync transaction:', txn.localId, error.message);
                failed++;
            } else {
                // Wallet-funded rows (no bank account — the only kind that can be
                // queued offline) must debit/credit the manual wallet balance:
                // the insert alone never moves it. Atomic delta by the signed
                // amount (expense is negative → lowers the wallet). Bank-account
                // rows keep their balance on the account and are skipped here.
                if (!txn.bank_account_id && !txn.skipWalletAdjust) {
                    const { error: walletError } = await supabase.rpc('adjust_wallet_balance', {
                        p_user_id: txn.user_id,
                        p_delta: Number(txn.amount),
                    });
                    if (walletError) {
                        console.warn('[OfflineQueue] Wallet debit failed for:', txn.localId, walletError.message);
                    }
                }
                await dequeue(txn.localId, { silent: true });
                synced++;
                // Round-up the expense now that it has synced online (the offline
                // log path can't move money into a pot, so it's applied here).
                // Skip for audit-only rows (e.g. pot transfer trails) — they
                // aren't a genuine user expense.
                if (derivedType === 'expense' && !txn.skipWalletAdjust) {
                    void maybeSweepRoundup(txn.user_id, Math.abs(Number(txn.amount)), txn.category);
                }
            }
        } catch (err) {
            console.warn('[OfflineQueue] Sync error for:', txn.localId, err);
            failed++;
        }
    }

    const result: FlushQueueResult = { synced, failed };
    emitOfflineSyncStatus(syncStatusFromResult(result));
    // Pending count may have changed via dequeue; ensure listeners refresh.
    emitOfflineQueueChanged();
    if (synced > 0) {
        emitDashboardInvalidate('offline-sync');
    }
    onComplete?.(synced, failed);
    return result;
}

// ─── Auto-Sync Listener ─────────────────────────────────────────────────────

let unsubscribeNetInfo: (() => void) | null = null;
let syncInProgress = false;

export type AutoSyncCallback =
    | ((synced: number) => void)
    | ((synced: number, failed: number) => void)
    | ((result: FlushQueueResult) => void);

function invokeAutoSyncCallback(
    cb: AutoSyncCallback | undefined,
    result: FlushQueueResult,
): void {
    if (!cb) return;
    // Extra args are ignored by legacy (synced) => void callbacks.
    (cb as (synced: number, failed: number) => void)(result.synced, result.failed);
}

/**
 * Start listening for connectivity changes and auto-sync when online.
 * Call this once at app startup (e.g. in _layout.tsx).
 *
 * Callback is backward-compatible:
 *   - (synced: number) => void
 *   - (synced: number, failed: number) => void
 */
export function startAutoSync(
    supabase: any,
    onSynced?: AutoSyncCallback,
): () => void {
    // Avoid double-subscribing
    if (unsubscribeNetInfo) unsubscribeNetInfo();

    unsubscribeNetInfo = NetInfo.addEventListener(async (state: NetInfoState) => {
        const isOnline = !!(state.isConnected && state.isInternetReachable !== false);

        if (isOnline && !syncInProgress) {
            syncInProgress = true;
            try {
                const result = await flushQueue(supabase);
                if (result.synced > 0 || result.failed > 0) {
                    invokeAutoSyncCallback(onSynced, result);
                }
            } finally {
                syncInProgress = false;
            }
        }
    });

    return () => {
        if (unsubscribeNetInfo) {
            unsubscribeNetInfo();
            unsubscribeNetInfo = null;
        }
    };
}

/**
 * Manually flush the queue (e.g. banner retry). Shares syncInProgress lock
 * with auto-sync so we never double-flush.
 */
export type FlushQueueSafeResult = FlushQueueResult & {
    /** False when an existing auto/manual flush already owns the sync lock. */
    started: boolean;
};

export async function flushQueueSafe(
    supabase: any,
    onComplete?: SyncCallback,
): Promise<FlushQueueSafeResult> {
    if (syncInProgress) return { synced: 0, failed: 0, started: false };
    syncInProgress = true;
    try {
        const result = await flushQueue(supabase, onComplete);
        return { ...result, started: true };
    } finally {
        syncInProgress = false;
    }
}

// ─── Dashboard Cache ─────────────────────────────────────────────────────────

/** Save dashboard data to local cache */
export async function cacheDashboardData(data: any): Promise<void> {
    try {
        await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(data));
        await AsyncStorage.setItem(CACHE_TIMESTAMP_KEY, Date.now().toString());
    } catch {
        // Non-critical — silently fail
    }
}

/** Load cached dashboard data. Returns null if cache is stale or empty. */
export async function getCachedDashboardData(): Promise<any | null> {
    try {
        const [raw, ts] = await Promise.all([
            AsyncStorage.getItem(CACHE_KEY),
            AsyncStorage.getItem(CACHE_TIMESTAMP_KEY),
        ]);

        if (!raw || !ts) return null;

        const age = Date.now() - Number(ts);
        if (age > CACHE_MAX_AGE_MS) return null;

        return JSON.parse(raw);
    } catch {
        return null;
    }
}

/** Clear the dashboard cache */
export async function clearDashboardCache(): Promise<void> {
    await AsyncStorage.multiRemove([CACHE_KEY, CACHE_TIMESTAMP_KEY]);
}
