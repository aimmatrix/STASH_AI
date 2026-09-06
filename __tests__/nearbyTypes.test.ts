/**
 * nearbyTypes.test.ts
 *
 * normalizeNearbyPlacesData is the single choke point between the wire (or a
 * goal_chat_messages.places_data jsonb row) and PlacesCard, which renders
 * exclusively from its output. Two things it must never do:
 *
 *  1. Drop venues a NEW server legitimately sent — a destination search omits
 *     distance_m, and requiring it silently emptied every "in Paris" card.
 *  2. Change behaviour for an OLD server (v80) that knows nothing about
 *     destination_label / fx / fx_unavailable. Those must normalise to
 *     null/null/false, which is exactly the shape the card already handled.
 */

import { normalizeNearbyPlacesData } from '../lib/nearbyTypes';

const VENUE = {
    id: 'v1',
    name: 'Sushi Bar',
    address: '1 Rue de Test',
    lat: 48.85,
    lng: 2.35,
    distance_m: 300,
    rating: 4.5,
    rating_count: 210,
    price_level: 2,
    price_range: { start: 15, end: 25, currency: 'EUR' },
    maps_uri: 'https://maps.google.com/?cid=1',
};

/** Exactly what a pre-destination server (v80) puts on the wire. */
const OLD_SERVER_PAYLOAD = {
    query: 'sushi',
    max_price: 20,
    party_size: null,
    total_budget: null,
    budget_currency_symbol: null,
    radius_m: 3000,
    venues: [VENUE],
    source: 'google_places',
    fetched_at: '2026-07-30T12:00:00.000Z',
};

describe('normalizeNearbyPlacesData — old-server compatibility', () => {
    it('normalises a v80 payload to the ordinary nearby shape', () => {
        const out = normalizeNearbyPlacesData(OLD_SERVER_PAYLOAD);
        expect(out).not.toBeNull();
        expect(out!.destination_label).toBeNull();
        expect(out!.fx).toBeNull();
        expect(out!.fx_unavailable).toBe(false);
        // Everything the card already read is untouched.
        expect(out!.max_price).toBe(20);
        expect(out!.radius_m).toBe(3000);
        expect(out!.venues[0].distance_m).toBe(300);
    });
});

describe('normalizeNearbyPlacesData — destination searches', () => {
    it('keeps venues that carry no distance_m', () => {
        const { distance_m: _drop, ...noDistance } = VENUE;
        const out = normalizeNearbyPlacesData({
            ...OLD_SERVER_PAYLOAD,
            radius_m: 0,
            destination_label: 'Paris, France',
            venues: [noDistance],
        });
        expect(out).not.toBeNull();
        expect(out!.venues).toHaveLength(1);
        expect(out!.venues[0].distance_m).toBeNull();
        expect(out!.destination_label).toBe('Paris, France');
    });

    it('nulls a non-numeric distance rather than passing it to the formatter', () => {
        const out = normalizeNearbyPlacesData({
            ...OLD_SERVER_PAYLOAD,
            venues: [{ ...VENUE, distance_m: 'far' }],
        });
        expect(out!.venues[0].distance_m).toBeNull();
    });

    it('still requires coordinates and an identity — a half-venue is dropped', () => {
        expect(normalizeNearbyPlacesData({
            ...OLD_SERVER_PAYLOAD,
            venues: [{ id: 'v1', name: 'Nowhere' }],
        })).toBeNull();
    });
});

describe('normalizeNearbyPlacesData — fx block', () => {
    const fx = {
        from_currency: 'GBP', to_currency: 'EUR', rate: 1.17,
        original_amount: 20, converted_amount: 23,
    };

    it('passes a well-formed fx block through verbatim', () => {
        const out = normalizeNearbyPlacesData({ ...OLD_SERVER_PAYLOAD, fx, destination_label: 'Paris' });
        expect(out!.fx).toEqual(fx);
    });

    it('uppercases currency codes so the card looks them up consistently', () => {
        const out = normalizeNearbyPlacesData({
            ...OLD_SERVER_PAYLOAD,
            fx: { ...fx, from_currency: 'gbp', to_currency: 'eur' },
        });
        expect(out!.fx).toMatchObject({ from_currency: 'GBP', to_currency: 'EUR' });
    });

    // "£20 ≈ €NaN" is worse than no conversion line, so a partial block is
    // dropped whole rather than rendered with a hole in it.
    it('drops a partial or nonsensical fx block entirely', () => {
        const cases = [
            { ...fx, rate: 0 },
            { ...fx, converted_amount: null },
            { ...fx, original_amount: -5 },
            { ...fx, to_currency: 'GBP' }, // same currency both sides
            { ...fx, from_currency: 'POUNDS' },
            'not-an-object',
            null,
        ];
        for (const bad of cases) {
            expect(normalizeNearbyPlacesData({ ...OLD_SERVER_PAYLOAD, fx: bad })!.fx).toBeNull();
        }
    });

    it('reads fx_unavailable strictly — only a real true flags it', () => {
        expect(normalizeNearbyPlacesData({ ...OLD_SERVER_PAYLOAD, fx_unavailable: true })!.fx_unavailable).toBe(true);
        expect(normalizeNearbyPlacesData({ ...OLD_SERVER_PAYLOAD, fx_unavailable: 'yes' })!.fx_unavailable).toBe(false);
    });

    it('ignores a blank destination label', () => {
        expect(normalizeNearbyPlacesData({ ...OLD_SERVER_PAYLOAD, destination_label: '   ' })!.destination_label).toBeNull();
    });
});

describe('normalizeNearbyPlacesData — halal_filter', () => {
    it('reads a real true through', () => {
        expect(normalizeNearbyPlacesData({ ...OLD_SERVER_PAYLOAD, halal_filter: true })!.halal_filter).toBe(true);
    });

    it('defaults to false when absent', () => {
        expect(normalizeNearbyPlacesData(OLD_SERVER_PAYLOAD)!.halal_filter).toBe(false);
    });

    it('reads halal_filter strictly — only a real true flags it', () => {
        expect(normalizeNearbyPlacesData({ ...OLD_SERVER_PAYLOAD, halal_filter: 'yes' })!.halal_filter).toBe(false);
        expect(normalizeNearbyPlacesData({ ...OLD_SERVER_PAYLOAD, halal_filter: 1 })!.halal_filter).toBe(false);
    });
});

it('preserves valid opening transitions and never invents a timestamp for old cards', () => {
    const result = normalizeNearbyPlacesData({
        ...OLD_SERVER_PAYLOAD, fetched_at: undefined,
        venues: [{ ...VENUE, open_now: true, next_close_at: '2026-09-06T12:00:00Z', next_open_at: 'invalid' }],
    });
    expect(result?.fetched_at).toBe('');
    expect(result?.venues[0]).toMatchObject({ open_now: true, next_close_at: '2026-09-06T12:00:00Z', next_open_at: null });
});
