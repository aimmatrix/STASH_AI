/**
 * lib/notificationService.ts: quiet (iOS provisional) permission is asked for
 * silently at sign-up, so its notifications land in Notification Centre for
 * someone who never saw an OS prompt. Amount-free ones (the check-in, goal
 * reached) go out under it; anything showing an amount, a merchant or a budget
 * percentage waits for full permission, and the weekly summary drops to its
 * number-free body.
 */
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined) },
}));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('expo-notifications', () => ({
    getPermissionsAsync: jest.fn(),
    requestPermissionsAsync: jest.fn(),
    scheduleNotificationAsync: jest.fn().mockResolvedValue('scheduled'),
    cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
    getAllScheduledNotificationsAsync: jest.fn().mockResolvedValue([]),
    SchedulableTriggerInputTypes: { DAILY: 'daily', DATE: 'date', WEEKLY: 'weekly' },
}));
jest.mock('../lib/analytics', () => ({ track: jest.fn(), Analytics: {} }));
jest.mock('../lib/reviewPrompt', () => ({ shouldScheduleRatingPush: jest.fn(async () => false) }));
const mockWeekly = jest.fn();
jest.mock('../lib/weeklyRecap', () => ({ computeWeeklyPushSummary: () => mockWeekly() }));
jest.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: jest.fn() }, from: jest.fn() } }));

import * as Notifications from 'expo-notifications';
import {
    scheduleBankTransactionNotification,
    scheduleGoalReachedNotification,
    schedulePaydayNotification,
    scheduleSolonFlagNotification,
    scheduleWeeklySummaryNotification,
} from '../lib/notificationService';

const getPerms = Notifications.getPermissionsAsync as jest.Mock;
const schedule = Notifications.scheduleNotificationAsync as jest.Mock;
const FULL = { status: 'granted', granted: true, ios: { status: 2 } };
const QUIET = { status: 'undetermined', granted: false, ios: { status: 3 } };

beforeEach(() => {
    jest.clearAllMocks();
    mockWeekly.mockResolvedValue(null);
});

describe('amount-bearing notifications need full permission', () => {
    it.each([
        ['payday', () => schedulePaydayNotification(1200, '£')],
        ['bank transaction', () => scheduleBankTransactionNotification('tx1', 'Tesco', -12.5, '£')],
        ['Solon flag', () => scheduleSolonFlagNotification({ transactionId: 't1', merchant: 'Deliveroo', amount: 23, reason: 'late night', currencyCode: 'GBP' })],
    ])('%s: nothing under quiet, scheduled under full', async (_label, run) => {
        getPerms.mockResolvedValue(QUIET);
        await run();
        expect(schedule).not.toHaveBeenCalled();

        getPerms.mockResolvedValue(FULL);
        await run();
        expect(schedule).toHaveBeenCalled();
    });

    it('an amount-free one (goal reached) still goes out under quiet', async () => {
        getPerms.mockResolvedValue(QUIET);
        await scheduleGoalReachedNotification('Laptop', '🎯', 'goal-1');
        expect(schedule).toHaveBeenCalled();
    });

    it('the weekly summary keeps its number-free body under quiet', async () => {
        mockWeekly.mockResolvedValue({ spent: 123, planned: 100 });
        getPerms.mockResolvedValue(QUIET);
        await scheduleWeeklySummaryNotification();
        expect(mockWeekly).not.toHaveBeenCalled();
        const call = schedule.mock.calls.find((c) => String(c[0]?.content?.body ?? '').includes('weekly money check-in'));
        expect(call).toBeDefined();
    });
});
