/**
 * lib/reviewMoments: the 10th-expense counter and the split-paid-back ask.
 * reviewPrompt is mocked (it imports expo-store-review, which crashes jest).
 */

const mockMemoryStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockMemoryStore.get(k) ?? null),
        setItem: jest.fn(async (k: string, v: string) => {
            mockMemoryStore.set(k, v);
        }),
        removeItem: jest.fn(async (k: string) => {
            mockMemoryStore.delete(k);
        }),
    },
}));

let mockActiveAccount: string | null = 'u1';
jest.mock('../lib/firstDaysGate', () => ({ getActiveAccountId: async () => mockActiveAccount }));

// The live session, read by getSession() right before an ask. null = signed out.
let mockSessionUser: string | null = 'u1';
let mockGetSession: () => Promise<{ data: { session: { user: { id: string } } | null } }> = async () => ({
    data: { session: mockSessionUser ? { user: { id: mockSessionUser } } : null },
});
jest.mock('../lib/supabase', () => ({
    supabase: { auth: { getSession: () => mockGetSession() } },
}));

const mockMaybeRequestReview = jest.fn(async (_t: string): Promise<string> => 'asked');
jest.mock('../lib/reviewPrompt', () => ({
    maybeRequestReview: (t: string) => mockMaybeRequestReview(t),
}));

import { AppState } from 'react-native';
import {
    EXPENSE_ASKED_KEY,
    EXPENSE_COUNT_KEY,
    EXPENSE_REVIEW_DELAY_MS,
    noteExpenseLoggedForReview,
    noteSplitPaidBackForReview,
    SPLIT_PAID_BACK_REVIEW_DELAY_MS,
    cancelAllPendingReviewAsks,
    cancelPendingExpenseAskForReview,
    undoExpenseLoggedForReview,
} from '../lib/reviewMoments';

async function flush() {
    // Let the AsyncStorage / lazy-import promise chains settle (setImmediate is real).
    for (let i = 0; i < 3; i++) await new Promise<void>((r) => setImmediate(r));
}

async function logExpenses(userId: string, n: number) {
    for (let i = 0; i < n; i++) {
        noteExpenseLoggedForReview(userId);
        await flush();
    }
}

beforeEach(() => {
    setAppState('active');
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    mockMemoryStore.clear();
    mockMaybeRequestReview.mockClear();
    mockMaybeRequestReview.mockResolvedValue('asked');
    mockActiveAccount = 'u1';
    mockSessionUser = 'u1';
    mockGetSession = async () => ({
        data: { session: mockSessionUser ? { user: { id: mockSessionUser } } : null },
    });
});

function setAppState(state: string) {
    Object.defineProperty(AppState, 'currentState', { value: state, configurable: true });
}

afterEach(() => {
    jest.useRealTimers();
    setAppState('active');
});

describe('noteExpenseLoggedForReview', () => {
    it('does not ask on the 9th expense', async () => {
        await logExpenses('u1', 9);
        jest.advanceTimersByTime(EXPENSE_REVIEW_DELAY_MS * 2);
        await flush();
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
        expect(mockMemoryStore.get(`${EXPENSE_COUNT_KEY}:u1`)).toBe('9');
    });

    it('asks on the 10th, after the Undo toast, and only once', async () => {
        await logExpenses('u1', 10);
        jest.advanceTimersByTime(EXPENSE_REVIEW_DELAY_MS - 1);
        await flush();
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1);
        await flush();
        expect(mockMaybeRequestReview).toHaveBeenCalledWith('expenses_logged_10');

        await logExpenses('u1', 3);
        jest.advanceTimersByTime(EXPENSE_REVIEW_DELAY_MS * 2);
        await flush();
        expect(mockMaybeRequestReview).toHaveBeenCalledTimes(1);
    });

    it('counts per user', async () => {
        await logExpenses('u1', 6);
        await logExpenses('u2', 6);
        jest.advanceTimersByTime(EXPENSE_REVIEW_DELAY_MS * 2);
        await flush();
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
    });

    it('ignores a missing user id', async () => {
        noteExpenseLoggedForReview('');
        noteExpenseLoggedForReview(undefined);
        await flush();
        expect(mockMemoryStore.size).toBe(0);
    });

    it('never throws when storage fails', async () => {
        const AsyncStorage = require('@react-native-async-storage/async-storage').default;
        AsyncStorage.getItem.mockRejectedValueOnce(new Error('disk'));
        expect(() => noteExpenseLoggedForReview('u1')).not.toThrow();
        await flush();
    });
});

