// Canada — FEDERAL personal income tax + CPP/CPP2/EI, tax year 2026 (single individual, employed).
// Source: Canada Revenue Agency (canada.ca) — federal rates, T4127 payroll formulas (122nd ed.),
// Basic Personal Amount, CPP/CPP2 and EI rates/maximums. Verified 2026-05-30.
//
// IMPORTANT — FEDERAL ONLY. Provincial/territorial income tax (which every resident also
// pays, and which adds materially to the real burden — e.g. Ontario, BC, Alberta, Quebec
// each have their own brackets and basic personal amounts) is NOT modelled here. See the
// strong disclaimer below.
//
// Two things shape the model:
//  1. The federal Basic Personal Amount (BPA) is legally a 14% NON-REFUNDABLE CREDIT, not a
//     deduction. We approximate it as a tax-free allowance (basis 'above_allowance'), which
//     shields income at the marginal rate rather than relieving it at 14%. This slightly
//     understates tax (documented as a simplification). The BPA also tapers for high earners:
//     it falls from its $16,452 max to a $14,829 floor over net income $181,440 → $258,482,
//     modelled with a UK-style allowance taper.
//  2. CPP/CPP2 and EI are NOT netted off the federal income-tax base in this estimate. (The
//     base CPP contribution historically earned a non-refundable credit and the "enhanced"
//     portion is deductible; we keep it simple and flag it.) So unlike Germany, there is no
//     incomeTaxOverride — the standard above_allowance path is correct here.

import type { RegionTaxModel } from '../types';
import { regionCitations } from '../citations';

// 2026 federal Basic Personal Amount: max $16,452 to net income $181,440, then withdrawn
// linearly to the $14,829 floor at $258,482. (BPA_MAX - BPA_FLOOR) / (HI - LO) per-unit.
const BPA_MAX = 16452;
const BPA_FLOOR = 14829;
const BPA_TAPER_LO = 181440;
const BPA_TAPER_HI = 258482;

