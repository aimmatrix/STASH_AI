/**
 * __tests__/appsflyerEvents.test.ts
 *
 * Guards the AppsFlyer mirror in lib/analytics.ts. Two things matter and are
 * easy to break silently:
 *
 *   1. Only the acquisition-channel events reach AppsFlyer. It is not a second
 *      product-analytics warehouse — a broad mirror would leak the long tail of
 *      product events (and their props) to an ad-attribution vendor.
 *   2. Revenue goes to AppsFlyer and ONLY to AppsFlyer. PostHog must keep
 *      receiving subscription_started without a price (see analyticsPrivacy).
 *
 * lib/posthog.ts and lib/appsflyer.ts both touch native modules at import time,
 * so both are mocked (see repo memory: jest expo-modules-core load crash).
 */

jest.mock('../lib/posthog', () => ({
    posthog: { capture: jest.fn(), identify: jest.fn(), reset: jest.fn() },
}));

jest.mock('../lib/appsflyer', () => ({
    isAppsFlyerConfigured: () => true,
    logAppsFlyerEvent: jest.fn(),
    setAppsFlyerCustomerUserId: jest.fn(),
    initAppsFlyer: jest.fn(),
}));

import { Analytics, identifyUser, track } from '../lib/analytics';
import { APPSFLYER_MIRRORED_EVENTS, appsFlyerEventFor } from '../lib/appsflyerEvents';

const { logAppsFlyerEvent: mockLog, setAppsFlyerCustomerUserId: mockSetCuid } =
    require('../lib/appsflyer') as {
        logAppsFlyerEvent: jest.Mock;
        setAppsFlyerCustomerUserId: jest.Mock;
    };
const { posthog: mockPosthog } = require('../lib/posthog') as { posthog: { capture: jest.Mock } };

beforeEach(() => {
    mockLog.mockClear();
    mockSetCuid.mockClear();
    mockPosthog.capture.mockClear();
});

describe('appsFlyerEventFor', () => {
    test('maps sign_up to the standard registration event with its method', () => {
        expect(appsFlyerEventFor('sign_up', { method: 'apple' })).toEqual({
            eventName: 'af_complete_registration',
            eventValues: { af_registration_method: 'apple' },
        });
    });

    test('maps activation to an achievement carrying the first action', () => {
        expect(appsFlyerEventFor('activated', { first_action: 'transaction' })).toEqual({
            eventName: 'af_achievement_unlocked',
            eventValues: { af_description: 'transaction' },
        });
    });

    test('returns null for events that are not channel events', () => {
        for (const event of ['transaction_logged', 'pot_deposited', 'chat_message_sent']) {
            expect(appsFlyerEventFor(event, { amount_band: '10-50' })).toBeNull();
        }
    });

    test('the mirrored set stays small and intentional', () => {
        expect(APPSFLYER_MIRRORED_EVENTS.sort()).toEqual([
            'activated',
            'free_trial_started',
            'onboarding_completed',
            'paywall_viewed',
            'sign_up',
        ]);
    });

    test('tolerates missing props rather than throwing', () => {
        expect(appsFlyerEventFor('paywall_viewed', undefined)).toEqual({
            eventName: 'af_content_view',
            eventValues: { af_content_type: 'paywall', af_content_id: null },
        });
    });
});

describe('track() mirror', () => {
    test('forwards a mapped event to AppsFlyer', () => {
        track('paywall_viewed', { trigger: 'atlas_limit' });
        expect(mockLog).toHaveBeenCalledWith('af_content_view', {
            af_content_type: 'paywall',
            af_content_id: 'atlas_limit',
        });
    });

    test('does not forward unmapped events', () => {
        track('transaction_logged', { category: 'Food', amount_band: '10-50' });
        expect(mockLog).not.toHaveBeenCalled();
    });
});

describe('subscription revenue', () => {
    test('price reaches AppsFlyer', () => {
        Analytics.subscriptionStarted({
            product_id: 'stash_pro_monthly',
            price: 4.99,
            currency: 'GBP',
            arm: 'default',
            trigger: 'upgrade',
        });
        expect(mockLog).toHaveBeenCalledWith('af_subscribe', {
            af_revenue: 4.99,
            af_currency: 'GBP',
            af_content_id: 'stash_pro_monthly',
            af_quantity: 1,
        });
    });

    test('a paid intro start reports the first charge (the intro price) as the revenue', () => {
        Analytics.subscriptionStarted({
            product_id: 'stash_pro_monthly',
            price: 3.99,
            currency: 'GBP',
            paid_intro: true,
        });
        expect(mockLog).toHaveBeenCalledWith('af_subscribe', {
            af_revenue: 3.99,
            af_currency: 'GBP',
            af_content_id: 'stash_pro_monthly',
            af_quantity: 1,
        });
    });

    test('price still never reaches PostHog', () => {
        Analytics.subscriptionStarted({ product_id: 'stash_pro_monthly', price: 4.99, currency: 'GBP' });
        const [, props] = mockPosthog.capture.mock.calls[0];
        expect(props).not.toHaveProperty('price');
        expect(props).not.toHaveProperty('currency');
        expect(JSON.stringify(props)).not.toContain('4.99');
    });
});

describe('identify', () => {
    test('sets the same user id as the AppsFlyer customer user id', () => {
        identifyUser('user-123', { plan: 'pro' });
        expect(mockSetCuid).toHaveBeenCalledWith('user-123');
    });
});
