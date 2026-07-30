/**
 * currencyBidi.test.ts
 *
 * Arabic currency symbols vs the Unicode bidirectional algorithm.
 *
 * Not theoretical — caught on a live Dubai Nearby card. The server sent
 * perfectly correct data ({ start: 50, end: 100, currency: 'AED' }, and £25 →
 * 122 AED) and the card rendered "typical 100–50" and "122د.إ ≈ £25 · Dubai".
 * A right price range read backwards; a right conversion read inside out.
 *
 * TWO distinct failures, and the first fix only cured one of them:
 *   - the token reordering against its neighbours  → needs LRI…PDI isolation
 *   - the digits reordering INSIDE the token       → needs an LRM after the
 *     symbol, because bidi rule W2 turns European digits into Arabic-numbers
 *     after an Arabic letter, and those lay out right-to-left
 * A single amount ("122") hides the second one entirely; only a RANGE shows it.
 * That is why the range assertions below matter most.
 *
 * The marks are invisible, so string assertions elsewhere can't catch a
 * regression — this file asserts on the CODE POINTS.
 */

import { formatIsolatedAmount, stripIsolates } from '../lib/currencyBidi';
import { formatVenuePrice } from '../lib/placesFormat';
import { describeNearbyFx } from '../lib/nearbyFx';
import { describeGroupBudget } from '../lib/groupNearbyBudget';

jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
}));

const LRI = '⁦';
const PDI = '⁩';
const LRM = '‎';
const AED = 'د.إ';

/** Every isolate opened must be closed, or the isolation leaks into the screen around it. */
function isBalanced(s: string): boolean {
    let depth = 0;
    for (const ch of s) {
        if (ch === LRI) depth++;
        if (ch === PDI) depth--;
        if (depth < 0) return false;
    }
    return depth === 0;
}

/** The digits must never be left directly preceded by the Arabic symbol — that's the W2 trap. */
function digitsAreShieldedFromRtl(s: string, symbol: string): boolean {
    const at = s.indexOf(symbol);
    if (at === -1) return true;
    return s[at + symbol.length] === LRM;
}

describe('formatIsolatedAmount', () => {
    it('isolates the token AND breaks the symbol away from the digits', () => {
        expect(formatIsolatedAmount(AED, '50–100')).toBe(`${LRI}${AED}${LRM}50–100${PDI}`);
    });

    it('treats an LTR symbol identically — uniform, so a new RTL symbol needs no second fix', () => {
        expect(formatIsolatedAmount('£', '25')).toBe(`${LRI}£${LRM}25${PDI}`);
    });

    it('adds no VISIBLE characters', () => {
        expect(stripIsolates(formatIsolatedAmount(AED, '50–100'))).toBe(`${AED}50–100`);
        expect(stripIsolates(formatIsolatedAmount('€', '10–20'))).toBe('€10–20');
    });

    it('returns nothing for an empty amount rather than a stray symbol in isolates', () => {
        expect(formatIsolatedAmount('£', '')).toBe('');
    });

    it('still isolates when there is no symbol at all', () => {
        expect(formatIsolatedAmount('', '25')).toBe(`${LRI}25${PDI}`);
    });
});

describe('the Dubai card that exposed this', () => {
    it('renders a 50–100 AED range so it cannot display as 100–50', () => {
        const out = formatVenuePrice({
            price_range: { start: 50, end: 100, currency: 'AED' },
            price_level: null,
        });

        expect(out).toContain(`${LRI}${AED}${LRM}50–100${PDI}`);
        expect(digitsAreShieldedFromRtl(out, AED)).toBe(true);
        expect(isBalanced(out)).toBe(true);
        expect(stripIsolates(out)).toBe(`${AED}50–100 typical`);
    });

    it('renders an open-ended AED range the same way', () => {
        const out = formatVenuePrice({
            price_range: { start: 200, end: null, currency: 'AED' },
            price_level: null,
        });

        expect(digitsAreShieldedFromRtl(out, AED)).toBe(true);
        expect(stripIsolates(out)).toBe(`${AED}200+ typical`);
    });

    it('keeps the conversion line the right way round', () => {
        const out = describeNearbyFx({
            fx: {
                from_currency: 'GBP',
                to_currency: 'AED',
                rate: 4.891945,
                original_amount: 25,
                converted_amount: 122,
            },
            destination_label: 'Dubai, UAE',
        }, '£');

        // The asker's own figure first, the destination last.
        expect(out).toBe(`${LRI}£${LRM}25${PDI} ≈ ${LRI}${AED}${LRM}122${PDI} · Dubai, UAE`);
        expect(isBalanced(out!)).toBe(true);
        expect(stripIsolates(out!)).toBe(`£25 ≈ ${AED}122 · Dubai, UAE`);
    });

    it('protects the budget chip of an asker whose OWN currency is Arabic', () => {
        const out = describeGroupBudget({
            max_price: 100,
            party_size: 3,
            total_budget: 300,
            budget_currency_symbol: AED,
        }, AED);

        expect(isBalanced(out!)).toBe(true);
        expect(out).toContain(`${LRI}${AED}${LRM}300${PDI}`);
        expect(out).toContain(`${LRI}${AED}${LRM}100${PDI}`);
        expect(stripIsolates(out!)).toBe(`${AED}300 for 3 · ${AED}100 each`);
    });
});

describe('LTR currencies keep their existing look', () => {
    it('leaves a euro range visibly unchanged', () => {
        const out = formatVenuePrice({
            price_range: { start: 10, end: 20, currency: 'EUR' },
            price_level: null,
        });

        expect(stripIsolates(out)).toBe('€10–20 typical');
        expect(isBalanced(out)).toBe(true);
    });

    it('leaves a price_level fallback untouched — no amount, nothing to isolate', () => {
        expect(formatVenuePrice({ price_range: null, price_level: 2 })).toBe('££');
    });
});
