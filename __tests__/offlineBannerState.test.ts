/**
 * deriveOfflineBannerState — the pure reducer behind the global OfflineBanner.
 * Had zero coverage since it shipped (2026-07-14) despite being trivially
 * testable. English copy is asserted directly: translateUiString is a
 * passthrough for the default language.
 */
import {
    OFFLINE_NOTICE_HIDE_MS,
    OFFLINE_QUEUED_HIDE_MS,
    deriveOfflineBannerState,
    isOfflineBannerDismissible,
    offlineBannerAutoHideMs,
    reconcileSyncStatusWithPending,
    shouldResurfaceOfflineBanner,
    type OfflineBannerDismissSnapshot,
} from '../lib/offlineBannerState';
import type { OfflineSyncStatus } from '../lib/offlineEvents';

const idle: OfflineSyncStatus = { phase: 'idle' };

const derive = (over: Partial<Parameters<typeof deriveOfflineBannerState>[0]>) =>
    deriveOfflineBannerState({
        isOnline: true,
        pendingCount: 0,
        syncStatus: idle,
        retrying: false,
        ...over,
    });

describe('deriveOfflineBannerState', () => {
    it('hides when online with nothing queued', () => {
        expect(derive({})).toEqual({ phase: 'hidden', message: '', canRetry: false });
    });

    it('shows a plain offline banner with nothing queued', () => {
        expect(derive({ isOnline: false })).toEqual({
            phase: 'offline',
            message: 'No internet connection',
            canRetry: false,
        });
    });

    it('reports queued expenses while offline — singular and plural', () => {
        expect(derive({ isOnline: false, pendingCount: 1 }).message).toBe(
            'No internet · 1 expense saved offline',
        );
        const many = derive({ isOnline: false, pendingCount: 3 });
        expect(many).toEqual({
            phase: 'pending',
            message: 'No internet · 3 expenses saved offline',
            canRetry: false,
        });
    });

    it('offers retry when back online with items still queued', () => {
        expect(derive({ pendingCount: 2 })).toEqual({
            phase: 'pending',
            message: '2 expenses waiting to sync · Tap to retry',
            canRetry: true,
        });
        expect(derive({ pendingCount: 1 }).message).toBe(
            '1 expense waiting to sync · Tap to retry',
        );
    });

    it('shows retrying state and disables the retry tap', () => {
        expect(derive({ pendingCount: 2, retrying: true })).toEqual({
            phase: 'syncing',
            message: 'Retrying 2 expenses…',
            canRetry: false,
        });
        expect(derive({ pendingCount: 1, retrying: true }).message).toBe('Retrying 1 expense…');
    });

    it('shows sync progress from the syncing status', () => {
        expect(derive({ pendingCount: 2, syncStatus: { phase: 'syncing', pending: 2 } })).toEqual({
            phase: 'syncing',
            message: 'Syncing 2 offline expenses…',
            canRetry: false,
        });
        expect(
            derive({ pendingCount: 1, syncStatus: { phase: 'syncing', pending: 1 } }).message,
        ).toBe('Syncing 1 offline expense…');
    });

    it('celebrates a completed sync', () => {
        expect(derive({ syncStatus: { phase: 'success', synced: 3 } })).toEqual({
            phase: 'success',
            message: '3 expenses synced',
            canRetry: false,
        });
    });

    it('surfaces failures with a retry while items remain queued', () => {
        expect(derive({ pendingCount: 2, syncStatus: { phase: 'failure', failed: 2 } })).toEqual({
            phase: 'failure',
            message: '2 expenses need attention · Tap to retry',
            canRetry: true,
        });
    });

    it('reports partial results, leading with what synced', () => {
        expect(
            derive({ pendingCount: 1, syncStatus: { phase: 'partial', synced: 2, failed: 1 } }).message,
        ).toBe('2 expenses synced, 1 needs attention · Tap to retry');
    });

    it('clears stale failure state once the queue is empty', () => {
        // A concurrent auto-sync can drain the queue after a failure event —
        // the banner must not keep shouting "needs attention" about nothing.
        expect(derive({ pendingCount: 0, syncStatus: { phase: 'failure', failed: 2 } })).toEqual({
            phase: 'hidden',
            message: '',
            canRetry: false,
        });
    });
});

