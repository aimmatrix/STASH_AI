/**
 * Rating-push half of reviewPrompt: openReviewFlow + shouldScheduleRatingPush.
 * (maybeRequestReview gating lives in reviewPrompt.test.ts.)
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

const mockOpenURL = jest.fn(async (_url?: string): Promise<void> => undefined);
jest.mock('react-native', () => ({
    Platform: { OS: 'ios' },
    Linking: { openURL: (url: string) => mockOpenURL(url) },
}));

jest.mock('../lib/analytics', () => ({ track: jest.fn(), Analytics: {} }));

import { openReviewFlow, shouldScheduleRatingPush } from '../lib/reviewPrompt';
import { track } from '../lib/analytics';

const LAST_PROMPT_KEY = '@stashai:review_last_prompt_at';
const ACTED_KEY = '@stashai:review_acted';
const SEEN_TRIGGERS_KEY = '@stashai:review_seen_triggers';
const DAY = 24 * 60 * 60 * 1000;

beforeEach(() => {
    mockMemoryStore.clear();
    mockIsAvailable.mockClear().mockResolvedValue(true);
    mockRequestReview.mockClear().mockResolvedValue(undefined);
    mockOpenURL.mockClear().mockResolvedValue(undefined);
    (track as jest.Mock).mockClear();
});

describe('openReviewFlow', () => {
    it('uses the native in-app review sheet when available', async () => {
        await openReviewFlow();
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
        expect(mockOpenURL).not.toHaveBeenCalled();
        // Records the prompt so the in-app dialog will not also ask.
        expect(mockMemoryStore.get(LAST_PROMPT_KEY)).toBeTruthy();
        expect(JSON.parse(mockMemoryStore.get(SEEN_TRIGGERS_KEY)!)).toContain('rating_push');
        expect(track).toHaveBeenCalledWith('review_prompt_requested', {
            trigger: 'rating_push',
            via: 'native_or_store',
        });
    });

    it('falls back to the App Store write-review page when the native sheet is unavailable', async () => {
        mockIsAvailable.mockResolvedValueOnce(false);
        await openReviewFlow();
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(mockOpenURL).toHaveBeenCalledTimes(1);
        expect(mockOpenURL.mock.calls[0][0]).toContain('apps.apple.com');
        expect(mockOpenURL.mock.calls[0][0]).toContain('action=write-review');
    });

    it('falls back to the store page when requestReview throws', async () => {
        mockRequestReview.mockRejectedValueOnce(new Error('rate-limited'));
        await openReviewFlow();
        expect(mockOpenURL).toHaveBeenCalledTimes(1);
    });
});

describe('shouldScheduleRatingPush', () => {
    it('returns true for a fresh, un-prompted user', async () => {
        await expect(shouldScheduleRatingPush()).resolves.toBe(true);
    });

    it('returns false once the user has acted', async () => {
        mockMemoryStore.set(ACTED_KEY, '1');
        await expect(shouldScheduleRatingPush()).resolves.toBe(false);
    });

    it('returns false within 90 days of the last prompt', async () => {
        mockMemoryStore.set(LAST_PROMPT_KEY, String(Date.now() - 10 * DAY));
        await expect(shouldScheduleRatingPush()).resolves.toBe(false);
    });

    it('returns false if any review trigger has already been seen', async () => {
        mockMemoryStore.set(SEEN_TRIGGERS_KEY, JSON.stringify(['first_payday']));
        await expect(shouldScheduleRatingPush()).resolves.toBe(false);
    });

    it('is suppressed after openReviewFlow has run', async () => {
        await openReviewFlow();
        await expect(shouldScheduleRatingPush()).resolves.toBe(false);
    });
});
