/**
 * notificationService.schedulePaydayCheckinNotification —
 * the recurring "how many hours did you work?" nudge for hourly earners.
 *
 * The behaviour under test is specifically that the nudge survives the user
 * NOT opening the app: it pre-schedules several paydays ahead rather than a
 * single occurrence, because the only code that would schedule the next one
 * runs on check-in submit/skip.
 *
 * Mock shape mirrors __tests__/ratingPush.test.ts.
 */

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async () => null),
        setItem: jest.fn(async () => undefined),
        removeItem: jest.fn(async () => undefined),
    },
}));

const mockGetPermissions = jest.fn(async (): Promise<{ status: string }> => ({ status: 'granted' }));
const mockScheduleNotification = jest.fn(async (_req?: unknown): Promise<string> => 'id');
const mockCancelNotification = jest.fn(async (_id?: unknown): Promise<void> => undefined);

jest.mock('expo-notifications', () => ({
    SchedulableTriggerInputTypes: { DATE: 'date' },
    getPermissionsAsync: () => mockGetPermissions(),
    scheduleNotificationAsync: (req: unknown) => mockScheduleNotification(req),
    cancelScheduledNotificationAsync: (id: unknown) => mockCancelNotification(id),
}));

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('../lib/reviewPrompt', () => ({ shouldScheduleRatingPush: jest.fn(async () => false) }));
jest.mock('../lib/analytics', () => ({ track: jest.fn() }));

import {
    cancelPaydayCheckinNotifications,
    schedulePaydayCheckinNotification,
} from '../lib/notificationService';

const CYCLES = 8;
const PUSH_HOUR = 18;

interface ScheduledRequest {
    identifier: string;
    content: { body: string; data?: { type?: string } };
    trigger: { type: string; date: Date };
}

/** Every scheduleNotificationAsync call, typed. */
function scheduled(): ScheduledRequest[] {
    return mockScheduleNotification.mock.calls.map((c) => c[0] as unknown as ScheduledRequest);
}

/** Local midnight `days` from today. */
function daysFromToday(days: number): Date {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

beforeEach(() => {
    mockGetPermissions.mockClear().mockResolvedValue({ status: 'granted' });
    mockScheduleNotification.mockClear().mockResolvedValue('id');
    mockCancelNotification.mockClear();
});

describe('schedulePaydayCheckinNotification', () => {
    it('pre-schedules 8 weekly paydays so an ignored payday does not kill the nudge', async () => {
        await schedulePaydayCheckinNotification(daysFromToday(3), 'weekly');

        const calls = scheduled();
        expect(calls).toHaveLength(CYCLES);

        calls.forEach((call, i) => {
            expect(call.identifier).toBe(`payday_checkin_${i}`);
            const expected = daysFromToday(3 + i * 7);
            expect(call.trigger.date.getFullYear()).toBe(expected.getFullYear());
            expect(call.trigger.date.getMonth()).toBe(expected.getMonth());
            expect(call.trigger.date.getDate()).toBe(expected.getDate());
        });
    });

    it('steps by 14 days for bi-weekly earners', async () => {
        await schedulePaydayCheckinNotification(daysFromToday(1), 'biweekly');

        const dates = scheduled().map((c) => c.trigger.date.getTime());
        expect(dates).toHaveLength(CYCLES);
        for (let i = 1; i < dates.length; i++) {
            expect(Math.round((dates[i] - dates[i - 1]) / (24 * 60 * 60 * 1000))).toBe(14);
        }
    });

    it('fires in the evening, not at midnight — the hours worked are known by then', async () => {
        await schedulePaydayCheckinNotification(daysFromToday(2), 'weekly');

        for (const call of scheduled()) {
            expect(call.trigger.date.getHours()).toBe(PUSH_HOUR);
            expect(call.trigger.date.getMinutes()).toBe(0);
        }
    });

    it('tags the payload so the tap can open the check-in sheet', async () => {
        await schedulePaydayCheckinNotification(daysFromToday(2), 'weekly');

        for (const call of scheduled()) {
            expect(call.content.data?.type).toBe('payday_checkin');
            expect(call.content.body).toContain('hours');
        }
    });

    it('skips occurrences already in the past instead of scheduling them', async () => {
        // Anchor two weeks back: the first two weekly occurrences have passed.
        await schedulePaydayCheckinNotification(daysFromToday(-14), 'weekly');

        const calls = scheduled();
        expect(calls.length).toBeLessThan(CYCLES);
        for (const call of calls) {
            expect(call.trigger.date.getTime()).toBeGreaterThan(Date.now());
        }
        // Later cycles keep their own identifier — they are not renumbered, so
        // a re-schedule from a fresh anchor still overwrites the same slots.
        expect(calls[0].identifier).toBe('payday_checkin_2');
    });

    it('clears the previous set (and the fixed-pay push) before re-scheduling', async () => {
        await schedulePaydayCheckinNotification(daysFromToday(1), 'weekly');

        const cancelled = mockCancelNotification.mock.calls.map((c) => c[0]);
        expect(cancelled).toContain('payday_notification');
        for (let i = 0; i < CYCLES; i++) {
            expect(cancelled).toContain(`payday_checkin_${i}`);
        }
    });

    it('schedules nothing without notification permission', async () => {
        mockGetPermissions.mockResolvedValue({ status: 'denied' });

        await schedulePaydayCheckinNotification(daysFromToday(1), 'weekly');

        expect(mockScheduleNotification).not.toHaveBeenCalled();
    });

    it('cancelPaydayCheckinNotifications clears every slot', async () => {
        await cancelPaydayCheckinNotifications();

        const cancelled = mockCancelNotification.mock.calls.map((c) => c[0]);
        expect(cancelled).toHaveLength(CYCLES);
        for (let i = 0; i < CYCLES; i++) {
            expect(cancelled).toContain(`payday_checkin_${i}`);
        }
    });
});
