// supabase/functions/_shared/shoppingOffers.ts
//
// The deterministic half of budget product recommendations: request
// sanitization, offer normalization, hard-constraint rejection, dedupe and
// ranking. Plan: docs/plans/budget-product-recommendations-2026-11-05.md
// (sections 2 and 4).
//
// ── The one rule this module exists to enforce ───────────────────────────────
//
// A model (Gemini) reads retailer pages and proposes CANDIDATES. It never
// decides what reaches the user. Every candidate is re-checked here, by code:
//
//   - the URL was resolved by the server from a source index, and is checked
//     again (https, public host, no credentials);
//   - the price is a finite positive number whose own quoted snippet contains
//     that same amount in the same currency (so a hallucinated "£39.99" next
//     to a snippet that says "£49.99" is dropped, not trusted);
//   - the total (item + delivery + fees) is tested against the user's range
//     with withinBounds() from the shared contract, the same function the app
//     re-runs on its side.
//
// Dropping is always safe: showing one honest offer, or none, costs nothing,
// while showing one wrong price is the failure this whole design is built to
// prevent. We never relax the range, never switch new → used, never pad.
//
// Pure: no Deno globals, no network, no remote imports. jest imports this file
// directly (see __tests__/shoppingOffers.test.ts).

import { currencyDecimals, formatMoney } from './moneyFormat.ts';
import { minorUnitFactor } from './minorUnits.ts';
import {
    SHOPPING_CONTRACT_VERSION,
    withinBounds,
    type BudgetSource,
    type ConditionPreference,
    type OfferAvailability,
    type OfferCondition,
    type OfferProvider,
    type OfferVerification,
    type PriceBound,
    type RejectionReason,
    type ShoppingIntent,
    type ShoppingOfferV1,
    type ShoppingRequestV1,
} from './shoppingContract.ts';

// ── Limits ───────────────────────────────────────────────────────────────────

export const MAX_QUERY_CHARS = 120;
export const MAX_MUST_HAVES = 5;
export const MAX_MUST_HAVE_CHARS = 40;
export const MAX_QUANTITY = 10;
export const MAX_OFFERS = 4;
export const MAX_UNCONFIRMED_DELIVERY = 2;
/** A page whose provider-reported age is within this window counts as 'verified'. */
export const VERIFIED_MAX_AGE_MS = 10 * 60 * 1000;

const MAX_TITLE_CHARS = 140;
const MAX_MERCHANT_CHARS = 60;
const MAX_PRICE_TEXT_CHARS = 120;
const MAX_URL_CHARS = 2048;

/** Markets the pilot searches. Parallel's geo-targeting is NOT proof of
 *  GBP pricing or UK delivery, so the offers are still validated per currency. */
const SUPPORTED_MARKETS: Readonly<Record<string, string>> = { GB: 'GBP' };

export function isSupportedMarket(country: string, currency: string): boolean {
    return SUPPORTED_MARKETS[country] === currency;
}

// ── Text sanitization ────────────────────────────────────────────────────────

const URL_RE = /\b(?:https?:\/\/|www\.)\S+/gi;
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;

/**
 * Free text that is allowed to leave the app (to Parallel) or to be echoed:
 * no URLs, no newlines or control characters, collapsed whitespace, hard cap.
 */
export function sanitizeFreeText(value: unknown, maxChars: number): string {
    if (typeof value !== 'string') return '';
    return value
        .replace(URL_RE, ' ')
        .replace(CONTROL_RE, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxChars)
        .trim();
}

// ── Request validation ───────────────────────────────────────────────────────

export type SanitizeResult =
    | { ok: true; request: ShoppingRequestV1 }
    | { ok: false; error: string };

const INTENTS: readonly ShoppingIntent[] = ['find', 'evaluate', 'browse_later'];
const CONDITION_PREFS: readonly ConditionPreference[] = ['new', 'refurbished_ok', 'used_ok'];
const BUDGET_SOURCES: readonly BudgetSource[] = ['stated', 'suggested', 'unknown'];

type BoundParse = { ok: true; bound: PriceBound | null } | { ok: false };

function parseBound(raw: unknown, allowZero: boolean): BoundParse {
    if (raw === null || raw === undefined) return { ok: true, bound: null };
    if (typeof raw !== 'object') return { ok: false };
    const { minor, inclusive } = raw as { minor?: unknown; inclusive?: unknown };
    // Integer minor units only. A float here is a client bug, not something to round.
    if (typeof minor !== 'number' || !Number.isSafeInteger(minor)) return { ok: false };
    if (typeof inclusive !== 'boolean') return { ok: false };
    if (minor < 0 || (!allowZero && minor === 0)) return { ok: false };
    // A zero minimum is "no minimum".
    if (allowZero && minor === 0) return { ok: true, bound: null };
    return { ok: true, bound: { minor, inclusive } };
}

/**
 * Validate and rebuild a request from untrusted JSON. The result is a fresh
 * object holding only contract fields, so nothing else the client sent (user
 * ids, balances, chat text) can ride along to a provider.
 */
