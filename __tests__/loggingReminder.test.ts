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
import { loadLoggingReminder, restoreLoggingReminder, saveLoggingReminder } from '../lib/loggingReminder';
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
