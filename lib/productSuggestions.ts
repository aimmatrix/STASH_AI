/**
 * lib/productSuggestions.ts — product discovery for the affordability card.
 *
 * Produces ONE shape, ShoppingCardState (lib/shoppingCardState.ts), from either
 *  - the `shopping-search` edge function (FEATURE_FLAGS.shoppingSearchV1), or
 *  - the legacy gemini-proxy `product_discovery` action.
 * Plan: docs/plans/budget-product-recommendations-2026-11-05.md.
 *
 * Hard rules enforced HERE as well as on the server (defence in depth — a
 * schema-valid reply is not a trustworthy one):
 *  - Only an offer whose COMPLETE total passes the stated bounds reaches
 *    `offers`. £50.01, or £48 + £4 delivery against "under £50", never does.
 *  - Unknown delivery is not free delivery: such an offer can only sit in
 *    `unconfirmedDelivery` (in range on the item price), never badged.
 *  - A missing/invalid price drops the offer. It never becomes £0.
 *  - Order is the server's ranking; affiliate wrapping never reorders.
 *  - A successful search with nothing usable is 'empty' (not an error);
 *    a network/proxy failure is 'error'; a quota refusal is 'rate_limited'.
 */

import { FunctionsHttpError } from '@supabase/supabase-js';
import { FEATURE_FLAGS } from '../constants/featureFlags';
import { invokeGeminiProxy } from './gemini_v2';
import { invokeAuthedFunction } from './functionAuth';
import { wrapAffiliate, affiliateConfigured, AFFILIATE_DISCLOSURE } from './affiliate';
import type { AffordabilityInput } from './affordability';
import { impactForShoppingOffer, impactForShoppingOfferUsing, majorToMinor } from './shoppingIntent';
import type { ImpactForTotal } from './shoppingIntent';
import type {
    ShoppingCardOffer,
    ShoppingCardState,
    ShoppingCardStatus,
} from './shoppingCardState';
import { withinBounds } from '../supabase/functions/_shared/shoppingContract';
import type {
    OfferAvailability,
    OfferCondition,
    OfferProvider,
    OfferVerification,
    ShoppingOfferV1,
    ShoppingRequestV1,
    ShoppingStatus,
} from '../supabase/functions/_shared/shoppingContract';

/** Contract limits (shoppingContract.ts): ≤4 ranked offers, ≤2 unconfirmed-delivery. */
export const MAX_OFFERS = 4;
export const MAX_UNCONFIRMED = 2;
/**
 * Overall client deadline for one search, auth refresh included. The server's own
 * whole-request deadline is 15 s (OVERALL_DEADLINE_MS in shoppingPipeline.ts, after
 * which it answers 'partial'), and a session refresh can take up to 10 s before the call
 * even leaves, so the client must wait longer than the server (pinned by a test).
 */
export const SHOPPING_CLIENT_TIMEOUT_MS = 25_000;

export interface ShoppingSearchParams {
    /** From buildShoppingRequest(). Carries every constraint that is enforced. */
    request: ShoppingRequestV1;
    /** The EXACT input that produced the card's AffordabilityResult (null/absent = unknown finances). */
    affordabilityInput?: AffordabilityInput | null;
    /**
     * Scores the full payable amount (major units, in `request.currency`) of one
     * offer. When given it REPLACES `affordabilityInput` scoring: this is how the
     * verdict card (affordability_result.v1) scores offers from the server's own
     * numbers. Absent = the legacy evaluateAffordability path, unchanged.
     */
    impactForTotal?: ImpactForTotal;
    /**
     * Only ever use the `shopping-search` function: with the flag off the result
     * is 'disabled' instead of falling back to the legacy product_discovery
     * action. Set by the verdict card's "Find options", which must not exist on
     * the legacy path.
     */
    shoppingSearchOnly?: boolean;
    /** Legacy product_discovery context only: the card's comfortable / full pool figures. */
    greenCeiling?: number;
    amberCeiling?: number;
    /** profiles.region display value — legacy product_discovery only. */
    region?: string;
    /**
     * Opaque id of this search. Echoed back in the result so the caller can
     * ignore a reply that is no longer the latest for its message.
     */
    requestKey?: string;
}

export interface ShoppingSearchResult {
    requestKey: string | undefined;
    state: ShoppingCardState;
}

/**
 * What to do with a finished search reply. A loading state must always end:
 *   ignore - the screen is gone, or a newer search for this message owns the card;
 *   fail   - the message is still on screen but the reply cannot be applied (the signed-in
 *            account changed, or the reply is for another request): publish `error` so
 *            "Try again" shows instead of a spinner that never ends;
 *   apply  - publish the reply.
 * `accountId` is the signed-in user id when the search started (a ref of user?.id, never the
 * user object and never the chat context, which is null while it loads).
 */
