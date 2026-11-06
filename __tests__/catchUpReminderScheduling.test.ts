/**
 * lib/loggingReminder.ts with the catch-up pilot (slice R).
 *
 * Flag OFF: the scheduled requests are exactly what the balance reminder
 * schedules today. Flag ON: one habit schedule (daily / weekly / off), migrated
 * from the stored preference, suppressed by durable check-in facts (never by a
 * balance check-in), restored by an undo before the slot and never after it.
 * Zone pinned to Europe/London.
 */
import * as Notifications from 'expo-notifications';
import { CATCH_UP_CONTENT_VERSION } from '../lib/catchUpReminder';
import {
    REMINDER_CONTENT_VERSION,
    REMINDER_WINDOW_DAYS,
    acknowledgeCatchUpPurposeNotice,
    cancelLoggingRemindersFor,
    cancelTodaysLoggingReminder,
    enableReminderFromPrompt,
    loadLoggingReminder,
    restoreLoggingReminder,
    saveLoggingReminder,
    syncCatchUpReminderSlots,
    turnOffCatchUpReminder,
} from '../lib/loggingReminder';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import { scheduleStreakReminder } from '../lib/notificationService';

process.env.TZ = 'Europe/London';

const storage: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: jest.fn(async (key: string) => storage[key] ?? null), setItem: jest.fn(async (key: string, value: string) => { storage[key] = value; }) } }));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' }, DeviceEventEmitter: { emit: jest.fn(), addListener: jest.fn() } }));
jest.mock('expo-notifications', () => ({
    getPermissionsAsync: jest.fn(),
    requestPermissionsAsync: jest.fn(),
    scheduleNotificationAsync: jest.fn().mockResolvedValue('scheduled'),
    cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
    getAllScheduledNotificationsAsync: jest.fn().mockResolvedValue([]),
    SchedulableTriggerInputTypes: { DAILY: 'daily', DATE: 'date' },
}));
jest.mock('../lib/analytics', () => ({ Analytics: { loggingReminderSet: jest.fn() }, setPersonProps: jest.fn(), track: jest.fn() }));
const mockStreakPrefRow = { data: null as null | { notify_streak_reminder: boolean } };
jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getSession: jest.fn() },
        from: jest.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle: async () => mockStreakPrefRow }) }) })),
    },
}));
jest.mock('../lib/reviewPrompt', () => ({ shouldScheduleRatingPush: jest.fn(async () => false) }));
jest.mock('../lib/weeklyRecap', () => ({ computeWeeklyPushSummary: jest.fn(async () => null) }));
jest.mock('../lib/notificationPermission', () => ({
    ...jest.requireActual('../lib/notificationPermission'),
    syncNotificationStateToProfile: jest.fn(async () => undefined),
}));
const mockLastCheckIn = { value: null as string | null };
jest.mock('../lib/balanceCheckIn', () => ({
    ...jest.requireActual('../lib/balanceCheckIn'),
    fetchLastCheckInAt: jest.fn(async () => mockLastCheckIn.value),
}));
const mockPilot = { on: false };
jest.mock('../lib/featureFlags', () => ({ isCatchUpPilotEnabled: () => mockPilot.on }));

const getPerms = Notifications.getPermissionsAsync as jest.Mock;
const requestPerms = Notifications.requestPermissionsAsync as jest.Mock;
const schedule = Notifications.scheduleNotificationAsync as jest.Mock;
const cancel = Notifications.cancelScheduledNotificationAsync as jest.Mock;
const scheduled = Notifications.getAllScheduledNotificationsAsync as jest.Mock;

const FULL = { status: 'granted', granted: true, ios: { status: 2 } };
const DENIED = { status: 'denied', granted: false, ios: { status: 1 } };
const USER = 'user-1';
const OTHER = 'user-2';
const PREF_KEY = (u: string) => `logging-reminder:v1:${u}`;
const FACTS_KEY = (u: string) => `@stashai_catchup_v1:${u}`;

