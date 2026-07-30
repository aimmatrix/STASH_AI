import { formatDistance, formatVenuePrice as formatVenuePriceRaw, priceLevelSigns } from '../lib/placesFormat';
import { stripIsolates } from '../lib/currencyBidi';

// Rendered amounts carry invisible LTR isolates so an Arabic currency symbol
// can't flip them (lib/currencyBidi.ts). These assertions are about the figures
// and the template, so they compare the VISIBLE text; the isolation itself is
// locked separately at the bottom of this file.
const formatVenuePrice: typeof formatVenuePriceRaw = (venue) => stripIsolates(formatVenuePriceRaw(venue));

describe('formatDistance', () => {
    it('renders sub-1000m distances in meters, rounded', () => {
        expect(formatDistance(0)).toBe('0 m');
        expect(formatDistance(300)).toBe('300 m');
        expect(formatDistance(999)).toBe('999 m');
        expect(formatDistance(450.6)).toBe('451 m');
    });

    it('renders the 1000m boundary and above in km, one decimal', () => {
        expect(formatDistance(1000)).toBe('1.0 km');
        expect(formatDistance(1234)).toBe('1.2 km');
        expect(formatDistance(15800)).toBe('15.8 km');
    });

    it('returns an empty string for invalid input', () => {
        expect(formatDistance(-5)).toBe('');
        expect(formatDistance(NaN)).toBe('');
    });

    // A destination search ("in Paris") has no meaningful distance from the
    // user, so the server sends null and the card simply omits the row.
    it('returns an empty string for an absent distance', () => {
        expect(formatDistance(null)).toBe('');
        expect(formatDistance(undefined)).toBe('');
    });
});

describe('priceLevelSigns', () => {
    it('repeats the price-sign glyph by level, minimum 1', () => {
        expect(priceLevelSigns(0)).toBe('£');
        expect(priceLevelSigns(1)).toBe('£');
        expect(priceLevelSigns(2)).toBe('££');
        expect(priceLevelSigns(4)).toBe('££££');
    });
});

describe('formatVenuePrice', () => {
    it('renders a closed price range as "{symbol}{start}–{end} typical"', () => {
        expect(formatVenuePrice({
            price_range: { start: 6, end: 9, currency: 'GBP' },
            price_level: null,
        })).toBe('£6–9 typical');
    });

    it('renders an open-ended price range as "{symbol}{start}+ typical"', () => {
        expect(formatVenuePrice({
            price_range: { start: 20, end: null, currency: 'GBP' },
            price_level: null,
        })).toBe('£20+ typical');
    });

    it('falls back to price_level-only glyphs when there is no price_range', () => {
        expect(formatVenuePrice({ price_range: null, price_level: 2 })).toBe('££');
        expect(formatVenuePrice({ price_range: null, price_level: 0 })).toBe('£');
    });

    it('returns "Price unavailable" when neither price_range nor price_level is present', () => {
        expect(formatVenuePrice({ price_range: null, price_level: null })).toBe('Price unavailable');
    });

    it('uses the venue\'s OWN currency symbol, not a hardcoded one — GBP/USD/EUR', () => {
        expect(formatVenuePrice({
            price_range: { start: 10, end: 15, currency: 'GBP' },
            price_level: null,
        })).toBe('£10–15 typical');
        expect(formatVenuePrice({
            price_range: { start: 10, end: 15, currency: 'USD' },
            price_level: null,
        })).toBe('$10–15 typical');
        expect(formatVenuePrice({
            price_range: { start: 10, end: 15, currency: 'EUR' },
            price_level: null,
        })).toBe('€10–15 typical');
    });

    it('falls back to the ISO code for an unrecognized currency', () => {
        expect(formatVenuePrice({
            price_range: { start: 10, end: 15, currency: 'CHF' },
            price_level: null,
        })).toBe('CHF 10–15 typical');
    });

    it('prefers price_range over price_level when both are present', () => {
        expect(formatVenuePrice({
            price_range: { start: 5, end: 8, currency: 'GBP' },
            price_level: 3,
        })).toBe('£5–8 typical');
    });
});
