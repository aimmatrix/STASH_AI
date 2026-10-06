/**
 * Pure offline overlay / sync-result helpers — deterministic unit tests.
 */
import {
    formatSyncResultMessage,
    syncStatusFromResult,
} from '../lib/offlineEvents';
import {
    deriveOfflineBannerState,
    reconcileSyncStatusWithPending,
} from '../lib/offlineBannerState';
import {
    applyOfflineQueueOverlay,
    getPendingOverlayTxns,
    isQueuedTxnOnServer,
    type OfflineOverlayableDashboard,
} from '../lib/offlineOverlay';
import type { OfflineTransaction } from '../lib/offlineQueue';
import { txnExternalIdForLocalId } from '../lib/txnIdempotency';
import { MAIN_ACCOUNT_PAGE_ID } from '../lib/accountPagerPages';

const NOW = new Date('2026-07-11T15:00:00.000Z');

const baseData = (): OfflineOverlayableDashboard => ({
    todaySpending: 10,
    totalSpentThisMonth: 100,
    weeklySpending: 40,
    safeToSpend: 50,
    safeToSpendDisplayTotal: 50,
    safeToSpendPages: [
        { id: 'total', label: 'Total · all accounts', amount: 50 },
        { id: 'card-1', label: 'Everyday card', amount: 24 },
        { id: 'cash-1', label: 'Current account', amount: 31 },
    ],
    dailyAllowance: 60,
    walletBalance: 200,
    totalBalance: 500,
    recentTransactions: [
        {
            id: 'srv-1',
            amount: -10,
            description: 'Lunch',
            created_at: '2026-07-11T12:00:00.000Z',
        },
    ],
    categorySpending: { Food: 100 },
});

const queued = (over: Partial<OfflineTransaction> = {}): OfflineTransaction => ({
    localId: 'local-1',
    user_id: 'user-1',
    amount: -12.5,
    merchant: 'Coffee',
    category: 'Food',
    created_at: '2026-07-11T14:00:00.000Z',
    queued_at: '2026-07-11T14:00:00.000Z',
    type: 'expense',
    ...over,
});

describe('isQueuedTxnOnServer / dedup', () => {
    it('matches by amount + created_at + merchant fingerprint', () => {
        const q = queued({
            amount: -10,
            merchant: 'Lunch',
            created_at: '2026-07-11T12:00:00.000Z',
        });
        expect(
            isQueuedTxnOnServer(q, [
                {
                    id: 'srv-1',
                    amount: -10,
                    description: 'Lunch',
                    created_at: '2026-07-11T12:00:00.000Z',
                },
            ]),
        ).toBe(true);
    });

    it('matches when description includes merchant (post-sync label)', () => {
        const q = queued({
            amount: -12.5,
            merchant: 'Coffee',
            created_at: '2026-07-11T14:00:00.000Z',
        });
        expect(
            isQueuedTxnOnServer(q, [
                {
                    id: 'srv-new',
                    amount: -12.5,
                    description: 'Coffee · Wallet',
                    created_at: '2026-07-11T14:00:00.000Z',
                },
            ]),
        ).toBe(true);
    });

    it('matches on external_id even when merchant and created_at differ', () => {
        // The exact key beats the fuzzy fingerprint: the flush sent this
        // external_id with the insert, so the row IS this queued txn — even
        // after the server relabelled the merchant and stamped its own
        // created_at, which the amount/merchant/timestamp heuristic misses.
        const q = queued({ localId: 'local-9', merchant: 'Coffee' });
        expect(
            isQueuedTxnOnServer(q, [
                {
                    id: 'srv-9',
                    amount: -12.5,
                    merchant: 'CRV*COFFEE HOUSE 4471',
                    description: 'Card purchase',
                    created_at: '2026-07-11T14:00:09.412Z',
                    external_id: txnExternalIdForLocalId('local-9'),
                },
            ]),
        ).toBe(true);
    });

    it('does not treat a different row\'s external_id as a match', () => {
        const q = queued({ localId: 'local-9' });
        expect(
            isQueuedTxnOnServer(q, [
                {
                    id: 'srv-9',
                    amount: -99,
                    merchant: 'Something else',
                    created_at: '2026-07-01T09:00:00.000Z',
                    external_id: txnExternalIdForLocalId('local-other'),
                },
            ]),
        ).toBe(false);
    });

    it('does not match different amount', () => {
        const q = queued({ amount: -99 });
        expect(
            isQueuedTxnOnServer(q, [
                {
                    id: 'srv-1',
                    amount: -10,
                    description: 'Coffee',
                    created_at: '2026-07-11T14:00:00.000Z',
                },
            ]),
        ).toBe(false);
    });
});

