/**
 * __tests__/hourlyNotifications.test.ts
 *
 * Covers the hourly-pay reminder scheduling in lib/notificationService.ts:
 *  - scheduleHourlyHoursNotification fires at 18:00 local on the lead day
 *  - it replaces (never stacks) any previously-scheduled reminder
 *  - a lead day that has already passed is not scheduled
 *  - no permission → no schedule call
 *  - cancelHourlyHoursNotification cancels the right identifier
 *  - rescheduleSavedIncomeNotification (permission granted after setup)
 *    restores the correct saved reminder for hourly vs fixed profiles
 */

const mockGetPermissions = jest.fn(async (): Promise<{ status: string }> => ({ status: 'granted' }));
const mockScheduleNotification = jest.fn(async (_req?: unknown): Promise<string> => 'id');
const mockCancelNotification = jest.fn(async (_id?: unknown): Promise<void> => undefined);

jest.mock('expo-notifications', () => ({
    SchedulableTriggerInputTypes: { DATE: 'date' },
    getPermissionsAsync: () => mockGetPermissions(),
    // lib/notificationPermission treats a module without the request API as
    // unsupported ('none'), so the mock needs it even though nothing prompts.
    requestPermissionsAsync: jest.fn(),
    scheduleNotificationAsync: (req: unknown) => mockScheduleNotification(req),
    cancelScheduledNotificationAsync: (id: unknown) => mockCancelNotification(id),
}));

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

const mockSingle = jest.fn();
const mockEq = jest.fn(() => ({ single: mockSingle }));
const mockSelect = jest.fn(() => ({ eq: mockEq }));
const mockFrom = jest.fn(() => ({ select: mockSelect }));
jest.mock('../lib/supabase', () => ({ supabase: { from: () => mockFrom() } }));

jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('../lib/analytics', () => ({ track: jest.fn() }));
// reviewPrompt transitively pulls in expo-store-review → expo-constants →
// expo-modules-core, which crashes under Jest (see ratingPush.test.ts). Mock
// it out at the source — this suite doesn't exercise the rating-push path.
jest.mock('../lib/reviewPrompt', () => ({ shouldScheduleRatingPush: jest.fn(async () => false) }));
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}), removeItem: jest.fn(async () => {}) },
}));

import {
    scheduleHourlyHoursNotification,
    cancelHourlyHoursNotification,
    rescheduleSavedIncomeNotification,
} from '../lib/notificationService';

beforeEach(() => {
    jest.useRealTimers();
    mockGetPermissions.mockClear().mockResolvedValue({ status: 'granted' });
    mockScheduleNotification.mockClear().mockResolvedValue('id');
    mockCancelNotification.mockClear().mockResolvedValue(undefined);
    mockFrom.mockClear();
    mockSelect.mockClear();
    mockEq.mockClear();
    mockSingle.mockReset();
});

