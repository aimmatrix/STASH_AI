// Nigeria — Personal Income Tax (Nigeria Tax Act 2025) + employee pension, 2026 (single individual).
// Source: Nigeria Tax Act 2025 (Act No. 7 of 2025, in force 1 Jan 2026, via CITN portal),
// PwC Worldwide Tax Summaries, EY and KPMG tax alerts, Pension Reform Act 2014 (PenCom).
// Verified 2026-05-30. See citations.
//
// Two things drive the modelling:
//  1. There is NO separate personal allowance under NTA 2025. The old Consolidated
//     Relief Allowance (CRA) is abolished. Instead the rate table's first band —
//     0% on the first ₦800,000 of chargeable income — IS the tax-free threshold,
//     so it is modelled as the first band with rate: 0 (basis 'gross_taxable').
//  2. Employee pension (8% of emoluments under the Pension Reform Act 2014) is
//     DEDUCTIBLE from chargeable income before the bands apply. Taxing raw gross
//     would overstate PIT, so incomeTaxOverride subtracts 8% of gross first; the
//     same 8% is ALSO listed as a flat contribution because it reduces take-home.
//
// The federal authority is now the Nigeria Revenue Service (NRS), which replaced
// and reconstituted the Federal Inland Revenue Service (FIRS) under the same reform.

import type { RegionTaxModel } from '../types';
import { regionCitations } from '../citations';

// Employee Contributory Pension Scheme rate (PRA 2014 s.4(1) minimum: 8% employee).
const PENSION_RATE = 0.08;

// 2026 NTA 2025 PIT bands on chargeable income (after deductible pension).
// Re-declared here so the override and the display bands cannot drift apart.
const PIT_BANDS = [
  { label: 'First ₦800,000 (0% band / tax-free)', from: 0, to: 800000, rate: 0 },
  { label: 'Next ₦2,200,000 (15%)', from: 800000, to: 3000000, rate: 0.15 },
  { label: 'Next ₦9,000,000 (18%)', from: 3000000, to: 12000000, rate: 0.18 },
  { label: 'Next ₦13,000,000 (21%)', from: 12000000, to: 25000000, rate: 0.21 },
  { label: 'Next ₦25,000,000 (23%)', from: 25000000, to: 50000000, rate: 0.23 },
  { label: 'Above ₦50,000,000 (25%)', from: 50000000, to: null as number | null, rate: 0.25 },
] as const;

// Sum marginal PIT across the bands for a given chargeable income (major units, ₦).
// Mirrors the engine's sumBands so the override stays consistent with the display.
function sumPit(chargeable: number): number {
  const income = Math.max(0, chargeable);
  let total = 0;
  for (const band of PIT_BANDS) {
    const upper = band.to ?? Number.POSITIVE_INFINITY;
    const taxableInBand = Math.max(0, Math.min(income, upper) - band.from);
    total += taxableInBand * band.rate;
  }
  return total;
}

// Chargeable income = gross minus deductible employee pension (8% of gross here).
// In practice the 8% applies to 'emoluments' (basic + housing + transport), usually
// less than gross pay; using gross is a deliberate, documented simplification.
function chargeableIncome(gross: number): number {
  return Math.max(0, gross - PENSION_RATE * Math.max(0, gross));
}

