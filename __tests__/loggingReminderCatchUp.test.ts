/**
 * lib/loggingReminder.ts with the logging habit pilot (loggingCatchUp) ON, and
 * the flag-off guarantees the pilot must not disturb.
 *
 * Pins: the spending catch-up copy and data.v 4 reschedule an existing reminder
 * without touching its time or its off state; a day with ANY check-in fact (or
 * a balance check-in) gets no reminder; an undo before the slot puts it back
 * and a passed slot is never sent late; daily and weekly cadences across the
 * 25 October 2026 UK clock change; a missing cadence is daily.
 */
process.env.TZ = 'Europe/London';

const storage: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: jest.fn(async (key: string) => storage[key] ?? null), setItem: jest.fn(async (key: string, value: string) => { storage[key] = value; }) } }));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('expo-notifications', () => ({
    getPermissionsAsync: jest.fn(),
    requestPermissionsAsync: jest.fn(),
    scheduleNotificationAsync: jest.fn().mockResolvedValue('scheduled'),
    cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
    getAllScheduledNotificationsAsync: jest.fn().mockResolvedValue([]),
    SchedulableTriggerInputTypes: { DAILY: 'daily', DATE: 'date' },
}));
jest.mock('../lib/analytics', () => ({ Analytics: { loggingReminderSet: jest.fn() }, setPersonProps: jest.fn(), track: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: jest.fn() }, from: jest.fn() } }));
jest.mock('../lib/notificationPermission', () => ({
    ...jest.requireActual('../lib/notificationPermission'),
    syncNotificationStateToProfile: jest.fn(async () => undefined),
}));
const mockFlag = { on: true };
jest.mock('../lib/featureFlags', () => ({ isLoggingCatchUpEnabled: jest.fn(() => mockFlag.on) }));
const mockLastCheckIn = { value: null as string | null };
jest.mock('../lib/balanceCheckIn', () => ({
    ...jest.requireActual('../lib/balanceCheckIn'),
    fetchLastCheckInAt: jest.fn(async () => mockLastCheckIn.value),
}));
jest.mock('../lib/checkIns', () => ({
    ...jest.requireActual('../lib/checkIns'),
    loadCheckInFacts: jest.fn(async () => []),
}));

import * as Notifications from 'expo-notifications';
import { CHECKIN_KINDS, loadCheckInFacts, type CheckInFact, type CheckInKind } from '../lib/checkIns';
import {
    CATCH_UP_REMINDER_CONTENT_VERSION,
    REMINDER_CONTENT_VERSION,
    cancelTodaysLoggingReminder,
    enableReminderFromPrompt,
    loadLoggingReminder,
    reminderSlots,
    reminderWords,
    restoreLoggingReminder,
    saveLoggingReminder,
} from '../lib/loggingReminder';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';

const getPerms = Notifications.getPermissionsAsync as jest.Mock;
const schedule = Notifications.scheduleNotificationAsync as jest.Mock;
const cancel = Notifications.cancelScheduledNotificationAsync as jest.Mock;
const scheduled = Notifications.getAllScheduledNotificationsAsync as jest.Mock;
const facts = loadCheckInFacts as jest.Mock;

const FULL = { status: 'granted', granted: true, ios: { status: 2 } };

