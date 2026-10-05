/**
 * The delayed review ask (6.5 s after a logged expense, 1.8 s after a split paid back) is only
 * shown on the route the win happened on (lib/currentRoute, written by the root layout). A user
 * who has since opened a scan, a payment or any other screen is not interrupted: the win is kept
 * as the pending one and asked after the next qualifying success instead (lib/reviewPrompt: 14
 * days, once per session).
 *
 * The route, the foreground state, the live session and Undo / sign-out are checked ONCE MORE
 * immediately before StoreReview.requestReview(), after every await of the gates (availability,
 * active days, storage reads): a user who navigates or signs out while those are pending is never
 * shown the sheet. The tests below pause a storage read on a deferred promise to prove it.
 *
 * REAL reviewPrompt + REAL reviewMoments + REAL currentRoute (only the store sheet, the gate, the
 * session and storage are faked), so this is the whole path.
 */

const mockMemoryStore = new Map<string, string>();
// When set, the "last prompt" storage read (one of the gates inside maybeRequestReview) waits on it.
let mockStorageGate: Promise<void> | null = null;
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => {
            if (mockStorageGate && k === '@stashai:review_last_prompt_at') await mockStorageGate;
            return mockMemoryStore.get(k) ?? null;
        }),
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
// undefined = the signed-in user is mockUser; null = signed out; a string = a different account.
let mockSessionUser: string | null | undefined = undefined;
jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: {
            getSession: async () => {
                const id = mockSessionUser === undefined ? mockUser : mockSessionUser;
                return { data: { session: id ? { user: { id } } : null } };
            },
        },
    },
}));

import { AppState } from 'react-native';
import { readFileSync } from 'fs';
import { join } from 'path';
import { getCurrentRoute, setCurrentRoute } from '../lib/currentRoute';
import { PENDING_MAX_AGE_MS, getPendingReviewTrigger, holdPendingReviewTrigger } from '../lib/reviewPrompt';
import { maybeRequestReview } from '../lib/reviewPrompt';
import {
    EXPENSES_FOR_REVIEW,
    cancelAllPendingReviewAsks,
    cancelPendingExpenseAskForReview,
    EXPENSE_ASKED_KEY,
    EXPENSE_REVIEW_DELAY_MS,
    SPLIT_PAID_BACK_REVIEW_DELAY_MS,
    noteExpenseLoggedForReview,
    noteSplitPaidBackForReview,
} from '../lib/reviewMoments';

const PENDING = '@stashai:review_pending_trigger';
const HOME = '/';
const SCAN = '/scan-expenses';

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
    mockSettled = true; // a settled user: only the route can stop the ask
    setCurrentRoute(HOME);
    mockStorageGate = null;
    mockSessionUser = undefined;
});
afterEach(() => { jest.useRealTimers(); setCurrentRoute(null); mockStorageGate = null; mockSessionUser = undefined; });

async function logTo10() {
    for (let i = 0; i < EXPENSES_FOR_REVIEW; i++) { noteExpenseLoggedForReview(mockUser); await flush(); }
}

describe('currentRoute', () => {
    it('holds the pathname, and null when unknown', () => {
        setCurrentRoute('/goals');
        expect(getCurrentRoute()).toBe('/goals');
        setCurrentRoute('');
        expect(getCurrentRoute()).toBeNull();
        setCurrentRoute(undefined);
        expect(getCurrentRoute()).toBeNull();
    });

    it('the root layout writes it on every pathname change', () => {
        const layout = readFileSync(join(__dirname, '..', 'app', '_layout.tsx'), 'utf8');
        expect(layout).toContain("import { setCurrentRoute } from '../lib/currentRoute'");
        expect(layout).toMatch(/useEffect\(\(\) => \{\s*setCurrentRoute\(pathname\);\s*\}, \[pathname\]\);/);
    });
});

