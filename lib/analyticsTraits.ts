/**
 * Person-level analytics traits that let every PostHog funnel be cut by market
 * and have owner / QA accounts dropped (UK activation, BUILD_SPEC W8).
 *
 *   - `market`      'uk' | 'other' | 'unknown', from lib/market.ts marketFor().
 *                   scripts/metrics/uk_activation_week1.sql computes the same
 *                   thing in SQL, from the same profile columns.
 *   - `is_internal` `profiles.is_internal`, only when the column answers with a
 *                   boolean. Every HogQL query and the project test-account
 *                   filter exclude on it (scripts/posthog/lib.cjs).
 *
 * Only states, never an amount, merchant or email.
 *
 * Each input falls back on its own: the profile value first, then the device
 * (timezone, then locale region). Before migration 20260923100200 adds
 * `is_internal`, the profile select fails as a whole, so every profile value is
 * null, the market comes from the device, and `is_internal` is simply not sent.
 *
 * The props land on whoever PostHog's current person is when the read returns.
 * If the user signed out (posthog.reset() in AuthContext) or switched account
 * while the read was in flight, that is someone else, so nothing is set: an
 * owner's `is_internal: true` must never land on the device's next anonymous
 * person, which merges into whoever signs up next on it.
 */

import { setPersonProps } from './analytics';
import { marketFor } from './market';
import { posthog } from './posthog';
import { supabase } from './supabase';
import { getDeviceTimezone } from './timezoneSync';

type ProfileTraits = {
    is_internal?: boolean | null;
    timezone?: string | null;
    region_code?: string | null;
    currency_code?: string | null;
};

function present(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
}

/**
 * The signed-in user is still `userId`. getSession reads the stored session
 * (never auth.getUser(), a network call that reads as signed-out when offline);
 * any doubt answers no, and the next launch tries again.
 */
async function stillSignedInAs(userId: string): Promise<boolean> {
    try {
        const { data } = await supabase.auth.getSession();
        return data?.session?.user?.id === userId;
    } catch {
        return false;
    }
}

async function readProfileTraits(userId: string): Promise<ProfileTraits | null> {
    try {
        const { data, error } = await supabase
            .from('profiles')
            .select('is_internal, timezone, region_code, currency_code')
            .eq('id', userId)
            .maybeSingle();
        if (error || !data) return null;
        return data as ProfileTraits;
    } catch {
        return null;
    }
}

function deviceRegionCode(): string | null {
    try {
        // Required here, not at the top: AuthContext imports this module, and
        // a native module at import time would load in everything that does.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const Localization = require('expo-localization') as typeof import('expo-localization');
        return present(Localization.getLocales()[0]?.regionCode);
    } catch {
        return null;
    }
}

/** Once per launch per real user (the caller guarantees it). Never throws. */
export async function syncAnalyticsTraits(userId: string): Promise<void> {
    try {
        if (!userId) return;
        const profile = await readProfileTraits(userId);
        if (!(await stillSignedInAs(userId))) return;
        const market = marketFor({
            timezone: present(profile?.timezone) ?? getDeviceTimezone(),
            regionCode: present(profile?.region_code) ?? deviceRegionCode(),
            currencyCode: present(profile?.currency_code),
        });
        setPersonProps({
            market,
            ...(typeof profile?.is_internal === 'boolean' ? { is_internal: profile.is_internal } : {}),
        });
    } catch {
        // Analytics must never crash the app.
    }
}

/**
 * The DEVICE's market as a PostHog super property, `market_device`, sent with
 * every event from now on. `market` above is a person property set only after
 * a real sign-in, so people who quit onboarding before the save screen never
 * get one; the onboarding funnel ("which screen people quit on", UK sign-ups
 * only) is split by this instead. Device only (timezone, then locale region),
 * the same table as marketFor. Registered at launch (app/_layout.tsx) and
 * again after posthog.reset() clears super properties (AuthContext sign-out).
 * Never throws.
 */
export function registerDeviceMarket(): void {
    try {
        const market_device = marketFor({ timezone: getDeviceTimezone(), regionCode: deviceRegionCode() });
        const pending = posthog.register({ market_device }) as unknown;
        if (pending && typeof (pending as Promise<void>).catch === 'function') {
            (pending as Promise<void>).catch(() => {});
        }
    } catch {
        // Analytics must never crash the app.
    }
}
