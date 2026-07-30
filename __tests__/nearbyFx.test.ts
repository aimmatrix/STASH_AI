/**
 * nearbyFx.test.ts
 *
 * A destination Nearby search ("sushi for £20 each in Paris") converts the
 * asker's per-person cap into the destination's currency BEFORE it filters
 * venues — otherwise £20 gets compared against euro prices.
 *
 * The live derivation runs in a Deno edge function
 * (supabase/functions/gemini-proxy/nearbyFx.ts), which jest can't import.
 * lib/nearbyFx.ts is a logical PORT of its pure helpers; this suite locks the
 * contract BOTH copies must satisfy. If an assertion here changes, the Deno
 * original must change identically — same arrangement as
 * groupNearbyBudget.test.ts and splitMathServerParity.test.ts.
 *
 * Only the pure helpers are mirrored. fetchNearbyFxRate (Frankfurter) is
 * server-only by design and is exercised via its fail-soft contract here: a
 * null rate must produce fx: null, never a half-built block.
 */

import {
    buildNearbyFx,
    currencyForDestination,
    describeNearbyFx as describeNearbyFxRaw,
    nearbyFxUnavailableNote,
    roundConvertedAmount,
} from '../lib/nearbyFx';
import { resolveGroupNearbyBudget } from '../lib/groupNearbyBudget';
import { stripIsolates } from '../lib/currencyBidi';

// The conversion line's two amounts carry invisible LTR isolates so an Arabic
// destination symbol can't render the line inside out (lib/currencyBidi.ts).
// These assertions are about the figures, so they read the VISIBLE text.
const describeNearbyFx: typeof describeNearbyFxRaw = (data, fallbackSymbol) => {
    const out = describeNearbyFxRaw(data, fallbackSymbol);
    return out == null ? out : stripIsolates(out);
};

jest.mock('../lib/i18n/translationStore', () => ({
    // Identity translation — these assertions are about the maths and the
    // template shape, not the localised wording.
    translateUiString: (s: string) => s,
}));

describe('roundConvertedAmount', () => {
    it('rounds to whole units from 10 up', () => {
        expect(roundConvertedAmount(23.4)).toBe(23);
        expect(roundConvertedAmount(23.6)).toBe(24);
        expect(roundConvertedAmount(10.2)).toBe(10);
        expect(roundConvertedAmount(2941.7)).toBe(2942);
    });

    it('keeps one decimal below 10, where whole units would be a big relative jump', () => {
        expect(roundConvertedAmount(8.44)).toBe(8.4);
        expect(roundConvertedAmount(8.46)).toBe(8.5);
        expect(roundConvertedAmount(0.94)).toBe(0.9);
    });

    it('collapses garbage to 0 rather than propagating NaN into a budget', () => {
        expect(roundConvertedAmount(0)).toBe(0);
        expect(roundConvertedAmount(-5)).toBe(0);
        expect(roundConvertedAmount(NaN)).toBe(0);
        expect(roundConvertedAmount(Infinity)).toBe(0);
    });
});

describe('currencyForDestination', () => {
    it('resolves countries and cities', () => {
        expect(currencyForDestination('Japan')).toBe('JPY');
        expect(currencyForDestination('Paris, France')).toBe('EUR');
        expect(currencyForDestination('Tokyo')).toBe('JPY');
        expect(currencyForDestination('London')).toBe('GBP');
    });

    it('prefers the more specific entry when a country would otherwise shadow it', () => {
        expect(currencyForDestination('Hong Kong')).toBe('HKD');
        expect(currencyForDestination('New Zealand')).toBe('NZD');
    });

    it('matches on word boundaries, so a substring cannot hijack the lookup', () => {
        // "uk" inside Fukuoka, "usa" inside a longer token.
        expect(currencyForDestination('Fukuoka')).toBeNull();
        expect(currencyForDestination('Ousaka')).toBeNull();
    });

    it('returns null for anything unknown rather than guessing a currency', () => {
        expect(currencyForDestination('Narnia')).toBeNull();
        expect(currencyForDestination('')).toBeNull();
        expect(currencyForDestination(null)).toBeNull();
    });
});

