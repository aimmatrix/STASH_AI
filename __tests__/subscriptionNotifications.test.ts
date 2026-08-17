jest.mock('expo-notifications', () => ({
    setNotificationHandler: jest.fn(),
    SchedulableTriggerInputTypes: { DATE: 'date' },
    scheduleNotificationAsync: jest.fn(),
    cancelScheduledNotificationAsync: jest.fn(),
    getPermissionsAsync: jest.fn(),
    requestPermissionsAsync: jest.fn(),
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

import {
    bodyForSubscriptionReminder24h,
    bodyForSubscriptionReminder48h,
    bodyForTrialEndingReminder1d,
    bodyForTrialEndingReminder3d,
    chargedFromClause,
} from '../lib/subscriptionNotifications';

describe('subscription reminder copy', () => {
    it('omits the account clause when none is known', () => {
        expect(chargedFromClause(null)).toBe('');
        expect(chargedFromClause('  ')).toBe('');
        expect(bodyForSubscriptionReminder48h('Netflix', '£', 15.99)).toBe(
            '📅 Netflix will charge £15.99 in 2 days. Check your Safe-to-Spend.',
        );
    });

    it('names the paying account in 48h and 24h reminders', () => {
        expect(chargedFromClause('Monzo')).toBe(' from Monzo');
        expect(bodyForSubscriptionReminder48h('Netflix', '£', 15.99, 'Monzo')).toBe(
            '📅 Netflix will charge £15.99 from Monzo in 2 days. Check your Safe-to-Spend.',
        );
        expect(bodyForSubscriptionReminder24h('Spotify', '£', 9.99, 'Revolut')).toBe(
            '⏰ Final reminder: Spotify charges £9.99 from Revolut tomorrow. Make sure you\'re covered.',
        );
    });

    it('names the paying account on free-trial conversion reminders', () => {
        expect(bodyForTrialEndingReminder3d('Disney+', '£', 7.99, 'Monzo')).toContain('from Monzo');
        expect(bodyForTrialEndingReminder1d('Disney+', '£', 7.99, 'Monzo')).toContain('from Monzo');
        expect(bodyForTrialEndingReminder3d('Disney+', '£', 7.99)).not.toContain('from ');
    });
});
