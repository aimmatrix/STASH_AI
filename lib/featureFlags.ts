// Centralized feature-flag reader for app-level gates that can be flipped
// without an App Store resubmit. Values come from app.config.js → extra →
// featureFlags. Pushed to users via `eas update` (Expo's OTA channel) so the
// transition from "off" to "on" happens on the next app launch after the
// update lands — no native rebuild required.
//
// Each flag has a safe default. If the extra block is missing (e.g. running
// in a stripped-down test harness), the default keeps behavior conservative.

import Constants from 'expo-constants';

interface FeatureFlags {
    /** TrueLayer "Connect a bank" flow. Must stay false until TL has approved
     *  the AISP production application — otherwise users see TL's "Testing
     *  mode active" warning banner. Manual bank/card entry stays available
     *  regardless of this flag. */
    bankLinking: boolean;
    /** Enable Banking (PSD2 aggregator) "Connect a bank" flow — beta, trialled
     *  alongside TrueLayer. Stays false in production until the integration is
     *  deployed + commercial/production access is confirmed. `isEnableBankingEnabled()`
     *  additionally forces it ON in __DEV__ so it can be exercised in the
     *  simulator without flipping the OTA flag. */
    enableBanking: boolean;
    /** Defer the end-of-onboarding Pro paywall (PMF activation fix 2026-06-29).
     *  When true (default), a brand-new user hands straight off from onboarding
     *  into the seeded affordability AHA instead of hitting a paywall first —
     *  the premature paywall was shown to 64% and converted ~0% because it
     *  gated value the user hadn't felt yet. The existing value-moment +
     *  Atlas-limit paywalls still capture the upsell AFTER first value. Flip to
     *  false via OTA (app.json extra.featureFlags) to instantly restore the old
     *  end-of-onboarding paywall if conversion regresses. */
    deferOnboardingPaywall: boolean;
    /** Dashboard-freeze tripwire (lib/renderStorm.ts) — dev-gated React
     *  Profiler on the dashboard screen root + tab layout that detects a
     *  sustained render storm and reports it. Defaults OFF in production
     *  (always on in __DEV__ regardless of this flag, same pattern as
     *  `enableBanking`); flip true via OTA to monitor a specific release
     *  without a native rebuild. */
    renderStormTripwire: boolean;
}

const DEFAULT_FLAGS: FeatureFlags = {
    bankLinking: false,
    enableBanking: false,
    deferOnboardingPaywall: true,
    renderStormTripwire: false,
};

function readRaw(): Partial<FeatureFlags> {
    const fromExtra = (Constants.expoConfig?.extra as { featureFlags?: Partial<FeatureFlags> } | undefined)?.featureFlags;
    return fromExtra ?? {};
}

function resolve(): FeatureFlags {
    const raw = readRaw();
    return {
        bankLinking: typeof raw.bankLinking === 'boolean' ? raw.bankLinking : DEFAULT_FLAGS.bankLinking,
        enableBanking: typeof raw.enableBanking === 'boolean' ? raw.enableBanking : DEFAULT_FLAGS.enableBanking,
        deferOnboardingPaywall:
            typeof raw.deferOnboardingPaywall === 'boolean'
                ? raw.deferOnboardingPaywall
                : DEFAULT_FLAGS.deferOnboardingPaywall,
        renderStormTripwire:
            typeof raw.renderStormTripwire === 'boolean'
                ? raw.renderStormTripwire
                : DEFAULT_FLAGS.renderStormTripwire,
    };
}

// Cached at module init. App.config.js values are baked in at bundle time, so
// re-reading on every call is wasted work. Hot-reloading the bundle (during
// dev) reloads this module too, picking up any local edits.
const FLAGS: FeatureFlags = resolve();

export function isBankLinkingEnabled(): boolean {
    return FLAGS.bankLinking;
}

// Forced on in dev so the Enable Banking beta flow is reachable in the
// simulator without an OTA flag flip; honours the OTA flag in production.
export function isEnableBankingEnabled(): boolean {
    return FLAGS.enableBanking || __DEV__;
}

export function isOnboardingPaywallDeferred(): boolean {
    return FLAGS.deferOnboardingPaywall;
}

// Enabled in __DEV__ always; honours the OTA flag in production (default OFF).
export function isRenderStormTripwireEnabled(): boolean {
    return FLAGS.renderStormTripwire || __DEV__;
}

export function getAllFlags(): Readonly<FeatureFlags> {
    return FLAGS;
}
