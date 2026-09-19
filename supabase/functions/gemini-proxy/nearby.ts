// Nearby food search for Atlas (Pro-only, client-flag gated — see atlas_chat in
// index.ts). Hits Google Places API (New) Text Search with a field mask that
// includes priceRange/priceLevel — NOTE: those fields bill the whole call at the
// Enterprise SKU (~$35/1k requests), which is why the tool only executes for
// verified-Pro users.
//
// Anti-hallucination contract: the SAME normalized venue list is (a) handed to
// the model as the functionResponse and (b) returned verbatim to the client as
// `places_data`. The client renders the card exclusively from places_data — the
// model's prose never carries the numbers, so the model cannot corrupt them.

import { halalSearchQuery } from '../_shared/nearbyHalal.ts';
import {
    buildNearbyFx,
    currencyForDestination,
    fetchNearbyFxRate,
    type NearbyFx,
} from './nearbyFx.ts';
import { queryImpliesCheap, queryImpliesTreat } from '../_shared/nearbyIntent.ts';

export interface NearbyVenue {
    id: string;
    name: string;
    address: string | null;
    lat: number;
    lng: number;
    /**
     * Metres from the user, or null for a DESTINATION search ("in Paris") where
     * distance-from-the-asker is meaningless. Mirrored in lib/nearbyTypes.ts.
     */
    distance_m: number | null;
    rating: number | null;
    rating_count: number | null;
    /**
     * 0 (free) … 4 (very expensive), null when Google has no signal.
     *
     * MEASURED 2026-08-31 (scripts/probe_places_price_coverage.mjs, 708 food
     * venues across 8 cities): Google returned a price_level WITHOUT a
     * price_range exactly ZERO times. A venue has real money or it has nothing.
     * Everything downstream that treats a level as a standalone signal —
     * priceLevelCeiling(), the `level_fit` budget bucket, priceText()'s glyph
     * branch, lib/placesFormat.ts::priceLevelSigns — is therefore a path with no
     * observed traffic. Kept as graceful degradation, NOT worth further
     * investment; confirm against the "nearby price coverage" log before
     * deleting it.
     */
    price_level: number | null;
    /** Actual money range when Google has one — the accurate path. */
    price_range: { start: number; end: number | null; currency: string } | null;
    /**
     * Google's currentOpeningHours.openNow — true/false when Google knows,
     * null when it doesn't. Mirrored in lib/nearbyTypes.ts; drives the card's
     * "Open now"/"Closed" meta chip.
     */
    open_now: boolean | null;
    next_open_at?: string | null;
    next_close_at?: string | null;
    maps_uri: string | null;
}

export interface NearbyPlacesData {
    query: string;
    /**
     * The PER-PERSON budget the venue list was filtered against. For a group
     * search that stated a whole-table pot this is the derived split
     * (total_budget / party_size), not a figure anyone typed.
     */
    max_price: number | null;
    /**
     * How many people the search was budgeted for. null for a solo Atlas
     * search; a number when a group chat asked (defaults to the group's member
     * count unless the message named a smaller party).
     */
    party_size: number | null;
    /**
     * The whole-table budget, when the group stated one pot ("£50 between us")
     * rather than a per-head figure. null when they said "£15 each".
     */
    total_budget: number | null;
    /**
     * Currency the budget figures above are in — the asking member's own
     * display symbol, frozen here so every OTHER member of the chat reads back
     * the same "£15 each" that was typed, whatever currency their own account
     * is in. null for solo Atlas, where the client already knows the symbol.
     */
    budget_currency_symbol: string | null;
    radius_m: number;
    /**
     * The place the search was aimed at when it wasn't "near me" — "Paris,
     * France", "Japan". null for an ordinary nearby search.
     */
    destination_label: string | null;
    /**
     * Budget conversion into the venues' own currency; null when none
     * happened. Not destination-only: a near-me search whose venues price in a
     * different currency than the asker's account converts too.
     * converted_amount is the cap the venues below were filtered by.
     */
    fx: NearbyFx | null;
    /**
     * true only when a conversion was needed and the rate lookup failed — the
     * card then says so rather than implying the figures were converted.
     */
    fx_unavailable: boolean;
    /**
     * true when the venue search was halal-constrained — either the asker's
     * stored halal-only preference or a typed "halal" in the query. Drives the
     * card's Halal search chip. This records a query constraint, not verified
     * venue status or certification — the card's microcopy says so.
     */
    halal_filter: boolean;
    venues: NearbyVenue[];
    source: 'google_places';
    fetched_at: string;
}

export interface NearbySearchResult {
    /** Compact object sent back to the model as the functionResponse. */
    model_payload: Record<string, unknown>;
    /** Verbatim card payload for the client; null when nothing usable came back. */
    places_data: NearbyPlacesData | null;
}

