/**
 * lib/loggingReminder.ts — the daily "What did you spend today?" reminder.
 *
 * Pins: quiet (iOS provisional) permission counts as allowed and never
 * prompts; the sign-up default writes 20:30 only when nothing is stored and
 * never overrides a stored choice; Android never prompts from the default;
 * old-content reminders are rescheduled; the one-off check-in is cancelled.
 */
const storage: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: jest.fn(async (key: string) => storage[key] ?? null), setItem: jest.fn(async (key: string, value: string) => { storage[key] = value; }) } }));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('expo-notifications', () => ({
    getPermissionsAsync: jest.fn(),
    requestPermissionsAsync: jest.fn(),
    scheduleNotificationAsync: jest.fn().mockResolvedValue('scheduled'),
    cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
    getAllScheduledNotificationsAsync: jest.fn().mockResolvedValue([]),
    SchedulableTriggerInputTypes: { DAILY: 'daily' },
}));
jest.mock('../lib/analytics', () => ({ Analytics: { loggingReminderSet: jest.fn() }, setPersonProps: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: jest.fn() }, from: jest.fn() } }));
jest.mock('../lib/notificationPermission', () => ({
    ...jest.requireActual('../lib/notificationPermission'),
    syncNotificationStateToProfile: jest.fn(async () => undefined),
}));

import * as Notifications from 'expo-notifications';
import { Analytics } from '../lib/analytics';
import {
    DEFAULT_REMINDER,
    REMINDER_CONTENT_VERSION,
    ensureDefaultLoggingReminder,
    loadLoggingReminder,
    restoreLoggingReminder,
    saveLoggingReminder,
} from '../lib/loggingReminder';
import { syncNotificationStateToProfile } from '../lib/notificationPermission';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';

const platform = (require('react-native') as { Platform: { OS: string } }).Platform;
const getPerms = Notifications.getPermissionsAsync as jest.Mock;
const requestPerms = Notifications.requestPermissionsAsync as jest.Mock;
const schedule = Notifications.scheduleNotificationAsync as jest.Mock;
const cancel = Notifications.cancelScheduledNotificationAsync as jest.Mock;
const scheduled = Notifications.getAllScheduledNotificationsAsync as jest.Mock;

const FULL = { status: 'granted', granted: true, ios: { status: 2 } };
const QUIET = { status: 'undetermined', granted: false, ios: { status: 3 } };
const NONE = { status: 'undetermined', granted: false, ios: { status: 0 } };
const DENIED = { status: 'denied', granted: false, ios: { status: 1 } };

beforeEach(() => {
    jest.clearAllMocks();
    for (const key of Object.keys(storage)) delete storage[key];
    platform.OS = 'ios';
    getPerms.mockResolvedValue(FULL);
    requestPerms.mockResolvedValue(DENIED);
    scheduled.mockResolvedValue([]);
});

