// Multi-region tax engine — pure calculation.
//
// Computes an annual take-home estimate for any RegionTaxModel: income tax
// (progressive bands or a formula override), flat tax credits, and employee-side
// mandatory contributions (flat with floor/ceiling, or a progressive levy).
//
// All inputs/outputs are in MAJOR currency units. Results are rounded to the
// minor unit (2 dp) at the boundary so the UI never shows float dust.

import { currencyFractionDigits } from '../../../constants/Currencies';
import type {
  BandResult,
  Contribution,
  ContributionResult,
  RegionIncomeTax,
  RegionTaxModel,
  RegionTaxResult,
  TaxBand,
} from './types';

/**
 * Round to a currency's minor unit, guarding against float noise and bad input.
 * Every supported currency uses 2dp except OMR (3dp / baisa); for 2dp currencies
 * scale=100 so this is identical to the old Math.round((v+EPSILON)*100)/100.
 */
function roundToScale(value: number, scale: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * scale) / scale;
}

function clampNonNegative(value: number): number {
  return value > 0 ? value : 0;
}

/** Sum marginal tax across a set of bands for a given taxable amount. */
function sumBands(taxable: number, bands: TaxBand[], scale: number): { total: number; breakdown: BandResult[] } {
  const income = clampNonNegative(taxable);
  const breakdown: BandResult[] = [];
  let total = 0;

  for (const band of bands) {
    const upper = band.to ?? Number.POSITIVE_INFINITY;
    const taxableInBand = clampNonNegative(Math.min(income, upper) - band.from);
    const amount = taxableInBand * band.rate;
    total += amount;
    breakdown.push({
      label: band.label,
      rate: band.rate,
      taxable: roundToScale(taxableInBand, scale),
      amount: roundToScale(amount, scale),
    });
  }

  return { total, breakdown };
}

/**
 * Inverse of sumBands: the taxable amount whose marginal-band total equals
 * `target`. sumBands is piecewise-linear and non-decreasing in the taxable
 * amount, so this walks the bands consuming each one's capacity.
 *
 * Used only for incomeTaxOverride models, where a formula sets the total but the
 * UI still wants a per-band breakdown. Feeding the raw taxable amount to
 * sumBands there produced a breakdown summing to something else entirely (ES at
 * €70k: €22,401.50 of bands against a stated €19,710.98 of tax) — the breakdown
 * has to reconcile to the number shown or it is worse than no breakdown.
 * Zero-rate bands hold no tax, so they are stepped over.
 */
function bandsForTotal(target: number, bands: TaxBand[]): number {
  let remaining = clampNonNegative(target);
  if (remaining === 0) return 0;

  let base = 0;
  for (const band of bands) {
    const upper = band.to ?? Number.POSITIVE_INFINITY;
    const width = upper - band.from;
    if (band.rate <= 0) {
      // No tax accrues here; the base still has to cross the band.
      base = Number.isFinite(upper) ? upper : band.from;
      continue;
    }
    const capacity = width * band.rate;
    if (remaining <= capacity || !Number.isFinite(capacity)) {
      return band.from + remaining / band.rate;
    }
    remaining -= capacity;
    base = upper;
  }
  // Every band exhausted (top band was capped): the residue cannot be placed.
  return base;
}

/** Apply a UK-style allowance taper, returning the surviving allowance. */
function resolveAllowance(income: number, incomeTax: RegionIncomeTax): number {
  const base = incomeTax.personalAllowance ?? 0;
  if (base <= 0 || !incomeTax.taper) return base;

  const { threshold, reducePerUnitOver, floor = 0 } = incomeTax.taper;
  const excess = clampNonNegative(income - threshold);
  const lost = excess * reducePerUnitOver;
  return Math.min(base, Math.max(floor, base - lost));
}

/** Compute a single contribution's amount for a given gross income. */
function computeContribution(contribution: Contribution, gross: number, scale: number): number {
  if (contribution.kind === 'progressive') {
    const exempt = contribution.exemptIfAtOrUnder ?? -1;
    if (gross <= exempt) return 0;
    return sumBands(gross, contribution.bands, scale).total;
  }

  // Flat: rate * (min(gross, ceiling) - floor), clamped to >= 0.
  const ceiling = contribution.ceiling ?? Number.POSITIVE_INFINITY;
  const floor = contribution.floor ?? 0;
  const base = clampNonNegative(Math.min(gross, ceiling) - floor);
  return base * contribution.rate;
}

export interface RegionTaxInput {
  model: RegionTaxModel;
  /** Gross annual income in major units. */
  grossAnnual: number;
}

