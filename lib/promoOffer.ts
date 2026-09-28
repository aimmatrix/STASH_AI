// The promo-end offer's effects: read its switch from RevenueCat, decide who
// sees it, open the App Store redemption page, and re-read the entitlement
// when the user comes back. The rules are pure and live in lib/promo.ts.
//
// Redemption happens in the App Store app, outside ours, so there is no
// purchase callback. On the first return to the foreground after opening the
// page we sync purchases (the same step lib/creatorPromo.ts uses after its own
// offer-code link) and tell the rest of the app the subscription may have
// changed.

import { AppState, Linking, Platform } from 'react-native';
import Purchases from 'react-native-purchases';
import { track } from './analytics';
import { parsePromoOffer, promoOfferUrl, type PromoOffer } from './promo';
import { readServerGrantedProWindow } from './serverGrant';
import { getSubscriptionStatus, isExpoGo } from './subscription';
import { notifySubscriptionsChanged } from './subscriptionEvents';
import { supabase } from './supabase';

const LOOKUP_TIMEOUT_MS = 8000;
const SYNC_TIMEOUT_MS = 15000;

async function bounded<T>(task: PromiseLike<T>, timeoutMs = LOOKUP_TIMEOUT_MS): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            Promise.resolve(task),
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
            }),
        ]);
    } finally {
        if (timer) clearTimeout(timer);
    }
}

/**
 * The live offer, or null when it is switched off, expired, has no price for
 * this storefront, or anything along the way fails. Read from the RevenueCat
 * offering named `default` whichever offering is current, so one metadata edit
 * covers every paywall experiment arm.
 */
export async function loadPromoOffer(now: Date = new Date()): Promise<PromoOffer | null> {
    if (Platform.OS !== 'ios' || isExpoGo) return null;
    try {
        if (!(await bounded(Purchases.isConfigured()))) return null;
        const offerings = await bounded(Purchases.getOfferings());
        const source = offerings.all?.default ?? offerings.current ?? null;
        const monthly = source?.monthly ?? null;
        if (!source || !monthly) return null;
        return parsePromoOffer({
            metadata: source.metadata,
            currencyCode: monthly.product.currencyCode,
            renewalPriceString: monthly.product.priceString,
            now,
        });
    } catch {
        return null;
    }
}

export interface PromoOfferEligibility {
    customerInfo: { entitlements?: { active?: Record<string, unknown> } } | null;
    accountCreatedAt: Date | null;
    openEndedPro: boolean;
    grantedProUntil: Date | null;
}

/**
 * The account facts shouldShowPromoOffer needs, for surfaces that do not
 * already load them (the paywall). Identity comes from the local session, not
 * a network getUser. Unreadable facts fail towards hiding the offer: no
 * creation date means "not known to have had the promo".
 */
export async function loadPromoOfferEligibility(): Promise<PromoOfferEligibility> {
    let userId: string | null = null;
    let accountCreatedAt: Date | null = null;
    try {
        const { data } = await bounded(supabase.auth.getSession());
        const user = data.session?.user ?? null;
        if (user && !user.is_anonymous) {
            userId = user.id;
            accountCreatedAt = user.created_at ? new Date(user.created_at) : null;
        }
    } catch {
        // Offline / signed out: no creation date, so no offer.
    }

    const [status, grant] = await Promise.allSettled([
        getSubscriptionStatus(),
        readServerGrantedProWindow(userId),
    ]);

    return {
        customerInfo: status.status === 'fulfilled' ? status.value.customerInfo : null,
        accountCreatedAt,
        openEndedPro: grant.status === 'fulfilled' && grant.value.isPro && grant.value.expiresAt === null,
        grantedProUntil: grant.status === 'fulfilled' && grant.value.isPro ? grant.value.expiresAt : null,
    };
}

let armedReturn: { remove: () => void } | null = null;

async function syncAfterRedeem(): Promise<void> {
    let entitled = false;
    try {
        await bounded(Purchases.syncPurchases(), SYNC_TIMEOUT_MS);
        const info = await bounded(Purchases.getCustomerInfo());
        entitled = !!info.entitlements.active['stash_ai_pro'];
    } catch {
        // The next status read picks the purchase up anyway.
    }
    notifySubscriptionsChanged();
    track('promo_offer_returned', { entitled });
}

/** Sync once, on the first return to the foreground after leaving for the App Store. */
function armSyncOnReturn(): void {
    if (armedReturn) return;
    let left = false;
    const sub = AppState.addEventListener('change', (state) => {
        if (state !== 'active') {
            left = true;
            return;
        }
        if (!left) return;
        sub.remove();
        armedReturn = null;
        void syncAfterRedeem();
    });
    armedReturn = sub;
}

/** Opens the App Store with the code filled in. Throws when the page cannot open. */
export async function openPromoOffer(
    offer: PromoOffer,
    surface: 'banner' | 'paywall',
    props: Record<string, string | number | boolean | null> = {},
): Promise<void> {
    track('promo_offer_redeem_tapped', { surface, ...props });
    armSyncOnReturn();
    try {
        await Linking.openURL(promoOfferUrl(offer.code));
    } catch (e) {
        armedReturn?.remove();
        armedReturn = null;
        throw e;
    }
}
