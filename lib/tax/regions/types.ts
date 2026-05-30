// Multi-region tax engine — type contract.
//
// This is the generic counterpart to the UK-specific lib/tax/* files. The UK
// calculator (lib/tax/ukTaxCalculator.ts) is intentionally left untouched and
// keeps its own bespoke model (pence + basis points, student loans, marriage
// allowance, etc.). Everything here drives the *other* regions the app supports
// — US, Canada, Nigeria, UAE, Turkey, and the EU countries behind the "Europe"
// region (Germany, France, Ireland, Spain, Netherlands, Italy).
//
// Money is expressed in MAJOR currency units (dollars, euros, naira, lira…) as
// plain numbers, mirroring how the official government figures are published.
// Rates are fractions (0.20 == 20%). The engine rounds monetary results at the
// boundary, so float arithmetic in the interior is fine for an estimate.
//
// Every figure in the data modules is sourced from the official government
// research captured under lib/tax/.research/<CODE>.json and independently
// verified — see each module's citations[].

import type { CurrencyCode } from '../../../constants/Currencies';

/** A marginal income-tax (or progressive-levy) band. */
export interface TaxBand {
  label: string;
  /** Lower bound (inclusive) in major units, on the model's chosen basis. */
  from: number;
  /** Upper bound in major units, or null for the open-ended top band. */
  to: number | null;
  /** Marginal rate as a fraction, e.g. 0.20 for 20%. */
  rate: number;
}

/**
 * A flat-rate mandatory contribution (employee-side social security / payroll).
 * The base is `min(income, ceiling) - floor`, clamped to >= 0. This single shape
 * covers every flat case we model:
 *   - US Social Security: floor 0, ceiling = wage base.
 *   - US Medicare:        floor 0, ceiling null (uncapped).
 *   - US Additional Medicare: floor = $200k threshold, ceiling null (applies above).
 *   - Canada CPP:         floor = basic exemption, ceiling = YMPE.
 *   - Canada CPP2:        floor = YMPE, ceiling = YAMPE.
 */
export interface FlatContribution {
  kind: 'flat';
  name: string;
  /** Rate as a fraction, e.g. 0.062 for 6.2%. */
  rate: number;
  /** Contribution applies only to the base ABOVE this (major units). Default 0. */
  floor?: number | null;
  /** Base is capped at this ceiling (major units). null/undefined = uncapped. */
  ceiling?: number | null;
  note?: string;
}

/**
 * A progressive levy that sits alongside income tax with its own bands and an
 * optional all-or-nothing exemption (e.g. Ireland's USC: exempt if total income
 * <= €13,000, otherwise charged on the whole amount via its bands).
 */
export interface ProgressiveContribution {
  kind: 'progressive';
  name: string;
  bands: TaxBand[];
  /** If gross income is at or below this, the whole levy is 0 (major units). */
  exemptIfAtOrUnder?: number | null;
  note?: string;
}

export type Contribution = FlatContribution | ProgressiveContribution;

/** A flat credit that reduces TAX OWED (not taxable income), in major units. */
export interface TaxCredit {
  name: string;
  amount: number;
  note?: string;
}

/** Personal-allowance taper (UK-style: reduce £1 of allowance per £2 over a threshold). */
export interface AllowanceTaper {
  /** Income above which the allowance starts to reduce (major units). */
  threshold: number;
  /** Allowance lost per unit of income over the threshold, e.g. 0.5 for £1-per-£2. */
  reducePerUnitOver: number;
  /** Allowance never falls below this (major units). Default 0. */
  floor?: number;
}

export interface RegionIncomeTax {
  type: 'progressive' | 'flat' | 'none';
  /**
   * Whether band thresholds apply to income ABOVE the tax-free allowance
   * (US standard deduction, Canada BPA-as-allowance) or to gross taxable income
   * directly (Ireland, Netherlands, Italy — which use credits instead).
   */
  basis: 'above_allowance' | 'gross_taxable' | 'na';
  /** Tax-free allowance / standard deduction in major units, or null. */
  personalAllowance: number | null;
  allowanceNote?: string;
  taper?: AllowanceTaper | null;
  bands: TaxBand[];
  /** Flat credits that reduce tax owed. Used when credits are not income-dependent. */
  credits: TaxCredit[];
  /**
   * Optional income-dependent credit/reduction (major units in/out). When present
   * the engine uses this total instead of summing `credits` — for the Netherlands
   * (heffingskortingen taper), Italy (detrazioni), France (décote), etc. Returns
   * the total credit to subtract from tax; the engine caps it at the tax owed.
   */
  creditsOverride?: (grossAnnual: number, incomeTaxBeforeCredits: number) => number;
  note?: string;
}

export interface TaxCitation {
  id: string;
  title: string;
  url: string;
  section: string;
  summary: string;
}

export interface TaxDisclaimer {
  id: string;
  text: string;
}

/** A fully-specified tax model for one jurisdiction. */
export interface RegionTaxModel {
  /** ISO 3166-1 alpha-2 country code, e.g. 'US', 'DE'. */
  code: string;
  name: string;
  currency: CurrencyCode;
  /** Flag emoji — set canonically in the registry, never trusted from research JSON. */
  flag: string;
  taxYearLabel: string;
  taxYearNote?: string;
  incomeTax: RegionIncomeTax;
  /**
   * Optional exact income-tax function (major units in/out), used where the real
   * tariff is a continuous formula rather than step brackets — Germany's §32a EStG.
   * When present the engine uses this instead of summing `incomeTax.bands`; the
   * bands are then only for display/approximation.
   */
  incomeTaxOverride?: (taxableMajor: number) => number;
  contributions: Contribution[];
  citations: TaxCitation[];
  disclaimers: TaxDisclaimer[];
  simplifications: string[];
  confidence: 'high' | 'medium' | 'low';
  /** Convenience flag for jurisdictions with no personal income tax (UAE). */
  noPersonalIncomeTax?: boolean;
}

// ── Engine result types ──────────────────────────────────────────────────────

export interface BandResult {
  label: string;
  rate: number;
  taxable: number;
  amount: number;
}

export interface ContributionResult {
  name: string;
  /** Effective rate over gross, for display (amount / gross). */
  effectiveRate: number;
  amount: number;
  note?: string;
}

export interface RegionTaxResult {
  model: RegionTaxModel;
  currency: CurrencyCode;
  gross: number;
  allowance: number;
  taxableForBands: number;
  incomeTaxBeforeCredits: number;
  creditsApplied: number;
  incomeTax: number;
  bandBreakdown: BandResult[];
  contributions: ContributionResult[];
  totalContributions: number;
  totalDeductions: number;
  takeHome: number;
  effectiveRate: number;
  hasIncomeTax: boolean;
}
