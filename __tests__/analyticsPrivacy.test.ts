/**
 * __tests__/analyticsPrivacy.test.ts
 *
 * Guards the PostHog privacy policy in lib/analytics.ts: exact monetary
 * amounts, merchant/pot/goal names, and direct PII (email, price) must never
 * reach PostHog. Event builders band amounts via amountBand() and drop
 * free-text/PII props before calling posthog.capture().
 *
 * lib/posthog.ts constructs a real PostHog client at import time (pulls in
 * expo-constants/native modules) — mocked here so only lib/analytics.ts's
 * own logic runs (see repo memory: jest expo-modules-core load crash).
 */

// jest.mock() factories are hoisted above top-level const declarations, so a
// mock fn declared outside the factory would be `undefined` when the factory
// first runs. Create the mock INSIDE the factory instead, and pull a
// reference back out via require() after the mock registry is set up.
jest.mock('../lib/posthog', () => ({
    posthog: { capture: jest.fn(), identify: jest.fn(), reset: jest.fn(), screen: jest.fn() },
}));

import { Analytics, amountBand, screen as trackScreen } from '../lib/analytics';
import { featureForScreen } from '../lib/analyticsFeatures';
const { posthog: mockPosthog } = require('../lib/posthog') as {
    posthog: { capture: jest.Mock; screen: jest.Mock };
};
const mockCapture = mockPosthog.capture;
const mockScreen = mockPosthog.screen;

// track() stamps `feature` / `feature_area` from lib/analyticsFeatures.json on
// every event (covered by analyticsFeatures.test.ts). Strip them here so the
// exact-shape privacy assertions below stay about the builder's own props.
function stripFeatureStamp(props: Record<string, unknown>): Record<string, unknown> {
    const { feature: _f, feature_area: _a, ...rest } = props;
    return rest;
}

beforeEach(() => {
    mockCapture.mockClear();
    mockScreen.mockClear();
});

describe('screen() never sends a handle, invite code or id in the screen name', () => {
    test('add-friend handle becomes :code and still maps to its feature', () => {
        trackScreen('/add-friend/alice.smith', { previous_screen: '/join/AB12CD' });
        expect(mockScreen).toHaveBeenCalledTimes(1);
        const [name, props] = mockScreen.mock.calls[0] as [string, Record<string, unknown>];
        expect(name).toBe('/add-friend/:code');
        expect(props.previous_screen).toBe('/join/:code');
        expect(props.feature).not.toBe('other');
        expect(JSON.stringify(mockScreen.mock.calls)).not.toMatch(/alice|AB12CD/);
    });

    test('uuids, numeric ids, query strings and a null previous screen', () => {
        trackScreen('/goals/3f2b8c1e-9d4a-4b7e-8a1c-0123456789ab?ref=x', { previous_screen: null });
        const [name, props] = mockScreen.mock.calls[0] as [string, Record<string, unknown>];
        expect(name).toBe('/goals/:id');
        expect(props.previous_screen).toBeNull();
        expect(props.feature).toBe(featureForScreen('/goals/:id'));
    });

    test('a plain route and route param values are unchanged / never sent', () => {
        trackScreen('/assistant/atlas', { params: { email: 'me@x.com' } });
        const [name, props] = mockScreen.mock.calls[0] as [string, Record<string, unknown>];
        expect(name).toBe('/assistant/atlas');
        expect(props.param_keys).toEqual(['email']);
        expect(JSON.stringify(mockScreen.mock.calls)).not.toContain('me@x.com');
    });
});

describe('amountBand', () => {
    test.each([
        [0, '0'],
        [9.99, '<10'],
        [10, '10-50'],
        [49.99, '10-50'],
        [50, '50-100'],
        [99.99, '50-100'],
        [100, '100-500'],
        [499.99, '100-500'],
        [500, '500+'],
        [-49.99, '10-50'], // absolute value, sign ignored
    ])('bands %p as %p', (input, expected) => {
        expect(amountBand(input)).toBe(expected);
    });
});

