// Spain — IRPF (general scale) + employee social security, tax year 2026 (single employee).
// Re-verified 2026-09-02 against agenciatributaria.gob.es and boe.es.
//
// Sourcing note: the Agencia Tributaria publishes its practical manual one year in
// arrears, so the newest official IRPF manual is still "Manual Renta 2025". The scale
// below is carried forward to 2026 because BOE-A-2026-991 (Ley 9/2025 de Medidas
// Fiscales y Administrativas para 2026) leaves the STATE general scale untouched — it
// only adds a deflation mechanism for La Rioja's own regional scale.
// The 2026 employee social-security rates and the maximum base ARE natively 2026:
// BOE-A-2026-7296 (Orden PJC/297/2026, de 30 de marzo).
//
// Three things drive the Spanish modelling, all handled in incomeTaxOverride/creditsOverride:
//  1. Employee social security IS deductible from the IRPF base. So is the flat €2,000
//     "otros gastos deducibles" (art. 19.2.f LIRPF) that every employee gets, plus the
//     income-dependent "reducción por obtención de rendimientos del trabajo". The taxable
//     base is gross MINUS all three — taxing raw gross overstates IRPF by ~€600/yr at €30k.
//  2. The €5,550 "mínimo del contribuyente" is NOT a tax-free band. Spain applies the scale
//     to the full base AND separately to the minimum, then subtracts the second from the
//     first — so the relief is delivered at the lowest (19%) bracket rate, not the marginal
//     rate. We model that exact mechanism via creditsOverride (subtract barème(5,550)).
//  3. The aggregated 19/24/30/37/45/47% scale = state escala + the default supplementary
//     regional escala. Each autonomous community sets its own regional half, so real rates
//     and the regional minimum vary by region (see disclaimers/simplifications).

import type { RegionTaxModel } from '../types';
import { regionCitations } from '../citations';

// 2026 employee social-security rates (Régimen General, permanent contract) + annual ceiling.
// All five figures verified in BOE-A-2026-7296 (Orden PJC/297/2026). Only the MEI rate
// and the maximum base moved for 2026 — MEI ramps up every year by design.
const SS_COMMON_RATE = 0.047; // contingencias comunes (worker share; total 28.30%, empresa 23.60%)
const SS_UNEMPLOYMENT_RATE = 0.0155; // desempleo, permanent contract (worker share; total 7.05%)
const SS_TRAINING_RATE = 0.001; // formación profesional (worker share; total 0.70%)
const SS_MEI_RATE = 0.0015; // MEI (worker share; total 0.90% for 2026, empleador 0.75%) — was 0.13%
const SS_EMPLOYEE_RATE = SS_COMMON_RATE + SS_UNEMPLOYMENT_RATE + SS_TRAINING_RATE + SS_MEI_RATE; // 0.0650
const SS_CEILING = 61214.4; // maximum annual base (€5,101.20/mo × 12), Orden PJC/297/2026 art. 2.1

// Flat employee expense deduction every employee gets (art. 19.2.f LIRPF).
const OTROS_GASTOS_DEDUCIBLES = 2000;

// Personal minimum (mínimo del contribuyente), applied via the scale, not as an income deduction.
const MINIMO_CONTRIBUYENTE = 5550;

// The aggregated general IRPF scale (state + default supplementary regional), as marginal bands.
const IRPF_BANDS = [
  { label: 'First bracket (19%)', from: 0, to: 12450, rate: 0.19 },
  { label: 'Second bracket (24%)', from: 12450, to: 20200, rate: 0.24 },
  { label: 'Third bracket (30%)', from: 20200, to: 35200, rate: 0.3 },
  { label: 'Fourth bracket (37%)', from: 35200, to: 60000, rate: 0.37 },
  { label: 'Fifth bracket (45%)', from: 60000, to: 300000, rate: 0.45 },
  { label: 'Top bracket (47%)', from: 300000, to: null as number | null, rate: 0.47 },
];

/** Sum the marginal IRPF scale for a given base (major euros). Used for both the full base
 *  and, separately, the €5,550 minimum — the difference is the income tax (cuota líquida). */
function barème(base: number): number {
  const income = Math.max(0, base);
  let total = 0;
  for (const band of IRPF_BANDS) {
    const upper = band.to ?? Number.POSITIVE_INFINITY;
    total += Math.max(0, Math.min(income, upper) - band.from) * band.rate;
  }
  return total;
}

/** Employee social security: 6.50% of the base, capped at the €61,214.40 annual maximum base. */
function employeeSocialSecurity(gross: number): number {
  return SS_EMPLOYEE_RATE * Math.min(Math.max(0, gross), SS_CEILING);
}

