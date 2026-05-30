// United States — federal personal income tax + FICA, tax year 2026 (single filer).
// Source: IRS Rev. Proc. 2025-32 / IR-2025-103; SSA 2026 COLA fact sheet.
// Verified 2026-05-30 against irs.gov and ssa.gov. See citations below.
//
// Federal only — state and local income tax is NOT modelled (see disclaimers).

import type { RegionTaxModel } from '../types';

export const US_TAX: RegionTaxModel = {
  code: 'US',
  name: 'United States',
  currency: 'USD',
  flag: '🇺🇸',
  taxYearLabel: '2026',
  taxYearNote:
    'Federal model only, single filer. Tax-year-2026 inflation-adjusted figures (IRS Rev. Proc. 2025-32, announced 2025-10-09 as IR-2025-103, reflecting the One Big Beautiful Bill). As of 2026-05-30 these are the figures in effect for 2026 income and payroll withholding.',
  incomeTax: {
    type: 'progressive',
    basis: 'above_allowance',
    personalAllowance: 16100,
    allowanceNote:
      'Standard deduction for a single filer (TY2026): $16,100. Brackets apply to taxable income after the standard deduction. MFJ $32,200 / HoH $24,150 not modelled.',
    taper: null,
    // Marginal brackets on TAXABLE income (single, TY2026).
    bands: [
      { label: '10%', from: 0, to: 12400, rate: 0.10 },
      { label: '12%', from: 12400, to: 50400, rate: 0.12 },
      { label: '22%', from: 50400, to: 105700, rate: 0.22 },
      { label: '24%', from: 105700, to: 201775, rate: 0.24 },
      { label: '32%', from: 201775, to: 256225, rate: 0.32 },
      { label: '35%', from: 256225, to: 640600, rate: 0.35 },
      { label: '37%', from: 640600, to: null, rate: 0.37 },
    ],
    credits: [],
    note: 'No structural flat credits modelled (Child Tax Credit, EITC, etc. are circumstantial).',
  },
  contributions: [
    {
      kind: 'flat',
      name: 'Social Security (OASDI)',
      rate: 0.062,
      floor: null,
      ceiling: 184500,
      note: 'Employee 6.2% on wages up to the 2026 wage base of $184,500 (max $11,439). Employer matches.',
    },
    {
      kind: 'flat',
      name: 'Medicare',
      rate: 0.0145,
      floor: null,
      ceiling: null,
      note: 'Employee 1.45% on all wages, no cap. Employer matches.',
    },
    {
      kind: 'flat',
      name: 'Additional Medicare Tax',
      rate: 0.009,
      floor: 200000,
      ceiling: null,
      note: '0.9% on wages above $200,000 (single/employer-withholding threshold). Employee only.',
    },
  ],
  citations: [
    {
      id: 'irs_2026_inflation_adjustments',
      title: 'IRS tax inflation adjustments for tax year 2026',
      url: 'https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill',
      section: 'Standard deduction; marginal rates',
      summary:
        'TY2026 single standard deduction $16,100. Single marginal rates: 10% to $12,400; 12% to $50,400; 22% to $105,700; 24% to $201,775; 32% to $256,225; 35% to $640,600; 37% above.',
    },
    {
      id: 'irs_rev_proc_2025_32',
      title: 'Rev. Proc. 2025-32 (TY2026 inflation adjustments)',
      url: 'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
      section: 'Tax rate tables; standard deduction',
      summary: 'Official revenue procedure setting the TY2026 brackets and standard deduction amounts.',
    },
    {
      id: 'irs_topic_751_fica_rates',
      title: 'Topic no. 751, Social Security and Medicare withholding rates',
      url: 'https://www.irs.gov/taxtopics/tc751',
      section: 'FICA withholding rates',
      summary:
        'Employee Social Security 6.2% up to the wage base; Medicare 1.45% on all wages; Additional Medicare 0.9% on wages over $200,000.',
    },
    {
      id: 'ssa_2026_cola_factsheet',
      title: '2026 Social Security Cost-of-Living Adjustment fact sheet',
      url: 'https://www.ssa.gov/news/en/cola/factsheets/2026.html',
      section: 'Maximum taxable earnings',
      summary: 'The 2026 Social Security wage base (taxable maximum) is $184,500, up from $176,100 in 2025.',
    },
    {
      id: 'irs_topic_560_additional_medicare',
      title: 'Topic no. 560, Additional Medicare Tax',
      url: 'https://www.irs.gov/taxtopics/tc560',
      section: 'Additional Medicare Tax',
      summary:
        'Additional Medicare Tax 0.9% on income above $200,000 single / $250,000 MFJ / $125,000 MFS; employers withhold over $200,000.',
    },
    {
      id: 'irs_federal_rates_brackets',
      title: 'Federal income tax rates and brackets',
      url: 'https://www.irs.gov/filing/federal-income-tax-rates-and-brackets',
      section: 'Rates and brackets',
      summary: 'Seven-bracket progressive structure (10–37%) applied to taxable income after the standard deduction.',
    },
  ],
  disclaimers: [
    {
      id: 'federal_only',
      text: 'Models US federal income tax plus federal FICA only. State and local income tax (0% in TX/FL/WA up to ~13.3% top in CA) is excluded, so real burdens can be materially higher.',
    },
    {
      id: 'single_filer_basis',
      text: 'Brackets and standard deduction are for a single filer. MFJ, MFS, HoH and surviving-spouse statuses differ.',
    },
    {
      id: 'not_advice',
      text: 'Educational estimate of published IRS/SSA figures, not tax advice. Verify with the IRS before relying on these numbers.',
    },
  ],
  simplifications: [
    'Excludes all state and local income taxes.',
    'Single-filer brackets and standard deduction only.',
    'Excludes itemized deductions, QBI/§199A, and the OBBB enhanced deductions (senior, tip, overtime, auto-loan interest).',
    'Excludes tax credits (Child Tax Credit, EITC, education credits).',
    'Excludes long-term capital gains/qualified dividend rates, the 3.8% NIIT, and the AMT.',
    'Self-employment (SECA, both FICA halves) is not modelled — employee-side shares only.',
  ],
  confidence: 'high',
};
