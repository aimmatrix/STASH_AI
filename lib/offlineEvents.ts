/**
 * Lightweight offline / dashboard events — DeviceEventEmitter only.
 * Keeps pending-count, banner state, and dashboard refetch in sync without
 * a state library.
 */
import { DeviceEventEmitter } from 'react-native';

import { fillTokens, translateUiString } from './i18n/translationStore';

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

/**
 * User-facing copy for a flush result. Failed items are never counted as synced.
 *
 * Built from CATALOGUED templates (translateUiString on the template, THEN
 * fillTokens) — an interpolated string can never exact-match the auto-translation
 * table, which is why this copy rendered in English across all 8 locales until
 * 2026-08. Singular and plural are separate catalogue entries on purpose.
 */
export function formatSyncResultMessage(result: OfflineSyncResult): string | null {
    const { synced, failed } = result;
    if (synced <= 0 && failed <= 0) return null;

    const count = (template: string, n: number): string =>
        fillTokens(translateUiString(template), { '{count}': String(n) });

    if (failed <= 0 && synced > 0) {
        return synced === 1
            ? translateUiString('1 expense synced')
            : count('{count} expenses synced', synced);
    }

    if (synced <= 0 && failed > 0) {
        return failed === 1
            ? translateUiString('1 expense needs attention')
            : count('{count} expenses need attention', failed);
    }

    // Partial: report both, lead with what synced
    const syncedPart = synced === 1
        ? translateUiString('1 expense synced')
        : count('{count} expenses synced', synced);
    const failedPart = failed === 1
        ? translateUiString('1 needs attention')
        : count('{count} need attention', failed);
    return `${syncedPart}, ${failedPart}`;
}

export function syncStatusFromResult(result: OfflineSyncResult): OfflineSyncStatus {
    const { synced, failed } = result;
    if (synced > 0 && failed <= 0) return { phase: 'success', synced };
    if (synced > 0 && failed > 0) return { phase: 'partial', synced, failed };
    if (failed > 0) return { phase: 'failure', failed };
    return { phase: 'idle' };
}