describe('buildNearbyFx', () => {
    it('builds the echoed block with the rounded converted cap', () => {
        expect(buildNearbyFx({
            fromCurrency: 'GBP', toCurrency: 'EUR', rate: 1.17, originalAmount: 20,
        })).toEqual({
            from_currency: 'GBP',
            to_currency: 'EUR',
            rate: 1.17,
            original_amount: 20,
            converted_amount: 23,
        });
    });

    it('normalises currency casing', () => {
        expect(buildNearbyFx({
            fromCurrency: ' gbp ', toCurrency: 'jpy', rate: 190, originalAmount: 20,
        })?.to_currency).toBe('JPY');
    });

    it('returns null when the destination shares the asker currency — nothing to convert', () => {
        expect(buildNearbyFx({
            fromCurrency: 'GBP', toCurrency: 'GBP', rate: 1, originalAmount: 20,
        })).toBeNull();
    });

    // Fail-soft: a failed Frankfurter call hands back null, and the search still
    // runs unconverted. It must never yield a block with a missing rate in it.
    it('returns null when the rate is missing or unusable', () => {
        const base = { fromCurrency: 'GBP', toCurrency: 'EUR', originalAmount: 20 };
        expect(buildNearbyFx({ ...base, rate: null })).toBeNull();
        expect(buildNearbyFx({ ...base, rate: 0 })).toBeNull();
        expect(buildNearbyFx({ ...base, rate: -1 })).toBeNull();
        expect(buildNearbyFx({ ...base, rate: NaN })).toBeNull();
    });

    it('returns null without a budget to convert, or with a malformed code', () => {
        expect(buildNearbyFx({ fromCurrency: 'GBP', toCurrency: 'EUR', rate: 1.17, originalAmount: null })).toBeNull();
        expect(buildNearbyFx({ fromCurrency: 'POUNDS', toCurrency: 'EUR', rate: 1.17, originalAmount: 20 })).toBeNull();
        expect(buildNearbyFx({ fromCurrency: null, toCurrency: 'EUR', rate: 1.17, originalAmount: 20 })).toBeNull();
    });
});

// The order is fixed and load-bearing: split the pot into a per-head figure
// FIRST (that logic is currency-agnostic), then convert that one number. Doing
// it the other way round converts the pot and re-divides, drifting on rounding.
describe('per-head-then-convert order', () => {
    it('splits a 3-person pot before converting it', () => {
        const budget = resolveGroupNearbyBudget({ total_budget: 60, party_size: 3 });
        expect(budget.maxPrice).toBe(20);

        const fx = buildNearbyFx({
            fromCurrency: 'GBP', toCurrency: 'EUR', rate: 1.17, originalAmount: budget.maxPrice,
        });
        expect(fx).toMatchObject({ original_amount: 20, converted_amount: 23 });
    });

    it('converts a stated per-head figure as-is, pot ignored', () => {
        const budget = resolveGroupNearbyBudget({ max_price: 15, total_budget: 90, party_size: 3 });
        expect(budget.maxPrice).toBe(15);
        expect(budget.totalBudget).toBeNull();

        const fx = buildNearbyFx({
            fromCurrency: 'GBP', toCurrency: 'JPY', rate: 190.5, originalAmount: budget.maxPrice,
        });
        expect(fx?.converted_amount).toBe(2858);
    });

    it('does not convert when no budget was stated', () => {
        const budget = resolveGroupNearbyBudget({ party_size: 4 });
        expect(budget.maxPrice).toBeNull();
        expect(buildNearbyFx({
            fromCurrency: 'GBP', toCurrency: 'EUR', rate: 1.17, originalAmount: budget.maxPrice,
        })).toBeNull();
    });
});

describe('describeNearbyFx', () => {
    const fx = {
        from_currency: 'GBP', to_currency: 'EUR', rate: 1.17,
        original_amount: 20, converted_amount: 23,
    };

    it('renders the conversion with the destination', () => {
        expect(describeNearbyFx({ fx, destination_label: 'Paris, France' }, '£'))
            .toBe('£20 ≈ €23 · Paris, France');
    });

    it('renders the conversion alone when the server sent no destination label', () => {
        expect(describeNearbyFx({ fx, destination_label: null }, '£')).toBe('£20 ≈ €23');
    });

    it('falls back to the destination alone when no conversion happened', () => {
        expect(describeNearbyFx({ fx: null, destination_label: 'Manchester' }, '£')).toBe('Manchester');
    });

    // An ordinary near-me card — and every card a pre-destination server
    // produced — must render exactly as it did before this feature existed.
    it('renders nothing for an ordinary nearby search', () => {
        expect(describeNearbyFx({ fx: null, destination_label: null }, '£')).toBeNull();
    });

    it('trims trailing zeros on a fractional split', () => {
        expect(describeNearbyFx({
            fx: { ...fx, original_amount: 16.67, converted_amount: 19.5 },
            destination_label: null,
        }, '£')).toBe('£16.67 ≈ €19.5');
    });
});

describe('nearbyFxUnavailableNote', () => {
    // fx_unavailable is an explicit server flag, NOT "fx is null" — fx is also
    // null when the destination simply shares the asker's currency, and that
    // case needs no apology.
    it('speaks only when the server says a needed conversion failed', () => {
        expect(nearbyFxUnavailableNote({ fx_unavailable: true }))
            .toBe('Live exchange rate unavailable — budget shown as you typed it.');
    });

    it('stays quiet otherwise', () => {
        expect(nearbyFxUnavailableNote({ fx_unavailable: false })).toBeNull();
    });
});
