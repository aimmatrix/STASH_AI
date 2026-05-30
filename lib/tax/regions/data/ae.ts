// United Arab Emirates — no personal income tax. Informational model.
// Source: u.ae, tax.gov.ae (Federal Tax Authority), mof.gov.ae, gpssa.gov.ae.
// Verified 2026-05-30. See citations.
//
// The UAE levies NO personal income tax on individuals. Mandatory social-security
// (GPSSA pension) applies ONLY to UAE/GCC nationals — the large expatriate
// majority pay nothing and instead receive an end-of-service gratuity. So for the
// default resident (expat employee) net pay equals gross pay. We model that:
// type 'none', no contributions. The GPSSA regime is documented in citations/notes.

import type { RegionTaxModel } from '../types';

export const AE_TAX: RegionTaxModel = {
  code: 'AE',
  name: 'United Arab Emirates',
  currency: 'AED',
  flag: '🇦🇪',
  taxYearLabel: '2026',
  taxYearNote:
    'The UAE has no personal income tax. Figures in effect as of 2026-05-30. Circulated reports of a UAE personal income tax from 1 Jan 2026 are unverified and contradicted by official sources — the only confirmed 2026 federal changes are VAT and Tax Procedures Law amendments and revised FTA service fees.',
  noPersonalIncomeTax: true,
  incomeTax: {
    type: 'none',
    basis: 'na',
    personalAllowance: null,
    allowanceNote: 'Not applicable — the UAE does not tax personal income.',
    taper: null,
    bands: [],
    credits: [],
    note:
      'No personal income tax, no bands, no allowance, no credits. Salary, personal investment and personal real-estate income of individuals are entirely outside the tax net. A 9% federal Corporate Tax applies only to business profit (and to a self-employed natural person only on business turnover above AED 1,000,000/yr) — never to employment salary.',
  },
  // Empty: expatriate employees (the majority) pay no social security. GPSSA pension
  // applies only to UAE/GCC nationals (documented in citations/simplifications).
  contributions: [],
  citations: [
    {
      id: 'uae_income_tax_individuals',
      title: 'Income tax — The Official Portal of the UAE Government',
      url: 'https://u.ae/en/information-and-services/finance-and-investment/taxation/other-taxes/income-tax',
      section: 'Other taxes › Income tax',
      summary: 'The UAE Government portal states the UAE does not levy income tax on individuals — no personal income tax, bands, or allowance.',
    },
    {
      id: 'uae_taxation_overview',
      title: 'Taxation — The Official Platform of the UAE Government',
      url: 'https://u.ae/en/information-and-services/finance-and-investment/taxation',
      section: 'Finance and investment › Taxation',
      summary: 'No personal income tax. The UAE levies 5% VAT, excise tax on health-harmful goods, and a 9% corporate tax on business profit.',
    },
    {
      id: 'uae_corporate_tax_natural_person',
      title: 'Basis of Taxation — Natural Person (Federal Tax Authority)',
      url: 'https://tax.gov.ae/en/taxes/corporate.tax/corporate.tax.topics/basis.of.taxation.natural.person.aspx',
      section: 'Corporate Tax › Natural person',
      summary: 'Corporate Tax (0% to AED 375,000, 9% above) touches a natural person only on UAE business income above AED 1,000,000/yr turnover. Salary, personal investment and real-estate income are excluded.',
    },
    {
      id: 'uae_vat_mof',
      title: 'Value Added Tax (VAT) — UAE Ministry of Finance',
      url: 'https://mof.gov.ae/en/public-finance/tax/vat/',
      section: 'Tax › VAT',
      summary: 'VAT has applied since 1 Jan 2018 at a standard 5%. Mandatory registration threshold AED 375,000 of taxable supplies.',
    },
    {
      id: 'uae_gpssa_citizens_pension',
      title: 'Pensions and social security for UAE citizens (UAE Government Portal)',
      url: 'https://u.ae/en/information-and-services/jobs/working-in-uae-government-sector/pensions-and-social-security-for-uae-citizens',
      section: 'Pensions and social security',
      summary: 'GPSSA pension applies to UAE/GCC nationals: employee 5% (legacy 1999 law) or 11% (new entrants from Oct 2023). Expatriates are not covered and pay nothing.',
    },
    {
      id: 'uae_expat_no_pension',
      title: 'Pension schemes for expatriate workers (UAE Government Portal)',
      url: 'https://u.ae/en/information-and-services/moving-to-the-uae/expatriates-working-in-the-uae/pension-schemes-for-expatriate-workers',
      section: 'Expatriates › Pension schemes',
      summary: 'Expatriate (non-GCC) workers pay no social-security contributions; they receive an end-of-service gratuity (21 days/yr for years 1–5, 30 days/yr thereafter).',
    },
  ],
  disclaimers: [
    {
      id: 'no_personal_income_tax',
      text: 'The UAE has no personal income tax — no salary tax, bands, allowance, or credits. Net pay equals gross pay for the expatriate majority. Reports of a UAE personal income tax from 1 Jan 2026 are unverified and contradicted by official sources.',
    },
    {
      id: 'social_security_only_nationals',
      text: 'GPSSA pension contributions apply only to UAE/GCC nationals. Expatriate employees pay nothing and instead receive an end-of-service gratuity.',
    },
    {
      id: 'corporate_tax_not_personal',
      text: 'The 9% Corporate Tax is a business tax — it can touch a self-employed person only on business turnover above AED 1,000,000/yr, never on employment salary.',
    },
    {
      id: 'not_advice',
      text: 'Simplified policy summary, not tax advice. Free-zone regimes, treaties and individual circumstances vary. Confirm with the Federal Tax Authority (tax.gov.ae).',
    },
  ],
  simplifications: [
    'Does not model the 9% Corporate Tax for self-employed individuals with UAE business turnover above AED 1,000,000/yr.',
    'Does not model VAT (5%) or excise tax — these are consumption taxes, not income taxes.',
    'Does not model GPSSA pension for UAE/GCC nationals (employee 5% or 11%, with sector/cap variations) — net pay shown assumes an expatriate employee.',
    'Does not model end-of-service gratuity or municipality/housing fees.',
  ],
  confidence: 'high',
};