// Wednesday 21 October 2026, noon (BST), device-local. Only Date is faked.
const NOW = new Date(2026, 9, 21, 12, 0);
const day = (offset: number) => {
    const d = new Date(2026, 9, 21 + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
type Req = { identifier: string; content: { title: string; body: string; data: { action: string; v: number; cadence?: string } }; trigger: { type: string; date: Date } };
const requests = () => schedule.mock.calls.map(c => c[0] as Req);
const cancelled = () => cancel.mock.calls.map(c => c[0] as string);

function putFacts(userId: string, facts: { day: string; kind?: string; undone?: boolean; op?: string }[]) {
    storage[FACTS_KEY(userId)] = JSON.stringify({
        v: 1, user_id: userId, ops: [], rejected: [], fetched_at: null,
        facts: facts.map((f, i) => ({
            operation_id: f.op ?? `catchup-test-${i}-aaaa`, user_id: userId, kind: f.kind ?? 'expense_save', local_day: f.day,
            time_zone: 'Europe/London', no_spend_date: f.kind === 'no_spend' ? f.day : null,
            scope: f.kind === 'no_spend' ? { v: 1, all_tracked: true } : null, linked_operation_id: null,
            captured_at: new Date(2026, 9, 21, 9).toISOString(), undone_at: f.undone ? new Date().toISOString() : null,
            superseded_at: null, sync: 'synced',
        })),
    });
}
const putPref = (userId: string, value: object) => { storage[PREF_KEY(userId)] = JSON.stringify(value); };
const readPref = (userId: string) => JSON.parse(storage[PREF_KEY(userId)]);
/** What the OS would return for slots just scheduled by `reqs`. */
const osFrom = (reqs: Req[]) => reqs.map(r => ({ identifier: r.identifier, content: r.content, trigger: { type: 'date', value: r.trigger.date.getTime() } }));

beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({
        now: NOW,
        doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'queueMicrotask', 'hrtime', 'performance'],
    });
    for (const key of Object.keys(storage)) delete storage[key];
    mockPilot.on = false;
    getPerms.mockResolvedValue(FULL);
    requestPerms.mockResolvedValue(DENIED);
    scheduled.mockResolvedValue([]);
    mockLastCheckIn.value = null;
    setActiveTranslationLanguage('en');
});
afterEach(() => jest.useRealTimers());

describe('flag OFF: exactly the balance reminder as today', () => {
    it('schedules the 14-day window of balance-reminder one-offs, byte for byte', async () => {
        await saveLoggingReminder(USER, { enabled: true, hour: 20, minute: 30, source: 'settings' });
        const reqs = requests();
        expect(reqs).toHaveLength(REMINDER_WINDOW_DAYS);
        expect(reqs.map(r => ({ id: r.identifier, title: r.content.title, body: r.content.body, data: r.content.data, type: r.trigger.type, at: r.trigger.date.getTime() }))).toEqual(
            Array.from({ length: REMINDER_WINDOW_DAYS }, (_, i) => ({
                id: `daily-log:${USER}:${day(i)}`,
                title: 'What’s in your account now?',
                body: 'Update it in 5 seconds.',
                data: { action: 'scan_expenses', v: REMINDER_CONTENT_VERSION },
                type: 'date',
                at: new Date(2026, 9, 21 + i, 20, 30).getTime(),
            })),
        );
        expect(JSON.parse(storage[PREF_KEY(USER)])).toEqual({ enabled: true, hour: 20, minute: 30, source: 'settings' });
    });

    it('the scheduled requests match the snapshot taken from origin/main (810cd4a3), field for field', async () => {
        await saveLoggingReminder(USER, { enabled: true, hour: 20, minute: 30, source: 'settings' });
        // Identifier, content and trigger exactly as handed to expo-notifications, dates as ISO strings.
        expect(schedule.mock.calls.map(c => c[0])).toMatchSnapshot();
        expect(cancel.mock.calls).toMatchSnapshot('cancels');
        expect(storage[PREF_KEY(USER)]).toMatchSnapshot('stored preference');
    });

    it('a balance check-in today still skips today, and cancelTodaysLoggingReminder still cancels blind', async () => {
        mockLastCheckIn.value = new Date(2026, 9, 21, 9).toISOString();
        await saveLoggingReminder(USER, { enabled: true, hour: 20, minute: 30, source: 'settings' });
        expect(requests().map(r => r.identifier)).not.toContain(`daily-log:${USER}:${day(0)}`);
        cancel.mockClear();
        await cancelTodaysLoggingReminder(USER);
        expect(cancelled()).toEqual([`daily-log:${USER}:${day(0)}`]);
    });

    it('never reads a catch-up fact: no facts key is touched, a weekly record behaves as daily', async () => {
        putPref(USER, { enabled: true, hour: 20, minute: 30, cadence: 'weekly', weekday: 3, purposeNotice: 'pending' });
        putFacts(USER, [{ day: day(0) }]);
        await restoreLoggingReminder(USER);
        const reqs = requests();
        expect(reqs).toHaveLength(REMINDER_WINDOW_DAYS);
        expect(reqs[0].identifier).toBe(`daily-log:${USER}:${day(0)}`);
        expect(reqs.every(r => r.content.data.action === 'scan_expenses')).toBe(true);
    });
});

