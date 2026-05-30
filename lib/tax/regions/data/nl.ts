// Netherlands — Box 1 income tax (below AOW age), tax year 2025.
// Source: belastingdienst.nl (Box 1 tarieven, algemene heffingskorting,
// arbeidskorting, premiepercentages volksverzekeringen, Zvw). Verified 2026-05-30.
//
// Two Dutch quirks drive the modelling:
//  1. The 35.82% first-bracket rate ALREADY includes 27.65% national-insurance
//     premiums (AOW/Anw/Wlz). So `contributions` is empty — adding NI again would
//     double-count. The bands give the combined income-tax + NI figure.
//  2. The general + labour tax credits (heffingskortingen) are income-dependent and
//     taper, so they're modelled via creditsOverride rather than flat credits.

import type { RegionTaxModel } from '../types';

// 2025 algemene heffingskorting: max €3,068, full to €28,406, then −6.337% to €0 at €76,817.
function algemeneHeffingskorting(income: number): number {
  if (income <= 28406) return 3068;
  return Math.max(0, 3068 - 0.06337 * (income - 28406));
}

// 2025 arbeidskorting: max €5,599 for labour income €26,289–€43,071; −6.510% above
// €43,071 to ~€0 at €129,078. Build-up below €26,289 approximated linearly.
function arbeidskorting(labourIncome: number): number {
  if (labourIncome <= 0) return 0;
  if (labourIncome < 26289) return 5599 * (labourIncome / 26289);
  if (labourIncome <= 43071) return 5599;
  return Math.max(0, 5599 - 0.06510 * (labourIncome - 43071));
}

export const NL_TAX: RegionTaxModel = {
  code: 'NL',
  name: 'Netherlands',
  currency: 'EUR',
  flag: '🇳🇱',
  taxYearLabel: '2025',
  taxYearNote:
    'Box 1 (income from work), taxpayers below AOW (state-pension) age. 2025 figures — the year currently in effect for assessment (the 2025 return is filed in 2026). The 35.82% first-bracket rate already includes 27.65% national-insurance premiums.',
  incomeTax: {
    type: 'progressive',
    basis: 'gross_taxable',
    personalAllowance: null,
    allowanceNote:
      'No tax-free allowance in Box 1. Relief comes via the general + labour tax credits (heffingskortingen), which are income-dependent.',
    taper: null,
    bands: [
      { label: 'Bracket 1 (incl. 27.65% national insurance)', from: 0, to: 38441, rate: 0.3582 },
      { label: 'Bracket 2', from: 38441, to: 76817, rate: 0.3748 },
      { label: 'Bracket 3 (top rate)', from: 76817, to: null, rate: 0.4950 },
    ],
    credits: [],
    // Income-dependent general + labour credits, capped at tax owed by the engine.
    creditsOverride: (gross) => algemeneHeffingskorting(gross) + arbeidskorting(gross),
    note: 'Credits: algemene heffingskorting (max €3,068) + arbeidskorting (max €5,599), both tapering with income.',
  },
  // Empty by design: NI is inside the bracket rate, and the Zvw health contribution
  // is employer-paid for employees (not deducted from net wage).
  contributions: [],
  citations: [
    {
      id: 'box1_rates_2025',
      title: 'Box 1: uitleg en tarieven (Belastingdienst)',
      url: 'https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/inkomstenbelasting/heffingskortingen_boxen_tarieven/boxen_en_tarieven/box_1/box_1',
      section: 'Box 1 tarieven 2025 (jonger dan AOW-leeftijd)',
      summary:
        '2025 Box 1 below AOW age: to €38,441 @ 35.82% (incl. 27.65% national insurance); €38,441–76,817 @ 37.48%; above €76,817 @ 49.50%.',
    },
    {
      id: 'algemene_heffingskorting_2025',
      title: 'Tabel algemene heffingskorting 2025 (Belastingdienst)',
      url: 'https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/inkomstenbelasting/heffingskortingen_boxen_tarieven/heffingskortingen/algemene_heffingskorting/tabel-algemene-heffingskorting-2025',
      section: 'Algemene heffingskorting 2025',
      summary: 'General tax credit 2025: max €3,068, full to €28,406, then −6.337% of income above, €0 at €76,817.',
    },
    {
      id: 'arbeidskorting_2025',
      title: 'Tabel arbeidskorting 2025 (Belastingdienst)',
      url: 'https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/inkomstenbelasting/heffingskortingen_boxen_tarieven/heffingskortingen/arbeidskorting/tabel-arbeidskorting-2025',
      section: 'Arbeidskorting 2025',
      summary: 'Labour tax credit 2025: max €5,599 for labour income €26,289–€43,071; −6.510% above; €0 at ~€129,078.',
    },
    {
      id: 'premie_volksverzekeringen_2025',
      title: 'Premiepercentages volksverzekeringen 2025 (Belastingdienst)',
      url: 'https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/werk_en_inkomen/sociale_verzekeringen/premies_volks_en_werknemersverzekeringen/volksverzekeringen/hoeveel_moet_u_betalen',
      section: 'Premiepercentages 2025',
      summary: 'National-insurance premium 27.65% (AOW 17.90% + Anw 0.10% + Wlz 9.65%) on income to €38,441, collected inside the 35.82% first bracket.',
    },
    {
      id: 'zvw_percentages_2025',
      title: 'Percentages inkomensafhankelijke bijdrage Zvw 2025 (Belastingdienst)',
      url: 'https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/werk_en_inkomen/zorgverzekeringswet/veranderingen-bijdrage-zvw/percentages-zvw',
      section: 'Zvw 2025',
      summary: 'Income-dependent Zvw health contribution: employer pays 6.51% for employees (not deducted from net wage); 5.26% self-employed; max base €75,864.',
    },
  ],
  disclaimers: [
    {
      id: 'not_advice',
      text: 'Simplified model of the Netherlands 2025 Box 1 system, not tax advice. Confirm with the Belastingdienst.',
    },
    {
      id: 'below_aow_age',
      text: 'Rates and credit maxima are for taxpayers below AOW (state-pension) age. Pensioners pay a reduced first-bracket rate (~19.07%) and halved credit maxima.',
    },
    {
      id: 'credits_income_dependent',
      text: 'The general and labour tax credits taper with income; the engine applies the income-dependent amount, capped at tax owed.',
    },
  ],
  simplifications: [
    'Box 1 only — excludes Box 2 (substantial shareholding) and Box 3 (savings/investments).',
    'Below-AOW-age taxpayers only.',
    'Arbeidskorting build-up below €26,289 is approximated linearly.',
    'Excludes the 30% ruling, mortgage-interest deduction, and other deductions.',
    'Zvw health contribution is employer-borne for employees and not deducted here.',
  ],
  confidence: 'high',
};
