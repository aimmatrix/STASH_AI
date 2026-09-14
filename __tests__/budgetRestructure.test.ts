import {
    buildRestructureProposal,
    computeMonthlyGoalContribution,
    sumMonthlyGoalsNeed,
    type BaselineLite,
    type RestructureInput,
} from '../lib/budgetRestructure';

const NOW = '2026-06-22T12:00:00Z';

const baselines: BaselineLite[] = [
    { category: 'Housing', mean_monthly: 1000 },
    { category: 'Food', mean_monthly: 500 },
    { category: 'Transport', mean_monthly: 200 },
    { category: 'Shopping', mean_monthly: 300 },
    { category: 'Entertainment', mean_monthly: 200 },
];

function input(over: Partial<RestructureInput>): RestructureInput {
    return {
        baselines,
        currentBudgets: {},
        monthlyIncome: 3000,
        monthlyBillsNeed: 0,
        monthlyGoalsNeed: 0,
        currencySymbol: '£',
        ...over,
    };
}

describe('computeMonthlyGoalContribution', () => {
    it('divides the remaining amount over whole months to the deadline', () => {
        // £1200 target, £200 saved, deadline 4 months out → £1000 / 4 = £250.
        expect(
            computeMonthlyGoalContribution(
                { target_amount: 1200, current_amount: 200, target_date: '2026-10-22' },
                NOW,
            ),
        ).toBeCloseTo(250, 0);
    });

    it('returns 0 for goals with no deadline or an overdue deadline', () => {
        expect(computeMonthlyGoalContribution({ target_amount: 1000, current_amount: 0, target_date: null }, NOW)).toBe(0);
        expect(computeMonthlyGoalContribution({ target_amount: 1000, current_amount: 0, target_date: '2026-05-01' }, NOW)).toBe(0);
    });

    it('sums across deadline goals', () => {
        const total = sumMonthlyGoalsNeed(
            [
                { target_amount: 1200, current_amount: 200, target_date: '2026-10-22' }, // 250
                { target_amount: 600, current_amount: 0, target_date: null }, // 0
            ],
            NOW,
        );
        expect(total).toBeCloseTo(250, 0);
    });
});

