import { fillTokens, translateUiString } from './i18n/translationStore';
import {
    formatParkedMessage,
    formatSyncResultMessage,
    type OfflineSyncStatus,
} from './offlineEvents';

/** Catalogued template + count → translated, filled string. */
const countMessage = (singular: string, pluralTemplate: string, n: number): string =>
    n === 1
        ? translateUiString(singular)
        : fillTokens(translateUiString(pluralTemplate), { '{count}': String(n) });

export type OfflineBannerPhase =
    | 'hidden'
    | 'offline'
    | 'pending'
    | 'syncing'
    | 'success'
    | 'failure'
    /** Rows moved to the dead letter — informational, never retryable. */
    | 'parked';

export interface OfflineBannerViewState {
    phase: OfflineBannerPhase;
    message: string;
    canRetry: boolean;
}

/**
 * A failure is only actionable while something remains queued. Clearing the
 * queue (for example, because a concurrent auto-sync completed) must also clear
 * stale failure/partial UI.
 */
export function reconcileSyncStatusWithPending(
    status: OfflineSyncStatus,
    pendingCount: number,
): OfflineSyncStatus {
    if (
        pendingCount === 0 &&
        (status.phase === 'failure' || status.phase === 'partial')
    ) {
        return { phase: 'idle' };
    }
    return status;
}

export function deriveOfflineBannerState({
    isOnline,
    pendingCount,
    syncStatus,
    retrying,
}: {
    isOnline: boolean;
    pendingCount: number;
    syncStatus: OfflineSyncStatus;
    retrying: boolean;
}): OfflineBannerViewState {
    const status = reconcileSyncStatusWithPending(syncStatus, pendingCount);

    if (retrying) {
        return {
            phase: 'syncing',
            message: countMessage('Retrying 1 expense…', 'Retrying {count} expenses…', pendingCount),
            canRetry: false,
        };
    }

    if (status.phase === 'syncing') {
        return {
            phase: 'syncing',
            message: countMessage('Syncing 1 offline expense…', 'Syncing {count} offline expenses…', status.pending),
            canRetry: false,
        };
    }

    // Parked rows are out of the queue, so this is a report, not a prompt. The
    // banner auto-dismisses it rather than parking a nag on screen forever.
    if (isOnline && status.phase === 'parked') {
        return {
            phase: 'parked',
            message:
                formatParkedMessage(status.parked, status.synced) ??
                translateUiString("Some expenses couldn't be saved"),
            canRetry: false,
        };
    }

    if (isOnline && status.phase === 'success') {
        return {
            phase: 'success',
            message:
                formatSyncResultMessage({ synced: status.synced, failed: 0 }) ??
                translateUiString('Expenses synced'),
            canRetry: false,
        };
    }

    if (
        isOnline &&
        pendingCount > 0 &&
        (status.phase === 'failure' || status.phase === 'partial')
    ) {
        const result =
            status.phase === 'partial'
                ? { synced: status.synced, failed: status.failed }
                : { synced: 0, failed: status.failed };
        const base =
            formatSyncResultMessage(result) ?? translateUiString('Expenses need attention');
        return {
            phase: 'failure',
            message: `${base} · ${translateUiString('Tap to retry')}`,
            canRetry: true,
        };
    }

    if (!isOnline) {
        return pendingCount > 0
            ? {
                  phase: 'pending',
                  message: countMessage(
                      'No internet · 1 expense saved offline',
                      'No internet · {count} expenses saved offline',
                      pendingCount,
                  ),
                  canRetry: false,
              }
            : {
                  phase: 'offline',
                  message: translateUiString('No internet connection'),
                  canRetry: false,
              };
    }

    if (pendingCount > 0) {
        const base = countMessage(
            '1 expense waiting to sync',
            '{count} expenses waiting to sync',
            pendingCount,
        );
        return {
            phase: 'pending',
            message: `${base} · ${translateUiString('Tap to retry')}`,
            canRetry: true,
        };
    }

    return { phase: 'hidden', message: '', canRetry: false };
}
