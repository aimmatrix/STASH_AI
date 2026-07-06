// lib/roundup.ts — PURE (no I/O, no argless Date). Deterministic roundup core.

import { roundMoney } from '../constants/Currencies';

export interface RoundupResult {
    roundup: number;
    roundedTotal: number;
}

/** Default step: round each expense up to the nearest £1. */
export const DEFAULT_ROUND_TO = 1;

/** Available round-to step options (major currency units). */
export const ROUND_TO_OPTIONS = [0.5, 1, 2, 5] as const;

/**
 * Round to a currency's minor-unit precision (defaults to GBP's 2dp — the old
 * hardcoded round2 for every 2dp currency; only OMR's 3rd decimal, baisa,
 * rounds differently). NOTE: this only guards float precision on the roundup
 * remainder/display value — the `roundTo` STEP itself (e.g. "nearest £1") is
 * a whole major-unit target and is intentionally never scaled by currency
 * decimals here.
 */
function round2(n: number, currency: string = 'GBP'): number {
    return roundMoney(n, currency);
}

/**
 * Compute the spare-change roundup for a single expense.
 *
 * @param expenseAmount  Positive major-unit amount (e.g. 3.40 for £3.40).
 * @param roundTo        Step to round UP to (e.g. 1 → nearest £1, 0.5 → nearest 50p).
 *                       Defaults to DEFAULT_ROUND_TO (1). Values <= 0 fall back to 1.
 * @param minExpense     Minimum expense amount to apply a roundup. Expenses strictly
 *                       below this threshold return { roundup: 0 }.
 * @param currency       ISO currency code for minor-unit rounding precision only
 *                       (does NOT change the `roundTo` step). Defaults to 'GBP'.
 * @returns              { roundup, roundedTotal } — both in major units, currency-precision.
 *
 * Epsilon guard (1e-9) prevents float arithmetic creating false ceilings on
 * values that are already exact multiples (e.g. 4.00 / 1.00 = 4.000...0001
 * due to floating-point representation).
 */
export function computeRoundup(
    expenseAmount: number,
    roundTo?: number,
    minExpense?: number,
    currency: string = 'GBP',
): RoundupResult {
    const amt = Math.abs(expenseAmount);
    const step = roundTo != null && roundTo > 0 ? roundTo : DEFAULT_ROUND_TO;

    // Zero or negative → nothing to round.
    if (amt <= 0) {
        return { roundup: 0, roundedTotal: round2(amt, currency) };
    }

    // Below minimum expense threshold → skip.
    if (minExpense != null && amt < minExpense) {
        return { roundup: 0, roundedTotal: round2(amt, currency) };
    }

    // Ceiling to the next multiple of step (step is a whole major-unit target,
    // e.g. £1/£0.50 — NOT rescaled by currency decimals).
    // Subtract epsilon before ceiling to avoid bumping a mathematically-exact
    // multiple (e.g. 4.0) to the next step due to float imprecision.
    const roundedTotal = round2(Math.ceil(round2(amt / step, currency) - 1e-9) * step, currency);

    const roundup = round2(roundedTotal - amt, currency);

    // If the expense was already an exact multiple, roundup is 0 (or negative
    // due to float fuzz) → clamp to 0.
    if (roundup <= 0) {
        return { roundup: 0, roundedTotal: round2(amt, currency) };
    }

    return { roundup, roundedTotal };
}