describe('the 10th-expense ask', () => {
    it('on the same route: asks once', async () => {
        await logTo10();
        await advance(EXPENSE_REVIEW_DELAY_MS);
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
        expect(mockMemoryStore.get(`${EXPENSE_ASKED_KEY}:${mockUser}`)).toBe('1');
        expect(mockMemoryStore.has(PENDING)).toBe(false);
    });

    it('the user opened another screen during the delay: no sheet, the win is kept pending', async () => {
        await logTo10();
        setCurrentRoute(SCAN); // opened the scanner within the 6.5 s
        await advance(EXPENSE_REVIEW_DELAY_MS);
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(await getPendingReviewTrigger(mockUser)).toBe('expenses_logged_10');
        expect(mockMemoryStore.has(`${EXPENSE_ASKED_KEY}:${mockUser}`)).toBe(false); // not spent
    });

    it('the next qualifying success (back on a calm route) asks once, then it is spent and cleared', async () => {
        await logTo10();
        setCurrentRoute(SCAN);
        await advance(EXPENSE_REVIEW_DELAY_MS);
        expect(mockRequestReview).not.toHaveBeenCalled();

        setCurrentRoute(HOME);
        noteExpenseLoggedForReview(mockUser); // the 11th expense
        await flush();
        await advance(EXPENSE_REVIEW_DELAY_MS);
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
        expect(mockMemoryStore.get(`${EXPENSE_ASKED_KEY}:${mockUser}`)).toBe('1');
        expect(await getPendingReviewTrigger(mockUser)).toBeNull();

        noteExpenseLoggedForReview(mockUser);
        await flush();
        await advance(EXPENSE_REVIEW_DELAY_MS * 2);
        expect(mockRequestReview).toHaveBeenCalledTimes(1); // once
    });

    it('left and came back to the same route before it fired: asks (same route at fire time)', async () => {
        await logTo10();
        setCurrentRoute(SCAN);
        await advance(1000);
        setCurrentRoute(HOME);
        await advance(EXPENSE_REVIEW_DELAY_MS);
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
    });

    it('a route that changes only AFTER the ask fired changes nothing', async () => {
        await logTo10();
        await advance(EXPENSE_REVIEW_DELAY_MS);
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
        setCurrentRoute(SCAN);
        await advance(EXPENSE_REVIEW_DELAY_MS * 2);
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
    });

    it('the route is taken when the expense was logged, not when the count write finished', async () => {
        for (let i = 0; i < EXPENSES_FOR_REVIEW - 1; i++) { noteExpenseLoggedForReview(mockUser); await flush(); }
        noteExpenseLoggedForReview(mockUser); // the 10th, on HOME
        setCurrentRoute(SCAN); // moved on before the count write even finished
        await flush();
        await advance(EXPENSE_REVIEW_DELAY_MS);
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(await getPendingReviewTrigger(mockUser)).toBe('expenses_logged_10');
    });
});

