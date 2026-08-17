import {
    shortAccountName,
    unwrapEmbeddedAccount,
} from '../lib/accountOptions';
import { hydrateSubscriptionSource } from '../lib/subscriptionDetector';

jest.mock('../lib/supabase', () => ({
    supabase: { from: jest.fn(), auth: { getUser: jest.fn() } },
}));

jest.mock('../lib/subscriptionNotifications', () => ({
    scheduleSubscriptionReminder: jest.fn(),
    scheduleFreeTrialEndingReminder: jest.fn(),
}));

jest.mock('../lib/analytics', () => ({
    Analytics: { subscriptionDetected: jest.fn() },
}));

describe('shortAccountName', () => {
    it('prefers account_name then card_name', () => {
        expect(shortAccountName({ account_name: 'Monzo', card_name: 'Visa' })).toBe('Monzo');
        expect(shortAccountName({ account_name: '  ', card_name: 'Revolut' })).toBe('Revolut');
        expect(shortAccountName(null)).toBeNull();
    });
});

describe('unwrapEmbeddedAccount', () => {
    it('accepts an object or a one-item array', () => {
        expect(unwrapEmbeddedAccount({ account_name: 'Monzo' })).toEqual({ account_name: 'Monzo' });
        expect(unwrapEmbeddedAccount([{ account_name: 'Revolut' }])).toEqual({ account_name: 'Revolut' });
        expect(unwrapEmbeddedAccount([])).toBeNull();
        expect(unwrapEmbeddedAccount(null)).toBeNull();
    });
});

describe('hydrateSubscriptionSource', () => {
    it('copies the paying account name onto the subscription row', () => {
        const sub = hydrateSubscriptionSource({
            id: 's1',
            merchant: 'Netflix',
            source_bank_account_id: 'acc-1',
            source_account: { account_name: 'Monzo', card_name: null },
        });
        expect(sub.source_bank_account_id).toBe('acc-1');
        expect(sub.source_account_name).toBe('Monzo');
    });
});
