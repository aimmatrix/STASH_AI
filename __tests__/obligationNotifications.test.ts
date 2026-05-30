jest.mock('expo-notifications', () => ({
    SchedulableTriggerInputTypes: { DATE: 'date' },
    scheduleNotificationAsync: jest.fn(),
    cancelScheduledNotificationAsync: jest.fn(),
}));

jest.mock('react-native', () => ({
    Platform: { OS: 'ios' },
}));

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getUser: jest.fn() },
        from: jest.fn(),
    },
}));

jest.mock('../lib/subscriptionNotifications', () => ({
    areNotificationsEnabled: jest.fn(),
    requestNotificationPermissions: jest.fn(),
}));

import {
    bodyForObligationReminder,
    computeReminderTrigger,
    normalizeLeadDays,
    obligationReminderIdentifier,
    titleForObligationReminder,
} from '../lib/obligationNotifications';

describe('obligationNotifications', () => {
    it('builds stable notification identifiers', () => {
        expect(obligationReminderIdentifier('abc', 7)).toBe('obligation_reminder_abc_7');
    });

    it('normalizes lead days and falls back to defaults', () => {
        expect(normalizeLeadDays([1, 7, 1, 99])).toEqual([7, 1]);
        expect(normalizeLeadDays([])).toEqual([7, 3, 1, 0]);
    });

    it('computes 9am local trigger on due date minus lead days', () => {
        const now = new Date(2026, 4, 1, 8, 0, 0, 0); // May 1 2026 08:00
        const trigger = computeReminderTrigger('2026-05-08', 7, now);
        expect(trigger).not.toBeNull();
        expect(trigger!.getFullYear()).toBe(2026);
        expect(trigger!.getMonth()).toBe(4);
        expect(trigger!.getDate()).toBe(1);
        expect(trigger!.getHours()).toBe(9);
    });

    it('returns null when reminder time is in the past', () => {
        const now = new Date(2026, 4, 10, 10, 0, 0, 0);
        expect(computeReminderTrigger('2026-05-08', 7, now)).toBeNull();
    });

    it('formats titles and bodies by lead window', () => {
        expect(titleForObligationReminder(0)).toBe('Bill due today');
        expect(titleForObligationReminder(1)).toBe('Bill due tomorrow');
        expect(titleForObligationReminder(7)).toBe('Bill due in 7 days');
        expect(bodyForObligationReminder('Council tax', 240, 'GBP', 3)).toContain('Council tax');
        expect(bodyForObligationReminder('Council tax', 240, 'GBP', 3)).toContain('3 days');
    });
});
