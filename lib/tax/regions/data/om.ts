// Oman — no personal income tax in 2026. Informational model.
// Sources: taxoman.gov.om (Oman Tax Authority), taxsummaries.pwc.com (PwC), ey.com.
// Verified 2026-06-03. See citations.
//
// Oman levies NO personal income tax on individuals as of 2026 — like the other
// GCC states, salary and personal income are entirely outside the tax net, so the
// default resident's net pay equals gross pay. We model that: type 'none', no
// contributions. The PASI social-insurance scheme applies only to Omani/GCC
// nationals; the expatriate majority pay nothing and receive an end-of-service
// gratuity (mirroring the UAE model).
//
// NOTE — a personal income tax is COMING but is NOT yet in effect: Royal Decree
// No. 56/2025 (issued 22 June 2025) introduces a flat 5% tax on a natural person's
// annual income above OMR 42,000, effective 1 January 2028 (Oman would be the
// first GCC state with a personal income tax). It must NOT be applied to 2026
// figures; re-verify before 2028 when the Executive Regulations define brackets,
// deductions and filing rules.

import type { RegionTaxModel } from '../types';

export const OM_TAX: RegionTaxModel = {
  code: 'OM',
  name: 'Oman',
  currency: 'OMR',
  flag: '🇴🇲',
  taxYearLabel: '2026',
  taxYearNote:
    'Oman has no personal income tax in effect for 2026, so net pay equals gross pay. A 5% personal income tax on annual income above OMR 42,000 (Royal Decree No. 56/2025) takes effect 1 January 2028 — it is not modelled here. VAT (5%, Royal Decree No. 121/2020, in force since 16 April 2021) is an indirect consumption tax, not an income tax.',
  noPersonalIncomeTax: true,
  incomeTax: {
    type: 'none',
    basis: 'na',
    personalAllowance: null,
    allowanceNote: 'Not applicable — Oman does not tax personal income in 2026.',
    taper: null,
    bands: [],
    credits: [],
    note:
      'No personal income tax in 2026: no bands, no allowance, no credits. Salary, wages and personal investment income of individuals are outside the tax net. A 5% personal income tax on annual income above OMR 42,000 takes effect 1 January 2028 (Royal Decree No. 56/2025) and is intentionally not applied to 2026 figures.',
  },
  // Empty: PASI social insurance applies only to Omani/GCC nationals; the
  // expatriate majority pay nothing and instead receive an end-of-service gratuity.
  contributions: [],
  citations: [
    {
      id: 'oman_pit_law_taxoman',
      title: 'Issuance of Personal Income Tax (PIT) Law — Oman Tax Authority',
      url: 'https://tms.taxoman.gov.om/portal/w/issuance-of-personal-income-tax-pit-law',
      section: 'Issuance of Personal Income Tax Law',
      summary:
        'The Oman Tax Authority confirms Royal Decree No. 56/2025 imposes a 5% tax on a natural person whose total annual income exceeds OMR 42,000, entering into force at the beginning of 2028 — so no personal income tax applies before then.',
    },
    {
      id: 'pwc_oman_individual_income_tax',
      title: 'Oman — Individual — Taxes on personal income (PwC Worldwide Tax Summaries)',
      url: 'https://taxsummaries.pwc.com/oman/individual/taxes-on-personal-income',
      section: 'Individual > Taxes on personal income',
      summary:
        'PwC confirms there is currently no personal income tax in Oman; a PIT is effective 1 January 2028 with a 5% rate on annual income above the OMR 42,000 threshold.',
    },
    {
      id: 'pwc_oman_vat_other_taxes',
      title: 'Oman — Corporate — Other taxes (PwC Worldwide Tax Summaries)',
      url: 'https://taxsummaries.pwc.com/oman/corporate/other-taxes',
      section: 'Other taxes > Value-added tax (VAT)',
      summary:
        'Oman implemented VAT under Royal Decree No. 121/2020 with effect from 16 April 2021 at a standard rate of 5%, consistent with the GCC Unified VAT Agreement.',
    },
    {
      id: 'ey_oman_pit_2028',
      title: 'Oman to introduce personal income tax from January 2028 (EY Global Tax Alert)',
      url: 'https://www.ey.com/en_gl/technical/tax-alerts/oman-to-introduce-personal-income-tax-from-january-2028',
      section: 'Personal income tax announcement',
      summary:
        'EY reports Oman issued Royal Decree No. 56/2025 on 22 June 2025 introducing a 5% personal income tax on individuals earning more than OMR 42,000 annually, effective 1 January 2028 — the first such regime in the GCC.',
    },
  ],
  disclaimers: [
    {
      id: 'no_personal_income_tax',
      text: 'Oman has no personal income tax in effect for 2026 — no salary tax, bands, allowance, or credits. Net pay equals gross pay. A 5% tax on annual income above OMR 42,000 (Royal Decree No. 56/2025) takes effect 1 January 2028 and is not applied here.',
    },
    {
      id: 'social_security_only_nationals',
      text: 'PASI social-insurance contributions apply only to Omani (and reciprocally GCC) nationals. Expatriate employees — the majority of the workforce — pay no social security and instead receive an end-of-service gratuity.',
    },
    {
      id: 'vat_not_income_tax',
      text: 'The 5% VAT (in force since 16 April 2021) is an indirect consumption tax borne when spending, not a deduction from income. It is not modelled in take-home pay.',
    },
    {
      id: 'not_tax_advice',
      text: 'Simplified policy summary, not tax advice. Free-zone rules, treaties, the forthcoming 2028 personal income tax regulations and individual circumstances vary. Confirm with the Oman Tax Authority (taxoman.gov.om).',
    },
  ],
  simplifications: [
    'Does not model the 5% personal income tax on annual income above OMR 42,000 (Royal Decree No. 56/2025) because it does not take effect until 1 January 2028 — re-verify before then once the Executive Regulations are issued.',
    'Does not model VAT (5% standard rate) or excise tax — these are indirect consumption taxes, not income taxes.',
    'Does not model PASI social-insurance contributions for Omani/GCC nationals — net pay shown assumes an expatriate employee, who pays none.',
    'Does not model end-of-service gratuity for expatriates.',
  ],
  confidence: 'high',
};
