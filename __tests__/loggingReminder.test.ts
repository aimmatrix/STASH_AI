const storage: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: jest.fn(async (key: string) => storage[key] ?? null), setItem: jest.fn(async (key: string, value: string) => { storage[key] = value; }) } }));
jest.mock('expo-notifications', () => ({
    getPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
    requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: false }),
    scheduleNotificationAsync: jest.fn().mockResolvedValue('scheduled'),
    cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
    getAllScheduledNotificationsAsync: jest.fn().mockResolvedValue([]),
    SchedulableTriggerInputTypes: { DAILY: 'daily' },
}));
import * as Notifications from 'expo-notifications';
import { isLogReminderAction, loadLoggingReminder, logReminderDestination, restoreLoggingReminder, saveLoggingReminder } from '../lib/loggingReminder';
beforeEach(() => { jest.clearAllMocks(); for (const key of Object.keys(storage)) delete storage[key]; });
it('schedules the chosen local time every day and opens scanning', async () => {
    await saveLoggingReminder('a', { enabled: true, hour: 21, minute: 15 });
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({ identifier: 'daily-log:a', trigger: { type: 'daily', hour: 21, minute: 15 }, content: expect.objectContaining({ data: { action: 'scan_expenses' } }) }));
    expect(await loadLoggingReminder('a')).toEqual({ enabled: true, hour: 21, minute: 15 });
    expect(await loadLoggingReminder('b')).toBeNull();
});
it('disabling persists the choice and cancels only this user reminder', async () => {
    await saveLoggingReminder('a', { enabled: false, hour: 21, minute: 15 });
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('daily-log:a');
    expect((await loadLoggingReminder('a'))?.enabled).toBe(false);
});
it('does not pretend the reminder was saved if permission is denied', async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
    await expect(saveLoggingReminder('a', { enabled: true, hour: 20, minute: 30 })).rejects.toThrow('Allow notifications');
    expect(await loadLoggingReminder('a')).toBeNull();
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});
it('restores an opted-in reminder after sign-in without asking permission again', async () => {
    storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 20, minute: 30 });
    await restoreLoggingReminder('a');
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
});
it('rejects invalid times', async () => {
    await expect(saveLoggingReminder('a', { enabled: true, hour: 24, minute: 0 })).rejects.toThrow('valid reminder time');
});
describe('where a logging-reminder tap lands', () => {
    it('sends only a user who can scan to the Pro scanner', () => {
        expect(logReminderDestination('scan_expenses', true)).toBe('scan_expenses');
    });
    it('sends a free user to Quick Expense, never to the scanner lock screen', () => {
        expect(logReminderDestination('scan_expenses', false)).toBe('quick_expense');
    });
    it('treats an unknown entitlement (failed or slow read) as no scanner', () => {
        expect(logReminderDestination('scan_expenses', null)).toBe('quick_expense');
    });
    it('sends the streak reminder to Quick Expense whatever the plan', () => {
        expect(logReminderDestination('streak_reminder', true)).toBe('quick_expense');
        expect(logReminderDestination('streak_reminder', false)).toBe('quick_expense');
    });
    it('recognises only the logging actions', () => {
        expect(isLogReminderAction('scan_expenses')).toBe(true);
        expect(isLogReminderAction('streak_reminder')).toBe(true);
        for (const other of ['quick_expense', 'rate_app', 'weekly_summary', undefined, null, 1]) {
            expect(isLogReminderAction(other)).toBe(false);
        }
    });
});
