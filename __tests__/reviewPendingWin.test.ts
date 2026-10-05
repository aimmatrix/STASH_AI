/**
 * A win skipped as too_new (lib/reviewPrompt) is held pending and NEVER asked from an app
 * launch: a sheet that appears while the user is just opening the app has no win behind it.
 * It is asked after the next qualifying success event (a logged expense, a split paid back),
 * with that event's own post-toast delay, once; or dropped after 14 days.
 *
 * REAL reviewPrompt + REAL reviewMoments here (only the store sheet, the gate, the session
 * and storage are faked), so this is the whole path.
 */

const mockMemoryStore = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockMemoryStore.get(k) ?? null),
        setItem: jest.fn(async (k: string, v: string) => { mockMemoryStore.set(k, v); }),
        removeItem: jest.fn(async (k: string) => { mockMemoryStore.delete(k); }),
    },
}));

const mockRequestReview = jest.fn(async () => undefined);
jest.mock('expo-store-review', () => ({
    isAvailableAsync: async () => true,
    requestReview: () => mockRequestReview(),
}));
jest.mock('../lib/analytics', () => ({ track: jest.fn(), Analytics: {} }));

let mockSettled = false; // the active-day gate: false = still too new
// A fresh account per test: reviewMoments keeps a per-user, per-session retry guard in module state.
let mockUser = 'u0';
jest.mock('../lib/firstDaysGate', () => ({
    getActiveAccountId: async () => mockUser,
    hasEnoughActiveDays: async () => mockSettled,
}));
jest.mock('../lib/supabase', () => ({
    supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: mockUser } } } }) } },
}));

import { AppState } from 'react-native';
import { readFileSync } from 'fs';
import { join } from 'path';
import { PENDING_MAX_AGE_MS, getPendingReviewTrigger, maybeRequestReview } from '../lib/reviewPrompt';
import {
    EXPENSE_REVIEW_DELAY_MS,
    SPLIT_PAID_BACK_REVIEW_DELAY_MS,
    cancelPendingExpenseAskForReview,
    noteExpenseLoggedForReview,
    noteSplitPaidBackForReview,
} from '../lib/reviewMoments';

const PENDING = '@stashai:review_pending_trigger';
const DAY = 24 * 60 * 60 * 1000;

async function flush() {
    for (let i = 0; i < 5; i++) await new Promise<void>((r) => setImmediate(r));
}
const advance = async (ms: number) => { jest.advanceTimersByTime(ms); await flush(); };

