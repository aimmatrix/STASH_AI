// lib/referralOffer.ts
//
// iOS referred users get their free week through an App Store Connect OFFER
// CODE on the monthly product (free 7 days, card / Apple Pay up front, then the
// regular monthly price; no £3.99 paid first month). The code is created in App
// Store Connect by the owner; this file only knows its name. An empty constant
// switches the whole feature off and every surface falls back to today's
// behaviour (paywall). Android is untouched: Play has no offer-code
// redemption URL, so referred Android users keep the paywall.

import { Platform } from 'react-native';

/** App Store Connect offer code for the referral free week. Empty = feature off. */
export const REFERRAL_OFFER_CODE = 'STASHFRIENDWEEK';
export const APP_STORE_APP_ID = '6760971684';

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