// Friday 23 October 2026, noon (BST). The window crosses the clock change on Sunday the 25th.
const NOW = new Date(2026, 9, 23, 12, 0);
const TODAY = '2026-10-23';
const dayKeyOf = (offset: number) => {
    const d = new Date(2026, 9, 23 + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
type Request = { identifier: string; content: { title: string; body: string; data: Record<string, unknown> }; trigger: { type: string; date: Date } };
const requests = () => schedule.mock.calls.map(call => call[0] as Request);

const CATCH_UP_DAILY = { title: 'Anything to add from today?', body: 'A quick catch-up keeps your number right.', data: { action: 'scan_expenses', mode: 'catch_up', v: CATCH_UP_REMINDER_CONTENT_VERSION } };
const CATCH_UP_WEEKLY = { ...CATCH_UP_DAILY, title: 'Anything to add from this week?' };
const OLD = { title: 'What’s in your account now?', body: 'Update it in 5 seconds.', data: { action: 'scan_expenses', v: REMINDER_CONTENT_VERSION } };
/** What the OS returns for this user's slots on the given day offsets. */
const slots = (userId: string, offsets: number[], content: object) =>
    offsets.map(offset => ({ identifier: `daily-log:${userId}:${dayKeyOf(offset)}`, content }));
const store = (value: object) => { storage['logging-reminder:v1:u1'] = JSON.stringify(value); };
const fact = (kind: CheckInKind, over: Partial<CheckInFact> = {}): CheckInFact => ({
    opId: 'op-1', userId: 'u1', kind, creditDay: TODAY, targetDay: kind === 'no_spend' ? TODAY : null,
    timeZone: 'Europe/London', capturedAt: new Date(2026, 9, 23, 9, 0).toISOString(), undoneAt: null, syncState: 'synced', ...over,
});
const setNow = (date: Date) => jest.setSystemTime(date);

beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({
        now: NOW,
        doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'queueMicrotask', 'hrtime', 'performance'],
    });
    for (const key of Object.keys(storage)) delete storage[key];
    mockFlag.on = true;
    getPerms.mockResolvedValue(FULL);
    scheduled.mockResolvedValue([]);
    facts.mockResolvedValue([]);
    mockLastCheckIn.value = null;
    setActiveTranslationLanguage('en');
});
afterEach(() => jest.useRealTimers());

describe('flag off: exactly the pre-pilot reminder', () => {
    beforeEach(() => { mockFlag.on = false; });

    it('keeps the balance copy, data.v 3 and daily scheduling, and never reads check-in facts', async () => {
        await saveLoggingReminder('u1', { enabled: true, hour: 20, minute: 30 });
        const made = requests();
        expect(made).toHaveLength(14);
        expect(made[0].content).toEqual(expect.objectContaining({ title: OLD.title, body: OLD.body, data: { action: 'scan_expenses', v: 3 } }));
        expect(reminderWords('weekly')).toEqual({ title: OLD.title, body: OLD.body });
        expect(facts).not.toHaveBeenCalled();
    });

    it('ignores a stored weekly cadence (still daily) and a check-in fact (only a balance check-in skips today)', async () => {
        facts.mockResolvedValue([fact('no_spend')]);
        await saveLoggingReminder('u1', { enabled: true, hour: 20, minute: 30, cadence: 'weekly', weekday: 3 });
        expect(requests().map(r => r.identifier)).toEqual(range(0, 13).map(offset => `daily-log:u1:${dayKeyOf(offset)}`));
        expect(facts).not.toHaveBeenCalled();
    });

    it('treats pilot-copy reminders as stale and puts the balance copy back', async () => {
        store({ enabled: true, hour: 20, minute: 30 });
        scheduled.mockResolvedValue(slots('u1', range(0, 13), CATCH_UP_DAILY));
        await restoreLoggingReminder('u1');
        expect(requests()[0].content.title).toBe(OLD.title);
        expect(requests()[0].content.data).toEqual({ action: 'scan_expenses', v: 3 });
    });
});

