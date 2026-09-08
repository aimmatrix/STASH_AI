/**
 * __tests__/subscriptionDisplayName.test.ts
 *
 * Bills & Subscriptions showed blank rows for subscriptions whose writer set
 * `name` but not `merchant` (three live rows: Rent, giffgaff, Amazon Prime
 * Student). The hydrator every list goes through must never yield an empty
 * merchant, and the single insert path must refuse a blank name.
 */

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getUser: jest.fn(async () => ({ data: { user: null } })) },
        from: jest.fn(),
    },
}));
jest.mock('../lib/subscriptionNotifications', () => ({
    scheduleSubscriptionReminder: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../lib/analytics', () => ({
    track: jest.fn(),
    Analytics: { subscriptionDetected: jest.fn(), subscriptionConfirmed: jest.fn() },
}));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import {
    confirmSubscription,
    hydrateSubscriptionSource,
    subscriptionDisplayName,
} from '../lib/subscriptionDetector';
import { supabase } from '../lib/supabase';

describe('subscriptionDisplayName', () => {
    it('prefers merchant when present', () => {
        expect(subscriptionDisplayName({ merchant: 'Spotify', name: 'Music' })).toBe('Spotify');
    });

    it('falls back to name when merchant is null or whitespace', () => {
        expect(subscriptionDisplayName({ merchant: null, name: 'Rent' })).toBe('Rent');
        expect(subscriptionDisplayName({ merchant: '   ', name: 'giffgaff' })).toBe('giffgaff');
    });

    it('never returns an empty string', () => {
        expect(subscriptionDisplayName({ merchant: null, name: null })).toBe('Subscription');
        expect(subscriptionDisplayName({})).toBe('Subscription');
    });
});

describe('hydrateSubscriptionSource', () => {
    it('fills merchant from name so every list renders a title', () => {
        const row = hydrateSubscriptionSource({
            id: 's1',
            name: 'Amazon Prime Student',
            merchant: null,
            amount: 4.49,
            cycle: 'monthly',
            source_account: null,
        });
        expect(row.merchant).toBe('Amazon Prime Student');
        expect(row.source_bank_account_id).toBeNull();
    });
});

describe('confirmSubscription', () => {
    it('refuses a blank name before touching auth or the database', async () => {
        const ok = await confirmSubscription('   ', 9.99, 'Subscriptions', 1, 'monthly');
        expect(ok).toBe(false);
        expect(supabase.auth.getUser).not.toHaveBeenCalled();
        expect(supabase.from).not.toHaveBeenCalled();
    });
});
