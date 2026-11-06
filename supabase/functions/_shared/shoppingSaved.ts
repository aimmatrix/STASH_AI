// supabase/functions/_shared/shoppingSaved.ts
//
// Saved search results: once a search has found enough options, the same keywords
// get those options back at no cost until the prices go out of date, then the next
// search runs for real.
//
// OFF unless SHOPPING_CACHE_MODE is set. Parallel Customer Terms §2(b)(i) forbid
// caching output for other end customers and §2(c)(xi) may cover reuse at all: do
// not set this in production without Parallel's signed agreement or the owner's
// explicit decision. See the plan doc.
//
// Only a hash, product facts and a limit the user typed are stored: no user id, no query
// text, and never a limit worked out from their money.

import { queryKeywords } from './shoppingKeywords.ts';
import {
    withinBounds,
    type PriceBound,
    type ShoppingOfferV1,
    type ShoppingRequestV1,
    type ShoppingStatus,
} from './shoppingContract.ts';

export type SavedMode = 'off' | 'user' | 'shared';

/** Less of a choice than this is worth searching again, for the saver and the reader alike.
 *  The same bar the search itself waits for: TARGET_OPTIONS from TARGET_SHOPS. */
export const MIN_SAVED_OPTIONS = 3;
export const MIN_SAVED_SHOPS = 2;

const DAY_MS = 86_400_000;
const TABLE = 'shopping_search_cache';

export interface SavedResult {
    status: ShoppingStatus;
    priceMin: PriceBound | null;
    priceMax: PriceBound | null;
    offers: ShoppingOfferV1[];
    unconfirmedDelivery: ShoppingOfferV1[];
}

/** Anything but an exact, known mode is off. */
export function savedModeFrom(value: string | undefined): SavedMode {
    return value === 'user' || value === 'shared' ? value : 'off';
}

/** Enough options from enough shops to stand in for a new search. */
export function isAChoice(options: readonly ShoppingOfferV1[]): boolean {
    return options.length >= MIN_SAVED_OPTIONS && new Set(options.map((o) => o.merchant)).size >= MIN_SAVED_SHOPS;
}

