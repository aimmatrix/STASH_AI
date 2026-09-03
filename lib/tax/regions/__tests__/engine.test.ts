import { SUPPORTED_CURRENCIES, CURRENCY_TO_REGION_CODE, regionCodeForCurrency } from '../../../../constants/Currencies';
import { calculateRegionTax } from '../engine';
import { AE_TAX } from '../data/ae';
import { AU_TAX } from '../data/au';
import { CA_TAX } from '../data/ca';
import { DE_TAX } from '../data/de';
import { ES_TAX } from '../data/es';
import { FR_TAX } from '../data/fr';
import { IE_TAX } from '../data/ie';
import { IT_TAX } from '../data/it';
import { NG_TAX } from '../data/ng';
import { NL_TAX } from '../data/nl';
import { OM_TAX } from '../data/om';
import { TR_TAX } from '../data/tr';
import { US_TAX } from '../data/us';
import { ALL_REGION_MODELS, hasRegionTaxModel, resolveTaxJurisdiction } from '../registry';

function takeHome(model: Parameters<typeof calculateRegionTax>[0]['model'], gross: number) {
  return calculateRegionTax({ model, grossAnnual: gross });
}

describe('region tax engine', () => {
  // ── Structural invariants across every shipped model ────────────────────────
  describe('model integrity', () => {
    it.each(ALL_REGION_MODELS.map((m) => [m.code, m] as const))(
      '%s has a coherent, well-formed model',
      (_code, model) => {
        expect(model.code).toMatch(/^[A-Z]{2}$/);
        expect(model.name.length).toBeGreaterThan(0);
        expect(SUPPORTED_CURRENCIES[model.currency]).toBeDefined();
        expect(model.flag.length).toBeGreaterThan(0);
        // Every region cites at least one official source, all https.
        expect(model.citations.length).toBeGreaterThanOrEqual(1);
        for (const cite of model.citations) {
          expect(cite.url.startsWith('https://')).toBe(true);
          expect(cite.id).toMatch(/^[a-z0-9_]+$/);
        }
        expect(model.disclaimers.length).toBeGreaterThanOrEqual(1);
        expect(['high', 'medium', 'low']).toContain(model.confidence);

        // Income-tax bands are ordered and rates are sane fractions.
        if (model.incomeTax.type !== 'none') {
          expect(model.incomeTax.bands.length).toBeGreaterThanOrEqual(1);
          let prevFrom = -1;
          for (const band of model.incomeTax.bands) {
            expect(band.from).toBeGreaterThanOrEqual(prevFrom);
            expect(band.rate).toBeGreaterThanOrEqual(0);
            expect(band.rate).toBeLessThanOrEqual(1);
            prevFrom = band.from;
          }
        }
        // Contribution rates are sane fractions.
        for (const c of model.contributions) {
          if (c.kind === 'flat') {
            expect(c.rate).toBeGreaterThanOrEqual(0);
            expect(c.rate).toBeLessThanOrEqual(1);
          }
        }
      },
    );

    it('never returns negative tax, contributions, or take-home', () => {
      for (const model of ALL_REGION_MODELS) {
        for (const gross of [0, 1000, 25_000, 80_000, 250_000, 2_000_000]) {
          const r = takeHome(model, gross);
          expect(r.incomeTax).toBeGreaterThanOrEqual(0);
          expect(r.totalContributions).toBeGreaterThanOrEqual(0);
          expect(r.takeHome).toBeGreaterThanOrEqual(0);
          expect(r.takeHome).toBeLessThanOrEqual(gross + 0.01);
        }
      }
    });
  });

  // ── United States (federal + FICA, single, TY2026) ──────────────────────────
  describe('United States', () => {
    it('computes federal income tax + FICA at $100,000', () => {
      const r = takeHome(US_TAX, 100_000);
      // taxable = 100,000 − 16,100 std deduction = 83,900
      // 10%·12,400 + 12%·38,000 + 22%·33,500 = 1,240 + 4,560 + 7,370 = 13,170
      expect(r.incomeTax).toBeCloseTo(13_170, 0);
      // OASDI 6.2%·100k + Medicare 1.45%·100k = 6,200 + 1,450 = 7,650 (no Add'l Medicare)
      expect(r.totalContributions).toBeCloseTo(7_650, 0);
      expect(r.takeHome).toBeCloseTo(79_180, 0);
    });

    it('caps Social Security at the wage base and adds Additional Medicare above $200k', () => {
      const r = takeHome(US_TAX, 300_000);
      const oasdi = r.contributions.find((c) => c.name.includes('Social Security'));
      const addl = r.contributions.find((c) => c.name.includes('Additional'));
      expect(oasdi?.amount).toBeCloseTo(184_500 * 0.062, 0); // capped
      expect(addl?.amount).toBeCloseTo((300_000 - 200_000) * 0.009, 0); // applies above floor
    });
  });

  // ── Australia (resident rates + LITO + Medicare levy, 2026–27) ──────────
  describe('Australia', () => {
    it('computes resident income tax and Medicare levy at A$100,000', () => {
      const r = takeHome(AU_TAX, 100_000);
      expect(r.incomeTax).toBeCloseTo(20_520, 2);
      expect(r.totalContributions).toBeCloseTo(2_000, 0);
      expect(r.takeHome).toBeCloseTo(77_480, 0);
    });

    it('applies the LITO and low-income Medicare phase-in', () => {
      const r = takeHome(AU_TAX, 30_000);
      expect(r.creditsApplied).toBe(700);
      expect(r.incomeTax).toBe(1_070);
      expect(r.totalContributions).toBeCloseTo(198.9, 2);
    });
  });

  // ── Ireland (income tax + USC + PRSI, single PAYE, 2026) ─────────────────────
  describe('Ireland', () => {
    it('computes income tax (after credits), PRSI and USC at €50,000', () => {
      const r = takeHome(IE_TAX, 50_000);
      // 20%·44,000 + 40%·6,000 = 11,200; − €4,000 credits = 7,200
      expect(r.incomeTax).toBeCloseTo(7_200, 0);
      const prsi = r.contributions.find((c) => c.name.includes('PRSI'));
      const usc = r.contributions.find((c) => c.name.includes('USC'));
      expect(prsi?.amount).toBeCloseTo(2_100, 0); // 4.2%·50,000
      // USC: 0.5%·12,012 + 2%·16,688 + 3%·21,300 = 60.06 + 333.76 + 639 = 1,032.82
      expect(usc?.amount).toBeCloseTo(1_032.82, 1);
      expect(r.takeHome).toBeCloseTo(39_667.18, 0);
    });

    it('exempts USC entirely below €13,000', () => {
      const r = takeHome(IE_TAX, 12_000);
      const usc = r.contributions.find((c) => c.name.includes('USC'));
      expect(usc?.amount).toBe(0);
    });
  });

  // ── Netherlands (Box 1, below AOW, 2026) ─────────────────────────────────────
  describe('Netherlands', () => {
    it('applies the combined first-bracket rate and tapered credits at €50,000', () => {
      const r = takeHome(NL_TAX, 50_000);
      // 2026: 35.75%·38,883 (=13,900.67) + 37.56%·11,117 (=4,175.55) = 18,076.22 before credits
      // credits: algemene 3,115 − 6.398%·20,264 = 1,818.51
      //          arbeids  5,685 − 6.510%·4,408  = 5,398.04  → 7,216.55 total
      expect(r.incomeTax).toBeCloseTo(10_859.67, 0);
      expect(r.totalContributions).toBe(0); // NI is inside the bracket; Zvw employer-paid
      expect(r.takeHome).toBeCloseTo(39_140.33, 0);
    });
  });

  // ── Germany (§32a formula + social insurance, single, 2026) ──────────────────
  describe('Germany', () => {
    it('uses the §32a formula on a post-deduction base at €50,000', () => {
      const r = takeHome(DE_TAX, 50_000);
      // deductible = 9.3%·50k + (7.3+1.45+1.8)%·50k + 1,230 = 4,650 + 5,275 + 1,230 = 11,155
      // zVE = 38,845 → §32a ≈ 6,846
      expect(r.incomeTax).toBeCloseTo(6_846, 0);
      // employee SS = 4,650 + 650 + 3,650 + 725 + 900 = 10,575
      expect(r.totalContributions).toBeCloseTo(10_575, 0);
      expect(r.takeHome).toBeCloseTo(32_579, 0);
    });

    it('charges no income tax below the Grundfreibetrag', () => {
      const r = takeHome(DE_TAX, 11_000);
      expect(r.incomeTax).toBe(0);
    });
  });

  // ── UAE (no personal income tax) ─────────────────────────────────────────────
  describe('United Arab Emirates', () => {
    it('returns gross as take-home with no income tax or contributions', () => {
      const r = takeHome(AE_TAX, 250_000);
      expect(r.hasIncomeTax).toBe(false);
      expect(r.incomeTax).toBe(0);
      expect(r.totalContributions).toBe(0);
      expect(r.takeHome).toBe(250_000);
    });
  });

  // ── Oman (no personal income tax in 2026; 5% PIT only from 1 Jan 2028) ───────
  describe('Oman', () => {
    it('returns gross as take-home with no income tax or contributions in 2026', () => {
      const r = takeHome(OM_TAX, 50_000);
      expect(r.hasIncomeTax).toBe(false);
      expect(r.incomeTax).toBe(0);
      expect(r.totalContributions).toBe(0);
      expect(r.takeHome).toBe(50_000);
    });
  });

  // ── Regression vectors for the data modules ─────────────────────────────────
  // Each (gross → tax, contributions, take-home) was validated against an official
  // simulator or reputable net-salary calculator during the build (deltas < 2.1%
  // of net; see each module's header + .research/<CODE>.json). These pin the
  // engine's output for those models so a figure change is caught.
  describe('module regression vectors', () => {
    const CASES: Array<[string, typeof US_TAX, number, number, number, number]> = [
      // [name, model, gross, expectedIncomeTax, expectedContributions, expectedTakeHome]
      ['Canada $65k', CA_TAX, 65_000, 6_796.72, 4_718.75, 53_484.53],
      ['Canada $90k', CA_TAX, 90_000, 11_273.35, 5_769.52, 72_957.13],
      ['Canada $150k', CA_TAX, 150_000, 24_481.01, 5_769.52, 119_749.47],
      ['Nigeria ₦2.4m', NG_TAX, 2_400_000, 211_200, 192_000, 1_996_800],
      ['Nigeria ₦6m', NG_TAX, 6_000_000, 783_600, 480_000, 4_736_400],
      ['Nigeria ₦12m', NG_TAX, 12_000_000, 1_777_200, 960_000, 9_262_800],
      ['Turkey ₺600k', TR_TAX, 600_000, 42_318.77, 90_000, 467_681.23],
      ['Turkey ₺1.2m', TR_TAX, 1_200_000, 180_018.77, 180_000, 839_981.23],
      ['Turkey ₺2.4m', TR_TAX, 2_400_000, 498_618.77, 360_000, 1_541_381.23],
      ['France €30k', FR_TAX, 30_000, 787.42, 6_252.08, 22_960.5],
      ['France €40k', FR_TAX, 40_000, 1_966.69, 8_336.1, 29_697.21],
      ['France €60k', FR_TAX, 60_000, 6_423.3, 12_378.78, 41_197.92],
      // Spain 2026: employee social security is 6.50% (MEI 0.13% → 0.15%), ceiling €61,214.40.
      ['Spain €30k', ES_TAX, 30_000, 4_926, 1_950, 23_124],
      ['Spain €45k', ES_TAX, 45_000, 9_474.75, 2_925, 32_600.25],
      // 3,978.94, not .93: 6.50% of the €61,214.40 ceiling = 3,978.936, rounded
      // ONCE on the total rather than across the four contribution lines.
      ['Spain €70k', ES_TAX, 70_000, 18_656.48, 3_978.94, 47_364.58],
      ['Italy €20k', IT_TAX, 20_000, 1_366.7, 1_838, 16_795.3],
      ['Italy €30k', IT_TAX, 30_000, 3_286.6, 2_757, 23_956.4],
      ['Italy €45k', IT_TAX, 45_000, 9_892.16, 4_135.5, 30_972.34],
    ];

    it.each(CASES)('%s', (_name, model, gross, tax, contrib, net) => {
      const r = takeHome(model, gross);
      expect(r.incomeTax).toBeCloseTo(tax, 0);
      expect(r.totalContributions).toBeCloseTo(contrib, 0);
      expect(r.takeHome).toBeCloseTo(net, 0);
    });
  });

  // ── Override models must still produce a reconcilable breakdown ─────────────
  describe('incomeTaxOverride band breakdown', () => {
    it('Spain €70,000: the bands sum to the income tax actually charged', () => {
      const r = takeHome(ES_TAX, 70_000);

      // The formula nets employee SS + €2,000 gastos off the base, so the bands
      // must be summed on ~€64,021, not on the €70,000 gross. Before this fix the
      // breakdown summed to €22,401.50 against a stated €19,710.98 of tax.
      const summed = r.bandBreakdown.reduce((sum, b) => sum + b.amount, 0);
      expect(r.incomeTaxBeforeCredits).toBeCloseTo(19_710.98, 2);
      expect(summed).toBeCloseTo(r.incomeTaxBeforeCredits, 1);
      expect(summed).not.toBeCloseTo(22_401.5, 1);

      // ...and the stated income tax is that total less the personal minimum
      // delivered at the 19% bottom rate (barème(€5,550) = €1,054.50).
      expect(r.creditsApplied).toBeCloseTo(1_054.5, 2);
      expect(r.incomeTax).toBeCloseTo(summed - r.creditsApplied, 1);

      // The top band the breakdown reaches is the 45% one, on the real base.
      const top = r.bandBreakdown.filter((b) => b.taxable > 0).at(-1)!;
      expect(top.rate).toBe(0.45);
      expect(top.taxable).toBeCloseTo(4_021.06, 1);
    });

    it.each(ALL_REGION_MODELS.filter((m) => m.incomeTaxOverride).map((m) => [m.code, m] as const))(
      '%s breakdown reconciles to incomeTaxBeforeCredits at several incomes',
      (_code, model) => {
        for (const gross of [0, 12_000, 30_000, 75_000, 200_000]) {
          const r = calculateRegionTax({ model, grossAnnual: gross });
          const summed = r.bandBreakdown.reduce((sum, b) => sum + b.amount, 0);
          expect(summed).toBeCloseTo(r.incomeTaxBeforeCredits, 1);
        }
      },
    );
  });

  // ── Contribution totals round once, not per line ────────────────────────────
  describe('contribution rounding', () => {
    it('Spain €70,000: 6.50% of the ceiling totals €3,978.94, not €3,978.93', () => {
      const r = takeHome(ES_TAX, 70_000);
      expect(r.totalContributions).toBe(3_978.94);
      // Each displayed line is still rounded, and those DO sum to a cent less —
      // which is exactly why the total is computed from the raw amounts.
      const summedRows = r.contributions.reduce((sum, c) => sum + c.amount, 0);
      expect(Math.abs(summedRows - r.totalContributions)).toBeLessThanOrEqual(0.01);
    });

    it.each(ALL_REGION_MODELS.map((m) => [m.code, m] as const))(
      '%s total never drifts more than a rounding unit from its rows',
      (_code, model) => {
        for (const gross of [25_000, 60_000, 150_000]) {
          const r = calculateRegionTax({ model, grossAnnual: gross });
          const summedRows = r.contributions.reduce((sum, c) => sum + c.amount, 0);
          expect(Math.abs(summedRows - r.totalContributions)).toBeLessThanOrEqual(
            0.01 * Math.max(1, model.contributions.length),
          );
        }
      },
    );
  });

  // ── Jurisdiction resolution ──────────────────────────────────────────────────
  describe('resolveTaxJurisdiction', () => {
    it('routes UK to its own system and maps countries correctly', () => {
      expect(resolveTaxJurisdiction('GB').kind).toBe('uk');
      expect(resolveTaxJurisdiction('US')).toMatchObject({ kind: 'single' });
      expect(resolveTaxJurisdiction('de')).toMatchObject({ kind: 'europe', defaultCode: 'DE' });
      // A euro country we don't model individually still routes to Europe.
      expect(resolveTaxJurisdiction('BE')).toMatchObject({ kind: 'europe' });
      expect(resolveTaxJurisdiction('JP').kind).toBe('unsupported');
      expect(resolveTaxJurisdiction(null).kind).toBe('unsupported');
    });

    it("treats the 'EU' sentinel (generic Europe region) as the Europe picker", () => {
      expect(resolveTaxJurisdiction('EU')).toMatchObject({ kind: 'europe', defaultCode: 'DE' });
      expect(resolveTaxJurisdiction('eu')).toMatchObject({ kind: 'europe' });
    });

    it('reports which codes have a (non-UK) tax model for card gating', () => {
      expect(hasRegionTaxModel('US')).toBe(true);
      expect(hasRegionTaxModel('EU')).toBe(true);
      expect(hasRegionTaxModel('FR')).toBe(true);
      expect(hasRegionTaxModel('GB')).toBe(false); // UK has its own card, not this system
      expect(hasRegionTaxModel('JP')).toBe(false); // no tax data → card hidden
      expect(hasRegionTaxModel(null)).toBe(false);
    });
  });

  // ── Region/currency → tax jurisdiction wiring ───────────────────────────────
  // Changing region or currency persists region_code derived from the currency;
  // the tax card follows it, and hides for currencies/regions with no model.
  describe('currency → tax region mapping', () => {
    it('maps every supported currency to a unique region code', () => {
      expect(CURRENCY_TO_REGION_CODE).toEqual({
        GBP: 'GB', EUR: 'EU', USD: 'US', CAD: 'CA', AUD: 'AU', NGN: 'NG', AED: 'AE', TRY: 'TR', OMR: 'OM', EGP: 'EG', GMD: 'GM',
      });
      // Unique regions → unique currencies (so currency determines the jurisdiction).
      const codes = Object.values(CURRENCY_TO_REGION_CODE);
      expect(new Set(codes).size).toBe(codes.length);
    });

    it('resolves currency → region_code → the right tax experience', () => {
      expect(resolveTaxJurisdiction(regionCodeForCurrency('USD'))).toMatchObject({ kind: 'single', model: { code: 'US' } });
      expect(resolveTaxJurisdiction(regionCodeForCurrency('CAD'))).toMatchObject({ kind: 'single', model: { code: 'CA' } });
      expect(resolveTaxJurisdiction(regionCodeForCurrency('AUD'))).toMatchObject({ kind: 'single', model: { code: 'AU' } });
      expect(resolveTaxJurisdiction(regionCodeForCurrency('NGN'))).toMatchObject({ kind: 'single', model: { code: 'NG' } });
      expect(resolveTaxJurisdiction(regionCodeForCurrency('AED'))).toMatchObject({ kind: 'single', model: { code: 'AE' } });
      expect(resolveTaxJurisdiction(regionCodeForCurrency('OMR'))).toMatchObject({ kind: 'single', model: { code: 'OM' } });
      expect(resolveTaxJurisdiction(regionCodeForCurrency('TRY'))).toMatchObject({ kind: 'single', model: { code: 'TR' } });
      expect(resolveTaxJurisdiction(regionCodeForCurrency('EUR')).kind).toBe('europe');
      expect(resolveTaxJurisdiction(regionCodeForCurrency('GBP')).kind).toBe('uk');
    });

    it('returns null region code for an unknown currency → card hidden', () => {
      expect(regionCodeForCurrency('JPY')).toBeNull();
      expect(regionCodeForCurrency(null)).toBeNull();
      expect(resolveTaxJurisdiction(regionCodeForCurrency('JPY')).kind).toBe('unsupported');
    });
  });
});