export function sanitizeShoppingRequest(raw: unknown): SanitizeResult {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return { ok: false, error: 'request must be an object' };
    }
    const r = raw as Record<string, unknown>;
    if (r.v !== SHOPPING_CONTRACT_VERSION) return { ok: false, error: 'unsupported contract version' };

    const intent = INTENTS.includes(r.intent as ShoppingIntent) ? (r.intent as ShoppingIntent) : 'find';

    const query = sanitizeFreeText(r.query, MAX_QUERY_CHARS);
    if (!query) return { ok: false, error: 'query is required' };

    const mustHaves: string[] = [];
    if (Array.isArray(r.mustHaves)) {
        for (const item of r.mustHaves) {
            const clean = sanitizeFreeText(item, MAX_MUST_HAVE_CHARS);
            if (clean && !mustHaves.some((m) => m.toLowerCase() === clean.toLowerCase())) mustHaves.push(clean);
            if (mustHaves.length >= MAX_MUST_HAVES) break;
        }
    }

    const qtyRaw = Number(r.quantity);
    const quantity = Number.isInteger(qtyRaw) && qtyRaw >= 1 ? Math.min(qtyRaw, MAX_QUANTITY) : 1;

    const min = parseBound(r.priceMin, true);
    const max = parseBound(r.priceMax, false);
    if (!min.ok) return { ok: false, error: 'invalid priceMin' };
    if (!max.ok) return { ok: false, error: 'invalid priceMax' };
    if (min.bound && max.bound) {
        const impossible =
            min.bound.minor > max.bound.minor ||
            (min.bound.minor === max.bound.minor && !(min.bound.inclusive && max.bound.inclusive));
        if (impossible) return { ok: false, error: 'price range is empty' };
    }

    const currency = typeof r.currency === 'string' ? r.currency.trim().toUpperCase() : '';
    if (!/^[A-Z]{3}$/.test(currency)) return { ok: false, error: 'invalid currency' };
    const country = typeof r.country === 'string' ? r.country.trim().toUpperCase() : '';
    if (!/^[A-Z]{2}$/.test(country)) return { ok: false, error: 'invalid country' };

    const condition = CONDITION_PREFS.includes(r.condition as ConditionPreference)
        ? (r.condition as ConditionPreference)
        : 'new';
    const budgetSource = BUDGET_SOURCES.includes(r.budgetSource as BudgetSource)
        ? (r.budgetSource as BudgetSource)
        : 'unknown';

    return {
        ok: true,
        request: {
            v: SHOPPING_CONTRACT_VERSION,
            intent,
            query,
            mustHaves,
            quantity,
            priceMin: min.bound,
            priceMax: max.bound,
            currency,
            country,
            condition,
            budgetSource,
        },
    };
}

// ── URLs ─────────────────────────────────────────────────────────────────────

const PRIVATE_SUFFIXES = ['.local', '.localhost', '.internal', '.localdomain', '.lan', '.home', '.home.arpa', '.corp', '.intranet'];

/**
 * A retailer product URL we are willing to fetch or link to. Returns the
 * normalized URL (no fragment) or null. https only, no embedded credentials,
 * no IP literals (v4, v6 or numeric-integer forms), no single-label or
 * private-network hostnames, no unusual ports.
 */
export function validateOfferUrl(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (!text || text.length > MAX_URL_CHARS || /\s/.test(text)) return null;
    let url: URL;
    try {
        url = new URL(text);
    } catch {
        return null;
    }
    if (url.protocol !== 'https:') return null;
    if (url.username || url.password) return null;
    if (url.port && url.port !== '443') return null;

    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    if (!host || host.startsWith('[')) return null; // IPv6 literal
    if (host === 'localhost' || PRIVATE_SUFFIXES.some((s) => host.endsWith(s))) return null;
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return null;
    // The last label must be a real TLD: letters (or punycode). This also
    // rejects dotted-quad IPv4 and numeric-integer IP forms ("2130706433").
    const tld = host.slice(host.lastIndexOf('.') + 1);
    if (!/^(?:[a-z]{2,}|xn--[a-z0-9-]+)$/.test(tld)) return null;

    url.hash = '';
    return url.toString();
}

function hostOf(url: string): string {
    try {
        return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    } catch {
        return '';
    }
}

// ── Money ────────────────────────────────────────────────────────────────────

/**
 * Major-unit number (as a model reports it) → integer minor units. Null for
 * anything that is not a finite, positive amount representable in the
 * currency's own precision. Never coerces: "" / null / NaN / 0 / -3 → null.
 */
export function majorToMinor(value: unknown, currency: string): number | null {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
    const scaled = value * minorUnitFactor(currency);
    const rounded = Math.round(scaled);
    if (Math.abs(scaled - rounded) > 1e-6) return null; // £4.999 is not a price
    if (!Number.isSafeInteger(rounded) || rounded <= 0) return null;
    return rounded;
}

/** Like majorToMinor but zero is allowed (free delivery, no fees). */
function majorToMinorAllowZero(value: unknown, currency: string): number | null {
    if (value === 0) return 0;
    return majorToMinor(value, currency);
}

interface MoneyToken {
    minor: number;
    /** The marker written next to the amount: "£", "€", "$" or an ISO code; never null here. */
    marker: string;
}

const MONEY_RE =
    /(?:(GBP|EUR|USD|CAD|AUD|NZD|CHF|[£€$])\s?)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,3}))?(?:\s?(GBP|EUR|USD|CAD|AUD|NZD|CHF))?(?![\d])/gi;

/**
 * Every amount in `text` that is written WITH a currency marker. Bare numbers
 * ("XM5", "48.99") are ignored on purpose: a price snippet that cannot say its
 * currency is not evidence of one.
 */
export function moneyTokens(text: string, currency: string): MoneyToken[] {
    const decimals = currencyDecimals(currency);
    const factor = minorUnitFactor(currency);
    const out: MoneyToken[] = [];
    for (const m of text.matchAll(MONEY_RE)) {
        const marker = (m[1] ?? m[4] ?? '').toUpperCase();
        if (!marker) continue;
        const whole = Number(m[2].replace(/,/g, ''));
        const fracDigits = m[3] ?? '';
        if (fracDigits.length > decimals) continue;
        const frac = decimals === 0 ? 0 : Number((fracDigits + '0'.repeat(decimals)).slice(0, decimals) || '0');
        const minor = whole * factor + frac;
        if (Number.isSafeInteger(minor) && minor > 0) out.push({ minor, marker });
    }
    return out;
}

function markerFitsCurrency(marker: string, currency: string): boolean {
    switch (marker) {
        case '£': return currency === 'GBP';
        case '€': return currency === 'EUR';
        case '$': return ['USD', 'CAD', 'AUD', 'NZD', 'SGD', 'HKD', 'MXN'].includes(currency);
        default: return marker === currency;
    }
}

/**
 * Does `priceText` actually show `claimedMinor`? ('ok'), show it in another
 * currency ('currency'), or not show it at all ('absent').
 */
