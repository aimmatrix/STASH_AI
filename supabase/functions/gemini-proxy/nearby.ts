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

import {
    buildNearbyFx,
    currencyForDestination,
    fetchNearbyFxRate,
    type NearbyFx,
} from './nearbyFx.ts';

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
    /** 0 (free) … 4 (very expensive), null when Google has no signal. */
    price_level: number | null;
    /** Actual money range when Google has one — the accurate path. */
    price_range: { start: number; end: number | null; currency: string } | null;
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
     * Budget conversion into the destination's currency; null when none
     * happened. converted_amount is the cap the venues below were filtered by.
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
     * card's Halal chip. This is Google's halal signal (menus/reviews/business
     * description), NOT certification — the card's microcopy says so.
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
        'Use when the user asks for food, coffee, lunch, dinner or restaurant suggestions ' +
        'nearby, optionally within a budget.',
    parameters: {
        type: 'OBJECT',
        properties: {
            query: {
                type: 'STRING',
                description:
                    'Short venue search, e.g. "burger restaurant", "cheap lunch", "coffee shop". ' +
                    'ALWAYS keep dietary words the user used — "halal", "vegan", "vegetarian", ' +
                    '"kosher", "gluten free" — in the query; never drop them. ' +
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
                description: 'true only if the user wants somewhere open right now.',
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
 * Category inferred from the model's query. Two jobs:
 * - `includedType` steers Google's type bias so "coffee shop" surfaces cafes and
 *   bakeries instead of the restaurants a hardcoded includedType used to force.
 * - `halalExempt` marks drinks/pastry-led categories where the stored halal-only
 *   preference must NOT prefix "halal" onto the text query: cafes and dessert
 *   shops rarely carry the word in menus/reviews, so the prefix used to empty
 *   the results for exactly the venues whose offering (drinks, pastries,
 *   desserts) is halal-suitable by default. A typed "halal" always wins over
 *   the exemption — if the user asked, they get the filter.
 */
interface SearchCategory {
    includedType: string;
    halalExempt: boolean;
}

export function inferSearchCategory(rawQuery: string): SearchCategory {
    const q = rawQuery.toLowerCase();
    if (/\b(ice ?cream|gelato|froyo|frozen ?yog(?:h?)urt|sorbet)/.test(q)) {
        return { includedType: 'ice_cream_shop', halalExempt: true };
    }
    if (/\b(bakery|bakeries|pastry|pastries|patisserie|croissant|bagel|donut|doughnut|bread)/.test(q)) {
        return { includedType: 'bakery', halalExempt: true };
    }
    if (/\b(dessert|cakes?\b|waffle|crepe|cr(?:ê|e)pe|milkshake|cookie|brownie)/.test(q)) {
        return { includedType: 'dessert_shop', halalExempt: true };
    }
    if (/\b(coffee|caf(?:e|é)|espresso|latte|cappuccino|matcha|boba|bubble ?tea|tea\b)/.test(q)) {
        return { includedType: 'cafe', halalExempt: true };
    }
    if (/\b(juice|smoothie)/.test(q)) {
        return { includedType: 'juice_shop', halalExempt: true };
    }
    return { includedType: 'restaurant', halalExempt: false };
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
function budgetGroup(v: NearbyVenue, maxPrice: number | null): 'range_fit' | 'level_fit' | 'unknown' | 'over' {
    if (maxPrice == null) {
        if (v.price_range) return 'range_fit';
        return v.price_level != null ? 'level_fit' : 'unknown';
    }
    if (v.price_range) return v.price_range.start <= maxPrice ? 'range_fit' : 'over';
    if (v.price_level != null) {
        const maxLevel = maxPrice < 15 ? 1 : maxPrice < 40 ? 2 : 3;
        return v.price_level <= maxLevel ? 'level_fit' : 'over';
    }
    return 'unknown';
}

function priceText(v: NearbyVenue): string {
    if (v.price_range) {
        const cur = v.price_range.currency;
        const end = v.price_range.end != null ? `–${v.price_range.end}` : '+';
        return `${cur} ${v.price_range.start}${end} typical`;
    }
    if (v.price_level != null) return '£'.repeat(Math.max(v.price_level, 1)) + ' (price tier only)';
    return 'price unknown';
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
    // Halal filter: a typed "halal" always applies; the stored preference applies
    // only to meat-led categories. Drinks/pastry categories (cafe, bakery,
    // dessert, ice cream, juice) are exempt — see inferSearchCategory. The
    // prefix is skipped when the word is already in the query.
    const queryHasHalal = /halal/i.test(rawQuery);
    const halalFilter = queryHasHalal || (group.halalOnly === true && !category.halalExempt);
    const query = halalFilter && !queryHasHalal ? `halal ${rawQuery}` : rawQuery;
    // The stored preference existed but this category was exempt — the model
    // gets told so its prose can stay halal-aware without a filtered search.
    const halalPrefExempted = group.halalOnly === true && !halalFilter;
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
    ): Promise<{ venues: NearbyVenue[] } | { error: true }> => {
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
            .filter((p) => p?.id && p?.displayName?.text && p?.location)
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
                    maps_uri: p.googleMapsUri ? String(p.googleMapsUri) : null,
                };
            })
            // Hard distance cut — locationBias is a bias, not a filter; a sparse
            // area can return venues far outside the circle. Cut at 2× whatever
            // radius THIS attempt used. Skipped for a destination search, where
            // every result is legitimately thousands of km away.
            .filter((v) => opts.radiusM == null || (v.distance_m ?? 0) <= opts.radiusM * 2);

        return { venues };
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
    let radiusUsedM = SEARCH_RADIUS_M;
    if (venues == null || venues.length === 0) {
        const relaxed = await runSearch({
            radiusM: destination ? null : RELAXED_RADIUS_M,
            includedType: null,
        });
        if (!('error' in relaxed) && (relaxed.venues.length > 0 || venues == null)) {
            venues = relaxed.venues;
            radiusUsedM = RELAXED_RADIUS_M;
        }
    }
    if (venues == null) {
        return {
            model_payload: { error: 'places_search_unavailable', note: 'Tell the user honestly that live nearby search is unavailable right now. Do NOT invent venues.' },
            places_data: null,
        };
    }

    // ── Destination currency conversion ──────────────────────────────────────
    // Order matters and is fixed: resolveNearbyBudget FIRST (per-head vs pot
    // logic is currency-agnostic), then convert that one per-person cap. Doing
    // it the other way round would divide a converted pot and drift on rounding.
    //
    // The destination's currency comes from Google's own venue prices where it
    // can — that's the currency the numbers we're filtering are actually in.
    // The static map is only a fallback for a response with no price data.
    let fx: NearbyFx | null = null;
    let fxUnavailable = false;
    if (destination && maxPrice != null) {
        const fromCurrency = typeof group.askerCurrencyCode === 'string' && group.askerCurrencyCode.trim().length === 3
            ? group.askerCurrencyCode.trim().toUpperCase()
            : null;
        const venueCurrency = venues.find((v) => v.price_range?.currency)?.price_range?.currency ?? null;
        const toCurrency = (venueCurrency ?? currencyForDestination(destination))?.toUpperCase() ?? null;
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

    const groups: Record<string, NearbyVenue[]> = { range_fit: [], level_fit: [], unknown: [], over: [] };
    for (const v of venues) groups[budgetGroup(v, filterCap)].push(v);
    // Destination results keep Google's own relevance order within each price
    // band; only a near-me search has a distance to sort on.
    const byDistance = (a: NearbyVenue, b: NearbyVenue) => (a.distance_m ?? 0) - (b.distance_m ?? 0);
    // When the user named a budget, lead with the cheaper price band and only
    // then by distance. Google's bands are coarse (~10 units wide), so this
    // surfaces a genuinely cheaper bracket first rather than burying it behind
    // a marginally nearer, pricier venue. With no budget, distance rules.
    const byPriceThenDistance = (a: NearbyVenue, b: NearbyVenue) => {
        const as = a.price_range?.start ?? Number.MAX_SAFE_INTEGER;
        const bs = b.price_range?.start ?? Number.MAX_SAFE_INTEGER;
        if (as !== bs) return as - bs;
        return (a.distance_m ?? 0) - (b.distance_m ?? 0);
    };
    const keepOrder = () => 0;
    const secondarySort = destination ? keepOrder : byDistance;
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
        ...demoteLowRated(groups.range_fit.sort(filterCap != null ? byPriceThenDistance : secondarySort)),
        ...demoteLowRated(groups.level_fit.sort(secondarySort)),
        ...demoteLowRated(groups.unknown.sort(secondarySort)),
    ].slice(0, MAX_VENUES);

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
                note: (maxPrice != null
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
        fetched_at: new Date().toISOString(),
    };

    return {
        model_payload: {
            venues: picked.map((v) => ({
                name: v.name,
                ...(v.distance_m != null ? { distance_m: v.distance_m } : {}),
                rating: v.rating,
                price: priceText(v),
            })),
            ...(budgetPayload ? { budget: budgetPayload } : {}),
            ...(destinationPayload ? { search_location: destinationPayload } : {}),
            note:
                'The app already shows these venues to the user as a card with exact prices. ' +
                'Your text_reply is short framing only (you may name at most one venue). ' +
                'Never state a price that is not listed here.'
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
                    ? ' The search was halal-filtered. These are venues Google lists as halal (menus/reviews/'
                        + 'business description), not certified by the app — if asked about certification, say to '
                        + 'check with the venue. Never present a venue as certified.'
                    : '')
                + (halalPrefExempted
                    ? ' The user prefers halal food, but this was a drinks/pastry search (cafe, bakery, dessert or'
                        + ' similar) so no halal filter was applied — the offering is typically fine by default.'
                        + ' If they ask about meat dishes at these venues, suggest checking with the venue.'
                    : ''),
        },
        places_data: placesData,
    };
}