/**
 * "Reducción por obtención de rendimientos del trabajo" (art. 20 LIRPF), income-dependent.
 *
 * ⚠ CARRIED FORWARD FROM 2025, NOT RE-VERIFIED FOR 2026. The Agencia Tributaria has not
 * published a 2026 manual, and no 2026 figure for this reduction was found on an official
 * source, so the 2025 thresholds are kept rather than guessed. Re-check when the Manual
 * Renta 2026 is published.
 * RNT = net work income = gross − employee SS − €2,000 gastos deducibles.
 *   RNT ≤ 14,852           → 7,302
 *   14,852 < RNT ≤ 17,673.52 → 7,302 − 1.75 × (RNT − 14,852)
 *   17,673.52 < RNT ≤ 19,747.5 → 2,364.34 − 1.14 × (RNT − 17,673.52)
 *   RNT > 19,747.5         → 0
 * (Assumes no other income > €6,500, the qualifying condition.)
 */
function earnedIncomeReduction(netWorkIncome: number): number {
  const rnt = Math.max(0, netWorkIncome);
  if (rnt <= 14852) return 7302;
  if (rnt <= 17673.52) return Math.max(0, 7302 - 1.75 * (rnt - 14852));
  if (rnt <= 19747.5) return Math.max(0, 2364.34 - 1.14 * (rnt - 17673.52));
  return 0;
}

/** Taxable base (base liquidable general): gross − SS − €2,000 gastos − earned-income reduction. */
function taxableBase(gross: number): number {
  const ss = employeeSocialSecurity(gross);
  const netWorkIncome = Math.max(0, gross - ss - OTROS_GASTOS_DEDUCIBLES);
  const reduction = earnedIncomeReduction(netWorkIncome);
  return Math.max(0, netWorkIncome - reduction);
}