export function classifyShoppingReply(p: {
    mounted: boolean;
    latestRevision: number | undefined;
    revision: number;
    echoedKey: string | undefined;
    requestKey: string;
    startedAccountId: string | null;
    currentAccountId: string | null;
}): 'apply' | 'fail' | 'ignore' {
    if (!p.mounted || p.latestRevision !== p.revision) return 'ignore';
    if (p.echoedKey !== p.requestKey || p.currentAccountId !== p.startedAccountId) return 'fail';
    return 'apply';
}

/** A card state that carries no offers. */
export function emptyShoppingState(
    status: ShoppingCardStatus,
    request: ShoppingRequestV1 | null,
    source: ShoppingCardState['source'] = FEATURE_FLAGS.shoppingSearchV1 ? 'shopping_search' : 'legacy_product_discovery',
): ShoppingCardState {
    return { status, request, offers: [], unconfirmedDelivery: [], disclosure: '', source };
}

// ─────────────────────────────────────────────────────────────────────────────
// Validation helpers
// ─────────────────────────────────────────────────────────────────────────────

// Suffixes are matched at the END of the host: www.localbikeshop.co.uk is a real shop.
const PRIVATE_HOST_RE =
    /^(?:localhost$|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|0\.|\[.*\]$)|\.(?:local|internal)$/i;