export const CA_TAX: RegionTaxModel = {
  code: 'CA',
  name: 'Canada',
  currency: 'CAD',
  flag: '🇨🇦',
  taxYearLabel: '2026',
  taxYearNote:
    'FEDERAL income tax only, single individual, employed, for the 2026 calendar tax year (in effect as of 2026-05-30). Thresholds are indexed 2.0% over 2025 and the lowest federal rate was cut to 14% effective 1 January 2026 (from 15%). Provincial/territorial income tax is NOT included and adds materially to the real total.',
  incomeTax: {
    type: 'progressive',
    basis: 'above_allowance',
    personalAllowance: BPA_MAX,
    allowanceNote:
      'Federal Basic Personal Amount $16,452 (2026), approximated as a tax-free allowance. It is legally a 14% non-refundable credit, not a deduction, so this slightly understates tax. Tapers to a $14,829 floor over net income $181,440–$258,482.',
    // BPA reduces from its $16,452 max to its $14,829 floor over net income $181,440 → $258,482.
    // reducePerUnitOver = (16452 - 14829) / (258482 - 181440) = 1623 / 77042 ≈ 0.021066.
    taper: {
      threshold: BPA_TAPER_LO,
      reducePerUnitOver: (BPA_MAX - BPA_FLOOR) / (BPA_TAPER_HI - BPA_TAPER_LO),
      floor: BPA_FLOOR,
    },
    // 2026 federal marginal bands, applied to taxable income after the BPA allowance.
    bands: [
      { label: '14% basic rate', from: 0, to: 58523, rate: 0.14 },
      { label: '20.5% rate', from: 58523, to: 117045, rate: 0.205 },
      { label: '26% rate', from: 117045, to: 181440, rate: 0.26 },
      { label: '29% rate', from: 181440, to: 258482, rate: 0.29 },
      { label: '33% top rate', from: 258482, to: null, rate: 0.33 },
    ],
    credits: [],
    note:
      'Federal only. Bands $58,523 / $117,045 / $181,440 / $258,482 (indexed 2.0% over 2025); lowest rate 14% for 2026. BPA modelled as an allowance rather than a 14% credit. The Canada Employment Amount and other non-refundable credits are not modelled (so tax is, if anything, slightly understated for employees).',
  },
  contributions: [
    {
      kind: 'flat',
      name: 'CPP (base)',
      rate: 0.0595,
      // Base is min(income, YMPE 74,600) - basic exemption 3,500.
      floor: 3500,
      ceiling: 74600,
      note: 'Employee Canada Pension Plan 5.95% on pensionable earnings between the $3,500 basic exemption and the YMPE of $74,600 (2026). Max employee $4,230.45. Employer matches; self-employed pay 11.90% (not modelled).',
    },
    {
      kind: 'flat',
      name: 'CPP2',
      rate: 0.04,
      // Second additional CPP: applies between YMPE 74,600 and YAMPE 85,000.
      floor: 74600,
      ceiling: 85000,
      note: 'Second additional CPP 4% on earnings between the YMPE ($74,600) and the YAMPE second ceiling ($85,000) for 2026. Max employee CPP2 $416.00. Employer matches; self-employed pay 8% (not modelled).',
    },
    {
      kind: 'flat',
      name: 'Employment Insurance (EI)',
      rate: 0.0163,
      floor: null,
      // Capped at the 2026 maximum insurable earnings.
      ceiling: 68900,
      note: 'Employee EI premium $1.63 per $100 (1.63%) of insurable earnings up to the 2026 maximum insurable earnings of $68,900. Max annual employee premium $1,123.07. Quebec differs ($1.30 per $100 due to the QPIP reduction) — not modelled.',
    },
  ],
  citations: regionCitations('CA'),
  disclaimers: [
    {
      id: 'federal_only',
      text: 'Federal income tax only. Provincial/territorial income tax is excluded and varies a lot by province — it typically adds several thousand dollars a year (e.g. Ontario, Quebec, BC and Alberta each have their own rates, brackets and basic personal amounts). Your real total tax will be materially higher than shown.',
    },
    {
      id: 'bpa_credit_approximation',
      text: 'The federal Basic Personal Amount is legally a 14% non-refundable tax credit, not a deduction. Modelling it as a tax-free allowance is an approximation that slightly understates federal tax (the allowance shields income at the marginal rate, whereas the credit only relieves it at 14%).',
    },
    {
      id: 'sources_cross_verified',
      text: 'canada.ca blocked direct automated fetch during research, so the official CRA figures (rates, BPA, CPP/CPP2, EI) were cross-verified against secondary sources. They are believed accurate for 2026 but should be confirmed against canada.ca before relying on them.',
    },
    {
      id: 'quebec_differences',
      text: 'Quebec residents differ materially: QPP replaces CPP, QPIP applies, and the EI rate is lower ($1.30 per $100). Quebec also levies its own provincial income tax. None of these Quebec-specific differences are modelled.',
    },
    {
      id: 'not_advice',
      text: 'Educational estimate of published CRA figures, not tax advice. Confirm with the CRA or a qualified tax professional before relying on these numbers.',
    },
  ],
  simplifications: [
    'Federal income tax only — provincial/territorial income tax is not modelled.',
    'Basic Personal Amount modelled as a tax-free allowance rather than a 14% non-refundable credit (slightly understates federal tax).',
    'CPP/CPP2 and EI are NOT deducted from the federal tax base; the base-CPP non-refundable credit and the enhanced-CPP deduction are not modelled.',
    'BPA high-income taper modelled, but the resulting ~29.29% effective marginal rate in the $181,440–$258,482 band (from withdrawing the BPA enhancement at 14%) is not modelled.',
    'Canada Employment Amount and other non-refundable credits (age, pension, etc.) not modelled.',
    'CPP/CPP2 and EI shown at employee rates only; employer contributions and self-employed doubling (CPP 11.90% + CPP2 8%, no EI) not modelled.',
    'Quebec QPP/QPIP differences and the lower Quebec EI rate not modelled.',
  ],
  confidence: 'medium',
};
