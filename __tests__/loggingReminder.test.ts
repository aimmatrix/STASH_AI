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
import fs from 'fs';
import path from 'path';
import { isLogReminderAction, loadLoggingReminder, logReminderDestination, REMINDER_ENTITLEMENT_TIMEOUT_MS, restoreLoggingReminder, routeLogReminderTap, saveLoggingReminder } from '../lib/loggingReminder';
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
    it('recognises only the logging reminder action', () => {
        expect(isLogReminderAction('scan_expenses')).toBe(true);
        for (const other of ['quick_expense', 'rate_app', 'weekly_summary', 'streak_reminder', undefined, null, 1]) {
            expect(isLogReminderAction(other)).toBe(false);
        }
    });
});
describe('routeLogReminderTap', () => {
    const deps = (canScan: () => Promise<boolean>) => ({ canScan, openScanner: jest.fn(), openQuickExpense: jest.fn() });
    afterEach(() => { jest.useRealTimers(); });

    it('opens the scanner for a user who can scan', async () => {
        const d = deps(async () => true);
        await expect(routeLogReminderTap('scan_expenses', d)).resolves.toBe('scan_expenses');
        expect(d.openScanner).toHaveBeenCalledTimes(1);
        expect(d.openQuickExpense).not.toHaveBeenCalled();
    });
    it('opens Quick Expense for a free user', async () => {
        const d = deps(async () => false);
        await expect(routeLogReminderTap('scan_expenses', d)).resolves.toBe('quick_expense');
        expect(d.openQuickExpense).toHaveBeenCalledTimes(1);
        expect(d.openScanner).not.toHaveBeenCalled();
    });
    it('opens Quick Expense when the entitlement read fails', async () => {
        const d = deps(async () => { throw new Error('RevenueCat down'); });
        await expect(routeLogReminderTap('scan_expenses', d)).resolves.toBe('quick_expense');
        expect(d.openQuickExpense).toHaveBeenCalledTimes(1);
        expect(d.openScanner).not.toHaveBeenCalled();
    });
    it('opens Quick Expense when the entitlement read is too slow, and only once', async () => {
        jest.useFakeTimers();
        let resolveLate: (v: boolean) => void = () => {};
        const d = deps(() => new Promise<boolean>((resolve) => { resolveLate = resolve; }));
        const routed = routeLogReminderTap('scan_expenses', d);
        await jest.advanceTimersByTimeAsync(REMINDER_ENTITLEMENT_TIMEOUT_MS);
        await expect(routed).resolves.toBe('quick_expense');
        resolveLate(true);
        await Promise.resolve();
        expect(d.openQuickExpense).toHaveBeenCalledTimes(1);
        expect(d.openScanner).not.toHaveBeenCalled();
    });
});
describe('app/_layout.tsx wiring', () => {
    const layout = fs.readFileSync(path.join(__dirname, '..', 'app', '_layout.tsx'), 'utf8');
    it('never deep-links a reminder tap straight to the scanner', () => {
        expect(layout).not.toMatch(/action\s*===\s*'scan_expenses'/);
        expect(layout.match(/navigateToScanExpenses\(\);/g) ?? []).toHaveLength(0);
    });
    it('routes both the cold-start and the warm tap through routeLogReminderTap', () => {
        expect(layout.match(/isLogReminderAction\(data\?\.action\)\)\s*\{\s*void routeLogReminderTap\(/g) ?? []).toHaveLength(2);
    });
});