describe('saveLoggingReminder', () => {
    it('schedules the chosen local time every day with versioned content', async () => {
        await saveLoggingReminder('a', { enabled: true, hour: 21, minute: 15 });
        expect(schedule).toHaveBeenCalledWith(expect.objectContaining({
            identifier: 'daily-log:a',
            trigger: { type: 'daily', hour: 21, minute: 15 },
            content: expect.objectContaining({
                title: 'What did you spend today?',
                body: 'Log it in 10 seconds.',
                data: { action: 'scan_expenses', v: 2, lang: 'en' },
            }),
        }));
        expect(REMINDER_CONTENT_VERSION).toBe(2);
        expect(await loadLoggingReminder('a')).toEqual({ enabled: true, hour: 21, minute: 15 });
        expect(await loadLoggingReminder('b')).toBeNull();
    });

    it('cancels the one-off daily check-in when the daily reminder is enabled', async () => {
        await saveLoggingReminder('a', { enabled: true, hour: 20, minute: 30 });
        expect(cancel).toHaveBeenCalledWith('daily_checkin');
    });

    it('schedules under quiet (provisional) permission without asking for more', async () => {
        getPerms.mockResolvedValue(QUIET);
        await saveLoggingReminder('a', { enabled: true, hour: 20, minute: 30 });
        expect(requestPerms).not.toHaveBeenCalled();
        expect(schedule).toHaveBeenCalledTimes(1);
    });

    it('asks once when nothing has been asked yet, and saves when allowed', async () => {
        getPerms.mockResolvedValue(NONE);
        requestPerms.mockResolvedValueOnce(FULL);
        await saveLoggingReminder('a', { enabled: true, hour: 20, minute: 30 });
        expect(requestPerms).toHaveBeenCalledTimes(1);
        expect(schedule).toHaveBeenCalledTimes(1);
    });

    it('never prompts when prompt is false', async () => {
        getPerms.mockResolvedValue(NONE);
        await expect(saveLoggingReminder('a', { enabled: true, hour: 20, minute: 30 }, { prompt: false })).rejects.toThrow('Allow notifications');
        expect(requestPerms).not.toHaveBeenCalled();
    });

    it('does not pretend the reminder was saved if permission is denied, and never re-prompts', async () => {
        getPerms.mockResolvedValue(DENIED);
        await expect(saveLoggingReminder('a', { enabled: true, hour: 20, minute: 30 })).rejects.toThrow('Allow notifications');
        expect(requestPerms).not.toHaveBeenCalled();
        expect(await loadLoggingReminder('a')).toBeNull();
        expect(schedule).not.toHaveBeenCalled();
    });

    it('disabling persists the choice and cancels only this user reminder', async () => {
        await saveLoggingReminder('a', { enabled: false, hour: 21, minute: 15 });
        expect(cancel).toHaveBeenCalledWith('daily-log:a');
        expect(cancel).not.toHaveBeenCalledWith('daily_checkin');
        expect((await loadLoggingReminder('a'))?.enabled).toBe(false);
    });

    it('mirrors the reminder time to the profile and tracks the choice', async () => {
        await saveLoggingReminder('a', { enabled: true, hour: 20, minute: 30, source: 'settings' });
        expect(syncNotificationStateToProfile).toHaveBeenCalledWith('a', { reminderMinutes: 1230 });
        expect(Analytics.loggingReminderSet).toHaveBeenCalledWith({ enabled: true, source: 'settings', state: 'full' });

        await saveLoggingReminder('a', { enabled: false, hour: 20, minute: 30 });
        expect(syncNotificationStateToProfile).toHaveBeenLastCalledWith('a', { reminderMinutes: null });
        expect(Analytics.loggingReminderSet).toHaveBeenLastCalledWith({ enabled: false, source: 'settings', state: 'full' });
    });

    it('rejects invalid times', async () => {
        await expect(saveLoggingReminder('a', { enabled: true, hour: 24, minute: 0 })).rejects.toThrow('valid reminder time');
    });
});

describe('restoreLoggingReminder', () => {
    it('restores an opted-in reminder after sign-in without asking permission again', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 20, minute: 30 });
        await restoreLoggingReminder('a');
        expect(requestPerms).not.toHaveBeenCalled();
        expect(schedule).toHaveBeenCalledTimes(1);
        // A restore is not a user choice.
        expect(Analytics.loggingReminderSet).not.toHaveBeenCalled();
    });

    it('reschedules an old-content reminder (no version) with the new content', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 21, minute: 0 });
        scheduled.mockResolvedValue([{ identifier: 'daily-log:a', content: { data: { action: 'scan_expenses' } } }]);
        await restoreLoggingReminder('a');
        expect(schedule).toHaveBeenCalledWith(expect.objectContaining({
            identifier: 'daily-log:a',
            trigger: { type: 'daily', hour: 21, minute: 0 },
            content: expect.objectContaining({ data: { action: 'scan_expenses', v: 2, lang: 'en' } }),
        }));
        // A restore is not a user choice (deliberate: see restoreLoggingReminder).
        expect(Analytics.loggingReminderSet).not.toHaveBeenCalled();
    });

    it('leaves a current-content reminder in the active language alone', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 21, minute: 0 });
        scheduled.mockResolvedValue([{ identifier: 'daily-log:a', content: { data: { action: 'scan_expenses', v: 2, lang: 'en' } } }]);
        await restoreLoggingReminder('a');
        expect(schedule).not.toHaveBeenCalled();
    });

    it('reschedules a current-version reminder scheduled in another language', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 21, minute: 0 });
        scheduled.mockResolvedValue([{ identifier: 'daily-log:a', content: { data: { action: 'scan_expenses', v: 2, lang: 'de' } } }]);
        await restoreLoggingReminder('a');
        expect(schedule).toHaveBeenCalledWith(expect.objectContaining({
            identifier: 'daily-log:a',
            trigger: { type: 'daily', hour: 21, minute: 0 },
            content: expect.objectContaining({ data: { action: 'scan_expenses', v: 2, lang: 'en' } }),
        }));
        expect(requestPerms).not.toHaveBeenCalled();
    });

    it('after the app language changes, reschedules in the new language', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 21, minute: 0 });
        scheduled.mockResolvedValue([{ identifier: 'daily-log:a', content: { data: { action: 'scan_expenses', v: 2, lang: 'en' } } }]);
        setActiveTranslationLanguage('de');
        try {
            await restoreLoggingReminder('a');
        } finally {
            setActiveTranslationLanguage('en');
        }
        expect(schedule).toHaveBeenCalledTimes(1);
        expect(schedule.mock.calls[0][0].content.data).toEqual({ action: 'scan_expenses', v: 2, lang: 'de' });
    });

    it('does nothing when the reminder cannot be delivered', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 21, minute: 0 });
        getPerms.mockResolvedValue(DENIED);
        await restoreLoggingReminder('a');
        expect(schedule).not.toHaveBeenCalled();
        expect(requestPerms).not.toHaveBeenCalled();
    });
});

