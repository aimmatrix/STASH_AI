import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

export interface LoggingReminder { enabled: boolean; hour: number; minute: number }
const key = (userId: string) => `logging-reminder:v1:${userId}`;
const id = (userId: string) => `daily-log:${userId}`;
export async function loadLoggingReminder(userId: string): Promise<LoggingReminder | null> {
    const raw = await AsyncStorage.getItem(key(userId));
    if (!raw) return null;
    try {
        const value = JSON.parse(raw);
        return typeof value.enabled === 'boolean' && Number.isInteger(value.hour) && value.hour >= 0 && value.hour < 24
            && Number.isInteger(value.minute) && value.minute >= 0 && value.minute < 60 ? value : null;
    } catch { return null; }
}
export async function saveLoggingReminder(userId: string, value: LoggingReminder): Promise<void> {
    if (!Number.isInteger(value.hour) || value.hour < 0 || value.hour > 23 || !Number.isInteger(value.minute) || value.minute < 0 || value.minute > 59) throw new Error('Choose a valid reminder time.');
    if (value.enabled) {
        let permission = await Notifications.getPermissionsAsync();
        if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
        if (!permission.granted) throw new Error('Allow notifications in your device settings to receive reminders.');
        await Notifications.scheduleNotificationAsync({
            identifier: id(userId),
            content: { title: 'A quick money check-in', body: 'Log today’s spending, or upload screenshots of your transactions to catch up in one go. Review the scanned amounts before saving.', sound: 'default', data: { action: 'scan_expenses' } },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: value.hour, minute: value.minute },
        });
    } else await Notifications.cancelScheduledNotificationAsync(id(userId));
    await AsyncStorage.setItem(key(userId), JSON.stringify(value));
}

/**
 * Notification `data.action` values that mean "go log your spending":
 * - 'scan_expenses': this opt-in reminder and the 8:30pm check-in
 *   (lib/notificationService.ts). The name is historical; OS-scheduled
 *   notifications keep their data, so it stays.
 * - 'streak_reminder': "log something today to keep your streak alive".
 */
export type LogReminderAction = 'scan_expenses' | 'streak_reminder';
export type LogReminderDestination = 'scan_expenses' | 'quick_expense';

export function isLogReminderAction(action: unknown): action is LogReminderAction {
    return action === 'scan_expenses' || action === 'streak_reminder';
}

/**
 * Where a logging-reminder tap lands. The screenshot scanner is Pro-gated, so
 * only someone known to have it goes there; everyone else lands on Quick
 * Expense instead of a lock screen. `canScan` is read at TAP time (a reminder
 * scheduled during a Pro promo still fires after it ends); null means the
 * entitlement read failed or was slow, and counts as no access.
 */
export function logReminderDestination(action: LogReminderAction, canScan: boolean | null): LogReminderDestination {
    return action === 'scan_expenses' && canScan === true ? 'scan_expenses' : 'quick_expense';
}

/** Restore after sign-in (sign-out clears OS schedules), without permission prompts. */
export async function restoreLoggingReminder(userId: string): Promise<void> {
    const value = await loadLoggingReminder(userId);
    if (!value?.enabled || !(await Notifications.getPermissionsAsync()).granted) return;
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    if (!scheduled.some(item => item.identifier === id(userId))) await saveLoggingReminder(userId, value);
}
