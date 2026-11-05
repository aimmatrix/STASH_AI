/**
 * Reminder analytics (`catchup_reminder_scheduled`): sent from lib/loggingReminder.ts for a created or rebuilt schedule,
 * an off, a refusal by the OS, a failure, and a completion that emptied a slot; never for the quiet daily top-up, never
 * with the flag off, never with a time, a date or an amount, and never able to fail a save.
 */
import * as Notifications from 'expo-notifications';
import {
    saveLoggingReminder,
    syncCatchUpReminderSlots,
    turnOffCatchUpReminder,
} from '../lib/loggingReminder';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';

const mockReminderScheduled = jest.fn();
jest.mock('../lib/catchUpAnalytics', () => ({ catchUpReminderScheduled: (...a: unknown[]) => mockReminderScheduled(...a) }));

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
    mockReminderScheduled.mockReset();
    for (const key of Object.keys(storage)) delete storage[key];
    mockPilot.on = false;
    getPerms.mockResolvedValue(FULL);
    requestPerms.mockResolvedValue(DENIED);
    scheduled.mockResolvedValue([]);
    mockLastCheckIn.value = null;
    setActiveTranslationLanguage('en');
});
afterEach(() => jest.useRealTimers());


const events = () => mockReminderScheduled.mock.calls.map(c => c[0]);
const SETTINGS_DAILY = { enabled: true, hour: 20, minute: 30, source: 'settings' as const };

describe('a schedule that was created', () => {
    it('the first pilot restore of an existing reminder is source migration, once', async () => {
        mockPilot.on = true;
        putPref(USER, { enabled: true, hour: 20, minute: 30, source: 'settings' });
        await syncCatchUpReminderSlots(USER);
        expect(events()).toEqual([{ cadence: 'daily', outcome: 'scheduled', source: 'migration' }]);

        // The window already exists and is current: re-evaluating it (every Home focus) sends nothing.
        scheduled.mockResolvedValue(osFrom(requests()));
        schedule.mockClear();
        await syncCatchUpReminderSlots(USER);
        expect(schedule).not.toHaveBeenCalled();
        expect(events()).toHaveLength(1);
    });

    it('a save from the reminder screen is source settings with the chosen cadence', async () => {
        mockPilot.on = true;
        await saveLoggingReminder(USER, { ...SETTINGS_DAILY, hour: 8, minute: 0, cadence: 'weekly', weekday: 3 });
        expect(events()).toEqual([{ cadence: 'weekly', outcome: 'scheduled', source: 'settings' }]);
    });

    it('a save the person did not choose (the sign-up default) is source other', async () => {
        mockPilot.on = true;
        await saveLoggingReminder(USER, { enabled: true, hour: 20, minute: 30, source: 'default' }, { prompt: false });
        expect(events()).toEqual([{ cadence: 'daily', outcome: 'scheduled', source: 'other' }]);
    });
});

describe('the other outcomes', () => {
    it('turning the reminder off is cancelled, with the cadence it had', async () => {
        mockPilot.on = true;
        putPref(USER, { ...SETTINGS_DAILY, cadence: 'weekly', weekday: 7 });
        await saveLoggingReminder(USER, { ...SETTINGS_DAILY, enabled: false });
        expect(events()).toEqual([{ cadence: 'off', outcome: 'cancelled', source: 'settings', previousCadence: 'weekly' }]);
    });

    it('the purpose notice\'s Turn it off sends nothing from here (the notice reports it as source migration)', async () => {
        mockPilot.on = true;
        putPref(USER, { ...SETTINGS_DAILY, cadence: 'daily', purposeNotice: 'pending' });
        await turnOffCatchUpReminder(USER);
        expect(readPref(USER)).toMatchObject({ enabled: false, purposeNotice: 'seen' });
        expect(events()).toEqual([]);
    });

    it('notifications the device refuses is permission_denied, and the save still reports its error', async () => {
        mockPilot.on = true;
        getPerms.mockResolvedValue(DENIED);
        await expect(saveLoggingReminder(USER, SETTINGS_DAILY, { prompt: false })).rejects.toThrow(/Allow notifications/);
        expect(events()).toEqual([{ cadence: 'daily', outcome: 'permission_denied', source: 'settings' }]);
    });

    it('the OS refusing a schedule is failed, and the error still reaches the caller', async () => {
        mockPilot.on = true;
        schedule.mockRejectedValueOnce(new Error('os said no'));
        await expect(saveLoggingReminder(USER, SETTINGS_DAILY)).rejects.toThrow('os said no');
        expect(events()).toEqual([{ cadence: 'daily', outcome: 'failed', source: 'settings' }]);
    });

    it('a credited check-in that empties today\'s slot is suppressed_after_completion', async () => {
        mockPilot.on = true;
        putPref(USER, { ...SETTINGS_DAILY, cadence: 'daily', purposeNotice: 'seen' });
        await syncCatchUpReminderSlots(USER);
        mockReminderScheduled.mockReset();
        scheduled.mockResolvedValue(osFrom(requests()));
        putFacts(USER, [{ day: day(0) }]);
        await syncCatchUpReminderSlots(USER);
        expect(cancelled()).toContain(`daily-log:${USER}:${day(0)}`);
        expect(events()).toEqual([{ cadence: 'daily', outcome: 'suppressed_after_completion', source: 'other' }]);
    });
});

describe('safety', () => {
    it('flag off: nothing is sent for any save', async () => {
        await saveLoggingReminder(USER, SETTINGS_DAILY);
        await saveLoggingReminder(USER, { ...SETTINGS_DAILY, enabled: false });
        await syncCatchUpReminderSlots(USER);
        expect(events()).toEqual([]);
    });

    it('analytics that throws never fails a save', async () => {
        mockPilot.on = true;
        mockReminderScheduled.mockImplementation(() => { throw new Error('analytics down'); });
        await expect(saveLoggingReminder(USER, SETTINGS_DAILY)).resolves.toBeUndefined();
        expect(readPref(USER)).toMatchObject({ enabled: true, hour: 20 });
    });

    it('carries only a cadence, an outcome and a source: no time, date or amount', async () => {
        mockPilot.on = true;
        await saveLoggingReminder(USER, SETTINGS_DAILY);
        for (const event of events()) expect(Object.keys(event).sort()).toEqual(['cadence', 'outcome', 'source']);
    });
});
