// Spain — IRPF (general scale) + employee social security, tax year 2025 (single employee).
// Source: Agencia Tributaria Manual Renta 2025 (escala estatal + autonómica, mínimo del
// contribuyente, reducción/gastos por rendimientos del trabajo); BOE Orden PJC/178/2025 and
// Seguridad Social rate tables for the 2025 contribution rates and maximum base.
// Verified 2026-05-30 against agenciatributaria.gob.es, boe.es and seg-social.es. See citations.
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

// 2025 employee social-security rates (Régimen General, permanent contract) + annual ceiling.
const SS_COMMON_RATE = 0.047; // contingencias comunes (worker share; total 28.30%)
const SS_UNEMPLOYMENT_RATE = 0.0155; // desempleo, permanent contract (worker share; total 7.05%)
const SS_TRAINING_RATE = 0.001; // formación profesional (worker share; total 0.70%)
const SS_MEI_RATE = 0.0013; // MEI / Mecanismo de Equidad Intergeneracional (worker share; total 0.80%)
const SS_EMPLOYEE_RATE = SS_COMMON_RATE + SS_UNEMPLOYMENT_RATE + SS_TRAINING_RATE + SS_MEI_RATE; // 0.0648
const SS_CEILING = 58914; // maximum annual contribution base (€4,909.50/mo × 12), Orden PJC/178/2025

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

/** Employee social security: 6.48% of the base, capped at the €58,914 annual maximum base. */
function employeeSocialSecurity(gross: number): number {
  return SS_EMPLOYEE_RATE * Math.min(Math.max(0, gross), SS_CEILING);
}

