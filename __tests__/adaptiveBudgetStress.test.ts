import { buildPersonality, type RawTxn } from '../supabase/functions/_shared/personality';
import { buildRestructureProposal } from '../lib/budgetRestructure';

const NOW = '2026-09-19T12:00:00Z';

function monthHistory(month: number, food: number): RawTxn[] {
    const date = (day: number) => `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T12:00:00Z`;
    return [
        ...Array.from({ length: 12 }, (_, i) => ({ amount: -food / 12, category: 'Food', created_at: date(i + 1) })),
        ...Object.entries({ Housing: 1000, Bills: 200, Transport: 100, Shopping: 100 }).map(([category, amount]) => ({ amount: -amount, category, created_at: date(15) })),
    ];
}

describe('adaptive budgeting with longitudinal dummy histories', () => {
    it('gains confidence and adapts allocations as complete months of evidence accumulate', () => {
        let history: RawTxn[] = [];
        const readings: number[] = [];
        for (const [index, food] of [300, 450, 600].entries()) {
            history = [...history, ...monthHistory(index + 6, food)];
            const personality = buildPersonality({ transactions: history, now: NOW, monthlyIncome: 3000 });
            const proposal = buildRestructureProposal({
                baselines: personality.baselines, currentBudgets: {}, monthlyIncome: 3000,
                monthlyBillsNeed: 200, monthlyGoalsNeed: 0, now: NOW,
            });
            readings.push(personality.archetype_confidence);
            expect(personality.months_observed).toBe(index + 1);
            expect(proposal.proposedLimits.Food).toBe([300, 375, 750][index]);
            expect(personality.baselines.find(b => b.category === 'Food')?.mean_monthly).toBe([300, 375, 450][index]);
            expect(proposal.spendableTotal).toBe([1700, 1775, 2150][index]);
            expect(proposal.proposedLimits.Housing).toBe(1000);
            expect(proposal.proposedSavings).toBe(450);
        }
        expect(readings[1]).toBeGreaterThan(readings[0]);
        expect(readings[2]).toBeGreaterThan(readings[1]);
    });

    it('learns a sustained new level when old months age out of the rolling window', () => {
        const oldHistory = [6, 7, 8].flatMap(month => monthHistory(month, 300));
        const changedHistory = [...oldHistory, ...[9, 10, 11].flatMap(month => monthHistory(month, 600))];
        const before = buildPersonality({ transactions: oldHistory, now: NOW, monthlyIncome: 3000 });
        const after = buildPersonality({ transactions: changedHistory, now: '2026-12-19', monthlyIncome: 3000 });
        expect(before.baselines.find(b => b.category === 'Food')?.mean_monthly).toBe(300);
        expect(after.baselines.find(b => b.category === 'Food')?.mean_monthly).toBe(600);
    });

    it('keeps fixed costs and reports affordability honestly across 200 varied household histories', () => {
        for (let scenario = 1; scenario <= 200; scenario++) {
            const income = 500 + scenario * 23.17;
            const housing = 600 + (scenario % 13) * 72.31;
            const bills = 100 + (scenario % 7) * 18.39;
            const food = 100 + (scenario % 11) * 39.73;
            const baselines = [
                { category: 'Housing', mean_monthly: housing, sample_count: 3 },
                { category: 'Bills', mean_monthly: bills, sample_count: 3 },
                { category: 'Food', mean_monthly: food, sample_count: 3 },
                { category: 'Shopping', mean_monthly: scenario * 10.11, sample_count: 3 },
            ];
            const proposal = buildRestructureProposal({
                baselines, currentBudgets: {}, monthlyIncome: income,
                monthlyBillsNeed: bills, monthlyGoalsNeed: scenario * 2.13,
            });
            for (const amount of Object.values(proposal.proposedLimits)) {
                expect(Number.isFinite(amount)).toBe(true);
                expect(amount).toBeGreaterThanOrEqual(0);
            }
            expect(proposal.proposedLimits.Housing).toBeCloseTo(housing, 2);
            expect(proposal.proposedLimits.Bills).toBeCloseTo(bills, 2);
            const total = proposal.spendableTotal + proposal.proposedSavings;
            if (housing + bills + food <= income) {
                expect(total).toBeLessThanOrEqual(income + 0.01);
                expect(proposal.billsCovered).toBe(true);
            } else {
                expect(proposal.billsCovered).toBe(false);
                expect(proposal.proposedSavings).toBe(0);
                expect(proposal.overIncome).toBe(true);
                expect(proposal.reason).toContain('more than your income');
            }
        }
    });
});

it('uses a genuine current-month trend forecast without confusing it with the learned historical mean', () => {
    const transactions = [300, 450, 600].flatMap((food, index) => monthHistory(6 + index, food));
    const personality = buildPersonality({ transactions, now: NOW, monthlyIncome: 3000 });
    const food = personality.baselines.find(baseline => baseline.category === 'Food');
    expect(food?.mean_monthly).toBe(450);
    expect(food?.forecast).toMatchObject({ target_month: '2026-09', expected_amount: 750, method: 'trend', sample_months: 3 });
    const proposal = buildRestructureProposal({ baselines: personality.baselines, currentBudgets: {}, monthlyIncome: 3000,
        monthlyBillsNeed: 200, monthlyGoalsNeed: 0, currencySymbol: '£', currencyCode: 'GBP', now: NOW });
    expect(proposal.proposedLimits.Food).toBe(750);
    // The forecast month/amount reaching the plan is proven by the LIMIT above;
    // forecast wording itself is gone from the reason by design.
    expect(proposal.reason).not.toMatch(/estimated range|recent trend|seasonal pattern|Forecast confidence/);
    expect(proposal.reason).toContain('Built from how you spend, with room for your bills and goals.');
    expect(proposal.spendableTotal + proposal.proposedSavings).toBeLessThanOrEqual(3000);
});

it('uses recurring December spending when three years of history support an annual forecast', () => {
    const transactions: RawTxn[] = Array.from({ length: 36 }, (_, index) => {
        const date = new Date(Date.UTC(2023, 11 + index, 15, 12));
        return { category: 'Food', amount: date.getUTCMonth() === 11 ? -600 : -100, created_at: date.toISOString() };
    });
    const now = '2026-12-01T12:00:00Z';
    const personality = buildPersonality({ transactions, now, monthlyIncome: 3000 });
    const food = personality.baselines.find(baseline => baseline.category === 'Food');
    expect(food?.mean_monthly).toBe(100);
    expect(food?.forecast).toMatchObject({ target_month: '2026-12', expected_amount: 600, method: 'seasonal' });
    const proposal = buildRestructureProposal({ baselines: personality.baselines, currentBudgets: {}, monthlyIncome: 3000,
        monthlyBillsNeed: 0, monthlyGoalsNeed: 0, currencySymbol: '£', currencyCode: 'GBP', now });
    expect(proposal.proposedLimits.Food).toBe(600);
    expect(proposal.reason).not.toMatch(/estimated range|recent trend|seasonal pattern|Forecast confidence/);
    expect(proposal.reason).toContain('Built from how you spend, with room for your bills and goals.');
});
