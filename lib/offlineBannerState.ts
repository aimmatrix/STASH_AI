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

/** Snapshot captured when the user (or a timer) hides the toast. */
export interface OfflineBannerDismissSnapshot {
    phase: OfflineBannerPhase;
    pendingCount: number;
    isOnline: boolean;
}

/**
 * Informational "you're offline" — say it, then get out of the way. Long enough
 * to read, short enough that it never sits on the header.
 */
export const OFFLINE_NOTICE_HIDE_MS = 3500;
/** Queued-while-offline reassurance. Slightly longer so the count is readable. */
export const OFFLINE_QUEUED_HIDE_MS = 5500;
/** How long a "synced" confirmation stays up before clearing itself. */
export const SUCCESS_DISMISS_MS = 2800;
/** Parked rows are a warning, so they linger longer than a success tick. */
export const PARKED_DISMISS_MS = 6000;

/**
 * Auto-hide for *informational* offline toasts only. Success / parked still
 * clear via the sync-status timer (that timer also drops the underlying
 * report). Syncing and failure stay until they resolve or the user dismisses.
 */
export function offlineBannerAutoHideMs(
    phase: OfflineBannerPhase,
    isOnline: boolean,
): number | null {
    if (phase === 'offline') return OFFLINE_NOTICE_HIDE_MS;
    if (phase === 'pending' && !isOnline) return OFFLINE_QUEUED_HIDE_MS;
    return null;
}

/** Syncing is in-flight and brief — don't offer an X that races the result. */
export function isOfflineBannerDismissible(phase: OfflineBannerPhase): boolean {
    return phase !== 'hidden' && phase !== 'syncing';
}

/**
 * After a dismiss, only come back for a *new* reason: reconnect with work
 * still queued, a fresh drop offline, more items enqueued, or a terminal /
 * in-flight sync report. Same-state nagging is what made the old banner
 * feel stuck.
 */
export function shouldResurfaceOfflineBanner({
    dismissed,
    nextPhase,
    nextPending,
    nextOnline,
}: {
    dismissed: OfflineBannerDismissSnapshot;
    nextPhase: OfflineBannerPhase;
    nextPending: number;
    nextOnline: boolean;
}): boolean {
    if (nextPhase === 'hidden') return false;

    if (
        nextPhase === 'syncing' ||
        nextPhase === 'success' ||
        nextPhase === 'failure' ||
        nextPhase === 'parked'
    ) {
        return nextPhase !== dismissed.phase;
    }

    // Back online with work still queued — the retry / sync toast is new.
    if (!dismissed.isOnline && nextOnline && nextPending > 0) return true;
    // Fresh drop offline after they had dismissed an online (or previous) toast.
    if (dismissed.isOnline && !nextOnline) return true;
    // Another expense landed in the queue while the toast was hidden.
    if (nextPending > dismissed.pendingCount) return true;

    return false;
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

    // Parked rows are out of the queue, so this is a report, not a retry.
    // Tapping opens the Needs attention list.
    if (isOnline && status.phase === 'parked') {
        const base =
            formatParkedMessage(status.parked, status.synced) ??
            translateUiString("Some expenses couldn't be saved");
        return {
            phase: 'parked',
            message: `${base} · ${translateUiString('Tap to view')}`,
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
