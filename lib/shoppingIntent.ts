/**
 * lib/shoppingIntent.ts — turn what Atlas understood ("headphones under £50")
 * plus the user's money context into a ShoppingRequestV1, and score the money
 * impact of ONE offer.
 *
 * Plan: docs/plans/budget-product-recommendations-2026-11-05.md §1 and §3.
 *
 * Rules this file owns:
 *  - "under £50" is an EXCLUSIVE cap, "up to £50" inclusive, "£30–£50" both
 *    bounds. A stated cap is always enforced, even when the wallet could cover
 *    more — and it never proves the spend is affordable.
 *  - "Can I buy this £50 item?" (intent 'evaluate') carries a purchase price.
 *    That price is NOT a search cap.
 *  - Open-ended "what can I afford" borrows a VISIBLE suggested cap from the
 *    existing AffordabilityResult (greenCeiling) — never a second formula — and
 *    only when buying at that cap would not breach bills/buffer.
 *  - Zero spending capacity → no buy-now search at all. Unknown finances → a
 *    stated range still searches, with no affordability claims.
 *  - Money crosses to the server as integer MINOR units, currency-aware (OMR=3).
 *  - Impact is computed here, client-side, with the SAME evaluateAffordability
 *    input that produced the card — never by a model.
 *
 * Pure: no I/O, no Date, no React Native imports.
 */

import {
    countryByValue,
    currencyMinorUnitFactor,
    regionCodeForCurrency,
    roundMoney,
} from '../constants/Currencies';
import { evaluateAffordability } from './affordability';
import type { AffordabilityInput, AffordabilityResult } from './affordability';
import type { AffordabilityResultV1 } from './affordabilityResult';
import type { OfferImpact, OfferImpactScope } from './shoppingCardState';
import {
    SHOPPING_CONTRACT_VERSION,
    isSearchableQuery,
} from '../supabase/functions/_shared/shoppingContract';
import type {
    BudgetSource,
    ConditionPreference,
    PriceBound,
    ShoppingIntent,
    ShoppingRequestV1,
} from '../supabase/functions/_shared/shoppingContract';

// ─────────────────────────────────────────────────────────────────────────────
// Atlas affordability_data (client parse)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * What Atlas says about a purchase question. The first three fields are the
 * original shape; everything after them is OPTIONAL and nullable so replies
 * from a server that predates them still parse.
 */
export interface AtlasAffordabilityData {
    /** The item's own price when the user stated one ("can I afford this £400 watch"). */
    price: number | null;
    item_query: string | null;
    item_label: string | null;
    /** Lower bound of the user's price range, major units. */
    price_min?: number | null;
    /** Upper bound of the user's price range, major units. */
    price_max?: number | null;
    /** true = "up to £50" (50.00 allowed); false = "under £50"; null = not stated. */
    price_max_inclusive?: boolean | null;
    intent?: ShoppingIntent | null;
    /** Hard requirements the user stated ("wireless", "USB-C"). */
    must_haves?: string[] | null;
    condition?: ConditionPreference | null;
}

/** A finite number, or null. Never NaN/Infinity, never a numeric string with junk. */
function finiteOrNull(v: unknown): number | null {
    if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null;
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? n : null;
}

function positiveOrNull(v: unknown): number | null {
    const n = finiteOrNull(v);
    return n !== null && n > 0 ? n : null;
}

const INTENTS: readonly ShoppingIntent[] = ['find', 'evaluate', 'browse_later'];

function parseIntent(v: unknown): ShoppingIntent | null {
    if (typeof v !== 'string') return null;
    const s = v.trim().toLowerCase().replace(/[\s-]+/g, '_');
    return (INTENTS as readonly string[]).includes(s) ? (s as ShoppingIntent) : null;
}

function parseCondition(v: unknown): ConditionPreference | null {
    if (typeof v !== 'string') return null;
    const s = v.trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (s === 'new') return 'new';
    if (s === 'refurbished_ok' || s === 'refurbished') return 'refurbished_ok';
    if (s === 'used_ok' || s === 'used') return 'used_ok';
    return null;
}

const MAX_MUST_HAVES = 5;
const MAX_MUST_HAVE_CHARS = 40;
const MAX_QUERY_CHARS = 120;