describe('flag ON: migration keeps the person’s choices', () => {
    beforeEach(() => { mockPilot.on = true; });

    it('an enabled balance reminder keeps its time, becomes daily, and flags the one-time notice', async () => {
        putPref(USER, { enabled: true, hour: 7, minute: 15, source: 'settings' });
        const old = Array.from({ length: 14 }, (_, i) => ({
            identifier: `daily-log:${USER}:${day(i)}`,
            content: { title: 'What’s in your account now?', body: 'Update it in 5 seconds.', data: { action: 'scan_expenses', v: REMINDER_CONTENT_VERSION } },
        }));
        scheduled.mockResolvedValue(old);
        await restoreLoggingReminder(USER);
        expect(readPref(USER)).toEqual({ enabled: true, hour: 7, minute: 15, source: 'settings', cadence: 'daily', purposeNotice: 'pending' });
        // Every old-payload slot is cancelled, then the new window is scheduled at 07:15 (today's 07:15 has passed).
        for (const o of old) expect(cancelled()).toContain(o.identifier);
        const reqs = requests();
        expect(reqs).toHaveLength(13);
        expect(reqs[0].identifier).toBe(`daily-log:${USER}:${day(1)}`);
        expect(reqs.every(r => r.content.data.action === 'catch_up' && r.content.data.v === CATCH_UP_CONTENT_VERSION && r.content.data.cadence === 'daily')).toBe(true);
        expect(reqs.every(r => r.trigger.date.getHours() === 7 && r.trigger.date.getMinutes() === 15)).toBe(true);
        expect(reqs[0].content.title).toBe('Anything to add from today?');
    });

    it('an explicit OFF stays off: nothing scheduled, nothing written, never re-enabled', async () => {
        const stored = { enabled: false, hour: 20, minute: 30, source: 'settings' };
        putPref(USER, stored);
        await restoreLoggingReminder(USER);
        await syncCatchUpReminderSlots(USER);
        await cancelTodaysLoggingReminder(USER);
        expect(schedule).not.toHaveBeenCalled();
        expect(readPref(USER)).toEqual(stored);
    });

    it('a person with no stored reminder gets none (no silent creation)', async () => {
        await restoreLoggingReminder(USER);
        expect(schedule).not.toHaveBeenCalled();
        expect(storage[PREF_KEY(USER)]).toBeUndefined();
    });

    it('a new save by the person is a choice, so no change notice is owed', async () => {
        await saveLoggingReminder(USER, { enabled: true, hour: 19, minute: 0, source: 'settings' });
        expect(readPref(USER)).toMatchObject({ enabled: true, hour: 19, minute: 0, cadence: 'daily', purposeNotice: 'seen' });
    });

    it('a plain re-save keeps a stored weekly choice instead of resetting it to daily', async () => {
        putPref(USER, { enabled: true, hour: 20, minute: 30, cadence: 'weekly', weekday: 3, purposeNotice: 'seen' });
        await saveLoggingReminder(USER, { enabled: true, hour: 21, minute: 0, source: 'settings' });
        expect(readPref(USER)).toMatchObject({ hour: 21, cadence: 'weekly', weekday: 3 });
    });

    it('acknowledging the notice leaves the rest of the preference alone, once', async () => {
        putPref(USER, { enabled: true, hour: 7, minute: 15, source: 'settings', cadence: 'daily', purposeNotice: 'pending' });
        await acknowledgeCatchUpPurposeNotice(USER);
        expect(readPref(USER)).toEqual({ enabled: true, hour: 7, minute: 15, source: 'settings', cadence: 'daily', purposeNotice: 'seen' });
    });

    it('“Turn it off” stores an explicit off, cancels this user’s slots, and ends the notice', async () => {
        putPref(USER, { enabled: true, hour: 7, minute: 15, source: 'settings', cadence: 'daily', purposeNotice: 'pending' });
        scheduled.mockResolvedValue([{ identifier: `daily-log:${USER}:${day(1)}` }, { identifier: `daily-log:${OTHER}:${day(1)}` }]);
        await turnOffCatchUpReminder(USER);
        expect(readPref(USER)).toMatchObject({ enabled: false, hour: 7, minute: 15, purposeNotice: 'seen' });
        expect(cancelled()).toContain(`daily-log:${USER}:${day(1)}`);
        expect(cancelled()).not.toContain(`daily-log:${OTHER}:${day(1)}`);
        expect((await loadLoggingReminder(USER))?.enabled).toBe(false);
    });

    it('enableReminderFromPrompt with a weekly pick stores the day; without one it keeps the stored cadence', async () => {
        await enableReminderFromPrompt(USER, { hour: 20, minute: 30 }, { schedule: { cadence: 'weekly', weekday: 5 } });
        expect(readPref(USER)).toMatchObject({ cadence: 'weekly', weekday: 5 });
        expect(requests().every(r => r.content.data.cadence === 'weekly' && r.trigger.date.getDay() === 5)).toBe(true);
        schedule.mockClear();
        await enableReminderFromPrompt(USER, { hour: 18, minute: 0 });
        expect(readPref(USER)).toMatchObject({ hour: 18, cadence: 'weekly', weekday: 5 });
    });
});

