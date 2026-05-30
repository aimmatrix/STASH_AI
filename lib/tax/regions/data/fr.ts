// France — impôt sur le revenu (barème progressif) + cotisations salariales, 2026 (revenus 2025), single = 1 part.
// Source: service-public.gouv.fr, impots.gouv.fr, bofip.impots.gouv.fr, economie.gouv.fr, urssaf.fr.
// Verified 2026-05-30. See citations.
//
// Three things make France special and drive the modelling:
//  1. Income tax is computed on the NET TAXABLE INCOME (revenu net imposable), which for a
//     salaried employee is gross wages minus the income-tax-DEDUCTIBLE employee contributions
//     (retirement tranches + CEG/CET + the 6.80% CSG déductible), then minus the automatic
//     10% professional-expense abattement (min €509, max €14,555). Taxing raw gross would
//     overstate income tax by ~€1,100/yr at €40k. The real tax therefore comes from
//     impotFR() in incomeTaxOverride; the bands[] are only a display approximation of the
//     barème thresholds (stated on net imposable per part).
//  2. The barème is applied PER PART of the quotient familial. This model treats a single
//     person = 1 part, so there is no division/multiplication step (see simplifications).
//  3. A "décote" reduces low-income tax: when gross tax < €1,982 (single), the bill is cut by
//     €897 − 45.25% × gross tax. It is folded into impotFR() (like Germany folds §32a), so
//     incomeTax.credits stays empty to avoid double-counting.

import type { RegionTaxModel } from '../types';

// 2026 social-security ceiling (PASS) and its multiples, in euros/year.
const PASS = 48060;        // 1 PASS = 48,060 €/yr (4,005 €/mo), arrêté du 22 déc. 2025
const PASS4 = 192240;      // 4 PASS — CSG/CRDS 98.25% abattement applies within this
const PASS8 = 384480;      // 8 PASS — top of AGIRC-ARRCO / CEG / CET tranche 2

// Employee contribution rates (part salariale), verified 1 Jan 2026.
const VIEILLESSE_PLAF = 0.069;   // assurance vieillesse plafonnée (within 1 PASS)
const VIEILLESSE_DEPLAF = 0.004; // assurance vieillesse déplafonnée (total gross)
const AGIRC_T1 = 0.0315;         // retraite complémentaire tranche 1 (within 1 PASS)
const AGIRC_T2 = 0.0864;         // retraite complémentaire tranche 2 (1–8 PASS)
const CEG_T1 = 0.0086;           // contribution d'équilibre général tranche 1
const CEG_T2 = 0.0108;           // contribution d'équilibre général tranche 2
const CET_T2 = 0.0014;           // contribution d'équilibre technique tranche 2
const CSG_DEDUCTIBLE = 0.068;    // CSG income-tax-deductible portion
const CSG_NON_DEDUCTIBLE = 0.024;// CSG non-deductible portion
const CRDS = 0.005;              // contribution au remboursement de la dette sociale
const CSG_CRDS_ABATTEMENT = 0.9825; // CSG/CRDS levied on 98.25% of gross (within 4 PASS)

// 10% professional-expense abattement bounds (revenus 2025), per person.
const ABATTEMENT_RATE = 0.10;
const ABATTEMENT_MIN = 509;
const ABATTEMENT_MAX = 14555;

// Décote (single / 1 part) for revenus 2025: applies when gross tax < €1,982.
const DECOTE_MAX = 897;
const DECOTE_TAPER = 0.4525;     // reduction = 897 − 45.25% × gross tax
const DECOTE_THRESHOLD = 1982;   // décote only bites below this gross tax

function clampNonNeg(x: number): number {
  return x > 0 ? x : 0;
}

/** CSG/CRDS base: 98.25% of gross within 4 PASS, then 100% of the excess. */
function csgBase(gross: number): number {
  return CSG_CRDS_ABATTEMENT * Math.min(gross, PASS4) + clampNonNeg(gross - PASS4);
}

/**
 * Income-tax-DEDUCTIBLE employee contributions for a salaried worker: the retirement
 * tranches (vieillesse + AGIRC-ARRCO + CEG + CET) plus the 6.80% CSG déductible.
 * CSG non-déductible and CRDS are NOT deductible and are excluded here.
 */
function deductibleSocial(gross: number): number {
  const t2 = clampNonNeg(Math.min(gross, PASS8) - PASS); // wages in the 1–8 PASS band
  return (
    VIEILLESSE_PLAF * Math.min(gross, PASS) +
    VIEILLESSE_DEPLAF * gross +
    AGIRC_T1 * Math.min(gross, PASS) +
    AGIRC_T2 * t2 +
    CEG_T1 * Math.min(gross, PASS) +
    CEG_T2 * t2 +
    CET_T2 * t2 +
    CSG_DEDUCTIBLE * csgBase(gross)
  );
}