describe('expense ask robustness', () => {
    const fire = async () => {
        jest.advanceTimersByTime(EXPENSE_REVIEW_DELAY_MS);
        await flush();
    };

    it('Undo start cancels the ask before the delete resolves; success then drops the count', async () => {
        await logExpenses('u1', 10);
        cancelPendingExpenseAskForReview('u1'); // Undo tapped, delete still pending
        await fire();
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
        expect(mockMemoryStore.get(`${EXPENSE_COUNT_KEY}:u1`)).toBe('10');
        undoExpenseLoggedForReview('u1'); // delete succeeded
        await flush();
        expect(mockMemoryStore.get(`${EXPENSE_COUNT_KEY}:u1`)).toBe('9');
        await logExpenses('u1', 1);
        await fire();
        expect(mockMaybeRequestReview).toHaveBeenCalledWith('expenses_logged_10');
    });

    it('a failed Undo leaves the count and the next log re-asks', async () => {
        await logExpenses('u1', 10);
        cancelPendingExpenseAskForReview('u1'); // delete failed: no decrement call
        await fire();
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
        expect(mockMemoryStore.has(`${EXPENSE_ASKED_KEY}:u1`)).toBe(false);
        await logExpenses('u1', 1);
        await fire();
        expect(mockMaybeRequestReview).toHaveBeenCalledTimes(1);
    });

    it.each(['recent_error', 'os_unavailable', 'storage_error', 'in_flight', 'too_new'])(
        'a transient %s skip leaves the flag unset and the next log retries',
        async (reason) => {
            mockMaybeRequestReview.mockResolvedValueOnce(reason);
            await logExpenses('u1', 10);
            await fire();
            expect(mockMemoryStore.has(`${EXPENSE_ASKED_KEY}:u1`)).toBe(false);
            await logExpenses('u1', 1);
            await fire();
            expect(mockMaybeRequestReview).toHaveBeenCalledTimes(2);
            expect(mockMemoryStore.get(`${EXPENSE_ASKED_KEY}:u1`)).toBe('1');
        },
    );

    it.each(['within_90d', 'already_acted', 'trigger_already_used'])(
        'an intentional %s no spends the moment',
        async (reason) => {
            mockMaybeRequestReview.mockResolvedValueOnce(reason);
            await logExpenses('u1', 10);
            await fire();
            expect(mockMemoryStore.get(`${EXPENSE_ASKED_KEY}:u1`)).toBe('1');
            await logExpenses('u1', 2);
            await fire();
            expect(mockMaybeRequestReview).toHaveBeenCalledTimes(1);
        },
    );

    it('skips (flag unset) when another account is active at fire time', async () => {
        await logExpenses('u1', 10);
        mockActiveAccount = 'u2';
        await fire();
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
        expect(mockMemoryStore.has(`${EXPENSE_ASKED_KEY}:u1`)).toBe(false);
    });

    it('the split paid-back ask is bound to its user too', async () => {
        mockActiveAccount = 'u2';
        noteSplitPaidBackForReview('u1');
        jest.advanceTimersByTime(SPLIT_PAID_BACK_REVIEW_DELAY_MS);
        await flush();
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
        noteSplitPaidBackForReview(null);
        jest.advanceTimersByTime(SPLIT_PAID_BACK_REVIEW_DELAY_MS);
        await flush();
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
    });

    it('the split path counts but does not ask; the next normal log does', async () => {
        for (let i = 0; i < 10; i++) {
            noteExpenseLoggedForReview('u1', { suppressAsk: true });
            await flush();
        }
        expect(mockMemoryStore.get(`${EXPENSE_COUNT_KEY}:u1`)).toBe('10');
        await fire();
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
        await logExpenses('u1', 1);
        await fire();
        expect(mockMaybeRequestReview).toHaveBeenCalledWith('expenses_logged_10');
        expect(mockMemoryStore.get(`${EXPENSE_ASKED_KEY}:u1`)).toBe('1');
    });

    it('a non-active app skips the ask without setting the flag; a later log retries', async () => {
        await logExpenses('u1', 10);
        setAppState('background');
        await fire();
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
        expect(mockMemoryStore.has(`${EXPENSE_ASKED_KEY}:u1`)).toBe(false);
        setAppState('active');
        await logExpenses('u1', 1);
        await fire();
        expect(mockMaybeRequestReview).toHaveBeenCalledTimes(1);
    });

    it('overlapping saves at the threshold ask exactly once and lose no count', async () => {
        for (let i = 0; i < 9; i++) noteExpenseLoggedForReview('u1');
        await flush();
        noteExpenseLoggedForReview('u1');
        noteExpenseLoggedForReview('u1');
        noteExpenseLoggedForReview('u1');
        await flush();
        expect(mockMemoryStore.get(`${EXPENSE_COUNT_KEY}:u1`)).toBe('12');
        await fire();
        await fire();
        expect(mockMaybeRequestReview).toHaveBeenCalledTimes(1);
    });

    it('never asks again once asked', async () => {
        await logExpenses('u1', 10);
        await fire();
        await logExpenses('u1', 5);
        await fire();
        expect(mockMaybeRequestReview).toHaveBeenCalledTimes(1);
    });
});