describe('the split paid-back ask', () => {
    it('on the same route: asks once', async () => {
        noteSplitPaidBackForReview(mockUser);
        await advance(SPLIT_PAID_BACK_REVIEW_DELAY_MS);
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
        expect(mockMemoryStore.has(PENDING)).toBe(false);
    });

    it('the user moved on during the delay: no sheet, the win is kept pending', async () => {
        noteSplitPaidBackForReview(mockUser);
        setCurrentRoute('/split-bill/abc');
        await advance(SPLIT_PAID_BACK_REVIEW_DELAY_MS);
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(await getPendingReviewTrigger(mockUser)).toBe('first_split_paid_back');
    });

    it('a later success asks for it once (an expense here, past the toast), then it is cleared', async () => {
        noteSplitPaidBackForReview(mockUser);
        setCurrentRoute('/split-bill/abc');
        await advance(SPLIT_PAID_BACK_REVIEW_DELAY_MS);

        setCurrentRoute(HOME);
        noteExpenseLoggedForReview(mockUser);
        await flush();
        await advance(EXPENSE_REVIEW_DELAY_MS);
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
        expect(await getPendingReviewTrigger(mockUser)).toBeNull();
    });

    it('moved on twice: still one slot, and the original timestamp is kept (so it still expires 14 days after the win)', async () => {
        noteSplitPaidBackForReview(mockUser);
        setCurrentRoute('/a');
        await advance(SPLIT_PAID_BACK_REVIEW_DELAY_MS);
        const first = JSON.parse(mockMemoryStore.get(PENDING) as string).at;

        jest.setSystemTime(Date.now() + 5 * 24 * 60 * 60 * 1000);
        noteSplitPaidBackForReview(mockUser);
        setCurrentRoute('/b');
        await advance(SPLIT_PAID_BACK_REVIEW_DELAY_MS);
        expect(JSON.parse(mockMemoryStore.get(PENDING) as string).at).toBe(first);

        jest.setSystemTime(first + PENDING_MAX_AGE_MS + 1000);
        expect(await getPendingReviewTrigger(mockUser)).toBeNull();
    });
});

describe('holdPendingReviewTrigger', () => {
    it('holds only a win, for a user', async () => {
        await holdPendingReviewTrigger('streak_7d', mockUser);
        await holdPendingReviewTrigger('goal_completed', null);
        await holdPendingReviewTrigger('goal_completed', '');
        expect(mockMemoryStore.has(PENDING)).toBe(false);
        await holdPendingReviewTrigger('goal_completed', mockUser);
        expect(await getPendingReviewTrigger(mockUser)).toBe('goal_completed');
    });

    it('a different win replaces the slot (the newest win is the one worth asking for)', async () => {
        await holdPendingReviewTrigger('goal_completed', mockUser);
        await holdPendingReviewTrigger('first_split_paid_back', mockUser);
        expect(await getPendingReviewTrigger(mockUser)).toBe('first_split_paid_back');
    });
});