/** https only, a real public hostname, no embedded credentials. */
export function isSafeRetailerUrl(raw: unknown): raw is string {
    if (typeof raw !== 'string' || raw.length > 2048) return false;
    let u: URL;
    try { u = new URL(raw); } catch { return false; }
    if (u.protocol !== 'https:') return false;
    if (u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    if (!host.includes('.') || PRIVATE_HOST_RE.test(host)) return false;
    // A bare IPv4 literal is never a retailer.
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return false;
    return true;
}

const STATUSES: readonly ShoppingStatus[] = [
    'ok', 'partial', 'empty', 'error', 'rate_limited', 'unsupported_market', 'disabled',
];
const PROVIDERS: readonly OfferProvider[] = ['parallel', 'ebay'];
const CONDITIONS: readonly OfferCondition[] = ['new', 'refurbished', 'used', 'unknown'];
const AVAILABILITY: readonly OfferAvailability[] = ['in_stock', 'out_of_stock', 'unknown'];
const VERIFICATIONS: readonly OfferVerification[] = ['verified', 'price_found'];

const isPosInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
const isNonNegInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const str = (v: unknown, max: number): string => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/**
 * Re-validate one server offer. Null = unusable, dropped. Never invents a
 * price: item price must be a positive integer, otherwise the offer is gone.
 */
export function sanitizeOffer(raw: unknown): ShoppingOfferV1 | null {
    if (!raw || typeof raw !== 'object') return null;
    const o = raw as Record<string, any>;
    if (!isPosInt(o.itemPriceMinor)) return null;
    if (!isSafeRetailerUrl(o.url)) return null;
    const title = str(o.title, 200);
    const merchant = str(o.merchant, 80);
    const currency = str(o.currency, 3).toUpperCase();
    if (!title || !merchant || currency.length !== 3) return null;
    if (!VERIFICATIONS.includes(o.verification)) return null;

    const deliveryMinor = o.deliveryMinor === null || o.deliveryMinor === undefined
        ? null
        : isNonNegInt(o.deliveryMinor) ? o.deliveryMinor : undefined;
    if (deliveryMinor === undefined) return null;
    const feesMinor = o.feesMinor === undefined || o.feesMinor === null ? 0 : o.feesMinor;
    if (!isNonNegInt(feesMinor)) return null;

    // The total is whatever the parts say — a server total that disagrees is not trusted.
    const totalMinor = deliveryMinor === null ? null : o.itemPriceMinor + deliveryMinor + feesMinor;
    if (isPosInt(o.totalMinor) && totalMinor !== null && o.totalMinor !== totalMinor) return null;
    const totalComplete = o.totalComplete === true && totalMinor !== null;

    const evidence = o.evidence && typeof o.evidence === 'object' ? o.evidence : {};
    return {
        id: str(o.id, 80) || `offer-${Math.abs(hash(`${o.url}|${o.itemPriceMinor}`))}`,
        provider: PROVIDERS.includes(o.provider) ? o.provider : 'parallel',
        url: o.url,
        merchant,
        title,
        condition: CONDITIONS.includes(o.condition) ? o.condition : 'unknown',
        quantity: isPosInt(o.quantity) ? o.quantity : 1,
        currency,
        itemPriceMinor: o.itemPriceMinor,
        deliveryMinor,
        feesMinor,
        totalMinor,
        totalComplete,
        availability: AVAILABILITY.includes(o.availability) ? o.availability : 'unknown',
        whyItFits: str(o.whyItFits, 160),
        evidence: {
            priceText: str((evidence as any).priceText, 120),
            sourceObservedAt: typeof (evidence as any).sourceObservedAt === 'string' ? (evidence as any).sourceObservedAt : null,
            retrievedAt: typeof (evidence as any).retrievedAt === 'string' ? (evidence as any).retrievedAt : new Date().toISOString(),
        },
        verification: o.verification,
        affiliateUrl: isSafeRetailerUrl(o.affiliateUrl) ? o.affiliateUrl : null,
    };
}

function hash(s: string): number {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return h;
}

/** True when this offer may sit in `offers`: complete total, same currency, in range. */
function qualifiesAsConfirmed(o: ShoppingOfferV1, req: ShoppingRequestV1): boolean {
    return o.totalComplete
        && o.totalMinor !== null
        && o.currency === req.currency
        && o.availability !== 'out_of_stock'
        && withinBounds(o.totalMinor, req.priceMin, req.priceMax);
}

/**
 * True when it may sit in `unconfirmedDelivery`: right currency and the best
 * KNOWN cost (the total when it is known but incomplete, else item + fees — a
 * lower bound on what the buyer pays) is still in range. An offer whose known
 * delivery already pushes it over the cap is over the cap, not "unconfirmed".
 */
function qualifiesAsUnconfirmed(o: ShoppingOfferV1, req: ShoppingRequestV1): boolean {
    const knownCost = o.totalMinor ?? o.itemPriceMinor + o.feesMinor;
    return o.currency === req.currency
        && o.availability !== 'out_of_stock'
        && withinBounds(knownCost, req.priceMin, req.priceMax);
}

/**
 * Attach an affiliate link — only to a validated https retailer URL, and only
 * for offers we found ourselves (eBay carries its own attribution server-side).
 * Falls back to null (open the direct URL). Never changes order.
 */
function withAffiliate(o: ShoppingOfferV1): ShoppingOfferV1 {
    if (o.affiliateUrl || o.provider !== 'parallel' || !isSafeRetailerUrl(o.url)) return o;
    if (!affiliateConfigured()) return o;
    try {
        const wrapped = wrapAffiliate(o.url);
        return wrapped && wrapped !== o.url && isSafeRetailerUrl(wrapped) ? { ...o, affiliateUrl: wrapped } : o;
    } catch {
        return o;
    }
}

/**
 * The one URL an offer tap may open: its affiliate link when it has a valid one, else the
 * retailer URL, and only ever https to a public host. Null = nothing safe to open (the caller
 * does nothing rather than hand the system browser an unvalidated address).
 */
export function offerTargetUrl(offer: { url?: unknown; affiliateUrl?: unknown }): string | null {
    if (isSafeRetailerUrl(offer.affiliateUrl)) return offer.affiliateUrl;
    if (isSafeRetailerUrl(offer.url)) return offer.url;
    return null;
}

const IMPACT_RANK = { safe: 0, tight: 1, unknown: 2, save_first: 3 } as const;

/** Score with `impactFor` when given (the offer's own currency must match `request.currency`), else the legacy input. */
function toCardOffer(
    o: ShoppingOfferV1,
    input: AffordabilityInput | null | undefined,
    impactFor?: ImpactForTotal,
    currency?: string,
): ShoppingCardOffer {
    return {
        ...o,
        impact: impactFor ? impactForShoppingOfferUsing(o, currency ?? o.currency, impactFor) : impactForShoppingOffer(o, input),
    };
}

function buildState(
    status: ShoppingCardStatus,
    request: ShoppingRequestV1,
    offers: ShoppingCardOffer[],
    unconfirmed: ShoppingCardOffer[],
    source: ShoppingCardState['source'],
): ShoppingCardState {
    const anyAffiliate = [...offers, ...unconfirmed].some((o) => !!o.affiliateUrl);
    return {
        status,
        request,
        offers,
        unconfirmedDelivery: unconfirmed,
        disclosure: anyAffiliate ? AFFILIATE_DISCLOSURE : '',
        source,
    };
}

// ─────────────────────────────────────────────────────────────────────────────
// New path: shopping-search
// ─────────────────────────────────────────────────────────────────────────────

/** Map a raw ShoppingResponseV1 to card state. Pure — exported for tests. */
export function mapShoppingResponse(
    raw: unknown,
    request: ShoppingRequestV1,
    affordabilityInput: AffordabilityInput | null | undefined,
    impactFor?: ImpactForTotal,
): ShoppingCardState {
    const src = 'shopping_search' as const;
    const r = raw && typeof raw === 'object' ? (raw as Record<string, any>) : null;
    if (!r || r.v !== 1 || !STATUSES.includes(r.status)) return emptyShoppingState('error', request, src);

    const status = r.status as ShoppingStatus;
    if (status === 'error' || status === 'rate_limited' || status === 'unsupported_market' || status === 'disabled') {
        return emptyShoppingState(status, request, src);
    }

    const offered = (Array.isArray(r.offers) ? r.offers : []).map(sanitizeOffer).filter((o): o is ShoppingOfferV1 => !!o);
    const unconfirmedRaw = (Array.isArray(r.unconfirmedDelivery) ? r.unconfirmedDelivery : [])
        .map(sanitizeOffer).filter((o): o is ShoppingOfferV1 => !!o);

    const confirmed: ShoppingOfferV1[] = [];
    const demoted: ShoppingOfferV1[] = [];
    for (const o of offered) {
        if (qualifiesAsConfirmed(o, request)) confirmed.push(o);
        // Not a confirmed match after all (over the cap with delivery, or total
        // incomplete). If its item price is in range it may still be shown, unbadged.
        else if (qualifiesAsUnconfirmed(o, request)) demoted.push({ ...o, totalComplete: false });
    }
    const unconfirmed = [...unconfirmedRaw, ...demoted]
        .filter((o) => qualifiesAsUnconfirmed(o, request))
        .map((o) => ({ ...o, totalComplete: false }));

    // Server order is the ranking and is preserved; affiliate wrapping happens after.
    const offers = confirmed.slice(0, MAX_OFFERS).map(withAffiliate).map((o) => toCardOffer(o, affordabilityInput, impactFor, request.currency));
    const unconfirmedOut = dedupeById(unconfirmed).slice(0, MAX_UNCONFIRMED)
        .map(withAffiliate).map((o) => toCardOffer(o, affordabilityInput, impactFor, request.currency));

    if (offers.length === 0 && unconfirmedOut.length === 0) return emptyShoppingState('empty', request, src);
    return buildState(status === 'partial' ? 'partial' : 'ok', request, offers, unconfirmedOut, src);
}

function dedupeById<T extends { id: string }>(xs: T[]): T[] {
    const seen = new Set<string>();
    return xs.filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true)));
}

