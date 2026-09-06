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
    /**
     * Metres from the user. null for a DESTINATION search ("in Paris") — the
     * distance from wherever the asker is standing is meaningless there, so the
     * server omits it rather than reporting a 9,000km hop.
     */
    distance_m: number | null;
    rating: number | null;
    rating_count: number | null;
    /** 0..4 (Google's PRICE_LEVEL scale) or null when unknown. */
    price_level: number | null;
    /** Accurate Google price range for the venue, in the venue's OWN currency. */
    price_range: { start: number; end: number | null; currency: string } | null;
    /**
     * Google's currentOpeningHours.openNow — true/false when Google knows, null
     * when it doesn't (or on a pre-open-now server). Drives the card's
     * "Open now"/"Closed" meta chip.
     */
    open_now: boolean | null;
    next_open_at?: string | null;
    next_close_at?: string | null;
    maps_uri: string | null;
}

/**
 * Destination currency conversion, resolved ONCE on the server and echoed here
 * verbatim — the card renders these figures and never recomputes a rate.
 * `converted_amount` is also the cap the venues were actually filtered by, so
 * the card can never quote a number its own list wasn't chosen against.
 * See lib/nearbyFx.ts for the shared derivation contract.
 */
export interface NearbyFx {
    from_currency: string;
    to_currency: string;
    rate: number;
    original_amount: number;
    converted_amount: number;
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
    /**
     * The place the search was aimed at when it WASN'T "near me" — "Paris,
     * France", "Japan". null for an ordinary nearby search, which is the only
     * shape a pre-destination server can produce.
     */
    destination_label: string | null;
    /** Budget conversion for a destination search; null when none happened. */
    fx: NearbyFx | null;
    /**
     * true only when a conversion was NEEDED (foreign destination + a stated
     * budget) and the rate lookup failed, so the card can be honest that the
     * figures are unconverted. Distinct from `fx == null`, which also covers the
     * destination simply sharing the asker's currency.
     */
    fx_unavailable: boolean;
    /**
     * true when the venue search was halal-constrained (the asker's stored
     * halal-only preference, or a typed "halal" in the query). Drives the
     * PlacesCard Halal search chip. This is a query constraint, not verified
     * venue status or certification. Absent on a pre-halal server → false.
     */
    halal_filter: boolean;
    venues: NearbyVenue[];
    source: 'google_places';
    fetched_at: string;
}

/**
 * Narrows a raw `fx` blob, or null if it's missing/malformed. A partial fx block
 * is dropped whole rather than rendered with a hole in it — "£20 ≈ €NaN" is
 * worse than no conversion line at all.
 */
function normalizeNearbyFx(raw: any): NearbyFx | null {
    if (!raw || typeof raw !== 'object') return null;
    const code = (v: unknown): string | null =>
        typeof v === 'string' && v.trim().length === 3 ? v.trim().toUpperCase() : null;
    const positive = (v: unknown): number | null =>
        typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;

    const from = code(raw.from_currency);
    const to = code(raw.to_currency);
    const rate = positive(raw.rate);
    const original = positive(raw.original_amount);
    const converted = positive(raw.converted_amount);
    if (!from || !to || from === to || rate == null || original == null || converted == null) return null;

    return {
        from_currency: from,
        to_currency: to,
        rate,
        original_amount: original,
        converted_amount: converted,
    };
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
        // distance_m is deliberately NOT required: a destination search ("in
        // Paris") has no meaningful distance-from-user, so the server omits it.
        // Requiring it here silently emptied every destination card.
        .filter((v: any) => v && typeof v.id === 'string' && typeof v.name === 'string'
            && typeof v.lat === 'number' && typeof v.lng === 'number')
        .map((v: any) => ({
            id: v.id,
            name: v.name,
            address: typeof v.address === 'string' ? v.address : null,
            lat: v.lat,
            lng: v.lng,
            distance_m: typeof v.distance_m === 'number' && Number.isFinite(v.distance_m) ? v.distance_m : null,
            rating: typeof v.rating === 'number' ? v.rating : null,
            rating_count: typeof v.rating_count === 'number' ? v.rating_count : null,
            price_level: typeof v.price_level === 'number' ? v.price_level : null,
            // Missing hours stay unknown; never infer open from absence.
            open_now: typeof v.open_now === 'boolean' ? v.open_now : null,
            next_open_at: typeof v.next_open_at === 'string' && Number.isFinite(Date.parse(v.next_open_at)) ? v.next_open_at : null,
            next_close_at: typeof v.next_close_at === 'string' && Number.isFinite(Date.parse(v.next_close_at)) ? v.next_close_at : null,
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
        // All three destination/fx fields are absent on a pre-destination server
        // (v80 and older). They normalize to null/false, which is exactly the
        // "ordinary nearby search" shape the card already rendered.
        destination_label: typeof raw.destination_label === 'string' && raw.destination_label.trim()
            ? raw.destination_label.trim().slice(0, 80)
            : null,
        fx: normalizeNearbyFx(raw.fx),
        fx_unavailable: raw.fx_unavailable === true,
        halal_filter: raw.halal_filter === true,
        venues,
        source: 'google_places',
        fetched_at: typeof raw.fetched_at === 'string' ? raw.fetched_at : '',
    };
}
