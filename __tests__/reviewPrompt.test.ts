/**
 * reviewPrompt gating tests.
 *
 * Validates that maybeRequestReview only calls StoreReview.requestReview
 * when every gate passes, and skips with the right reason otherwise.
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

const mockIsAvailable = jest.fn(async () => true);
const mockRequestReview = jest.fn(async () => undefined);

jest.mock('expo-store-review', () => ({
    isAvailableAsync: () => mockIsAvailable(),
    requestReview: () => mockRequestReview(),
}));

jest.mock('../lib/analytics', () => ({
    track: jest.fn(),
    Analytics: {},
}));

// Active days (lib/firstDaysGate): every gate below assumes a settled user;
// the too_new cases flip it.
const mockHasEnoughActiveDays = jest.fn(async (_min?: number) => true);
let mockAccountId: string | null = 'user-a';
jest.mock('../lib/firstDaysGate', () => ({
    getActiveAccountId: async () => mockAccountId,
    hasEnoughActiveDays: (min?: number) => mockHasEnoughActiveDays(min),
}));

import { getPendingReviewTrigger, maybeRequestReview, noteRecentError, resetReviewState } from '../lib/reviewPrompt';
import { track } from '../lib/analytics';

beforeEach(() => {
    mockMemoryStore.clear();
    mockIsAvailable.mockClear();
    mockIsAvailable.mockResolvedValue(true);
    mockRequestReview.mockClear();
    mockRequestReview.mockResolvedValue(undefined);
    mockAccountId = 'user-a';
    mockHasEnoughActiveDays.mockReset();
    mockHasEnoughActiveDays.mockResolvedValue(true);
    (track as jest.Mock).mockClear();
});

describe('maybeRequestReview', () => {
    it('requests when all gates pass', async () => {
        await maybeRequestReview('first_payday');
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
        expect(track).toHaveBeenCalledWith('review_prompt_requested', { trigger: 'first_payday' });
    });

    it('skips with os_unavailable when StoreReview is not available', async () => {
        mockIsAvailable.mockResolvedValueOnce(false);
        await maybeRequestReview('first_payday');
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(track).toHaveBeenCalledWith('review_prompt_skipped', {
            trigger: 'first_payday',
            reason: 'os_unavailable',
        });
    });

    it('skips with too_new before the user has 5 active days, without spending the trigger', async () => {
        mockHasEnoughActiveDays.mockResolvedValueOnce(false);
        await maybeRequestReview('goal_completed');
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(track).toHaveBeenCalledWith('review_prompt_skipped', {
            trigger: 'goal_completed',
            reason: 'too_new',
        });
        // Not spent: only the pending marker is stamped, so the same moment
        // can ask once they are settled.
        expect(Array.from(mockMemoryStore.keys())).toEqual(['@stashai:review_pending_trigger']);
        await maybeRequestReview('goal_completed');
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
    });

    it('checks OS availability before active days', async () => {
        mockIsAvailable.mockResolvedValueOnce(false);
        mockHasEnoughActiveDays.mockResolvedValueOnce(false);
        await maybeRequestReview('first_payday');
        expect(track).toHaveBeenCalledWith('review_prompt_skipped', {
            trigger: 'first_payday',
            reason: 'os_unavailable',
        });
        expect(mockHasEnoughActiveDays).not.toHaveBeenCalled();
    });

    it('skips with already_acted if the user has already left a review', async () => {
        mockMemoryStore.set('@stashai:review_acted', '1');
        await maybeRequestReview('first_payday');
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(track).toHaveBeenCalledWith('review_prompt_skipped', {
            trigger: 'first_payday',
            reason: 'already_acted',
        });
    });

    it('skips with within_90d if the last prompt was less than 90 days ago', async () => {
        const tenDaysAgo = Date.now() - 10 * 24 * 60 * 60 * 1000;
        mockMemoryStore.set('@stashai:review_last_prompt_at', String(tenDaysAgo));
        await maybeRequestReview('first_payday');
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(track).toHaveBeenCalledWith('review_prompt_skipped', {
            trigger: 'first_payday',
            reason: 'within_90d',
        });
    });

    it('allows the prompt again after 90 days have passed', async () => {
        const ninetyOneDaysAgo = Date.now() - 91 * 24 * 60 * 60 * 1000;
        mockMemoryStore.set('@stashai:review_last_prompt_at', String(ninetyOneDaysAgo));
        await maybeRequestReview('goal_completed');
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
    });

    it('skips with recent_error when an error was noted in the last 5 minutes', async () => {
        await noteRecentError();
        await maybeRequestReview('first_payday');
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(track).toHaveBeenCalledWith('review_prompt_skipped', {
            trigger: 'first_payday',
            reason: 'recent_error',
        });
    });

    it('does not skip when the noted error is older than 5 minutes', async () => {
        const sixMinutesAgo = Date.now() - 6 * 60 * 1000;
        mockMemoryStore.set('@stashai:review_recent_error_at', String(sixMinutesAgo));
        await maybeRequestReview('first_payday');
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
    });

    it('skips with trigger_already_used when the same trigger has already fired', async () => {
        await maybeRequestReview('first_payday');
        mockRequestReview.mockClear();
        // Even within the 90-day window we still want to record the right reason
        // — so we manually clear last_prompt_at to isolate this gate.
        mockMemoryStore.delete('@stashai:review_last_prompt_at');
        await maybeRequestReview('first_payday');
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(track).toHaveBeenCalledWith('review_prompt_skipped', {
            trigger: 'first_payday',
            reason: 'trigger_already_used',
        });
    });

    it('streak_7d is suppressed once any other trigger has already used the slot', async () => {
        await maybeRequestReview('goal_completed');
        mockRequestReview.mockClear();
        mockMemoryStore.delete('@stashai:review_last_prompt_at');
        await maybeRequestReview('streak_7d');
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(track).toHaveBeenCalledWith('review_prompt_skipped', {
            trigger: 'streak_7d',
            reason: 'trigger_already_used',
        });
    });

    it('resetReviewState clears all flags', async () => {
        await maybeRequestReview('first_payday');
        await resetReviewState();
        expect(mockMemoryStore.size).toBe(0);
    });
});

describe('per-trigger active-day minimum', () => {
    it.each(['goal_completed', 'first_payday', 'first_bank_import', 'first_split_paid_back', 'expenses_logged_10'] as const)(
        'asks %s with a 2-day minimum',
        async (trigger) => {
            await maybeRequestReview(trigger);
            expect(mockHasEnoughActiveDays).toHaveBeenCalledWith(2);
        },
    );

    it('keeps the default minimum for streak_7d', async () => {
        await maybeRequestReview('streak_7d');
        expect(mockHasEnoughActiveDays).toHaveBeenCalledWith(undefined);
    });

    it('lets a win through at 2 days where streak_7d is still too new', async () => {
        mockHasEnoughActiveDays.mockImplementation(async (min?: number) => (min ?? 5) <= 2);
        await maybeRequestReview('streak_7d');
        expect(mockRequestReview).not.toHaveBeenCalled();
        await maybeRequestReview('first_payday');
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
    });
});

describe('pending win trigger', () => {
    const PENDING = '@stashai:review_pending_trigger';

    it('is set when a win is skipped for too_new', async () => {
        mockHasEnoughActiveDays.mockResolvedValueOnce(false);
        await maybeRequestReview('first_split_paid_back');
        expect(await getPendingReviewTrigger('user-a')).toBe('first_split_paid_back');
    });

    it('is not set for streak_7d being too_new', async () => {
        mockHasEnoughActiveDays.mockResolvedValueOnce(false);
        await maybeRequestReview('streak_7d');
        expect(mockMemoryStore.has(PENDING)).toBe(false);
    });

    it.each([
        ['within_90d', () => mockMemoryStore.set('@stashai:review_last_prompt_at', String(Date.now() - 1000))],
        ['already_acted', () => mockMemoryStore.set('@stashai:review_acted', '1')],
        ['recent_error', () => mockMemoryStore.set('@stashai:review_recent_error_at', String(Date.now()))],
    ])('is not set for %s', async (_reason, arrange) => {
        arrange();
        await maybeRequestReview('goal_completed');
        expect(mockMemoryStore.has(PENDING)).toBe(false);
    });

    it('is not set for os_unavailable', async () => {
        mockIsAvailable.mockResolvedValueOnce(false);
        await maybeRequestReview('goal_completed');
        expect(mockMemoryStore.has(PENDING)).toBe(false);
    });

    it('is retried and cleared once the user is settled', async () => {
        mockHasEnoughActiveDays.mockResolvedValueOnce(false);
        await maybeRequestReview('first_payday');
        const pending = await getPendingReviewTrigger('user-a');
        expect(pending).toBe('first_payday');
        await maybeRequestReview(pending!);
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
        expect(await getPendingReviewTrigger('user-a')).toBeNull();
    });

    it('stays pending while still too_new', async () => {
        mockHasEnoughActiveDays.mockResolvedValue(false);
        await maybeRequestReview('first_payday');
        await maybeRequestReview('first_payday');
        expect(await getPendingReviewTrigger('user-a')).toBe('first_payday');
    });

    it('is cleared when the retry hits an intentional no', async () => {
        mockHasEnoughActiveDays.mockResolvedValueOnce(false);
        await maybeRequestReview('first_payday');
        mockMemoryStore.set('@stashai:review_last_prompt_at', String(Date.now() - 1000));
        await maybeRequestReview('first_payday');
        expect(await getPendingReviewTrigger('user-a')).toBeNull();
    });

    it('is replayed for the account that earned it only, and cleared for another', async () => {
        mockHasEnoughActiveDays.mockResolvedValueOnce(false);
        await maybeRequestReview('first_payday');
        expect(await getPendingReviewTrigger('user-b')).toBeNull();
        expect(mockMemoryStore.has(PENDING)).toBe(false);
        // Cleared for good: account A does not get it back either.
        expect(await getPendingReviewTrigger('user-a')).toBeNull();
    });

    it('ignores a malformed (legacy string) value', async () => {
        mockMemoryStore.set(PENDING, 'first_payday');
        expect(await getPendingReviewTrigger('user-a')).toBeNull();
        expect(mockMemoryStore.has(PENDING)).toBe(false);
    });
});

describe('single flight', () => {
    it('lets only one of two concurrent asks reach requestReview', async () => {
        let release: () => void = () => {};
        mockRequestReview.mockImplementationOnce(() => new Promise<undefined>((r) => { release = () => r(undefined); }));
        const first = maybeRequestReview('first_payday');
        await new Promise<void>((r) => setImmediate(r));
        await maybeRequestReview('goal_completed');
        expect(track).toHaveBeenCalledWith('review_prompt_skipped', { trigger: 'goal_completed', reason: 'in_flight' });
        expect(mockMemoryStore.has('@stashai:review_pending_trigger')).toBe(false);
        release();
        await first;
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
    });

    it('allows a later ask once the first has settled', async () => {
        await maybeRequestReview('first_payday');
        mockMemoryStore.clear();
        await maybeRequestReview('goal_completed');
        expect(mockRequestReview).toHaveBeenCalledTimes(2);
    });
});

describe('maybeRequestReview outcome', () => {
    it('resolves with asked, or the skip reason', async () => {
        expect(await maybeRequestReview('first_payday')).toBe('asked');
        expect(await maybeRequestReview('goal_completed')).toBe('within_90d');
        mockMemoryStore.clear();
        mockHasEnoughActiveDays.mockResolvedValueOnce(false);
        expect(await maybeRequestReview('goal_completed')).toBe('too_new');
    });
});
