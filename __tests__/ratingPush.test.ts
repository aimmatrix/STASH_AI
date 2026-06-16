/**
 * notificationService.scheduleAppRatingNotification / cancelAppRatingNotification.
 *
 * reviewPrompt is mocked so we can drive the shouldScheduleRatingPush() gate
 * that notificationService consults. The real gate is covered in
 * reviewPromptRating.test.ts.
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

const mockGetPermissions = jest.fn(async (): Promise<{ status: string }> => ({ status: 'granted' }));
const mockScheduleNotification = jest.fn(async (_req?: unknown): Promise<string> => 'id');
const mockCancelNotification = jest.fn(async (_id?: unknown): Promise<void> => undefined);

jest.mock('expo-notifications', () => ({
    SchedulableTriggerInputTypes: { DATE: 'date' },
    getPermissionsAsync: () => mockGetPermissions(),
    scheduleNotificationAsync: (req: unknown) => mockScheduleNotification(req),
    cancelScheduledNotificationAsync: (id: unknown) => mockCancelNotification(id),
}));

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));

const mockShouldSchedule = jest.fn(async () => true);
jest.mock('../lib/reviewPrompt', () => ({
    __esModule: true,
    shouldScheduleRatingPush: () => mockShouldSchedule(),
}));

import {
    scheduleAppRatingNotification,
    cancelAppRatingNotification,
} from '../lib/notificationService';

const SCHEDULED_KEY = '@stashai:rating_push_scheduled';
const DAY = 24 * 60 * 60 * 1000;
const fiveDaysAgo = () => Date.now() - 5 * DAY;

beforeEach(() => {
    mockMemoryStore.clear();
    mockGetPermissions.mockClear().mockResolvedValue({ status: 'granted' });
    mockScheduleNotification.mockClear().mockResolvedValue('id');
    mockCancelNotification.mockClear().mockResolvedValue(undefined);
    mockShouldSchedule.mockClear().mockResolvedValue(true);
});

describe('scheduleAppRatingNotification', () => {
    it('schedules a future rate_app push once, then dedupes', async () => {
        await scheduleAppRatingNotification(fiveDaysAgo());

        expect(mockScheduleNotification).toHaveBeenCalledTimes(1);
        const arg = mockScheduleNotification.mock.calls[0][0] as {
            identifier: string;
            content: { data: { action: string } };
            trigger: { date: Date };
        };
        expect(arg.identifier).toBe('rating_prompt');
        expect(arg.content.data.action).toBe('rate_app');
        expect(arg.trigger.date.getTime()).toBeGreaterThan(Date.now());
        expect(mockMemoryStore.get(SCHEDULED_KEY)).toBe('1');

        // Second call is a no-op (already scheduled this install).
        await scheduleAppRatingNotification(fiveDaysAgo());
        expect(mockScheduleNotification).toHaveBeenCalledTimes(1);
    });

    it('does not schedule without notification permission', async () => {
        mockGetPermissions.mockResolvedValue({ status: 'denied' });
        await scheduleAppRatingNotification(fiveDaysAgo());
        expect(mockScheduleNotification).not.toHaveBeenCalled();
    });

    it('does not schedule when the review gate says no', async () => {
        mockShouldSchedule.mockResolvedValue(false);
        await scheduleAppRatingNotification(fiveDaysAgo());
        expect(mockScheduleNotification).not.toHaveBeenCalled();
    });

    it('cancelAppRatingNotification cancels the scheduled push', async () => {
        await cancelAppRatingNotification();
        expect(mockCancelNotification).toHaveBeenCalledWith('rating_prompt');
    });
});