describe('flag ON: weekly schedule', () => {
    beforeEach(() => { mockPilot.on = true; });

    it('schedules the chosen weekday at the chosen time, with weekly words', async () => {
        await saveLoggingReminder(USER, { enabled: true, hour: 20, minute: 30, source: 'settings', cadence: 'weekly', weekday: 5 });
        const reqs = requests();
        expect(reqs).toHaveLength(8);
        expect(reqs.map(r => r.identifier.slice(-10))).toEqual(['2026-10-23', '2026-10-30', '2026-11-06', '2026-11-13', '2026-11-20', '2026-11-27', '2026-12-04', '2026-12-11']);
        expect(reqs[0].content.title).toBe('Time for your weekly catch-up');
        expect(reqs.every(r => r.trigger.date.getHours() === 20 && r.trigger.date.getMinutes() === 30)).toBe(true);
    });

    it('a credited week suppresses this week’s slot only', async () => {
        putPref(USER, { enabled: true, hour: 20, minute: 30, source: 'settings', cadence: 'weekly', weekday: 5, purposeNotice: 'seen' });
        putFacts(USER, [{ day: day(-1) }]); // Tuesday 20 Oct: same Monday-Sunday week
        await syncCatchUpReminderSlots(USER);
        expect(requests().map(r => r.identifier.slice(-10))[0]).toBe('2026-10-30');
        expect(requests()).toHaveLength(7);
    });

    it('a check-in LAST week does not suppress this week', async () => {
        putPref(USER, { enabled: true, hour: 20, minute: 30, source: 'settings', cadence: 'weekly', weekday: 5, purposeNotice: 'seen' });
        putFacts(USER, [{ day: '2026-10-16' }]);
        await syncCatchUpReminderSlots(USER);
        expect(requests()[0].identifier.slice(-10)).toBe('2026-10-23');
    });

    it('moves to the clock-change week with the same wall time (Sat 20:30 across 31 Oct)', async () => {
        await saveLoggingReminder(USER, { enabled: true, hour: 20, minute: 30, source: 'settings', cadence: 'weekly', weekday: 6 });
        const reqs = requests();
        expect(reqs.slice(0, 2).map(r => r.identifier.slice(-10))).toEqual(['2026-10-24', '2026-10-31']);
        expect(reqs.slice(0, 2).every(r => r.trigger.date.getHours() === 20 && r.trigger.date.getMinutes() === 30)).toBe(true);
    });
});