export function calculateRegionTax({ model, grossAnnual }: RegionTaxInput): RegionTaxResult {
  // Round every monetary boundary to the model currency's minor unit. All
  // supported currencies use 2dp except OMR (3dp / baisa), so scale=100 here for
  // everything else — making roundCur identical to the old round2 helper.
  const scale = Math.pow(10, currencyFractionDigits(model.currency));
  const roundCur = (v: number): number =>
    Number.isFinite(v) ? Math.round((v + Number.EPSILON) * scale) / scale : 0;

  const gross = clampNonNegative(Number.isFinite(grossAnnual) ? grossAnnual : 0);
  const { incomeTax } = model;
  const hasIncomeTax = incomeTax.type !== 'none' && !model.noPersonalIncomeTax;

  // ── Income tax ────────────────────────────────────────────────────────────
  const allowance = hasIncomeTax ? resolveAllowance(gross, incomeTax) : 0;
  const taxableForBands = !hasIncomeTax
    ? 0
    : incomeTax.basis === 'above_allowance'
      ? clampNonNegative(gross - allowance)
      : gross;

  let incomeTaxBeforeCredits = 0;
  let bandBreakdown: BandResult[] = [];
  if (hasIncomeTax) {
    if (model.incomeTaxOverride) {
      incomeTaxBeforeCredits = clampNonNegative(model.incomeTaxOverride(taxableForBands));
      // Bands still drive the display breakdown even when a formula sets the
      // total — but they must be summed on the base the FORMULA taxed, not on
      // the raw taxable amount. Overrides (DE, ES, …) net deductions off inside
      // themselves, so sumBands(taxableForBands) reconciles to nothing.
      bandBreakdown = sumBands(
        bandsForTotal(incomeTaxBeforeCredits, incomeTax.bands),
        incomeTax.bands,
        scale,
      ).breakdown;
    } else {
      const summed = sumBands(taxableForBands, incomeTax.bands, scale);
      incomeTaxBeforeCredits = summed.total;
      bandBreakdown = summed.breakdown;
    }
  }

  const creditsRaw = !hasIncomeTax
    ? 0
    : incomeTax.creditsOverride
      ? incomeTax.creditsOverride(gross, incomeTaxBeforeCredits)
      : incomeTax.credits.reduce((sum, c) => sum + clampNonNegative(c.amount), 0);
  const creditsApplied = Math.min(incomeTaxBeforeCredits, clampNonNegative(creditsRaw));
  const incomeTaxFinal = clampNonNegative(incomeTaxBeforeCredits - creditsApplied);

  // ── Contributions ───────────────────────────────────────────────────────────
  const rawContributions = model.contributions.map((c) => computeContribution(c, gross, scale));
  const contributions: ContributionResult[] = model.contributions.map((c, i) => ({
    name: c.name,
    amount: roundCur(rawContributions[i]),
    effectiveRate: gross > 0 ? rawContributions[i] / gross : 0,
    note: c.note,
  }));
  // Round the TOTAL once, off the unrounded amounts. Summing already-rounded
  // rows drifts by up to half a minor unit per row — Spain splits one 6.50%
  // rate across four lines, which cost a cent at €70k (€3,978.93 vs €3,978.94).
  const totalContributions = roundCur(rawContributions.reduce((sum, a) => sum + a, 0));

  // ── Totals ────────────────────────────────────────────────────────────────
  const roundedIncomeTax = roundCur(incomeTaxFinal);
  const totalDeductions = roundCur(roundedIncomeTax + totalContributions);
  const takeHome = roundCur(clampNonNegative(gross - totalDeductions));

  return {
    model,
    currency: model.currency,
    gross: roundCur(gross),
    allowance: roundCur(allowance),
    taxableForBands: roundCur(taxableForBands),
    incomeTaxBeforeCredits: roundCur(incomeTaxBeforeCredits),
    creditsApplied: roundCur(creditsApplied),
    incomeTax: roundedIncomeTax,
    bandBreakdown,
    contributions,
    totalContributions,
    totalDeductions,
    takeHome,
    effectiveRate: gross > 0 ? totalDeductions / gross : 0,
    hasIncomeTax,
  };
}

// ── Formatting ────────────────────────────────────────────────────────────────

const _formatterCache = new Map<string, Intl.NumberFormat>();

/** Format a major-unit amount in the region's currency, dropping cents when whole. */
export function formatRegionMoney(amount: number, currency: string, locale = 'en-US'): string {
  // Most currencies use 2dp, OMR uses 3 (baisa); never hardcode 2 or OMR truncates.
  const digits = currencyFractionDigits(currency);
  const value = roundToScale(amount, Math.pow(10, digits));
  const whole = Math.abs(value % 1) < 0.5 * Math.pow(10, -digits);
  const key = `${locale}|${currency}|${whole ? 0 : digits}`;
  let formatter = _formatterCache.get(key);
  if (!formatter) {
    try {
      formatter = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency,
        minimumFractionDigits: whole ? 0 : digits,
        maximumFractionDigits: whole ? 0 : digits,
      });
    } catch {
      formatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
    }
    _formatterCache.set(key, formatter);
  }
  return formatter.format(value);
}

export function formatRatePercent(rate: number): string {
  return `${(rate * 100).toFixed(1)}%`;
}
