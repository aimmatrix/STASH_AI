// Australia — resident individual income tax + Medicare levy, 2026–27.
// Verified 2026-09-01 against the current Commonwealth legislation and the
// ATO's 2026 withholding schedule. Major-unit figures are Australian dollars.

import type { RegionTaxModel } from '../types';
import { regionCitations } from '../citations';

function lowIncomeTaxOffset(income: number): number {
  if (income <= 37_500) return 700;
  if (income <= 45_000) return Math.max(0, 700 - (income - 37_500) * 0.05);
  if (income <= 66_667) return Math.max(0, 325 - (income - 45_000) * 0.015);
  return 0;
}

export const AU_TAX: RegionTaxModel = {
  code: 'AU',
  name: 'Australia',
  currency: 'AUD',
  flag: '🇦🇺',
  taxYearLabel: '2026–27',
  taxYearNote:
    'Australian resident individual, full income year from 1 July 2026 to 30 June 2027. Includes the Low Income Tax Offset and the ordinary Medicare levy for a single person with no dependants.',
  incomeTax: {
    type: 'progressive',
    basis: 'gross_taxable',
    personalAllowance: null,
    taper: null,
    bands: [
      { label: 'Tax-free', from: 0, to: 18_200, rate: 0 },
      { label: '15%', from: 18_200, to: 45_000, rate: 0.15 },
      { label: '30%', from: 45_000, to: 135_000, rate: 0.30 },
      { label: '37%', from: 135_000, to: 190_000, rate: 0.37 },
      { label: '45%', from: 190_000, to: null, rate: 0.45 },
    ],
    credits: [],
    creditsOverride: (gross) => lowIncomeTaxOffset(gross),
    note:
      'Resident rates for 2026–27. LITO is non-refundable: up to $700, tapering to nil at $66,667.',
  },
  contributions: [
    {
      kind: 'progressive',
      name: 'Medicare levy',
      exemptIfAtOrUnder: 28_011,
      bands: [
        { label: 'No levy', from: 0, to: 28_011, rate: 0 },
        { label: 'Low-income phase-in', from: 28_011, to: 35_013, rate: 0.10 },
        { label: 'Standard levy', from: 35_013, to: null, rate: 0.02 },
      ],
      note:
        'Single, non-senior 2026–27 threshold. Nil to $28,011, shaded in at 10% of the excess to $35,013, then 2% of total taxable income. The band representation differs by at most a few cents at the join because the published thresholds are rounded.',
    },
  ],
  citations: regionCitations('AU'),
  disclaimers: [
    {
      id: 'resident_single_basis',
      text: 'Assumes an Australian tax resident for the full year and the single-person Medicare thresholds. Foreign residents, working holiday makers, seniors, couples and families use different rules or thresholds.',
    },
    {
      id: 'medicare_surcharge_excluded',
      text: 'Excludes the Medicare levy surcharge, which can apply to higher-income people without appropriate private hospital cover.',
    },
    {
      id: 'not_advice',
      text: 'Educational estimate of published Australian tax rules, not tax advice. Check the ATO or a registered tax agent before relying on it.',
    },
  ],
  simplifications: [
    'Uses gross annual income as taxable income; deductions and salary sacrifice are not modelled.',
    'Models the Low Income Tax Offset only; excludes other offsets, credits and rebates.',
    'Excludes Medicare levy surcharge, HELP and other study-loan repayments.',
    'Excludes superannuation guarantee contributions because they are generally employer-paid on top of salary and are not an employee deduction.',
    'Does not model family, dependant, senior/pensioner, part-year resident, foreign resident or working-holiday-maker rules.',
  ],
  confidence: 'high',
};
