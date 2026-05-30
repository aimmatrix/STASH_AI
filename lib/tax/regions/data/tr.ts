// Turkey — Gelir Vergisi (wage income tax) + SGK social security, 2026 (single employee).
// Source: Gelir İdaresi Başkanlığı (GİB) 2026 income-tax tariff PDF, SGK 2026 premium
// rates page, TÜRMOB / EY Türkiye 2026 SGK taban/tavan circulars. Verified 2026-05-30.
// See citations below.
//
// Three things drive the Turkish modelling:
//  1. Turkey has NO general tax-free personal allowance. Wage income uses the
//     progressive tariff (15/20/27/35/40%) applied to taxable wages directly
//     (basis 'gross_taxable').
//  2. Employee SGK (14%) + unemployment insurance (1%) = 15% is DEDUCTIBLE from the
//     income-tax base. Taxing raw gross would overstate income tax by ~15% of the
//     base, so we net it off via incomeTaxOverride before applying the bands.
//  3. Since 2022 every wage earner gets the minimum-wage income-tax exemption: the
//     tax attributable to the gross-minimum-wage slice is refunded. For 2026 this is
//     a fixed 57,881.23 TL, modelled as a flat tax credit (capped at tax owed by
//     the engine, so a minimum-wage earner pays zero income tax).

import type { RegionTaxModel } from '../types';

// 2026 employee social-security rates (4/a SSK employee shares).
const SGK_RATE = 0.14;          // disability/old-age/death 9% + general health 5%
const UNEMPLOYMENT_RATE = 0.01; // İşsizlik Sigortası employee share
const SGK_DEDUCTIBLE_RATE = SGK_RATE + UNEMPLOYMENT_RATE; // 15%, deductible from PIT base

// 2026 SGK annual earnings ceiling (tavan = 9× gross minimum wage = 297,270 TL/mo × 12).
const SGK_CEILING = 3567240;

// 2026 minimum-wage income-tax exemption (annual), available to ALL wage earners.
const MIN_WAGE_EXEMPTION = 57881.23;

/** Taxable wage base = gross minus deductible employee SGK + unemployment (15%, capped). */
function taxableBase(gross: number): number {
  const sgkBase = Math.min(Math.max(0, gross), SGK_CEILING);
  return Math.max(0, gross - SGK_DEDUCTIBLE_RATE * sgkBase);
}

// 2026 GİB wage tariff applied to the taxable base. Step brackets (no formula needed);
// returned figure is the income tax BEFORE the minimum-wage exemption credit.
function wageIncomeTax(taxable: number): number {
  const income = Math.max(0, taxable);
  let tax = 0;
  if (income > 5300000) tax = 1697500 + 0.40 * (income - 5300000);
  else if (income > 1500000) tax = 367500 + 0.35 * (income - 1500000);
  else if (income > 400000) tax = 70500 + 0.27 * (income - 400000);
  else if (income > 190000) tax = 28500 + 0.20 * (income - 190000);
  else tax = 0.15 * income;
  return tax;
}

