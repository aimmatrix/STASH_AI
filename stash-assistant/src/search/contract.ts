// Ported from supabase/functions/_shared/shoppingContract.ts at 1b789c56 (task 9.5). Unchanged apart from this header.
//
// Versioned contract for product search requests and offers. PURE TYPES + tiny
// pure helpers only: no I/O, no network.
//
// Money crosses this boundary in integer MINOR units (pence). Major-unit floats
// are only for display, at the edge.

export const SHOPPING_CONTRACT_VERSION = 1 as const;

/** find = "find me X under £50"; evaluate = "can I buy this £50 thing?";
 *  browse_later = explicitly looking, not buying now. */
export type ShoppingIntent = 'find' | 'evaluate' | 'browse_later';

/** New by default; used/refurb only when the user asked for it. */
export type ConditionPreference = 'new' | 'refurbished_ok' | 'used_ok';

/** Where the price cap came from. An explicit cap is always enforced. */
export type BudgetSource = 'stated' | 'suggested' | 'unknown';

export interface PriceBound {
    /** Integer minor units (pence). */
    minor: number;
    /** "up to £50" → true; "under £50" → false. */
    inclusive: boolean;
}

export interface ShoppingRequestV1 {
    v: typeof SHOPPING_CONTRACT_VERSION;
    intent: ShoppingIntent;
    /** Sanitized product query only — never chat text, never finances. ≤120 chars. */
    query: string;
    /** Hard requirements the user stated ("wireless", "USB-C"). ≤5, each ≤40 chars. */
    mustHaves: string[];
    quantity: number;
    priceMin: PriceBound | null;
    priceMax: PriceBound | null;
    /** ISO 4217, upper-case. Offers in another currency are rejected. */
    currency: string;
    /** ISO 3166-1 alpha-2, upper-case (e.g. 'GB'). */
    country: string;
    condition: ConditionPreference;
    budgetSource: BudgetSource;
}

export type OfferProvider = 'parallel' | 'ebay';
export type OfferCondition = 'new' | 'refurbished' | 'used' | 'unknown';
export type OfferAvailability = 'in_stock' | 'out_of_stock' | 'unknown';

/**
 * verified    — price, variant and link tied to the same live-ish product page.
 * price_found — price seen on the page but freshness/source age unknown.
 * Anything weaker never reaches the main results.
 */
export type OfferVerification = 'verified' | 'price_found';

export interface ShoppingOfferV1 {
    /** Stable within one response. */
    id: string;
    provider: OfferProvider;
    /** Canonical https retailer product URL (server-resolved, never model-typed). */
    url: string;
    merchant: string;
    title: string;
    condition: OfferCondition;
    quantity: number;
    currency: string;
    itemPriceMinor: number;
    /** null = delivery cost not confirmed (NOT free). */
    deliveryMinor: number | null;
    /** Known mandatory fees; 0 when none found. */
    feesMinor: number;
    /** item + delivery + fees; null when deliveryMinor is null. */
    totalMinor: number | null;
    /** True only when every component of totalMinor is confirmed. */
    totalComplete: boolean;
    availability: OfferAvailability;
    /** ≤15 words, evidence-backed only. */
    whyItFits: string;
    evidence: {
        /** Short verbatim price snippet from the page. */
        priceText: string;
        /** Source page age if the provider reported one (ISO), else null. */
        sourceObservedAt: string | null;
        /** When we retrieved it (ISO). */
        retrievedAt: string;
        /** Parallel's date for the copy read (YYYY-MM-DD): how long this price may be kept. */
        copyDay?: string;
        /** Where the evidence came from. Absent = the product page itself was read.
         *  'search_excerpt' = the page could not be read, so price/delivery/stock
         *  come from the search result's text (never shown as 'verified'). */
        source?: 'page' | 'search_excerpt';
    };
    verification: OfferVerification;
    /** Added after ranking; null when no active programme applies. */
    affiliateUrl: string | null;
}

