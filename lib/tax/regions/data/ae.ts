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
import { regionCitations } from '../citations';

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
  citations: regionCitations('AE'),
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
