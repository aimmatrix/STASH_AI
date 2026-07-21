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

export interface NearbyVenue {
    id: string;
    name: string;
    address: string | null;
    lat: number;
    lng: number;
    distance_m: number;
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
    max_price: number | null;
    radius_m: number;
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
                    'Do not include location words — the search is already anchored to the user.',
            },
            max_price: {
                type: 'NUMBER',
                description:
                    'Per-person budget in the user\'s local currency if they stated one (e.g. 10 for "under £10").',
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
const MAX_VENUES = 5;
const FETCH_TIMEOUT_MS = 6000;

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
): Promise<NearbySearchResult> {
    const query = typeof args.query === 'string' && args.query.trim() ? args.query.trim().slice(0, 80) : 'food';
    const maxPriceRaw = typeof args.max_price === 'number' && Number.isFinite(args.max_price) ? args.max_price : null;
    const maxPrice = maxPriceRaw != null && maxPriceRaw > 0 ? maxPriceRaw : null;
    const openNow = args.open_now === true;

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
                textQuery: query,
                includedType: 'restaurant',
                strictTypeFiltering: false,
                ...(openNow ? { openNow: true } : {}),
                pageSize: 15,
                locationBias: {
                    circle: {
                        center: { latitude: lat, longitude: lng },
                        radius: SEARCH_RADIUS_M,
                    },
                },
            }),
        });
    } catch (e) {
        console.error('[gemini-proxy] nearby places fetch failed', {
            message: e instanceof Error ? e.message : String(e),
        });
        return {
            model_payload: { error: 'places_search_unavailable', note: 'Tell the user honestly that live nearby search is unavailable right now. Do NOT invent venues.' },
            places_data: null,
        };
    } finally {
        clearTimeout(timer);
    }

    if (!resp.ok) {
        const bodyText = (await resp.text().catch(() => '')).slice(0, 300);
        console.error('[gemini-proxy] nearby places HTTP error', { status: resp.status, bodyText });
        return {
            model_payload: { error: 'places_search_unavailable', note: 'Tell the user honestly that live nearby search is unavailable right now. Do NOT invent venues.' },
            places_data: null,
        };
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
                distance_m: haversineMeters(lat, lng, Number(p.location.latitude), Number(p.location.longitude)),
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
        // Hard distance cut — locationBias is a bias, not a filter; a sparse area
        // can return venues far outside the circle.
        .filter((v) => v.distance_m <= SEARCH_RADIUS_M * 2);

    const groups: Record<string, NearbyVenue[]> = { range_fit: [], level_fit: [], unknown: [], over: [] };
    for (const v of venues) groups[budgetGroup(v, maxPrice)].push(v);
    const byDistance = (a: NearbyVenue, b: NearbyVenue) => a.distance_m - b.distance_m;
    // When the user named a budget, lead with the cheaper price band and only
    // then by distance. Google's bands are coarse (~10 units wide), so this
    // surfaces a genuinely cheaper bracket first rather than burying it behind
    // a marginally nearer, pricier venue. With no budget, distance rules.
    const byPriceThenDistance = (a: NearbyVenue, b: NearbyVenue) => {
        const as = a.price_range?.start ?? Number.MAX_SAFE_INTEGER;
        const bs = b.price_range?.start ?? Number.MAX_SAFE_INTEGER;
        if (as !== bs) return as - bs;
        return a.distance_m - b.distance_m;
    };
    const picked = [
        ...groups.range_fit.sort(maxPrice != null ? byPriceThenDistance : byDistance),
        ...groups.level_fit.sort(byDistance),
        ...groups.unknown.sort(byDistance),
    ].slice(0, MAX_VENUES);

    if (picked.length === 0) {
        return {
            model_payload: {
                venues: [],
                note: maxPrice != null
                    ? `No venues matched "${query}" within the budget nearby. Say so honestly; you may suggest raising the budget. Do NOT invent venues.`
                    : `No venues matched "${query}" nearby. Say so honestly. Do NOT invent venues.`,
            },
            places_data: null,
        };
    }

    const placesData: NearbyPlacesData = {
        query,
        max_price: maxPrice,
        radius_m: SEARCH_RADIUS_M,
        venues: picked,
        source: 'google_places',
        fetched_at: new Date().toISOString(),
    };

    return {
        model_payload: {
            venues: picked.map((v) => ({
                name: v.name,
                distance_m: v.distance_m,
                rating: v.rating,
                price: priceText(v),
            })),
            note:
                'The app already shows these venues to the user as a card with exact prices. ' +
                'Your text_reply is short framing only (you may name at most one venue). ' +
                'Never state a price that is not listed here.',
        },
        places_data: placesData,
    };
}
