// Monthly take-home derivation — pure display-layer helper shared by the UK
// calculator (integer pence) and the region engine (major currency units).
//
// Kept OUT of the calculator result types on purpose: both engines are annual
// by contract (official band figures are annual), and a monthly figure is a
// derived approximation — annual / 12, rounded to the currency's minor unit.
// Rounding means monthly × 12 can differ from the annual figure by a few
// minor units, so callers must present it as approximate ("≈ … /month"),
// never as a figure that reconciles back to the annual total.

/** Monthly take-home in integer pence from an annual pence figure. */
export function monthlyTakeHomePence(annualPence: number | null): number {
  if (annualPence === null || !Number.isFinite(annualPence) || annualPence <= 0) return 0;
  return Math.round(annualPence / 12);
}

/**
 * Monthly take-home in major units, rounded to the currency's minor unit.
 * `fractionDigits` comes from currencyFractionDigits() — 2 for every supported
 * currency except OMR (3, baisa).
 */
export function monthlyTakeHomeMajor(annual: number, fractionDigits: number = 2): number {
  if (!Number.isFinite(annual) || annual <= 0) return 0;
  const digits =
    Number.isInteger(fractionDigits) && fractionDigits >= 0 && fractionDigits <= 4
      ? fractionDigits
      : 2;
  const scale = 10 ** digits;
  return Math.round((annual / 12 + Number.EPSILON) * scale) / scale;
}