/** HTTP status from a supabase-js functions error, else 0. */
function statusOfFunctionError(error: unknown): number {
    if (error instanceof FunctionsHttpError) {
        const s = (error.context as Response | undefined)?.status;
        return typeof s === 'number' ? s : 0;
    }
    const e = error as { context?: { status?: number }; status?: number } | null;
    return e?.context?.status ?? e?.status ?? 0;
}

async function searchViaEdgeFunction(p: ShoppingSearchParams): Promise<ShoppingCardState> {
    const src = 'shopping_search' as const;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        const timeout = new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
                controller.abort();
                reject(new Error('shopping_timeout'));
            }, SHOPPING_CLIENT_TIMEOUT_MS);
        });
        const call = invokeAuthedFunction('shopping-search', { body: p.request, signal: controller.signal });
        const { data, error } = await Promise.race([call, timeout]);
        if (error) {
            const status = statusOfFunctionError(error);
            // 429 = the per-user daily cap; 402 = the Pro gate on the same cap.
            if (status === 429 || status === 402) return emptyShoppingState('rate_limited', p.request, src);
            return emptyShoppingState('error', p.request, src);
        }
        return mapShoppingResponse(data, p.request, p.affordabilityInput, p.impactForTotal);
    } catch {
        return emptyShoppingState('error', p.request, src);
    } finally {
        if (timer) clearTimeout(timer);
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Legacy path: gemini-proxy product_discovery
// ─────────────────────────────────────────────────────────────────────────────

/** Proxy sentinels (lib/userFacingError.ts) that mean "you are out of searches". */
const QUOTA_SENTINELS = new Set(['RATE_LIMIT', 'ATLAS_QUOTA', 'PRO_REQUIRED']);

/**
 * Adapt product_discovery picks. They are model-researched, delivery-blind
 * prices, so every one is 'price_found', has no delivery, and lands ONLY in
 * unconfirmedDelivery — filtered by the stated range on the ITEM price.
 * A pick without a valid positive price, or without a grounded https link,
 * is dropped (a built search URL beside an exact price would be a false claim).
 */
export function mapLegacyProducts(
    parsed: unknown,
    request: ShoppingRequestV1,
    affordabilityInput: AffordabilityInput | null | undefined,
): ShoppingCardState {
    const src = 'legacy_product_discovery' as const;
    const products = (parsed as { products?: unknown } | null)?.products;
    if (!Array.isArray(products)) return emptyShoppingState('error', request, src);

    const retrievedAt = new Date().toISOString();
    const candidates: ShoppingOfferV1[] = [];
    products.forEach((item: any, i: number) => {
        const title = str(item?.name, 200);
        if (!title) return;
        // Missing / zero / negative / non-numeric → gone. Never £0.
        const itemPriceMinor = majorToMinor(item?.est_price, request.currency);
        if (itemPriceMinor === null) return;
        const itemCurrency = str(item?.currency, 3).toUpperCase() || request.currency;
        if (itemCurrency !== request.currency) return;
        const url = item?.link;
        if (!isSafeRetailerUrl(url)) return;
        const merchant = str(item?.merchant ?? item?.retailer, 80);
        if (!merchant) return;
        const offer: ShoppingOfferV1 = {
            id: `legacy-${i}`,
            // The contract has no 'gemini' provider; legacy picks are marked by state.source.
            provider: 'parallel',
            url,
            merchant,
            title,
            condition: 'unknown',
            quantity: 1,
            currency: request.currency,
            itemPriceMinor,
            deliveryMinor: null,
            feesMinor: 0,
            totalMinor: null,
            totalComplete: false,
            availability: 'unknown',
            whyItFits: str(item?.why_it_fits, 160),
            evidence: { priceText: '', sourceObservedAt: null, retrievedAt },
            verification: 'price_found',
            affiliateUrl: null,
        };
        if (qualifiesAsUnconfirmed(offer, request)) candidates.push(offer);
    });

    const scored = candidates.map((o) => toCardOffer(o, affordabilityInput));
    // Sort FIRST (kindest to the wallet, then cheapest), THEN limit.
    scored.sort((a, b) =>
        IMPACT_RANK[a.impact.kind] - IMPACT_RANK[b.impact.kind] || a.itemPriceMinor - b.itemPriceMinor);
    const unconfirmed = scored.slice(0, MAX_UNCONFIRMED);

    if (unconfirmed.length === 0) return emptyShoppingState('empty', request, src);
    // Legacy grounded links are redirects; wrapping one would break the hop, so no affiliate here.
    return buildState('ok', request, [], unconfirmed, src);
}

async function searchViaLegacy(p: ShoppingSearchParams): Promise<ShoppingCardState> {
    const src = 'legacy_product_discovery' as const;
    const { request } = p;
    let raw: unknown;
    try {
        raw = await invokeGeminiProxy('product_discovery', {
            query: request.query,
            greenCeiling: p.greenCeiling ?? 0,
            amberCeiling: p.amberCeiling ?? 0,
            currencyCode: request.currency,
            region: p.region ?? '',
        });
    } catch (e) {
        const msg = e instanceof Error ? e.message : '';
        return emptyShoppingState(QUOTA_SENTINELS.has(msg) ? 'rate_limited' : 'error', request, src);
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(typeof raw === 'string' ? raw : JSON.stringify(raw));
    } catch {
        return emptyShoppingState('error', request, src);
    }
    return mapLegacyProducts(parsed, request, p.affordabilityInput);
}

// ─────────────────────────────────────────────────────────────────────────────
// Entry point
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Search for products matching `p.request` and return the card's shopping
 * state. Never throws; failures are states. The caller must compare
 * `requestKey` with its latest for the message and drop a late reply.
 */
export async function getShoppingSuggestions(p: ShoppingSearchParams): Promise<ShoppingSearchResult> {
    let state: ShoppingCardState;
    try {
        if (p.shoppingSearchOnly && !FEATURE_FLAGS.shoppingSearchV1) {
            state = emptyShoppingState('disabled', p.request);
        } else if (!FEATURE_FLAGS.productDiscovery && !FEATURE_FLAGS.shoppingSearchV1) {
            state = emptyShoppingState('disabled', p.request);
        } else if (FEATURE_FLAGS.shoppingSearchV1) {
            state = await searchViaEdgeFunction(p);
        } else {
            state = await searchViaLegacy(p);
        }
    } catch {
        state = emptyShoppingState('error', p.request);
    }
    return { requestKey: p.requestKey, state };
}
