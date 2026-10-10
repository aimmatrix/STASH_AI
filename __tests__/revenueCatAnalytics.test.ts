/**
 * Server-side billing analytics: every RevenueCat event type that matters becomes
 * exactly the PostHog events below, with the product, store, period, price +
 * currency and environment, keyed on OUR user id, and nothing else financial.
 */
import {
    analyticsProps, appUserIdKind, captureBody, deterministicUuid, eventPrice, ledgerPayload,
    subscriptionAnalyticsEvents,
} from '../supabase/functions/_shared/revenueCatAnalytics';

const base = {
    id: 'ev-1', app_user_id: '11111111-1111-4111-8111-111111111111', product_id: 'stash_ai_pro_monthly',
    environment: 'PRODUCTION', store: 'APP_STORE', period_type: 'NORMAL', currency: 'GBP',
    price_in_purchased_currency: 6.99, price: 9.1, event_timestamp_ms: Date.parse('2026-10-03T10:00:00Z'),
};
const names = (type: string, extra: object = {}) => subscriptionAnalyticsEvents(type, { ...base, type, ...extra }).map(e => e.name);

describe('event type -> PostHog events', () => {
    test.each([
        ['INITIAL_PURCHASE', {}, ['subscription_started']],
        ['INITIAL_PURCHASE', { period_type: 'TRIAL' }, ['trial_started', 'subscription_started']],
        ['NON_RENEWING_PURCHASE', { product_id: 'stash_ai_pro_lifetime' }, ['subscription_started']],
        ['RENEWAL', {}, ['subscription_renewed']],
        ['RENEWAL', { is_trial_conversion: true }, ['subscription_renewed', 'trial_converted']],
        ['CANCELLATION', { cancel_reason: 'UNSUBSCRIBE' }, ['subscription_cancelled']],
        ['CANCELLATION', { cancel_reason: 'BILLING_ERROR' }, ['subscription_cancelled']],
        ['CANCELLATION', { cancel_reason: 'CUSTOMER_SUPPORT' }, ['subscription_refunded']],
        ['EXPIRATION', { expiration_reason: 'BILLING_ERROR' }, ['subscription_expired']],
        ['BILLING_ISSUE', {}, ['subscription_billing_issue']],
        ['PRODUCT_CHANGE', { new_product_id: 'stash_ai_pro_yearly' }, ['subscription_product_changed']],
        ['TRANSFER', {}, []],
        ['UNCANCELLATION', {}, []],
        ['SUBSCRIBER_ALIAS', {}, []],
    ])('%s %j', (type, extra, expected) => {
        expect(names(type, extra)).toEqual(expected);
    });

    test('a refund is reported once: never as cancelled AND refunded', () => {
        const refund = names('CANCELLATION', { cancel_reason: 'CUSTOMER_SUPPORT' });
        expect(refund).not.toContain('subscription_cancelled');
    });
});

