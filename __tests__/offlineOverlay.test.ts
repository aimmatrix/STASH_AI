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

const NOW = new Date('2026-07-11T15:00:00.000Z');

const baseData = (): OfflineOverlayableDashboard => ({
    todaySpending: 10,
    totalSpentThisMonth: 100,
    weeklySpending: 40,
    categoryBudgets: [
        { category: 'Food', limit: 100, spent: 30, emoji: '🍔', monthlyLimit: 400 },
        { category: 'Transport', limit: 50, spent: 10, emoji: '🚆', monthlyLimit: 200 },
    ],
    weeklyBudget: {
        limit: 150,
        spent: 40,
        totalSpent: 40,
        weekStartISO: '2026-07-06T00:00:00.000Z',
        weekEndISO: '2026-07-13T00:00:00.000Z',
        daysLeft: 1,
        dayFraction: 6 / 7,
    },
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
        // Today is Saturday 11 Jul 2026 → in the Mon 6–Sun 12 week
        expect(result.weeklySpending).toBeCloseTo(52.5);
        expect(result.categoryBudgets?.find((c) => c.category === 'Food')?.spent).toBeCloseTo(42.5);
        expect(result.weeklyBudget?.spent).toBeCloseTo(52.5);
        expect(result.weeklyBudget?.totalSpent).toBeCloseTo(52.5);
    });

    it('updates weekly fields for a pending expense earlier this week (not only today)', () => {
        // Wednesday 8 Jul — still in the week of NOW (Sat 11 Jul)
        const earlier = queued({
            localId: 'earlier',
            amount: -20,
            category: 'Transport',
            created_at: '2026-07-08T10:00:00.000Z',
        });
        const result = applyOfflineQueueOverlay(baseData(), [earlier], {
            now: NOW,
            userId: 'user-1',
        });

        expect(result.todaySpending).toBe(10); // not today
        expect(result.weeklySpending).toBeCloseTo(60);
        expect(result.categoryBudgets?.find((c) => c.category === 'Transport')?.spent).toBeCloseTo(30);
        expect(result.weeklyBudget?.spent).toBeCloseTo(60);
        expect(result.weeklyBudget?.totalSpent).toBeCloseTo(60);
        // Safe-to-spend only drains on today's spend
        expect(result.safeToSpend).toBe(50);
    });

    it('does not move weekly fields for a pending expense from last week', () => {
        const lastWeek = queued({
            localId: 'old',
            amount: -99,
            category: 'Food',
            created_at: '2026-07-01T10:00:00.000Z', // Wed prior week
        });
        const result = applyOfflineQueueOverlay(baseData(), [lastWeek], {
            now: NOW,
            userId: 'user-1',
        });
        expect(result.weeklySpending).toBe(40);
        expect(result.categoryBudgets?.find((c) => c.category === 'Food')?.spent).toBe(30);
        expect(result.weeklyBudget?.spent).toBe(40);
        expect(result.weeklyBudget?.totalSpent).toBe(40);
    });

    it('raises totalSpent but not budgeted spent for unbudgeted category spend', () => {
        const shopping = queued({
            localId: 'shop',
            amount: -15,
            category: 'Shopping',
            created_at: '2026-07-11T14:00:00.000Z',
        });
        const result = applyOfflineQueueOverlay(baseData(), [shopping], {
            now: NOW,
            userId: 'user-1',
        });
        expect(result.weeklySpending).toBeCloseTo(55);
        expect(result.weeklyBudget?.totalSpent).toBeCloseTo(55);
        expect(result.weeklyBudget?.spent).toBeCloseTo(40); // no Shopping chip
        expect(result.categoryBudgets?.find((c) => c.category === 'Food')?.spent).toBe(30);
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
        expect(result.weeklySpending).toBe(40);
        expect(result.weeklyBudget?.spent).toBe(40);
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
        expect(result.weeklySpending).toBeCloseTo(45);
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
        expect(result.weeklySpending).toBeCloseTo(40 + 5 + 8);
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
        expect(result.weeklySpending).toBe(40);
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