describe('the final re-check, immediately before the native sheet', () => {
    /** Pause the storage read inside maybeRequestReview on a deferred promise; returns the resume function. */
    const pauseGate = () => {
        let release!: () => void;
        mockStorageGate = new Promise<void>((r) => { release = r; });
        return () => { mockStorageGate = null; release(); };
    };
    /** Log nine expenses, then the 10th with the gate paused, and let its timer fire into the gate. */
    async function startExpenseAskInGate() {
        for (let i = 0; i < EXPENSES_FOR_REVIEW - 1; i++) { noteExpenseLoggedForReview(mockUser); await flush(); }
        const resume = pauseGate();
        noteExpenseLoggedForReview(mockUser); // the 10th, on HOME
        await flush();
        await advance(EXPENSE_REVIEW_DELAY_MS); // the timer fires; the early checks pass; the ask waits in the gate
        expect(mockRequestReview).not.toHaveBeenCalled();
        return resume;
    }

    it('no change while the gate is pending: asks once', async () => {
        const resume = await startExpenseAskInGate();
        resume();
        await flush();
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
        expect(mockMemoryStore.get(`${EXPENSE_ASKED_KEY}:${mockUser}`)).toBe('1');
        expect(mockMemoryStore.has(PENDING)).toBe(false);
    });

    it('the user navigated while it was pending: no sheet, the win is kept pending, nothing is spent', async () => {
        const resume = await startExpenseAskInGate();
        setCurrentRoute(SCAN);
        resume();
        await flush();
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(await getPendingReviewTrigger(mockUser)).toBe('expenses_logged_10');
        expect(mockMemoryStore.has(`${EXPENSE_ASKED_KEY}:${mockUser}`)).toBe(false);
    });

    it('the user signed out while it was pending: no sheet, the win is kept pending for that account', async () => {
        const resume = await startExpenseAskInGate();
        mockSessionUser = null; // the session is gone
        cancelAllPendingReviewAsks(); // what AuthContext does on SIGNED_OUT
        resume();
        await flush();
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(await getPendingReviewTrigger(mockUser)).toBe('expenses_logged_10');
    });

    it('a sign-out signal alone (no session change yet) also stops it', async () => {
        const resume = await startExpenseAskInGate();
        cancelAllPendingReviewAsks();
        resume();
        await flush();
        expect(mockRequestReview).not.toHaveBeenCalled();
    });

    it('a different account is signed in by the time it resumes: no sheet', async () => {
        const resume = await startExpenseAskInGate();
        mockSessionUser = 'someone-else';
        resume();
        await flush();
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(await getPendingReviewTrigger(mockUser)).toBe('expenses_logged_10');
    });

    it('the app went to the background while it was pending: no sheet, kept pending', async () => {
        const resume = await startExpenseAskInGate();
        Object.defineProperty(AppState, 'currentState', { value: 'background', configurable: true });
        resume();
        await flush();
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(await getPendingReviewTrigger(mockUser)).toBe('expenses_logged_10');
    });

    it('the expense was Undone while it was pending: no sheet', async () => {
        const resume = await startExpenseAskInGate();
        cancelPendingExpenseAskForReview(mockUser);
        resume();
        await flush();
        expect(mockRequestReview).not.toHaveBeenCalled();
    });

    it('the kept win is asked after the next qualifying success, once', async () => {
        const resume = await startExpenseAskInGate();
        setCurrentRoute(SCAN);
        resume();
        await flush();
        expect(mockRequestReview).not.toHaveBeenCalled();

        setCurrentRoute(HOME);
        noteExpenseLoggedForReview(mockUser);
        await flush();
        await advance(EXPENSE_REVIEW_DELAY_MS);
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
        expect(await getPendingReviewTrigger(mockUser)).toBeNull();
    });

    it('the split paid-back ask re-checks the same way (navigated while pending)', async () => {
        const resume = pauseGate();
        noteSplitPaidBackForReview(mockUser);
        await advance(SPLIT_PAID_BACK_REVIEW_DELAY_MS);
        expect(mockRequestReview).not.toHaveBeenCalled();
        setCurrentRoute('/split-bill/abc');
        resume();
        await flush();
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(await getPendingReviewTrigger(mockUser)).toBe('first_split_paid_back');
    });

    it('the split paid-back ask with no change while pending asks once', async () => {
        const resume = pauseGate();
        noteSplitPaidBackForReview(mockUser);
        await advance(SPLIT_PAID_BACK_REVIEW_DELAY_MS);
        resume();
        await flush();
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
    });

    describe('callers with no moment to protect behave exactly as before', () => {
        it('streak_7d (no guard) asks even when the route is something else and nothing is checked', async () => {
            setCurrentRoute(SCAN);
            expect(await maybeRequestReview('streak_7d')).toBe('asked');
            expect(mockRequestReview).toHaveBeenCalledTimes(1);
        });

        it('a guard that throws is "not valid": nothing is requested and the win is kept pending', async () => {
            const outcome = await maybeRequestReview('goal_completed', {
                userId: mockUser,
                stillValid: async () => { throw new Error('boom'); },
            });
            expect(outcome).toBe('moved_on');
            expect(mockRequestReview).not.toHaveBeenCalled();
            expect(await getPendingReviewTrigger(mockUser)).toBe('goal_completed');
        });

        it('a guard that says yes lets it through, and an intentional no is unaffected by the guard', async () => {
            expect(await maybeRequestReview('goal_completed', { userId: mockUser, stillValid: async () => true })).toBe('asked');
            // Within the 90-day window now: the guard is never reached for a gate skip.
            const stillValid = jest.fn(async () => true);
            expect(await maybeRequestReview('first_payday', { userId: mockUser, stillValid })).toBe('within_90d');
            expect(stillValid).not.toHaveBeenCalled();
        });
    });
});