/** The 2026 barème (revenus 2025), 1 part, applied to net taxable income. */
function bareme(netImposableAfterAbattement: number): number {
  const x = clampNonNeg(netImposableAfterAbattement);
  const bands: Array<[number, number | null, number]> = [
    [0, 11600, 0],
    [11600, 29579, 0.11],
    [29579, 84577, 0.30],
    [84577, 181917, 0.41],
    [181917, null, 0.45],
  ];
  let tax = 0;
  for (const [lo, hi, rate] of bands) {
    const upper = hi ?? Number.POSITIVE_INFINITY;
    tax += clampNonNeg(Math.min(x, upper) - lo) * rate;
  }
  return tax;
}

/** Décote reduction for a single filer (1 part) given gross barème tax. */
function decote(grossTax: number): number {
  if (grossTax >= DECOTE_THRESHOLD) return 0;
  return clampNonNeg(Math.min(DECOTE_MAX - DECOTE_TAPER * grossTax, grossTax));
}

/**
 * Exact income tax for a salaried single filer (1 part), revenus 2025 / impôt 2026.
 * Receives GROSS annual wages (basis is 'gross_taxable', so the engine passes gross).
 * Steps mirror impots.gouv.fr: (1) net imposable = gross − deductible employee social
 * contributions (incl. CSG déductible); (2) apply the 10% abattement (min €509, max
 * €14,555) to net imposable; (3) apply the barème per part; (4) apply the décote.
 */
function impotFR(gross: number): number {
  const netImposable = clampNonNeg(gross - deductibleSocial(gross));
  const abattement = Math.min(Math.max(ABATTEMENT_RATE * netImposable, ABATTEMENT_MIN), ABATTEMENT_MAX);
  const base = clampNonNeg(netImposable - abattement);
  const grossTax = bareme(base);
  return clampNonNeg(grossTax - decote(grossTax));
}