/**
 * 2025 "reducción por obtención de rendimientos del trabajo" (art. 20 LIRPF), income-dependent.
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
  taxYearLabel: '2025',
  taxYearNote:
    'IRPF calendar tax year 2025 (income earned 1 Jan–31 Dec 2025), the year in effect as of 2026-05-30; its return (Renta 2025) is filed 8 Apr–30 Jun 2026 per the Agencia Tributaria Manual Renta 2025. Single individual, employed (Régimen General, permanent contract). Uses the AGGREGATED general scale (state + default supplementary regional); the regional half varies by autonomous community.',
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
      note: 'Employee 4.70% (total 28.30%, employer 23.60%) on the contribution base, capped at €4,909.50/mo = €58,914/yr (2025). Pensions, sickness.',
    },
    {
      kind: 'flat',
      name: 'Desempleo (unemployment, permanent contract)',
      rate: SS_UNEMPLOYMENT_RATE,
      ceiling: SS_CEILING,
      note: 'Employee 1.55% for permanent contracts (total 7.05%, employer 5.50%). Temporary contracts pay 1.60%. Same €58,914/yr cap.',
    },
    {
      kind: 'flat',
      name: 'Formación profesional (vocational training)',
      rate: SS_TRAINING_RATE,
      ceiling: SS_CEILING,
      note: 'Employee 0.10% (total 0.70%, employer 0.60%). Same €58,914/yr cap.',
    },
    {
      kind: 'flat',
      name: 'MEI (Mecanismo de Equidad Intergeneracional)',
      rate: SS_MEI_RATE,
      ceiling: SS_CEILING,
      note: 'Pension solidarity surcharge, employee 0.13% (total 0.80% for 2025, employer 0.67%). Same €58,914/yr cap.',
    },
  ],
  citations: [
    {
      id: 'irpf_escala_estatal_2025',
      title: 'Agencia Tributaria — Manual Renta 2025: Gravamen estatal (escala general estatal)',
      url: 'https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-practicos/irpf-2025/c15-calculo-impuesto-determinacion-cuotas-integras/gravamen-base-liquidable-general/gravamen-estatal.html',
      section: 'Cap. 15 — Gravamen de la base liquidable general: gravamen estatal',
      summary:
        'State general IRPF scale 2025: to €12,450 9.50%; 12,450–20,200 12.00%; 20,200–35,200 15.00%; 35,200–60,000 18.50%; 60,000–300,000 22.50%; over 300,000 24.50%. The same scale is applied to the personal minimum and that result subtracted.',
    },
    {
      id: 'irpf_escala_autonomica_2025',
      title: 'Agencia Tributaria — Manual Renta 2025: Gravamen autonómico (escalas autonómicas)',
      url: 'https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-practicos/irpf-2025/c15-calculo-impuesto-determinacion-cuotas-integras/gravamen-base-liquidable-general/gravamen-autonomico.html',
      section: 'Cap. 15 — Gravamen de la base liquidable general: gravamen autonómico',
      summary:
        'Each autonomous community approves its own regional scale (Ley 22/2009). The default/supplementary regional scale combined with the state scale yields the standard 19/24/30/37/45/47% marginal rates; regional rates and thresholds vary by community.',
    },
    {
      id: 'irpf_minimo_contribuyente_2025',
      title: 'Agencia Tributaria — Mínimo del contribuyente / Cuantías de los mínimos',
      url: 'https://sede.agenciatributaria.gob.es/Sede/ciudadanos-familias-personas-discapacidad/minimo-personal-familiar/cuantias-minimos.html',
      section: 'Mínimo personal y familiar — mínimo del contribuyente',
      summary:
        'General taxpayer minimum €5,550/year (+€1,150 over 65, +€1,400 over 75). Applied via the tax scale, not as an income deduction.',
    },
    {
      id: 'irpf_reduccion_rendimientos_trabajo_2025',
      title: 'Agencia Tributaria — Manual Renta 2025: Determinación del rendimiento neto reducido (reducción por rendimientos del trabajo)',
      url: 'https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-practicos/irpf-2025/c03-rendimientos-trabajo/rendimiento-neto-trabajo-integrar-base-imponible/fase-3-determinacion-rendimiento-neto-reducido.html',
      section: 'Cap. 3 — Fase 3ª: rendimiento neto reducido',
      summary:
        '2025 earned-income reduction: €7,302 for net work income ≤ €14,852; 7,302 − 1.75×(RNT − 14,852) up to €17,673.52; 2,364.34 − 1.14×(RNT − 17,673.52) up to €19,747.50; €0 above. Plus the flat €2,000 otros gastos deducibles (art. 19.2.f LIRPF) for all employees.',
    },
    {
      id: 'ss_orden_cotizacion_2025',
      title: 'BOE — Orden PJC/178/2025, de 25 de febrero (cotización a la Seguridad Social 2025)',
      url: 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2025-3780',
      section: 'Cotización al Régimen General 2025 — tipos y bases',
      summary:
        'Maximum contribution base from 1 Jan 2025: €4,909.50/mo (€58,914/yr). Worker shares: common contingencies 4.70%, unemployment (permanent) 1.55%, vocational training 0.10%, MEI 0.13% — total ≈ 6.48% employee-side.',
    },
    {
      id: 'ss_cotizacion_trabajadores_2025',
      title: 'Seguridad Social — Cotización / Recaudación de Trabajadores: bases y tipos 2025',
      url: 'https://www.seg-social.es/wps/portal/wss/internet/Trabajadores/CotizacionRecaudacionTrabajadores/36537/36538',
      section: 'Bases y tipos de cotización 2025',
      summary:
        'Régimen General total rates 2025: common contingencies 28.30% (worker 4.70%); unemployment permanent 7.05% (worker 1.55%); training 0.70% (worker 0.10%); FOGASA 0.20% (employer only). Max monthly base €4,909.50.',
    },
  ],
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
      id: 'liquidation_not_withholding',
      text: 'This estimates the final annual IRPF liability (cuota líquida), not the monthly payroll withholding (retención), which an employer may set slightly higher or lower and which varies by region and family circumstances.',
    },
  ],
  simplifications: [
    'Models only the aggregated GENERAL scale using default state + supplementary regional rates (19/24/30/37/45/47%); does not model the 15 distinct common-regime autonomous-community scales, which change rates, thresholds and the regional personal minimum.',
    'Excludes the Basque Country and Navarra, which run entirely separate foral (provincial) IRPF systems.',
    'Excludes the separate SAVINGS-income scale (base del ahorro: 19/21/23/27/28% for interest, dividends and capital gains).',
    'The €5,550 personal minimum is modelled exactly (scale applied to it and subtracted), but age increments (+€1,150 over 65, +€1,400 over 75) and family minimums (descendants, ascendants, disability) are not modelled.',
    'Models the flat €2,000 otros gastos deducibles and the income-dependent earned-income reduction (max €7,302), but assumes no other income > €6,500 (the qualifying condition) and omits the geographic-mobility / disability uplifts to the €2,000.',
    'Excludes joint-filing (tributación conjunta) reductions, and all regional/state deductions and credits (housing, maternity, donations, etc.).',
    'Social security: employee-side only; uses the permanent-contract unemployment rate (1.55%; temporary 1.60%); applies the €58,914/yr maximum base but omits monthly minimum bases by professional category; excludes employer contributions and FOGASA (employer-only).',
  ],
  confidence: 'high',
};
