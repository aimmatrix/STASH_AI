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

// lib/notificationPermission → lib/analytics → posthog-react-native, which
// cannot load under jest.
jest.mock('../lib/analytics', () => ({ setPersonProps: jest.fn() }));

import * as Notifications from 'expo-notifications';
import {
    areNotificationsEnabled,
    bodyForSubscriptionReminder24h,
    bodyForSubscriptionReminder48h,
    bodyForTrialEndingReminder1d,
    bodyForTrialEndingReminder3d,
    chargedFromClause,
    requestNotificationPermissions,
} from '../lib/subscriptionNotifications';

const getPerms = Notifications.getPermissionsAsync as jest.Mock;
const requestPerms = Notifications.requestPermissionsAsync as jest.Mock;

const FULL = { status: 'granted', granted: true, ios: { status: 2 } };
const QUIET = { status: 'undetermined', granted: false, ios: { status: 3 } };
const NONE = { status: 'undetermined', granted: false, ios: { status: 0 } };
const DENIED = { status: 'denied', granted: false, ios: { status: 1 } };

describe('subscription reminder permission', () => {
    beforeEach(() => {
        getPerms.mockReset();
        requestPerms.mockReset();
    });

    it('needs full permission: quiet (iOS provisional) would show merchant and amount in Notification Centre', async () => {
        getPerms.mockResolvedValue(QUIET);
        await expect(areNotificationsEnabled()).resolves.toBe(false);
        getPerms.mockResolvedValue(FULL);
        await expect(areNotificationsEnabled()).resolves.toBe(true);
    });

    it('a quiet user asked for full permission who says yes is enabled', async () => {
        getPerms.mockResolvedValue(QUIET);
        requestPerms.mockResolvedValue(FULL);
        await expect(requestNotificationPermissions()).resolves.toBe(true);
    });

    it('a request that leaves the state quiet is not enabled (the reminders would not be scheduled)', async () => {
        getPerms.mockResolvedValue(QUIET);
        requestPerms.mockResolvedValue(QUIET);
        await expect(requestNotificationPermissions()).resolves.toBe(false);
    });

    it('is not enabled when never asked or denied', async () => {
        getPerms.mockResolvedValue(NONE);
        await expect(areNotificationsEnabled()).resolves.toBe(false);
        getPerms.mockResolvedValue(DENIED);
        await expect(areNotificationsEnabled()).resolves.toBe(false);
    });

    it('a quiet user asked for full permission who declines stops being able to deliver', async () => {
        getPerms.mockResolvedValue(QUIET);
        requestPerms.mockResolvedValue(DENIED);
        await expect(requestNotificationPermissions()).resolves.toBe(false);
        expect(requestPerms).toHaveBeenCalledWith({ ios: { allowAlert: true, allowBadge: true, allowSound: true } });
    });

    it('returns true without prompting when full permission is already held', async () => {
        getPerms.mockResolvedValue(FULL);
        await expect(requestNotificationPermissions()).resolves.toBe(true);
        expect(requestPerms).not.toHaveBeenCalled();
    });

    it('never re-prompts a denied user', async () => {
        getPerms.mockResolvedValue(DENIED);
        await expect(requestNotificationPermissions()).resolves.toBe(false);
        expect(requestPerms).not.toHaveBeenCalled();
    });
});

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