describe('buildRestructureProposal', () => {
    it('does not propose anything without learned baselines', () => {
        const r = buildRestructureProposal(input({ baselines: [] }));
        expect(r.warranted).toBe(false);
        expect(r.proposals).toEqual([]);
    });

    it('proposes a grounded budget when the user has none, guaranteeing a savings floor', () => {
        const r = buildRestructureProposal(input({ currentBudgets: {} }));
        expect(r.warranted).toBe(true);
        expect(r.reason.toLowerCase()).toContain("don't have a budget");
        // Income-scaled with a >=15% savings floor.
        expect(r.proposedSavings).toBeGreaterThanOrEqual(Math.round(3000 * 0.15) - 1);
        // Spendable total never exceeds income.
        expect(r.spendableTotal + r.proposedSavings).toBeLessThanOrEqual(3000 + 2);
        expect(r.proposedLimits.Housing).toBeGreaterThan(0);
    });

    it('floors Bills to cover obligations', () => {
        const r = buildRestructureProposal(input({ currentBudgets: { Housing: 1000, Food: 500 }, monthlyBillsNeed: 700 }));
        expect(r.proposedLimits.Bills).toBeGreaterThanOrEqual(700);
        expect(r.billsCovered).toBe(true);
    });

    it('floors Savings to cover deadline goals', () => {
        const r = buildRestructureProposal(input({ currentBudgets: { Housing: 1000 }, monthlyGoalsNeed: 600 }));
        expect(r.proposedSavings).toBeGreaterThanOrEqual(600);
        expect(r.goalsCovered).toBe(true);
    });

    it('funds needs first — rent + bills survive even when a goal wants a lot', () => {
        const r = buildRestructureProposal(
            input({ currentBudgets: { Housing: 1000 }, monthlyBillsNeed: 1200, monthlyGoalsNeed: 800, monthlyIncome: 3000 }),
        );
        const total = Object.values(r.proposedLimits).reduce((s, v) => s + v, 0);
        expect(total).toBeLessThanOrEqual(3000 + 2);
        expect(r.proposedLimits.Bills).toBeGreaterThanOrEqual(1200); // obligations covered (a need)
        expect(r.proposedLimits.Housing).toBeGreaterThanOrEqual(900); // rent NOT starved to feed the goal
        expect(r.proposedSavings).toBeLessThanOrEqual(800); // an aggressive goal can't dominate
    });

    it('flags a budget that no longer reserves bills + goals', () => {
        // Current spendable budget eats the whole income, leaving nothing for the £500/mo goal.
        const r = buildRestructureProposal(
            input({ currentBudgets: { Housing: 1500, Food: 900, Shopping: 600 }, monthlyGoalsNeed: 500 }),
        );
        expect(r.warranted).toBe(true);
    });

    it('preserves a budgeted essential (Housing) that has no spending baseline', () => {
        // User pays rent from an unlinked account → Housing has a budget but no
        // transactions, so no baseline. It must NOT be wiped to £0.
        const r = buildRestructureProposal(
            input({
                baselines: [
                    { category: 'Food', mean_monthly: 400 },
                    { category: 'Transport', mean_monthly: 150 },
                ],
                currentBudgets: { Housing: 1289, Food: 400 },
                monthlyIncome: 2000,
            }),
        );
        expect(r.proposedLimits.Housing).toBeGreaterThan(0);
        // And the whole plan still fits income.
        const total = Object.values(r.proposedLimits).reduce((s, v) => s + v, 0);
        expect(total).toBeLessThanOrEqual(2000 + 2);
    });

    it('uses the income it is given (a wrong, inflated income would balloon savings)', () => {
        // Regression for the live bug: a £2,000 user must never get a £14k budget.
        const r = buildRestructureProposal(input({ monthlyIncome: 2000, currentBudgets: { Housing: 1000 } }));
        const total = Object.values(r.proposedLimits).reduce((s, v) => s + v, 0);
        expect(total).toBeLessThanOrEqual(2000 + 2);
        expect(r.proposedSavings).toBeLessThanOrEqual(2000);
    });

    it('produces sorted before/after proposals', () => {
        const r = buildRestructureProposal(input({ currentBudgets: { Housing: 200, Shopping: 800 } }));
        expect(r.proposals.length).toBeGreaterThan(0);
        for (let i = 1; i < r.proposals.length; i++) {
            expect(Math.abs(r.proposals[i - 1].delta)).toBeGreaterThanOrEqual(Math.abs(r.proposals[i].delta));
        }
    });
});

it('includes urgent goals due later in the current month', () => {
    expect(computeMonthlyGoalContribution({ target_amount: 300, current_amount: 0, target_date: '2026-06-29' }, NOW)).toBeGreaterThan(1000);
});
it('does not silently lower fixed rent to make an unaffordable plan fit', () => {
    const result = buildRestructureProposal(input({ monthlyIncome: 800, currentBudgets: { Housing: 1200 }, monthlyBillsNeed: 200, monthlyGoalsNeed: 300 }));
    expect(result.proposedLimits.Housing).toBeGreaterThanOrEqual(1200);
    expect(result.proposedSavings).toBe(0);
    expect(result.billsCovered).toBe(false);
    expect(result.goalsCovered).toBe(false);
    expect(result.reason).toContain('exceed your income');
});
it('explains goal shortfalls instead of claiming that every goal is covered', () => {
    const result = buildRestructureProposal(input({ monthlyGoalsNeed: 5000 }));
    expect(result.goalsCovered).toBe(false);
    expect(result.reason).toContain('Adjust the deadlines');
});
