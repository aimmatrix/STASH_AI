// Italy — IRPEF national income tax + INPS social security, tax year 2026 (single employee, lavoro dipendente).
// Source: Agenzia delle Entrate (IRPEF aliquote/detrazioni), MEF & Gazzetta Ufficiale (Legge di Bilancio
// 2026 = L. 199/2025), Ministero del Lavoro, INPS (circolare n. 6 del 30-01-2026). Verified 2026-05-30.
// See citations below.
//
// Three things drive the Italian modelling:
//  1. IRPEF has NO fixed personal allowance — bands apply to gross taxable income directly
//     (basis 'gross_taxable'). The ~€8,500 "no-tax area" for employees is produced instead by
//     the income-tapered employment detrazioni (tax credits), modelled via creditsOverride.
//  2. Employee INPS (IVS) contributions are DEDUCTIBLE from the IRPEF base — an employee's
//     reddito di lavoro dipendente / reddito complessivo is gross MINUS mandatory INPS. So we net
//     INPS off before applying the bands via incomeTaxOverride; taxing raw gross overstates IRPEF
//     by ~€600/yr at €30k. The detrazioni are also keyed to that post-INPS reddito complessivo.
//  3. The 2026 headline reform (Legge di Bilancio 2026, L. 199/2025) cut the SECOND band from 35%
//     to 33% on the €28,000–50,000 slice, effective for income earned from 1 Jan 2026.

import type { RegionTaxModel } from '../types';

// ── 2026 INPS (employee-side) parameters — INPS circolare n. 6 del 30-01-2026. ───────────────────
const INPS_RATE = 0.0919;            // FPLD private-sector employee IVS rate (employer pays 23.81%; combined 33%)
const INPS_EXTRA_RATE = 0.01;        // +1% employee rate above the prima fascia di retribuzione pensionabile
const INPS_EXTRA_FLOOR = 56224;      // prima fascia 2026 (~€4,685/mo); +1% applies to pay above this
const INPS_MASSIMALE = 122295;       // contribution ceiling 2026 for post-1995 enrollees (modelled as the default)

// Total deductible employee INPS for a given gross — base rate to the massimale, plus the +1% slice.
function inpsContributions(gross: number): number {
  const baseCapped = Math.min(Math.max(0, gross), INPS_MASSIMALE);
  let total = INPS_RATE * baseCapped;
  if (gross > INPS_EXTRA_FLOOR) {
    const extraBase = Math.min(gross, INPS_MASSIMALE) - INPS_EXTRA_FLOOR;
    total += INPS_EXTRA_RATE * Math.max(0, extraBase);
  }
  return total;
}

// reddito complessivo for an employee = gross minus deductible INPS contributions. This is both the
// IRPEF taxable base AND the parameter the employment detrazioni taper against.
function redditoComplessivo(gross: number): number {
  return Math.max(0, gross - inpsContributions(gross));
}

// ── 2026 IRPEF gross tax (imposta lorda) — 23% / 33% / 43% three-band tariff. ────────────────────
// Checkpoints verified against Agenzia delle Entrate: tax @28,000 = €6,440; tax @50,000 = €13,700.
function irpefLorda(taxable: number): number {
  const t = Math.max(0, taxable);
  let tax = 0;
  tax += Math.min(t, 28000) * 0.23;
  if (t > 28000) tax += (Math.min(t, 50000) - 28000) * 0.33;
  if (t > 50000) tax += (t - 50000) * 0.43;
  return tax;
}

// Detrazione per redditi di lavoro dipendente — income-tapered employment tax credit (Agenzia delle
// Entrate; ceiling raised to €1,955 and stabilised by Budget Law 2025, L. 207/2024, carried into 2026).
// Keyed to reddito complessivo. The €690 / €1,380 (fixed-term) annual minimum floors are not applied —
// they only bite for very short / partial-year contracts; we model a full-year open-ended employee.
function detrazioneLavoro(reddito: number): number {
  if (reddito <= 15000) return 1955;
  if (reddito <= 28000) return 1910 + (1190 * (28000 - reddito)) / 13000;
  if (reddito <= 50000) return (1910 * (50000 - reddito)) / 22000;
  return 0;
}

// Ulteriore detrazione — extra employment credit for reddito complessivo €20,000–40,000 (Budget Law
// 2025 wedge-cut, stabilised into 2026). €1,000 flat to €32,000, then tapers linearly to €0 at €40,000.
function ulterioreDetrazione(reddito: number): number {
  if (reddito > 20000 && reddito <= 32000) return 1000;
  if (reddito > 32000 && reddito < 40000) return (1000 * (40000 - reddito)) / 8000;
  return 0;
}