describe('Analytics event builders never leak amount/merchant/price/email', () => {
    test('transactionLogged bands the amount and drops no other prop leakage', () => {
        Analytics.transactionLogged({ category: 'Food', amount: 12.5, currency: '£' });

        expect(mockCapture).toHaveBeenCalledTimes(1);
        const [event, rawProps] = mockCapture.mock.calls[0];
        const props = stripFeatureStamp(rawProps);
        expect(event).toBe('transaction_logged');
        expect(props).toEqual({ category: 'Food', amount_band: '10-50', currency: '£' });
        expect(props).not.toHaveProperty('amount');
        expect(props).not.toHaveProperty('merchant');
        expect(props).not.toHaveProperty('price');
        expect(props).not.toHaveProperty('email');
    });

    test('potDeposited bands the amount and removes pot_name', () => {
        Analytics.potDeposited({ amount: 250, pot_name: 'Holiday Fund' });

        const [event, rawProps] = mockCapture.mock.calls[0];
        const props = stripFeatureStamp(rawProps);
        expect(event).toBe('pot_deposited');
        expect(props).toEqual({ amount_band: '100-500' });
        expect(props).not.toHaveProperty('pot_name');
        expect(props).not.toHaveProperty('amount');
    });

    test('potWithdrawn bands the amount and removes pot_name', () => {
        Analytics.potWithdrawn({ amount: 5, pot_name: 'Rent', reason: 'emergency' });

        const [, rawProps] = mockCapture.mock.calls[0];
        const props = stripFeatureStamp(rawProps);
        expect(props).toEqual({ amount_band: '<10', reason: 'emergency' });
        expect(props).not.toHaveProperty('pot_name');
        expect(props).not.toHaveProperty('amount');
    });

    test('goalCreated bands target_amount', () => {
        Analytics.goalCreated({ is_shared: false, has_target_date: true, target_amount: 1000 });

        const [, rawProps] = mockCapture.mock.calls[0];
        const props = stripFeatureStamp(rawProps);
        // `priority` is a high/medium/low label, not user data — it defaults to
        // 'medium' when the caller omits it so the prop is never undefined.
        expect(props).toEqual({
            is_shared: false,
            has_target_date: true,
            target_amount_band: '500+',
            priority: 'medium',
        });
        expect(props).not.toHaveProperty('target_amount');
    });

    test('goalCreated forwards an explicit priority', () => {
        Analytics.goalCreated({ is_shared: false, has_target_date: false, target_amount: 20, priority: 'high' });

        const [, rawProps] = mockCapture.mock.calls[0];
        const props = stripFeatureStamp(rawProps);
        expect(props).toMatchObject({ priority: 'high' });
    });

    test('eventCreated bands the amount and never ships the event name or exact date', () => {
        Analytics.eventCreated({ template: 'festival', weeks_out: '3-8', amount: 240, priority: 'high' });

        const [event, rawProps] = mockCapture.mock.calls[0];
        const props = stripFeatureStamp(rawProps);
        expect(event).toBe('event_created');
        // `weeks_out` is already a band from weeksOutBand(); the template id is a
        // fixed enum, not user text.
        expect(props).toEqual({
            template: 'festival',
            weeks_out: '3-8',
            band_v: 2,
            amount_band: '100-500',
            priority: 'high',
        });
        expect(props).not.toHaveProperty('amount');
        expect(props).not.toHaveProperty('name');
        expect(props).not.toHaveProperty('event_date');
    });

    test('eventCompleted rounds funded_pct and carries no amounts', () => {
        Analytics.eventCompleted({ funded_pct: 83.4, had_leftover: true });

        const [event, rawProps] = mockCapture.mock.calls[0];
        const props = stripFeatureStamp(rawProps);
        expect(event).toBe('event_completed');
        expect(props).toEqual({ funded_pct: 85, had_leftover: true });
    });

    test('subscriptionStarted removes price entirely', () => {
        Analytics.subscriptionStarted({ product_id: 'pro_monthly', price: 4.99, arm: 'default', trigger: 'upgrade' });

        const [event, rawProps] = mockCapture.mock.calls[0];
        const props = stripFeatureStamp(rawProps);
        expect(event).toBe('subscription_started');
        expect(props).toEqual({ product_id: 'pro_monthly', arm: 'default', offering: 'default', trigger: 'upgrade', trial_length: null, plan: null, paid_intro: null });
        expect(props).not.toHaveProperty('price');
    });

    test('subscriptionStarted marks a paid-intro start without sending any price', () => {
        Analytics.subscriptionStarted({ product_id: 'pro_monthly', price: 3.99, paid_intro: true });

        const [, rawProps] = mockCapture.mock.calls[0];
        const props = stripFeatureStamp(rawProps);
        expect(props.paid_intro).toBe(true);
        expect(props).not.toHaveProperty('price');
        expect(JSON.stringify(props)).not.toContain('3.99');
    });

    test('merchantNudgeShown bands est_saving and carries no merchant name', () => {
        Analytics.merchantNudgeShown({ category: 'Subscriptions', est_saving: 15.5 });

        const [, rawProps] = mockCapture.mock.calls[0];
        const props = stripFeatureStamp(rawProps);
        expect(props).toEqual({ category: 'Subscriptions', est_saving_band: '10-50' });
        expect(props).not.toHaveProperty('merchant');
        expect(props).not.toHaveProperty('est_saving');
    });

    test('savePlanCreated bands the amount', () => {
        Analytics.savePlanCreated({ amount: 750, weeks: 12 });

        const [, rawProps] = mockCapture.mock.calls[0];
        const props = stripFeatureStamp(rawProps);
        expect(props).toEqual({ amount_band: '500+', weeks: 12 });
        expect(props).not.toHaveProperty('amount');
    });

    test('roundupSwept bands the amount', () => {
        Analytics.roundupSwept({ amount: 0.25 });

        const [, rawProps] = mockCapture.mock.calls[0];
        const props = stripFeatureStamp(rawProps);
        expect(props).toEqual({ amount_band: '<10' });
        expect(props).not.toHaveProperty('amount');
    });

    test('splitClaimMade drops the free-text item name', () => {
        Analytics.splitClaimMade({ item: 'Chicken Tikka Masala', even: true });

        const [, rawProps] = mockCapture.mock.calls[0];
        const props = stripFeatureStamp(rawProps);
        expect(props).toEqual({ even: true });
        expect(props).not.toHaveProperty('item');
    });

    test('moneyFormAtlasDeepDive only carries the section slug — no seeded question text', () => {
        Analytics.moneyFormAtlasDeepDive({ section: 'today' });

        const [event, rawProps] = mockCapture.mock.calls[0];
        const props = stripFeatureStamp(rawProps);
        expect(event).toBe('money_form_atlas_deep_dive');
        expect(props).toEqual({ section: 'today' });
        expect(props).not.toHaveProperty('seed');
        expect(props).not.toHaveProperty('amount');
    });
});
