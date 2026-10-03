/**
 * Every onboarding_* and signup_* event carries flow_version (BUILD_SPEC §5.2).
 * The OTA keeps $app_version at 2.2.6, so flow_version is the only way to read
 * Phase 1's "≥80% finish onboarding" for the v6 flow alone, which needs
 * onboarding_started and onboarding_completed stamped too.
 */
jest.mock('../lib/posthog', () => ({
    posthog: { capture: jest.fn(), identify: jest.fn(), reset: jest.fn() },
}));
jest.mock('../lib/appsflyer', () => ({
    isAppsFlyerConfigured: () => false,
    logAppsFlyerEvent: jest.fn(),
    setAppsFlyerCustomerUserId: jest.fn(),
    initAppsFlyer: jest.fn(),
}));

import { Analytics, ONBOARDING_FLOW_VERSION, ONBOARDING_SWIPE_FLOW_VERSION } from '../lib/analytics';

const { posthog } = require('../lib/posthog') as { posthog: { capture: jest.Mock } };

beforeEach(() => posthog.capture.mockClear());

it('stamps flow_version on every onboarding_* and signup_* event', () => {
    Analytics.onboardingStarted();
    Analytics.onboardingCompleted();
    Analytics.onboardingStepCompleted('money');
    Analytics.onboardingMoneySourcesSelected({ sources: ['student_loan'], derived_mode: 'student' });
    Analytics.onboardingStepViewed({ step: 'spend', index: 3, pre_auth: true });
    Analytics.onboardingRevealViewed({ framing: 'daily', has_rent: false, has_overdraft: false });
    Analytics.signupPromptViewed();
    Analytics.signupMethodSelected({ method: 'apple' });
    Analytics.onboardingLoginExit({ step_id: 'money' });
    Analytics.onboardingSpendScanStarted({ screenshots: 1 });
    Analytics.onboardingSpendScanFinished({ outcome: 'rows', rows: 2, seconds: 3 });
    Analytics.onboardingSpendTyped();
    Analytics.onboardingSpendSkipped();
    Analytics.onboardingSpendsSaved({ count: 1, scanned: 0, typed: 1 });
    Analytics.onboardingReminderStep({ action: 'not_now', state: 'quiet' });

    const events = posthog.capture.mock.calls.filter(([name]) => /^(onboarding|signup)_/.test(name));
    expect(events.length).toBe(15);
    for (const [name, props] of events) {
        expect({ name, flow_version: props?.flow_version }).toEqual({ name, flow_version: ONBOARDING_FLOW_VERSION });
    }
});

it('keeps an old caller\'s onboarding_completed props alongside flow_version', () => {
    Analytics.onboardingCompleted({ living_situation: 'alone', primary_goal: 'save' });
    expect(posthog.capture).toHaveBeenCalledWith('onboarding_completed', expect.objectContaining({
        living_situation: 'alone', primary_goal: 'save', flow_version: ONBOARDING_FLOW_VERSION,
    }));
});

it('stamps v7_swipe on the same events while the swipe variant is on, and v6 again when it is off', () => {
    try {
        Analytics.setOnboardingFlowVariant('swipe');
        Analytics.onboardingStarted();
        Analytics.onboardingStepViewed({ step: 'swipe', index: 8, pre_auth: true });
        Analytics.onboardingStepViewed({ step: 'extras', index: 9, pre_auth: true });
        Analytics.onboardingRevealViewed({ framing: 'estimate', has_rent: true, has_overdraft: false, has_spends: false });
        Analytics.signupPromptViewed();
        Analytics.onboardingOffer({ action: 'viewed' });
        Analytics.onboardingReminderStep({ action: 'skipped', state: 'quiet' });
        Analytics.onboardingCompleted();
        const events = posthog.capture.mock.calls.filter(([name]) => /^(onboarding|signup)_/.test(name));
        expect(events.length).toBe(8);
        for (const [name, props] of events) {
            expect({ name, flow_version: props?.flow_version }).toEqual({ name, flow_version: ONBOARDING_SWIPE_FLOW_VERSION });
        }
        expect(ONBOARDING_SWIPE_FLOW_VERSION).toBe('v8_swipe3');

        posthog.capture.mockClear();
        Analytics.setOnboardingFlowVariant(null);
        Analytics.onboardingStarted();
        expect(posthog.capture).toHaveBeenCalledWith('onboarding_started', expect.objectContaining({ flow_version: ONBOARDING_FLOW_VERSION }));
        expect(ONBOARDING_FLOW_VERSION).toBe('v6_uk_spend');
    } finally {
        Analytics.setOnboardingFlowVariant(null);
    }
});

it('the swipe variant adds no event names: setting the variant sends nothing', () => {
    Analytics.setOnboardingFlowVariant('swipe');
    Analytics.setOnboardingFlowVariant(null);
    expect(posthog.capture).not.toHaveBeenCalled();
});