function cleanText(v: unknown, max: number): string {
    return String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();
}

function parseMustHaves(v: unknown): string[] | null {
    if (!Array.isArray(v)) return null;
    const out: string[] = [];
    for (const raw of v) {
        if (typeof raw !== 'string') continue;
        const s = cleanText(raw, MAX_MUST_HAVE_CHARS);
        if (s && !out.some((o) => o.toLowerCase() === s.toLowerCase())) out.push(s);
        if (out.length >= MAX_MUST_HAVES) break;
    }
    return out;
}

/**
 * Parse `affordability_data` from an Atlas reply, defensively. Old replies
 * (price / item_query / item_label only) parse with every new field null.
 * Returns null when there is no object at all.
 */
export function parseAffordabilityData(raw: unknown): AtlasAffordabilityData | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    const text = (v: unknown): string | null => (v != null ? String(v) : null);
    return {
        price: finiteOrNull(r.price),
        item_query: text(r.item_query),
        item_label: text(r.item_label),
        price_min: positiveOrNull(r.price_min),
        price_max: positiveOrNull(r.price_max),
        price_max_inclusive: typeof r.price_max_inclusive === 'boolean' ? r.price_max_inclusive : null,
        intent: parseIntent(r.intent),
        must_haves: parseMustHaves(r.must_haves),
        condition: parseCondition(r.condition),
    };
}

// ─────────────────────────────────────────────────────────────────────────────
// Money helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Major units → integer minor units, currency-aware. Null for non-finite or non-positive input. */
export function majorToMinor(major: unknown, currency: string): number | null {
    const n = finiteOrNull(major);
    if (n === null || n <= 0) return null;
    const minor = Math.round((n + Number.EPSILON) * currencyMinorUnitFactor(currency));
    return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

/** Integer minor units → major units (display/evaluation edge only). */
export function minorToMajor(minor: number, currency: string): number {
    return roundMoney(minor / currencyMinorUnitFactor(currency), currency);
}

// ─────────────────────────────────────────────────────────────────────────────
// Query hygiene
// ─────────────────────────────────────────────────────────────────────────────

/** Amount phrases the model sometimes leaves inside the query ("headphones under £50"). */
const AMOUNT_PHRASE_RE =
    /\b(?:under|below|less than|up to|upto|around|within|budget of)\s*[£$€]?\s*\d[\d,]*(?:\.\d+)?\b|[£$€]\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:-|–|to)\s*[£$€]?\s*\d[\d,]*(?:\.\d+)?)?/gi;

/**
 * The product the user is after, with no price words and no leading article.
 * Falls back from item_query to item_label. Empty string when nothing usable.
 */
export function sanitizeShoppingQuery(...candidates: (string | null | undefined)[]): string {
    for (const c of candidates) {
        if (!c) continue;
        const stripped = cleanText(c, 400)
            .replace(AMOUNT_PHRASE_RE, ' ')
            .replace(/^(?:a|an|the|some)\s+/i, '')
            .replace(/\s+/g, ' ')
            .trim();
        const q = stripped.slice(0, MAX_QUERY_CHARS).trim();
        if (q) return q;
    }
    return '';
}

// ─────────────────────────────────────────────────────────────────────────────
// Building the request
// ─────────────────────────────────────────────────────────────────────────────

export type ShoppingSkipReason =
    /** Nothing named to search for. */
    | 'no_query'
    /** Country/currency we cannot place. */
    | 'unsupported_market'
    /** Known zero spending capacity (or buying at the suggested cap would breach bills/buffer). */
    | 'no_capacity';

export type ShoppingIntentResult =
    | { kind: 'search'; request: ShoppingRequestV1 }
    | { kind: 'skip'; reason: ShoppingSkipReason };

export interface BuildShoppingRequestInput {
    atlas: AtlasAffordabilityData | null | undefined;
    /** Wallet/display ISO currency (e.g. 'GBP', 'OMR'). */
    currencyCode: string;
    /** profiles.region display value (e.g. 'United Kingdom'); the currency's home region is the fallback. */
    region?: string | null;
    /**
     * The EXACT input that produced `result`. null = financial context missing
     * or could not be computed → no affordability claims, no suggested cap.
     */
    affordabilityInput: AffordabilityInput | null;
    /** The card's existing AffordabilityResult for that input (null when unknown). */
    result: AffordabilityResult | null;
}

