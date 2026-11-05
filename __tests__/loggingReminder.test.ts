/**
 * lib/loggingReminder.ts — the daily "What’s in your account now?" reminder.
 *
 * Pins: quiet (iOS provisional) permission counts as allowed and never
 * prompts; the sign-up default writes 20:30 only when nothing is stored and
 * never overrides a stored choice; Android never prompts from the default;
 * old-content reminders are rescheduled; the one-off check-in is cancelled.
 *
 * The reminder is a rolling window of one-off notifications, one per local
 * day (`daily-log:<uid>:<YYYY-MM-DD>`), so a day with a balance check-in gets
 * none: one reminder per person per day, cancelled on save. The old repeating
 * `daily-log:<uid>` is migrated away on the first restore.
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
// The logging habit pilot is off here: this file pins the pre-pilot behaviour
// (balance-check-in copy, data.v 3, always daily). __tests__/loggingReminderCatchUp.test.ts covers it on.
jest.mock('../lib/featureFlags', () => ({ isLoggingCatchUpEnabled: jest.fn(() => false) }));
// The newest balance check-in (server row or this device's record).
const mockLastCheckIn = { value: null as string | null };
jest.mock('../lib/balanceCheckIn', () => ({
    ...jest.requireActual('../lib/balanceCheckIn'),
    fetchLastCheckInAt: jest.fn(async () => mockLastCheckIn.value),
}));

import * as Notifications from 'expo-notifications';
import { Analytics } from '../lib/analytics';
import { fetchLastCheckInAt } from '../lib/balanceCheckIn';
import {
    DEFAULT_REMINDER,
    REMINDER_CONTENT_VERSION,
    REMINDER_TOP_UP_BELOW,
    REMINDER_WINDOW_DAYS,
    cancelTodaysLoggingReminder,
    enableReminderFromPrompt,
    ensureDefaultLoggingReminder,
    loadLoggingReminder,
    reminderSlots,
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
const lastCheckIn = fetchLastCheckInAt as jest.Mock;

const FULL = { status: 'granted', granted: true, ios: { status: 2 } };
const QUIET = { status: 'undetermined', granted: false, ios: { status: 3 } };
const NONE = { status: 'undetermined', granted: false, ios: { status: 0 } };
const DENIED = { status: 'denied', granted: false, ios: { status: 1 } };

// Monday 28 September 2026, noon, device-local. Only Date is faked.
const NOW = new Date(2026, 8, 28, 12, 0);
const TODAY = '2026-09-28';
/** Local day key `offset` days from NOW. */
const day = (offset: number) => {
    const d = new Date(2026, 8, 28 + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const CURRENT = { title: 'What’s in your account now?', body: 'Update it in 5 seconds.', data: { action: 'scan_expenses', v: REMINDER_CONTENT_VERSION } };
/** What the OS would return for this user's slots on the given day offsets. */
const slots = (userId: string, offsets: number[], content: object = CURRENT) =>
    offsets.map(offset => ({ identifier: `daily-log:${userId}:${day(offset)}`, content }));
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
type ScheduleRequest = { identifier: string; content: { title: string; body: string; data: unknown }; trigger: { type: string; date?: Date; hour?: number; minute?: number } };
const requests = () => schedule.mock.calls.map(call => call[0] as ScheduleRequest);

beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({
        now: NOW,
        doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'queueMicrotask', 'hrtime', 'performance'],
    });
    for (const key of Object.keys(storage)) delete storage[key];
    platform.OS = 'ios';
    getPerms.mockResolvedValue(FULL);
    requestPerms.mockResolvedValue(DENIED);
    scheduled.mockResolvedValue([]);
    mockLastCheckIn.value = null;
    setActiveTranslationLanguage('en');
});
afterEach(() => jest.useRealTimers());

