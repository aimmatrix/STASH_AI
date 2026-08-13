import { computeStatementScore } from '../lib/statementScore';
import type { SpendingAudit, CategorySpend } from '../lib/spendingAudit';

function cat(
    category: string,
    monthlyAvg: number,
    income: number,
    bucket: CategorySpend['bucket'] = 'needs',
): CategorySpend {
    return {
        category,
        bucket,
        monthlyAvg,
        pctOfIncome: income > 0 ? monthlyAvg / income : 0,
        sampleMonths: 3,
    };
}

function makeAudit(overrides: Partial<SpendingAudit> = {}): SpendingAudit {
    const income = overrides.income ?? 3000;
    return {
        monthsCovered: 3,
        transactionCount: 120,
        confidence: 'high',
        hasSufficientData: true,
        usedPartialMonth: false,
        income,
        incomeWasEstimated: false,
        totalMonthlySpend: 2400,
        savingsRate: income > 0 ? (income - 2400) / income : 0,
        byCategory: [],
        buckets: { needs: 1700, wants: 700, savings: 0 },
        recurringMonthly: 150,
        discretionaryMonthly: 700,
        oneOffMonthlyReserve: 0,
        flags: [],
        insights: [],
        hasData: true,
        ...overrides,
    };
}

const baseInput = {
    subscriptionsMonthly: 60,
    subscriptionCount: 4,
    duplicateGroupCount: 0,
    currencySymbol: '£',
};

describe('computeStatementScore', () => {
    it('scores a healthy profile as excellent/solid with no watchouts', () => {
        const income = 3000;
        const audit = makeAudit({
            income,
            totalMonthlySpend: 2250,
            savingsRate: 0.25,
            buckets: { needs: 1650, wants: 600, savings: 0 },
            byCategory: [
                cat('Housing', 900, income),
                cat('Food', 300, income),
                cat('Transport', 150, income),
            ],
        });
        const result = computeStatementScore({ ...baseInput, audit });
        expect(result.score).toBeGreaterThanOrEqual(80);
        expect(result.band).toBe('excellent');
        expect(result.watchOut).toHaveLength(0);
        expect(result.doingWell.length).toBeGreaterThan(0);
        expect(result.components.savings).toBe(100);
    });

    it('flags overspending categories and zero savings', () => {
        const income = 2000;
        const audit = makeAudit({
            income,
            totalMonthlySpend: 2000,
            savingsRate: 0,
            buckets: { needs: 900, wants: 1100, savings: 0 },
            byCategory: [
                cat('Shopping', 500, income, 'wants'),
                cat('Entertainment', 350, income, 'wants'),
                cat('Food', 250, income),
            ],
        });
        const result = computeStatementScore({ ...baseInput, audit });
        expect(result.score).toBeLessThan(65);
        expect(result.watchOut.length).toBeGreaterThan(0);
        expect(result.watchOut.some((w) => w.category === 'Shopping')).toBe(true);
        // No-buffer warning present.
        expect(result.watchOut.some((w) => w.text.includes('buffer'))).toBe(true);
    });

    it('penalises duplicate subscriptions and surfaces a cancel step first', () => {
        const audit = makeAudit();
        const withDupes = computeStatementScore({
            ...baseInput,
            duplicateGroupCount: 2,
            audit,
        });
        const without = computeStatementScore({ ...baseInput, audit });
        expect(withDupes.components.subscriptions).toBeLessThan(
            without.components.subscriptions,
        );
        expect(withDupes.steps[0]).toMatch(/duplicate/i);
        expect(withDupes.watchOut.some((w) => w.text.match(/duplicate/i))).toBe(true);
    });

    it('redistributes the savings weight when income is unknown', () => {
        const audit = makeAudit({
            income: 0,
            savingsRate: 0,
            totalMonthlySpend: 1500,
            buckets: { needs: 1100, wants: 400, savings: 0 },
        });
        const result = computeStatementScore({ ...baseInput, audit });
        expect(result.components.savings).toBeNull();
        expect(result.score).toBeGreaterThanOrEqual(5);
        expect(result.score).toBeLessThanOrEqual(98);
    });

    it('always includes the apply-plan step and never exceeds 3 steps', () => {
        const audit = makeAudit({ savingsRate: 0.01 });
        const result = computeStatementScore({
            ...baseInput,
            duplicateGroupCount: 3,
            audit,
        });
        expect(result.steps.length).toBeLessThanOrEqual(3);
        const healthy = computeStatementScore({ ...baseInput, audit: makeAudit({ savingsRate: 0.3 }) });
        expect(healthy.steps[healthy.steps.length - 1]).toMatch(/Stash Plan/);
    });

    it('clamps to the 5–98 range', () => {
        const audit = makeAudit({
            income: 1000,
            savingsRate: -1,
            totalMonthlySpend: 3000,
            buckets: { needs: 500, wants: 2500, savings: 0 },
        });
        const result = computeStatementScore({
            ...baseInput,
            subscriptionsMonthly: 500,
            duplicateGroupCount: 5,
            audit,
        });
        expect(result.score).toBeGreaterThanOrEqual(5);
        const perfect = computeStatementScore({
            ...baseInput,
            subscriptionsMonthly: 10,
            audit: makeAudit({ savingsRate: 0.5, buckets: { needs: 1400, wants: 100, savings: 0 } }),
        });
        expect(perfect.score).toBeLessThanOrEqual(98);
    });
});