// Gemini function declaration. lat/lng are deliberately NOT model parameters —
// the server injects the coordinates the client sent, so a prompt-injected
// message can never search an arbitrary location.
export const NEARBY_FOOD_TOOL = {
    name: 'find_nearby_food',
    description:
        'Search real restaurants/cafes/food places near the user with accurate price data. ' +
        'Use when the user asks for food, coffee, lunch, dinner, cheap eats, meal deals or restaurant suggestions ' +
        'nearby, optionally within a budget. For student/cheap/skint questions, still call this even if they ' +
        'did not name a number — the server ranks inexpensive spots first. Do not invent a max_price.',
    parameters: {
        type: 'OBJECT',
        properties: {
            query: {
                type: 'STRING',
                description:
                    'Short venue search, e.g. "burger restaurant", "cheap lunch", "coffee shop". ' +
                    'ALWAYS keep dietary words the user used — "halal", "vegan", "vegetarian", ' +
                    '"kosher", "gluten free" — and any allergy or ingredient restriction in the query; never drop them. ' +
                    'Search matches are not proof that a kitchen prevents cross-contamination, so the final reply must tell users with an allergy to confirm directly with the venue. ' +
                    'Do not include location words — put a place in `destination` instead, or leave ' +
                    'it out entirely to search around the user.',
            },
            destination: {
                type: 'STRING',
                description:
                    'City, area or country the user is asking ABOUT, only when it differs from where '
                    + 'they are right now, e.g. "Paris, France", "Japan", "Brooklyn, New York". Omit '
                    + 'for "near me" / "around here" questions. When set, the server searches there '
                    + 'instead of around the user and converts their budget into the local currency.',
            },
            max_price: {
                type: 'NUMBER',
                description:
                    'Budget PER PERSON as the user typed it, in THEIR currency, when stated per head '
                    + '(e.g. 15 for "under £15" or "£15 each"). Never convert it yourself — the server '
                    + 'converts for a destination. Never put a whole-group pot here — use total_budget.',
            },
            total_budget: {
                type: 'NUMBER',
                description:
                    'Budget for the WHOLE party in the local currency, when stated as one pot '
                    + '(e.g. 50 for "somewhere we can all eat for £50"). The server divides it by '
                    + 'party_size to get the per-person figure. Never set this together with max_price.',
            },
            party_size: {
                type: 'NUMBER',
                description:
                    'How many people are eating. In a group chat, default to the number of members '
                    + 'stated in your context unless the message names a smaller party ("just me and Sam" → 2).',
            },
            open_now: {
                type: 'BOOLEAN',
                description: 'Set true when the user explicitly asks for open now. Otherwise omit: results still show hours and rank open venues first. Do not set true for a future visit.',
            },
        },
        required: ['query'],
    },
} as const;

const SEARCH_RADIUS_M = 3000;
/** Wider bias for the one zero-result relaxation retry — see runSearch below. */
const RELAXED_RADIUS_M = 8000;
const MAX_VENUES = 5;
const FETCH_TIMEOUT_MS = 6000;
/** Sanity ceiling on a model-supplied party size — nobody books 200 covers from a group chat. */
const MAX_PARTY_SIZE = 50;

/**
 * In-isolate TTL cache for the RAW Places venue fetch — the billed Enterprise
 * SKU call. Keyed on the full text query + coords rounded to 3 decimals
 * (~110 m) + radius/type/openNow. Budget arithmetic and FX are applied AFTER
 * this layer, so a refined budget in the same conversation reuses the same
 * venue fetch instead of re-billing it. Isolates recycle often anyway; 5
 * minutes keeps "open now" answers honest.
 */
const PLACES_CACHE_TTL_MS = 5 * 60 * 1000;
const PLACES_CACHE_MAX = 50;
const placesCache = new Map<string, { at: number; venues: NearbyVenue[] }>();

/** Category only steers Google's place type; it never relaxes dietary preferences. */
interface SearchCategory {
    includedType: string;
}

export function inferSearchCategory(rawQuery: string): SearchCategory {
    const q = rawQuery.toLowerCase();
    if (/\b(ice ?cream|gelato|froyo|frozen ?yog(?:h?)urt|sorbet)/.test(q)) {
        return { includedType: 'ice_cream_shop' };
    }
    if (/\b(bakery|bakeries|pastry|pastries|patisserie|croissant|bagel|donut|doughnut|bread)/.test(q)) {
        return { includedType: 'bakery' };
    }
    if (/\b(dessert|cakes?\b|waffle|crepe|cr(?:ê|e)pe|milkshake|cookie|brownie)/.test(q)) {
        return { includedType: 'dessert_shop' };
    }
    if (/\b(coffee|caf(?:e|é)|espresso|latte|cappuccino|matcha|boba|bubble ?tea|tea\b)/.test(q)) {
        return { includedType: 'cafe' };
    }
    if (/\b(juice|smoothie)/.test(q)) {
        return { includedType: 'juice_shop' };
    }
    return { includedType: 'restaurant' };
}

export interface ResolvedNearbyBudget {
    /** Per-person spend cap used to filter venues; null when no budget was stated. */
    maxPrice: number | null;
    /** People the budget covers; null when the search isn't a group search. */
    partySize: number | null;
    /** Whole-party pot, when that's how the budget was stated; null otherwise. */
    totalBudget: number | null;
}

