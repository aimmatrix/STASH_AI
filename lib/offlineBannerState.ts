import {
    formatParkedMessage,
    formatSyncResultMessage,
    type OfflineSyncStatus,
} from './offlineEvents';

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
            message:
                pendingCount === 1
                    ? 'Retrying 1 expense…'
                    : `Retrying ${pendingCount} expenses…`,
            canRetry: false,
        };
    }

    if (status.phase === 'syncing') {
        return {
            phase: 'syncing',
            message:
                status.pending === 1
                    ? 'Syncing 1 offline expense…'
                    : `Syncing ${status.pending} offline expenses…`,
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
                "Some expenses couldn't be saved",
            canRetry: false,
        };
    }

    if (isOnline && status.phase === 'success') {
        return {
            phase: 'success',
            message:
                formatSyncResultMessage({ synced: status.synced, failed: 0 }) ??
                'Expenses synced',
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
            formatSyncResultMessage(result) ?? 'Expenses need attention';
        return {
            phase: 'failure',
            message: `${base} · Tap to retry`,
            canRetry: true,
        };
    }

    if (!isOnline) {
        return pendingCount > 0
            ? {
                  phase: 'pending',
                  message: `No internet · ${pendingCount} expense${
                      pendingCount === 1 ? '' : 's'
                  } saved offline`,
                  canRetry: false,
              }
            : {
                  phase: 'offline',
                  message: 'No internet connection',
                  canRetry: false,
              };
    }

    if (pendingCount > 0) {
        return {
            phase: 'pending',
            message: `${pendingCount} expense${
                pendingCount === 1 ? '' : 's'
            } waiting to sync · Tap to retry`,
            canRetry: true,
        };
    }

    return { phase: 'hidden', message: '', canRetry: false };
}
