// Germany — Einkommensteuer (§32a EStG formula) + social insurance, 2026 (single, Grundtarif).
// Source: BMF / LStH 2026 §32a, gesetze-im-internet.de, Deutsche Rentenversicherung,
// Bundesgesundheitsministerium. Verified 2026-05-30. See citations.
//
// Two things make Germany special:
//  1. Income tax is a continuous polynomial (§32a EStG), NOT step brackets. The
//     bands below are only for a rough visual breakdown; the real tax comes from
//     est2026() in incomeTaxOverride.
//  2. The income-tax base (zu versteuerndes Einkommen) is gross MINUS deductible
//     social contributions (pension + health + care) and the employee lump-sum
//     (Arbeitnehmer-Pauschbetrag). Taxing raw gross would overstate income tax by
//     ~€2,500/yr at €50k. We approximate that deduction below.

import type { RegionTaxModel } from '../types';

// 2026 employee social-insurance rates + annual contribution ceilings.
const PENSION_RATE = 0.093;        // Rentenversicherung employee share
const UNEMPLOYMENT_RATE = 0.013;   // Arbeitslosenversicherung employee share
const HEALTH_RATE = 0.073;         // Krankenversicherung general employee share
const ZUSATZ_RATE = 0.0145;        // avg additional health contribution, employee share
const CARE_RATE = 0.018;           // Pflegeversicherung employee share (representative)
const CEILING_PENSION = 101400;    // pension + unemployment ceiling (8,450 €/mo)
const CEILING_HEALTH = 69750;      // health + care ceiling (5,812.50 €/mo)
const ARBEITNEHMER_PAUSCHBETRAG = 1230;

function cap(income: number, ceiling: number): number {
  return Math.min(Math.max(0, income), ceiling);
}

// §32a EStG income tax for 2026 (single Grundtarif). zVE and result floored to whole euros.
function est2026(zveRaw: number): number {
  const zve = Math.floor(Math.max(0, zveRaw));
  if (zve <= 12348) return 0;
  if (zve <= 17799) {
    const y = (zve - 12348) / 10000;
    return Math.floor((914.51 * y + 1400) * y);
  }
  if (zve <= 69878) {
    const z = (zve - 17799) / 10000;
    return Math.floor((173.10 * z + 2397) * z + 1034.87);
  }
  if (zve <= 277825) return Math.floor(0.42 * zve - 11135.63);
  return Math.floor(0.45 * zve - 19470.38);
}

// Deductible social contributions + lump-sum → income-tax base. Unemployment
// insurance is excluded (generally non-deductible as Sonderausgabe in practice).
function taxableBase(gross: number): number {
  const deductible =
    PENSION_RATE * cap(gross, CEILING_PENSION) +
    (HEALTH_RATE + ZUSATZ_RATE + CARE_RATE) * cap(gross, CEILING_HEALTH) +
    ARBEITNEHMER_PAUSCHBETRAG;
  return Math.max(0, gross - deductible);
}

