/**
 * lib/shoppingCardState.ts — the ONE shape AffordabilityCard renders for its
 * product section. Produced by lib/productSuggestions.ts (from either the new
 * `shopping-search` function or the legacy `product_discovery` action), consumed
 * by components/AffordabilityCard.tsx. Types only.
 */
import type {
    ShoppingOfferV1,
    ShoppingRequestV1,
    ShoppingStatus,
} from '../supabase/functions/_shared/shoppingContract';

/**
 * Money impact of buying ONE offer, computed client-side with the same
 * evaluateAffordability() the purchase check uses — never by a model.
 *  safe       — green verdict and no committed-bills/buffer breach.
 *  tight      — amber, or green but leaves little; still no breach.
 *  save_first — red, or breaches bills/buffer, or zero spending capacity.
 *  unknown    — financial context missing; make NO affordability claim.
 */
export type OfferImpactKind = 'safe' | 'tight' | 'save_first' | 'unknown';

/**
 * What `remainingAfter` is left OF. Absent = until payday (the legacy card's pool).
 * weekend / budget come from a verdict whose window is the weekend, a date, or today with no price.
 */
export type OfferImpactScope = 'payday' | 'weekend' | 'budget';

export interface OfferImpact {
    kind: OfferImpactKind;
    scope?: OfferImpactScope;
    /** Spending money left until payday after buying, major units; null when unknown. */
    remainingAfter: number | null;
}

export interface ShoppingCardOffer extends ShoppingOfferV1 {
    impact: OfferImpact;
}

/**
 * 'loading' and 'offline' are client-only: the search is in flight, or was not
 * sent because the device has no connection (nothing is spent, nothing is stale).
 */
export type ShoppingCardStatus = 'loading' | 'offline' | ShoppingStatus;

export interface ShoppingCardState {
    status: ShoppingCardStatus;
    /** The constraints actually searched — rendered as the "Wireless headphones · under £50 · new" line. */
    request: ShoppingRequestV1 | null;
    offers: ShoppingCardOffer[];
    unconfirmedDelivery: ShoppingCardOffer[];
    /** Affiliate disclosure, shown only when some offer carries an affiliateUrl. */
    disclosure: string;
    /** Which backend produced this — analytics only. */
    source: 'shopping_search' | 'legacy_product_discovery';
}
