/**
 * deriveOfflineBannerState — the pure reducer behind the global OfflineBanner.
 * Had zero coverage since it shipped (2026-07-14) despite being trivially
 * testable. English copy is asserted directly: translateUiString is a
 * passthrough for the default language.
 */
import {
    deriveOfflineBannerState,
    reconcileSyncStatusWithPending,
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