describe('sign-out and Undo races (review findings)', () => {
    const fire = async (ms = EXPENSE_REVIEW_DELAY_MS) => {
        jest.advanceTimersByTime(ms);
        await flush();
    };

    it('does not ask when the user signed out inside the delay (10th expense)', async () => {
        await logExpenses('u1', 10);
        mockSessionUser = null; // signed out; the gate still remembers u1
        await fire();
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
        // The moment is not spent: signing back in and logging again asks.
        expect(mockMemoryStore.has(`${EXPENSE_ASKED_KEY}:u1`)).toBe(false);
        mockSessionUser = 'u1';
        await logExpenses('u1', 1);
        await fire();
        expect(mockMaybeRequestReview).toHaveBeenCalledTimes(1);
    });

    it('does not ask when a different account is signed in at fire time', async () => {
        await logExpenses('u1', 10);
        mockSessionUser = 'u2'; // gate still says u1 (it is only recorded on a later open)
        await fire();
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
    });

    it('does not ask when the session cannot be read', async () => {
        await logExpenses('u1', 10);
        mockGetSession = async () => { throw new Error('storage'); };
        await fire();
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
        expect(mockMemoryStore.has(`${EXPENSE_ASKED_KEY}:u1`)).toBe(false);
    });

    it('does not ask for a split paid back after a sign-out inside its delay', async () => {
        noteSplitPaidBackForReview('u1');
        mockSessionUser = null;
        await fire(SPLIT_PAID_BACK_REVIEW_DELAY_MS);
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
    });

    it('cancelAllPendingReviewAsks drops the pending expense ask and the split ask', async () => {
        await logExpenses('u1', 10);
        noteSplitPaidBackForReview('u1');
        cancelAllPendingReviewAsks(); // SIGNED_OUT
        await fire(EXPENSE_REVIEW_DELAY_MS * 2);
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
        // Counts survive; the next log by the same user re-schedules.
        expect(mockMemoryStore.get(`${EXPENSE_COUNT_KEY}:u1`)).toBe('10');
        await logExpenses('u1', 1);
        await fire();
        expect(mockMaybeRequestReview).toHaveBeenCalledTimes(1);
        expect(mockMaybeRequestReview).toHaveBeenCalledWith('expenses_logged_10');
    });

    it('a sign-out while the 10th expense count write is still in flight schedules nothing', async () => {
        await logExpenses('u1', 9);
        noteExpenseLoggedForReview('u1'); // 10th: write not finished yet
        cancelAllPendingReviewAsks();
        await flush();
        await fire(EXPENSE_REVIEW_DELAY_MS * 2);
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
        expect(mockMemoryStore.get(`${EXPENSE_COUNT_KEY}:u1`)).toBe('10');
    });

    it('a sign-out that lands while the fire-time checks are awaiting still stops the ask', async () => {
        await logExpenses('u1', 10);
        let release!: () => void;
        const gate = new Promise<void>((r) => { release = r; });
        mockGetSession = async () => {
            await gate;
            return { data: { session: { user: { id: 'u1' } } } };
        };
        jest.advanceTimersByTime(EXPENSE_REVIEW_DELAY_MS); // timer fires, session read pending
        await flush();
        cancelAllPendingReviewAsks();
        release();
        await flush();
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
    });

    it('Undo tapped BEFORE the counter write finishes cannot schedule the ask', async () => {
        await logExpenses('u1', 9);
        noteExpenseLoggedForReview('u1'); // 10th logged: AsyncStorage write still in flight
        cancelPendingExpenseAskForReview('u1'); // Undo tapped right away: no timer exists yet
        await flush();
        await fire(EXPENSE_REVIEW_DELAY_MS * 2);
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
        expect(mockMemoryStore.get(`${EXPENSE_COUNT_KEY}:u1`)).toBe('10');
        expect(mockMemoryStore.has(`${EXPENSE_ASKED_KEY}:u1`)).toBe(false);
        // The delete succeeded: the count drops, and the replacement 10th asks.
        undoExpenseLoggedForReview('u1');
        await flush();
        expect(mockMemoryStore.get(`${EXPENSE_COUNT_KEY}:u1`)).toBe('9');
        await logExpenses('u1', 1);
        await fire();
        expect(mockMaybeRequestReview).toHaveBeenCalledTimes(1);
    });

    it('an Undo that lands while the fire-time checks are awaiting still stops the ask', async () => {
        await logExpenses('u1', 10);
        let release!: () => void;
        const gate = new Promise<void>((r) => { release = r; });
        mockGetSession = async () => {
            await gate;
            return { data: { session: { user: { id: 'u1' } } } };
        };
        jest.advanceTimersByTime(EXPENSE_REVIEW_DELAY_MS);
        await flush();
        cancelPendingExpenseAskForReview('u1');
        release();
        await flush();
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
    });

    it('an Undo does not cancel a split paid-back ask (different moment)', async () => {
        noteSplitPaidBackForReview('u1');
        cancelPendingExpenseAskForReview('u1');
        await fire(SPLIT_PAID_BACK_REVIEW_DELAY_MS);
        expect(mockMaybeRequestReview).toHaveBeenCalledWith('first_split_paid_back');
    });

    it('a log AFTER an Undo is not affected by it', async () => {
        await logExpenses('u1', 9);
        cancelPendingExpenseAskForReview('u1');
        await logExpenses('u1', 1);
        await fire();
        expect(mockMaybeRequestReview).toHaveBeenCalledWith('expenses_logged_10');
    });
});

describe('afterExpenseLogged counts expenses', () => {
    it('is wired to the counter (income never reaches it)', () => {
        const src = require('fs').readFileSync(require('path').join(__dirname, '../lib/afterExpenseLogged.ts'), 'utf8');
        expect(src).toContain('noteExpenseLoggedForReview(userId)');
    });
});

describe('noteSplitPaidBackForReview', () => {
    it('asks first_split_paid_back after a short beat', async () => {
        noteSplitPaidBackForReview('u1');
        expect(mockMaybeRequestReview).not.toHaveBeenCalled();
        jest.advanceTimersByTime(SPLIT_PAID_BACK_REVIEW_DELAY_MS);
        await flush();
        expect(mockMaybeRequestReview).toHaveBeenCalledWith('first_split_paid_back');
    });
});