let mockUserCounter = 0;
beforeEach(() => {
    mockUser = `u${++mockUserCounter}`;
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
    jest.useFakeTimers({ now: new Date(2026, 9, 5, 12, 0, 0), doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    mockMemoryStore.clear();
    mockRequestReview.mockClear();
    mockSettled = false;
});
afterEach(() => jest.useRealTimers());

/** A goal is completed on day 1: a win, but the user is too new, so it is held. */
async function holdAWin() {
    await maybeRequestReview('goal_completed');
    expect(mockRequestReview).not.toHaveBeenCalled();
    expect(await getPendingReviewTrigger(mockUser)).toBe('goal_completed');
}

describe('a win held back as too_new', () => {
    it('is never asked from an app launch', () => {
        const layout = readFileSync(join(__dirname, '..', 'app', '_layout.tsx'), 'utf8');
        expect(layout).not.toContain('getPendingReviewTrigger');
    });

    it('nothing asks while no success event happens, however long the app is open', async () => {
        await holdAWin();
        mockSettled = true; // the user has since become settled
        await advance(60 * 60 * 1000);
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(await getPendingReviewTrigger(mockUser)).toBe('goal_completed'); // still waiting
    });

    it('is asked once after the next logged expense, past the Undo toast, and then cleared', async () => {
        await holdAWin();
        mockSettled = true;

        noteExpenseLoggedForReview(mockUser); // an ordinary expense, not the 10th
        await flush();
        await advance(EXPENSE_REVIEW_DELAY_MS - 1);
        expect(mockRequestReview).not.toHaveBeenCalled();
        await advance(1);
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
        expect(await getPendingReviewTrigger(mockUser)).toBeNull();

        // One ask per pending win: later expenses do not ask again (90-day window and cleared slot).
        noteExpenseLoggedForReview(mockUser);
        await flush();
        await advance(EXPENSE_REVIEW_DELAY_MS * 2);
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
    });

    it('is asked after a split paid back, with that event\'s own shorter delay', async () => {
        await holdAWin();
        mockSettled = true;

        noteSplitPaidBackForReview(mockUser);
        await advance(SPLIT_PAID_BACK_REVIEW_DELAY_MS - 1);
        expect(mockRequestReview).not.toHaveBeenCalled();
        await advance(1);
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
        expect(await getPendingReviewTrigger(mockUser)).toBeNull();
    });

    it('stays pending, without asking, while the user is still too new at the next event (tried once per session)', async () => {
        await holdAWin();
        noteExpenseLoggedForReview(mockUser);
        await flush();
        await advance(EXPENSE_REVIEW_DELAY_MS);
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(await getPendingReviewTrigger(mockUser)).toBe('goal_completed');
    });

    it('an Undo of the expense that would have asked cancels it, and the next expense asks instead', async () => {
        await holdAWin();
        mockSettled = true;
        noteExpenseLoggedForReview(mockUser);
        await flush();
        cancelPendingExpenseAskForReview(mockUser); // Undo tapped
        await advance(EXPENSE_REVIEW_DELAY_MS * 2);
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(await getPendingReviewTrigger(mockUser)).toBe('goal_completed');

        noteExpenseLoggedForReview(mockUser);
        await flush();
        await advance(EXPENSE_REVIEW_DELAY_MS);
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
    });

    it('a split-create expense (counts but does not ask) never spends it', async () => {
        await holdAWin();
        mockSettled = true;
        noteExpenseLoggedForReview(mockUser, { suppressAsk: true });
        await flush();
        await advance(EXPENSE_REVIEW_DELAY_MS * 2);
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(await getPendingReviewTrigger(mockUser)).toBe('goal_completed');
    });

    describe('expiry (14 days)', () => {
        it('an expired one is dropped, and the next expense asks for nothing', async () => {
            await holdAWin();
            mockSettled = true;
            jest.setSystemTime(Date.now() + PENDING_MAX_AGE_MS + 1000);

            noteExpenseLoggedForReview(mockUser);
            await flush();
            await advance(EXPENSE_REVIEW_DELAY_MS * 2);
            expect(mockRequestReview).not.toHaveBeenCalled();
            expect(mockMemoryStore.has(PENDING)).toBe(false);
        });

        it('one just inside the limit is still asked', async () => {
            await holdAWin();
            mockSettled = true;
            jest.setSystemTime(Date.now() + PENDING_MAX_AGE_MS - 60_000);

            noteExpenseLoggedForReview(mockUser);
            await flush();
            await advance(EXPENSE_REVIEW_DELAY_MS);
            expect(mockRequestReview).toHaveBeenCalledTimes(1);
        });

        it('being skipped again does not extend its life: it keeps the original timestamp', async () => {
            await holdAWin();
            const first = JSON.parse(mockMemoryStore.get(PENDING) as string).at;
            jest.setSystemTime(Date.now() + 10 * DAY);
            await maybeRequestReview('goal_completed'); // still too new
            expect(JSON.parse(mockMemoryStore.get(PENDING) as string).at).toBe(first);
            jest.setSystemTime(Date.now() + 5 * DAY); // 15 days after the win
            expect(await getPendingReviewTrigger(mockUser)).toBeNull();
        });

        it('a record with no timestamp, or one from the future, is dropped', async () => {
            mockMemoryStore.set(PENDING, JSON.stringify({ trigger: 'goal_completed', userId: mockUser }));
            expect(await getPendingReviewTrigger(mockUser)).toBeNull();
            expect(mockMemoryStore.has(PENDING)).toBe(false);
            mockMemoryStore.set(PENDING, JSON.stringify({ trigger: 'goal_completed', userId: mockUser, at: Date.now() + DAY }));
            expect(await getPendingReviewTrigger(mockUser)).toBeNull();
        });
    });

    it('the 10th-expense ask is untouched when no win is pending', async () => {
        mockSettled = true;
        for (let i = 0; i < 10; i++) { noteExpenseLoggedForReview(mockUser); await flush(); }
        await advance(EXPENSE_REVIEW_DELAY_MS);
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
    });
});