describe('reconcileSyncStatusWithPending', () => {
    it('resets failure/partial to idle when nothing is queued', () => {
        expect(reconcileSyncStatusWithPending({ phase: 'failure', failed: 1 }, 0)).toEqual(idle);
        expect(
            reconcileSyncStatusWithPending({ phase: 'partial', synced: 1, failed: 1 }, 0),
        ).toEqual(idle);
    });

    it('preserves failure state while items remain queued', () => {
        const failure: OfflineSyncStatus = { phase: 'failure', failed: 1 };
        expect(reconcileSyncStatusWithPending(failure, 1)).toBe(failure);
    });

    it('never touches success or syncing states', () => {
        const success: OfflineSyncStatus = { phase: 'success', synced: 2 };
        expect(reconcileSyncStatusWithPending(success, 0)).toBe(success);
    });
});

describe('offline banner dismiss policy', () => {
    it('auto-hides a plain offline notice and a queued-offline reassurance', () => {
        expect(offlineBannerAutoHideMs('offline', false)).toBe(OFFLINE_NOTICE_HIDE_MS);
        expect(offlineBannerAutoHideMs('pending', false)).toBe(OFFLINE_QUEUED_HIDE_MS);
    });

    it('does not auto-hide actionable or in-flight phases', () => {
        expect(offlineBannerAutoHideMs('pending', true)).toBeNull();
        expect(offlineBannerAutoHideMs('syncing', true)).toBeNull();
        expect(offlineBannerAutoHideMs('failure', true)).toBeNull();
        expect(offlineBannerAutoHideMs('success', true)).toBeNull();
        expect(offlineBannerAutoHideMs('parked', true)).toBeNull();
        expect(offlineBannerAutoHideMs('hidden', true)).toBeNull();
    });

    it('lets the user dismiss everything except an in-flight sync', () => {
        expect(isOfflineBannerDismissible('offline')).toBe(true);
        expect(isOfflineBannerDismissible('pending')).toBe(true);
        expect(isOfflineBannerDismissible('failure')).toBe(true);
        expect(isOfflineBannerDismissible('success')).toBe(true);
        expect(isOfflineBannerDismissible('parked')).toBe(true);
        expect(isOfflineBannerDismissible('syncing')).toBe(false);
        expect(isOfflineBannerDismissible('hidden')).toBe(false);
    });
});

describe('shouldResurfaceOfflineBanner', () => {
    const dismissed = (
        over: Partial<OfflineBannerDismissSnapshot> = {},
    ): OfflineBannerDismissSnapshot => ({
        phase: 'offline',
        pendingCount: 0,
        isOnline: false,
        ...over,
    });

    it('stays quiet for the same offline notice they already hid', () => {
        expect(
            shouldResurfaceOfflineBanner({
                dismissed: dismissed(),
                nextPhase: 'offline',
                nextPending: 0,
                nextOnline: false,
            }),
        ).toBe(false);
    });

    it('comes back when another expense is queued while hidden', () => {
        expect(
            shouldResurfaceOfflineBanner({
                dismissed: dismissed({ phase: 'pending', pendingCount: 1 }),
                nextPhase: 'pending',
                nextPending: 2,
                nextOnline: false,
            }),
        ).toBe(true);
    });

    it('comes back when connectivity returns with work still queued', () => {
        expect(
            shouldResurfaceOfflineBanner({
                dismissed: dismissed({ phase: 'pending', pendingCount: 2, isOnline: false }),
                nextPhase: 'pending',
                nextPending: 2,
                nextOnline: true,
            }),
        ).toBe(true);
    });

    it('does not nag the online retry toast they already dismissed', () => {
        expect(
            shouldResurfaceOfflineBanner({
                dismissed: dismissed({ phase: 'pending', pendingCount: 2, isOnline: true }),
                nextPhase: 'pending',
                nextPending: 2,
                nextOnline: true,
            }),
        ).toBe(false);
    });

    it('comes back on a fresh drop offline', () => {
        expect(
            shouldResurfaceOfflineBanner({
                dismissed: dismissed({ phase: 'pending', pendingCount: 0, isOnline: true }),
                nextPhase: 'offline',
                nextPending: 0,
                nextOnline: false,
            }),
        ).toBe(true);
    });

    it('comes back for a new sync report they have not dismissed', () => {
        expect(
            shouldResurfaceOfflineBanner({
                dismissed: dismissed({ phase: 'offline' }),
                nextPhase: 'failure',
                nextPending: 1,
                nextOnline: true,
            }),
        ).toBe(true);
        expect(
            shouldResurfaceOfflineBanner({
                dismissed: dismissed({ phase: 'failure', pendingCount: 1, isOnline: true }),
                nextPhase: 'failure',
                nextPending: 1,
                nextOnline: true,
            }),
        ).toBe(false);
    });

    it('never resurfaces a hidden phase', () => {
        expect(
            shouldResurfaceOfflineBanner({
                dismissed: dismissed(),
                nextPhase: 'hidden',
                nextPending: 0,
                nextOnline: true,
            }),
        ).toBe(false);
    });
});
