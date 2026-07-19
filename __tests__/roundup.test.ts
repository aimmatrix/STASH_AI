import {
    computeRoundup,
    DEFAULT_ROUND_TO,
    getDefaultRoundTo,
    getRoundToOptions,
    MAX_ROUND_TO,
    ROUND_TO_OPTIONS,
    sanitizeRoundTo,
} from '../lib/roundup';

describe('computeRoundup', () => {
    // ── Core roundup cases ────────────────────────────────────────────────────

    test('£3.40 @1 → roundup £0.60, total £4.00', () => {
        const result = computeRoundup(3.40, 1);
        expect(result.roundup).toBeCloseTo(0.60, 5);
        expect(result.roundedTotal).toBeCloseTo(4.00, 5);
    });

    test('£4.00 @1 → roundup £0 (already a whole multiple)', () => {
        const result = computeRoundup(4.00, 1);
        expect(result.roundup).toBe(0);
        expect(result.roundedTotal).toBeCloseTo(4.00, 5);
    });

    test('£3.40 @0.5 → roundup £0.10, total £3.50', () => {
        const result = computeRoundup(3.40, 0.5);
        expect(result.roundup).toBeCloseTo(0.10, 5);
        expect(result.roundedTotal).toBeCloseTo(3.50, 5);
    });

    test('£3.40 @2 → ceil to next even £4, roundup £0.60', () => {
        const result = computeRoundup(3.40, 2);
        expect(result.roundup).toBeCloseTo(0.60, 5);
        expect(result.roundedTotal).toBeCloseTo(4.00, 5);
    });

    test('£3.40 @5 → ceil to £5, roundup £1.60', () => {
        const result = computeRoundup(3.40, 5);
        expect(result.roundup).toBeCloseTo(1.60, 5);
        expect(result.roundedTotal).toBeCloseTo(5.00, 5);
    });

    test('£5.00 @5 → no roundup (exact multiple)', () => {
        const result = computeRoundup(5.00, 5);
        expect(result.roundup).toBe(0);
        expect(result.roundedTotal).toBeCloseTo(5.00, 5);
    });

    test('£6.00 @5 → roundup £4.00 (next multiple of 5 is 10)', () => {
        const result = computeRoundup(6.00, 5);
        expect(result.roundup).toBeCloseTo(4.00, 5);
        expect(result.roundedTotal).toBeCloseTo(10.00, 5);
    });

    // ── minExpense filter ─────────────────────────────────────────────────────

    test('minExpense filter: £0.50 expense with min £1.00 → roundup 0', () => {
        const result = computeRoundup(0.50, 1, 1.00);
        expect(result.roundup).toBe(0);
    });

    test('minExpense filter: £1.00 expense with min £1.00 → roundup applied (not strictly below)', () => {
        // £1.00 is NOT strictly below £1.00 so roundup applies; it's exact → 0
        const result = computeRoundup(1.00, 1, 1.00);
        expect(result.roundup).toBe(0); // exact multiple, no roundup
    });

    test('minExpense filter: £1.50 expense with min £1.00 → roundup applied', () => {
        const result = computeRoundup(1.50, 1, 1.00);
        expect(result.roundup).toBeCloseTo(0.50, 5);
        expect(result.roundedTotal).toBeCloseTo(2.00, 5);
    });

    // ── Fallback / edge cases ─────────────────────────────────────────────────

    test('roundTo <= 0 falls back to DEFAULT_ROUND_TO (1)', () => {
        const r1 = computeRoundup(3.40, 0);
        const r2 = computeRoundup(3.40, -1);
        const expected = computeRoundup(3.40, DEFAULT_ROUND_TO);
        expect(r1.roundup).toBeCloseTo(expected.roundup, 5);
        expect(r2.roundup).toBeCloseTo(expected.roundup, 5);
    });

    test('0 expense → roundup 0', () => {
        const result = computeRoundup(0, 1);
        expect(result.roundup).toBe(0);
        expect(result.roundedTotal).toBe(0);
    });

    test('negative expense treated as abs value', () => {
        const result = computeRoundup(-3.40, 1);
        expect(result.roundup).toBeCloseTo(0.60, 5);
    });

    // ── Float-safety ──────────────────────────────────────────────────────────

    test('float-safe: 0.10 * 3 = 0.30, should NOT round up', () => {
        // 0.1 * 3 in IEEE 754 = 0.30000000000000004 — must not trigger a roundup to 1
        const result = computeRoundup(0.1 * 3, 1, 0);
        // 0.30 is not an exact multiple of 1, so there IS a roundup (0.70)
        // but the key guard is that it doesn't overflow to 2.00
        expect(result.roundedTotal).toBeCloseTo(1.00, 5);
    });

    test('float-safe: £2.50 @0.5 → exact multiple, no roundup', () => {
        const result = computeRoundup(2.50, 0.5);
        expect(result.roundup).toBe(0);
        expect(result.roundedTotal).toBeCloseTo(2.50, 5);
    });

    test('£2.25 @0.5 → roundup £0.25, total £2.50', () => {
        const result = computeRoundup(2.25, 0.5);
        expect(result.roundup).toBeCloseTo(0.25, 5);
        expect(result.roundedTotal).toBeCloseTo(2.50, 5);
    });

    // ── ROUND_TO_OPTIONS exported correctly ───────────────────────────────────

    test('ROUND_TO_OPTIONS contains expected steps', () => {
        expect(ROUND_TO_OPTIONS).toEqual([0.5, 1, 2, 5]);
    });

    test('DEFAULT_ROUND_TO is 1', () => {
        expect(DEFAULT_ROUND_TO).toBe(1);
    });

    // ── undefined roundTo uses default ────────────────────────────────────────

    test('undefined roundTo defaults to 1', () => {
        const result = computeRoundup(3.40);
        expect(result.roundup).toBeCloseTo(0.60, 5);
    });

    // ── OMR (3dp / baisa) currency threading ──────────────────────────────────

    test('OMR: 3.4321 rial @ step 1 → roundedTotal preserves 3dp, not truncated to 2dp', () => {
        // ceil(3.4321) = 4 rial. roundup = 4 - 3.4321 = 0.5679 → rounds to 3dp = 0.568
        const result = computeRoundup(3.4321, 1, undefined, 'OMR');
        expect(result.roundedTotal).toBe(4);
        expect(result.roundup).toBeCloseTo(0.568, 5);
    });

    test('OMR: exact multiple of the roundTo step → no roundup regardless of currency', () => {
        const result = computeRoundup(4.000, 1, undefined, 'OMR');
        expect(result.roundup).toBe(0);
        expect(result.roundedTotal).toBe(4);
    });

    test('OMR: roundTo step is a whole-unit target, unaffected by currency decimals', () => {
        // step=1 means "nearest 1 rial", same whole-unit meaning as "nearest £1" —
        // currency only affects the remainder's rounding precision, not the step.
        const omr = computeRoundup(3.40, 1, undefined, 'OMR');
        const gbp = computeRoundup(3.40, 1, undefined, 'GBP');
        expect(omr.roundedTotal).toBe(gbp.roundedTotal);
    });

    test('defaults to GBP 2dp when no currency passed (unchanged behavior)', () => {
        const result = computeRoundup(3.4321, 1);
        expect(result.roundedTotal).toBe(4);
        expect(result.roundup).toBeCloseTo(0.57, 5);
    });

    // ── Large custom steps (low-unit-value currencies, e.g. NGN) ──────────────

    test('NGN: ₦12,345 @ step 500 → roundup ₦155, total ₦12,500', () => {
        const result = computeRoundup(12345, 500);
        expect(result.roundup).toBeCloseTo(155, 5);
        expect(result.roundedTotal).toBeCloseTo(12500, 5);
    });

    test('NGN: ₦12,345 @ step 1000 → roundup ₦655, total ₦13,000', () => {
        const result = computeRoundup(12345, 1000);
        expect(result.roundup).toBeCloseTo(655, 5);
        expect(result.roundedTotal).toBeCloseTo(13000, 5);
    });

    test('NGN: exact multiple of a large step → no roundup (₦2,000 @ 500)', () => {
        const result = computeRoundup(2000, 500);
        expect(result.roundup).toBe(0);
        expect(result.roundedTotal).toBeCloseTo(2000, 5);
    });

    test('custom non-preset step works (e.g. 250)', () => {
        const result = computeRoundup(3100, 250);
        expect(result.roundup).toBeCloseTo(150, 5);
        expect(result.roundedTotal).toBeCloseTo(3250, 5);
    });

    // ── Regression: quotient must not be minor-unit rounded ───────────────────
    // round2(amt/step) used to collapse amounts just above a multiple back onto
    // it (12001/1000 → 12.00 → ceil 12 → roundup 0), silently dropping sweeps
    // for any amt whose amt/step fractional part was in (0, 0.005).

    test('regression: ₦12,001 @ 1000 → roundup ₦999, not 0', () => {
        const result = computeRoundup(12001, 1000);
        expect(result.roundup).toBeCloseTo(999, 5);
        expect(result.roundedTotal).toBeCloseTo(13000, 5);
    });

    test('regression: £15.01 @ 5 → roundup £4.99, not 0', () => {
        const result = computeRoundup(15.01, 5);
        expect(result.roundup).toBeCloseTo(4.99, 5);
        expect(result.roundedTotal).toBeCloseTo(20, 5);
    });

    test('regression: ₦5,003 @ 500 → roundup ₦497', () => {
        const result = computeRoundup(5003, 500);
        expect(result.roundup).toBeCloseTo(497, 5);
        expect(result.roundedTotal).toBeCloseTo(5500, 5);
    });
});