export const FR_TAX: RegionTaxModel = {
  code: 'FR',
  name: 'France',
  currency: 'EUR',
  flag: '🇫🇷',
  taxYearLabel: '2026 (revenus 2025)',
  taxYearNote:
    'Impôt sur le revenu 2026 assessed on 2025 income (declared spring 2026 — the campaign live as of 2026-05-30). Barème set by the loi de finances pour 2026 (loi n° 2026-103 du 19 février 2026, art. 4), indexed +0.9% for inflation. Single person = 1 part of the quotient familial. Employee cotisations salariales use the 2026 PASS of €48,060/yr (€4,005/mo). The CEHR high-income surcharge and the quotient familial for couples/children are not modelled.',
  incomeTax: {
    type: 'progressive',
    basis: 'gross_taxable',
    personalAllowance: null,
    allowanceNote:
      'No separate tax-free allowance. The 0% first tranche (net imposable up to €11,600 per part) is the effective tax-free threshold. Income tax is computed on net taxable income = gross minus deductible employee contributions minus the 10% professional-expense abattement (min €509, max €14,555). The real tax is impotFR(); the bands below are a display approximation.',
    taper: null,
    // Display approximation of the 2026 barème (revenus 2025), stated on net imposable per part.
    bands: [
      { label: '0% (tranche 1)', from: 0, to: 11600, rate: 0 },
      { label: '11% (tranche 2)', from: 11600, to: 29579, rate: 0.11 },
      { label: '30% (tranche 3)', from: 29579, to: 84577, rate: 0.30 },
      { label: '41% (tranche 4)', from: 84577, to: 181917, rate: 0.41 },
      { label: '45% (tranche 5)', from: 181917, to: null, rate: 0.45 },
    ],
    credits: [],
    note: 'Income tax = barème(net imposable − 10% abattement) − décote, all folded into impotFR(). The décote cuts low-income tax by €897 − 45.25% × gross tax (single) when gross tax < €1,982. Bands are display-only; credits[] is empty to avoid double-counting the décote.',
  },
  // Exact tariff: gross → net imposable → 10% abattement → barème → décote (single, 1 part).
  incomeTaxOverride: (gross) => impotFR(gross),
  contributions: [
    {
      kind: 'flat',
      name: 'Assurance vieillesse plafonnée',
      rate: VIEILLESSE_PLAF,
      ceiling: PASS,
      note: 'Employee old-age 6.90% on wages within 1 PASS (€48,060/yr).',
    },
    {
      kind: 'flat',
      name: 'Assurance vieillesse déplafonnée',
      rate: VIEILLESSE_DEPLAF,
      ceiling: null,
      note: 'Employee old-age 0.40% on total gross wages (uncapped).',
    },
    {
      kind: 'flat',
      name: 'Retraite complémentaire AGIRC-ARRCO T1',
      rate: AGIRC_T1,
      ceiling: PASS,
      note: 'Employee 3.15% on wages within 1 PASS (tranche 1).',
    },
    {
      kind: 'flat',
      name: 'Retraite complémentaire AGIRC-ARRCO T2',
      rate: AGIRC_T2,
      floor: PASS,
      ceiling: PASS8,
      note: 'Employee 8.64% on wages between 1 and 8 PASS (€48,060–€384,480/yr).',
    },
    {
      kind: 'flat',
      name: "Contribution d'équilibre général (CEG) T1",
      rate: CEG_T1,
      ceiling: PASS,
      note: 'Employee 0.86% on wages within 1 PASS.',
    },
    {
      kind: 'flat',
      name: "Contribution d'équilibre général (CEG) T2",
      rate: CEG_T2,
      floor: PASS,
      ceiling: PASS8,
      note: 'Employee 1.08% on wages between 1 and 8 PASS.',
    },
    {
      kind: 'flat',
      name: "Contribution d'équilibre technique (CET) T2",
      rate: CET_T2,
      floor: PASS,
      ceiling: PASS8,
      note: 'Employee 0.14% on the fraction of wages above 1 PASS (employees earning over 1 PASS only).',
    },
    {
      kind: 'flat',
      name: 'CSG déductible',
      rate: CSG_DEDUCTIBLE * CSG_CRDS_ABATTEMENT,
      ceiling: PASS4,
      note: 'CSG 6.80% on 98.25% of gross within 4 PASS (effective 6.681% of gross). Income-tax-deductible; netted off in impotFR(). Modelled on the 98.25% base up to €192,240; the 100% top portion above 4 PASS is omitted (see simplifications).',
    },
    {
      kind: 'flat',
      name: 'CSG non déductible',
      rate: CSG_NON_DEDUCTIBLE * CSG_CRDS_ABATTEMENT,
      ceiling: PASS4,
      note: 'CSG 2.40% on 98.25% of gross within 4 PASS (effective 2.358% of gross). Not deductible. CSG total = 9.20%.',
    },
    {
      kind: 'flat',
      name: 'CRDS',
      rate: CRDS * CSG_CRDS_ABATTEMENT,
      ceiling: PASS4,
      note: 'CRDS 0.50% on 98.25% of gross within 4 PASS (effective 0.49125% of gross). Not deductible.',
    },
  ],
  citations: [
    {
      id: 'bareme_ir_2026',
      title: "Impôt sur le revenu : tranches et taux d'imposition 2026 — Service-Public.gouv.fr",
      url: 'https://www.service-public.gouv.fr/particuliers/actualites/A18045',
      section: 'Barème progressif 2026 (revenus 2025), par part de quotient familial',
      summary:
        'Barème 2026 on 2025 income, 1 part: 0% to €11,600; 11% €11,600–29,579; 30% €29,579–84,577; 41% €84,577–181,917; 45% above. Brackets indexed +0.9% for inflation.',
    },
    {
      id: 'loi_finances_2026_indexation',
      title: 'IR — Indexation du barème (revenus 2025) — loi n° 2026-103 du 19 février 2026 — BOFiP ACTU-2026-00022',
      url: 'https://bofip.impots.gouv.fr/bofip/14954-PGP.html/ACTU-2026-00022',
      section: "Indexation du barème et des seuils (imposition des revenus 2025)",
      summary:
        'Official tax doctrine confirming the 2026 barème (revenus 2025) and associated thresholds were indexed +0.9% by the loi de finances pour 2026 (art. 4).',
    },
    {
      id: 'bareme_progressif_impots',
      title: "Comment se détermine ma tranche et mon taux d'imposition au barème progressif ? — impots.gouv.fr",
      url: 'https://www.impots.gouv.fr/particulier/questions/comment-calculer-mon-taux-dimposition-dapres-le-bareme-progressif-de-limpot',
      section: 'Barème progressif et quotient familial',
      summary:
        'The barème is applied to net taxable income per part of the quotient familial (1 part = single), then multiplied by the number of parts; rates range 0% to 45%.',
    },
    {
      id: 'decote_2026',
      title: "Pouvez-vous bénéficier de la décote de l'impôt sur le revenu ? — economie.gouv.fr",
      url: 'https://www.economie.gouv.fr/particuliers/impots-et-fiscalite/gerer-mon-impot-sur-le-revenu/pouvez-vous-beneficier-de-la-decote-de-limpot-sur-le-revenu',
      section: 'Décote — revenus 2025 (impôt 2026)',
      summary:
        'Décote applies when gross tax is below €1,982 (single) / €3,277 (couple). Amount = €897 (single) or €1,483 (couple) minus 45.25% of gross tax; applied automatically.',
    },
    {
      id: 'deduction_10pct',
      title: 'Comment puis-je bénéficier de la déduction forfaitaire de 10% ? — impots.gouv.fr',
      url: 'https://www.impots.gouv.fr/particulier/questions/comment-puis-je-beneficier-de-la-deduction-forfaitaire-de-10',
      section: 'Déduction forfaitaire de 10% sur les salaires (revenus 2025)',
      summary:
        'An automatic 10% professional-expense deduction is applied to net imposable salary: minimum €509, maximum €14,555 per household member, for 2025 income.',
    },
    {
      id: 'cotisations_salariales_secteur_prive',
      title: 'Cotisations salariales — Salarié du secteur privé — Service-Public.gouv.fr',
      url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F2302',
      section: 'Taux des cotisations salariales (part salariale)',
      summary:
        'Employee shares (1 Jan 2026): vieillesse plafonnée 6.90% + déplafonnée 0.40%; AGIRC-ARRCO T1 3.15% / T2 8.64%; CEG T1 0.86% / T2 1.08%; CET T2 0.14%; CSG 9.20% (6.80% deductible + 2.40% non) and CRDS 0.50% on 98.25% of gross within 4 PASS. Employee unemployment contribution abolished since 1 Oct 2018.',
    },
    {
      id: 'pass_2026',
      title: "Sécurité sociale : le plafond annuel en 2026 — Service-Public.gouv.fr",
      url: 'https://www.service-public.gouv.fr/particuliers/actualites/A15386',
      section: 'Plafond annuel de la Sécurité sociale (PASS) 2026',
      summary:
        'The PASS for 2026 is €48,060/yr (€4,005/mo), +2% over 2025, fixed by arrêté du 22 décembre 2025. The PASS caps old-age, AGIRC-ARRCO and CSG/CRDS contribution bases.',
    },
    {
      id: 'csg_crds_urssaf',
      title: 'La CSG-CRDS — Urssaf.fr',
      url: 'https://www.urssaf.fr/accueil/employeur/cotisations/liste-cotisations/csg-crds.html',
      section: "Assiette et taux CSG-CRDS sur revenus d'activité",
      summary:
        'CSG and CRDS are levied on gross wages reduced to 98.25% (within 4 PASS); CSG total 9.20% (6.80% deductible + 2.40% non-deductible) and CRDS 0.50%.',
    },
  ],
  disclaimers: [
    {
      id: 'single_part_only',
      text: 'Figures model a single person = 1 part of the quotient familial. The family-quotient system (parts for a spouse and dependents) materially lowers tax for couples and families and is NOT applied here.',
    },
    {
      id: 'not_advice',
      text: 'Simplified policy model for estimation, not tax advice. Actual liability depends on the quotient familial, plafonnement des effets du quotient familial, reliefs, credits and the prélèvement à la source. Confirm with impots.gouv.fr.',
    },
    {
      id: 'social_vs_income',
      text: 'Social contributions (cotisations salariales, CSG, CRDS) are withheld on the payslip and are separate from income tax (impôt sur le revenu), which is withheld via prélèvement à la source and reconciled on the annual declaration.',
    },
    {
      id: 'year_basis',
      text: 'Income tax is the 2026 barème on 2025 income (campaign live as of 2026-05-30). Social-contribution ceilings use PASS 2026 (€48,060) applicable to wages paid in 2026.',
    },
  ],
  simplifications: [
    'Quotient familial: only a single person (1 part) is modelled. Couples (2 parts), dependent children (+0.5/+1 part), single-parent situations and the plafonnement des effets du quotient familial are NOT modelled.',
    'Income tax uses the salary route: net imposable = gross minus deductible employee contributions (retirement tranches + CEG/CET + 6.80% CSG déductible), then the 10% abattement (min €509, max €14,555), then the barème, then the décote. This matches the official impots.gouv.fr simulator.',
    'Contribution exceptionnelle sur les hauts revenus (CEHR, 3%/4% above €250,000/€500,000 reference income) is not modelled.',
    'Employee social contributions are standard non-cadre private-sector rates; APEC (cadres), specific sectors, apprentices, the réduction générale, and reduced CSG/CRDS for low incomes are not modelled.',
    'CSG/CRDS are modelled on the 98.25% abattement base capped at 4 PASS (€192,240); the 100% portion on wages above 4 PASS is omitted, slightly understating CSG/CRDS for very high earners.',
    'Contractual mutuelle/prévoyance employee shares (not legally mandatory) are excluded, so real net pay can be a little lower than shown.',
    'No church tax in mainland France (the Alsace-Moselle concordat regime is not modelled). Local taxes (taxe foncière, taxe d’habitation on second homes) and wealth tax (IFI) are excluded.',
  ],
  confidence: 'high',
};