/**
 * Turn whatever the model passed into ONE per-person cap.
 *
 * "£15 each" for 3   → max_price 15,  party 3, total null   (15/head)
 * "£50 for all of us" → total 50,      party 3, maxPrice 16.67 (the split)
 * Both stated         → per-person wins; the pot is dropped rather than guessed at.
 *
 * PORTED to lib/groupNearbyBudget.ts::resolveGroupNearbyBudget for the client —
 * __tests__/groupNearbyBudget.test.ts locks the shared contract. Change both.
 */
export function resolveNearbyBudget(args: {
    max_price?: unknown;
    total_budget?: unknown;
    party_size?: unknown;
}, defaultPartySize: number | null = null): ResolvedNearbyBudget {
    const positive = (v: unknown): number | null =>
        typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;

    const perPerson = positive(args.max_price);
    const total = positive(args.total_budget);

    const requestedParty = positive(args.party_size);
    const fallbackParty = defaultPartySize != null && defaultPartySize > 0 ? defaultPartySize : null;
    const partyRaw = requestedParty ?? fallbackParty;
    const partySize = partyRaw != null ? Math.min(Math.max(Math.round(partyRaw), 1), MAX_PARTY_SIZE) : null;

    if (perPerson != null) {
        // An explicit per-head figure is never overridden by a pot.
        return { maxPrice: perPerson, partySize, totalBudget: null };
    }
    if (total != null && partySize != null) {
        return { maxPrice: Math.round((total / partySize) * 100) / 100, partySize, totalBudget: total };
    }
    if (total != null) {
        // A pot with nobody to split it across — treat it as the cap for one cover
        // rather than silently ignoring the only budget the group gave.
        return { maxPrice: total, partySize: null, totalBudget: null };
    }
    return { maxPrice: null, partySize, totalBudget: null };
}

const PRICE_LEVEL_MAP: Record<string, number> = {
    PRICE_LEVEL_FREE: 0,
    PRICE_LEVEL_INEXPENSIVE: 1,
    PRICE_LEVEL_MODERATE: 2,
    PRICE_LEVEL_EXPENSIVE: 3,
    PRICE_LEVEL_VERY_EXPENSIVE: 4,
};

