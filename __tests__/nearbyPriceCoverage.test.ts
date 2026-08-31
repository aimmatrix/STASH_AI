/**
 * nearbyPriceCoverage.test.ts
 *
 * summarizePriceCoverage is the diagnostic tally behind the "[gemini-proxy]
 * nearby price coverage" log line and the question it exists to answer: how
 * often does the Atlas Nearby card have no real money figure to show?
 *
 * The buckets are only meaningful if they mean exactly what the card does, so
 * this suite locks the one rule that isn't obvious — a venue carrying BOTH a
 * price_range and a price_level counts as `range`, because that is the field
 * lib/placesFormat.ts::formatVenuePrice actually renders. Counting it as a
 * level would understate coverage and argue for a data source we don't need.
 */

import { summarizePriceCoverage } from '../supabase/functions/gemini-proxy/nearby';

const venue = (over: Record<string, unknown> = {}) => ({
    id: 'v', name: 'V', address: null, lat: 0, lng: 0, distance_m: null,
    rating: null, rating_count: null, price_level: null, price_range: null,
    open_now: null, maps_uri: null,
    ...over,
}) as any;

const RANGE = { start: 6, end: 9, currency: 'GBP' };

describe('summarizePriceCoverage', () => {
    it('counts an empty set without dividing by anything', () => {
        expect(summarizePriceCoverage([])).toEqual({
            total: 0, range: 0, level_only: 0, none: 0,
        });
    });

    it('splits the three buckets the card actually distinguishes', () => {
        const out = summarizePriceCoverage([
            venue({ price_range: RANGE }),
            venue({ price_level: 2 }),
            venue(),
        ]);
        expect(out).toEqual({ total: 3, range: 1, level_only: 1, none: 1 });
    });

    it('counts a venue with BOTH fields as range — that is what the card shows', () => {
        const out = summarizePriceCoverage([venue({ price_range: RANGE, price_level: 3 })]);
        expect(out).toEqual({ total: 1, range: 1, level_only: 0, none: 0 });
    });

    it('treats price_level 0 (free) as real data, not a missing value', () => {
        // 0 is falsy; a truthiness check here would misfile every free venue
        // into `none` and inflate the apparent gap.
        const out = summarizePriceCoverage([venue({ price_level: 0 })]);
        expect(out).toEqual({ total: 1, range: 0, level_only: 1, none: 0 });
    });

    it('always accounts for every venue exactly once', () => {
        const venues = [
            venue({ price_range: RANGE }), venue({ price_level: 1 }), venue(),
            venue({ price_range: RANGE, price_level: 4 }), venue({ price_level: 0 }),
        ];
        const { total, range, level_only, none } = summarizePriceCoverage(venues);
        expect(total).toBe(venues.length);
        expect(range + level_only + none).toBe(total);
    });
});