export const NG_TAX: RegionTaxModel = {
  code: 'NG',
  name: 'Nigeria',
  currency: 'NGN',
  flag: '🇳🇬',
  taxYearLabel: '2026',
  taxYearNote:
    'Year of assessment 2026 (calendar year), single individual. Governed by the Nigeria Tax Act 2025 (Act No. 7 of 2025), in force 1 January 2026, which replaced the PITA rate schedule and abolished the Consolidated Relief Allowance. Administered by State Internal Revenue Services / the Nigeria Revenue Service (NRS, formerly FIRS); rates are uniform nationwide under federal law.',
  incomeTax: {
    type: 'progressive',
    basis: 'gross_taxable',
    personalAllowance: null,
    allowanceNote:
      'No separate personal allowance under NTA 2025 (the Consolidated Relief Allowance is abolished). The first ₦800,000 of chargeable income is taxed at 0% — that 0% band is the de facto tax-free threshold. Bands apply to chargeable income = gross minus deductible pension (and other reliefs not modelled here).',
    taper: null,
    bands: [
      { label: 'First ₦800,000 (0% band / tax-free)', from: 0, to: 800000, rate: 0 },
      { label: 'Next ₦2,200,000 (15%)', from: 800000, to: 3000000, rate: 0.15 },
      { label: 'Next ₦9,000,000 (18%)', from: 3000000, to: 12000000, rate: 0.18 },
      { label: 'Next ₦13,000,000 (21%)', from: 12000000, to: 25000000, rate: 0.21 },
      { label: 'Next ₦25,000,000 (23%)', from: 25000000, to: 50000000, rate: 0.23 },
      { label: 'Above ₦50,000,000 (25%)', from: 50000000, to: null, rate: 0.25 },
    ],
    credits: [],
    // No tax credits under NTA 2025. PIT = bands(gross − 8% employee pension); the
    // bands above also feed the engine's display breakdown, but the authoritative
    // total comes from incomeTaxOverride below.
    note: 'Chargeable income is gross minus the deductible 8% employee pension contribution. The 0% first band shelters the first ₦800,000. Top marginal rate rose from 24% (old PITA) to 25%.',
  },
  // PIT applied to gross net of the deductible 8% employee pension contribution.
  incomeTaxOverride: (gross) => sumPit(chargeableIncome(gross)),
  contributions: [
    {
      kind: 'flat',
      name: 'Pension (Contributory Pension Scheme, employee 8%)',
      rate: PENSION_RATE,
      floor: null,
      ceiling: null,
      note: 'Employee minimum 8% of emoluments under the Pension Reform Act 2014 (employer adds ≥10%). No statutory ceiling. Deductible from chargeable income before PIT bands apply.',
    },
  ],
  citations: regionCitations('NG'),
  disclaimers: [
    {
      id: 'not_advice',
      text: 'Simplified policy model for software estimation, not tax advice. Confirm individual liability with the Nigeria Revenue Service (NRS, formerly FIRS) / relevant State Internal Revenue Service or a qualified Nigerian tax adviser.',
    },
    {
      id: 'new_law_guidance',
      text: 'NTA 2025 took effect 1 Jan 2026; detailed NRS implementation regulations and PAYE computation guidance were still being finalised in early 2026. Treat the deduction sequencing as indicative. The bands, rates and pension rate are confirmed by PwC, EY and KPMG as of 2026-05-30.',
    },
    {
      id: 'state_administration',
      text: 'PIT is administered by State Internal Revenue Services for residents (and the NRS for FCT residents, non-residents, the armed forces, police and foreign-service officers), but rates and reliefs are uniform nationwide under federal law. There is no separate state-level PIT rate.',
    },
  ],
  simplifications: [
    'Does not model the new rent relief (lower of ₦500,000 or 20% of annual rent), which would reduce chargeable income further — capture separately if rent is known.',
    'Does not model other deductible reliefs (NHIS contributions, life-assurance / deferred-annuity premiums, gratuities, owner-occupier housing-loan interest).',
    'NHF (2.5% of basic salary) is excluded: it is voluntary for private-sector employees since the Business Facilitation Act 2022 (mandatory only for public-sector employees and the self-employed). Including it would reduce both chargeable income and take-home for those workers.',
    'Treats the 8% pension base as full gross income; in practice it applies to emoluments (basic + housing + transport), usually less than gross pay, so both the pension deduction and the resulting PIT relief are slightly overstated.',
    'Does not model the minimum-wage PAYE exemption (employees earning ≤ ₦70,000/month, i.e. ₦840,000/year, are exempt from PAYE), which differs slightly from the ₦800,000 0% band.',
    'Does not model employer-side contributions (10% pension, NHIS, Industrial Training Fund, NSITF/Employee Compensation Scheme).',
    'Excludes capital gains, dividend/interest withholding, and non-resident taxation. No joint filing, family quotient or regional income tax exists in Nigeria.',
  ],
  confidence: 'high',
};