/** Same keywords, same conditions, same market: the same search. Price is not here: see reusableOptions. */
export async function savedKey(request: ShoppingRequestV1, mode: SavedMode, userId: string): Promise<string> {
    const text = JSON.stringify([
        mode === 'user' ? userId : '',
        queryKeywords(request.query),
        request.mustHaves.flatMap(queryKeywords).sort(),
        request.condition, request.quantity, request.country, request.currency,
    ]);
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * When a result stops being safe to show. Parallel dates a copy by day only, so each copy
 * counts as taken at the very start of its day: a price is never shown past 24 hours, whatever
 * time the page was really read. Null = do not save, because a date is missing or already too old.
 */
export function savedUntil(options: readonly ShoppingOfferV1[], nowMs: number): number | null {
    let until = Infinity;
    for (const o of options) {
        const day = o.evidence.copyDay;
        const start = day ? Date.parse(`${day}T00:00:00Z`) : NaN;
        // A date ahead of today is a bad date, and would stretch the 24 hours.
        if (!Number.isFinite(start) || start > nowMs) return null;
        until = Math.min(until, start + DAY_MS);
    }
    return Number.isFinite(until) && until > nowMs ? until : null;
}

/** The cost a limit is tested against, as selectOffers does: unknown delivery counts as nothing yet. */
function knownCost(o: ShoppingOfferV1): number {
    return o.totalMinor ?? o.itemPriceMinor + (o.deliveryMinor ?? 0) + o.feesMinor;
}

/** True when everything this request allows was allowed when the result was saved. "Under £60" does not cover "up to £60". */
export function rangeCovers(saved: Pick<SavedResult, 'priceMin' | 'priceMax'>, request: ShoppingRequestV1): boolean {
    const { priceMin: sMin, priceMax: sMax } = saved;
    const { priceMin: rMin, priceMax: rMax } = request;
    const tighter = (s: PriceBound, r: PriceBound) => s.minor === r.minor && r.inclusive && !s.inclusive;
    if (sMax && (!rMax || rMax.minor > sMax.minor || tighter(sMax, rMax))) return false;
    if (sMin && (!rMin || rMin.minor < sMin.minor || tighter(sMin, rMin))) return false;
    return true;
}

/**
 * The saved options that fit this request's price, or null to search for real. A search for
 * "under £60" answers "under £50" if enough options survive, never the other way round: nothing
 * above the old limit was looked at. Every option is held to this request's limit again.
 */
export function reusableOptions(
    saved: SavedResult,
    request: ShoppingRequestV1,
): Pick<SavedResult, 'status' | 'offers' | 'unconfirmedDelivery'> | null {
    if (!rangeCovers(saved, request)) return null;
    const fits = (o: ShoppingOfferV1) => withinBounds(knownCost(o), request.priceMin, request.priceMax);
    const offers = saved.offers.filter(fits);
    const unconfirmedDelivery = saved.unconfirmedDelivery.filter(fits);
    if (!isAChoice([...offers, ...unconfirmedDelivery])) return null;
    return { status: saved.status, offers, unconfirmedDelivery };
}

/** The slice of a Supabase client used here, so tests need no client. */
export interface SavedStore {
    // deno-lint-ignore no-explicit-any
    from(table: string): any;
}

/** A failed read is a miss: a real search still answers. */
export async function readSaved(store: SavedStore, key: string, nowMs: number): Promise<SavedResult | null> {
    try {
        const { data, error } = await store.from(TABLE)
            .select('status, price_min, price_max, offers, unconfirmed')
            .eq('cache_key', key)
            .gt('expires_at', new Date(nowMs).toISOString())
            .maybeSingle();
        if (error) throw new Error(error.message);
        if (!data || !Array.isArray(data.offers) || !Array.isArray(data.unconfirmed)) return null;
        return {
            status: data.status, priceMin: data.price_min, priceMax: data.price_max,
            offers: data.offers, unconfirmedDelivery: data.unconfirmed,
        };
    } catch (e) {
        console.error('[shopping-search] saved read failed', e instanceof Error ? e.message : 'unknown');
        return null;
    }
}

/**
 * Keeps a result worth keeping, and clears out what has expired. A failed write costs nothing but a saving.
 * `existing` is the live row for this key: a wider one stays, so a tap down to £40 cannot lose the £60 answer.
 * A limit the user did not state came from their money, so it is never written down.
 */
export async function writeSaved(
    store: SavedStore,
    key: string,
    request: ShoppingRequestV1,
    result: Pick<SavedResult, 'status' | 'offers' | 'unconfirmedDelivery'>,
    nowMs: number,
    existing: SavedResult | null = null,
): Promise<boolean> {
    if (result.status !== 'ok' && result.status !== 'partial') return false;
    if (request.budgetSource === 'suggested') return false;
    if (existing && rangeCovers(existing, request)) return false;
    const options = [...result.offers, ...result.unconfirmedDelivery];
    if (!isAChoice(options)) return false;
    const until = savedUntil(options, nowMs);
    if (until === null) return false;
    try {
        const { error } = await store.from(TABLE).upsert({
            cache_key: key,
            status: result.status,
            price_min: request.priceMin,
            price_max: request.priceMax,
            offers: result.offers,
            unconfirmed: result.unconfirmedDelivery,
            expires_at: new Date(until).toISOString(),
        });
        if (error) throw new Error(error.message);
        await store.from(TABLE).delete().lt('expires_at', new Date(nowMs).toISOString());
        return true;
    } catch (e) {
        console.error('[shopping-search] saved write failed', e instanceof Error ? e.message : 'unknown');
        return false;
    }
}