/** Are the inputs finite enough to call finances "known"? */
export function financesKnown(input: AffordabilityInput | null | undefined): input is AffordabilityInput {
    if (!input) return false;
    return [input.balance, input.safeToSpendDaily, input.committedBeforePayday, input.daysUntilPayday]
        .every((n) => typeof n === 'number' && Number.isFinite(n));
}

function inferIntent(a: AtlasAffordabilityData): ShoppingIntent {
    if (a.intent) return a.intent;
    if (a.price_max != null || a.price_min != null) return 'find';
    // A lone price with an item = "can I afford this £400 watch" (evaluate); no price = open-ended find.
    return a.price != null ? 'evaluate' : 'find';
}

export function buildShoppingRequest(input: BuildShoppingRequestInput): ShoppingIntentResult {
    const a = input.atlas ?? { price: null, item_query: null, item_label: null };
    const currency = String(input.currencyCode ?? '').trim().toUpperCase();

    const query = sanitizeShoppingQuery(a.item_query, a.item_label);
    if (!query) return { kind: 'skip', reason: 'no_query' };

    const country = countryByValue(input.region)?.code ?? regionCodeForCurrency(currency);
    if (!currency || !country) return { kind: 'skip', reason: 'unsupported_market' };

    const intent = inferIntent(a);
    const known = financesKnown(input.affordabilityInput) && input.result != null;

    // ── Stated range ───────────────────────────────────────────────────────
    let priceMin: PriceBound | null = null;
    let priceMax: PriceBound | null = null;
    let budgetSource: BudgetSource = 'unknown';

    const minMinor = majorToMinor(a.price_min, currency);
    const maxMinor = majorToMinor(a.price_max, currency);
    if (maxMinor !== null) {
        // "under £50" is exclusive; "up to £50" inclusive. Not stated → exclusive,
        // the choice that can never show a result over the cap.
        priceMax = { minor: maxMinor, inclusive: a.price_max_inclusive === true };
        budgetSource = 'stated';
    }
    if (minMinor !== null && (maxMinor === null || minMinor < maxMinor)) {
        priceMin = { minor: minMinor, inclusive: true };
        budgetSource = 'stated';
    }

    // "headphones, around £50" arrives as a lone price on a find request: a
    // visible, inclusive, editable cap — never silently widened.
    if (!priceMax && intent !== 'evaluate') {
        const around = majorToMinor(a.price, currency);
        if (around !== null && (!priceMin || around > priceMin.minor)) {
            priceMax = { minor: around, inclusive: true };
            budgetSource = 'suggested';
        }
    }

    // ── No stated cap: borrow one from the existing affordability result ───
    if (!priceMax && known) {
        const result = input.result as AffordabilityResult;
        const aInput = input.affordabilityInput as AffordabilityInput;
        const capMajor = result.greenCeiling;
        if (!(result.discretionaryPool > 0) || !(capMajor > 0)) {
            // Zero spending capacity: not a buy-now search. (An explicit
            // browse-later request still searches — nothing is recommended to buy.)
            if (intent !== 'browse_later') return { kind: 'skip', reason: 'no_capacity' };
        } else {
            // The suggested cap must itself clear the bills/buffer guard.
            const atCap = evaluateAffordability({ ...aInput, price: capMajor });
            if (atCap.verdict !== 'green' || atCap.breachesCommitted) {
                if (intent !== 'browse_later') return { kind: 'skip', reason: 'no_capacity' };
            } else {
                const capMinor = majorToMinor(capMajor, currency);
                if (capMinor !== null && (!priceMin || capMinor > priceMin.minor)) {
                    priceMax = { minor: capMinor, inclusive: true };
                    budgetSource = 'suggested';
                }
            }
        }
    }

    const request: ShoppingRequestV1 = {
        v: SHOPPING_CONTRACT_VERSION,
        intent,
        query,
        mustHaves: a.must_haves ? [...a.must_haves] : [],
        quantity: 1,
        priceMin,
        priceMax,
        currency,
        country,
        condition: a.condition ?? 'new',
        budgetSource,
    };
    return { kind: 'search', request };
}