export const TR_TAX: RegionTaxModel = {
  code: 'TR',
  name: 'Turkey',
  currency: 'TRY',
  flag: '🇹🇷',
  taxYearLabel: '2026',
  taxYearNote:
    'Calendar tax year 2026, single employee (ücret geliri). 2026 GİB tariff (Art. 103, Law No. 193) with the wider wage-income bands. No personal allowance — instead the 57,881.23 TL minimum-wage income-tax exemption applies to all wage earners. SGK earnings ceiling (tavan) and the minimum-wage exemption derive from the 01/01/2026 gross minimum wage (33,030 TL/mo) and may be revised in July 2026.',
  incomeTax: {
    type: 'progressive',
    basis: 'gross_taxable',
    personalAllowance: null,
    allowanceNote:
      'No tax-free personal allowance. The progressive tariff is applied to taxable wage income (gross minus the 14% SGK + 1% unemployment employee contributions). Relief comes via the minimum-wage exemption credit below, not an allowance.',
    taper: null,
    // 2026 GİB WAGE (ücret) tariff. Cumulative checkpoints confirmed against the
    // official PDF: 28,500 @ 190,000; 70,500 @ 400,000; 367,500 @ 1,500,000;
    // 1,697,500 @ 5,300,000. Wage income gets the wider 27% band (to 1,500,000).
    bands: [
      { label: '15% band', from: 0, to: 190000, rate: 0.15 },
      { label: '20% band', from: 190000, to: 400000, rate: 0.20 },
      { label: '27% band (wage)', from: 400000, to: 1500000, rate: 0.27 },
      { label: '35% band', from: 1500000, to: 5300000, rate: 0.35 },
      { label: '40% top band', from: 5300000, to: null, rate: 0.40 },
    ],
    credits: [
      {
        name: 'Minimum-wage income-tax exemption (asgari ücret istisnası)',
        amount: MIN_WAGE_EXEMPTION,
        note: '2026 annual exemption 57,881.23 TL, granted to all wage earners since 2022. Capped at tax owed, so a full-time minimum-wage earner pays zero income tax.',
      },
    ],
    note: 'Income tax = wageTariff(gross − 15% deductible SGK/unemployment, capped at the SGK ceiling) − 57,881.23 TL minimum-wage exemption. Bands are the wage-income (ücret) thresholds; non-wage income uses a narrower 27% band (to 1,000,000) — not modelled.',
  },
  // SGK (15%) is deductible from the income-tax base, so the real tax is computed on
  // the post-SGK base. The bands above remain for display/breakdown on the raw figure.
  incomeTaxOverride: (gross) => wageIncomeTax(taxableBase(gross)),
  contributions: [
    {
      kind: 'flat',
      name: 'SGK employee premium (Malûllük, Yaşlılık, Ölüm + Genel Sağlık Sigortası)',
      rate: SGK_RATE,
      floor: 0,
      ceiling: SGK_CEILING,
      note: 'Employee 4/a share: 9% disability/old-age/death + 5% general health = 14%, on earnings up to the 2026 ceiling 3,567,240 TL/yr (9× minimum wage). Employer pays a separate ~20.75% (not modelled).',
    },
    {
      kind: 'flat',
      name: 'Unemployment insurance (İşsizlik Sigortası)',
      rate: UNEMPLOYMENT_RATE,
      floor: 0,
      ceiling: SGK_CEILING,
      note: 'Employee 1% on the same SGK earnings base/ceiling (employer 2% + state 1% not modelled). Total mandatory employee deduction = 14% SGK + 1% = 15%.',
    },
  ],
  citations: [
    {
      id: 'gib_gelir_vergisi_tarifesi_2026',
      title: 'Gelir Vergisi Tarifesi 2026 (2026 Income Tax Tariff)',
      url: 'https://cdn.gib.gov.tr/api/gibportal-file/file/getFileResources?objectKey=arsiv%2Fyardim-kaynaklar%2Fyararli-bilgiler%2Fgelir-vergisi-tarifeleri%2Fgelir-vergisi-tarifesi-2026.pdf',
      section: 'Art. 103, Law No. 193 — 2026 tariff',
      summary:
        'Official 2026 wage tariff: 15% to 190,000 TL; 20% to 400,000 (28,500 + 20%); 27% to 1,500,000 for wages (70,500 + 27%); 35% to 5,300,000 (367,500 + 35%); 40% above (1,697,500 + 40%). Wage income (ücret) gets the wider 27% band to 1,500,000 TL.',
    },
    {
      id: 'gib_ucret_geliri_vergi_rehberi',
      title: 'Ücret Geliri Elde Edenler İçin Vergi Rehberi (Tax Guide for Wage Earners)',
      url: 'https://intvrg.gib.gov.tr/hazirbeyan/assets/pdf/2025UcretGeliriVergiRehberi.pdf',
      section: 'Wage income taxation, withholding & exemptions',
      summary:
        'GİB guide: taxable base is gross pay less employee SGK (14%) and unemployment (1%); progressive tariff applied; minimum-wage income-tax exemption granted to all wage earners since 2022.',
    },
    {
      id: 'sgk_isveren_prim_oranlari_2026',
      title: 'SGK İşveren ve Sigortalı Prim Oranları 2026 (Premium Rates)',
      url: 'https://www.sgk.gov.tr/Content/Post/c7812ea8-5087-413f-aeb5-d3c1d153e11a/Isveren-Prim-Oranlari-2026-01-13-04-52-38',
      section: '4/a (SSK) premium rate breakdown',
      summary:
        'Employee (sigortalı) 4/a share: disability/old-age/death 9% + general health 5% = 14% SGK; short-term insurance 0% (employer); unemployment 1%. Total employee deduction 15%.',
    },
    {
      id: 'sgk_taban_tavan_2026',
      title: '2026 SGK Prime Esas Kazanç Alt ve Üst Sınırı (Earnings Floor & Ceiling)',
      url: 'https://www.turmob.org.tr/ekutuphane/Read/ee6f7739-85bc-417a-b3c6-3375282de56a',
      section: 'SGK earnings base from 01/01/2026',
      summary:
        'Effective 01/01/2026: monthly SGK floor 33,030 TL (= gross minimum wage), ceiling 297,270 TL (= 9× minimum wage). Annualised floor 396,360 TL, ceiling 3,567,240 TL.',
    },
    {
      id: 'ey_turkiye_asgari_ucret_2026',
      title: 'EY Türkiye — Sosyal Güvenlik Sirküler No: 54 (2026 minimum wage & SGK limits)',
      url: 'https://www.ey.com/tr_tr/services/tax/sosyal-guvenlikte-gundem/sirkuler/2025/sirkuler-no-54',
      section: '2026 asgari ücret & SGK taban/tavan',
      summary:
        'Independent corroboration of the 2026 gross minimum wage (33,030 TL/mo) and SGK limits: monthly floor 33,030 TL, ceiling 297,270 TL; ceiling = 9× minimum wage.',
    },
    {
      id: 'pwc_turkey_personal_income',
      title: 'Turkey — Individual — Taxes on personal income (PwC Worldwide Tax Summaries)',
      url: 'https://taxsummaries.pwc.com/turkey/individual/taxes-on-personal-income',
      section: 'Personal income tax rates & social security',
      summary:
        'Cross-check of Turkey’s progressive PIT (15–40%) with wider wage-income bands, 14% employee SGK + 1% unemployment, and the SGK ceiling at 9× the minimum wage.',
    },
  ],
  disclaimers: [
    {
      id: 'not_advice',
      text: 'Simplified model of Turkish wage taxation for 2026, not tax advice. Confirm with Gelir İdaresi Başkanlığı (gib.gov.tr) or a YMM/SMMM.',
    },
    {
      id: 'cumulative_withholding',
      text: 'Employment income is taxed cumulatively via monthly payroll withholding (kümülatif vergi matrahı): the marginal rate rises during the year as year-to-date taxable wages cross thresholds. This model presents the annual band structure, not the month-by-month mechanics — the annual total is the same.',
    },
    {
      id: 'min_wage_exemption',
      text: 'The minimum-wage income-tax exemption (57,881.23 TL for 2026) is delivered as a credit and capped at tax owed, so a full-time minimum-wage earner pays zero income tax. The stamp-tax exemption (3,008.40 TL) and stamp tax itself (0.759%) are not modelled.',
    },
    {
      id: 'mid_year_revision',
      text: 'The SGK ceiling and the minimum-wage exemption derive from the 01/01/2026 gross minimum wage and may be revised in July 2026, changing these figures for the second half of the year.',
    },
  ],
  simplifications: [
    'SGK floor (the minimum-wage minimum base, 396,360 TL/yr) is treated as 0 — it rarely binds for full-time employees, who are paid at or above the minimum wage anyway.',
    'Does not model the monthly cumulative withholding (kümülatif matrah) mechanism — only the annual band structure (which yields the same annual total).',
    'Does not model stamp tax (damga vergisi, 0.759% on gross wage above the exempt minimum-wage portion), a separate payroll levy.',
    'Does not model the employer-side burden (employer SGK ~20.75%, employer unemployment 2%, employer short-term insurance 2%).',
    'Does not model special regimes: disability allowance (engellilik indirimi), private pension (BES) deductions, or education/health expense deductions.',
    'Wage (ücret) bands only — non-wage income uses the narrower 27% band ending at 1,000,000 TL and is not modelled.',
    'Single individual — Turkey taxes individuals separately with no spousal or family-size adjustment.',
  ],
  confidence: 'high',
};
