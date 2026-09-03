// United Kingdom — CHAT-ONLY region model.
//
// The UK take-home *calculator* is the bespoke pence/basis-point engine in
// lib/tax/ukTaxCalculator.ts (student loans, marriage allowance, Class 1 vs
// Class 4 NI, trading allowance). resolveTaxJurisdiction('GB') therefore still
// returns { kind: 'uk' } and this model is deliberately NOT registered in
// DIRECT_MODELS / EUROPE_MODELS / ALL_REGION_MODELS — the generic region engine
// must never run it.
//
// What it IS for: giving the merged tax chat (app/region-tax-chat.tsx +
// lib/tax/regions/chat.ts) a UK entry point, so there is one chat screen and
// one chat client instead of two. The chat only reads name / taxYearLabel /
// flag / citations / disclaimers, and citations come straight from the single
// shared HMRC library so client links and the server's [ref:id] tokens can
// never drift apart.
//
// Every number below is derived from lib/tax/brackets.ts — no figure is
// restated here.

import { UK_TAX_2026_27, UK_TAX_YEAR_LABEL } from '../../brackets';
import { UK_TAX_DISCLAIMERS } from '../../compliance';
import { regionCitations } from '../citations';
import type { RegionTaxModel, TaxBand } from '../types';

const penceToPounds = (pence: number) => pence / 100;

const PERSONAL_ALLOWANCE = penceToPounds(UK_TAX_2026_27.personalAllowancePence);

/**
 * The UK engine expresses band ceilings as amounts ABOVE the personal allowance
 * (basis 'above_allowance'), which is exactly what the generic TaxBand shape
 * wants. Rates are basis points there, fractions here.
 */
const BANDS: TaxBand[] = UK_TAX_2026_27.englandWalesNorthernIrelandBands.map((band, index, all) => ({
  label: band.label,
  from: index === 0 ? 0 : penceToPounds(all[index - 1].upperPence ?? 0),
  to: band.upperPence === null ? null : penceToPounds(band.upperPence),
  rate: band.rateBasisPoints / 10_000,
}));

const CLASS_1 = UK_TAX_2026_27.nationalInsurance.class1;

export const GB_CHAT_MODEL: RegionTaxModel = {
  code: 'GB',
  name: 'United Kingdom',
  currency: 'GBP',
  flag: '🇬🇧',
  taxYearLabel: UK_TAX_YEAR_LABEL,
  taxYearNote:
    `UK tax year ${UK_TAX_YEAR_LABEL} (6 April 2026 to 5 April 2027). England, Wales and ` +
    'Northern Ireland bands; Scottish taxpayers use the separate Scottish rates set by the ' +
    'Scottish Parliament. Take-home numbers come from the bespoke UK calculator, not this model.',
  incomeTax: {
    type: 'progressive',
    basis: 'above_allowance',
    personalAllowance: PERSONAL_ALLOWANCE,
    allowanceNote:
      `Standard personal allowance £${PERSONAL_ALLOWANCE.toLocaleString('en-GB')}, tapered by £1 ` +
      'for every £2 of adjusted net income over £100,000 (nil at £125,140).',
    taper: {
      threshold: penceToPounds(UK_TAX_2026_27.personalAllowanceTaperThresholdPence),
      reducePerUnitOver: 0.5,
      floor: 0,
    },
    bands: BANDS,
    credits: [],
    note: 'Display only — the UK take-home figures come from lib/tax/ukTaxCalculator.ts.',
  },
  contributions: [
    {
      kind: 'flat',
      name: 'National Insurance (Class 1, main rate)',
      rate: CLASS_1.mainRateBasisPoints / 10_000,
      floor: penceToPounds(CLASS_1.primaryThresholdPence),
      ceiling: penceToPounds(CLASS_1.upperEarningsLimitPence),
      note: 'Employee Class 1 NI between the primary threshold and the upper earnings limit.',
    },
    {
      kind: 'flat',
      name: 'National Insurance (Class 1, above UEL)',
      rate: CLASS_1.additionalRateBasisPoints / 10_000,
      floor: penceToPounds(CLASS_1.upperEarningsLimitPence),
      ceiling: null,
      note: 'Employee Class 1 NI above the upper earnings limit.',
    },
  ],
  // Same rule as every other region: citations are DERIVED from the server
  // knowledge entry, never restated. REGION_TAX_KNOWLEDGE.GB.refs is itself
  // mapped from HMRC_REFERENCE_DOCS, so the HMRC library remains the root source.
  citations: regionCitations('GB'),
  disclaimers: [
    { id: 'not_advice', text: UK_TAX_DISCLAIMERS.not_advice.text },
    { id: 'ni_assumptions', text: UK_TAX_DISCLAIMERS.ni_assumptions.text },
    { id: 'scotland_unsupported', text: UK_TAX_DISCLAIMERS.scotland_unsupported.text },
  ],
  simplifications: [
    'England, Wales and Northern Ireland bands only — Scottish Income Tax has its own bands and rates.',
    'Take-home estimates come from the bespoke UK calculator (pension, student loan, marriage allowance, trading allowance); this model exists so the tax chat has a UK entry point.',
  ],
  confidence: 'high',
};