describe('scheduleHourlyHoursNotification', () => {
    it('schedules at 18:00 local, one lead day before payday', async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date(2026, 7, 1)); // Aug 1, 2026 — well before payday

        await scheduleHourlyHoursNotification(new Date(2026, 7, 21), 1); // payday Aug 21

        expect(mockScheduleNotification).toHaveBeenCalledTimes(1);
        const call = mockScheduleNotification.mock.calls[0][0] as any;
        expect(call.identifier).toBe('hourly_hours_prompt');
        expect(call.content.data).toEqual({ action: 'hourly_hours_prompt' });
        const fireDate: Date = call.trigger.date;
        expect(fireDate.getFullYear()).toBe(2026);
        expect(fireDate.getMonth()).toBe(7); // August
        expect(fireDate.getDate()).toBe(20); // one lead day before the 21st
        expect(fireDate.getHours()).toBe(18);
        expect(fireDate.getMinutes()).toBe(0);
        expect(fireDate.getSeconds()).toBe(0);
    });

    it('cancels any previously-scheduled hourly reminder before scheduling the new one', async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date(2026, 7, 1));

        await scheduleHourlyHoursNotification(new Date(2026, 7, 21), 1);

        expect(mockCancelNotification).toHaveBeenCalledWith('hourly_hours_prompt');
        // Cancel must happen before the new schedule call.
        const cancelOrder = mockCancelNotification.mock.invocationCallOrder[0];
        const scheduleOrder = mockScheduleNotification.mock.invocationCallOrder[0];
        expect(cancelOrder).toBeLessThan(scheduleOrder);
    });

    it('does not schedule when the lead-day trigger has already passed', async () => {
        jest.useFakeTimers();
        // "Now" is already past 18:00 on the lead day (Aug 20, 19:00).
        jest.setSystemTime(new Date(2026, 7, 20, 19, 0, 0));

        await scheduleHourlyHoursNotification(new Date(2026, 7, 21), 1);

        expect(mockScheduleNotification).not.toHaveBeenCalled();
    });

    it('does not schedule without notification permission', async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date(2026, 7, 1));
        mockGetPermissions.mockResolvedValue({ status: 'denied' });

        await scheduleHourlyHoursNotification(new Date(2026, 7, 21), 1);

        expect(mockScheduleNotification).not.toHaveBeenCalled();
    });

    it('honours a zero lead-day (reminder fires on payday itself)', async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date(2026, 7, 1));

        await scheduleHourlyHoursNotification(new Date(2026, 7, 21), 0);

        const call = mockScheduleNotification.mock.calls[0][0] as any;
        const fireDate: Date = call.trigger.date;
        expect(fireDate.getDate()).toBe(21);
    });
});

describe('cancelHourlyHoursNotification', () => {
    it('cancels the hourly-hours identifier', async () => {
        await cancelHourlyHoursNotification();
        expect(mockCancelNotification).toHaveBeenCalledWith('hourly_hours_prompt');
    });
});