export type ShoppingStatus =
    | 'ok'                 // ≥1 offer in `offers`
    | 'partial'            // deadline hit; offers are the verified subset so far
    | 'empty'              // search worked, nothing passed validation
    | 'error'              // provider/network failure
    | 'rate_limited'       // per-user daily cap
    | 'unsupported_market' // country/currency we don't search
    | 'disabled'           // kill switch off
    | 'busy'               // production readiness (R7-6, Builder F): the service's per-minute burst, or another find of theirs still running
    | 'ceiling';           // production readiness (R7-6, Builder F): the service's daily ceiling (back at midnight UTC)

export type RejectionReason =
    | 'over_max'
    | 'under_min'
    | 'currency_mismatch'
    | 'missing_price'
    | 'installment_or_bid'
    | 'out_of_stock'
    | 'wrong_variant'
    | 'not_product_page'
    /** A real product, but not the kind of thing asked for. */
    | 'wrong_item'
    /** Never shown in a money app, whatever was asked: adult products. */
    | 'unsuitable'
    | 'condition_mismatch'
    | 'bad_url'
    | 'duplicate';

export interface ShoppingResponseV1 {
    v: typeof SHOPPING_CONTRACT_VERSION;
    requestId: string;
    status: ShoppingStatus;
    /** Echo of the validated request (what was actually searched). */
    request: ShoppingRequestV1;
    /** Every offer here passed ALL hard constraints with a complete total. ≤4, ranked. */
    offers: ShoppingOfferV1[];
    /** In range on item price but delivery not confirmed. Shown separately, never badged. ≤2. */
    unconfirmedDelivery: ShoppingOfferV1[];
    rejectedCounts: Partial<Record<RejectionReason, number>>;
    elapsedMs: number;
}

/** People a purchase can be for. "Buy my girlfriend a bag": the bag is the item, she is not. */
export const RECIPIENT_WORDS: ReadonlySet<string> = new Set([
    'girlfriend', 'boyfriend', 'gf', 'bf', 'wife', 'husband', 'partner', 'fiance', 'fiancee', 'fiancé', 'fiancée',
    'mum', 'mom', 'mam', 'mother', 'dad', 'father', 'sister', 'brother', 'sis', 'bro', 'son', 'daughter', 'kid', 'kids',
    'child', 'children', 'baby', 'friend', 'friends', 'mate', 'mates', 'bestie', 'nan', 'nana', 'gran', 'granny',
    'grandma', 'grandad', 'granddad', 'grandpa', 'auntie', 'aunty', 'aunt', 'uncle', 'cousin', 'niece', 'nephew',
    'boss', 'colleague', 'flatmate', 'housemate', 'roommate', 'teacher', 'her', 'him', 'them', 'us', 'me', 'myself',
    'someone', 'somebody', 'everyone',
]);

/** Words that name no product at all, alone or with each other. */
const NOT_A_PRODUCT_WORDS: ReadonlySet<string> = new Set([
    'gift', 'gifts', 'present', 'presents', 'something', 'anything', 'thing', 'things', 'stuff', 'it', 'this', 'that',
    'one', 'ones', 'new', 'nice', 'good', 'my', 'a', 'an', 'the', 'for', 'some', 'her', 'his', 'their', 'our',
]);

/** False when the words name a person or nothing, so a shop search could only return nonsense. */
export function isSearchableQuery(query: string): boolean {
    const words = query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    return words.some((w) => !RECIPIENT_WORDS.has(w) && !NOT_A_PRODUCT_WORDS.has(w));
}

/** True when `totalMinor` satisfies both bounds. Pure; used on BOTH sides. */
export function withinBounds(
    totalMinor: number,
    min: PriceBound | null,
    max: PriceBound | null,
): boolean {
    if (!Number.isInteger(totalMinor) || totalMinor <= 0) return false;
    if (max) {
        if (max.inclusive ? totalMinor > max.minor : totalMinor >= max.minor) return false;
    }
    if (min) {
        if (min.inclusive ? totalMinor < min.minor : totalMinor <= min.minor) return false;
    }
    return true;
}