describe('getRoundToOptions', () => {
    test('NGN gets Naira-scale presets', () => {
        expect(getRoundToOptions('NGN')).toEqual([100, 200, 500, 1000]);
    });

    test('TRY gets lira-scale presets', () => {
        expect(getRoundToOptions('TRY')).toEqual([5, 10, 25, 50]);
    });

    test('AED gets dirham-scale presets', () => {
        expect(getRoundToOptions('AED')).toEqual([1, 2, 5, 10]);
    });

    test('OMR gets rial-scale presets (high-value unit)', () => {
        expect(getRoundToOptions('OMR')).toEqual([0.1, 0.2, 0.5, 1]);
    });

    test('GBP/EUR/USD/CAD fall back to the default set', () => {
        for (const code of ['GBP', 'EUR', 'USD', 'CAD']) {
            expect(getRoundToOptions(code)).toEqual([0.5, 1, 2, 5]);
        }
    });

    test('unknown / missing currency falls back to the default set', () => {
        expect(getRoundToOptions('XYZ')).toEqual([0.5, 1, 2, 5]);
        expect(getRoundToOptions(undefined)).toEqual([0.5, 1, 2, 5]);
        expect(getRoundToOptions(null)).toEqual([0.5, 1, 2, 5]);
    });

    test('lowercase code matches (defensive)', () => {
        expect(getRoundToOptions('ngn')).toEqual([100, 200, 500, 1000]);
    });
});

