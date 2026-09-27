/**
 * The daily "what's in your account now?" reminder: one local notification per
 * user, repeating at a time they chose (or 20:30 by default from the sign-up
 * reminder step).
 *
 * Permission vocabulary comes from lib/notificationPermission.ts. iOS
 * provisional ("quiet") permission can deliver, so it counts as allowed here:
 * the reminder lands silently in Notification Centre without the app ever
 * showing a pop-up.
 *
 * Must NOT import lib/notificationService.ts (the service lazy-imports this
 * module), so the one-off check-in's identifier is a literal below.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Analytics } from './analytics';
import { translateUiString } from './i18n/translationStore';
import {
    canDeliver,
    getNotificationPermissionState,
    requestFullPermission,
    requestQuietPermission,
    syncNotificationStateToProfile,
    type NotificationPermissionState,
} from './notificationPermission';

export interface LoggingReminder {
    enabled: boolean;
    hour: number;
    minute: number;
    /** Who set it: the sign-up default, or the user in the reminder screen. */
    source?: 'default' | 'settings';
}

/**
 * Bump when the scheduled content changes. A scheduled reminder whose
 * `data.v` differs is rescheduled on the next restore, so existing users get
 * the new copy without touching their settings.
 */
export const REMINDER_CONTENT_VERSION = 3;
export const DEFAULT_REMINDER = { hour: 20, minute: 30 } as const;

/** lib/notificationService.ts ID.DAILY_CHECKIN, the one-off 8:30pm check-in. */
const DAILY_CHECKIN_ID = 'daily_checkin';

const key = (userId: string) => `logging-reminder:v1:${userId}`;
const id = (userId: string) => `daily-log:${userId}`;

export async function loadLoggingReminder(userId: string): Promise<LoggingReminder | null> {
    const raw = await AsyncStorage.getItem(key(userId));
    if (!raw) return null;
    try {
        const value = JSON.parse(raw);
        if (typeof value?.enabled !== 'boolean'
            || !Number.isInteger(value.hour) || value.hour < 0 || value.hour > 23
            || !Number.isInteger(value.minute) || value.minute < 0 || value.minute > 59) return null;
        const reminder: LoggingReminder = { enabled: value.enabled, hour: value.hour, minute: value.minute };
        if (value.source === 'default' || value.source === 'settings') reminder.source = value.source;
        return reminder;
    } catch { return null; }
}

/**
 * The reminder's words in the current app language. An OS-scheduled repeat
 * keeps the words it was scheduled with, so restore compares against this.
 */
function reminderWords(): { title: string; body: string } {
    return {
        // v3 (2026-09-27): the tap opens the balance check-in, so the words
        // ask for the balance, not a list of purchases.
        title: translateUiString('What’s in your account now?'),
        body: translateUiString('Update it in 5 seconds.'),
    };
}

async function persistReminder(
    userId: string,
    value: LoggingReminder,
    opts: { prompt: boolean; track: boolean },
): Promise<void> {
    if (!Number.isInteger(value.hour) || value.hour < 0 || value.hour > 23 || !Number.isInteger(value.minute) || value.minute < 0 || value.minute > 59) throw new Error('Choose a valid reminder time.');
    let state: NotificationPermissionState = await getNotificationPermissionState();
    if (value.enabled) {
        // Only a never-asked user sees the OS prompt. Quiet already delivers,
        // and denied can only be undone in Settings.
        if (!canDeliver(state) && opts.prompt && state === 'none') state = await requestFullPermission();
        if (!canDeliver(state)) throw new Error('Allow notifications in your device settings to receive reminders.');
        await Notifications.scheduleNotificationAsync({
            identifier: id(userId),
            content: {
                ...reminderWords(),
                sound: 'default',
                // Routed at tap time (scanner or quick add), so the action
                // stays the same across content versions.
                data: { action: 'scan_expenses', v: REMINDER_CONTENT_VERSION },
            },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: value.hour, minute: value.minute },
        });
        // One reminder per user: the daily one replaces the one-off check-in.
        await Notifications.cancelScheduledNotificationAsync(DAILY_CHECKIN_ID).catch(() => {});
    } else await Notifications.cancelScheduledNotificationAsync(id(userId));
    await AsyncStorage.setItem(key(userId), JSON.stringify(value));
    void syncNotificationStateToProfile(userId, { reminderMinutes: value.enabled ? value.hour * 60 + value.minute : null });
    if (opts.track) {
        try {
            Analytics.loggingReminderSet({ enabled: value.enabled, source: value.source ?? 'settings', state });
        } catch {
            // analytics must never fail a save
        }
    }
}

/**
 * Save (and schedule or cancel) the reminder. Enabling asks for permission
 * only when nothing has been asked yet and `opts.prompt` is not false. Throws
 * a user-facing message when the reminder cannot be delivered.
 */
