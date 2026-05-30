// Ireland — income tax + USC + PRSI, tax year 2026 (single PAYE employee).
// Source: revenue.ie (tax relief charts, USC, employee tax credit), gov.ie (PRSI Class A).
// Verified 2026-05-30. See citations.
//
// Ireland has no tax-free allowance: it uses tax CREDITS that reduce the bill.
// A single PAYE employee gets the Single Person credit (€2,000) + Employee/PAYE
// credit (€2,000) = €4,000, so income tax only bites once the 20%-band tax
// exceeds €4,000 (≈ the first €20,000 of income).

import type { RegionTaxModel } from '../types';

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
  citations: [
    {
      id: 'revenue_tax_relief_charts',
      title: 'Tax rates, bands and reliefs',
      url: 'https://www.revenue.ie/en/personal-tax-credits-reliefs-and-exemptions/tax-relief-charts/index.aspx',
      section: 'Rate bands and personal credits 2026',
      summary:
        '2026 single standard-rate cut-off €44,000 @ 20%, balance @ 40%. Personal credits: Single €2,000, Married €4,000, Employee (PAYE) €2,000, Earned Income €2,000.',
    },
    {
      id: 'revenue_usc_standard_rates',
      title: 'Standard rates and thresholds of USC',
      url: 'https://www.revenue.ie/en/jobs-and-pensions/usc/standard-rates-thresholds.aspx',
      section: 'USC rates 2026',
      summary: '2026 USC: 0.5% to €12,012; 2% to €28,700; 3% to €70,044; 8% above. Exempt if income ≤ €13,000.',
    },
    {
      id: 'revenue_employee_tax_credit',
      title: 'Employee Tax Credit',
      url: 'https://www.revenue.ie/en/personal-tax-credits-reliefs-and-exemptions/income-and-employment/employee-tax-credit/index.aspx',
      section: 'Employee (PAYE) Tax Credit',
      summary: 'Max €2,000 for 2026, full where PAYE income ≥ €10,000; below that capped at 20% of PAYE income.',
    },
    {
      id: 'gov_prsi_class_a',
      title: 'PRSI Class A Rates',
      url: 'https://www.gov.ie/en/publication/ffa563-prsi-class-a-rates/',
      section: 'Class A employee rates 2026',
      summary: 'Class A employee PRSI 4.2% (1 Oct 2025–30 Sep 2026), rising to 4.35% from 1 Oct 2026. No PRSI on weekly pay ≤ €352; no ceiling.',
    },
    {
      id: 'revenue_budget_2026_summary',
      title: 'Budget 2026 Summary (Revenue)',
      url: 'https://www.revenue.ie/en/corporate/press-office/budget-information/current-year/budget-summary.pdf',
      section: 'Budget 2026 income tax, USC, PRSI',
      summary: 'Confirms 2026 bands/credits held at 2025 levels, USC 2% band widened to €28,700, USC exemption €13,000, PRSI rising to 4.35% from 1 Oct 2026.',
    },
  ],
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
