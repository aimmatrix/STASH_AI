// lib/roundup.ts — PURE (no I/O, no argless Date). Deterministic roundup core.

export interface RoundupResult {
    roundup: number;
    roundedTotal: number;
}

/** Default step: round each expense up to the nearest £1. */
export const DEFAULT_ROUND_TO = 1;

/** Available round-to step options (major currency units). */
export const ROUND_TO_OPTIONS = [0.5, 1, 2, 5] as const;

/** Round to 2 decimal places (minor-unit precision). */
function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

/**
 * Compute the spare-change roundup for a single expense.
 *
 * @param expenseAmount  Positive major-unit amount (e.g. 3.40 for £3.40).
 * @param roundTo        Step to round UP to (e.g. 1 → nearest £1, 0.5 → nearest 50p).
 *                       Defaults to DEFAULT_ROUND_TO (1). Values <= 0 fall back to 1.
 * @param minExpense     Minimum expense amount to apply a roundup. Expenses strictly
 *                       below this threshold return { roundup: 0 }.
 * @returns              { roundup, roundedTotal } — both in major units, 2dp.
 *
 * Epsilon guard (1e-9) prevents float arithmetic creating false ceilings on
 * values that are already exact multiples (e.g. 4.00 / 1.00 = 4.000...0001
 * due to floating-point representation).
 */
export function computeRoundup(
    expenseAmount: number,
    roundTo?: number,
    minExpense?: number,
): RoundupResult {
    const amt = Math.abs(expenseAmount);
    const step = roundTo != null && roundTo > 0 ? roundTo : DEFAULT_ROUND_TO;

    // Zero or negative → nothing to round.
    if (amt <= 0) {
        return { roundup: 0, roundedTotal: round2(amt) };
    }

    // Below minimum expense threshold → skip.
    if (minExpense != null && amt < minExpense) {
        return { roundup: 0, roundedTotal: round2(amt) };
    }

    // Ceiling to the next multiple of step.
    // Subtract epsilon before ceiling to avoid bumping a mathematically-exact
    // multiple (e.g. 4.0) to the next step due to float imprecision.
    const roundedTotal = round2(Math.ceil(round2(amt / step) - 1e-9) * step);

    const roundup = round2(roundedTotal - amt);

    // If the expense was already an exact multiple, roundup is 0 (or negative
    // due to float fuzz) → clamp to 0.
    if (roundup <= 0) {
        return { roundup: 0, roundedTotal: round2(amt) };
    }

    return { roundup, roundedTotal };
}
