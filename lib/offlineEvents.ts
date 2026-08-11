/**
 * Lightweight offline / dashboard events — DeviceEventEmitter only.
 * Keeps pending-count, banner state, and dashboard refetch in sync without
 * a state library.
 */
import { DeviceEventEmitter } from 'react-native';

export const OFFLINE_QUEUE_CHANGED_EVENT = 'offline:queue-changed';
export const OFFLINE_SYNC_STATUS_EVENT = 'offline:sync-status';
export const DASHBOARD_INVALIDATE_EVENT = 'dashboard:invalidate';

export type OfflineSyncStatus =
    | { phase: 'idle' }
    | { phase: 'syncing'; pending: number }
    | { phase: 'success'; synced: number }
    | { phase: 'partial'; synced: number; failed: number }
    | { phase: 'failure'; failed: number }
    /** Terminal: rows moved to the dead letter. Nothing left to retry. */
    | { phase: 'parked'; parked: number; synced: number };

export interface OfflineSyncResult {
    synced: number;
    failed: number;
    /**
     * Rows the flush gave up on — server rejected the payload itself, or the
     * attempt budget ran out. They are in the dead letter, not the queue, so
     * they must never be presented as retryable.
     */
    parked?: number;
}

export function emitOfflineQueueChanged(): void {
    DeviceEventEmitter.emit(OFFLINE_QUEUE_CHANGED_EVENT);
}

export function emitOfflineSyncStatus(status: OfflineSyncStatus): void {
    DeviceEventEmitter.emit(OFFLINE_SYNC_STATUS_EVENT, status);
}

export function emitDashboardInvalidate(reason?: string): void {
    DeviceEventEmitter.emit(DASHBOARD_INVALIDATE_EVENT, { reason });
}

/** User-facing copy for a flush result. Failed items are never counted as synced. */
export function formatSyncResultMessage(result: OfflineSyncResult): string | null {
    const { synced, failed } = result;
    if (synced <= 0 && failed <= 0) return null;

    if (failed <= 0 && synced > 0) {
        return synced === 1
            ? '1 expense synced'
            : `${synced} expenses synced`;
    }

    if (synced <= 0 && failed > 0) {
        return failed === 1
            ? '1 expense needs attention'
            : `${failed} expenses need attention`;
    }

    // Partial: report both, lead with what synced
    const syncedPart = synced === 1 ? '1 expense synced' : `${synced} expenses synced`;
    const failedPart = failed === 1 ? '1 needs attention' : `${failed} need attention`;
    return `${syncedPart}, ${failedPart}`;
}

/**
 * Copy for rows we have stopped retrying. Deliberately has no "tap to retry":
 * they are out of the queue, so offering a retry would be a lie — that is the
 * exact failure this whole path exists to stop.
 */
export function formatParkedMessage(parked: number, synced: number): string | null {
    if (parked <= 0) return null;
    const parkedPart = parked === 1
        ? "1 expense couldn't be saved"
        : `${parked} expenses couldn't be saved`;
    if (synced <= 0) return parkedPart;
    const syncedPart = synced === 1 ? '1 expense synced' : `${synced} expenses synced`;
    return `${syncedPart}, ${parked} couldn't be saved`;
}

/**
 * Anything still retryable outranks parked rows: a live failure is actionable
 * and parked rows are not, so the actionable state is what the user is shown.
 * The parked count stays readable via getDeadLetter().
 */
export function syncStatusFromResult(result: OfflineSyncResult): OfflineSyncStatus {
    const { synced, failed } = result;
    const parked = result.parked ?? 0;
    if (synced > 0 && failed > 0) return { phase: 'partial', synced, failed };
    if (failed > 0) return { phase: 'failure', failed };
    if (parked > 0) return { phase: 'parked', parked, synced };
    if (synced > 0) return { phase: 'success', synced };
    return { phase: 'idle' };
}