describe('flag ON: suppression by durable check-in facts', () => {
    beforeEach(() => {
        mockPilot.on = true;
        putPref(USER, { enabled: true, hour: 20, minute: 30, source: 'settings', cadence: 'daily', purposeNotice: 'seen' });
    });
    const scheduleFresh = async () => {
        await syncCatchUpReminderSlots(USER);
        scheduled.mockResolvedValue(osFrom(requests()));
        schedule.mockClear();
        cancel.mockClear();
    };

    it('a credited expense today cancels today’s slot and keeps the rest', async () => {
        await scheduleFresh();
        putFacts(USER, [{ day: day(0), op: 'catchup-expense-aaaa' }]);
        await syncCatchUpReminderSlots(USER);
        expect(cancelled()).toEqual([`daily-log:${USER}:${day(0)}`]);
        expect(schedule).not.toHaveBeenCalled();
    });

    it('a no-spend declaration and a reviewed import also count', async () => {
        for (const kind of ['no_spend', 'reviewed_import', 'up_to_date']) {
            delete storage[FACTS_KEY(USER)];
            scheduled.mockResolvedValue([]);
            schedule.mockClear();
            await scheduleFresh();
            putFacts(USER, [{ day: day(0), kind, op: `catchup-${kind}-aaaa` }]);
            await syncCatchUpReminderSlots(USER);
            expect(cancelled()).toEqual([`daily-log:${USER}:${day(0)}`]);
        }
    });

    it('a BALANCE check-in alone does not suppress the catch-up slot', async () => {
        await scheduleFresh();
        mockLastCheckIn.value = new Date(2026, 9, 21, 9).toISOString();
        // The balance check-in's own save path calls this; in the pilot it re-reads facts, not the check-in.
        await cancelTodaysLoggingReminder(USER);
        await syncCatchUpReminderSlots(USER);
        expect(cancel).not.toHaveBeenCalled();
        expect(schedule).not.toHaveBeenCalled();
    });

    it('UNDO before the slot time restores it', async () => {
        putFacts(USER, [{ day: day(0), op: 'catchup-expense-aaaa' }]);
        await syncCatchUpReminderSlots(USER);
        expect(requests().map(r => r.identifier)).not.toContain(`daily-log:${USER}:${day(0)}`);
        scheduled.mockResolvedValue(osFrom(requests()));
        schedule.mockClear();
        putFacts(USER, [{ day: day(0), op: 'catchup-expense-aaaa', undone: true }]);
        await syncCatchUpReminderSlots(USER);
        expect(requests().map(r => r.identifier)).toEqual([`daily-log:${USER}:${day(0)}`]);
        expect(cancel).not.toHaveBeenCalled();
    });

    it('UNDO AFTER the slot time restores nothing (no catch-up burst)', async () => {
        jest.setSystemTime(new Date(2026, 9, 21, 21, 15));
        putFacts(USER, [{ day: day(0), op: 'catchup-expense-aaaa', undone: true }]);
        await syncCatchUpReminderSlots(USER);
        expect(requests().map(r => r.identifier)).not.toContain(`daily-log:${USER}:${day(0)}`);
        expect(requests()[0].identifier).toBe(`daily-log:${USER}:${day(1)}`);
    });

    it('is idempotent: a second sync with nothing changed schedules and cancels nothing', async () => {
        await scheduleFresh();
        await syncCatchUpReminderSlots(USER);
        expect(schedule).not.toHaveBeenCalled();
        expect(cancel).not.toHaveBeenCalled();
    });

    it('tops the window up by scheduling only the missing days', async () => {
        await syncCatchUpReminderSlots(USER);
        const all = osFrom(requests());
        schedule.mockClear();
        scheduled.mockResolvedValue(all.slice(0, 5));
        await syncCatchUpReminderSlots(USER);
        expect(requests().map(r => r.identifier)).toEqual(all.slice(5).map(r => r.identifier));
    });

    it('another account’s facts never suppress this account’s slot', async () => {
        putFacts(OTHER, [{ day: day(0) }]);
        await syncCatchUpReminderSlots(USER);
        expect(requests()[0].identifier).toBe(`daily-log:${USER}:${day(0)}`);
    });
});

