// lib/placesFormat.ts
//
// Pure formatting helpers for the Atlas Nearby PlacesCard (components/PlacesCard.tsx).
// Split out from the component so the money/distance rendering rules are unit-testable
// without mounting React Native. NEVER invents a number that isn't in the venue data —
// see lib/nearbyTypes.ts's NearbyVenue for the fields these read.

import { SUPPORTED_CURRENCIES, type CurrencyCode } from '../constants/Currencies';
import { formatIsolatedAmount } from './currencyBidi';
import { translateUiString } from './i18n/translationStore';
import type { NearbyVenue } from './nearbyTypes';

/** Persisted chat cards must not present yesterday's hours as live. */
export function venueOpeningStatus(
    venue: Pick<NearbyVenue, 'open_now' | 'next_open_at' | 'next_close_at'>,
    fetchedAt: string,
    now = Date.now(),
): { label: string; tone: 'open' | 'closed' | 'unknown' } {
    if (venue.open_now == null) return { label: 'Hours unavailable', tone: 'unknown' };
    const checked = Date.parse(fetchedAt);
    const transition = Date.parse((venue.open_now ? venue.next_close_at : venue.next_open_at) ?? '');
    if (!Number.isFinite(checked) || checked > now || now - checked >= 5 * 60 * 1000
        || (Number.isFinite(transition) && transition <= now)) {
        return { label: 'Check current hours', tone: 'unknown' };
    }
    if (venue.open_now && Number.isFinite(transition) && transition - now <= 30 * 60 * 1000) {
        return { label: 'Closing soon', tone: 'closed' };
    }
    return venue.open_now
        ? { label: 'Open now', tone: 'open' }
        : { label: 'Closed now', tone: 'closed' };
}

/**
 * "300 m" under 1000m, else "1.2 km" (one decimal place). null — a destination
 * search, where distance from the user is meaningless — renders as nothing, and
 * the card drops the row rather than showing an empty slot.
 */
export function formatDistance(meters: number | null | undefined): string {
    if (typeof meters !== 'number' || !Number.isFinite(meters) || meters < 0) return '';
    if (meters < 1000) return `${Math.round(meters)} m`;
    return `${(meters / 1000).toFixed(1)} km`;
}

/** Best-effort currency symbol for an arbitrary ISO 4217 code (falls back to the code itself). */
function symbolFor(currencyCode: string): string {
    const known = SUPPORTED_CURRENCIES[currencyCode as CurrencyCode];
    return known ? known.symbol : `${currencyCode} `;
}

/**
 * Google's 0..4 relative price-level scale rendered as repeated price-sign
 * glyphs (a relative "cheap vs pricey" signal, not a monetary amount). Always
 * at least one sign. The sign is the VIEWER's own currency symbol — a
 * level-only venue carries no currency of its own, and a hardcoded '£' read
 * as a stated pound price to every non-GBP account. Mirrored on the server
 * (gemini-proxy/nearby.ts::priceText) so model prose matches the card.
 */
export function priceLevelSigns(level: number, symbol: string = '£'): string {
    const count = Math.max(1, Math.round(level));
    return symbol.repeat(count);
}

/**
 * Renders a venue's price for the PlacesCard row. Reads ONLY
 * venue.price_range / venue.price_level — never invents a figure.
 *   - price_range with an end   → "£6–9 typical" (the venue's OWN currency)
 *   - price_range, end null     → "£6+ typical"
 *   - price_level only          → repeated price-sign glyphs (e.g. "$$"),
 *                                 using fallbackSymbol (the viewer's currency)
 *   - neither                   → i18n "Price unavailable"
 */
export function formatVenuePrice(
    venue: Pick<NearbyVenue, 'price_range' | 'price_level'>,
    fallbackSymbol: string = '£',
): string {
    const range = venue.price_range;
    if (range && typeof range.start === 'number') {
        const sym = symbolFor(range.currency);
        // Isolated: an Arabic symbol (AED, OMR) otherwise flips the range, and a
        // Dubai venue's real 50–100 reads as "100–50". See lib/currencyBidi.ts.
        const priceSegment = formatIsolatedAmount(sym, range.end != null
            ? `${range.start}–${range.end}`
            : `${range.start}+`);
        return fillTemplate('{price} typical', { '{price}': priceSegment });
    }
    if (typeof venue.price_level === 'number') {
        return priceLevelSigns(venue.price_level, fallbackSymbol);
    }
    return translateUiString('Price unavailable');
}

// Local template-fill helper — mirrors the pattern used by
// components/AffordabilityCard.tsx (fill()) and app/assistant/[id].tsx
// (fillTemplate()): translate the English template, then substitute values.
function fillTemplate(key: string, vars: Record<string, string>): string {
    return Object.entries(vars).reduce(
        (acc, [k, v]) => acc.split(k).join(v),
        translateUiString(key),
    );
}