export const ES_TAX: RegionTaxModel = {
  code: 'ES',
  name: 'Spain',
  currency: 'EUR',
  flag: '🇪🇸',
  taxYearLabel: '2026',
  taxYearNote:
    'IRPF calendar tax year 2026 (income earned 1 Jan–31 Dec 2026), verified 2026-09-02. Single individual, employed (Régimen General, permanent contract). Social-security rates and the €5,101.20/month maximum base are the native 2026 figures from Orden PJC/297/2026. The general scale is carried forward from the Manual Renta 2025 because Ley 9/2025 (BOE-A-2026-991) does not change the state scale for 2026 and no 2026 manual has been published yet. Uses the AGGREGATED general scale (state + default supplementary regional); the regional half varies by autonomous community.',
  incomeTax: {
    type: 'progressive',
    basis: 'gross_taxable',
    personalAllowance: null,
    allowanceNote:
      'No simple tax-free band. The €5,550 mínimo del contribuyente is applied via the scale (barème(base) − barème(5,550)), so relief is given at the 19% bottom rate, not the marginal rate. Employee social security, a flat €2,000 expense deduction and the income-dependent earned-income reduction are netted off the base inside incomeTaxOverride.',
    taper: null,
    // Aggregated general scale (state escala + default supplementary regional escala): the
    // commonly cited 19/24/30/37/45/47% marginal rates. Real tax comes from incomeTaxOverride.
    bands: [
      { label: 'First bracket (19%)', from: 0, to: 12450, rate: 0.19 },
      { label: 'Second bracket (24%)', from: 12450, to: 20200, rate: 0.24 },
      { label: 'Third bracket (30%)', from: 20200, to: 35200, rate: 0.3 },
      { label: 'Fourth bracket (37%)', from: 35200, to: 60000, rate: 0.37 },
      { label: 'Fifth bracket (45%)', from: 60000, to: 300000, rate: 0.45 },
      { label: 'Top bracket (47%)', from: 300000, to: null, rate: 0.47 },
    ],
    credits: [],
    // Personal minimum delivered at the bottom-bracket rate: subtract the scale applied to €5,550.
    // The engine caps this at tax owed. incomeTaxBeforeCredits already = barème(taxable base).
    creditsOverride: () => barème(MINIMO_CONTRIBUYENTE),
    note: 'IRPF = barème(gross − SS − €2,000 − earned-income reduction) − barème(€5,550). Bands are the aggregated general scale; regional communities vary the regional half.',
  },
  // The engine passes GROSS here (basis 'gross_taxable' → taxableForBands = gross), so the
  // override nets SS + €2,000 gastos + earned-income reduction off itself, mirroring de.ts.
  // incomeTaxBeforeCredits = barème(taxable base); creditsOverride then subtracts barème(€5,550).
  incomeTaxOverride: (gross) => barème(taxableBase(gross)),
  contributions: [
    {
      kind: 'flat',
      name: 'Contingencias comunes (common contingencies)',
      rate: SS_COMMON_RATE,
      ceiling: SS_CEILING,
      note: 'Employee 4.70% (total 28.30%, employer 23.60%) on the contribution base, capped at €5,101.20/mo = €61,214.40/yr (2026). Pensions, sickness.',
    },
    {
      kind: 'flat',
      name: 'Desempleo (unemployment, permanent contract)',
      rate: SS_UNEMPLOYMENT_RATE,
      ceiling: SS_CEILING,
      note: 'Employee 1.55% for permanent contracts (total 7.05%, employer 5.50%). Temporary contracts pay 1.60%. Same €61,214.40/yr cap.',
    },
    {
      kind: 'flat',
      name: 'Formación profesional (vocational training)',
      rate: SS_TRAINING_RATE,
      ceiling: SS_CEILING,
      note: 'Employee 0.10% (total 0.70%, employer 0.60%). Same €61,214.40/yr cap.',
    },
    {
      kind: 'flat',
      name: 'MEI (Mecanismo de Equidad Intergeneracional)',
      rate: SS_MEI_RATE,
      ceiling: SS_CEILING,
      note: 'Pension solidarity surcharge, employee 0.15% (total 0.90% for 2026, employer 0.75%). Same €61,214.40/yr cap. The MEI rate rises each year by statute.',
    },
  ],
  citations: regionCitations('ES'),
  disclaimers: [
    {
      id: 'not_advice',
      text: 'Simplified model for estimation, not tax advice. Spanish IRPF is jointly administered by the state and the autonomous communities; consult the Agencia Tributaria or a tax adviser for an individual situation.',
    },
    {
      id: 'regional_variation',
      text: 'The marginal rates shown use the DEFAULT/supplementary regional scale. Actual rates, bracket thresholds and the regional personal minimum differ by autonomous community (e.g. Madrid, Andalucía and Valencia cut rates; Catalonia raised top rates). The Basque Country and Navarra run wholly separate foral IRPF systems not covered here.',
    },
    {
      id: 'minimum_mechanism',
      text: 'The €5,550 personal minimum is not a flat tax-free band. Spain taxes the full base and the minimum separately on the scale and subtracts the latter, so the relief is delivered at the 19% bottom rate, not the marginal rate.',
    },
    {
      id: 'carried_forward_figures',
      text: 'The IRPF scale, the €5,550 personal minimum and the earned-income reduction are carried forward from the 2025 official manual — the Agencia Tributaria publishes its practical manual a year in arrears, and Ley 9/2025 does not change the state scale for 2026. Social-security rates and the maximum base are the native 2026 figures.',
    },
    {
      id: 'liquidation_not_withholding',
      text: 'This estimates the final annual IRPF liability (cuota líquida), not the monthly payroll withholding (retención), which an employer may set slightly higher or lower and which varies by region and family circumstances.',
    },
  ],
  simplifications: [
    'Models only the aggregated GENERAL scale using default state + supplementary regional rates (19/24/30/37/45/47%); does not model the 15 distinct common-regime autonomous-community scales, which change rates, thresholds and the regional personal minimum.',
    'Excludes the Basque Country and Navarra, which run entirely separate foral (provincial) IRPF systems.',
    'Excludes the separate SAVINGS-income scale (base del ahorro: 19/21/23/27/30% aggregated, for interest, dividends and capital gains).',
    'The €5,550 personal minimum is modelled exactly (scale applied to it and subtracted), but age increments (+€1,150 over 65, +€1,400 over 75) and family minimums (descendants, ascendants, disability) are not modelled.',
    'Models the flat €2,000 otros gastos deducibles and the income-dependent earned-income reduction (max €7,302), but assumes no other income > €6,500 (the qualifying condition) and omits the geographic-mobility / disability uplifts to the €2,000.',
    'Excludes joint-filing (tributación conjunta) reductions, and all regional/state deductions and credits (housing, maternity, donations, etc.).',
    'Omits the "cotización adicional de solidaridad" (Ley 21/2021, in force since 1 Jan 2025), charged on pay ABOVE the €5,101.20/month maximum base in three tranches — 2026 total rates 1.15% (to €5,611.32/mo), 1.25% (to €7,651.80/mo) and 1.46% (above), split employer/employee in the common-contingencies proportion, so the EMPLOYEE share is only 0.19% / 0.21% / 0.24% of the excess. Take-home above the ceiling is therefore estimated a few euros high; the rates ramp up annually until 2045.',
    'Social security: employee-side only; uses the permanent-contract unemployment rate (1.55%; temporary 1.60%); applies the €61,214.40/yr maximum base but omits monthly minimum bases by professional category; excludes employer contributions and FOGASA (employer-only).',
  ],
  confidence: 'high',
};