// ─────────────────────────────────────────────────────────────────────────────
// Impact of one offer
// ─────────────────────────────────────────────────────────────────────────────

const UNKNOWN_IMPACT: OfferImpact = { kind: 'unknown', remainingAfter: null };

/**
 * Money impact of buying ONE offer whose full payable amount is `totalMajor`.
 * Uses evaluateAffordability with the SAME input that produced the card's
 * result (so badge and explanation can never disagree):
 *   green and no bills/buffer breach → safe
 *   amber                            → tight
 *   red, a breach, or no spending pool → save_first
 *   missing/invalid context or price → unknown (never "safe")
 */
export function impactForOffer(
    totalMajor: number,
    affordabilityInput: AffordabilityInput | null | undefined,
): OfferImpact {
    if (!financesKnown(affordabilityInput)) return UNKNOWN_IMPACT;
    if (typeof totalMajor !== 'number' || !Number.isFinite(totalMajor) || totalMajor <= 0) return UNKNOWN_IMPACT;

    const currency = affordabilityInput.currency ?? 'GBP';
    const r = evaluateAffordability({ ...affordabilityInput, price: totalMajor });

    // No spending money at all: nothing can be "safe", whatever the verdict maths says.
    if (!(r.discretionaryPool > 0)) return { kind: 'save_first', remainingAfter: null };
    if (r.verdict === 'red' || r.breachesCommitted) return { kind: 'save_first', remainingAfter: null };

    const remainingAfter = roundMoney(Math.max(0, r.discretionaryPool - totalMajor), currency);
    if (r.verdict === 'green') return { kind: 'safe', remainingAfter };
    return { kind: 'tight', remainingAfter };
}

/** Scores the full payable amount (major units) of one offer. */
export type ImpactForTotal = (totalMajor: number) => OfferImpact;

/**
 * Impact for a whole offer in the contract's minor units, scored by `impactFor`.
 * `currency` is the currency `impactFor` works in; an offer in any other
 * currency is 'unknown'. Only a COMPLETE total (every part confirmed) is scored.
 * When delivery or a fee is unconfirmed the true total is unknown, even if a partial
 * total exists: only a definite "save first" on what is known survives; a pass on the
 * known part alone is reported as unknown, never as safe.
 */
export function impactForShoppingOfferUsing(
    offer: { currency: string; itemPriceMinor: number; feesMinor: number; totalMinor: number | null; totalComplete: boolean },
    currency: string,
    impactFor: ImpactForTotal,
): OfferImpact {
    const cur = String(currency).toUpperCase();
    if (String(offer.currency).toUpperCase() !== cur) return UNKNOWN_IMPACT;

    if (offer.totalComplete && offer.totalMinor !== null) {
        return impactFor(minorToMajor(offer.totalMinor, cur));
    }
    // The known part is a lower bound on what the buyer pays.
    const knownMinor = offer.totalMinor ?? offer.itemPriceMinor + offer.feesMinor;
    const lowerBound = impactFor(minorToMajor(knownMinor, cur));
    return lowerBound.kind === 'save_first' ? lowerBound : UNKNOWN_IMPACT;
}

