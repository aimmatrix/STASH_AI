// Netherlands — Box 1 income tax (below AOW age), tax year 2026.
// Source: belastingdienst.nl (Box 1 tarieven, algemene heffingskorting,
// arbeidskorting, premiepercentages volksverzekeringen). Verified 2026-09-02.
//
// Two Dutch quirks drive the modelling:
//  1. The 35.75% first-bracket rate ALREADY includes 27.65% national-insurance
//     premiums (AOW 17.90% + Anw 0.10% + Wlz 9.65%). So `contributions` is empty —
//     adding NI again would double-count. The bands give the combined figure.
//  2. The general + labour tax credits (heffingskortingen) are income-dependent and
//     taper, so they're modelled via creditsOverride rather than flat credits.

import type { RegionTaxModel } from '../types';
import { regionCitations } from '../citations';

// 2026 algemene heffingskorting: max €3,115, full to €29,736, then −6.398% to €0 at €78,426.
function algemeneHeffingskorting(income: number): number {
  if (income <= 29736) return 3115;
  return Math.max(0, 3115 - 0.06398 * (income - 29736));
}

// 2026 arbeidskorting, modelled EXACTLY from the Belastingdienst table (no longer a
// linear approximation of the build-up):
//   ≤ 11,965            → 8.324% × arbeidsinkomen
//   11,966 – 25,845     → 996 + 31.009% × (income − 11,965)
//   25,846 – 45,592     → 5,300 + 1.950% × (income − 25,845)   [max €5,685 at 45,592]
//   45,593 – 132,920    → 5,685 − 6.510% × (income − 45,592)
//   ≥ 132,921           → 0
function arbeidskorting(labourIncome: number): number {
  const income = Math.max(0, labourIncome);
  if (income <= 11965) return 0.08324 * income;
  if (income <= 25845) return 996 + 0.31009 * (income - 11965);
  if (income <= 45592) return 5300 + 0.01950 * (income - 25845);
  return Math.max(0, 5685 - 0.06510 * (income - 45592));
}

export const NL_TAX: RegionTaxModel = {
  code: 'NL',
  name: 'Netherlands',
  currency: 'EUR',
  flag: '🇳🇱',
  taxYearLabel: '2026',
  taxYearNote:
    'Box 1 (income from work), taxpayers below AOW (state-pension) age. 2026 figures — the calendar tax year currently running (its return is filed in 2027), verified 2026-09-02 against belastingdienst.nl. The 35.75% first-bracket rate already includes 27.65% national-insurance premiums.',
  incomeTax: {
    type: 'progressive',
    basis: 'gross_taxable',
    personalAllowance: null,
    allowanceNote:
      'No tax-free allowance in Box 1. Relief comes via the general + labour tax credits (heffingskortingen), which are income-dependent.',
    taper: null,
    bands: [
      { label: 'Bracket 1 (incl. 27.65% national insurance)', from: 0, to: 38883, rate: 0.3575 },
      { label: 'Bracket 2', from: 38883, to: 78426, rate: 0.3756 },
      { label: 'Bracket 3 (top rate)', from: 78426, to: null, rate: 0.4950 },
    ],
    credits: [],
    // Income-dependent general + labour credits, capped at tax owed by the engine.
    creditsOverride: (gross) => algemeneHeffingskorting(gross) + arbeidskorting(gross),
    note: 'Credits: algemene heffingskorting (max €3,115) + arbeidskorting (max €5,685), both tapering with income.',
  },
  // Empty by design: NI is inside the bracket rate, and the Zvw health contribution
  // is employer-paid for employees (not deducted from net wage).
  contributions: [],
  citations: regionCitations('NL'),
  disclaimers: [
    {
      id: 'not_advice',
      text: 'Simplified model of the Netherlands 2026 Box 1 system, not tax advice. Confirm with the Belastingdienst.',
    },
    {
      id: 'below_aow_age',
      text: 'Rates and credit maxima are for taxpayers below AOW (state-pension) age. Pensioners pay a reduced first-bracket rate (17.85% in 2026) and lower credit maxima.',
    },
    {
      id: 'credits_income_dependent',
      text: 'The general and labour tax credits taper with income; the engine applies the income-dependent amount, capped at tax owed.',
    },
  ],
  simplifications: [
    'Box 1 only — excludes Box 2 (substantial shareholding) and Box 3 (savings/investments: €59,357 tax-free capital, 36% rate in 2026).',
    'Below-AOW-age taxpayers only.',
    'Excludes the 30% ruling, mortgage-interest deduction, and other deductions.',
    'Zvw health contribution is employer-borne for employees and not deducted here.',
  ],
  confidence: 'high',
};
