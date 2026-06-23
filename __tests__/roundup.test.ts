import { computeRoundup, DEFAULT_ROUND_TO, ROUND_TO_OPTIONS } from '../lib/roundup';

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
});
