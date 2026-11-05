/**
 * __tests__/signOutEdgeCases.test.ts
 *
 * Sign-out edge cases in lib/safeSignOut.ts + lib/offlineQueue.ts, on the real
 * queue and the AsyncStorage mock:
 *   - a row held by an in-flight Quick Expense save is not reported as unsynced
 *     once the save finishes, and still warns if the hold outlives the budget;
 *   - another account's rows are never counted;
 *   - a flush that started before sign-out parks nothing after it begins, so
 *     the next account never sees the old rows in "Needs attention".
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-community/netinfo', () => ({
    __esModule: true,
    default: { addEventListener: jest.fn(), fetch: jest.fn() },
}));
jest.mock('../lib/posthog', () => ({ posthog: { capture: jest.fn() } }));
jest.mock('../lib/analytics', () => ({ track: jest.fn() }));
// The queue lazily loads these after a save (no-move stamp, bill advance); stub them so a
// fire-and-forget require can't load expo's native runtime after the test environment is torn down.
jest.mock('../lib/subscriptionBilling', () => ({ advanceSubscriptionIfMatch: jest.fn(async () => undefined) }));
jest.mock('../lib/balanceCheckIn', () => ({
    readLocalCheckInAt: jest.fn(async () => null),
    placeAgainstCheckIn: jest.fn(() => 'unknown'),
}));

const USER = 'user-1';
const OTHER = 'user-2';

type InsertResult = { error: { code?: string; message: string } | null };
let mockInsert: jest.Mock<Promise<InsertResult>, unknown[]>;
jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: {
            getUser: () => Promise.resolve({ data: { user: { id: 'user-1' } } }),
            getSession: () => Promise.resolve({ data: { session: { user: { id: 'user-1' } } } }),
        },
        from: () => ({ insert: (row: unknown) => mockInsert(row) }),
        rpc: () => Promise.resolve({ error: null }),
    },
}));

import { supabase } from '../lib/supabase';
import {
    beginSignOut,
    dequeue,
    enqueue,
    flushQueueSafe,
    getDeadLetter,
    getQueue,
    holdForLiveSave,
    type OfflineTransaction,
} from '../lib/offlineQueue';
import { countUnsyncedExpenses, guardedSignOut } from '../lib/safeSignOut';

const txn = (localId: string, userId = USER): OfflineTransaction => ({
    localId,
    user_id: userId,
    amount: -5,
    merchant: 'Coffee',
    category: 'Food',
    type: 'expense',
    created_at: '2026-10-12T09:00:00.000Z',
    queued_at: '2026-10-12T09:00:00.000Z',
    currency_code: 'GBP',
});

const okSignOut = () => jest.fn(() => Promise.resolve({ error: null }));

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockInsert = jest.fn((): Promise<InsertResult> => Promise.resolve({ error: null }));
});

describe('a row held by a live Quick Expense save', () => {
    it('is not counted once its save finishes inside the budget: no prompt', async () => {
        const release = holdForLiveSave('live');
        await enqueue(txn('live'), { silent: true });
        // The live save lands 100 ms into sign-out: its row leaves the queue.
        setTimeout(() => {
            void dequeue('live', { silent: true }).then(release);
        }, 100);

        const confirmDiscard = jest.fn(() => Promise.resolve(false));
        const signOut = okSignOut();
        await expect(guardedSignOut({ signOut, userId: USER, flushTimeoutMs: 2000, confirmDiscard }))
            .resolves.toBe('signed_out');
        expect(confirmDiscard).not.toHaveBeenCalled();
        // The flush never re-inserted the row its own live save owned.
        expect(mockInsert).not.toHaveBeenCalled();
        expect(signOut).toHaveBeenCalledTimes(1);
    });

    it('still warns when the hold is active at the deadline', async () => {
        const release = holdForLiveSave('stuck');
        try {
            await enqueue(txn('stuck'), { silent: true });
            const confirmDiscard = jest.fn(() => Promise.resolve(false));
            const signOut = okSignOut();
            const started = Date.now();
            await expect(guardedSignOut({ signOut, userId: USER, flushTimeoutMs: 250, confirmDiscard }))
                .resolves.toBe('kept');
            expect(Date.now() - started).toBeLessThan(2000);
            expect(confirmDiscard).toHaveBeenCalledWith(1);
            expect(signOut).not.toHaveBeenCalled();
            expect(mockInsert).not.toHaveBeenCalled();
        } finally {
            release();
        }
    });
});

describe('another account’s rows', () => {
    it('are never counted, queued or parked', async () => {
        await enqueue(txn('theirs', OTHER), { silent: true });
        await AsyncStorage.setItem('@stashai_offline_dead_letter', JSON.stringify([
            { ...txn('theirs-parked', OTHER), parkedAt: '2026-10-12T09:00:00.000Z', parkedReason: 'x' },
        ]));
        await expect(countUnsyncedExpenses(USER)).resolves.toBe(0);

        const confirmDiscard = jest.fn(() => Promise.resolve(false));
        await expect(guardedSignOut({ signOut: okSignOut(), userId: USER, flushTimeoutMs: 500, confirmDiscard }))
            .resolves.toBe('signed_out');
        expect(confirmDiscard).not.toHaveBeenCalled();
        // The flush left the other account's row alone.
        expect(mockInsert).not.toHaveBeenCalled();
    });

    it('do not hide this account’s own rows', async () => {
        await enqueue(txn('theirs', OTHER), { silent: true });
        await enqueue(txn('mine'), { silent: true });
        await AsyncStorage.setItem('@stashai_offline_dead_letter', JSON.stringify([
            { ...txn('mine-parked'), parkedAt: '2026-10-12T09:00:00.000Z', parkedReason: 'x' },
        ]));
        await expect(countUnsyncedExpenses(USER)).resolves.toBe(2);
    });

    it('reads the signed-in account from the stored session when none is passed', async () => {
        await enqueue(txn('theirs', OTHER), { silent: true });
        const confirmDiscard = jest.fn(() => Promise.resolve(false));
        await expect(guardedSignOut({ signOut: okSignOut(), flushTimeoutMs: 300, confirmDiscard }))
            .resolves.toBe('signed_out');
        expect(confirmDiscard).not.toHaveBeenCalled();
    });
});

describe('a flush still running when sign-out begins', () => {
    it('parks nothing after sign-out begins, so the next account sees no old rows', async () => {
        await enqueue(txn('rejected'), { silent: true });
        // The server will reject the row permanently (a CHECK violation), which
        // parks it, but only answers once sign-out is under way.
        let answer!: (r: InsertResult) => void;
        mockInsert = jest.fn(() => new Promise<InsertResult>((resolve) => { answer = resolve; }));
        const background = flushQueueSafe(supabase, undefined, { trigger: 'netinfo' });
        await new Promise((r) => setTimeout(r, 10));
        expect(mockInsert).toHaveBeenCalledTimes(1);

        const signOut = jest.fn(async () => {
            // The rejection arrives while the session is ending, after the
            // fence went up and before storage is cleared.
            answer({ error: { code: '23514', message: 'check violation' } });
            return { error: null };
        });
        await expect(guardedSignOut({
            signOut,
            userId: USER,
            flushTimeoutMs: 200,
            confirmDiscard: () => Promise.resolve(true),
        })).resolves.toBe('signed_out');

        const result = await background;
        expect(result.parked).toBe(0);
        expect(await getDeadLetter()).toEqual([]);
        expect(await getQueue()).toEqual([]);
    });

    it('stops at the next write once beginSignOut runs, even with no clear', async () => {
        await enqueue(txn('a'), { silent: true });
        await enqueue(txn('b'), { silent: true });
        let answer!: (r: InsertResult) => void;
        mockInsert = jest.fn(() => new Promise<InsertResult>((resolve) => { answer = resolve; }));
        const flush = flushQueueSafe(supabase, undefined, { trigger: 'user' });
        await new Promise((r) => setTimeout(r, 10));
        beginSignOut();
        answer({ error: { code: '23514', message: 'check violation' } });
        await expect(flush).resolves.toMatchObject({ synced: 0, failed: 0, parked: 0, started: true });
        // Nothing was written: no park, no dequeue, and row b was never sent.
        expect(await getDeadLetter()).toEqual([]);
        expect((await getQueue()).map((r) => r.localId)).toEqual(['a', 'b']);
        expect(mockInsert).toHaveBeenCalledTimes(1);
    });

    it('a flush that starts after sign-out was abandoned still works normally', async () => {
        beginSignOut();
        await enqueue(txn('later'), { silent: true });
        await expect(flushQueueSafe(supabase, undefined, { trigger: 'user' }))
            .resolves.toMatchObject({ synced: 1, started: true });
        expect(await getQueue()).toEqual([]);
    });
});
