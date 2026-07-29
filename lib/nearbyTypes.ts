// lib/nearbyTypes.ts
//
// Shapes for the Atlas Nearby feature's places_data payload. Mirrors the
// gemini-proxy edge function's NearbyPlacesData contract exactly — the
// PlacesCard renders EXCLUSIVELY from these fields, never from the model's
// free-text reply, so client and server must stay in lockstep.

export interface NearbyVenue {
    id: string;
    name: string;
    address: string | null;
    lat: number;
    lng: number;
    distance_m: number;
    rating: number | null;
    rating_count: number | null;
    /** 0..4 (Google's PRICE_LEVEL scale) or null when unknown. */
    price_level: number | null;
    /** Accurate Google price range for the venue, in the venue's OWN currency. */
    price_range: { start: number; end: number | null; currency: string } | null;
    maps_uri: string | null;
}

export interface NearbyPlacesData {
    query: string;
    /**
     * PER-PERSON spend cap the venue list was filtered against. In a group
     * search that named one pot, this is the server's split of it — not a
     * figure anyone typed.
     */
    max_price: number | null;
    /**
     * People the budget covers. null for a solo Atlas search; a number when a
     * group chat asked (the chat's member count unless a smaller party was named).
     */
    party_size: number | null;
    /** The whole-party pot, when the group stated one instead of a per-head figure. */
    total_budget: number | null;
    /**
     * Currency the budget figures are in — the asking member's own symbol,
     * frozen at search time so every other member of a group chat reads back
     * the same figures that were typed. null for solo Atlas.
     */
    budget_currency_symbol: string | null;
    radius_m: number;
    venues: NearbyVenue[];
    source: 'google_places';
    fetched_at: string;
}

/**
 * Validates + narrows a raw `places_data` blob into a real NearbyPlacesData,
 * or null if it's missing or malformed. Defensive by design — the payload
 * arrives either off the wire (gemini-proxy response) or out of a jsonb
 * column (a persisted group-chat message), and PlacesCard renders exclusively
 * from this shape, so a malformed venue must never reach it.
 */
export function normalizeNearbyPlacesData(raw: any): NearbyPlacesData | null {
    if (!raw || typeof raw !== 'object') return null;
    if (!Array.isArray(raw.venues)) return null;

    const venues: NearbyVenue[] = raw.venues
        .filter((v: any) => v && typeof v.id === 'string' && typeof v.name === 'string'
            && typeof v.lat === 'number' && typeof v.lng === 'number' && typeof v.distance_m === 'number')
        .map((v: any) => ({
            id: v.id,
            name: v.name,
            address: typeof v.address === 'string' ? v.address : null,
            lat: v.lat,
            lng: v.lng,
            distance_m: v.distance_m,
            rating: typeof v.rating === 'number' ? v.rating : null,
            rating_count: typeof v.rating_count === 'number' ? v.rating_count : null,
            price_level: typeof v.price_level === 'number' ? v.price_level : null,
            // A range without a real currency code can't be rendered honestly
            // ("? 6–9") — drop to null so the card shows the price-level/unknown
            // fallback instead.
            price_range: (v.price_range && typeof v.price_range === 'object'
                && typeof v.price_range.start === 'number'
                && typeof v.price_range.currency === 'string' && v.price_range.currency.length > 0)
                ? {
                    start: v.price_range.start,
                    end: typeof v.price_range.end === 'number' ? v.price_range.end : null,
                    currency: v.price_range.currency,
                }
                : null,
            // https-only as defense-in-depth — this is the single choke point
            // before Linking.openURL in PlacesCard.
            maps_uri: typeof v.maps_uri === 'string' && v.maps_uri.startsWith('https://') ? v.maps_uri : null,
        }));

    if (venues.length === 0) return null;

    // party_size only ever comes from a group search; a stray non-integer or
    // <1 value is dropped rather than rendered as "for 0 people".
    const partySizeRaw = typeof raw.party_size === 'number' && Number.isFinite(raw.party_size)
        ? Math.round(raw.party_size)
        : null;

    return {
        query: typeof raw.query === 'string' ? raw.query : '',
        max_price: typeof raw.max_price === 'number' ? raw.max_price : null,
        party_size: partySizeRaw != null && partySizeRaw >= 1 ? partySizeRaw : null,
        total_budget: typeof raw.total_budget === 'number' && raw.total_budget > 0 ? raw.total_budget : null,
        budget_currency_symbol: typeof raw.budget_currency_symbol === 'string' && raw.budget_currency_symbol.trim()
            ? raw.budget_currency_symbol.trim().slice(0, 3)
            : null,
        radius_m: typeof raw.radius_m === 'number' ? raw.radius_m : 0,
        venues,
        source: 'google_places',
        fetched_at: typeof raw.fetched_at === 'string' ? raw.fetched_at : new Date().toISOString(),
    };
}