export const DE_TAX: RegionTaxModel = {
  code: 'DE',
  name: 'Germany',
  currency: 'EUR',
  flag: '🇩🇪',
  taxYearLabel: '2026',
  taxYearNote:
    'Veranlagungszeitraum 2026, single filer (Grundtarif). §32a EStG tariff with a 12,348 € Grundfreibetrag; 2026 social-security ceilings fixed by the Federal Cabinet. Solidarity surcharge and church tax are not included (see disclaimers).',
  incomeTax: {
    type: 'progressive',
    basis: 'gross_taxable',
    personalAllowance: 12348,
    allowanceNote:
      'Grundfreibetrag 12,348 € (2026), implemented as the 0% first zone of §32a. The real tax is the continuous §32a formula, applied to gross minus deductible social contributions.',
    taper: null,
    // Display approximation of the §32a zones (marginal rate at each zone entry).
    bands: [
      { label: 'Grundfreibetrag (0%)', from: 0, to: 12348, rate: 0 },
      { label: 'Progression zone 1 (from 14%)', from: 12348, to: 17799, rate: 0.14 },
      { label: 'Progression zone 2 (14%→42%)', from: 17799, to: 69878, rate: 0.24 },
      { label: 'Proportional zone (42%)', from: 69878, to: 277825, rate: 0.42 },
      { label: 'Reichensteuer (45%)', from: 277825, to: null, rate: 0.45 },
    ],
    credits: [],
    note: 'Income tax = §32a(gross − deductible social contributions − €1,230 lump-sum). Bands are display-only approximations.',
  },
  incomeTaxOverride: (gross) => est2026(taxableBase(gross)),
  contributions: [
    { kind: 'flat', name: 'Pension insurance (Rentenversicherung)', rate: PENSION_RATE, ceiling: CEILING_PENSION, note: 'Employee 9.3% (18.6% total) to €101,400/yr.' },
    { kind: 'flat', name: 'Unemployment insurance', rate: UNEMPLOYMENT_RATE, ceiling: CEILING_PENSION, note: 'Employee 1.3% (2.6% total) to €101,400/yr.' },
    { kind: 'flat', name: 'Health insurance (Krankenversicherung)', rate: HEALTH_RATE, ceiling: CEILING_HEALTH, note: 'Employee 7.3% (14.6% general rate) to €69,750/yr.' },
    { kind: 'flat', name: 'Health additional contribution (Zusatzbeitrag)', rate: ZUSATZ_RATE, ceiling: CEILING_HEALTH, note: 'Avg 2.9% total, ~1.45% employee. Fund-specific.' },
    { kind: 'flat', name: 'Long-term care insurance (Pflege)', rate: CARE_RATE, ceiling: CEILING_HEALTH, note: 'Employee ~1.8%. Childless 23+ pay +0.6pt (not modelled).' },
  ],
  citations: [
    {
      id: 'bmf_aenderungen_2026',
      title: 'Die wichtigsten steuerlichen Änderungen 2026 (BMF)',
      url: 'https://www.bundesfinanzministerium.de/Content/DE/Standardartikel/Themen/Steuern/das-aendert-sich-2026.html',
      section: 'Grundfreibetrag 2026',
      summary: '2026 Grundfreibetrag €12,348 (single), €24,696 (joint); Kinderfreibetrag €9,756.',
    },
    {
      id: 'bmf_lsth_2026_para32a',
      title: 'LStH 2026 §32a Einkommensteuertarif (BMF)',
      url: 'https://esth.bundesfinanzministerium.de/lsth/2026/A-Einkommensteuergesetz/IV-Tarif-31-34b/Paragraf-32a/inhalt.html',
      section: '§32a EStG tariff 2026',
      summary:
        '2026 zones: 0% to €12,348; €12,349–17,799 (914.51y+1400)y; €17,800–69,878 (173.10z+2397)z+1034.87; €69,879–277,825 0.42x−11,135.63; from €277,826 0.45x−19,470.38.',
    },
    {
      id: 'estg_gii_para32a',
      title: 'EStG §32a (gesetze-im-internet.de)',
      url: 'https://www.gesetze-im-internet.de/estg/__32a.html',
      section: '§32a EStG (VZ 2026)',
      summary: 'Consolidated statute confirming the 2026 §32a zones; final tax rounded down to the full euro.',
    },
    {
      id: 'bundesregierung_bbg_2026',
      title: 'Beitragsbemessungsgrenzen 2026 (Bundesregierung)',
      url: 'https://www.bundesregierung.de/breg-de/aktuelles/beitragsgemessungsgrenzen-2386514',
      section: 'Sozialversicherungsrechengrößen 2026',
      summary: '2026 ceilings: pension/unemployment €101,400/yr; health/care €69,750/yr.',
    },
    {
      id: 'bmg_zusatzbeitrag_pflege_2026',
      title: 'Beiträge der gesetzlichen Krankenversicherung 2026 (BMG)',
      url: 'https://www.bundesgesundheitsministerium.de/beitraege',
      section: 'GKV Beitragssätze 2026',
      summary: '2026 GKV general rate 14.6% (7.3% employee), avg Zusatzbeitrag 2.9% (~1.45% employee), Pflege 3.6% (~1.8% employee, +0.6pt childless).',
    },
    {
      id: 'bmf_steuerrechner_2026',
      title: 'Lohn- und Einkommensteuerrechner 2026 (BMF)',
      url: 'https://www.bmf-steuerrechner.de/bl/bl2026/eingabeformbl2026.xhtml',
      section: 'Official BMF calculator',
      summary: 'Official BMF wage/income tax calculator implementing the 2026 §32a tariff — use it for an exact figure.',
    },
  ],
  disclaimers: [
    {
      id: 'not_advice',
      text: 'Simplified model of German personal tax for 2026, not tax advice. For an exact figure use the official BMF calculator (bmf-steuerrechner.de) or a Steuerberater.',
    },
    {
      id: 'formula_and_base',
      text: 'Income tax uses the exact §32a formula but the taxable base is approximated (gross minus deductible pension/health/care contributions and the €1,230 lump-sum). Real deductibility rules are more nuanced, so the figure may differ by a few hundred euros.',
    },
    {
      id: 'soli_church_excluded',
      text: 'The 5.5% solidarity surcharge (only above a €20,350 income-tax Freigrenze) and the optional 8–9% church tax are not included.',
    },
    {
      id: 'single_filer_basis',
      text: 'Single-filer Grundtarif only. Married couples can elect joint assessment (Ehegattensplitting), roughly doubling thresholds.',
    },
  ],
  simplifications: [
    'Income tax base approximates the deduction of social contributions; real Vorsorgeaufwendungen rules are more nuanced.',
    'Solidarity surcharge and optional church tax not modelled.',
    'Single-filer Grundtarif only (no Ehegattensplitting).',
    'Long-term care surcharge for childless employees (+0.6pt) not modelled.',
    'Capital income (Abgeltungsteuer 25%) and mini/midi-job rules not modelled.',
  ],
  confidence: 'high',
};
