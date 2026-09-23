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
 */

import * as Localization from 'expo-localization';
import { setPersonProps } from './analytics';
import { marketFor } from './market';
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
