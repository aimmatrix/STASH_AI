/**
 * `offering` rides on paywall_viewed, subscription_started and free_trial_started
 * (same value as `arm`: the RevenueCat offering id served). It was null on every
 * event in the 30 days to 10 Oct 2026 because only `arm` was ever sent.
 */
jest.mock('../lib/posthog', () => ({
    posthog: { capture: jest.fn(), identify: jest.fn(), reset: jest.fn(), screen: jest.fn() },
}));
import { Analytics } from '../lib/analytics';
const { posthog } = require('../lib/posthog') as { posthog: { capture: jest.Mock } };
const lastProps = () => posthog.capture.mock.calls.at(-1)?.[1] as Record<string, unknown>;
beforeEach(() => posthog.capture.mockClear());

test('paywall_viewed: offering mirrors the served arm; trigger is always present', () => {
    Analytics.paywallViewed({ trigger: 'value_moment', arm: 'monthly_only' });
    expect(posthog.capture.mock.calls.at(-1)?.[0]).toBe('paywall_viewed');
    expect(lastProps()).toMatchObject({ trigger: 'value_moment', arm: 'monthly_only', offering: 'monthly_only' });
});

test('paywall_viewed: an explicit offering wins; none at all is null, not missing', () => {
    Analytics.paywallViewed({ trigger: 'x', arm: 'a', offering: 'b' });
    expect(lastProps().offering).toBe('b');
    Analytics.paywallViewed({ trigger: 'x', offering: null, offering_status: 'unavailable' });
    expect(lastProps()).toMatchObject({ offering: null, offering_status: 'unavailable' });
});

test('conversion events carry the same offering', () => {
    Analytics.subscriptionStarted({ product_id: 'stash_ai_pro_monthly', price: 6.99, arm: 'default', trigger: 'pot_limit' });
    // source 'client' (schema 2): billing truth is the webhook's subscription_started.
    expect(lastProps()).toMatchObject({ arm: 'default', offering: 'default', trigger: 'pot_limit', source: 'client' });
    expect(lastProps()).not.toHaveProperty('price'); // client events still never carry a price
    Analytics.freeTrialStarted({ arm: 'default', trigger: 'pot_limit', trial_length: 7 });
    expect(lastProps()).toMatchObject({ offering: 'default', trigger: 'pot_limit', source: 'client' });
});

test('paywall_viewed: the route under the paywall ships as route_pattern only (schema 2)', () => {
    Analytics.paywallViewed({ trigger: 'upgrade', route_pattern: '/goals/:id' });
    expect(lastProps()).toMatchObject({ route_pattern: '/goals/:id' });
    expect(lastProps()).not.toHaveProperty('route');
});
