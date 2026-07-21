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
    max_price: number | null;
    radius_m: number;
    venues: NearbyVenue[];
    source: 'google_places';
    fetched_at: string;
}
