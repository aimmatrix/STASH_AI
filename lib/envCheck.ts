// Runtime environment-variable guard.
//
// Called once at app startup. In production builds (i.e. __DEV__ === false),
// this reports any critical env var that was not injected at EAS build time,
// so a misconfigured release fails loudly in Sentry / the JS console rather
// than silently shipping with a broken Supabase / RevenueCat / Sentry /
// PostHog integration.
//
// In development it only console.warns — we don't want to block local work
// if a contributor hasn't set up the full env yet.

import Constants from 'expo-constants';

interface EnvSpec {
    name: string;
    required: boolean;
    reason: string;
}

const ENV_SPECS: EnvSpec[] = [
    { name: 'EXPO_PUBLIC_SUPABASE_URL',         required: true,  reason: 'auth & database — app will not function without it' },
    { name: 'EXPO_PUBLIC_SUPABASE_ANON_KEY',    required: true,  reason: 'auth & database — app will not function without it' },
    { name: 'EXPO_PUBLIC_SENTRY_DSN',           required: false, reason: 'crash reporting in production' },
    { name: 'EXPO_PUBLIC_REVENUECAT_IOS_KEY',   required: false, reason: 'iOS subscription / Pro entitlements' },
    { name: 'EXPO_PUBLIC_REVENUECAT_ANDROID_KEY', required: false, reason: 'Android subscription / Pro entitlements' },
];

// EXPO_PUBLIC_* vars are inlined by Expo's Babel transform only when written
// as static member expressions (process.env.EXPO_PUBLIC_X). Dynamic access
// like process.env[name] is never inlined, so in production (Hermes) bundles
// it always returned undefined — making this guard false-positive and throw
// at startup even on correctly configured builds (Sentry REACT-NATIVE-GA-2).
const ENV_VALUES: Record<string, string | undefined> = {
    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    EXPO_PUBLIC_SENTRY_DSN: process.env.EXPO_PUBLIC_SENTRY_DSN,
    EXPO_PUBLIC_REVENUECAT_IOS_KEY: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
    EXPO_PUBLIC_REVENUECAT_ANDROID_KEY: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
};

// PostHog is configured via app.config.js → expoConfig.extra.
function getPostHogStatus(): { configured: boolean } {
    const extra = Constants.expoConfig?.extra as Record<string, any> | undefined;
    return { configured: Boolean(extra?.posthogProjectToken) };
}

export function runEnvCheck(): void {
    const missingRequired: EnvSpec[] = [];
    const missingOptional: EnvSpec[] = [];

    for (const spec of ENV_SPECS) {
        const value = ENV_VALUES[spec.name];
        if (!value) {
            (spec.required ? missingRequired : missingOptional).push(spec);
        }
    }

    const posthog = getPostHogStatus();
    if (!posthog.configured) {
        missingOptional.push({
            name: 'POSTHOG_PROJECT_TOKEN (via app.config.js extra)',
            required: false,
            reason: 'product analytics',
        });
    }

    if (missingRequired.length > 0) {
        const lines = missingRequired.map((s) => `  • ${s.name} — ${s.reason}`).join('\n');
        const msg = `[envCheck] Missing REQUIRED environment variables:\n${lines}`;
        if (__DEV__) {
            console.warn(msg);
        } else {
            // Throw in production so the crash surfaces in Sentry with a clear
            // message rather than producing a confusing runtime failure later.
            throw new Error(msg);
        }
    }

    if (missingOptional.length > 0 && __DEV__) {
        const lines = missingOptional.map((s) => `  • ${s.name} — ${s.reason}`).join('\n');
        if (__DEV__) console.log(`[envCheck] Optional env vars not set (OK in dev):\n${lines}`);
    }

    if (!__DEV__ && missingOptional.length > 0) {
        // Don't crash prod — but log so it's visible in the console & Sentry breadcrumbs.
        const names = missingOptional.map((s) => s.name).join(', ');
        console.warn(`[envCheck] Production build is missing optional env vars: ${names}`);
    }
}
