// Multi-region tax engine — pure calculation.
//
// Computes an annual take-home estimate for any RegionTaxModel: income tax
// (progressive bands or a formula override), flat tax credits, and employee-side
// mandatory contributions (flat with floor/ceiling, or a progressive levy).
//
// All inputs/outputs are in MAJOR currency units. Results are rounded to the
// minor unit (2 dp) at the boundary so the UI never shows float dust.

import type {
  BandResult,
  Contribution,
  ContributionResult,
  RegionIncomeTax,
  RegionTaxModel,
  RegionTaxResult,
  TaxBand,
} from './types';

/** Round to 2 decimal places, guarding against float noise and bad input. */
function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function clampNonNegative(value: number): number {
  return value > 0 ? value : 0;
}

/** Sum marginal tax across a set of bands for a given taxable amount. */
function sumBands(taxable: number, bands: TaxBand[]): { total: number; breakdown: BandResult[] } {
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
      taxable: round2(taxableInBand),
      amount: round2(amount),
    });
  }

  return { total, breakdown };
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
function computeContribution(contribution: Contribution, gross: number): number {
  if (contribution.kind === 'progressive') {
    const exempt = contribution.exemptIfAtOrUnder ?? -1;
    if (gross <= exempt) return 0;
    return sumBands(gross, contribution.bands).total;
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
      // Bands still drive the display breakdown even when a formula sets the total.
      bandBreakdown = sumBands(taxableForBands, incomeTax.bands).breakdown;
    } else {
      const summed = sumBands(taxableForBands, incomeTax.bands);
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
  const contributions: ContributionResult[] = model.contributions.map((c) => {
    const amount = computeContribution(c, gross);
    return {
      name: c.name,
      amount: round2(amount),
      effectiveRate: gross > 0 ? amount / gross : 0,
      note: c.note,
    };
  });
  const totalContributions = contributions.reduce((sum, c) => sum + c.amount, 0);

  // ── Totals ────────────────────────────────────────────────────────────────
  const roundedIncomeTax = round2(incomeTaxFinal);
  const totalDeductions = round2(roundedIncomeTax + totalContributions);
  const takeHome = round2(clampNonNegative(gross - totalDeductions));

  return {
    model,
    currency: model.currency,
    gross: round2(gross),
    allowance: round2(allowance),
    taxableForBands: round2(taxableForBands),
    incomeTaxBeforeCredits: round2(incomeTaxBeforeCredits),
    creditsApplied: round2(creditsApplied),
    incomeTax: roundedIncomeTax,
    bandBreakdown,
    contributions,
    totalContributions: round2(totalContributions),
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
  const value = round2(amount);
  const whole = Math.abs(value % 1) < 0.005;
  const key = `${locale}|${currency}|${whole ? 0 : 2}`;
  let formatter = _formatterCache.get(key);
  if (!formatter) {
    try {
      formatter = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency,
        minimumFractionDigits: whole ? 0 : 2,
        maximumFractionDigits: whole ? 0 : 2,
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
