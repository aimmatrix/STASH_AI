// lib/referralOffer.ts
//
// iOS referred users get their free week through an App Store Connect OFFER
// CODE on the monthly product (free 7 days, card / Apple Pay up front, then the
// regular monthly price; no £3.99 paid first month). The code is created in App
// Store Connect by the owner; this file only knows its name. An empty constant
// switches the whole feature off and every surface falls back to today's
// behaviour (paywall + paid intro). Android is untouched: Play has no offer-code
// redemption URL, so referred Android users keep the paywall.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { supabase } from './supabase';

/** App Store Connect offer code for the referral free week. Empty = feature off. */
export const REFERRAL_OFFER_CODE = 'STASHFRIENDWEEK';
export const APP_STORE_APP_ID = '6760971684';

/** Set when redeem_referral links this device's user to a referrer. */
export const REFERRED_FLAG_KEY = 'referral:referred_user';

/** The App Store redemption sheet URL for an offer code. Null for an empty code. */
export function buildOfferCodeRedeemUrl(code: string = REFERRAL_OFFER_CODE, appId: string = APP_STORE_APP_ID): string | null {
    const trimmed = code.trim();
    if (!trimmed) return null;
    return `https://apps.apple.com/redeem?ctx=offercodes&id=${appId}&code=${encodeURIComponent(trimmed)}`;
}

/** True only on iOS with a configured code. */
export function referralOfferEnabled(platform: string = Platform.OS, code: string = REFERRAL_OFFER_CODE): boolean {
    return platform === 'ios' && code.trim().length > 0;
}

export async function markReferredUser(): Promise<void> {
    try { await AsyncStorage.setItem(REFERRED_FLAG_KEY, '1'); } catch { /* best-effort */ }
}

/**
 * Was this user linked to a referrer? The local flag (set when the link
 * happens) answers instantly; otherwise profiles.referred_by is the truth.
 * Never throws; unknown reads as not referred.
 */
export async function isReferredUser(): Promise<boolean> {
    try {
        if ((await AsyncStorage.getItem(REFERRED_FLAG_KEY)) === '1') return true;
    } catch { /* fall through to the profile */ }
    try {
        const { data: { session } } = await supabase.auth.getSession();
        const user = session?.user ?? null;
        if (!user || user.is_anonymous === true) return false;
        const { data } = await supabase.from('profiles').select('referred_by').eq('id', user.id).maybeSingle();
        const referred = !!(data as { referred_by?: string | null } | null)?.referred_by;
        if (referred) await markReferredUser();
        return referred;
    } catch {
        return false;
    }
}