describe('properties', () => {
    test('the complete set for a production monthly renewal', () => {
        expect(analyticsProps('RENEWAL', { ...base, type: 'RENEWAL' })).toEqual({
            source: 'revenuecat_webhook', rc_event_type: 'RENEWAL', rc_event_id: 'ev-1', environment: 'production',
            product_id: 'stash_ai_pro_monthly', plan: 'monthly', store: 'APP_STORE', period_type: 'NORMAL',
            price: 6.99, currency: 'GBP',
        });
    });

    test('sandbox is labelled so dashboards can exclude it', () => {
        expect(analyticsProps('INITIAL_PURCHASE', { ...base, environment: 'SANDBOX' }).environment).toBe('sandbox');
        expect(analyticsProps('INITIAL_PURCHASE', { ...base, environment: undefined }).environment).toBe('unknown');
    });

    test('plan comes from the product id: yearly, student, lifetime', () => {
        expect(analyticsProps('INITIAL_PURCHASE', { ...base, product_id: 'stash_ai_pro_yearly' }).plan).toBe('yearly');
        expect(analyticsProps('INITIAL_PURCHASE', { ...base, product_id: 'stash_ai_pro_student_annual' }).plan).toBe('student_annual');
        expect(analyticsProps('INITIAL_PURCHASE', { ...base, product_id: 'stash_ai_pro_lifetime' }).plan).toBe('lifetime');
    });

    test('price and currency always travel together; USD is only labelled USD', () => {
        expect(eventPrice(base)).toEqual({ price: 6.99, currency: 'GBP' });
        // NGN purchase: the local price is reported with NGN, not mislabelled as USD or GBP.
        expect(eventPrice({ ...base, currency: 'NGN', price_in_purchased_currency: 9900, price: 6.4 })).toEqual({ price: 9900, currency: 'NGN' });
        // No local price: fall back to RevenueCat's USD figure AND say USD.
        expect(eventPrice({ ...base, price_in_purchased_currency: undefined, currency: 'GBP' })).toEqual({ price: 9.1, currency: 'USD' });
        expect(eventPrice({ id: 'x' })).toBeNull();
        const props = analyticsProps('INITIAL_PURCHASE', { ...base, price_in_purchased_currency: undefined, price: undefined });
        expect(props).not.toHaveProperty('price');
        expect(props).not.toHaveProperty('currency');
    });

    test('a product change carries both products; a cancellation carries its reason', () => {
        const change = analyticsProps('PRODUCT_CHANGE', { ...base, new_product_id: 'stash_ai_pro_yearly' });
        expect(change).toMatchObject({ product_id: 'stash_ai_pro_monthly', new_product_id: 'stash_ai_pro_yearly' });
        expect(analyticsProps('CANCELLATION', { ...base, cancel_reason: 'UNSUBSCRIBE' }).cancel_reason).toBe('UNSUBSCRIBE');
    });

    test('nothing else financial or personal leaks through, even from a noisy payload', () => {
        const noisy = {
            ...base, type: 'RENEWAL', subscriber_attributes: { $email: { value: 'a@b.com' } }, aliases: ['x'],
            transaction_id: 'tx', original_transaction_id: 'otx', tax_percentage: 0.2, commission_percentage: 0.15,
            takehome_percentage: 0.85, country_code: 'GB', presented_offering_id: 'default',
        };
        const props = analyticsProps('RENEWAL', noisy);
        expect(Object.keys(props).sort()).toEqual([
            'currency', 'environment', 'plan', 'price', 'product_id', 'period_type', 'rc_event_id', 'rc_event_type', 'source', 'store',
        ].sort());
        expect(JSON.stringify(props)).not.toMatch(/a@b\.com|tx|0\.15|0\.85|GB"/);
    });
});

describe('capture body', () => {
    test('distinct_id is our user id; timestamp is the store event time; uuid is stable per event+name+user', () => {
        const [event] = subscriptionAnalyticsEvents('INITIAL_PURCHASE', { ...base, type: 'INITIAL_PURCHASE' });
        const a = captureBody('phc', event, base.app_user_id, base);
        const b = captureBody('phc', event, base.app_user_id, base);
        expect(a).toMatchObject({ api_key: 'phc', event: 'subscription_started', distinct_id: base.app_user_id, timestamp: '2026-10-03T10:00:00.000Z' });
        expect(a.uuid).toBe(b.uuid);
        expect(a.uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    });

    test('the two events of one trial signup, and two different RevenueCat events, never share a uuid', () => {
        const [trial, started] = subscriptionAnalyticsEvents('INITIAL_PURCHASE', { ...base, period_type: 'TRIAL' });
        expect(captureBody('k', trial, 'u', base).uuid).not.toBe(captureBody('k', started, 'u', base).uuid);
        expect(captureBody('k', started, 'u', base).uuid).not.toBe(captureBody('k', started, 'u', { ...base, id: 'ev-2' }).uuid);
    });

    test('deterministicUuid is stable and well spread', () => {
        expect(deterministicUuid('a')).toBe(deterministicUuid('a'));
        const seen = new Set(Array.from({ length: 2000 }, (_, i) => deterministicUuid(`event-${i}`)));
        expect(seen.size).toBe(2000);
    });

    test('an event with no id still captures (no uuid, no dedupe) rather than being dropped', () => {
        const [event] = subscriptionAnalyticsEvents('EXPIRATION', { ...base, id: undefined });
        const body = captureBody('k', event, 'u', { ...base, id: undefined });
        expect(body).not.toHaveProperty('uuid');
    });
});

describe('ledger payload', () => {
    test('classifies who the event is about', () => {
        expect(appUserIdKind('11111111-1111-4111-8111-111111111111')).toBe('uuid');
        expect(appUserIdKind('$RCAnonymousID:abc')).toBe('anonymous');
        expect(appUserIdKind('someone@example.com')).toBe('other');
        expect(appUserIdKind(undefined)).toBe('none');
    });

    test('an anonymous event is recorded without a user id; no id, no claim', () => {
        expect(ledgerPayload({ ...base, type: 'INITIAL_PURCHASE', app_user_id: '$RCAnonymousID:abc' })).toMatchObject({
            app_user_id_kind: 'anonymous', user_id: null,
        });
        expect(ledgerPayload({ ...base, id: undefined, type: 'RENEWAL' })).toBeNull();
    });
});
