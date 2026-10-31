import {
    buildRestructureProposal,
    computeMonthlyGoalContribution,
    obligationBudgetCategory,
    sumMonthlyGoalsNeed,
    type BaselineLite,
    type RestructureInput,
} from '../lib/budgetRestructure';

const NOW = '2026-06-22T12:00:00Z';

it('assigns clearly named rent and mortgage obligations to Housing', () => {
    expect(obligationBudgetCategory('Monthly rent')).toBe('Housing');
    expect(obligationBudgetCategory('Mortgage payment')).toBe('Housing');
    expect(obligationBudgetCategory('Electricity')).toBe('Bills');
    expect(obligationBudgetCategory('Unknown recurring payment')).toBe('Bills');
    expect(obligationBudgetCategory(null)).toBe('Bills');
});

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
    it('keeps three-decimal currency amounts consistent across limits, totals and change rows', () => {
        const r = buildRestructureProposal(input({
            baselines: [{ category: 'Housing', mean_monthly: 100.001, sample_count: 3 }],
            currencyCode: 'OMR',
            monthlyIncome: 500.007,
        }));
        expect(r.proposedLimits.Housing).toBe(100.001);
        expect(r.spendableTotal).toBe(100.001);
        expect(r.proposals.find(p => p.category === 'Housing')?.proposed).toBe(100.001);
        expect(r.proposedSavings).toBe(r.proposedLimits.Savings);
    });
    it('reserves rent in Housing instead of adding the same commitment again under Bills', () => {
        const r = buildRestructureProposal(input({
            baselines: [
                { category: 'Housing', mean_monthly: 1000, sample_count: 3 },
                { category: 'Bills', mean_monthly: 200, sample_count: 3 },
                { category: 'Food', mean_monthly: 300, sample_count: 3 },
            ],
            monthlyBillsNeed: 200,
            monthlyObligationFloors: { Housing: 1000, Bills: 200 },
        }));
        expect(r.proposedLimits.Housing).toBe(1000);
        expect(r.proposedLimits.Bills).toBe(200);
        expect(r.spendableTotal).toBe(1500);
        expect(r.proposedSavings).toBe(450);
        expect(r.billsCovered).toBe(true);
    });

    it('preserves a named rent obligation with no housing transactions and exposes an unaffordable total', () => {
        const r = buildRestructureProposal(input({
            baselines: [{ category: 'Food', mean_monthly: 200, sample_count: 3 }],
            monthlyIncome: 1000,
            monthlyBillsNeed: 100,
            monthlyObligationFloors: { Housing: 1100, Bills: 100 },
        }));
        expect(r.proposedLimits.Housing).toBe(1100);
        expect(r.proposedLimits.Bills).toBe(100);
        expect(r.billsCovered).toBe(false);
        expect(r.overIncome).toBe(true);
        expect(r.reason).toContain('more than your income');
    });
    it('preserves existing categories while learning from a provisional partial month', () => {
        const r = buildRestructureProposal(input({
            baselines: [{ category: 'Food', mean_monthly: 200, sample_count: 0 }],
            currentBudgets: { Food: 400, Transport: 150, Shopping: 100 },
        }));
        // Logging less than a limit never cuts it in a rebalance.
        expect(r.proposedLimits.Food).toBe(400);
        expect(r.proposedLimits.Transport).toBe(150);
        expect(r.proposedLimits.Shopping).toBe(100);
    });

    it('keeps budgeted lines when less or nothing is tracked (hand-logged apps miss spending)', () => {
        const r = buildRestructureProposal(input({
            baselines: [{ category: 'Food', mean_monthly: 200, sample_count: 3 }],
            currentBudgets: { Food: 400, Shopping: 100 },
        }));
        // Food logged less than its limit: a rebalance never cuts a line for that.
        expect(r.proposedLimits.Food).toBe(400);
        // Shopping has no tracked spending at all — hand-logged or an unlinked
        // account never shows up in a baseline — so its budgeted line is kept,
        // not wiped to 0.
        expect(r.proposedLimits.Shopping).toBe(100);
    });

    it('does not blend a newly observed fixed rent below its actual cost in an early estimate', () => {
        const r = buildRestructureProposal(input({
            baselines: [{ category: 'Housing', mean_monthly: 1500, sample_count: 1 }],
            currentBudgets: { Housing: 1000 },
        }));
        expect(r.proposedLimits.Housing).toBe(1500);
    });
    it('does not propose anything without learned baselines', () => {
        const r = buildRestructureProposal(input({ baselines: [] }));
        expect(r.warranted).toBe(false);
        expect(r.proposals).toEqual([]);
    });

    it('proposes a grounded budget when the user has none, guaranteeing a savings floor', () => {
        const r = buildRestructureProposal(input({ currentBudgets: {} }));
        expect(r.warranted).toBe(true);
        expect(r.noBudget).toBe(true);
        expect(r.reason.toLowerCase()).toContain('built from how you spend, with room');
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

it('includes urgent goals due later in the current month, at what is left to save', () => {
    // Counted (not £0), and in full this month: no more than is left. Scaling it up to a
    // month's rate (over £1,000 for £300 due in days) zeroed flexible spending once the
    // Rebalance cap was removed (stress review 2026-10-30).
    expect(computeMonthlyGoalContribution({ target_amount: 300, current_amount: 0, target_date: '2026-06-29' }, NOW)).toBe(300);
});
it('does not silently lower fixed rent to make an unaffordable plan fit', () => {
    const result = buildRestructureProposal(input({ monthlyIncome: 800, currentBudgets: { Housing: 1200 }, monthlyBillsNeed: 200, monthlyGoalsNeed: 300 }));
    expect(result.proposedLimits.Housing).toBeGreaterThanOrEqual(1200);
    expect(result.proposedSavings).toBe(0);
    expect(result.billsCovered).toBe(false);
    expect(result.goalsCovered).toBe(false);
    expect(result.overIncome).toBe(true);
    expect(result.reason).toContain('more than your income');
});
it('explains goal shortfalls instead of claiming that every goal is covered', () => {
    const result = buildRestructureProposal(input({ monthlyGoalsNeed: 5000 }));
    expect(result.goalsCovered).toBe(false);
    expect(result.overIncome).toBe(false);
    expect(result.reason).toContain('goal deadlines need');
});

describe('forecast-based budget proposals', () => {
    const now = '2026-09-19T12:00:00Z';
    const forecast = { target_month: '2026-09', expected_amount: 750, lower_amount: 650, upper_amount: 850,
        method: 'trend' as const, confidence: 'medium' as const, sample_months: 3, backtest_mae: null };
    const foodBaseline: BaselineLite = { category: 'Food', mean_monthly: 450, sample_count: 3, forecast };

    it('uses the current forecast rather than the backward-looking rolling mean', () => {
        const result = buildRestructureProposal(input({ now, baselines: [foodBaseline] }));
        // The forecast driving the LIMIT is what proves it reached the plan;
        // forecast ranges and model names are gone from the reason by design.
        expect(result.proposedLimits.Food).toBe(750);
        expect(result.reason).not.toMatch(/estimated range|recent trend|seasonal pattern|Forecast confidence/);
        expect(result.reason).toContain('Built from how you spend, with room for your bills and goals.');
        expect(foodBaseline.mean_monthly).toBe(450);
    });

    it('keeps seasonal categories whose recent rolling mean is zero', () => {
        const result = buildRestructureProposal(input({ now, baselines: [{ category: 'Shopping', mean_monthly: 0, sample_count: 3,
            forecast: { ...forecast, method: 'seasonal', expected_amount: 600, lower_amount: 500, upper_amount: 700, sample_months: 24 } }] }));
        expect(result.proposedLimits.Shopping).toBe(600);
        expect(result.reason).not.toMatch(/estimated range|recent trend|seasonal pattern|Forecast confidence/);
        expect(result.reason).toContain('Built from how you spend, with room for your bills and goals.');
    });

    it.each([
        { target_month: '2026-08' }, { target_month: '2026-10' }, { target_month: '2026-9' },
        { expected_amount: NaN }, { expected_amount: Infinity }, { expected_amount: -1 },
        { lower_amount: -1 }, { lower_amount: 800 }, { upper_amount: 700 }, { upper_amount: Infinity },
        { method: 'unknown' }, { confidence: 'certain' }, { sample_months: -1 }, { sample_months: 0 }, { sample_months: 1.5 },
        { backtest_mae: -1 }, { backtest_mae: NaN },
    ])('falls back to the rolling mean for an invalid or stale forecast: %p', patch => {
        const result = buildRestructureProposal(input({ now, baselines: [{ ...foodBaseline, forecast: { ...forecast, ...patch } as typeof forecast }] }));
        expect(result.proposedLimits.Food).toBe(450);
        expect(result.reason).not.toMatch(/estimated range|recent trend|seasonal pattern|Forecast confidence/);
    });

    it('keeps legacy baselines usable and ignores predictions when the reference date is invalid', () => {
        const result = buildRestructureProposal(input({ now: 'not-a-date', baselines: [foodBaseline] }));
        expect(result.proposedLimits.Food).toBe(450);
    });

    it('keeps provisional-history blending even when a forecast payload is present', () => {
        const result = buildRestructureProposal(input({ now,
            baselines: [{ ...foodBaseline, sample_count: 0, forecast: { ...forecast, sample_months: 1, confidence: 'low' } }],
            currentBudgets: { Food: 400, Transport: 150, Shopping: 100 },
        }));
        expect(result.proposedLimits.Food).toBe(487.5);
        expect(result.proposedLimits.Transport).toBe(150);
        expect(result.proposedLimits.Shopping).toBe(100);
    });

    it('uses forecast sample months when a legacy-compatible caller omits the baseline count', () => {
        const result = buildRestructureProposal(input({ now,
            baselines: [{ ...foodBaseline, sample_count: undefined, forecast: { ...forecast, sample_months: 1 } }],
            currentBudgets: { Food: 400, Transport: 150 },
        }));
        expect(result.proposedLimits.Food).toBe(487.5);
        expect(result.proposedLimits.Transport).toBe(150);
    });

    it('keeps fixed rent and caps discretionary forecast allocations to affordable limits', () => {
        const result = buildRestructureProposal(input({ now, monthlyIncome: 2000,
            currentBudgets: { Housing: 1000 }, monthlyBillsNeed: 200,
            baselines: [
                { category: 'Housing', mean_monthly: 1000, sample_count: 3,
                    forecast: { ...forecast, method: 'level', expected_amount: 800, lower_amount: 700, upper_amount: 900 } },
                { category: 'Shopping', mean_monthly: 450, sample_count: 3,
                    forecast: { ...forecast, expected_amount: 900, lower_amount: 800, upper_amount: 1000 } },
            ],
        }));
        expect(result.proposedLimits.Housing).toBe(1000);
        expect(result.proposedLimits.Bills).toBe(200);
        expect(result.proposedLimits.Shopping).toBeLessThan(900);
        expect(result.spendableTotal + result.proposedSavings).toBeLessThanOrEqual(2000);
        expect(result.reason).not.toMatch(/estimated range|recent trend|seasonal pattern|Forecast confidence/);
        // Drifted from the existing budget, and a forecast-driven limit (Shopping)
        // sits below what the person usually spends there.
        expect(result.reason).toContain('Your spending has moved away from your budget');
        expect(result.reason).toContain('Some limits are below what you usually spend');
    });
});

it('adapts existing variable limits gradually when forecast confidence is low despite several observations', () => {
    const result = buildRestructureProposal(input({ now: '2026-09-19T12:00:00Z',
        baselines: [{ category: 'Food', mean_monthly: 450, sample_count: 3, forecast: {
            target_month: '2026-09', expected_amount: 750, lower_amount: 100, upper_amount: 1400,
            confidence: 'low', method: 'level', sample_months: 3, backtest_mae: 300,
        } }],
        currentBudgets: { Food: 400, Transport: 150, Shopping: 100 },
    }));
    expect(result.proposedLimits.Food).toBe(487.5);
    expect(result.proposedLimits.Transport).toBe(150);
    expect(result.proposedLimits.Shopping).toBe(100);
    expect(result.reason).not.toMatch(/estimated range|recent trend|seasonal pattern|Forecast confidence/);
    expect(result.reason).toContain('Your spending has moved away from your budget');
    // The low-confidence forecast's expected amount still exceeds the blended
    // (gradually-adapted) limit, so the under-spend warning still fires.
    expect(result.reason).toContain('Some limits are below what you usually spend');
});

it('uses established seasonal evidence even when recent rolling observations are empty', () => {
    const result = buildRestructureProposal(input({ now: '2026-12-01T12:00:00Z',
        baselines: [{ category: 'Shopping', mean_monthly: 0, sample_count: 0, forecast: {
            target_month: '2026-12', expected_amount: 600, lower_amount: 540, upper_amount: 660,
            confidence: 'high', method: 'seasonal', sample_months: 36, backtest_mae: 0,
        } }],
        currentBudgets: { Shopping: 100 },
    }));
    expect(result.proposedLimits.Shopping).toBe(600);
    expect(result.reason).not.toMatch(/estimated range|recent trend|seasonal pattern|Forecast confidence/);
    expect(result.reason).toContain('Your spending has moved away from your budget');
});