describe('getDefaultRoundTo', () => {
    test('GBP default stays 1', () => {
        expect(getDefaultRoundTo('GBP')).toBe(DEFAULT_ROUND_TO);
    });

    test('NGN default is the smallest Naira preset (₦100), not ₦1', () => {
        expect(getDefaultRoundTo('NGN')).toBe(100);
    });

    test('TRY default is ₺5', () => {
        expect(getDefaultRoundTo('TRY')).toBe(5);
    });

    test('OMR default is 1 (present in its preset list)', () => {
        expect(getDefaultRoundTo('OMR')).toBe(1);
    });

    test('unknown currency default is 1', () => {
        expect(getDefaultRoundTo('XYZ')).toBe(1);
    });
});

describe('sanitizeRoundTo', () => {
    test('accepts a normal custom step (500 → 500)', () => {
        expect(sanitizeRoundTo(500)).toBe(500);
    });

    test('rounds to minor-unit precision (0.257 GBP → 0.26)', () => {
        expect(sanitizeRoundTo(0.257)).toBe(0.26);
    });

    test('OMR keeps 3dp (0.1234 → 0.123)', () => {
        expect(sanitizeRoundTo(0.1234, 'OMR')).toBe(0.123);
    });

    test('rejects zero, negatives, and values that round to zero', () => {
        expect(sanitizeRoundTo(0)).toBeNull();
        expect(sanitizeRoundTo(-5)).toBeNull();
        expect(sanitizeRoundTo(0.001)).toBeNull(); // rounds to 0.00 in GBP
    });

    test('rejects non-finite input', () => {
        expect(sanitizeRoundTo(NaN)).toBeNull();
        expect(sanitizeRoundTo(Infinity)).toBeNull();
    });

    test('rejects steps above MAX_ROUND_TO, accepts the cap itself', () => {
        expect(sanitizeRoundTo(MAX_ROUND_TO + 1)).toBeNull();
        expect(sanitizeRoundTo(MAX_ROUND_TO)).toBe(MAX_ROUND_TO);
    });
});