export function priceTextSupports(
    priceText: string,
    claimedMinor: number,
    currency: string,
): 'ok' | 'currency' | 'absent' {
    const tokens = moneyTokens(priceText, currency).filter((t) => t.minor === claimedMinor);
    if (tokens.length === 0) return 'absent';
    return tokens.some((t) => markerFitsCurrency(t.marker, currency)) ? 'ok' : 'currency';
}

/**
 * Does the (untrusted) page excerpt really contain the quoted snippet? Used to
 * stop a model "quoting" text that is not on the page. Whitespace/case/markdown
 * emphasis tolerant, otherwise verbatim.
 */
export function snippetAppearsIn(snippet: string, pageText: string): boolean {
    const norm = (s: string) => s.replace(/[*_`\\]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
    const needle = norm(snippet);
    if (needle.length < 3) return false;
    return norm(pageText).includes(needle);
}

/** 'verified' only when the provider reported a precise source time within 10 minutes. */
export function verificationFor(
    sourceObservedAt: string | null,
    retrievedAtIso: string,
): OfferVerification {
    if (!sourceObservedAt) return 'price_found';
    const observed = Date.parse(sourceObservedAt);
    const retrieved = Date.parse(retrievedAtIso);
    if (!Number.isFinite(observed) || !Number.isFinite(retrieved)) return 'price_found';
    const age = retrieved - observed;
    // A future timestamp is clock skew or garbage, not freshness.
    return age >= 0 && age <= VERIFIED_MAX_AGE_MS ? 'verified' : 'price_found';
}

/** Provider-reported full timestamps only. A bare date ("2026-11-05") is a publish date, not a page age. */
export function parseProviderTimestamp(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null;
    // Midnight UTC exactly is a date promoted to a timestamp (the Parallel MCP
    // reports "acquired_at":"2026-11-04T00:00:00Z"), not a measured page age.
    if (/T00:00(?::00(?:\.0+)?)?(?:Z|[+-]00:?00)?$/.test(value)) return null;
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

// ── Candidates → offers ──────────────────────────────────────────────────────

/**
 * What the extraction stage hands in. Every field is `unknown` on purpose: it
 * came from a model reading untrusted page text, so each one is validated here.
 * `url` is the SERVER's resolution of a numeric source index, never model text.
 */
export interface RawOfferCandidate {
    provider?: OfferProvider;
    url: unknown;
    merchant?: unknown;
    title?: unknown;
    /** Stable product identity (MPN/GTIN/normalized name) used to dedupe sellers. */
    productKey?: unknown;
    condition?: unknown;
    currency?: unknown;
    /** Major units, as printed on the page. */
    itemPrice?: unknown;
    /** Short verbatim price snippet from the page. */
    priceText?: unknown;
    /** Major units; null/undefined = not found. 0 only with a deliveryText that says so. */
    deliveryPrice?: unknown;
    deliveryText?: unknown;
    /** Known mandatory fees in major units (default 0). */
    feesPrice?: unknown;
    /** Duties / unknown taxes / surcharges not priced → total is incomplete. */
    feesIncomplete?: unknown;
    availability?: unknown;
    isProductPage?: unknown;
    /** 'match' | 'mismatch' | 'unknown' relative to the request. */
    variantMatch?: unknown;
    /** true = page satisfies the must-haves, false = it does not, null = cannot tell. */
    meetsMustHaves?: unknown;
    isAccessory?: unknown;
    isInstallmentOnly?: unknown;
    isAuction?: unknown;
    /** Member-only / voucher / trade-in price rather than the ordinary payable price. */
    conditionalPrice?: unknown;
    /** Provider-reported source age (full ISO timestamp), else null. NEVER our own clock. */
    sourceObservedAt?: unknown;
    /** true = the facts were read from a search-result excerpt because the page itself could not be read. */
    fromSearchExcerpt?: boolean;
}

export interface OfferDraft {
    offer: ShoppingOfferV1;
    /** Higher = fits the request better (exact variant, must-haves met). */
    suitability: number;
    /** Dedupe identity. */
    key: string;
}

export type NormalizeResult =
    | { kind: 'accepted'; draft: OfferDraft }
    | { kind: 'rejected'; reason: RejectionReason };

/** "Free delivery", "free shipping", "delivery included", "£0.00 delivery". */
const FREE_DELIVERY_RE = /\b(?:free|no (?:delivery|shipping|postage) (?:charge|cost|fee)|(?:delivery|shipping|postage) (?:is )?included)\b|[£€$]\s?0(?:\.00?)?(?!\d)/i;

/** "Free over £50", "free when you spend…": free only above a threshold is not free for this basket. */
const CONDITIONAL_DELIVERY_RE = /\b(?:over|above|spend|orders? (?:of|over)|when you|if you|minimum|min\.?|from|members?|prime|subscribers?)\b/i;

/** "Delivery from £4.99", "up to £9.99", "estimated": a lower/upper bound or a guess, not the cost for this basket.
 *  Found by the live spot-check (The Range showed "Delivery to: B97 from £4.99"). */
const VARIABLE_DELIVERY_RE = /\b(?:from|starting at|starts at|up to|estimated|est\.?|varies|depending)\b/i;

/** A price labelled RRP / SSP / trade / wholesale is a list or trade figure, not what a shopper pays.
 *  Found by the live spot-check (rkwltd.com showed "SSP: £13.99" beside "Log In for Trade Price"). */
const NOT_SHOPPER_PRICE_RE = /\b(?:rrp|ssp|msrp|trade|wholesale|list price|suggested|ex\.? ?vat|excl(?:\.|uding)? ?vat)\b|\+ ?vat\b/i;

const OFFER_CONDITIONS: readonly OfferCondition[] = ['new', 'refurbished', 'used', 'unknown'];
const AVAILABILITIES: readonly OfferAvailability[] = ['in_stock', 'out_of_stock', 'unknown'];

function conditionAllowed(pref: ConditionPreference, offer: OfferCondition): boolean {
    switch (pref) {
        // New means new. An unlabelled condition is not "new".
        case 'new': return offer === 'new';
        case 'refurbished_ok': return offer === 'new' || offer === 'refurbished';
        case 'used_ok': return offer !== 'unknown';
    }
}

function normalizeKey(text: string): string {
    return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).sort().join(' ');
}

function whyItFitsFor(
    condition: OfferCondition,
    availability: OfferAvailability,
    deliveryMinor: number | null,
    currency: string,
): string {
    const parts: string[] = [];
    if (condition === 'new') parts.push('New');
    else if (condition === 'refurbished') parts.push('Refurbished');
    else if (condition === 'used') parts.push('Used');
    if (availability === 'in_stock') parts.push('In stock');
    if (deliveryMinor === null) parts.push('Delivery not confirmed');
    else if (deliveryMinor === 0) parts.push('Free delivery');
    else parts.push(`${formatMoney(deliveryMinor / minorUnitFactor(currency), currency)} delivery`);
    return parts.join(' · ');
}

/**
 * Validate ONE candidate against the request. Either a fully normalized draft
 * or the single first reason it was rejected.
 */
export function normalizeOfferCandidate(
    c: RawOfferCandidate,
    req: ShoppingRequestV1,
    retrievedAtIso: string,
): NormalizeResult {
    const reject = (reason: RejectionReason): NormalizeResult => ({ kind: 'rejected', reason });

    const url = validateOfferUrl(c.url);
    if (!url) return reject('bad_url');

    if (c.isProductPage !== true) return reject('not_product_page');

    if (c.variantMatch === 'mismatch' || c.isAccessory === true || c.meetsMustHaves === false) {
        return reject('wrong_variant');
    }

    const condition: OfferCondition = OFFER_CONDITIONS.includes(c.condition as OfferCondition)
        ? (c.condition as OfferCondition)
        : 'unknown';
    if (!conditionAllowed(req.condition, condition)) return reject('condition_mismatch');

    const availability: OfferAvailability = AVAILABILITIES.includes(c.availability as OfferAvailability)
        ? (c.availability as OfferAvailability)
        : 'unknown';
    if (availability === 'out_of_stock') return reject('out_of_stock');

    if (c.isInstallmentOnly === true || c.isAuction === true) return reject('installment_or_bid');

    // ── Price ────────────────────────────────────────────────────────────────
    const unitMinor = majorToMinor(c.itemPrice, req.currency);
    if (unitMinor === null || c.conditionalPrice === true) return reject('missing_price');

    const offerCurrency = typeof c.currency === 'string' ? c.currency.trim().toUpperCase() : '';
    if (offerCurrency !== req.currency) return reject('currency_mismatch');

    const priceText = sanitizeFreeText(c.priceText, MAX_PRICE_TEXT_CHARS);
    if (NOT_SHOPPER_PRICE_RE.test(priceText)) return reject('missing_price');
    const support = priceTextSupports(priceText, unitMinor, req.currency);
    if (support === 'currency') return reject('currency_mismatch');
    // The snippet must show the amount we are claiming, with a currency.
    if (support === 'absent') return reject('missing_price');

    const itemPriceMinor = unitMinor * req.quantity;

    // ── Delivery and fees ────────────────────────────────────────────────────
    // Delivery counts as known only when the page evidence for it was quoted.
    // Unknown delivery is NOT free delivery.
    const deliveryText = sanitizeFreeText(c.deliveryText, MAX_PRICE_TEXT_CHARS);
    const deliveryClaim = deliveryText ? majorToMinorAllowZero(c.deliveryPrice, req.currency) : null;
    // The quoted delivery text must itself back the figure: a free-delivery
    // phrase for 0, the same amount (with a currency) for anything else.
    const deliveryMinor: number | null =
        deliveryClaim === null
            ? null
            : deliveryClaim === 0
                ? (FREE_DELIVERY_RE.test(deliveryText) && !CONDITIONAL_DELIVERY_RE.test(deliveryText) ? 0 : null)
                : priceTextSupports(deliveryText, deliveryClaim, req.currency) === 'ok' && !VARIABLE_DELIVERY_RE.test(deliveryText)
                    ? deliveryClaim
                    : null;

    const feesRaw = c.feesPrice === undefined || c.feesPrice === null ? 0 : majorToMinorAllowZero(c.feesPrice, req.currency);
    // A fee figure we cannot trust makes the total incomplete, not zero.
    const feesMinor = feesRaw ?? 0;
    const feesUnknown = feesRaw === null || c.feesIncomplete === true;

    const totalComplete = deliveryMinor !== null && !feesUnknown;
    const totalMinor = deliveryMinor === null ? null : itemPriceMinor + deliveryMinor + feesMinor;

    // The cost we can vouch for so far. Delivery and unknown fees only ever
    // ADD, so if even this misses the range the offer cannot qualify.
    const knownCost = itemPriceMinor + (deliveryMinor ?? 0) + feesMinor;

    if (!withinBounds(knownCost, req.priceMin, req.priceMax)) {
        const overMax =
            req.priceMax !== null &&
            (req.priceMax.inclusive ? knownCost > req.priceMax.minor : knownCost >= req.priceMax.minor);
        return reject(overMax ? 'over_max' : 'under_min');
    }

    const title = sanitizeFreeText(c.title, MAX_TITLE_CHARS);
    if (!title) return reject('not_product_page');
    const merchant = sanitizeFreeText(c.merchant, MAX_MERCHANT_CHARS) || hostOf(url);

    const sourceObservedAt = parseProviderTimestamp(c.sourceObservedAt);
    const productKey = typeof c.productKey === 'string' ? normalizeKey(c.productKey) : '';
    const key = `${productKey || normalizeKey(title)}|${condition}|${req.quantity}`;

    const suitability = (c.variantMatch === 'match' ? 2 : 0) + (c.meetsMustHaves === true ? 1 : 0);

    return {
        kind: 'accepted',
        draft: {
            suitability,
            key,
            offer: {
                id: '',
                provider: c.provider === 'ebay' ? 'ebay' : 'parallel',
                url,
                merchant,
                title,
                condition,
                quantity: req.quantity,
                currency: req.currency,
                itemPriceMinor,
                deliveryMinor,
                feesMinor,
                totalMinor,
                totalComplete,
                availability,
                whyItFits: whyItFitsFor(condition, availability, deliveryMinor, req.currency),
                evidence: {
                    priceText,
                    sourceObservedAt,
                    retrievedAt: retrievedAtIso,
                    ...(c.fromSearchExcerpt === true ? { source: 'search_excerpt' as const } : {}),
                },
                // A search excerpt has no trustworthy age, whatever the provider says.
                verification: c.fromSearchExcerpt === true ? 'price_found' : verificationFor(sourceObservedAt, retrievedAtIso),
                // Affiliate wrapping happens AFTER ranking and never feeds back into it.
                affiliateUrl: null,
            },
        },
    };
}

// ── Stock: a deterministic check over the page text ──────────────────────────
//
// `in_stock` is a promise to the user, so a model's reading of the page is not
// enough (live eval 2026-11-05: EE said "This is out of stock right now" and
// Gemini reported in stock). This reads the page text itself. It only ever moves
// a claim DOWN: nothing here can turn a page into in_stock on its own.
//
// Real pages are noisy, and every rule below comes from one seen live:
//   - GAME prints "Add to bag" and "Out of stock" side by side on items it sells,
//     so a bare label plus a button proves nothing either way;
//   - EE puts its out-of-stock heading ABOVE the product title, and leaves the
//     "Add to basket" text in the page;
//   - Wilko's template carries "How pre-order works" and "Unavailable for Click &
//     Collect" on in-stock items; Scan has "Notify Me" for price changes;
//   - John Lewis lists options as "+ 8-9 years currently unavailable", so a list
//     item speaks for one option at most, never for the product.

export interface StockSignals {
    /** The page says so in words: "this is out of stock", "gone for now". */
    hardNegative: boolean;
    /** A bare label: "Out of stock", "Sold out", "Notify me", "Pre-order". */
    softNegative: boolean;
    /** The page says so in words: "In stock", "Ready to dispatch", "Only 3 left". */
    explicitPositive: boolean;
    /** Only a buy button. Weak: templates leave these in the text. */
    buttonPositive: boolean;
}

/** Headings that start something other than this product: other products, reviews, site furniture. */
const OTHER_SECTION_RE = /\b(?:related (?:products?|items?|categor(?:y|ies))|you (?:may|might|could) (?:also )?(?:like|love|need)|customers? (?:also|who)|people (?:also|who)|also (?:bought|viewed|like)|recently viewed|frequently bought|bought together|recommended|recommendations|similar (?:products|items)|more from|complete the look|goes well with|reviews?|q ?& ?a|questions? (?:and|&) answers?|faqs?|cookies?|privacy|newsletter|popular searches|my wish ?list)\b/i;

const HARD_NEGATIVE_RE = new RegExp([
    "\\b(?:this|item|product|one|it(?:'|’)?s?|is|are)\\s+(?:is\\s+|are\\s+)?(?:currently\\s+|temporarily\\s+|now\\s+)?(?:out of stock|sold out|unavailable)\\b",
    '\\b(?:currently|temporarily|sorry)[,\\s]+(?:[\\w’\']+\\s+){0,3}(?:out of stock|sold out|unavailable)\\b',
    '\\bgone for now\\b',
    '\\bno longer (?:available|stocked|sold)\\b',
    '\\b(?:notify|email|e-mail|tell|alert|let)\\s+(?:me|you)\\s+(?:know\\s+)?(?:when|once|if)\\b.{0,30}\\b(?:back|available|in stock|restock)',
    '\\b(?:email|notify)\\s+when\\s+(?:back|available|in stock)\\b',
    '\\bback in stock soon\\b',
    '\\bawaiting stock\\b',
    '\\bpre-?order\\s+(?:now|today|yours)\\b',
    '\\bavailable (?:to|for) pre-?order\\b',
    '\\bback-?order(?:ed|s)?\\b',
    '\\bdiscontinued\\b',
].join('|'), 'i');

const SOFT_NEGATIVE_RE = /\b(?:out[- ]of[- ]stock|sold[- ]out|unavailable|not available|notify me|pre-?order)\b|^coming soon$/i;

/** Lines about something other than buying this item online now. */
const NOT_ABOUT_THE_ITEM_RE = new RegExp([
    'click\\s*(?:&|and|\\+)\\s*collect', '\\bcollection\\b', '\\bin[- ]store\\b', '\\bstores?\\b', '\\bnear(?:by| you)\\b',
    // Filters and sort controls.
    '\\b(?:hide|exclude|include|show|filter)\\b', '\\(\\d+\\)',
    // Policy and explainer text.
    '\\b(?:if|should|when|in the event)\\b.{0,60}\\b(?:out of stock|unavailable|sold out)\\b',
    '\\b(?:how|guide to|about)\\s+pre-?order', '\\bsubstitut', '\\brefund\\b', '\\bsafe place\\b', '\\bdriver\\b',
    '\\bprice changes?\\b', '\\bfinance\\b', '\\bklarna\\b', '\\binternational\\b',
    // One size or option gone is not the product gone.
    '\\bsizes?\\b', '\\buk\\s?\\d', '\\beu\\s?\\d',
].join('|'), 'i');

const EXPLICIT_POSITIVE_RE = /\b(?:in[- ]stock|ready to (?:dispatch|ship)|available (?:now|for (?:home )?delivery|to (?:order|buy))|only \d+ left|\d+ left in stock|low stock|running low|selling fast|dispatch(?:ed)? (?:today|tomorrow|within)|get it (?:today|tomorrow))\b/i;
/** "Back in stock", "when in stock", "not in stock", "is it in stock?" are not statements that it is. */
const NOT_A_POSITIVE_RE = /\b(?:back|when|once|until|not|no longer|if|check(?: if)?|is it|isn(?:'|’)t|out of)\s+(?:it(?:'|’)?s\s+)?in[- ]stock\b/i;
const BUTTON_POSITIVE_RE = /\b(?:add to (?:basket|bag|cart|trolley)|buy (?:it )?now)\b/i;

const MARKDOWN_LINK_RE = /!?\[([^\]]*)\]\([^)]*\)/g;
/** Page text is untrusted: bounding the line bounds what a crafted page can cost these regexes.
 *  Stock and delivery lines are short. */
const MAX_LINE_CHARS = 1_000;

/** Page text as lines, with link targets removed and other-product / review / site sections left out. */
export function productPageLines(pageText: string): string[] {
    const lines: string[] = [];
    let skipping = false;
    for (const raw of pageText.split('\n')) {
        const line = raw.slice(0, MAX_LINE_CHARS).replace(MARKDOWN_LINK_RE, '$1').trim();
        if (!line) continue;
        if (/^#{1,6}\s/.test(line)) skipping = OTHER_SECTION_RE.test(line);
        else if (line.length <= 60 && OTHER_SECTION_RE.test(line)) skipping = true;
        if (!skipping) lines.push(line);
    }
    return lines;
}

/** Scan one page's text. Pass the whole page when there is one, not an excerpt. */
export function stockSignals(pageText: string): StockSignals {
    const s: StockSignals = { hardNegative: false, softNegative: false, explicitPositive: false, buttonPositive: false };
    for (const line of productPageLines(pageText)) {
        const elsewhere = NOT_ABOUT_THE_ITEM_RE.test(line);
        if (!elsewhere) {
            if (HARD_NEGATIVE_RE.test(line) && !/^[*+-]\s/.test(line)) s.hardNegative = true;
            // A long line is prose (a description, a review), not a stock label.
            else if (line.length <= 80 && SOFT_NEGATIVE_RE.test(line)) s.softNegative = true;
            if (EXPLICIT_POSITIVE_RE.test(line) && !NOT_A_POSITIVE_RE.test(line) && !/\bout[- ]of[- ]stock\b/i.test(line)) {
                s.explicitPositive = true;
            }
        }
        if (BUTTON_POSITIVE_RE.test(line)) s.buttonPositive = true;
    }
    return s;
}

/**
 * The availability that may reach the user, given the model's claim and what the
 * page text says. `in_stock` survives only when the model claims it, the page
 * positively says it, and nothing contradicts it.
 *
 *   worded negative, no worded positive   → out_of_stock (a leftover button is not a positive)
 *   bare label, no positive at all        → out_of_stock
 *   negative and a positive               → unknown
 *   no positive on the page               → unknown
 */
export function reconcileAvailability(claim: unknown, s: StockSignals): OfferAvailability {
    if (claim === 'out_of_stock') return 'out_of_stock';
    const positive = s.explicitPositive || s.buttonPositive;
    if (s.hardNegative && !s.explicitPositive) return 'out_of_stock';
    if (s.softNegative && !positive) return 'out_of_stock';
    if (s.hardNegative || s.softNegative) return 'unknown';
    return claim === 'in_stock' && positive ? 'in_stock' : 'unknown';
}

const STOCK_OR_DELIVERY_LINE_RE = /\b(?:deliver(?:y|ed|ies)|postage|shipping|dispatch(?:ed)?|in[- ]stock|out[- ]of[- ]stock|sold[- ]out|unavailable|pre-?order)\b/i;

/**
 * Short verbatim lines about stock or delivery from the whole page that the
 * excerpts left out. Excerpts follow the objective and can miss them, and an
 * unconfirmed delivery keeps an offer out of the main list. They are page text
 * like any other: quotes are still checked against what the model was given.
 */
export function stockAndDeliveryLines(fullPageText: string, alreadyShown: string, maxChars: number): string {
    const shown = alreadyShown.toLowerCase();
    const out: string[] = [];
    let used = 0;
    for (const line of productPageLines(fullPageText)) {
        if (line.length > 200 || !STOCK_OR_DELIVERY_LINE_RE.test(line)) continue;
        const key = line.toLowerCase();
        if (shown.includes(key) || out.some((l) => l.toLowerCase() === key)) continue;
        if (used + line.length + 1 > maxChars) break;
        out.push(line);
        used += line.length + 1;
    }
    return out.join('\n');
}

// ── Ranking ──────────────────────────────────────────────────────────────────

function cost(o: ShoppingOfferV1): number {
    return o.totalMinor ?? o.itemPriceMinor + o.feesMinor;
}

function cmpStr(a: string, b: string): number {
    return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Deterministic order over finished offers: evidence strength (delivery
 * confirmed, then stock confirmed, then verified over price found), then freshness
 * (provider source time, newest first), then total cost, then stable tie-breakers.
 * Unknown stock always ranks after in stock, whatever else is equal or better.
 * Deliberately reads NO affiliate field: commission must not change order.
 */
export function compareOffers(a: ShoppingOfferV1, b: ShoppingOfferV1): number {
    const evidence = (o: ShoppingOfferV1) =>
        (o.deliveryMinor !== null ? 4 : 0) +
        (o.availability === 'in_stock' ? 2 : 0) +
        (o.verification === 'verified' ? 1 : 0);
    const e = evidence(b) - evidence(a);
    if (e !== 0) return e;

    const ta = a.evidence.sourceObservedAt ? Date.parse(a.evidence.sourceObservedAt) : -Infinity;
    const tb = b.evidence.sourceObservedAt ? Date.parse(b.evidence.sourceObservedAt) : -Infinity;
    if (ta !== tb) return tb > ta ? 1 : -1;

    const c = cost(a) - cost(b);
    if (c !== 0) return c;

    return cmpStr(a.merchant, b.merchant) || cmpStr(a.url, b.url) || cmpStr(a.title, b.title);
}

export function rankOffers(offers: readonly ShoppingOfferV1[]): ShoppingOfferV1[] {
    return [...offers].sort(compareOffers);
}

function compareDrafts(a: OfferDraft, b: OfferDraft): number {
    // A complete total always beats an incomplete one as the representative of a variant.
    if (a.offer.totalComplete !== b.offer.totalComplete) return a.offer.totalComplete ? -1 : 1;
    // Unknown stock ("check stock on site") ranks after in stock, even if it fits a little better.
    const stock = Number(b.offer.availability === 'in_stock') - Number(a.offer.availability === 'in_stock');
    if (stock !== 0) return stock;
    if (a.suitability !== b.suitability) return b.suitability - a.suitability;
    return compareOffers(a.offer, b.offer);
}

// ── Selection ────────────────────────────────────────────────────────────────

export interface SelectionResult {
    offers: ShoppingOfferV1[];
    unconfirmedDelivery: ShoppingOfferV1[];
    rejectedCounts: Partial<Record<RejectionReason, number>>;
}

/**
 * Candidates in, the contract's two lists out. `offers` holds only complete
 * totals inside the range (≤4, ranked); `unconfirmedDelivery` holds offers
 * whose known cost is in range but whose total is not confirmable (≤2).
 * Nothing is added to fill either list.
 */
export function selectOffers(
    candidates: readonly RawOfferCandidate[],
    req: ShoppingRequestV1,
    retrievedAtIso: string,
): SelectionResult {
    const rejectedCounts: Partial<Record<RejectionReason, number>> = {};
    const bump = (r: RejectionReason) => { rejectedCounts[r] = (rejectedCounts[r] ?? 0) + 1; };

    // Accepted drafts, one per variant identity / page. When a new draft shares
    // a variant key or exact URL with ones already kept, only the best usable
    // offer survives and the rest are counted as duplicates.
    let kept: OfferDraft[] = [];
    for (const cand of candidates) {
        const res = normalizeOfferCandidate(cand, req, retrievedAtIso);
        if (res.kind === 'rejected') { bump(res.reason); continue; }
        const d = res.draft;
        const clashes = kept.filter((k) => k.key === d.key || k.offer.url === d.offer.url);
        if (clashes.length === 0) { kept.push(d); continue; }
        const winner = [...clashes, d].sort(compareDrafts)[0];
        for (let i = 0; i < clashes.length; i++) bump('duplicate');
        kept = kept.filter((k) => !clashes.includes(k));
        kept.push(winner);
    }

    const unique = [...kept].sort(compareDrafts);

    const complete = unique.filter((d) => d.offer.totalComplete);
    const incomplete = unique.filter((d) => !d.offer.totalComplete);

    const offers = complete.slice(0, MAX_OFFERS);
    const unconfirmed = incomplete.slice(0, MAX_UNCONFIRMED_DELIVERY);

    let n = 0;
    const label = (d: OfferDraft): ShoppingOfferV1 => ({ ...d.offer, id: `o${++n}` });
    return {
        offers: offers.map(label),
        unconfirmedDelivery: unconfirmed.map(label),
        rejectedCounts,
    };
}

// ── Choosing which pages to spend an Extract call on ─────────────────────────

/**
 * Retailers whose product pages Parallel could not read in the 2026-11-05 live
 * eval (HTTP errors / bot walls, or timeouts on every attempt). An Extract call
 * on them only burns the time budget, so they are never read: the pipeline uses
 * their search-result excerpt instead (labelled `search_excerpt`). Matched on the
 * registrable host and any subdomain.
 */
export const READ_BLOCKED_HOSTS: readonly string[] = [
    'amazon.co.uk', 'amazon.com', 'tesco.com', 'ocado.com', 'selfridges.com', 'argos.co.uk',
    // 403 or a timeout on every read, 2026-11-05 (eBay: 1 of 22).
    'ryman.co.uk', 'waterstones.com', 'musicmagpie.co.uk', 'ebay.co.uk', 'hmv.com',
    'blacks.co.uk', 'gooutdoors.co.uk', 'foyles.co.uk', 'chemistdirect.co.uk',
];

/** Mostly timed out or refused when read (2026-11-05), or worked and then stopped
 *  (Currys 3 of 3, then 1 of 32). Not blocked: read last, so they do not hold a slot
 *  while a retailer that answers waits. */
export const SLOW_READ_HOSTS: readonly string[] = [
    'very.co.uk', 'next.co.uk', 'backmarket.co.uk', 'smythstoys.com', 'jdsports.co.uk', 'screwfix.com',
    'currys.co.uk', 'boots.com', 'superdrug.com', 'sportsdirect.com',
];

/** Answered nearly every read with a priced page (2026-11-05). Read first. */
export const FAST_READ_HOSTS: readonly string[] = [
    'box.co.uk', 'overclockers.co.uk', 'laptopsdirect.co.uk', 'appliancesdirect.co.uk', 'scan.co.uk',
    'mobilephonesdirect.co.uk', 'robertdyas.co.uk', 'diy.com', 'wickes.co.uk', 'toolstation.com',
    'bmstores.co.uk', 'wayfair.co.uk', 'decathlon.co.uk', 'groceries.morrisons.com',
];

function hostMatches(url: string, hosts: readonly string[]): boolean {
    const h = hostOf(url);
    return hosts.some((b) => h === b || h.endsWith(`.${b}`));
}

/**
 * What a single product URL looks like on big retailers, whose search results are
 * mostly category pages (Decathlon /vc/, John Lewis /browse/, Screwfix /c/). A URL
 * on one of these hosts that does not fit is never read. Checked 2026-11-05.
 */
const PRODUCT_PATH_BY_HOST: readonly (readonly [string, RegExp])[] = [
    ['johnlewis.com', /\/p\d+/],
    ['currys.co.uk', /^\/products\//],
    ['argos.co.uk', /^\/product\//],
    ['diy.com', /\.prd$/],
    ['very.co.uk', /\.prd$/],
    ['decathlon.co.uk', /\/p\//],
    ['screwfix.com', /^\/p\//],
    ['mountainwarehouse.com', /^\/p\//],
    ['ao.com', /^\/product\//],
    ['scan.co.uk', /^\/products\//],
    ['wilko.com', /\/p\/\d+/],
    ['ebay.co.uk', /^\/itm\//],
];

/**
 * Search, category, collection and listing URLs are never single product pages,
 * whatever the model says. (Live: an Amazon `/s?k=` search page was accepted as
 * a product with "free delivery".) Amazon products need a /dp/ or /gp/product/ path.
 */
export function looksLikeNonProductUrl(rawUrl: string): boolean {
    let u: URL;
    try { u = new URL(rawUrl); } catch { return true; }
    const path = u.pathname.toLowerCase();
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (/(^|\.)amazon\.[a-z.]+$/.test(host)) return !/\/(?:dp|gp\/product|gp\/aw\/d)\//.test(path);
    // Business shops list prices before VAT, for accounts: not a shopper's price or page.
    if (host.startsWith('business.')) return true;
    for (const [site, product] of PRODUCT_PATH_BY_HOST) {
        if (host === site || host.endsWith(`.${site}`)) return !product.test(path);
    }
    if (u.searchParams.has('q') || u.searchParams.has('k') || u.searchParams.has('s') || u.searchParams.has('search')) return true;
    if (/\/(?:search|browse|categor(?:y|ies)|list|results)(?:\/|$)/.test(path)) return true;
    if (/\/c\/[a-z0-9-]+\/?$/.test(path)) return true;
    // Shopify collection pages; /collections/x/products/y IS a product.
    if (/\/collections?\/[^/]+\/?$/.test(path)) return true;
    return false;
}

export function isReadBlockedHost(url: string): boolean {
    const h = hostOf(url).replace(/^www\./, '');
    return READ_BLOCKED_HOSTS.some((b) => h === b || h.endsWith(`.${b}`));
}

/** What the first (search-excerpt) extraction pass proposes for one source. */
export interface SearchStageCandidate {
    /** Numeric index into the sources list. The model never supplies a URL. */
    sourceIndex?: unknown;
    /** Short verbatim price snippet from that source's excerpt. */
    priceText?: unknown;
    /** Major units. */
    price?: unknown;
    currency?: unknown;
    looksLikeProductPage?: unknown;
}

/** How much a source is worth reading first. Reads are the slow, limited part. */
function readPriority(url: string, priced: boolean, excerpt: string): number {
    const signals = stockSignals(excerpt);
    return (priced ? 2 : 0) +
        (hostMatches(url, FAST_READ_HOSTS) ? 1 : 0) -
        (hostMatches(url, SLOW_READ_HOSTS) ? 3 : 0) -
        (signals.hardNegative ? 2 : 0);
}

/**
 * Cheap screen before paying for page extraction. The index must be real and the
 * URL must look like a product. A result that DOES show a price must quote it
 * from its excerpt, in the right currency, and not already exceed the cap
 * (delivery only ever adds). A result whose excerpt shows no price may still be
 * read: search excerpts are short and often miss it, and nothing is proven here
 * anyway, because every shown price comes from the page read.
 *
 * Returns up to `max` source indices in reading order: most promising first, one
 * per retailer before any second page from the same shop.
 */
export function pickPagesToVerify(
    candidates: readonly SearchStageCandidate[],
    sources: readonly { url: string; text: string }[],
    req: ShoppingRequestV1,
    max: number,
    /** Hosts / URLs the caller will not read (e.g. isReadBlockedHost): never spend a slot on them. */
    skip?: (url: string) => boolean,
): number[] {
    const eligible: { idx: number; priority: number }[] = [];
    for (const c of candidates) {
        const idx = c.sourceIndex;
        if (typeof idx !== 'number' || !Number.isInteger(idx) || idx < 0 || idx >= sources.length) continue;
        if (eligible.some((e) => e.idx === idx)) continue;
        if (c.looksLikeProductPage !== true) continue;
        const src = sources[idx];
        if (!src.text.trim()) continue;
        if (!validateOfferUrl(src.url)) continue;
        if (looksLikeNonProductUrl(src.url)) continue;
        if (skip?.(src.url)) continue;
        const priceClaimed = (c.price !== null && c.price !== undefined) || !!sanitizeFreeText(c.priceText, MAX_PRICE_TEXT_CHARS);
        if (priceClaimed) {
            const currency = typeof c.currency === 'string' ? c.currency.trim().toUpperCase() : '';
            if (currency !== req.currency) continue;
            const minor = majorToMinor(c.price, req.currency);
            if (minor === null) continue;
            const text = sanitizeFreeText(c.priceText, MAX_PRICE_TEXT_CHARS);
            if (!text || !snippetAppearsIn(text, src.text)) continue;
            if (priceTextSupports(text, minor, req.currency) !== 'ok') continue;
            const max$ = req.priceMax;
            if (max$ && (max$.inclusive ? minor * req.quantity > max$.minor : minor * req.quantity >= max$.minor)) continue;
        }
        eligible.push({ idx, priority: readPriority(src.url, priceClaimed, src.text) });
    }
    // Array.prototype.sort is stable: equal priorities keep the search's order.
    const ordered = eligible.sort((a, b) => b.priority - a.priority).map((e) => e.idx);
    const picked: number[] = [];
    const hosts = new Set<string>();
    for (const idx of ordered) {
        const h = hostOf(sources[idx].url);
        if (hosts.has(h)) continue;
        hosts.add(h);
        picked.push(idx);
        if (picked.length >= max) return picked;
    }
    for (const idx of ordered) {
        if (picked.length >= max) break;
        if (!picked.includes(idx)) picked.push(idx);
    }
    return picked;
}

// ── Quota ────────────────────────────────────────────────────────────────────

/** Hard daily ceiling for Pro users, who consume_free_action does not meter. */
export const PRO_DAILY_SEARCH_CEILING = 100;

/** consume_free_action answers an unmetered (Pro) user with a huge cap and no spend. */
export function isUnmeteredQuota(quota: unknown, freeCap: number): boolean {
    const cap = (quota as { cap?: unknown } | null | undefined)?.cap;
    return typeof cap === 'number' && cap > freeCap;
}
