/**
 * lib/loggingReminder.ts — the daily "What did you spend today?" reminder.
 *
 * Pins: quiet (iOS provisional) permission counts as allowed and never
 * prompts; the sign-up default writes 20:30 only when nothing is stored and
 * never overrides a stored choice; Android never prompts from the default;
 * old-content reminders are rescheduled; the one-off check-in is cancelled.
 *
 * Also pins lib/notificationService's push-token guard (W4 owns both): a token
 * is written only for a real session that is the user being registered.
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
    getExpoPushTokenAsync: jest.fn().mockResolvedValue({ data: 'ExponentPushToken[test]' }),
    SchedulableTriggerInputTypes: { DAILY: 'daily', DATE: 'date' },
}));
jest.mock('../lib/analytics', () => ({ Analytics: { loggingReminderSet: jest.fn() }, setPersonProps: jest.fn(), track: jest.fn() }));
// lib/notificationService's other imports, not under test here.
jest.mock('../lib/reviewPrompt', () => ({ shouldScheduleRatingPush: jest.fn(async () => false) }));
jest.mock('../lib/weeklyRecap', () => ({ computeWeeklyPushSummary: jest.fn(async () => null) }));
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
    syncLoggingReminderOnHome,
} from '../lib/loggingReminder';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import { syncNotificationStateToProfile } from '../lib/notificationPermission';
import { registerPushToken, refreshPushTokenIfGranted, resetPushRefreshThrottleForTests } from '../lib/notificationService';
import { supabase as mockedSupabase } from '../lib/supabase';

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
    setActiveTranslationLanguage('en');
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
                data: { action: 'scan_expenses', v: 2 },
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
            content: expect.objectContaining({ data: { action: 'scan_expenses', v: 2 } }),
        }));
        // A restore is not a user choice (deliberate: see restoreLoggingReminder).
        expect(Analytics.loggingReminderSet).not.toHaveBeenCalled();
    });

    it('leaves a current-content reminder alone', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 21, minute: 0 });
        scheduled.mockResolvedValue([{ identifier: 'daily-log:a', content: { data: { action: 'scan_expenses', v: 2 } } }]);
        await restoreLoggingReminder('a');
        expect(schedule).not.toHaveBeenCalled();
    });

    // The daily repeat keeps the words it was scheduled with; a language
    // change reaches it on the next Home focus (which calls restore).
    it('reschedules in the new language after the app language changes', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 21, minute: 0 });
        await restoreLoggingReminder('a');
        const english = schedule.mock.calls.at(-1)?.[0].content as { title: string; body: string };
        expect(english).toEqual(expect.objectContaining({ title: 'What did you spend today?', body: 'Log it in 10 seconds.' }));
        scheduled.mockResolvedValue([{ identifier: 'daily-log:a', content: { ...english, data: { action: 'scan_expenses', v: REMINDER_CONTENT_VERSION } } }]);
        schedule.mockClear();

        await restoreLoggingReminder('a');
        expect(schedule).not.toHaveBeenCalled();

        setActiveTranslationLanguage('es');
        await restoreLoggingReminder('a');
        expect(schedule).toHaveBeenCalledTimes(1);
        const spanish = schedule.mock.calls[0][0] as { identifier: string; trigger: unknown; content: { title: string; body: string; data: unknown } };
        expect(spanish.identifier).toBe('daily-log:a');
        expect(spanish.trigger).toEqual({ type: 'daily', hour: 21, minute: 0 });
        expect(spanish.content.body).toBe('Regístralo en 10 segundos.');
        expect(spanish.content.title).not.toBe('What did you spend today?');
        expect(spanish.content.data).toEqual({ action: 'scan_expenses', v: REMINDER_CONTENT_VERSION });
        expect(Analytics.loggingReminderSet).not.toHaveBeenCalled();

        scheduled.mockResolvedValue([{ identifier: 'daily-log:a', content: spanish.content }]);
        schedule.mockClear();
        await restoreLoggingReminder('a');
        expect(schedule).not.toHaveBeenCalled();
    });

    it('reschedules when only the title is in another language', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 21, minute: 0 });
        scheduled.mockResolvedValue([{ identifier: 'daily-log:a', content: { title: 'Was hast du heute ausgegeben?', body: 'Log it in 10 seconds.', data: { action: 'scan_expenses', v: REMINDER_CONTENT_VERSION } } }]);
        await restoreLoggingReminder('a');
        expect(schedule).toHaveBeenCalledTimes(1);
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

describe('syncLoggingReminderOnHome', () => {
    it('first days, killed on the sign-up reminder step: Home sets up the quiet 20:30 default', async () => {
        getPerms.mockResolvedValue(NONE);
        requestPerms.mockImplementationOnce(async () => {
            getPerms.mockResolvedValue(QUIET);
            return QUIET;
        });
        await syncLoggingReminderOnHome('a', { inFirstDays: true });
        // Provisional only: no pop-up on Home.
        expect(requestPerms).toHaveBeenCalledTimes(1);
        expect(requestPerms).toHaveBeenCalledWith({ ios: { allowAlert: true, allowBadge: true, allowSound: true, allowProvisional: true } });
        expect(await loadLoggingReminder('a')).toEqual({ enabled: true, hour: 20, minute: 30, source: 'default' });
    });

    it('first days: quiet permission granted on Home registers the push token (d1_log needs it)', async () => {
        resetPushRefreshThrottleForTests();
        const supabase = mockedSupabase as unknown as { auth: { getSession: jest.Mock }; from: jest.Mock };
        const upsert = jest.fn().mockResolvedValue({ error: null });
        supabase.from.mockReturnValue({ upsert });
        supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'a', is_anonymous: false } } } });
        getPerms.mockResolvedValue(NONE);
        requestPerms.mockImplementationOnce(async () => {
            getPerms.mockResolvedValue(QUIET);
            return QUIET;
        });
        await syncLoggingReminderOnHome('a', { inFirstDays: true });
        expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'a', token: 'ExponentPushToken[test]' }), { onConflict: 'user_id,token' });
    });

    it('first days with no deliverable permission: registers no push token', async () => {
        resetPushRefreshThrottleForTests();
        const supabase = mockedSupabase as unknown as { auth: { getSession: jest.Mock }; from: jest.Mock };
        supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'a', is_anonymous: false } } } });
        getPerms.mockResolvedValue(NONE);
        requestPerms.mockResolvedValueOnce(NONE);
        await syncLoggingReminderOnHome('a', { inFirstDays: true });
        expect(Notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
    });

    it('first days with a stored choice: keeps it (including off)', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: false, hour: 20, minute: 30 });
        getPerms.mockResolvedValue(QUIET);
        await syncLoggingReminderOnHome('a', { inFirstDays: true });
        expect(schedule).not.toHaveBeenCalled();
        expect(requestPerms).not.toHaveBeenCalled();
        expect((await loadLoggingReminder('a'))?.enabled).toBe(false);
    });

    it('past the first days: restores only, never creates a reminder or asks (D4)', async () => {
        getPerms.mockResolvedValue(NONE);
        await syncLoggingReminderOnHome('a', { inFirstDays: false });
        expect(requestPerms).not.toHaveBeenCalled();
        expect(schedule).not.toHaveBeenCalled();
        expect(await loadLoggingReminder('a')).toBeNull();
    });

    it('never throws', async () => {
        const AsyncStorage = require('@react-native-async-storage/async-storage').default;
        (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('disk'));
        await expect(syncLoggingReminderOnHome('a', { inFirstDays: false })).resolves.toBeUndefined();
    });

    it('re-sends the stored time to the profile (a save before migration 100100 never reached it)', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 20, minute: 30 });
        getPerms.mockResolvedValue(QUIET);
        await syncLoggingReminderOnHome('a', { inFirstDays: false });
        expect(syncNotificationStateToProfile).toHaveBeenCalledWith('a', { reminderMinutes: 20 * 60 + 30 });

        (syncNotificationStateToProfile as jest.Mock).mockClear();
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: false, hour: 20, minute: 30 });
        await syncLoggingReminderOnHome('a', { inFirstDays: false });
        expect(syncNotificationStateToProfile).toHaveBeenCalledWith('a', { reminderMinutes: null });
    });

    it('sends no minutes when nothing is stored', async () => {
        getPerms.mockResolvedValue(NONE);
        await syncLoggingReminderOnHome('a', { inFirstDays: false });
        expect(syncNotificationStateToProfile).not.toHaveBeenCalled();
    });
});

describe('Home wires the first-days reminder (static)', () => {
    it('calls syncLoggingReminderOnHome with inFirstDays on focus', () => {
        const fs = require('fs') as typeof import('fs');
        const path = require('path') as typeof import('path');
        const home = fs.readFileSync(path.join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8');
        expect(home).toContain('void syncLoggingReminderOnHome(user.id, { inFirstDays });');
        expect(home).not.toMatch(/restoreLoggingReminder\(/);
    });
});

describe('registerPushToken (lib/notificationService)', () => {
    const supabase = mockedSupabase as unknown as { auth: { getSession: jest.Mock }; from: jest.Mock };
    const upsert = jest.fn();
    const session = (user: { id: string; is_anonymous?: boolean } | null) =>
        ({ data: { session: user ? { user } : null } });

    beforeEach(() => {
        resetPushRefreshThrottleForTests();
        upsert.mockResolvedValue({ error: null });
        supabase.from.mockReturnValue({ upsert });
        getPerms.mockResolvedValue(QUIET);
    });

    it('registers for the signed-in real account under quiet permission', async () => {
        supabase.auth.getSession.mockResolvedValue(session({ id: 'a', is_anonymous: false }));
        await expect(registerPushToken('a')).resolves.toBe(true);
        expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'a', token: 'ExponentPushToken[test]' }), { onConflict: 'user_id,token' });
    });

    it.each([
        ['there is no session', null],
        ['the session is anonymous', { id: 'a', is_anonymous: true }],
        ['the session belongs to another user', { id: 'b', is_anonymous: false }],
    ] as const)('writes nothing when %s', async (_label, user) => {
        supabase.auth.getSession.mockResolvedValue(session(user));
        await expect(registerPushToken('a')).resolves.toBe(false);
        await refreshPushTokenIfGranted('a');
        expect(Notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
        expect(upsert).not.toHaveBeenCalled();
    });

    it('writes nothing when the device cannot deliver', async () => {
        supabase.auth.getSession.mockResolvedValue(session({ id: 'a', is_anonymous: false }));
        getPerms.mockResolvedValue(DENIED);
        await expect(registerPushToken('a')).resolves.toBe(false);
        expect(upsert).not.toHaveBeenCalled();
    });
});
// origin/main 84655513 + bffff914 ("reminders never land free users on the Pro
// scanner"; "free users' reminder copy matches where the tap lands") and the UK
// activation log-entry target solve the same problem; the merge keeps one
// implementation: the tap goes to lib/logEntryTarget (scanner only for Pro or
// a free scan left, otherwise quick add; pinned by logEntryTarget.test.ts and
// notificationTap.test.ts), and the copy promises only what BOTH destinations
// deliver, so it never has to be rewritten when the plan changes.
describe('the reminder promises only what every tap delivers', () => {
    const scheduledContent = () => schedule.mock.calls.at(-1)?.[0].content as { title: string; body: string; data: unknown };

    it('never promises a scan or a screenshot', async () => {
        await saveLoggingReminder('a', { enabled: true, hour: 21, minute: 0 });
        const content = scheduledContent();
        expect(`${content.title} ${content.body}`).not.toMatch(/screenshot|scan|snap/i);
        expect(content.data).toEqual({ action: 'scan_expenses', v: REMINDER_CONTENT_VERSION });
    });

    it('never reads the plan to pick its words', async () => {
        jest.isolateModules(() => {
            const src = require('fs').readFileSync(require('path').join(__dirname, '../lib/loggingReminder.ts'), 'utf8') as string;
            expect(src).not.toMatch(/isProUser|\.\/subscription/);
        });
    });
});