/** google.type.Money → decimal number. units is a string in JSON. */
function moneyToNumber(m: { units?: string | number; nanos?: number } | undefined | null): number | null {
    if (!m || (m.units === undefined && m.nanos === undefined)) return null;
    const units = typeof m.units === 'string' ? Number(m.units) : (m.units ?? 0);
    if (!Number.isFinite(units)) return null;
    return units + (m.nanos ?? 0) / 1e9;
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const R = 6371000;
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

/**
 * Deterministic budget fit. Never invents a price:
 * - Venue has a real priceRange → in budget iff the range STARTS at or under
 *   max_price (you can eat there within budget even if the top end exceeds it).
 * - Only a priceLevel → coarse tier heuristic (level ≤1 for small budgets,
 *   ≤2 for mid). These venues show £-signs on the card, never a number.
 * - No signal at all → kept only as filler when fewer than MAX_VENUES matched;
 *   the card shows "price unknown".
 */
function budgetGroup(
    v: NearbyVenue,
    maxPrice: number | null,
    /** From priceLevelCeiling; only consulted when maxPrice != null. */
    levelCeiling: number | null,
): 'range_fit' | 'level_fit' | 'unknown' | 'over' {
    if (maxPrice == null) {
        if (v.price_range) return 'range_fit';
        return v.price_level != null ? 'level_fit' : 'unknown';
    }
    if (v.price_range) return v.price_range.start <= maxPrice ? 'range_fit' : 'over';
    if (v.price_level != null) {
        return v.price_level <= (levelCeiling ?? 2) ? 'level_fit' : 'over';
    }
    return 'unknown';
}

/**
 * Ceiling on Google's 0–4 price_level for a venue to count as "in budget" when
 * only a level (no real price range) is known. The old absolute constants
 * (<15 → 1, <40 → 2) were pound/euro/dollar scale — nonsense against a cap in
 * JPY or IDR — so, in preference order:
 * 1. Derive thresholds from THIS venue set's own price_range distribution: the
 *    median range-start is a currency-free proxy for what a mid-tier (level 2)
 *    venue costs around here.
 * 2. No usable distribution but an FX conversion ran: threshold the figure the
 *    asker actually typed (fx.original_amount, in their own currency) rather
 *    than the converted cap.
 * 3. Otherwise the pound-scale constants stand. CONSTRAINT: an asker whose own
 *    currency isn't pound-scale AND whose venue set has no price data still
 *    gets a coarse guess — tolerable because level_fit venues only ever render
 *    price-sign glyphs on the card, never a stated amount.
 */
function priceLevelCeiling(cap: number, rangeStarts: number[], fx: NearbyFx | null): number {
    if (rangeStarts.length >= 3) {
        const sorted = [...rangeStarts].sort((a, b) => a - b);
        const median = sorted[Math.floor(sorted.length / 2)];
        if (median > 0) {
            if (cap < median * 0.75) return 1;
            if (cap < median * 1.5) return 2;
            return 3;
        }
    }
    const reference = fx ? fx.original_amount : cap;
    return reference < 15 ? 1 : reference < 40 ? 2 : 3;
}

/**
 * Sign used for the price-tier glyph row ("££") in the model payload. Mirrors
 * the client (lib/placesFormat.ts::priceLevelSigns): the viewer's own symbol,
 * since a level-only venue carries no currency of its own. Falls back to '£'
 * exactly like the client does.
 */
const CURRENCY_SIGNS: Record<string, string> = {
    GBP: '£', USD: '$', CAD: 'CA$', AUD: 'A$', NZD: '$', SGD: '$', HKD: '$', MXN: '$',
    EUR: '€', JPY: '¥', CNY: '¥', INR: '₹', KRW: '₩', TRY: '₺', THB: '฿', PHP: '₱',
    VND: '₫', ILS: '₪',
};

function priceText(v: NearbyVenue, fallbackSign: string): string {
    if (v.price_range) {
        const cur = v.price_range.currency;
        const end = v.price_range.end != null ? `–${v.price_range.end}` : '+';
        return `${cur} ${v.price_range.start}${end} typical`;
    }
    if (v.price_level != null) return fallbackSign.repeat(Math.max(v.price_level, 1)) + ' (price tier only)';
    return 'price unknown';
}

/**
 * Price-data coverage for a venue set, split by which Google price field (if
 * either) actually came back. DIAGNOSTIC ONLY — nothing in the search reads it,
 * and removing it changes no behaviour.
 *
 * It exists to answer one question with real numbers rather than guesses,
 * before anyone adds a second price source: how often does the card fall back
 * to price-sign glyphs, or to "Price unavailable", because Google had no range?
 *   - `range`      → real money, the accurate path (lib/placesFormat.ts renders
 *                    "£6–9 typical") and the only one budgetGroup can fit exactly.
 *   - `level_only` → glyphs on the card, and the coarse priceLevelCeiling
 *                    heuristic decides budget fit.
 *   - `none`       → "Price unavailable"; kept only as filler.
 */
export function summarizePriceCoverage(venues: NearbyVenue[]): {
    total: number;
    range: number;
    level_only: number;
    none: number;
} {
    let range = 0;
    let levelOnly = 0;
    let none = 0;
    for (const v of venues) {
        if (v.price_range) range++;
        else if (v.price_level != null) levelOnly++;
        else none++;
    }
    return { total: venues.length, range, level_only: levelOnly, none };
}

export async function executeNearbyFoodSearch(
    args: Record<string, unknown>,
    lat: number,
    lng: number,
    apiKey: string,
    /**
     * Group-search extras. `defaultPartySize` lets a search with no explicit
     * party size still split a whole-table pot correctly; `budgetCurrencySymbol`
     * is frozen into the card so every member reads the asker's figures. Solo
     * Atlas passes neither.
     */
    group: {
        defaultPartySize?: number | null;
        budgetCurrencySymbol?: string | null;
        /** ISO 4217 the asker typed their budget in — required for destination conversion. */
        askerCurrencyCode?: string | null;
        /**
         * The ASKER's stored halal-only preference. When true the server itself
         * prefixes "halal" onto the Places text query — enforcement lives here,
         * not in the model's query construction, so prompt drift can never
         * silently drop the constraint.
         */
        halalOnly?: boolean;
    } = {},
): Promise<NearbySearchResult> {
    const rawQuery = typeof args.query === 'string' && args.query.trim() ? args.query.trim().slice(0, 80) : 'food';
    const category = inferSearchCategory(rawQuery);
    const { query, filtered: halalFilter } = halalSearchQuery(rawQuery, group.halalOnly === true);
    const cheapIntent = queryImpliesCheap(rawQuery);
    const treatIntent = queryImpliesTreat(rawQuery) && !cheapIntent;
    const { maxPrice, partySize, totalBudget } = resolveNearbyBudget(args, group.defaultPartySize ?? null);
    const openNow = args.open_now === true;
    // A destination flips the search from "biased around the user's GPS" to
    // "geocoded from the query text". Distance-from-user stops meaning anything
    // the moment it does, so it's dropped from ranking AND from the venues.
    const destination = typeof args.destination === 'string' && args.destination.trim()
        ? args.destination.trim().slice(0, 80)
        : null;
    const textQuery = destination ? `${query} in ${destination}` : query;

    // One Places Text Search attempt. Returns venues already normalized and
    // distance-cut, or an error marker the caller turns into the honest
    // "search unavailable" reply.
    const runSearch = async (
        opts: { radiusM: number | null; includedType: string | null },
    ): Promise<{ venues: NearbyVenue[]; fetchedAt: number } | { error: true }> => {
        // See PLACES_CACHE_TTL_MS — identical fetches within a conversation
        // (a budget refinement, a second tool round) reuse the billed response.
        const cacheKey = [
            textQuery, lat.toFixed(3), lng.toFixed(3),
            opts.radiusM ?? 'dest', opts.includedType ?? 'any', openNow ? 1 : 0,
        ].join('|');
        const cachedEntry = placesCache.get(cacheKey);
        if (cachedEntry && Date.now() - cachedEntry.at < PLACES_CACHE_TTL_MS
            && !cachedEntry.venues.some((v) => {
                const transition = Date.parse((v.open_now ? v.next_close_at : v.next_open_at) ?? '');
                return Number.isFinite(transition) && transition <= Date.now();
            })) {
            return { venues: cachedEntry.venues.map((v) => ({ ...v })), fetchedAt: cachedEntry.at };
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
        let resp: Response;
        try {
            resp = await fetch('https://places.googleapis.com/v1/places:searchText', {
                method: 'POST',
                signal: controller.signal,
                headers: {
                    'Content-Type': 'application/json',
                    'X-Goog-Api-Key': apiKey,
                    // rating/priceLevel/priceRange put this call on the Enterprise SKU.
                    'X-Goog-FieldMask': [
                        'places.id',
                        'places.displayName',
                        'places.formattedAddress',
                        'places.location',
                        'places.rating',
                        'places.userRatingCount',
                        'places.priceLevel',
                        'places.priceRange',
                        'places.currentOpeningHours.openNow',
                        'places.currentOpeningHours.nextOpenTime',
                        'places.currentOpeningHours.nextCloseTime',
                        'places.businessStatus',
                        'places.googleMapsUri',
                    ].join(','),
                },
                body: JSON.stringify({
                    textQuery,
                    ...(opts.includedType ? { includedType: opts.includedType, strictTypeFiltering: false } : {}),
                    ...(openNow ? { openNow: true } : {}),
                    pageSize: 15,
                    // Omitted for a destination search — Places geocodes the place
                    // out of "<query> in <destination>", and a bias anchored to the
                    // user's own city would drag results back home.
                    ...(opts.radiusM == null ? {} : {
                        locationBias: {
                            circle: {
                                center: { latitude: lat, longitude: lng },
                                radius: opts.radiusM,
                            },
                        },
                    }),
                }),
            });
        } catch (e) {
            console.error('[gemini-proxy] nearby places fetch failed', {
                message: e instanceof Error ? e.message : String(e),
            });
            return { error: true };
        } finally {
            clearTimeout(timer);
        }

        if (!resp.ok) {
            const bodyText = (await resp.text().catch(() => '')).slice(0, 300);
            console.error('[gemini-proxy] nearby places HTTP error', { status: resp.status, bodyText });
            return { error: true };
        }

        const data = await resp.json().catch(() => ({}));
        const rawPlaces: any[] = Array.isArray(data?.places) ? data.places : [];

        const venues: NearbyVenue[] = rawPlaces
            .filter((p) => p?.id && p?.displayName?.text && p?.location
                && p.businessStatus !== 'CLOSED_PERMANENTLY'
                && p.businessStatus !== 'CLOSED_TEMPORARILY'
                && p.businessStatus !== 'FUTURE_OPENING')
            .map((p) => {
                const start = moneyToNumber(p.priceRange?.startPrice);
                const end = moneyToNumber(p.priceRange?.endPrice);
                const currency: string | null = p.priceRange?.startPrice?.currencyCode ?? null;
                return {
                    id: String(p.id),
                    name: String(p.displayName.text),
                    address: p.formattedAddress ? String(p.formattedAddress) : null,
                    lat: Number(p.location.latitude),
                    lng: Number(p.location.longitude),
                    distance_m: destination
                        ? null
                        : haversineMeters(lat, lng, Number(p.location.latitude), Number(p.location.longitude)),
                    rating: typeof p.rating === 'number' ? p.rating : null,
                    rating_count: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
                    price_level: p.priceLevel != null ? (PRICE_LEVEL_MAP[p.priceLevel] ?? null) : null,
                    price_range:
                        start != null && currency
                            ? { start, end, currency }
                            : null,
                    open_now: typeof p.currentOpeningHours?.openNow === 'boolean'
                        ? p.currentOpeningHours.openNow
                        : null,
                    next_open_at: typeof p.currentOpeningHours?.nextOpenTime === 'string' ? p.currentOpeningHours.nextOpenTime : null,
                    next_close_at: typeof p.currentOpeningHours?.nextCloseTime === 'string' ? p.currentOpeningHours.nextCloseTime : null,
                    maps_uri: p.googleMapsUri ? String(p.googleMapsUri) : null,
                };
            })
            // Hard distance cut — locationBias is a bias, not a filter; a sparse
            // area can return venues far outside the circle. Cut at 2× whatever
            // radius THIS attempt used. Skipped for a destination search, where
            // every result is legitimately thousands of km away.
            .filter((v) => !openNow || v.open_now === true)
            .filter((v) => opts.radiusM == null || (v.distance_m ?? 0) <= opts.radiusM * 2);

        if (placesCache.size >= PLACES_CACHE_MAX) {
            const oldest = placesCache.keys().next().value;
            if (oldest !== undefined) placesCache.delete(oldest);
        }
        const fetchedAt = Date.now();
        placesCache.set(cacheKey, { at: fetchedAt, venues: venues.map((v) => ({ ...v })) });
        return { venues, fetchedAt };
    };

    // First attempt: category-typed, tight radius. Relax ONCE — drop the type
    // bias and widen the circle — when it comes back EMPTY (sparse area,
    // over-narrow category) or ERRORED (a category type Google rejects with a
    // 400 must not kill the whole search). The budget filter is deliberately
    // NOT relaxed and a halal constraint is NEVER dropped by the retry.
    const first = await runSearch({
        radiusM: destination ? null : SEARCH_RADIUS_M,
        includedType: category.includedType,
    });
    let venues: NearbyVenue[] | null = 'error' in first ? null : first.venues;
    let fetchedAt = 'error' in first ? Date.now() : first.fetchedAt;
    let radiusUsedM = SEARCH_RADIUS_M;
    if (venues == null || venues.length === 0) {
        const relaxed = await runSearch({
            radiusM: destination ? null : RELAXED_RADIUS_M,
            includedType: null,
        });
        if (!('error' in relaxed) && (relaxed.venues.length > 0 || venues == null)) {
            venues = relaxed.venues;
            fetchedAt = relaxed.fetchedAt;
            radiusUsedM = RELAXED_RADIUS_M;
        }
    }
    if (venues == null) {
        return {
            model_payload: { error: 'places_search_unavailable', note: 'Tell the user honestly that live nearby search is unavailable right now. Do NOT invent venues.' },
            places_data: null,
        };
    }

    // ── Budget currency conversion ───────────────────────────────────────────
    // Order matters and is fixed: resolveNearbyBudget FIRST (per-head vs pot
    // logic is currency-agnostic), then convert that one per-person cap. Doing
    // it the other way round would divide a converted pot and drift on rounding.
    //
    // The venues' currency comes from Google's own price data where it can —
    // that's the currency the numbers we're filtering are actually in. NOT
    // destination-only: a near-me search can also return venues priced in a
    // different currency than the asker's account (an account still set to USD
    // while the user is in London), and filtering the raw $20 against £-priced
    // venues silently mispriced everything. The static destination map is only
    // a fallback for a destination response with no price data at all.
    let fx: NearbyFx | null = null;
    let fxUnavailable = false;
    if (maxPrice != null) {
        const fromCurrency = typeof group.askerCurrencyCode === 'string' && group.askerCurrencyCode.trim().length === 3
            ? group.askerCurrencyCode.trim().toUpperCase()
            : null;
        const venueCurrency = venues.find((v) => v.price_range?.currency)?.price_range?.currency ?? null;
        const toCurrency = (venueCurrency ?? (destination ? currencyForDestination(destination) : null))?.toUpperCase() ?? null;
        if (fromCurrency && toCurrency && fromCurrency !== toCurrency) {
            const rate = await fetchNearbyFxRate(fromCurrency, toCurrency);
            fx = buildNearbyFx({ fromCurrency, toCurrency, rate, originalAmount: maxPrice });
            // A needed conversion that didn't happen — say so rather than let
            // the card imply £20 of Paris sushi was ever checked against euros.
            fxUnavailable = fx == null;
        }
    }
    // Filter against the CONVERTED cap, and against the same rounded figure the
    // card will display — the list and its own chip can never disagree.
    const filterCap = fx ? fx.converted_amount : maxPrice;

    // Level-only venues threshold against the venue set's own price scale, not
    // pound-scale constants — see priceLevelCeiling.
    const rangeStarts = venues
        .map((v) => v.price_range?.start)
        .filter((s): s is number => s != null && s > 0);
    const levelCeiling = filterCap != null ? priceLevelCeiling(filterCap, rangeStarts, fx) : null;

    const groups: Record<string, NearbyVenue[]> = { range_fit: [], level_fit: [], unknown: [], over: [] };
    for (const v of venues) groups[budgetGroup(v, filterCap, levelCeiling)].push(v);
    // Student default: with no stated budget and no "treat" language, expensive
    // price-level venues (3–4) drop behind cheaper ones instead of winning on
    // distance. A typed budget still uses budgetGroup; a "nice dinner" query
    // keeps Google's mix.
    const preferInexpensive = filterCap == null && !treatIntent;
    if (preferInexpensive) {
        const pricey = groups.level_fit.filter((v) => (v.price_level ?? 0) >= 3);
        groups.level_fit = groups.level_fit.filter((v) => (v.price_level ?? 0) < 3);
        groups.over.push(...pricey);
    }
    // Destination results keep Google's own relevance order within each price
    // band; only a near-me search has a distance to sort on.
    const byDistance = (a: NearbyVenue, b: NearbyVenue) => (a.distance_m ?? 0) - (b.distance_m ?? 0);
    // When ranking by price (budgeted or student cheap-default), lead with the
    // cheaper band and only then by distance. Google's bands are coarse
    // (~10 units wide), so this surfaces a genuinely cheaper bracket first
    // rather than burying it behind a marginally nearer, pricier venue.
    const byPriceThenDistance = (a: NearbyVenue, b: NearbyVenue) => {
        const as = a.price_range?.start ?? Number.MAX_SAFE_INTEGER;
        const bs = b.price_range?.start ?? Number.MAX_SAFE_INTEGER;
        // Both comfortably inside the budget (starts under ~70% of the cap):
        // the pennies between them stop mattering, so a better-rated venue
        // wins before a marginally cheaper or nearer one.
        const comfortCap = filterCap != null ? filterCap * 0.7 : null;
        if (comfortCap != null && as < comfortCap && bs < comfortCap) {
            const ar = a.rating ?? 0;
            const br = b.rating ?? 0;
            if (ar !== br) return br - ar;
        }
        if (as !== bs) return as - bs;
        return (a.distance_m ?? 0) - (b.distance_m ?? 0);
    };
    const keepOrder = () => 0;
    const secondarySort = destination ? keepOrder : byDistance;
    // Cheap / no-budget student searches: lead with the cheaper price band.
    // Treat searches and destination relevance keep distance / Google order.
    const sortInBudgetBand = (filterCap != null || cheapIntent || preferInexpensive) && !treatIntent
        ? byPriceThenDistance
        : secondarySort;
    // Ratings were fetched (and billed) all along but never consulted: a 2★
    // venue 50m away outranked a 4.8★ one at 300m. Within each price band,
    // demonstrably poorly-reviewed venues now sink to the back — a soft demotion
    // rather than a hard cut, so a sparse area still fills its card. The
    // review-count floor keeps a venue with three grumpy reviews from being
    // treated as demonstrably bad.
    const isLowRated = (v: NearbyVenue) =>
        v.rating != null && v.rating < 3.5 && (v.rating_count ?? 0) >= 25;
    const demoteLowRated = (arr: NearbyVenue[]) => [
        ...arr.filter((v) => !isLowRated(v)),
        ...arr.filter(isLowRated),
    ];
    const picked = [
        ...demoteLowRated(groups.range_fit.sort(sortInBudgetBand)),
        ...demoteLowRated(groups.level_fit.sort(secondarySort)),
        ...demoteLowRated(groups.unknown.sort(secondarySort)),
    ].sort((a, b) => {
        // Stable sort preserves price/relevance within each opening-status band.
        const rank = (v: NearbyVenue) => v.open_now === true ? 0 : v.open_now == null ? 1 : 2;
        return rank(a) - rank(b);
    }).slice(0, MAX_VENUES);

    // ── Price-coverage instrumentation (diagnostic; no behaviour) ────────────
    // One line per search so the real fallback rate is measurable from function
    // logs instead of guessed at. Both sets matter and they differ: `pool` is
    // every candidate Google returned in range, `shown` is the <=MAX_VENUES that
    // reached the card — budget filtering and the low-rating demotion re-weight
    // which venues survive, so the user-visible gap is the `shown` one.
    // Counts only: no query text, no coordinates, no user id.
    console.log('[gemini-proxy] nearby price coverage', {
        pool: summarizePriceCoverage(venues),
        shown: summarizePriceCoverage(picked),
        // Which market this sample speaks for — Google's range coverage is not
        // uniform across countries, so an aggregate without it means little.
        currency: venues.find((v) => v.price_range?.currency)?.price_range?.currency ?? null,
        is_destination: destination != null,
        // RELAXED_RADIUS_M here means the first attempt came back empty — a
        // sparse area, where price data is plausibly thinner too.
        radius_m: destination ? null : radiusUsedM,
        budgeted: maxPrice != null,
    });

    // Echoed back to the model so its prose uses the SAME arithmetic the venue
    // filter used — it must never re-derive "£50 for 3" itself and land elsewhere.
    const budgetPayload = maxPrice != null
        ? {
            per_person: maxPrice,
            ...(partySize != null ? { party_size: partySize } : {}),
            ...(totalBudget != null ? { total_for_party: totalBudget } : {}),
        }
        : null;

    // The model needs the conversion in the SAME words the card shows, or its
    // prose ("£20 is roughly €23") drifts from the chip above the venues.
    const fxPayload = fx
        ? {
            from: fx.from_currency,
            to: fx.to_currency,
            rate: Number(fx.rate.toFixed(4)),
            original_per_person: fx.original_amount,
            converted_per_person: fx.converted_amount,
            note: `Say this conversion out loud once, e.g. "${fx.original_amount} ${fx.from_currency}`
                + ` is roughly ${fx.converted_amount} ${fx.to_currency}". These exact figures only —`
                + ' never recompute the rate or round differently.',
        }
        : null;
    const destinationPayload = destination
        ? {
            destination,
            ...(fxPayload ? { conversion: fxPayload } : {}),
            ...(fxUnavailable
                ? { conversion_unavailable: 'A live exchange rate was unavailable. Say the budget is shown in the user\'s own currency and prices abroad are in the local one. Do NOT convert anything yourself.' }
                : {}),
        }
        : null;
    // A near-me search can convert too (venues priced in a currency the asker's
    // account isn't) — surface that conversion to the model at the top level,
    // since there is no search_location block to carry it.
    const nearMeFxPayload = !destination && fxPayload ? { conversion: fxPayload } : null;
    // Sign for the price-tier glyph rows in the model payload — the viewer's
    // own symbol, mirroring the card (lib/placesFormat.ts::priceLevelSigns).
    const priceSign = group.budgetCurrencySymbol
        ?? (typeof group.askerCurrencyCode === 'string'
            ? CURRENCY_SIGNS[group.askerCurrencyCode.trim().toUpperCase()]
            : undefined)
        ?? '£';

    if (picked.length === 0) {
        const where = destination ? `in ${destination}` : 'nearby';
        // When the budget alone emptied the card, tell the model what the
        // cheapest real option starts at — an honest, listed figure it may
        // relay, instead of a dead-end "nothing matched".
        const overStarts = groups.over
            .map((v) => v.price_range?.start)
            .filter((s): s is number => s != null);
        const cheapestOver = overStarts.length > 0 ? Math.min(...overStarts) : null;
        const overCurrency = groups.over.find((v) => v.price_range)?.price_range?.currency ?? null;
        return {
            model_payload: {
                venues: [],
                ...(budgetPayload ? { budget: budgetPayload } : {}),
                ...(destinationPayload ? { search_location: destinationPayload } : {}),
                ...(nearMeFxPayload ?? {}),
                note: (openNow ? 'No confirmed open venues matched the request and budget. The open-now filter was kept on. ' : '') + (maxPrice != null
                    ? `No venues matched "${query}" within the budget ${where}`
                        + (partySize != null ? ` (${maxPrice} per person for ${partySize})` : '')
                        + '. Say so honestly; you may suggest raising the budget. Do NOT invent venues.'
                        + (cheapestOver != null
                            ? ` The cheapest real match starts around ${overCurrency ?? ''} ${cheapestOver} per person — you may mention that exact figure as the nearest option above budget.`
                            : '')
                    : `No venues matched "${query}" ${where}. Say so honestly. Do NOT invent venues.`)
                    + (halalFilter
                        ? ' The search was halal-only (the user\'s preference) — mention that, and never suggest non-halal venues instead.'
                        : ''),
            },
            places_data: null,
        };
    }

    const placesData: NearbyPlacesData = {
        query,
        max_price: maxPrice,
        party_size: partySize,
        total_budget: totalBudget,
        budget_currency_symbol: group.budgetCurrencySymbol ?? null,
        // A destination search has no radius around the user to report. A
        // relaxed retry reports the radius it actually searched.
        radius_m: destination ? 0 : radiusUsedM,
        destination_label: destination,
        fx,
        fx_unavailable: fxUnavailable,
        halal_filter: halalFilter,
        venues: picked,
        source: 'google_places',
        fetched_at: new Date(fetchedAt).toISOString(),
    };

    return {
        model_payload: {
            fetched_at: placesData.fetched_at,
            venues: picked.map((v) => ({
                name: v.name,
                ...(v.distance_m != null ? { distance_m: v.distance_m } : {}),
                rating: v.rating,
                open_now: v.open_now,
                next_open_at: v.next_open_at,
                next_close_at: v.next_close_at,
                price: priceText(v, priceSign),
            })),
            ...(budgetPayload ? { budget: budgetPayload } : {}),
            ...(destinationPayload ? { search_location: destinationPayload } : {}),
            ...(nearMeFxPayload ?? {}),
            note:
                'The app already shows these venues to the user as a card with exact prices. ' +
                'Your text_reply is short framing only (you may name at most one venue). ' +
                'Never state a price that is not listed here. Opening status is at search time: true means open, false means closed, null means unknown. Never present closed or unknown venues as open. Mention if none are confirmed open, and warn if a venue closes within 30 minutes. For future visits, current hours do not confirm availability then.'
                + (partySize != null
                    ? ` This is a group search: the budget above is already worked out for ${partySize} people`
                        + (totalBudget != null
                            ? ` (${totalBudget} total ÷ ${partySize} = ${maxPrice} each)`
                            : ` (${maxPrice} each)`)
                        + ' — quote those figures, never recompute them.'
                    : '')
                + (destination
                    ? ` These venues are in ${destination}, not near the user, so do NOT mention distance or "nearby".`
                    : '')
                + (halalFilter
                    ? ' These are matches from a halal-constrained Google search, not verified halal venues. '
                        + 'Do not claim certification or that every dish is halal. Ask the user to confirm the menu, '
                        + 'certification and preparation with the venue. Never broaden to non-halal options on a retry.'
                    : ''),
        },
        places_data: placesData,
    };
}