describe('flag ON: time zone and language changes', () => {
    beforeEach(() => {
        mockPilot.on = true;
        putPref(USER, { enabled: true, hour: 20, minute: 30, source: 'settings', cadence: 'daily', purposeNotice: 'seen' });
    });

    it('a slot whose reported fire time no longer matches (travel) is rebuilt', async () => {
        await syncCatchUpReminderSlots(USER);
        const os = osFrom(requests());
        os[3] = { ...os[3], trigger: { type: 'date', value: (os[3].trigger.value as number) + 5 * 3_600_000 } };
        scheduled.mockResolvedValue(os);
        schedule.mockClear();
        await syncCatchUpReminderSlots(USER);
        expect(requests()).toHaveLength(14);
        expect(cancelled()).toContain(os[0].identifier);
    });

    it('a language change reschedules in the new language', async () => {
        await syncCatchUpReminderSlots(USER);
        scheduled.mockResolvedValue(osFrom(requests()));
        schedule.mockClear();
        setActiveTranslationLanguage('de');
        await syncCatchUpReminderSlots(USER);
        expect(requests()[0].content.title).toBe('Etwas von heute nachzutragen?');
        setActiveTranslationLanguage('en');
    });
});

describe('flag ON: permission, logout, failures', () => {
    beforeEach(() => {
        mockPilot.on = true;
        putPref(USER, { enabled: true, hour: 20, minute: 30, source: 'settings', cadence: 'daily', purposeNotice: 'seen' });
    });

    it('denied permission schedules nothing, never throws, and leaves the preference', async () => {
        getPerms.mockResolvedValue(DENIED);
        await expect(syncCatchUpReminderSlots(USER)).resolves.toBeUndefined();
        await expect(restoreLoggingReminder(USER)).resolves.toBeUndefined();
        await expect(cancelTodaysLoggingReminder(USER)).resolves.toBeUndefined();
        expect(schedule).not.toHaveBeenCalled();
        expect(readPref(USER).enabled).toBe(true);
    });

    it('an OS refusal never throws out of a sync (logging is never blocked)', async () => {
        schedule.mockRejectedValueOnce(new Error('too many notifications'));
        await expect(syncCatchUpReminderSlots(USER)).resolves.toBeUndefined();
    });

    it('an unreadable facts blob leaves the slot on rather than failing', async () => {
        storage[FACTS_KEY(USER)] = '{not json';
        await syncCatchUpReminderSlots(USER);
        expect(requests()[0].identifier).toBe(`daily-log:${USER}:${day(0)}`);
    });

    it('logout: cancelLoggingRemindersFor stops this user’s slots and the legacy repeat, and nobody else’s', async () => {
        scheduled.mockResolvedValue([
            { identifier: `daily-log:${USER}:${day(1)}` },
            { identifier: `daily-log:${USER}` },
            { identifier: `daily-log:${OTHER}:${day(1)}` },
            { identifier: 'payday_notification' },
        ]);
        await cancelLoggingRemindersFor(USER);
        expect(new Set(cancelled())).toEqual(new Set([`daily-log:${USER}:${day(1)}`, `daily-log:${USER}`]));
    });

    it('cancelLoggingRemindersFor never throws', async () => {
        scheduled.mockRejectedValue(new Error('boom'));
        cancel.mockRejectedValue(new Error('boom'));
        await expect(cancelLoggingRemindersFor(USER)).resolves.toBeUndefined();
    });
});

describe('the legacy streak-protect push', () => {
    const streakRequests = () => requests().filter(r => (r.content as { data?: { action?: string } }).data?.action === 'streak_reminder');

    it('flag off: scheduled exactly as before', async () => {
        putPref(USER, { enabled: true, hour: 20, minute: 30 });
        await scheduleStreakReminder(5, USER);
        expect(streakRequests()).toHaveLength(1);
    });

    it('pilot + catch-up reminder on: no separate streak-loss nudge, and one already scheduled is removed', async () => {
        mockPilot.on = true;
        putPref(USER, { enabled: true, hour: 20, minute: 30, cadence: 'daily', purposeNotice: 'seen' });
        await scheduleStreakReminder(5, USER);
        expect(streakRequests()).toHaveLength(0);
        expect(cancelled()).toContain('streak_reminder');
    });

    it('pilot + reminder OFF: the person keeps their own streak-reminder setting', async () => {
        mockPilot.on = true;
        putPref(USER, { enabled: false, hour: 20, minute: 30 });
        await scheduleStreakReminder(5, USER);
        expect(streakRequests()).toHaveLength(1);
    });
});
