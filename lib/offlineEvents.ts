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
    | { phase: 'failure'; failed: number };

export interface OfflineSyncResult {
    synced: number;
    failed: number;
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

export function syncStatusFromResult(result: OfflineSyncResult): OfflineSyncStatus {
    const { synced, failed } = result;
    if (synced > 0 && failed <= 0) return { phase: 'success', synced };
    if (synced > 0 && failed > 0) return { phase: 'partial', synced, failed };
    if (failed > 0) return { phase: 'failure', failed };
    return { phase: 'idle' };
}
