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
}

const DEFAULT_FLAGS: FeatureFlags = {
    bankLinking: false,
};

function readRaw(): Partial<FeatureFlags> {
    const fromExtra = (Constants.expoConfig?.extra as { featureFlags?: Partial<FeatureFlags> } | undefined)?.featureFlags;
    return fromExtra ?? {};
}

function resolve(): FeatureFlags {
    const raw = readRaw();
    return {
        bankLinking: typeof raw.bankLinking === 'boolean' ? raw.bankLinking : DEFAULT_FLAGS.bankLinking,
    };
}

// Cached at module init. App.config.js values are baked in at bundle time, so
// re-reading on every call is wasted work. Hot-reloading the bundle (during
// dev) reloads this module too, picking up any local edits.
const FLAGS: FeatureFlags = resolve();

export function isBankLinkingEnabled(): boolean {
    return FLAGS.bankLinking;
}

export function getAllFlags(): Readonly<FeatureFlags> {
    return FLAGS;
}
