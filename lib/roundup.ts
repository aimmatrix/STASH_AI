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
 * Currency-aware preset steps. A "nearest £1" round-up is meaningless in a
 * low-unit-value currency (₦1 ≈ £0.0005), so currencies whose major unit is
 * small get proportionally larger presets. Unlisted currencies fall back to
 * ROUND_TO_OPTIONS.
 */
const CURRENCY_ROUND_TO_OPTIONS: Record<string, readonly number[]> = {
    NGN: [100, 200, 500, 1000],
    TRY: [5, 10, 25, 50],
    AED: [1, 2, 5, 10],
    OMR: [0.1, 0.2, 0.5, 1],
    EGP: [5, 10, 25, 50],
    GMD: [5, 10, 25, 50],
};

/** Preset round-to steps for a currency (major units). */
export function getRoundToOptions(currencyCode?: string | null): readonly number[] {
    if (currencyCode) {
        const preset = CURRENCY_ROUND_TO_OPTIONS[currencyCode.toUpperCase()];
        if (preset) return preset;
    }
    return ROUND_TO_OPTIONS;
}

/**
 * Default step for a currency: DEFAULT_ROUND_TO (1) where that is a sensible
 * preset, otherwise the smallest preset for the currency (e.g. ₦100 for NGN).
 */
export function getDefaultRoundTo(currencyCode?: string | null): number {
    const opts = getRoundToOptions(currencyCode);
    return opts.includes(DEFAULT_ROUND_TO) ? DEFAULT_ROUND_TO : opts[0];
}

/** Upper bound for a user-entered custom step (major units). */
export const MAX_ROUND_TO = 1_000_000;

/**
 * Validate + normalise a user-entered custom round-to step. Returns the step
 * rounded to the currency's minor-unit precision, or null when the input is
 * not a usable step (non-finite, <= 0 after rounding, or absurdly large).
 */
export function sanitizeRoundTo(value: number, currency: string = 'GBP'): number | null {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    const step = roundMoney(value, currency);
    if (step <= 0 || step > MAX_ROUND_TO) return null;
    return step;
}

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
    // multiple (e.g. 4.0) to the next step due to float imprecision. The raw
    // quotient must NOT be rounded to minor-unit precision first: it is a
    // unitless ratio, and rounding it collapses amounts just above a multiple
    // back onto it (e.g. 12001/1000 → 12.00 → no roundup) for any step > 200
    // — and even £15.01 @ £5. Only the final product is currency-rounded.
    const roundedTotal = round2(Math.ceil(amt / step - 1e-9) * step, currency);

    const roundup = round2(roundedTotal - amt, currency);

    // If the expense was already an exact multiple, roundup is 0 (or negative
    // due to float fuzz) → clamp to 0.
    if (roundup <= 0) {
        return { roundup: 0, roundedTotal: round2(amt, currency) };
    }

    return { roundup, roundedTotal };
}
