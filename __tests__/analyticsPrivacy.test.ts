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
    posthog: {
        capture: jest.fn(),
        identify: jest.fn(),
        reset: jest.fn(),
        screen: jest.fn(),
        setPersonProperties: jest.fn(),
        ready: jest.fn(async () => undefined),
        getDistinctId: jest.fn(() => 'user-1'),
    },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    Analytics,
    amountBand,
    identifyUser,
    markActivatedOnce,
    markSignUpOnce,
    screen as trackScreen,
    setIncomeModeProperty,
} from '../lib/analytics';
import { isCanonicalEvent, validateCanonical } from '../lib/analyticsCatalogue';
import { featureForScreen } from '../lib/analyticsFeatures';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';
const { posthog: mockPosthog } = require('../lib/posthog') as {
    posthog: {
        capture: jest.Mock;
        screen: jest.Mock;
        identify: jest.Mock;
        setPersonProperties: jest.Mock;
        ready: jest.Mock;
        getDistinctId: jest.Mock;
    };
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
    resetPolicyViolations();
});

/** The last captured event, its props without the registry stamp. */
function lastCaptured(): [string, Record<string, unknown>] {
    const [event, rawProps] = mockCapture.mock.calls[mockCapture.mock.calls.length - 1];
    return [event, stripFeatureStamp(rawProps)];
}

/**
 * A canonical event must pass its schema on its own, independent of the
 * platform runtime (no `policy_edits`, no canonical_* violation).
 */