export const IT_TAX: RegionTaxModel = {
  code: 'IT',
  name: 'Italy',
  currency: 'EUR',
  flag: '🇮🇹',
  taxYearLabel: '2026',
  taxYearNote:
    "Periodo d'imposta 2026, single employee (lavoro dipendente, FPLD private sector). The 2026 headline change is the second IRPEF band cut from 35% to 33% on the €28,000–50,000 slice (Legge di Bilancio 2026 = L. 30 dicembre 2025, n. 199, effective 1 Jan 2026; first reported in the 730/2027 return). Detrazioni and the ~€8,500 no-tax area were stabilised by Budget Law 2025 (L. 207/2024) and carry into 2026. Regional and municipal addizionali IRPEF are NOT included (see disclaimers).",
  incomeTax: {
    type: 'progressive',
    basis: 'gross_taxable',
    personalAllowance: null,
    allowanceNote:
      'No fixed personal allowance. IRPEF bands apply to taxable income (reddito complessivo = gross minus deductible INPS). The ~€8,500 no-tax area for employees comes from the income-tapered employment detrazioni below, not from an allowance.',
    taper: null,
    // 2026 IRPEF bands (second band 33% per L. 199/2025). For 2025 income the second band is still 35%.
    bands: [
      { label: 'First band (23%)', from: 0, to: 28000, rate: 0.23 },
      { label: 'Second band (33%, 2026 reform — was 35%)', from: 28000, to: 50000, rate: 0.33 },
      { label: 'Top band (43%)', from: 50000, to: null, rate: 0.43 },
    ],
    credits: [],
    // Income-dependent employment detrazioni (detrazione lavoro dipendente + ulteriore detrazione),
    // both keyed to reddito complessivo (gross minus deductible INPS). Capped at tax owed by the engine.
    creditsOverride: (gross) => {
      const reddito = redditoComplessivo(gross);
      return detrazioneLavoro(reddito) + ulterioreDetrazione(reddito);
    },
    note:
      'Credits: detrazione lavoro dipendente (max €1,955, tapering to €0 at €50,000) + ulteriore detrazione (€1,000 for €20k–32k, tapering to €0 at €40,000). Both are keyed to reddito complessivo. The cuneo "somma integrativa" (≤€20k) and trattamento integrativo bonus are payslip cash measures, not detrazioni — not modelled.',
  },
  // IRPEF is applied to reddito complessivo = gross minus deductible employee INPS. The engine passes
  // `gross` here (basis 'gross_taxable'), so we net INPS off ourselves before the band tariff. The
  // bands above remain the display breakdown.
  incomeTaxOverride: (gross) => irpefLorda(redditoComplessivo(gross)),
  contributions: [
    {
      kind: 'flat',
      name: 'INPS (IVS, employee)',
      rate: INPS_RATE,
      floor: null,
      ceiling: INPS_MASSIMALE,
      note: 'Employee 9.19% of gross to the €122,295 massimale (2026, post-1995 enrollees). Employer pays 23.81% (combined IVS 33%). Deductible from the IRPEF base.',
    },
    {
      kind: 'flat',
      name: 'INPS additional 1% (above first pensionable band)',
      rate: INPS_EXTRA_RATE,
      floor: INPS_EXTRA_FLOOR,
      ceiling: INPS_MASSIMALE,
      note: 'Extra 1% (employee) on pay above the €56,224 prima fascia (2026), to the €122,295 massimale — so effectively 10.19% on the excess.',
    },
  ],
  citations: [
    {
      id: 'ade_irpef_aliquote',
      title: "Agenzia delle Entrate — Irpef: aliquote e calcolo dell'Irpef",
      url: 'https://www.agenziaentrate.gov.it/portale/imposta-sul-reddito-delle-persone-fisiche-irpef-/aliquote-e-calcolo-dell-irpef',
      section: 'Aliquote e scaglioni',
      summary:
        'Official IRPEF bracket page. Three-band structure (made structural by Budget Law 2025): 23% to €28,000; 28,000–50,000 (35% for 2025, cut to 33% by Bilancio 2026); 43% over €50,000. For 2026 income: tax at €28,000 = €6,440; tax at €50,000 = €13,700.',
    },
    {
      id: 'gu_lb2026_l199',
      title: 'Gazzetta Ufficiale — Legge 30 dicembre 2025, n. 199 (Legge di Bilancio 2026)',
      url: 'https://www.gazzettaufficiale.it/eli/id/2025/12/30/25G00212/SG',
      section: "Bilancio di previsione dello Stato per l'anno finanziario 2026",
      summary:
        'Official Budget Law 2026 (GU Serie Generale n. 301 of 30 Dec 2025, Suppl. Ord. n. 42). Cuts the second IRPEF band from 35% to 33% on the €28,000–50,000 slice from 1 Jan 2026, plus a €440 clawback of 19% detrazioni for reddito complessivo above €200,000.',
    },
    {
      id: 'mef_lb2026',
      title: 'MEF — Principali misure della legge di bilancio 2026',
      url: 'https://www.mef.gov.it/focus/Principali-misure-della-legge-di-bilancio-2026/',
      section: 'IRPEF — riduzione seconda aliquota',
      summary:
        "Confirms the 35%→33% second-band cut on the €28k–50k slice (up to €440/yr saving), effective from tax period 2026, 'sterilised' only for incomes above €200,000.",
    },
    {
      id: 'ade_circolare_4_2025_irpef',
      title: 'Agenzia delle Entrate — Circolare n. 4 del 16 maggio 2025 (IRPEF lavoro dipendente)',
      url: 'https://www.agenziaentrate.gov.it/portale/documents/20143/8410823/Circolare+lavoro+dipendente+LB2025+DD+IRPEF+n.+4+del+16+maggio+2025.pdf/36979eaa-9fc5-a4ec-a7aa-136497c53f91',
      section: '1.1 Rimodulazione aliquote/scaglioni e detrazioni lavoro dipendente',
      summary:
        'Sets the employment detrazione at €1,955 (min €690; €1,380 fixed-term; nil over €50,000), the no-tax area at €8,500, and the ulteriore detrazione of €1,000 for €20k–32k income tapering to nil at €40,000. Basis for the creditsOverride formula.',
    },
    {
      id: 'inps_circolare_6_2026',
      title: 'INPS — Circolare n. 6 del 30-01-2026 (parametri contributivi 2026)',
      url: 'https://www.inps.it/it/it/inps-comunica/atti/circolari-messaggi-e-normativa/dettaglio.circolari-e-messaggi.2026.01.circolare-numero-6-del-30-01-2026_15151.html',
      section: 'Massimale e prima fascia 2026',
      summary:
        '2026 INPS parameters (ISTAT +1.4%): massimale €122,295 (post-1995 enrollees); prima fascia €56,224/yr (~€4,685/mo) above which the +1% additional employee rate applies. Standard employee FPLD rate 9.19%.',
    },
    {
      id: 'inps_aliquote_contributive',
      title: 'INPS — Aliquote contributive (Fondo Pensioni Lavoratori Dipendenti)',
      url: 'https://www.inps.it/it/it/inps-comunica/diritti-e-obblighi-in-materia-di-sicurezza-sociale-nell-unione-e/per-le-imprese/aliquote-contributive.html',
      section: 'Aliquote IVS dipendenti',
      summary:
        'Combined FPLD private-sector IVS rate is 33%, of which 23.81% is employer-borne and 9.19% is withheld from the employee gross pay.',
    },
    {
      id: 'lavoro_lb2026',
      title: 'Ministero del Lavoro — Legge di Bilancio 2026: le principali misure',
      url: 'https://www.lavoro.gov.it/notizie/pagine/legge-di-bilancio-2026-le-principali-misure-lavoratori-imprese-e-famiglie',
      section: 'IRPEF e lavoro',
      summary:
        'Confirms the 35%→33% second-band reduction for €28k–50k income (up to €440/yr), identifying the law as Legge 30 dicembre 2025, n. 199.',
    },
  ],
  disclaimers: [
    {
      id: 'not_advice',
      text: 'Simplified model of Italian personal taxation for 2026, not tax advice. Verify with Agenzia delle Entrate and INPS before relying on these figures.',
    },
    {
      id: 'addizionali',
      text: 'Regional and municipal surcharges (addizionali regionale ~1.23%–3.33% + comunale up to ~0.9%) are real additional taxes (combined often €1,000+/yr) NOT included here — so real net pay is somewhat lower than this estimate.',
    },
    {
      id: 'year_boundary',
      text: 'Two regimes overlap in 2026: income EARNED in 2026 uses the 33% second band (L. 199/2025), while 2025-income returns filed during 2026 still use 35%. This model uses the in-effect 2026 figures.',
    },
    {
      id: 'inps_rate_variants',
      text: 'The 9.19% employee rate is the typical private-sector FPLD figure; actual rates vary by sector, fund, apprenticeship status, and public vs private employment (e.g. ~8.80% in certain public schemes).',
    },
  ],
  simplifications: [
    'Regional surcharge (addizionale regionale IRPEF, ~1.23%–3.33% varying by region) is NOT modelled.',
    'Municipal surcharge (addizionale comunale IRPEF, up to ~0.9% varying by comune) is NOT modelled.',
    'The cuneo fiscale somma integrativa (non-taxable payslip cash for income ≤ €20,000) and the trattamento integrativo bonus are payslip payments, not detrazioni — NOT modelled, so very low incomes are modelled slightly conservatively.',
    'Family-based reliefs (detrazioni per familiari/figli a carico, Assegno Unico) are NOT modelled.',
    'Detrazioni modelled are the employment (lavoro dipendente) set; pension and self-employment schedules differ and are not modelled.',
    'Substitute/flat regimes (regime forfettario, cedolare secca, 26% on most financial income, impatriati) are NOT modelled.',
    'The over-€200,000 detrazione clawback (€440) and 19%-detrazioni income limits are noted but not computed.',
    'INPS massimale (€122,295, post-1995 enrollees) is applied as the default; pre-1996 enrollees have no ceiling. The €690/€1,380 detrazione minimum floors (short/fixed-term contracts) are not applied (full-year employee assumed).',
    'TFR (severance accrual) and apprenticeship/sector-specific INPS variations are not modelled.',
  ],
  confidence: 'high',
};