describe('copy and version', () => {
    it('schedules the spending catch-up with data.v 4 and no money on the lock screen', async () => {
        await saveLoggingReminder('u1', { enabled: true, hour: 20, minute: 30 });
        const made = requests();
        expect(made).toHaveLength(14);
        for (const request of made) {
            expect(request.content.title).toBe('Anything to add from today?');
            expect(request.content.body).toBe('A quick catch-up keeps your number right.');
            expect(request.content.data).toEqual({ action: 'scan_expenses', mode: 'catch_up', v: 4 });
            expect(`${request.content.title} ${request.content.body}`).not.toMatch(/[£$€\d]/);
        }
        expect(CATCH_UP_REMINDER_CONTENT_VERSION).not.toBe(REMINDER_CONTENT_VERSION);
    });

    it('names the week for a weekly reminder', async () => {
        await saveLoggingReminder('u1', { enabled: true, hour: 20, minute: 30, cadence: 'weekly', weekday: 0 });
        expect(requests().every(r => r.content.title === 'Anything to add from this week?')).toBe(true);
    });

    it('reschedules an existing reminder with the new copy and keeps the chosen time', async () => {
        store({ enabled: true, hour: 7, minute: 5, source: 'settings' });
        scheduled.mockResolvedValue(slots('u1', range(0, 13), OLD));
        await restoreLoggingReminder('u1');
        const made = requests();
        expect(made).toHaveLength(13); // 07:05 today has passed (it is noon)
        expect(made[0].content.title).toBe('Anything to add from today?');
        for (const request of made) {
            expect(request.trigger.date.getHours()).toBe(7);
            expect(request.trigger.date.getMinutes()).toBe(5);
        }
        expect(JSON.parse(storage['logging-reminder:v1:u1'])).toEqual({ enabled: true, hour: 7, minute: 5, source: 'settings' });
    });

    it('never re-enables a disabled reminder when the copy changes', async () => {
        store({ enabled: false, hour: 7, minute: 5 });
        scheduled.mockResolvedValue(slots('u1', range(0, 13), OLD));
        await restoreLoggingReminder('u1');
        expect(schedule).not.toHaveBeenCalled();
        expect(JSON.parse(storage['logging-reminder:v1:u1']).enabled).toBe(false);
    });

    it('leaves current catch-up reminders alone', async () => {
        store({ enabled: true, hour: 20, minute: 30 });
        scheduled.mockResolvedValue(slots('u1', range(0, 13), CATCH_UP_DAILY));
        await restoreLoggingReminder('u1');
        expect(schedule).not.toHaveBeenCalled();
        expect(cancel).not.toHaveBeenCalled();
    });
});

