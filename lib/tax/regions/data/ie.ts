// Ireland — income tax + USC + PRSI, tax year 2026 (single PAYE employee).
// Source: revenue.ie (tax relief charts, USC, employee tax credit), gov.ie (PRSI Class A).
// Verified 2026-05-30. See citations.
//
// Ireland has no tax-free allowance: it uses tax CREDITS that reduce the bill.
// A single PAYE employee gets the Single Person credit (€2,000) + Employee/PAYE
// credit (€2,000) = €4,000, so income tax only bites once the 20%-band tax
// exceeds €4,000 (≈ the first €20,000 of income).

import type { RegionTaxModel } from '../types';
import { regionCitations } from '../citations';

export const IE_TAX: RegionTaxModel = {
  code: 'IE',
  name: 'Ireland',
  currency: 'EUR',
  flag: '🇮🇪',
  taxYearLabel: '2026',
  taxYearNote:
    'Calendar tax year 2026 (Budget 2026). Single individual, PAYE Class A. Income-tax bands and main credits unchanged from 2025; USC 2% band ceiling rose to €28,700. PRSI Class A is 4.2% to 30 Sep 2026 then 4.35%.',
  incomeTax: {
    type: 'progressive',
    basis: 'gross_taxable',
    personalAllowance: null,
    allowanceNote:
      'No tax-free allowance. 20% on income up to the €44,000 standard-rate cut-off (single), 40% above. Tax credits below reduce the bill.',
    taper: null,
    bands: [
      { label: 'Standard rate (20%)', from: 0, to: 44000, rate: 0.20 },
      { label: 'Higher rate (40%)', from: 44000, to: null, rate: 0.40 },
    ],
    credits: [
      { name: 'Single Person Tax Credit', amount: 2000, note: 'Per individual; married couple €4,000.' },
      { name: 'Employee (PAYE) Tax Credit', amount: 2000, note: 'Full €2,000 where PAYE income ≥ €10,000.' },
    ],
    note: 'Single standard-rate cut-off €44,000 (2026). Married/two-income and single-parent bands differ (not modelled). Earned Income credit (€2,000) applies to self-employed instead of the PAYE credit.',
  },
  contributions: [
    {
      kind: 'progressive',
      name: 'PRSI (Class A)',
      exemptIfAtOrUnder: 18304,
      // Once weekly earnings exceed €352 (≈ €18,304/yr) PRSI applies to ALL pay.
      bands: [{ label: 'PRSI 4.2%', from: 0, to: null, rate: 0.042 }],
      note: 'Class A employee 4.2% on all reckonable pay (to 30 Sep 2026; 4.35% after). No PRSI on weekly pay ≤ €352. Uncapped.',
    },
    {
      kind: 'progressive',
      name: 'USC (Universal Social Charge)',
      exemptIfAtOrUnder: 13000,
      // If total income > €13,000, USC applies to the whole amount via these bands.
      bands: [
        { label: 'USC 0.5%', from: 0, to: 12012, rate: 0.005 },
        { label: 'USC 2%', from: 12012, to: 28700, rate: 0.02 },
        { label: 'USC 3%', from: 28700, to: 70044, rate: 0.03 },
        { label: 'USC 8%', from: 70044, to: null, rate: 0.08 },
      ],
      note: 'Fully exempt if total income ≤ €13,000. Over-70s / medical-card holders capped at 2% (not modelled); self-employed +3% over €100,000 (not modelled).',
    },
  ],
  citations: regionCitations('IE'),
  disclaimers: [
    {
      id: 'not_advice',
      text: 'Simplified model of Irish personal tax for 2026, not tax advice. Confirm with Revenue (revenue.ie).',
    },
    {
      id: 'prsi_mid_year_change',
      text: 'PRSI Class A is 4.2% until 30 Sep 2026 and 4.35% from 1 Oct 2026; an annual salary spanning both has a blended rate. 4.2% is used here.',
    },
    {
      id: 'status_based_bands',
      text: 'Bands and credit values modelled are for a single individual; married/jointly-assessed couples and single parents differ.',
    },
  ],
  simplifications: [
    'Single PAYE Class A individual only; no married/jointly-assessed or single-parent bands.',
    'Excludes reduced USC for over-70s/medical-card holders and the self-employed 3% USC surcharge over €100,000.',
    'Excludes PRSI classes other than A and the weekly PRSI tapered credit.',
    'Excludes additional credits/reliefs (Home Carer, Rent, Age, pension relief, medical expenses).',
    'PRSI floor treated as an annualised €18,304 (€352/week); PRSI is actually assessed per pay period.',
  ],
  confidence: 'high',
};