describe('rescheduleSavedIncomeNotification (permission granted after setup)', () => {
    it('restores the hourly reminder for an hourly profile with the reminder enabled', async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date(2026, 7, 1));
        mockSingle.mockResolvedValue({
            data: {
                next_payday: '2026-08-21',
                income_pay_type: 'hourly',
                hours_prompt_enabled: true,
                hours_prompt_lead_days: 1,
                income_amount: 300,
                monthly_income: 1299.9,
                currency_symbol: '£',
            },
        });

        await rescheduleSavedIncomeNotification('user-1');

        // Hourly branch cancels any stray fixed-payday push, then schedules the
        // hourly reminder — never both kinds active at once.
        expect(mockCancelNotification).toHaveBeenCalledWith('payday_notification');
        expect(mockScheduleNotification).toHaveBeenCalledTimes(1);
        const call = mockScheduleNotification.mock.calls[0][0] as any;
        expect(call.identifier).toBe('hourly_hours_prompt');
        const fireDate: Date = call.trigger.date;
        expect(fireDate.getDate()).toBe(20); // one lead day before Aug 21
        expect(fireDate.getHours()).toBe(18);
    });

    it('does not restore the reminder for an hourly profile that has it disabled', async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date(2026, 7, 1));
        mockSingle.mockResolvedValue({
            data: {
                next_payday: '2026-08-21',
                income_pay_type: 'hourly',
                hours_prompt_enabled: false,
                hours_prompt_lead_days: 1,
                currency_symbol: '£',
            },
        });

        await rescheduleSavedIncomeNotification('user-1');

        expect(mockScheduleNotification).not.toHaveBeenCalled();
        expect(mockCancelNotification).toHaveBeenCalledWith('hourly_hours_prompt');
    });

    it('restores the fixed midnight payday push for a fixed-income profile, never the hourly reminder', async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date(2026, 7, 1));
        mockSingle.mockResolvedValue({
            data: {
                next_payday: '2026-08-21',
                income_pay_type: 'fixed',
                income_amount: 3000,
                monthly_income: 3000,
                currency_symbol: '£',
            },
        });

        await rescheduleSavedIncomeNotification('user-1');

        expect(mockCancelNotification).toHaveBeenCalledWith('hourly_hours_prompt');
        expect(mockScheduleNotification).toHaveBeenCalledTimes(1);
        expect((mockScheduleNotification.mock.calls[0][0] as any).identifier).toBe('payday_notification');
    });

    it('cancels both reminder kinds when there is no saved next_payday', async () => {
        mockSingle.mockResolvedValue({ data: { next_payday: null } });

        await rescheduleSavedIncomeNotification('user-1');

        expect(mockCancelNotification).toHaveBeenCalledWith('payday_notification');
        expect(mockCancelNotification).toHaveBeenCalledWith('hourly_hours_prompt');
        expect(mockScheduleNotification).not.toHaveBeenCalled();
    });

    describe('an income mode with no paydays has no payday alert to restore', () => {
        const saved = (income_mode: string | null) => ({
            data: {
                next_payday: '2026-08-21', income_pay_type: 'fixed', income_amount: 3000, monthly_income: 3000,
                currency_symbol: '£', income_mode,
            },
        });

        it.each(['none', 'irregular'])("income_mode '%s': cancels both reminder kinds and schedules nothing", async (mode) => {
            jest.useFakeTimers();
            jest.setSystemTime(new Date(2026, 7, 1));
            mockSingle.mockResolvedValue(saved(mode));

            await rescheduleSavedIncomeNotification('user-1');

            expect(mockCancelNotification).toHaveBeenCalledWith('payday_notification');
            expect(mockCancelNotification).toHaveBeenCalledWith('hourly_hours_prompt');
            expect(mockScheduleNotification).not.toHaveBeenCalled();
        });

        it.each(['salary', 'student', 'allowance', 'unset', null])("income_mode %p still gets its midnight payday push", async (mode) => {
            jest.useFakeTimers();
            jest.setSystemTime(new Date(2026, 7, 1));
            mockSingle.mockResolvedValue(saved(mode));

            await rescheduleSavedIncomeNotification('user-1');

            expect(mockScheduleNotification).toHaveBeenCalledTimes(1);
            expect((mockScheduleNotification.mock.calls[0][0] as any).identifier).toBe('payday_notification');
        });

        it('a database without income_mode reads again without it and still restores the push', async () => {
            jest.useFakeTimers();
            jest.setSystemTime(new Date(2026, 7, 1));
            mockSingle
                .mockResolvedValueOnce({ data: null, error: { code: '42703', message: 'column profiles.income_mode does not exist' } })
                .mockResolvedValueOnce({ data: saved(null).data });

            await rescheduleSavedIncomeNotification('user-1');

            expect(mockSelect).toHaveBeenCalledTimes(2);
            expect((mockSelect.mock.calls[0] as unknown[])[0]).toContain('income_mode');
            expect((mockSelect.mock.calls[1] as unknown[])[0]).not.toContain('income_mode');
            expect(mockScheduleNotification).toHaveBeenCalledTimes(1);
        });
    });

    describe('idempotent, and it never acts on a failed read', () => {
        it('calling it twice replaces the alert: each call cancels then schedules the SAME identifier', async () => {
            jest.useFakeTimers();
            jest.setSystemTime(new Date(2026, 7, 1));
            mockSingle.mockResolvedValue({
                data: { next_payday: '2026-08-21', income_pay_type: 'fixed', income_amount: 3000, monthly_income: 3000, currency_symbol: '£', income_mode: 'salary' },
            });

            await rescheduleSavedIncomeNotification('user-1');
            await rescheduleSavedIncomeNotification('user-1');

            const scheduled = mockScheduleNotification.mock.calls.map((c) => (c[0] as any).identifier);
            expect(scheduled).toEqual(['payday_notification', 'payday_notification']);
            // The scheduler cancels its own identifier first, so the second call replaces the first.
            const paydayCancels = mockCancelNotification.mock.calls.filter((c) => c[0] === 'payday_notification').length;
            expect(paydayCancels).toBe(2);
        });

        it('a profile read that fails (twice) leaves every alert as it is', async () => {
            mockSingle.mockResolvedValue({ data: null, error: { code: '08006', message: 'network connection lost' } });

            await rescheduleSavedIncomeNotification('user-1');

            expect(mockSelect).toHaveBeenCalledTimes(2);
            expect(mockCancelNotification).not.toHaveBeenCalled();
            expect(mockScheduleNotification).not.toHaveBeenCalled();
        });
    });
});