/** Same, scored with the legacy card's evaluateAffordability input (wallet currency). */
export function impactForShoppingOffer(
    offer: { currency: string; itemPriceMinor: number; feesMinor: number; totalMinor: number | null; totalComplete: boolean },
    affordabilityInput: AffordabilityInput | null | undefined,
): OfferImpact {
    if (!financesKnown(affordabilityInput)) return UNKNOWN_IMPACT;
    return impactForShoppingOfferUsing(
        offer,
        affordabilityInput.currency ?? 'GBP',
        (total) => impactForOffer(total, affordabilityInput),
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// From the live purchase-verdict card (affordability_result.v1)
// ─────────────────────────────────────────────────────────────────────────────

/** UK pilot: the only market the shopping search covers from the verdict card. */
const PILOT_CURRENCY = 'GBP';
const PILOT_COUNTRY = 'GB';
/** Under this share of the window's budget left after buying, an offer is "tight", not "safe". */
const TIGHT_SHARE = 0.1;

/**
 * The user's country for the pilot gate. The profile's chosen country (profiles.region, the
 * picker value such as 'United Kingdom') is the signal: a GBP wallet with the country set to
 * Nigeria is NOT a UK shopper. Only when no country was ever chosen (null, blank, or the
 * context's 'Unknown' placeholder) does the wallet currency's home country stand in. A country
 * we cannot place (a legacy value) is null, which hides the feature rather than guessing.
 */
export function pilotCountryFor(
    region: string | null | undefined,
    currency: string | null | undefined,
): string | null {
    const chosen = typeof region === 'string' ? region.trim() : '';
    if (!chosen || chosen.toLowerCase() === 'unknown') return regionCodeForCurrency(String(currency ?? '').trim().toUpperCase());
    return countryByValue(chosen)?.code ?? null;
}

export interface ShoppingFromResultContext {
    /** ISO 3166-1 alpha-2 of the user's region (e.g. 'GB'); null/undefined = unknown. */
    country: string | null | undefined;
}

/**
 * What `ceiling` means (supabase/functions/_shared/purchaseCheck.ts, checkPurchase):
 * the MOST the user can spend in the verdict's window, computed by the server.
 *   - judged as today/unspecified WITH a price: the until-next-money ceiling
 *     (today's room plus each later day's allowance, capped by true safe cash),
 *     which can be larger than `window_budget` (just today's room);
 *   - every other case (weekend, date, until_next_money, no_price): the window's
 *     own budget, equal to `window_budget`.
 * Verdicts are judged against it too (price above it = not_yet), so a search
 * capped at it can never surface something the server would call "not yet".
 */

/**
 * Build the shopping request for the card's "Find options" action, or null when
 * the button must not show. Rules (UK pilot):
 *  - a named item, a one-off price (not per day/week/month), not split;
 *  - GBP wallet and a GB country;
 *  - a positive `ceiling`. No ceiling or zero = save first: no shopping.
 * Cap = the lower of the stated price and the ceiling (inclusive), so we never
 * suggest spending more than the thing they asked about, nor more than the
 * server says they can spend. `result.price` alone is never the cap.
 */
export function shoppingRequestFromResult(
    result: AffordabilityResultV1,
    ctx: ShoppingFromResultContext,
): ShoppingRequestV1 | null {
    const currency = String(result.currency ?? '').trim().toUpperCase();
    const country = String(ctx?.country ?? '').trim().toUpperCase();
    if (currency !== PILOT_CURRENCY || country !== PILOT_COUNTRY) return null;
    if (result.per !== 'once') return null;
    if (result.split_ways != null && result.split_ways > 1) return null;

    const query = sanitizeShoppingQuery(result.item);
    if (!query || !isSearchableQuery(query)) return null;

    const ceiling = positiveOrNull(result.ceiling);
    if (ceiling === null) return null;
    const price = positiveOrNull(result.price);
    const cap = price !== null ? Math.min(price, ceiling) : ceiling;
    const capMinor = majorToMinor(cap, currency);
    if (capMinor === null) return null;
    // The item's own price is the user's number. A cap taken from the spending
    // ceiling is not: 'suggested' keeps it on our server (see shoppingPipeline).
    const budgetSource: BudgetSource = price !== null && price <= ceiling ? 'stated' : 'suggested';

    return {
        v: SHOPPING_CONTRACT_VERSION,
        intent: 'find',
        query,
        mustHaves: [],
        quantity: 1,
        priceMin: null,
        priceMax: { minor: capMinor, inclusive: true },
        currency,
        country,
        condition: 'new',
        budgetSource,
    };
}

/**
 * What the ceiling (and so "leaves £X") is a figure FOR, so the row can word it honestly:
 *   payday  - an until-next-money ceiling (see the note above);
 *   weekend - the weekend's own budget;
 *   budget  - any other window's own budget (a date, or today with no price): "of this budget".
 */
function impactScopeFor(result: AffordabilityResultV1): OfferImpactScope {
    if (result.window === 'weekend') return 'weekend';
    if (result.window === 'date') return 'budget';
    if (result.window === 'until_next_money') return 'payday';
    // today / unspecified: the until-next-money ceiling only when a price was judged.
    return result.verdict !== 'no_price' && result.price != null ? 'payday' : 'budget';
}

/**
 * Money impact of buying ONE offer costing `totalMajor`, from the SERVER's
 * numbers on the card (never a model, never a second formula):
 *   no window budget on the result            → unknown (never "safe")
 *   total above the ceiling                   → save_first
 *   within the ceiling, inside the window's
 *     own budget with 10% or more of it left  → safe
 *   inside the window's budget, under 10% left → tight
 *   within the ceiling but past the window's
 *     budget (it borrows from later days)     → tight
 * `remainingAfter` is what the ceiling still has after the purchase (the
 * server's own `left_after` figure), never negative here.
 */
export function impactFromResult(totalMajor: number, result: AffordabilityResultV1): OfferImpact {
    if (typeof totalMajor !== 'number' || !Number.isFinite(totalMajor) || totalMajor <= 0) return UNKNOWN_IMPACT;
    const currency = String(result.currency ?? 'GBP').toUpperCase();
    const budget = result.window_budget;
    if (budget === null || budget === undefined || !Number.isFinite(budget)) return UNKNOWN_IMPACT;

    const total = roundMoney(totalMajor, currency);
    const ceiling = roundMoney(
        Math.max(budget, typeof result.ceiling === 'number' && Number.isFinite(result.ceiling) ? result.ceiling : budget),
        currency,
    );
    if (total > ceiling) return { kind: 'save_first', remainingAfter: null };

    const scope = impactScopeFor(result);
    const remainingAfter = roundMoney(ceiling - total, currency);
    const leftInWindow = roundMoney(budget - total, currency);
    if (leftInWindow >= 0 && leftInWindow >= budget * TIGHT_SHARE && remainingAfter > 0) {
        return { kind: 'safe', remainingAfter, scope };
    }
    return { kind: 'tight', remainingAfter, scope };
}

// ─────────────────────────────────────────────────────────────────────────────
// Composer prefill for "Refine search"
// ─────────────────────────────────────────────────────────────────────────────

/** Which English template the refine prefill uses; the caller translates it, then fills the tokens. */
export type RefineTemplate =
    | { template: 'Can I afford {item}?'; tokens: { '{item}': string } }
    | { template: 'Can I afford {item} for {amount}?'; tokens: { '{item}': string; '{amount}': string } };

/**
 * Choose the short, editable request for the composer. `formatAmount` renders
 * MAJOR units (the caller owns currency symbol + locale). Never includes
 * anything but the product and the cap the user already sees on the card.
 *
 * Worded as a purchase question on purpose: sending it has to produce a new
 * verdict card, because "Find options" only lives on a card. "Find X up to £30"
 * is not a purchase to the server (extractPurchase returns null), so it would
 * get a plain reply and the new constraints would never be searched.
 */
export function refineTemplateFor(
    request: ShoppingRequestV1,
    formatAmount: (major: number) => string,
): RefineTemplate {
    const item = request.query;
    const max = request.priceMax;
    if (max) {
        return {
            template: 'Can I afford {item} for {amount}?',
            tokens: { '{item}': item, '{amount}': formatAmount(minorToMajor(max.minor, request.currency)) },
        };
    }
    return { template: 'Can I afford {item}?', tokens: { '{item}': item } };
}

// ─────────────────────────────────────────────────────────────────────────────
// Has the money moved since this verdict?
// ─────────────────────────────────────────────────────────────────────────────

/** The figures a verdict's ceiling depends on. Null until the context has loaded. */
export function moneyStampOf(
    context: { safeToSpend: number; walletBalance: number; todaySpending?: number | null } | null | undefined,
): string | null {
    return context ? `${context.safeToSpend}|${context.walletBalance}|${context.todaySpending ?? ''}` : null;
}

/**
 * True once the user's money differs from when this verdict was first shown.
 * `seen` keeps each message's first stamp. A verdict's ceiling and "leaves £X"
 * figures are frozen on the card, so after this they must not be used.
 */
export function verdictMoneyChanged(seen: Record<string, string>, messageId: string, stamp: string | null): boolean {
    if (stamp === null) return false;
    if (seen[messageId] === undefined) seen[messageId] = stamp;
    return seen[messageId] !== stamp;
}