describe('applyOfflineQueueOverlay', () => {
    it('overlays today spend, wallet, safe-to-spend, and recent list', () => {
        const result = applyOfflineQueueOverlay(baseData(), [queued()], { now: NOW, userId: 'user-1' });

        expect(result.todaySpending).toBe(22.5);
        expect(result.totalSpentThisMonth).toBe(112.5);
        expect(result.safeToSpend).toBe(37.5);
        expect(result.safeToSpendDisplayTotal).toBe(37.5);
        expect(result.safeToSpendPages).toEqual([
            { id: 'total', label: 'Total · all accounts', amount: 37.5 },
            { id: 'card-1', label: 'Everyday card', amount: 24 },
            { id: 'cash-1', label: 'Current account', amount: 31 },
        ]);
        expect(result.dailyAllowance).toBe(60);
        expect(result.walletBalance).toBe(187.5);
        expect(result.totalBalance).toBe(487.5);
        expect(result.recentTransactions[0].id).toBe('local-1');
        expect(result.recentTransactions[0].description).toContain('(offline)');
        expect(result.categorySpending?.Food).toBe(112.5);
    });

    it('moves the main account page by a wallet-funded offline expense', () => {
        const data = baseData();
        data.safeToSpendPages = [
            ...data.safeToSpendPages!,
            { id: MAIN_ACCOUNT_PAGE_ID, label: 'Chase', amount: 20, balanceMajor: 200, spreadDays: 10 },
        ];
        const result = applyOfflineQueueOverlay(data, [queued()], { now: NOW, userId: 'user-1' });
        expect(result.safeToSpendPages?.find(p => p.id === MAIN_ACCOUNT_PAGE_ID)).toEqual({
            id: MAIN_ACCOUNT_PAGE_ID, label: 'Chase', amount: 18.75, balanceMajor: 187.5, isNegativeBalance: false, spreadDays: 10,
        });
        expect(result.safeToSpendPages?.find(p => p.id === 'cash-1')?.amount).toBe(31);
    });

    it('an offline expense today counts against the main account\'s week too', () => {
        const data = baseData();
        data.safeToSpendPages = [
            ...data.safeToSpendPages!,
            { id: MAIN_ACCOUNT_PAGE_ID, label: 'Chase', amount: 20, balanceMajor: 200, spreadDays: 10, weekSpentToday: 5 },
        ];
        const result = applyOfflineQueueOverlay(data, [queued()], { now: NOW, userId: 'user-1' });
        // queued() is a £12.50 wallet-funded spend today: the balance falls and the week's spend rises by it.
        expect(result.safeToSpendPages?.find(p => p.id === MAIN_ACCOUNT_PAGE_ID)).toMatchObject({ balanceMajor: 187.5, weekSpentToday: 17.5 });
    });

    it('does not double-count when server already has the synced row', () => {
        const q = queued({
            amount: -10,
            merchant: 'Lunch',
            created_at: '2026-07-11T12:00:00.000Z',
        });
        const result = applyOfflineQueueOverlay(baseData(), [q], {
            now: NOW,
            userId: 'user-1',
            serverTxns: [
                {
                    id: 'srv-1',
                    amount: -10,
                    description: 'Lunch',
                    created_at: '2026-07-11T12:00:00.000Z',
                },
            ],
        });

        expect(result.todaySpending).toBe(10);
        expect(result.walletBalance).toBe(200);
        expect(result.recentTransactions).toHaveLength(1);
        expect(result.recentTransactions[0].id).toBe('srv-1');
    });

    it('skips other users (per-user isolation)', () => {
        const result = applyOfflineQueueOverlay(
            baseData(),
            [queued({ user_id: 'other-user' })],
            { now: NOW, userId: 'user-1' },
        );
        expect(result.todaySpending).toBe(10);
        expect(result.walletBalance).toBe(200);
    });

    it('overlays only the current user when cached queues contain multiple users', () => {
        const result = applyOfflineQueueOverlay(
            baseData(),
            [
                queued({ localId: 'mine', amount: -5 }),
                queued({
                    localId: 'theirs',
                    user_id: 'user-2',
                    amount: -100,
                    created_at: '2026-07-11T14:30:00.000Z',
                }),
            ],
            { now: NOW, userId: 'user-1' },
        );

        expect(result.todaySpending).toBe(15);
        expect(result.safeToSpendDisplayTotal).toBe(45);
        expect(result.walletBalance).toBe(195);
        expect(result.recentTransactions.map((t) => t.id)).not.toContain('theirs');
    });

    it('does not adjust wallet for skipWalletAdjust or bank_account_id rows', () => {
        const audit = queued({ skipWalletAdjust: true, amount: -5, localId: 'a1' });
        const bank = queued({
            bank_account_id: 'acct-1',
            amount: -8,
            localId: 'b1',
            created_at: '2026-07-11T14:30:00.000Z',
        });
        const result = applyOfflineQueueOverlay(baseData(), [audit, bank], {
            now: NOW,
            userId: 'user-1',
        });
        // Spend still counts for countable expenses
        expect(result.todaySpending).toBe(10 + 5 + 8);
        expect(result.walletBalance).toBe(200);
    });

    it('does not count income toward todaySpending', () => {
        const income = queued({
            amount: 50,
            type: 'income',
            merchant: 'Payday',
            category: 'Income',
        });
        const result = applyOfflineQueueOverlay(baseData(), [income], {
            now: NOW,
            userId: 'user-1',
        });
        expect(result.todaySpending).toBe(10);
        expect(result.walletBalance).toBe(250);
        expect(result.safeToSpend).toBe(50);
    });

    it('getPendingOverlayTxns filters deduped rows', () => {
        const pending = getPendingOverlayTxns(
            [
                queued({ localId: 'keep' }),
                queued({
                    localId: 'gone',
                    amount: -10,
                    merchant: 'Lunch',
                    created_at: '2026-07-11T12:00:00.000Z',
                }),
            ],
            [
                {
                    id: 'srv-1',
                    amount: -10,
                    description: 'Lunch',
                    created_at: '2026-07-11T12:00:00.000Z',
                },
            ],
            'user-1',
        );
        expect(pending.map((p) => p.localId)).toEqual(['keep']);
    });
});