export async function saveLoggingReminder(
    userId: string,
    value: LoggingReminder,
    opts?: { prompt?: boolean },
): Promise<void> {
    await persistReminder(userId, value, { prompt: opts?.prompt ?? true, track: true });
}

/**
 * Restore after sign-in (sign-out clears OS schedules) or after a content
 * change, without permission prompts. Only a stored, enabled reminder that
 * can deliver is touched; it is rescheduled when missing, on old content
 * (`data.v` other than REMINDER_CONTENT_VERSION), or when its words are in a
 * language the app no longer uses (Home calls this on focus, so a language
 * change reaches the reminder on the next visit to Home). A title or body the
 * OS does not return is not treated as a mismatch, so a platform that omits
 * them cannot reschedule on every focus.
 *
 * Departure from BUILD_SPEC §6 W4.1, which reschedules through
 * saveLoggingReminder (listed for the W11 runbook and user sign-off): a
 * restore does NOT send logging_reminder_set. It is not a user choice, and
 * Home calls this on every focus, so tracking it would log a
 * source:'settings' event for every reschedule after a sign-in or a content
 * bump. logging_reminder_set counts choices (the sign-up default and the
 * settings screen) only.
 */
export async function restoreLoggingReminder(userId: string): Promise<void> {
    const value = await loadLoggingReminder(userId);
    if (!value?.enabled || !canDeliver(await getNotificationPermissionState())) return;
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const item = scheduled.find(entry => entry.identifier === id(userId));
    const content = item?.content as { title?: unknown; body?: unknown; data?: unknown } | null | undefined;
    const data = content?.data as { v?: unknown } | null | undefined;
    const words = reminderWords();
    const staleWords = (typeof content?.title === 'string' && content.title !== words.title)
        || (typeof content?.body === 'string' && content.body !== words.body);
    if (!item || data?.v !== REMINDER_CONTENT_VERSION || staleWords) {
        await persistReminder(userId, value, { prompt: false, track: false });
    }
}

/**
 * Home focus. Past the first days: restore what is stored, and create nothing
 * (D4: an existing account keeps the one-off check-in). In the first days:
 * the sign-up default. The sign-up reminder step lives in local state after
 * the profile is already marked onboarded, so an app killed on that step (or
 * behind its "Allow notifications" dialog) reopens on Home with no reminder;
 * this sets it up there. `askQuiet` only asks iOS for provisional permission,
 * which shows no pop-up; Android is never asked. When the device can deliver,
 * the push token is registered too (lifecycle pushes need it). Never throws.
 */
export async function syncLoggingReminderOnHome(
    userId: string,
    opts: { inFirstDays: boolean },
): Promise<void> {
    try {
        let registerPush = false;
        if (opts.inFirstDays) {
            // Quiet permission can first arrive here (an app killed on the
            // sign-up reminder step, or onboarding on a binary's embedded
            // bundle), after AuthContext's sign-in registration found none. The
            // first-days push (d1_log) reads push_tokens, so register below.
            registerPush = canDeliver(await ensureDefaultLoggingReminder(userId, { askQuiet: true }));
        } else {
            await restoreLoggingReminder(userId);
        }
        // Re-send the stored time to the profile. A save made before migration
        // 20260923100100 existed failed without caching, and the foreground
        // sync never sends minutes, so without this the column stays empty.
        // The sync skips when its cache already holds the same values.
        const stored = await loadLoggingReminder(userId);
        if (stored) {
            void syncNotificationStateToProfile(userId, {
                reminderMinutes: stored.enabled ? stored.hour * 60 + stored.minute : null,
            });
        }
        if (registerPush) {
            // Required lazily: lib/notificationService lazy-imports this module.
            // Throttled per user, and it writes nothing for an anonymous or
            // other session.
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { refreshPushTokenIfGranted } = require('./notificationService') as typeof import('./notificationService');
            await refreshPushTokenIfGranted(userId);
        }
    } catch {
        // best-effort: the next focus tries again
    }
}

/**
 * The sign-up default. A stored choice (on or off) always wins and is only
 * restored. Otherwise, with `askQuiet`, request iOS provisional permission (no
 * pop-up); when the result can deliver, store and schedule 20:30.
 * Never shows the full OS prompt and never throws; returns the resulting
 * permission state ('none' on any error).
 */
export async function ensureDefaultLoggingReminder(
    userId: string,
    opts: { askQuiet: boolean },
): Promise<NotificationPermissionState> {
    try {
        if (await loadLoggingReminder(userId)) {
            await restoreLoggingReminder(userId);
            return await getNotificationPermissionState();
        }
        const state = opts.askQuiet ? await requestQuietPermission() : await getNotificationPermissionState();
        if (canDeliver(state)) {
            await saveLoggingReminder(userId, { enabled: true, ...DEFAULT_REMINDER, source: 'default' }, { prompt: false });
        }
        return state;
    } catch {
        return 'none';
    }
}