function expectValidCanonical(event: string, props: Record<string, unknown>) {
    expect(isCanonicalEvent(event)).toBe(true);
    const { policy_edits: _p, ...rest } = props;
    const before = getPolicyViolations().length;
    expect(validateCanonical(event, rest).edits).toBe(0);
    expect(getPolicyViolations().slice(before).filter((v) => v.rule.startsWith('canonical_'))).toEqual([]);
    expect(props).not.toHaveProperty('policy_edits');
}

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
        // `source: 'client'` (schema 2): the purchase UI reached success; billing
        // truth is the webhook's subscription_started.
        expect(props).toEqual({ product_id: 'pro_monthly', arm: 'default', offering: 'default', trigger: 'upgrade', trial_length: null, plan: null, paid_intro: null, source: 'client' });
        expect(props).not.toHaveProperty('price');
    });

    test('subscriptionStarted and freeTrialStarted carry the RevenueCat purchase context', () => {
        Analytics.subscriptionStarted({
            product_id: 'pro_monthly',
            price: 3.99,
            paid_intro: true,
            is_trial: false,
            period_type: 'INTRO',
            store: 'APP_STORE',
            environment: 'sandbox',
        });
        expect(lastCaptured()[1]).toEqual({
            product_id: 'pro_monthly',
            arm: null,
            offering: null,
            trigger: null,
            trial_length: null,
            plan: null,
            paid_intro: true,
            source: 'client',
            is_trial: false,
            period_type: 'INTRO',
            store: 'APP_STORE',
            environment: 'sandbox',
        });

        Analytics.freeTrialStarted({ arm: 'a', trigger: 'upgrade', trial_length: 7, is_trial: true, period_type: 'TRIAL', store: 'PLAY_STORE', environment: 'production' });
        const [event, props] = lastCaptured();
        expect(event).toBe('free_trial_started');
        expect(props).toEqual({
            arm: 'a',
            trigger: 'upgrade',
            trial_length: 7,
            is_trial: true,
            period_type: 'TRIAL',
            store: 'PLAY_STORE',
            environment: 'production',
            source: 'client',
            offering: 'a',
        });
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

describe('schema 2 privacy fixes (final_design.md §A.5, §C)', () => {
    test('goalReserveNotice: bands both per-day figures, adds currency_iso, keeps days_left (C1)', () => {
        Analytics.goalReserveNotice({
            outcome: 'unreachable',
            priority: 'high',
            reserved_per_day: 4.2,
            required_per_day: 61.5,
            days_left: 23,
            currency: '£',
        });
        const [event, props] = lastCaptured();
        expect(event).toBe('goal_reserve_notice');
        expect(props).toEqual({
            outcome: 'unreachable',
            priority: 'high',
            reserved_per_day_band: '<10',
            required_per_day_band: '50-100',
            days_left: 23,
            currency_iso: 'GBP',
        });
        expect(JSON.stringify(props)).not.toMatch(/4\.2|61\.5/);
    });

    test('goalReserveNotice: an unknown currency is omitted, never guessed', () => {
        Analytics.goalReserveNotice({ outcome: 'accepted', priority: 'low', reserved_per_day: 0, required_per_day: 0, days_left: 3 });
        expect(lastCaptured()[1]).toEqual({
            outcome: 'accepted',
            priority: 'low',
            reserved_per_day_band: '0',
            required_per_day_band: '0',
            days_left: 3,
        });
    });

    test('goalInviteShared sends no props: the invite code is a bearer code (C2)', () => {
        Analytics.goalInviteShared();
        const [event, props] = lastCaptured();
        expect(event).toBe('goal_invite_shared');
        expect(props).toEqual({});
    });

    test('productDiscoveryView sends which fallback built the query, never the query (C3)', () => {
        Analytics.productDiscoveryView({ query_source: 'item_label', count: 4 });
        expect(lastCaptured()).toEqual(['product_discovery_view', { query_source: 'item_label', count: 4 }]);
    });

    test('shoppingSearchResult sends status, duration and counts only, never the query, cap or balance', () => {
        Analytics.shoppingSearchResult({ status: 'ok', elapsed_ms: 8123.6, offers: 3, unconfirmed: 1 });
        expect(lastCaptured()).toEqual(['shopping_search_result', { status: 'ok', elapsed_ms: 8124, offers: 3, unconfirmed: 1 }]);
        Analytics.shoppingSearchResult({ status: 'offline', elapsed_ms: 2, offers: 0, unconfirmed: 0, retry: true });
        expect(lastCaptured()).toEqual(['shopping_search_result', { status: 'offline', elapsed_ms: 2, offers: 0, unconfirmed: 0, retry: true }]);
        const [, props] = lastCaptured();
        expect(Object.keys(props as object).sort()).toEqual(['elapsed_ms', 'offers', 'retry', 'status', 'unconfirmed']);
    });

    test('exit surveys send has_detail, never the typed text (C4)', () => {
        Analytics.accountDeletionSurvey({ reason: 'other', has_detail: true, was_pro: false });
        expect(lastCaptured()).toEqual(['account_deletion_survey', { reason: 'other', has_detail: true, was_pro: false }]);
        Analytics.subscriptionCancelledSurvey({ reason: 'too_expensive', has_detail: false, was_pro: true });
        expect(lastCaptured()).toEqual([
            'subscription_cancelled_survey',
            { reason: 'too_expensive', has_detail: false, was_pro: true },
        ]);
    });

    test('bnplMarked sends has_provider only (C5)', () => {
        Analytics.bnplMarked({ has_provider: true });
        expect(lastCaptured()).toEqual(['bnpl_marked', { has_provider: true }]);
    });

    test('paywallViewed sends route_pattern, not route (C11)', () => {
        Analytics.paywallViewed({ trigger: 'upgrade', route_pattern: '/join/:code', arm: 'default' });
        const [, props] = lastCaptured();
        expect(props).toEqual({ trigger: 'upgrade', route_pattern: '/join/:code', arm: 'default', offering: 'default' });
        expect(props).not.toHaveProperty('route');
    });

    test('scan_subscription_* carry no merchant fingerprint; merchantHash is gone (C12)', () => {
        expect((Analytics as Record<string, unknown>).merchantHash).toBeUndefined();
        Analytics.scanSubscriptionPromptShown({ cycle: 'monthly', source: 'scan' });
        expect(lastCaptured()).toEqual(['scan_subscription_prompt_shown', { cycle: 'monthly', source: 'scan' }]);
        Analytics.scanSubscriptionAdded({ cycle: 'yearly', source: 'scan' });
        expect(lastCaptured()).toEqual(['scan_subscription_added', { cycle: 'yearly', source: 'scan' }]);
        Analytics.scanSubscriptionDateFixed({ cycle: 'weekly', source: 'scan' });
        expect(lastCaptured()).toEqual(['scan_subscription_date_fixed', { cycle: 'weekly', source: 'scan' }]);
        Analytics.scanSubscriptionDeclined({ cycle: 'monthly', source: 'scan' });
        expect(lastCaptured()).toEqual(['scan_subscription_declined', { cycle: 'monthly', source: 'scan' }]);
    });

    test('a forgotten merchant_hash would still be dropped by the sanitiser', () => {
        (Analytics.scanSubscriptionAdded as (p: Record<string, unknown>) => void)({
            merchant_hash: 'a1b2c3',
            cycle: 'monthly',
            source: 'scan',
        });
        expect(lastCaptured()[1]).not.toHaveProperty('merchant_hash');
    });

    test('onboardingOffer failed sends the closed error_code, no raw reason (C8)', () => {
        Analytics.onboardingOffer({ action: 'failed', kind: 'regular', error_code: 'store_problem' });
        const [event, props] = lastCaptured();
        expect(event).toBe('onboarding_offer');
        expect(props).toMatchObject({ action: 'failed', kind: 'regular', error_code: 'store_problem' });
        expect(props).not.toHaveProperty('reason');
    });

    test('onboardingOffer drops a raw store message passed as reason; the closed reasons still ship (C8)', () => {
        (Analytics.onboardingOffer as (p: Record<string, unknown>) => void)({
            action: 'failed',
            kind: 'regular',
            reason: 'Payment declined at Tesco',
            error_code: 'store_problem',
        });
        let [, props] = lastCaptured();
        expect(props).toMatchObject({ action: 'failed', kind: 'regular', error_code: 'store_problem' });
        expect(props).not.toHaveProperty('reason');

        // Bought but not entitled yet (Ask to Buy): the one closed failed reason.
        Analytics.onboardingOffer({ action: 'failed', kind: 'student', reason: 'pending' });
        [, props] = lastCaptured();
        expect(props).toMatchObject({ action: 'failed', kind: 'student', reason: 'pending' });

        Analytics.onboardingOffer({ action: 'skipped', reason: 'already_pro' });
        [, props] = lastCaptured();
        expect(props).toMatchObject({ action: 'skipped', reason: 'already_pro' });
    });

    test('referralRedeemFailed: rpc_error + error_code; a terminal status is unchanged (C8)', () => {
        Analytics.referralRedeemFailed({ reason: 'rpc_error', error_code: 'network' });
        expect(lastCaptured()).toEqual(['referral_redeem_failed', { reason: 'rpc_error', error_code: 'network' }]);
        Analytics.referralRedeemFailed({ reason: 'not_eligible' });
        expect(lastCaptured()).toEqual(['referral_redeem_failed', { reason: 'not_eligible' }]);
    });

    test('signOut carries where it started and whether it wipes local data', () => {
        Analytics.signOut({ surface: 'username_gate', clears_local_data: false });
        expect(lastCaptured()).toEqual(['sign_out', { surface: 'username_gate', clears_local_data: false }]);
        Analytics.signOut();
        expect(lastCaptured()).toEqual(['sign_out', {}]);
    });

    test('identityReset is the canonical identity_reset with its cause', () => {
        Analytics.identityReset('account_switch');
        const [event, props] = lastCaptured();
        expect(event).toBe('identity_reset');
        expect(props).toEqual({ cause: 'account_switch' });
        expectValidCanonical(event, props);
    });

    test('accountDeletionResult is the canonical account_deletion_result', () => {
        Analytics.accountDeletionResult({ outcome: 'failed', error_code: 'server', error_status: 500 });
        let [event, props] = lastCaptured();
        expect(event).toBe('account_deletion_result');
        expect(props).toEqual({ outcome: 'failed', error_code: 'server', error_status: 500 });
        expectValidCanonical(event, props);

        Analytics.accountDeletionResult({ outcome: 'deleted' });
        [event, props] = lastCaptured();
        expect(props).toEqual({ outcome: 'deleted' });
        expectValidCanonical(event, props);
    });

    test('the legacy expense builders add their schema-2 extras after the legacy props', () => {
        const jid = '3f2b8c1e-9d4a-4b7e-8a1c-0123456789ab';
        Analytics.logSheetOpened({ entry: 'home' }, { journey_id: jid });
        expect(lastCaptured()).toEqual(['log_sheet_opened', { entry: 'home', journey_id: jid }]);
        Analytics.logSheetOpened({ entry: 'shake' });
        expect(lastCaptured()).toEqual(['log_sheet_opened', { entry: 'shake' }]);
        Analytics.transactionLogUndone({ entry: 'push' }, { journey_id: jid });
        expect(lastCaptured()).toEqual(['transaction_log_undone', { entry: 'push', journey_id: jid }]);
        Analytics.expenseReceiptScanned({ surface: 'quick_expense' }, { journey_id: jid });
        expect(lastCaptured()).toEqual(['expense_receipt_scanned', { surface: 'quick_expense', journey_id: jid }]);
        Analytics.balanceCheckInSaved(
            { direction: 'down', source: 'home_balance' },
            { difference_band: '10-50', currency_iso: '₦', queue_flushed_first: true },
        );
        expect(lastCaptured()).toEqual([
            'balance_checkin_saved',
            { direction: 'down', source: 'home_balance', difference_band: '10-50', currency_iso: 'NGN', queue_flushed_first: true },
        ]);
        Analytics.balanceCheckInSaved({ direction: 'same', source: 'reminder' });
        expect(lastCaptured()).toEqual(['balance_checkin_saved', { direction: 'same', source: 'reminder' }]);
    });
});

describe('identity helpers', () => {
    beforeEach(() => {
        mockPosthog.identify.mockClear();
        mockPosthog.setPersonProperties.mockClear();
        mockPosthog.getDistinctId.mockReturnValue('user-1');
    });

    test('identifyUser no longer stamps first_seen_at (one meaning: account created_at)', () => {
        identifyUser('user-1', { income_mode: 'salary' });
        expect(mockPosthog.identify).toHaveBeenCalledWith('user-1', { $set: { income_mode: 'salary' } });
    });

    test('setIncomeModeProperty sets the person property once the SDK is ready, only for the same person', async () => {
        setIncomeModeProperty({ id: 'user-1' }, 'student');
        await new Promise((r) => setImmediate(r));
        expect(mockPosthog.identify).not.toHaveBeenCalled();
        expect(mockPosthog.setPersonProperties).toHaveBeenCalledWith({ income_mode: 'student' }, undefined);

        mockPosthog.setPersonProperties.mockClear();
        mockPosthog.getDistinctId.mockReturnValue('someone-else');
        setIncomeModeProperty({ id: 'user-1' }, 'student');
        await new Promise((r) => setImmediate(r));
        expect(mockPosthog.setPersonProperties).not.toHaveBeenCalled();
    });

    test('setIncomeModeProperty never touches an anonymous session', async () => {
        mockPosthog.ready.mockClear();
        setIncomeModeProperty({ id: 'anon-1', is_anonymous: true }, 'student');
        await new Promise((r) => setImmediate(r));
        expect(mockPosthog.ready).not.toHaveBeenCalled();
        expect(mockPosthog.setPersonProperties).not.toHaveBeenCalled();
        expect(mockPosthog.identify).not.toHaveBeenCalled();
    });
});

describe('activated / sign_up keep $set_once and are sanitised', () => {
    beforeEach(async () => {
        await AsyncStorage.clear();
    });

    test('markActivatedOnce: first_action plus $set_once.activated_at, once per install', async () => {
        await markActivatedOnce('transaction_logged');
        await markActivatedOnce('transaction_logged');
        expect(mockCapture).toHaveBeenCalledTimes(1);
        const [event, rawProps] = mockCapture.mock.calls[0];
        expect(event).toBe('activated');
        const props = stripFeatureStamp(rawProps);
        expect(props).toEqual({
            first_action: 'transaction_logged',
            $set_once: { activated_at: expect.any(String), activation_action: 'transaction_logged' },
        });
    });

    test('markSignUpOnce: method plus $set_once.signed_up_at, once per install', async () => {
        await markSignUpOnce('email');
        await markSignUpOnce('apple');
        expect(mockCapture).toHaveBeenCalledTimes(1);
        const [event, rawProps] = mockCapture.mock.calls[0];
        expect(event).toBe('sign_up');
        expect(stripFeatureStamp(rawProps)).toEqual({
            method: 'email',
            $set_once: { signed_up_at: expect.any(String), signup_method: 'email' },
        });
    });

    test('their own props go through the sanitiser (a URL-shaped value is redacted, in $set_once too)', async () => {
        await markActivatedOnce('https://example.com/x');
        const props = stripFeatureStamp(mockCapture.mock.calls[0][1]);
        expect(props.first_action).toBe('[redacted]');
        expect(props.policy_edits).toBe(1);
        expect(props.$set_once).toEqual({ activated_at: expect.any(String), activation_action: '[redacted]' });
    });
});
