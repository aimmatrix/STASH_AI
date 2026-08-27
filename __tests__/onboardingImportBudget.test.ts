import { resolveImportBudgetBasis } from '../lib/onboardingImportBudget';

describe('resolveImportBudgetBasis', () => {
    it('uses the user income and caps an over-income budget', () => {
        const r = resolveImportBudgetBasis('1000', 0, 1250);
        expect(r.income).toBe(1000);
        expect(r.scale).toBeCloseTo(0.8);
        expect(r.pctBase).toBe(1000);
    });

    it('falls back to the AI estimate when the user skipped income', () => {
        const r = resolveImportBudgetBasis('', 900, 800);
        expect(r.income).toBe(900);
        expect(r.scale).toBe(1); // under income → no cap
        expect(r.pctBase).toBe(900);
    });

    // The live £0/£0/£0 bug (2026-08-27): no user income + no AI estimate used
    // to fall back to a placeholder income of 1, scaling every category to £0.
    it('never caps when no income signal exists — the AI split stands', () => {
        const r = resolveImportBudgetBasis('', 0, 812);
        expect(r.income).toBe(0);
        expect(r.scale).toBe(1);
        expect(r.pctBase).toBe(812); // percentages read against the budget total
    });

    it('does not cap when the budget already fits the income', () => {
        const r = resolveImportBudgetBasis('2000', 0, 1500);
        expect(r.scale).toBe(1);
        expect(r.pctBase).toBe(2000);
    });

    it('survives junk income inputs', () => {
        expect(resolveImportBudgetBasis('abc', null, 500).income).toBe(0);
        expect(resolveImportBudgetBasis(undefined, undefined, 500).scale).toBe(1);
        expect(resolveImportBudgetBasis(NaN, 0, 500).income).toBe(0);
        expect(resolveImportBudgetBasis('-50', -10, 500).income).toBe(0);
    });

    it('empty budget with no income yields a zero pctBase without dividing', () => {
        const r = resolveImportBudgetBasis('', 0, 0);
        expect(r.pctBase).toBe(0);
        expect(r.scale).toBe(1);
    });
});
