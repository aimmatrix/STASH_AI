/**
 * The one-off 8:30pm reminder (lib/notificationService.ts
 * scheduleDailyCheckInReminder) stands down once the user has done a balance
 * check-in today, including an 'up' or unchanged one that writes no negative
 * row for Home's "logged today" test to see.
 */
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined) },
}));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('expo-notifications', () => ({
    setNotificationHandler: jest.fn(),
    getPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true, ios: { status: 2 } })),
    requestPermissionsAsync: jest.fn(),
    scheduleNotificationAsync: jest.fn().mockResolvedValue('scheduled'),
    cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
    getAllScheduledNotificationsAsync: jest.fn().mockResolvedValue([]),
    SchedulableTriggerInputTypes: { DAILY: 'daily', DATE: 'date', WEEKLY: 'weekly' },
}));
jest.mock('../lib/analytics', () => ({ track: jest.fn(), Analytics: {} }));
jest.mock('../lib/reviewPrompt', () => ({ shouldScheduleRatingPush: jest.fn(async () => false) }));
jest.mock('../lib/supabase', () => ({
    supabase: { auth: { getSession: jest.fn(async () => ({ data: { session: { user: { id: 'u1' } } } })) }, from: jest.fn() },
}));
jest.mock('../lib/loggingReminder', () => ({ loadLoggingReminder: jest.fn(async () => null) }));
const mockLastCheckIn = { value: null as string | null };
jest.mock('../lib/balanceCheckIn', () => ({
    ...jest.requireActual('../lib/balanceCheckIn'),
    fetchLastCheckInAt: jest.fn(async () => mockLastCheckIn.value),
}));

import * as Notifications from 'expo-notifications';
import { scheduleDailyCheckInReminder } from '../lib/notificationService';
import { fetchLastCheckInAt } from '../lib/balanceCheckIn';

const schedule = Notifications.scheduleNotificationAsync as jest.Mock;

describe('scheduleDailyCheckInReminder after a balance check-in', () => {
    beforeEach(() => {
        schedule.mockClear();
        jest.useFakeTimers({ now: new Date(2026, 8, 27, 12, 0) });
    });
    afterEach(() => jest.useRealTimers());

    // Jest cannot run the service's dynamic import('./loggingReminder'), so
    // only the stand-down path (which returns before it) is testable here.
    it('stays quiet once the user checked in today, before anything else runs', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        mockLastCheckIn.value = new Date(2026, 8, 27, 9, 30).toISOString();
        await scheduleDailyCheckInReminder();
        expect(fetchLastCheckInAt).toHaveBeenCalledWith('u1');
        expect(schedule).not.toHaveBeenCalled();
        expect(warn).not.toHaveBeenCalled();
        warn.mockRestore();
    });
});
