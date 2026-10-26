// lib/access/storefront.ts
//
// The store country and currency the free-week eligibility check is given.
// Both come from the store SDK on this device (StoreKit / Play Billing via
// RevenueCat), never from UI language, IP or the app's display currency.
// They are client-reported, which the server records as their basis
// ('client_reported_store_product'): a wrong answer can only change which
// cohort the account joins, never a price — the store sheet decides that.
//
// Development only: EXPO_PUBLIC_ACCESS_PILOT_DEV_STOREFRONT="GBR:GBP" stands
// in for a simulator with no StoreKit configuration. It is ignored in any
// non-__DEV__ bundle, so a release can never be told a storefront by config.

import Purchases from 'react-native-purchases';
import { getCurrentOffering, withTimeout } from '../subscription';
import { normaliseStorefront, type StorefrontHint } from './accessClient';
import { deviceRegionHint } from './storefrontHint';

export { deviceRegionHint, reuseLastGoodHint } from './storefrontHint';

const LOOKUP_TIMEOUT_MS = 4000;

export function devStorefrontOverride(raw: string | undefined = process.env.EXPO_PUBLIC_ACCESS_PILOT_DEV_STOREFRONT): StorefrontHint | null {
    if (typeof __DEV__ === 'undefined' || !__DEV__ || !raw) return null;
    const [storefront, currency] = raw.split(':');
    const cur = currency?.trim().toUpperCase();
    return { storefront: normaliseStorefront(storefront), currency: cur && /^[A-Z]{3}$/.test(cur) ? cur : null };
}

/**
 * The hint for the sign-up promise line (hooks/useSignupAccessDays, Welcome):
 * the store's own answer when there is one (a returning device where RevenueCat
 * is configured), else the device region.
 */
export async function loadSignupStorefrontHint(): Promise<StorefrontHint> {
    const store = await loadStorefrontHint();
    if (store.currency) return store;
    return deviceRegionHint() ?? store;
}

export async function loadStorefrontHint(): Promise<StorefrontHint> {
    const override = devStorefrontOverride();
    if (override) return override;
    let storefront: string | null = null;
    let currency: string | null = null;
    try {
        const sf = await withTimeout(Purchases.getStorefront(), LOOKUP_TIMEOUT_MS, 'RC storefront');
        storefront = normaliseStorefront(sf?.countryCode);
    } catch {
        // Unknown storefront: the currency alone decides (server rule).
    }
    try {
        const offering = await getCurrentOffering();
        const monthly = offering?.monthly ?? offering?.availablePackages?.find(p => p.packageType === 'MONTHLY') ?? null;
        const code = monthly?.product?.currencyCode;
        currency = typeof code === 'string' && /^[A-Z]{3}$/.test(code) ? code : null;
    } catch {
        currency = null;
    }
    return { storefront, currency };
}