describe('cadence', () => {
    it('daily: one slot per day for 14 days at the chosen local time across the 25 Oct clock change', async () => {
        await saveLoggingReminder('u1', { enabled: true, hour: 20, minute: 30 });
        const made = requests();
        expect(made.map(r => r.identifier)).toEqual(range(0, 13).map(offset => `daily-log:u1:${dayKeyOf(offset)}`));
        for (const request of made) {
            expect([request.trigger.date.getHours(), request.trigger.date.getMinutes()]).toEqual([20, 30]);
        }
        // BST before the change (19:30 UTC), GMT after it (20:30 UTC): the local time held, the instant moved.
        expect(made[1].trigger.date.getUTCHours()).toBe(19); // Sat 24 Oct
        expect(made[3].trigger.date.getUTCHours()).toBe(20); // Mon 26 Oct
    });

    it('weekly: only the chosen weekday inside the same rolling window, at the chosen time', async () => {
        await saveLoggingReminder('u1', { enabled: true, hour: 20, minute: 30, cadence: 'weekly', weekday: 0 });
        const made = requests();
        expect(made.map(r => r.identifier)).toEqual(['daily-log:u1:2026-10-25', 'daily-log:u1:2026-11-01']);
        expect(made[0].trigger.date.getUTCHours()).toBe(20); // the clock-change Sunday itself, GMT
        expect(made[1].trigger.date.getUTCHours()).toBe(20);
        for (const request of made) expect(request.trigger.date.getDay()).toBe(0);
    });

    it('weekly: a weekday that falls today is scheduled only while its time is still ahead', async () => {
        const friday = (checkedIn: boolean, now: Date) => reminderSlots({ hour: 20, minute: 30 }, now, checkedIn, { cadence: 'weekly', weekday: 5 }).map(s => s.dayKey);
        expect(friday(false, NOW)).toEqual(['2026-10-23', '2026-10-30']);
        expect(friday(true, NOW)).toEqual(['2026-10-30']);
        expect(friday(false, new Date(2026, 9, 23, 21, 0))).toEqual(['2026-10-30']);
    });

    it('weekly with no weekday stored defaults to Sunday', async () => {
        await saveLoggingReminder('u1', { enabled: true, hour: 20, minute: 30, cadence: 'weekly' });
        expect(requests().map(r => r.identifier)).toEqual(['daily-log:u1:2026-10-25', 'daily-log:u1:2026-11-01']);
    });

    it('a missing cadence is daily, and cadence and weekday are stored beside the time', async () => {
        store({ enabled: true, hour: 20, minute: 30 });
        expect((await loadLoggingReminder('u1'))?.cadence).toBeUndefined();
        await restoreLoggingReminder('u1');
        expect(requests()).toHaveLength(14);

        await saveLoggingReminder('u1', { enabled: true, hour: 8, minute: 0, cadence: 'weekly', weekday: 3, source: 'settings' });
        expect(JSON.parse(storage['logging-reminder:v1:u1'])).toEqual({ enabled: true, hour: 8, minute: 0, cadence: 'weekly', weekday: 3, source: 'settings' });
        expect(await loadLoggingReminder('u1')).toEqual({ enabled: true, hour: 8, minute: 0, cadence: 'weekly', weekday: 3, source: 'settings' });
        store({ enabled: true, hour: 8, minute: 0, cadence: 'monthly', weekday: 9 });
        expect(await loadLoggingReminder('u1')).toEqual({ enabled: true, hour: 8, minute: 0 });
    });

    it('off (enabled false) cancels the window and keeps the cadence for turning it back on', async () => {
        await saveLoggingReminder('u1', { enabled: false, hour: 20, minute: 30, cadence: 'weekly', weekday: 2 });
        expect(schedule).not.toHaveBeenCalled();
        expect(JSON.parse(storage['logging-reminder:v1:u1'])).toEqual(expect.objectContaining({ enabled: false, cadence: 'weekly', weekday: 2 }));
    });

    it('turning the reminder back on from a prompt keeps the stored cadence', async () => {
        store({ enabled: false, hour: 18, minute: 0, cadence: 'weekly', weekday: 2 });
        expect(await enableReminderFromPrompt('u1')).toBe(true);
        expect(JSON.parse(storage['logging-reminder:v1:u1'])).toEqual(expect.objectContaining({ enabled: true, hour: 18, minute: 0, cadence: 'weekly', weekday: 2 }));
        expect(requests().every(r => r.trigger.date.getDay() === 2)).toBe(true);
    });

    it('weekly restore tops up only when a future weekday is missing', async () => {
        store({ enabled: true, hour: 20, minute: 30, cadence: 'weekly', weekday: 0 });
        const sundays = [2, 9]; // 25 Oct, 1 Nov
        scheduled.mockResolvedValue(slots('u1', sundays, CATCH_UP_WEEKLY));
        await restoreLoggingReminder('u1');
        expect(schedule).not.toHaveBeenCalled();
        scheduled.mockResolvedValue(slots('u1', [9], CATCH_UP_WEEKLY));
        await restoreLoggingReminder('u1');
        expect(requests().map(r => r.identifier)).toEqual(['daily-log:u1:2026-10-25', 'daily-log:u1:2026-11-01']);
    });
});