describe('saveLoggingReminder', () => {
    it('schedules the next 14 local days as one-off reminders with versioned content', async () => {
        await saveLoggingReminder('a', { enabled: true, hour: 21, minute: 15 });
        const made = requests();
        expect(REMINDER_WINDOW_DAYS).toBe(14);
        expect(made).toHaveLength(REMINDER_WINDOW_DAYS);
        expect(made.map(r => r.identifier)).toEqual(range(0, 13).map(offset => `daily-log:a:${day(offset)}`));
        expect(made[0].trigger).toEqual({ type: 'date', date: new Date(2026, 8, 28, 21, 15) });
        expect(made[13].trigger).toEqual({ type: 'date', date: new Date(2026, 9, 11, 21, 15) });
        for (const r of made) {
            // Never the old repeating trigger, which cannot skip a day.
            expect(r.trigger.type).toBe('date');
            expect(r.content).toEqual(expect.objectContaining({
                title: 'What’s in your account now?',
                body: 'Update it in 5 seconds.',
                data: { action: 'scan_expenses', v: 3 },
            }));
        }
        expect(REMINDER_CONTENT_VERSION).toBe(3);
        expect(await loadLoggingReminder('a')).toEqual({ enabled: true, hour: 21, minute: 15 });
        expect(await loadLoggingReminder('b')).toBeNull();
    });

    it('skips today when the user already checked in today', async () => {
        mockLastCheckIn.value = new Date(2026, 8, 28, 9, 30).toISOString();
        await saveLoggingReminder('a', { enabled: true, hour: 21, minute: 15 });
        expect(lastCheckIn).toHaveBeenCalledWith('a');
        const ids = requests().map(r => r.identifier);
        expect(ids).toHaveLength(REMINDER_WINDOW_DAYS - 1);
        expect(ids).not.toContain(`daily-log:a:${TODAY}`);
        expect(ids[0]).toBe(`daily-log:a:${day(1)}`);
    });

    it('a check-in yesterday does not skip today', async () => {
        mockLastCheckIn.value = new Date(2026, 8, 27, 21, 0).toISOString();
        await saveLoggingReminder('a', { enabled: true, hour: 21, minute: 15 });
        expect(requests()[0].identifier).toBe(`daily-log:a:${TODAY}`);
        expect(requests()).toHaveLength(REMINDER_WINDOW_DAYS);
    });

    it('skips today when today’s time has already passed', async () => {
        await saveLoggingReminder('a', { enabled: true, hour: 11, minute: 59 });
        const made = requests();
        expect(made).toHaveLength(REMINDER_WINDOW_DAYS - 1);
        expect(made[0]).toEqual(expect.objectContaining({
            identifier: `daily-log:a:${day(1)}`,
            trigger: { type: 'date', date: new Date(2026, 8, 29, 11, 59) },
        }));
    });

    it('replaces what was there: the legacy DAILY repeat and old slots are cancelled before the window is scheduled', async () => {
        scheduled.mockResolvedValue([
            { identifier: 'daily-log:a', content: CURRENT },
            ...slots('a', [0, 1, 2]),
            ...slots('b', [0, 1]),
            { identifier: 'daily_checkin', content: {} },
        ]);
        await saveLoggingReminder('a', { enabled: true, hour: 21, minute: 15 });
        const cancelled = cancel.mock.calls.map(call => call[0]);
        expect(cancelled).toEqual(expect.arrayContaining(['daily-log:a', ...slots('a', [0, 1, 2]).map(s => s.identifier)]));
        expect(cancelled).not.toContain(`daily-log:b:${TODAY}`);
        const firstSchedule = Math.min(...schedule.mock.invocationCallOrder);
        const legacyCancel = cancel.mock.invocationCallOrder[cancelled.indexOf('daily-log:a')];
        expect(legacyCancel).toBeLessThan(firstSchedule);
        expect(requests()).toHaveLength(REMINDER_WINDOW_DAYS);
    });

    it('cancels the one-off daily check-in when the daily reminder is enabled', async () => {
        await saveLoggingReminder('a', { enabled: true, hour: 20, minute: 30 });
        expect(cancel).toHaveBeenCalledWith('daily_checkin');
    });

    it('schedules under quiet (provisional) permission without asking for more', async () => {
        getPerms.mockResolvedValue(QUIET);
        await saveLoggingReminder('a', { enabled: true, hour: 20, minute: 30 });
        expect(requestPerms).not.toHaveBeenCalled();
        expect(schedule).toHaveBeenCalledTimes(REMINDER_WINDOW_DAYS);
    });

    it('asks once when nothing has been asked yet, and saves when allowed', async () => {
        getPerms.mockResolvedValue(NONE);
        requestPerms.mockResolvedValueOnce(FULL);
        await saveLoggingReminder('a', { enabled: true, hour: 20, minute: 30 });
        expect(requestPerms).toHaveBeenCalledTimes(1);
        expect(schedule).toHaveBeenCalledTimes(REMINDER_WINDOW_DAYS);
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

    it('disabling persists the choice and cancels every one of this user’s reminders, and nobody else’s', async () => {
        scheduled.mockResolvedValue([
            { identifier: 'daily-log:a', content: CURRENT },
            ...slots('a', range(0, 13)),
            ...slots('b', [0, 1]),
            // An id that merely starts with this user's id is someone else's.
            { identifier: `daily-log:ab:${TODAY}`, content: CURRENT },
        ]);
        await saveLoggingReminder('a', { enabled: false, hour: 21, minute: 15 });
        const cancelled = cancel.mock.calls.map(call => call[0]);
        expect(cancelled.sort()).toEqual(['daily-log:a', ...slots('a', range(0, 13)).map(s => s.identifier)].sort());
        expect(cancelled).not.toContain('daily_checkin');
        expect(schedule).not.toHaveBeenCalled();
        expect((await loadLoggingReminder('a'))?.enabled).toBe(false);
    });

    it('disabling still cancels the legacy repeat when the OS list cannot be read', async () => {
        scheduled.mockRejectedValue(new Error('native'));
        await saveLoggingReminder('a', { enabled: false, hour: 21, minute: 15 });
        expect(cancel).toHaveBeenCalledWith('daily-log:a');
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

describe('reminderSlots (pure)', () => {
    it('keeps the chosen local time on every day, across a clock change and a month end', () => {
        // UK clocks go back on Sunday 25 October 2026; the window spans it.
        const now = new Date(2026, 9, 20, 8, 0);
        const made = reminderSlots({ hour: 20, minute: 30 }, now, false);
        expect(made).toHaveLength(REMINDER_WINDOW_DAYS);
        for (const [i, slot] of made.entries()) {
            expect(slot.date.getHours()).toBe(20);
            expect(slot.date.getMinutes()).toBe(30);
            const expected = new Date(2026, 9, 20 + i);
            expect(slot.date.getDate()).toBe(expected.getDate());
            expect(slot.dayKey).toBe(`${expected.getFullYear()}-${String(expected.getMonth() + 1).padStart(2, '0')}-${String(expected.getDate()).padStart(2, '0')}`);
        }
        expect(made.at(-1)?.dayKey).toBe('2026-11-02');
    });

    it('leaves today out when checked in, or when its time is exactly now', () => {
        expect(reminderSlots({ hour: 20, minute: 30 }, NOW, true)[0].dayKey).toBe(day(1));
        expect(reminderSlots({ hour: 12, minute: 0 }, NOW, false)[0].dayKey).toBe(day(1));
        expect(reminderSlots({ hour: 12, minute: 1 }, NOW, false)[0].dayKey).toBe(TODAY);
    });
});

describe('cancelTodaysLoggingReminder', () => {
    it('cancels only today’s slot for this user', async () => {
        await cancelTodaysLoggingReminder('a');
        expect(cancel.mock.calls).toEqual([[`daily-log:a:${TODAY}`]]);
    });

    it('uses the time the sheet showed over the stored one', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: false, hour: 7, minute: 15 });
        await expect(enableReminderFromPrompt('a', { hour: 21, minute: 0 })).resolves.toBe(true);
        expect(await loadLoggingReminder('a')).toEqual({ enabled: true, hour: 21, minute: 0, source: 'settings' });
        expect(requests()[0].trigger).toEqual({ type: 'date', date: new Date(2026, 8, 28, 21, 0) });
    });

    it('when scheduling fails, still stores the preference so the next Home focus schedules it', async () => {
        schedule.mockRejectedValueOnce(new Error('OS refused'));
        await expect(enableReminderFromPrompt('a', { hour: 19, minute: 45 })).resolves.toBe(false);
        expect(await loadLoggingReminder('a')).toEqual({ enabled: true, hour: 19, minute: 45, source: 'settings' });
        expect(requestPerms).not.toHaveBeenCalled();
        schedule.mockClear();
        await restoreLoggingReminder('a');
        expect(requests()).toHaveLength(REMINDER_WINDOW_DAYS);
        expect(requests()[0].trigger).toEqual({ type: 'date', date: new Date(2026, 8, 28, 19, 45) });
    });

    it('never throws', async () => {
        cancel.mockRejectedValueOnce(new Error('not found'));
        await expect(cancelTodaysLoggingReminder('a')).resolves.toBeUndefined();
    });

    it('runs after a reschedule that is already under way, so today stays cancelled', async () => {
        // The reschedule reads "not checked in" before the save lands.
        let release: () => void = () => {};
        lastCheckIn.mockImplementationOnce(() => new Promise<null>(resolve => { release = () => resolve(null); }));
        const saving = saveLoggingReminder('a', { enabled: true, hour: 21, minute: 15 });
        await new Promise(resolve => setImmediate(resolve));
        const cancelling = cancelTodaysLoggingReminder('a');
        release();
        await Promise.all([saving, cancelling]);
        const todayId = `daily-log:a:${TODAY}`;
        const scheduledToday = schedule.mock.invocationCallOrder[requests().findIndex(r => r.identifier === todayId)];
        const cancelledToday = cancel.mock.invocationCallOrder[cancel.mock.calls.findIndex(call => call[0] === todayId)];
        expect(cancelledToday).toBeGreaterThan(scheduledToday);
    });
});

describe('restoreLoggingReminder', () => {
    it('restores an opted-in reminder after sign-in without asking permission again', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 20, minute: 30 });
        await restoreLoggingReminder('a');
        expect(requestPerms).not.toHaveBeenCalled();
        expect(schedule).toHaveBeenCalledTimes(REMINDER_WINDOW_DAYS);
        // A restore is not a user choice.
        expect(Analytics.loggingReminderSet).not.toHaveBeenCalled();
    });

    it('migrates the legacy DAILY repeat once: cancels it and schedules the dated window', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 21, minute: 0 });
        scheduled.mockResolvedValue([{ identifier: 'daily-log:a', content: CURRENT }]);
        await restoreLoggingReminder('a');
        expect(cancel).toHaveBeenCalledWith('daily-log:a');
        expect(requests().map(r => r.identifier)).toEqual(range(0, 13).map(offset => `daily-log:a:${day(offset)}`));
        expect(requests().every(r => r.trigger.type === 'date' && r.identifier !== 'daily-log:a')).toBe(true);
        // A restore is not a user choice (deliberate: see restoreLoggingReminder).
        expect(Analytics.loggingReminderSet).not.toHaveBeenCalled();

        // Once migrated, the next focus leaves it alone.
        scheduled.mockResolvedValue(slots('a', range(0, 13)));
        schedule.mockClear();
        cancel.mockClear();
        await restoreLoggingReminder('a');
        expect(schedule).not.toHaveBeenCalled();
        expect(cancel).not.toHaveBeenCalled();
    });

    it('reschedules an old-content window (no version) with the new content', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 21, minute: 0 });
        scheduled.mockResolvedValue(slots('a', range(0, 13), { data: { action: 'scan_expenses' } }));
        await restoreLoggingReminder('a');
        expect(schedule).toHaveBeenCalledWith(expect.objectContaining({
            identifier: `daily-log:a:${TODAY}`,
            trigger: { type: 'date', date: new Date(2026, 8, 28, 21, 0) },
            content: expect.objectContaining({ data: { action: 'scan_expenses', v: 3 } }),
        }));
        expect(Analytics.loggingReminderSet).not.toHaveBeenCalled();
    });

    it('leaves a current window alone, and reads no check-ins once today’s has gone', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 21, minute: 0 });
        scheduled.mockResolvedValue(slots('a', range(0, 13)));
        await restoreLoggingReminder('a');
        expect(schedule).not.toHaveBeenCalled();
        expect(cancel).not.toHaveBeenCalled();

        // Today's already delivered (or cancelled): nothing to ask the server.
        lastCheckIn.mockClear();
        scheduled.mockResolvedValue(slots('a', range(1, 13)));
        await restoreLoggingReminder('a');
        expect(lastCheckIn).not.toHaveBeenCalled();
        expect(schedule).not.toHaveBeenCalled();
    });

    it(`tops the window up when fewer than ${REMINDER_TOP_UP_BELOW} days are left`, async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 21, minute: 0 });
        scheduled.mockResolvedValue(slots('a', range(0, REMINDER_TOP_UP_BELOW - 1)));
        await restoreLoggingReminder('a');
        expect(schedule).not.toHaveBeenCalled();

        scheduled.mockResolvedValue(slots('a', range(0, REMINDER_TOP_UP_BELOW - 2)));
        await restoreLoggingReminder('a');
        expect(schedule).toHaveBeenCalledTimes(REMINDER_WINDOW_DAYS);
        expect(requests().at(-1)?.identifier).toBe(`daily-log:a:${day(13)}`);
    });

    it('another user’s window does not count towards this one', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 21, minute: 0 });
        scheduled.mockResolvedValue(slots('b', range(0, 13)));
        await restoreLoggingReminder('a');
        expect(schedule).toHaveBeenCalledTimes(REMINDER_WINDOW_DAYS);
        expect(requests().every(r => r.identifier.startsWith('daily-log:a:'))).toBe(true);
    });

    it('cancels only today’s reminder when the user checked in today somewhere else', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 21, minute: 0 });
        scheduled.mockResolvedValue(slots('a', range(0, 13)));
        mockLastCheckIn.value = new Date(2026, 8, 28, 8, 0).toISOString();
        await restoreLoggingReminder('a');
        expect(cancel.mock.calls).toEqual([[`daily-log:a:${TODAY}`]]);
        expect(schedule).not.toHaveBeenCalled();
    });

    // A scheduled notification keeps the words it was scheduled with; a
    // language change reaches it on the next Home focus (which calls restore).
    it('reschedules in the new language after the app language changes', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 21, minute: 0 });
        await restoreLoggingReminder('a');
        const english = requests().at(-1)?.content as { title: string; body: string };
        expect(english).toEqual(expect.objectContaining({ title: 'What’s in your account now?', body: 'Update it in 5 seconds.' }));
        scheduled.mockResolvedValue(requests().map(r => ({ identifier: r.identifier, content: r.content })));
        schedule.mockClear();

        await restoreLoggingReminder('a');
        expect(schedule).not.toHaveBeenCalled();

        setActiveTranslationLanguage('es');
        await restoreLoggingReminder('a');
        expect(schedule).toHaveBeenCalledTimes(REMINDER_WINDOW_DAYS);
        const spanish = requests()[0];
        expect(spanish.identifier).toBe(`daily-log:a:${TODAY}`);
        expect(spanish.trigger).toEqual({ type: 'date', date: new Date(2026, 8, 28, 21, 0) });
        expect(spanish.content.body).not.toBe('Update it in 5 seconds.');
        expect(spanish.content.body).toBeTruthy();
        expect(spanish.content.title).not.toBe('What’s in your account now?');
        expect(spanish.content.data).toEqual({ action: 'scan_expenses', v: REMINDER_CONTENT_VERSION });
        expect(Analytics.loggingReminderSet).not.toHaveBeenCalled();

        scheduled.mockResolvedValue(requests().map(r => ({ identifier: r.identifier, content: r.content })));
        schedule.mockClear();
        await restoreLoggingReminder('a');
        expect(schedule).not.toHaveBeenCalled();
    });

    it('reschedules when only the title is in another language', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 21, minute: 0 });
        scheduled.mockResolvedValue(slots('a', range(0, 13), { title: 'Was hast du heute ausgegeben?', body: 'Update it in 5 seconds.', data: { action: 'scan_expenses', v: REMINDER_CONTENT_VERSION } }));
        await restoreLoggingReminder('a');
        expect(schedule).toHaveBeenCalledTimes(REMINDER_WINDOW_DAYS);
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
            identifier: `daily-log:a:${TODAY}`,
            trigger: { type: 'date', date: new Date(2026, 8, 28, DEFAULT_REMINDER.hour, DEFAULT_REMINDER.minute) },
        }));
        expect(await loadLoggingReminder('a')).toEqual({ enabled: true, hour: 20, minute: 30, source: 'default' });
        expect(Analytics.loggingReminderSet).toHaveBeenCalledWith({ enabled: true, source: 'default', state: 'quiet' });
    });

    it('under quiet permission already held, schedules without requestPermissionsAsync', async () => {
        getPerms.mockResolvedValue(QUIET);
        expect(await ensureDefaultLoggingReminder('a', { askQuiet: true })).toBe('quiet');
        expect(requestPerms).not.toHaveBeenCalled();
        expect(schedule).toHaveBeenCalledTimes(REMINDER_WINDOW_DAYS);
    });

    it('writes 20:30 only when nothing is stored', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: true, hour: 7, minute: 45 });
        await ensureDefaultLoggingReminder('a', { askQuiet: true });
        expect(await loadLoggingReminder('a')).toEqual({ enabled: true, hour: 7, minute: 45 });
        // 07:45 today has passed at noon, so the window starts tomorrow.
        expect(schedule).toHaveBeenCalledWith(expect.objectContaining({ trigger: { type: 'date', date: new Date(2026, 8, 29, 7, 45) } }));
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
    it('calls syncLoggingReminderOnHome with inFirstDays on focus (never the quiet default for a vNext plan)', () => {
        const fs = require('fs') as typeof import('fs');
        const path = require('path') as typeof import('path');
        const home = fs.readFileSync(path.join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8');
        // A vNext plan asks for its reminder after the first money action instead
        // (lib/plan/firstUseReminder.ts); every other account keeps the default.
        expect(home).toContain("const vnextPlan = marker?.userId === userId && marker.flow === 'vnext';");
        expect(home).toContain('void syncLoggingReminderOnHome(userId, { inFirstDays: inFirstDays && !vnextPlan });');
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
// The tap opens the balance check-in for everyone (app/_layout.tsx
// openLogEntry, pinned by rootLayoutGuards.test.ts), so the copy asks for the
// balance and never promises a scan, and never depends on the plan.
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

// The pre-prompt's button says "Remind me at 8:30pm": once the device can
// deliver, that must be true for an account past its first days too.
describe('enableReminderFromPrompt', () => {
    it('with nothing stored and permission granted, turns the reminder on at 20:30', async () => {
        await expect(enableReminderFromPrompt('a')).resolves.toBe(true);
        expect(await loadLoggingReminder('a')).toEqual({ enabled: true, hour: 20, minute: 30, source: 'settings' });
        expect(requests()).toHaveLength(REMINDER_WINDOW_DAYS);
        expect(requests()[0].trigger).toEqual({ type: 'date', date: new Date(2026, 8, 28, 20, 30) });
        // The OS prompt was just answered: this never asks again.
        expect(requestPerms).not.toHaveBeenCalled();
    });

    it('keeps the stored time and switches a reminder that was stored off back on', async () => {
        storage['logging-reminder:v1:a'] = JSON.stringify({ enabled: false, hour: 7, minute: 15 });
        await expect(enableReminderFromPrompt('a')).resolves.toBe(true);
        expect(await loadLoggingReminder('a')).toEqual({ enabled: true, hour: 7, minute: 15, source: 'settings' });
        expect(requests()[0].trigger).toEqual({ type: 'date', date: new Date(2026, 8, 29, 7, 15) });
    });

    it('the start notice\'s default check-in is stored and reported with its own source, not as a choice', async () => {
        await expect(enableReminderFromPrompt('a', { hour: 20, minute: 30 }, { source: 'access_notice_default' })).resolves.toBe(true);
        expect(await loadLoggingReminder('a')).toEqual({ enabled: true, hour: 20, minute: 30, source: 'access_notice_default' });
        expect(Analytics.loggingReminderSet).toHaveBeenCalledTimes(1);
        expect(Analytics.loggingReminderSet).toHaveBeenCalledWith({ enabled: true, source: 'access_notice_default', state: 'full' });
        expect(Analytics.loggingReminderSet).not.toHaveBeenCalledWith(expect.objectContaining({ source: 'settings' }));
    });

    it('a time the person then picks is a choice again: settings', async () => {
        await enableReminderFromPrompt('a', { hour: 20, minute: 30 }, { source: 'access_notice_default' });
        await saveLoggingReminder('a', { enabled: true, hour: 8, minute: 0, source: 'settings' });
        expect(await loadLoggingReminder('a')).toEqual({ enabled: true, hour: 8, minute: 0, source: 'settings' });
        expect(Analytics.loggingReminderSet).toHaveBeenLastCalledWith({ enabled: true, source: 'settings', state: 'full' });
    });

    it('every other caller of enableReminderFromPrompt still reports settings', async () => {
        await enableReminderFromPrompt('a', { hour: 21, minute: 0 });
        expect(Analytics.loggingReminderSet).toHaveBeenCalledWith({ enabled: true, source: 'settings', state: 'full' });
    });

    it('saves nothing when the device cannot deliver', async () => {
        for (const state of [DENIED, NONE]) {
            getPerms.mockResolvedValue(state);
            await expect(enableReminderFromPrompt('a')).resolves.toBe(false);
        }
        expect(await loadLoggingReminder('a')).toBeNull();
        expect(schedule).not.toHaveBeenCalled();
        expect(requestPerms).not.toHaveBeenCalled();
    });

    it('stores the preference before scheduling, so an app killed mid-schedule loses nothing', async () => {
        // Each "process" gets its own module instances (the hung schedule's
        // queue is module state); both share the mocked AsyncStorage.
        const boot = () => {
            let mod!: typeof import('../lib/loggingReminder');
            let notifications!: typeof Notifications;
            let checkIns!: { fetchLastCheckInAt: jest.Mock };
            jest.isolateModules(() => {
                mod = require('../lib/loggingReminder');
                notifications = require('expo-notifications');
                checkIns = require('../lib/balanceCheckIn');
            });
            (notifications.getPermissionsAsync as jest.Mock).mockResolvedValue(FULL);
            return { mod, notifications, checkIns };
        };

        // Scheduling waits on a server read that never answers (the app is killed).
        const killed = boot();
        killed.checkIns.fetchLastCheckInAt.mockReturnValueOnce(new Promise(() => {}));
        void killed.mod.enableReminderFromPrompt('a', { hour: 18, minute: 5 });
        await new Promise(resolve => setImmediate(resolve));
        expect(killed.notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
        expect(await loadLoggingReminder('a')).toEqual({ enabled: true, hour: 18, minute: 5, source: 'settings' });

        // The next launch restores from what was stored.
        const relaunched = boot();
        await relaunched.mod.restoreLoggingReminder('a');
        const made = (relaunched.notifications.scheduleNotificationAsync as jest.Mock).mock.calls.map(call => call[0] as ScheduleRequest);
        expect(made).toHaveLength(REMINDER_WINDOW_DAYS);
        expect(made[0].trigger).toEqual({ type: 'date', date: new Date(2026, 8, 28, 18, 5) });
    });

    it('never throws', async () => {
        schedule.mockRejectedValueOnce(new Error('OS refused'));
        await expect(enableReminderFromPrompt('a')).resolves.toBe(false);
        getPerms.mockRejectedValueOnce(new Error('no permissions module'));
        await expect(enableReminderFromPrompt('a')).resolves.toBe(false);
    });
});