describe('ensureDefaultLoggingReminder', () => {
    it('a provisional grant schedules 20:30 without the full prompt', async () => {
        getPerms.mockResolvedValue(NONE);
        // Like the OS: once provisional is granted, later reads report it.
        requestPerms.mockImplementationOnce(async () => {
            getPerms.mockResolvedValue(QUIET);
            return QUIET;
        });
        const state = await ensureDefaultLoggingReminder('a', { askQuiet: true });
        expect(state).toBe('quiet');
        // The only ask is the provisional one, which shows no pop-up.
        expect(requestPerms).toHaveBeenCalledTimes(1);
        expect(requestPerms).toHaveBeenCalledWith({ ios: { allowAlert: true, allowBadge: true, allowSound: true, allowProvisional: true } });
        expect(schedule).toHaveBeenCalledWith(expect.objectContaining({
            identifier: 'daily-log:a',
            trigger: { type: 'daily', hour: DEFAULT_REMINDER.hour, minute: DEFAULT_REMINDER.minute },
        }));
        expect(await loadLoggingReminder('a')).toEqual({ enabled: true, hour: 20, minute: 30, source: 'default' });
        expect(Analytics.loggingReminderSet).toHaveBeenCalledWith({ enabled: true, source: 'default', state: 'quiet' });
    });

    it('under quiet permission already held, schedules without requestPermissionsAsync', async () => {
        getPerms.mockResolvedValue(QUIET);
        expect(await ensureDefaultLoggingReminder('a', { askQuiet: true })).toBe('quiet');
        expect(requestPerms).not.toHaveBeenCalled();
        expect(schedule).toHaveBeenCalledTimes(1);
    });

    it('writes 20:30 only when nothing is stored', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 7, minute: 45 });
        await ensureDefaultLoggingReminder('a', { askQuiet: true });
        expect(await loadLoggingReminder('a')).toEqual({ enabled: true, hour: 7, minute: 45 });
        expect(schedule).toHaveBeenCalledWith(expect.objectContaining({ trigger: { type: 'daily', hour: 7, minute: 45 } }));
    });

    it('never overrides a stored enabled:false', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: false, hour: 20, minute: 30 });
        getPerms.mockResolvedValue(QUIET);
        expect(await ensureDefaultLoggingReminder('a', { askQuiet: true })).toBe('quiet');
        expect(schedule).not.toHaveBeenCalled();
        expect(requestPerms).not.toHaveBeenCalled();
        expect((await loadLoggingReminder('a'))?.enabled).toBe(false);
    });

    it('Android never prompts: the state stays none and nothing is scheduled', async () => {
        platform.OS = 'android';
        getPerms.mockResolvedValue({ status: 'undetermined', granted: false });
        expect(await ensureDefaultLoggingReminder('a', { askQuiet: true })).toBe('none');
        expect(requestPerms).not.toHaveBeenCalled();
        expect(schedule).not.toHaveBeenCalled();
        expect(await loadLoggingReminder('a')).toBeNull();
    });

    it('without askQuiet, reads the state and never asks', async () => {
        getPerms.mockResolvedValue(NONE);
        expect(await ensureDefaultLoggingReminder('a', { askQuiet: false })).toBe('none');
        expect(requestPerms).not.toHaveBeenCalled();
        expect(schedule).not.toHaveBeenCalled();
    });

    it('never throws: a storage failure returns none', async () => {
        const AsyncStorage = require('@react-native-async-storage/async-storage').default;
        (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('disk'));
        await expect(ensureDefaultLoggingReminder('a', { askQuiet: true })).resolves.toBe('none');
    });
});
