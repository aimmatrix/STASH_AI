// lib/access/storefrontHint.ts
//
// The pure parts of the store hint (lib/access/storefront.ts): reusing the last
// good hint, and standing in for the store with the device region before sign-up.
// Kept apart from the RevenueCat lookup so they load anywhere (and in tests)
// without the store SDK.

import type { StorefrontHint } from './accessClient';

/**
 * The last hint that carried a currency, so a slow or failed lookup on a later
 * read reuses it instead of asking the server with nothing (P2). Memory only:
 * a new launch looks the store up again.
 */
export function reuseLastGoodHint(fresh: StorefrontHint, lastGood: StorefrontHint | null): StorefrontHint {
    if (fresh.currency || !lastGood?.currency) return fresh;
    return { storefront: fresh.storefront ?? lastGood.storefront, currency: lastGood.currency };
}

/**
 * Before sign-up RevenueCat is not configured, so there is no store to ask.
 * The device region stands in for it, for the PROMISE LINE only ("New accounts
 * get 14 days free"): GB reads as the UK storefront and pounds. The grant itself
 * is still decided per account at Home from the store's own currency (D21), and
 * the line says "new accounts", never "you". Any other region says nothing.
 */
const REGION_HINTS: Readonly<Record<string, StorefrontHint>> = {
    GB: { storefront: 'GBR', currency: 'GBP' },
};

export function deviceRegionHint(regionCode?: string | null): StorefrontHint | null {
    let region = regionCode;
    if (region === undefined) {
        try {
            // Loaded here, not at the top: this module is imported by code that
            // runs where the native localisation module may be missing.
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const Localization = require('expo-localization') as typeof import('expo-localization');
            region = Localization.getLocales()?.[0]?.regionCode ?? null;
        } catch {
            region = null;
        }
    }
    const key = typeof region === 'string' ? region.trim().toUpperCase() : '';
    return REGION_HINTS[key] ?? null;
}