describe('formatSyncResultMessage / syncStatusFromResult', () => {
    it('formats full success', () => {
        expect(formatSyncResultMessage({ synced: 3, failed: 0 })).toBe('3 expenses synced');
        expect(formatSyncResultMessage({ synced: 1, failed: 0 })).toBe('1 expense synced');
    });

    it('formats failure without counting failed as synced', () => {
        expect(formatSyncResultMessage({ synced: 0, failed: 1 })).toBe(
            '1 expense needs attention',
        );
        expect(formatSyncResultMessage({ synced: 2, failed: 1 })).toBe(
            '2 expenses synced, 1 needs attention',
        );
    });

    it('returns null when nothing happened', () => {
        expect(formatSyncResultMessage({ synced: 0, failed: 0 })).toBeNull();
    });

    it('maps result to sync status phases', () => {
        expect(syncStatusFromResult({ synced: 3, failed: 0 })).toEqual({
            phase: 'success',
            synced: 3,
        });
        expect(syncStatusFromResult({ synced: 1, failed: 2 })).toEqual({
            phase: 'partial',
            synced: 1,
            failed: 2,
        });
        expect(syncStatusFromResult({ synced: 0, failed: 2 })).toEqual({
            phase: 'failure',
            failed: 2,
        });
        expect(syncStatusFromResult({ synced: 0, failed: 0 })).toEqual({ phase: 'idle' });
    });
});

describe('offline banner state', () => {
    it('keeps failure actionable while pending items remain', () => {
        expect(
            deriveOfflineBannerState({
                isOnline: true,
                pendingCount: 1,
                syncStatus: { phase: 'failure', failed: 1 },
                retrying: false,
            }),
        ).toEqual({
            phase: 'failure',
            message: '1 expense needs attention · Tap to retry',
            canRetry: true,
        });
    });

    it('clears stale failure and partial state when pending reaches zero', () => {
        expect(
            reconcileSyncStatusWithPending({ phase: 'failure', failed: 1 }, 0),
        ).toEqual({ phase: 'idle' });
        expect(
            reconcileSyncStatusWithPending(
                { phase: 'partial', synced: 2, failed: 1 },
                0,
            ),
        ).toEqual({ phase: 'idle' });
        expect(
            deriveOfflineBannerState({
                isOnline: true,
                pendingCount: 0,
                syncStatus: { phase: 'failure', failed: 1 },
                retrying: false,
            }),
        ).toEqual({ phase: 'hidden', message: '', canRetry: false });
    });

    it('treats an active retry as syncing, not completed', () => {
        expect(
            deriveOfflineBannerState({
                isOnline: true,
                pendingCount: 2,
                syncStatus: { phase: 'failure', failed: 2 },
                retrying: true,
            }),
        ).toEqual({
            phase: 'syncing',
            message: 'Retrying 2 expenses…',
            canRetry: false,
        });
    });
});