describe('suppression', () => {
    it.each(CHECKIN_KINDS)('a %s check-in today means no reminder today', async kind => {
        facts.mockResolvedValue([fact(kind)]);
        await saveLoggingReminder('u1', { enabled: true, hour: 20, minute: 30 });
        expect(requests().map(r => r.identifier)).toEqual(range(1, 13).map(offset => `daily-log:u1:${dayKeyOf(offset)}`));
    });

    it('a balance check-in today still skips today', async () => {
        mockLastCheckIn.value = new Date(2026, 9, 23, 9, 0).toISOString();
        await saveLoggingReminder('u1', { enabled: true, hour: 20, minute: 30 });
        expect(requests()[0].identifier).toBe(`daily-log:u1:${dayKeyOf(1)}`);
    });

    it('an undone check-in, or one from another day, does not skip today', async () => {
        facts.mockResolvedValue([fact('no_spend', { undoneAt: new Date(2026, 9, 23, 10, 0).toISOString() }), fact('expense_saved', { opId: 'op-2', creditDay: '2026-10-22' })]);
        await saveLoggingReminder('u1', { enabled: true, hour: 20, minute: 30 });
        expect(requests()[0].identifier).toBe(`daily-log:u1:${TODAY}`);
    });

    it('a failed facts read never costs the person their reminder', async () => {
        facts.mockRejectedValue(new Error('offline'));
        await saveLoggingReminder('u1', { enabled: true, hour: 20, minute: 30 });
        expect(requests()[0].identifier).toBe(`daily-log:u1:${TODAY}`);
    });

    it('a check-in made elsewhere cancels only today\'s slot on the next restore', async () => {
        store({ enabled: true, hour: 20, minute: 30 });
        scheduled.mockResolvedValue(slots('u1', range(0, 13), CATCH_UP_DAILY));
        facts.mockResolvedValue([fact('scan_reviewed')]);
        await restoreLoggingReminder('u1');
        expect(schedule).not.toHaveBeenCalled();
        expect(cancel.mock.calls).toEqual([[`daily-log:u1:${TODAY}`]]);
    });

    it('cancelTodaysLoggingReminder (called after a check-in) keeps its signature and cancels today only', async () => {
        await cancelTodaysLoggingReminder('u1');
        await cancelTodaysLoggingReminder('u1', new Date(2026, 9, 25, 9, 0));
        expect(cancel.mock.calls).toEqual([['daily-log:u1:2026-10-23'], ['daily-log:u1:2026-10-25']]);
    });

    it('undo before the slot: the next restore puts today\'s reminder back', async () => {
        store({ enabled: true, hour: 20, minute: 30 });
        // Today's slot was cancelled by the check-in; the fact is now undone.
        scheduled.mockResolvedValue(slots('u1', range(1, 13), CATCH_UP_DAILY));
        facts.mockResolvedValue([fact('no_spend', { undoneAt: new Date(2026, 9, 23, 12, 0).toISOString() })]);
        await restoreLoggingReminder('u1');
        const made = requests();
        expect(made[0].identifier).toBe(`daily-log:u1:${TODAY}`);
        expect(made[0].trigger.date).toEqual(new Date(2026, 9, 23, 20, 30));
    });

    it('while the check-in stands, today stays cancelled', async () => {
        store({ enabled: true, hour: 20, minute: 30 });
        scheduled.mockResolvedValue(slots('u1', range(1, 13), CATCH_UP_DAILY));
        facts.mockResolvedValue([fact('no_spend')]);
        await restoreLoggingReminder('u1');
        expect(schedule).not.toHaveBeenCalled();
    });

    it('undo after the slot time: no catch-up burst', async () => {
        store({ enabled: true, hour: 20, minute: 30 });
        setNow(new Date(2026, 9, 23, 21, 0));
        scheduled.mockResolvedValue(slots('u1', range(1, 13), CATCH_UP_DAILY));
        facts.mockResolvedValue([fact('no_spend', { undoneAt: new Date(2026, 9, 23, 20, 55).toISOString() })]);
        await restoreLoggingReminder('u1');
        expect(schedule).not.toHaveBeenCalled();
        // And a full reschedule at that hour still leaves today out.
        await saveLoggingReminder('u1', { enabled: true, hour: 20, minute: 30 });
        expect(requests()[0].identifier).toBe(`daily-log:u1:${dayKeyOf(1)}`);
    });

    it('a weekly reminder with no slot today does not come back on an ordinary day', async () => {
        store({ enabled: true, hour: 20, minute: 30, cadence: 'weekly', weekday: 0 }); // Friday today
        scheduled.mockResolvedValue(slots('u1', [2, 9], CATCH_UP_WEEKLY));
        await restoreLoggingReminder('u1');
        expect(schedule).not.toHaveBeenCalled();
    });
});
