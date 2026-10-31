/**
 * Regression: the rebalance proposed "Other −£2,500" on an account whose Other
 * line had no tracked spending (2026-09-28). Stash is mostly logged by hand,
 * so logging less than a limit (or nothing) is not evidence the money goes
 * unspent. Owner's rule: a rebalance never cuts a line for that; it raises
 * lines people overspend, protects bills and goals, and trims only the part
 * of a line above tracked spending, only to fit income or reach savings.
 * Build from spending, which the person asks for, still follows logged
 * spending but keeps lines with nothing logged. Also pins the two other faults
 * found on that account: a forecast whose average miss exceeded its
 * prediction said Subscriptions would cost £0, and the explanation shown in
 * the budget editor read as model output and could never be translated.
 */
import { auditFromCategoryAverages, buildBudgetFromAudit } from '../lib/spendingAudit';
import {
    buildRestructureProposal,
    fillReasonPart,
    REBALANCE_REASONS,
    type BaselineLite,
} from '../lib/budgetRestructure';
import { getAutoTranslations } from '../constants/i18n/autoStrings';

const NOW = '2026-09-28T12:00:00Z';
const forecast = (expected: number, mae: number, upper: number, method: 'level' | 'trend' = 'level') => ({
    target_month: '2026-09',
    expected_amount: expected,
    lower_amount: 0,
    upper_amount: upper,
    method,
    confidence: 'medium' as const,
    sample_months: 5,
    backtest_mae: mae,
});

// The demo account's live data on 2026-09-28: no income, Other £2,500 with no
// Other spending ever tracked, rent registered as a £520 obligation.
const DEMO_BASELINES: BaselineLite[] = [
    { category: 'Bills', mean_monthly: 3.33, sample_count: 3, forecast: forecast(0, 5, 10) },
    { category: 'Entertainment', mean_monthly: 12, sample_count: 3, forecast: forecast(12, 12, 36) },
    { category: 'Food', mean_monthly: 136.32, sample_count: 3, forecast: forecast(58.4, 171.64, 401.68) },
    { category: 'Health', mean_monthly: 16.76, sample_count: 3, forecast: forecast(13.2, 6.6, 26.4) },
    { category: 'Housing', mean_monthly: 0.93, sample_count: 3, forecast: forecast(0, 0, 0.001) },
    { category: 'Shopping', mean_monthly: 34.29, sample_count: 3, forecast: forecast(9.99, 4.995, 19.98) },
    { category: 'Subscriptions', mean_monthly: 45.31, sample_count: 3, forecast: forecast(0, 68.445, 136.89, 'trend') },
    { category: 'Transport', mean_monthly: 22.76, sample_count: 3, forecast: forecast(8.5, 40.45, 89.4) },
];
const DEMO_BUDGETS = {
    Bills: 177, Entertainment: 4, Food: 139, Health: 46, Housing: 1,
    Other: 2500, Savings: 600, Shopping: 31, Subscriptions: 78, Transport: 20,
};

const demo = (overrides: Partial<Parameters<typeof buildRestructureProposal>[0]> = {}) => buildRestructureProposal({
    baselines: DEMO_BASELINES,
    currentBudgets: DEMO_BUDGETS,
    monthlyIncome: 0,
    monthlyBillsNeed: 0,
    monthlyObligationFloors: { Housing: 520 },
    monthlyGoalsNeed: 0,
    currencySymbol: '£',
    currencyCode: 'GBP',
    now: NOW,
    ...overrides,
});

describe('a budget line with no tracked spending', () => {
    it('is kept as set, not proposed at £0 (the "Other −£2,500" bug)', () => {
        const p = demo();
        expect(p.proposedLimits.Other).toBe(2500);
        expect(p.proposals.find((c) => c.category === 'Other')?.delta ?? 0).toBe(0);
    });

    it.each([0.01, 3, 50])('is kept when only %p a month is logged against it', (logged) => {
        const p = demo({ baselines: [...DEMO_BASELINES, { category: 'Other', mean_monthly: logged, sample_count: 3 }] });
        expect(p.proposedLimits.Other).toBe(2500);
    });

    it('still rises to meet spending above it', () => {
        const p = demo({ baselines: [...DEMO_BASELINES, { category: 'Other', mean_monthly: 2800, sample_count: 3 }] });
        expect(p.proposedLimits.Other).toBe(2800);
    });

    it('is kept by Build from spending when nothing is logged, while logged lines follow spending', () => {
        const audit = auditFromCategoryAverages(
            [{ category: 'Food', monthly_average: 200 }],
            { income: 0, monthsCovered: 6, currencySymbol: '£' },
        );
        expect(audit.confidence).not.toBe('low');
        const budget = buildBudgetFromAudit(audit, { currencyCode: 'GBP', currentBudgets: { Food: 400, Other: 2500 } });
        const lines = [...budget.needs.breakdown, ...budget.wants.breakdown];
        expect(lines.find((l) => l.category === 'Other')?.amount).toBe(2500);
        // Spending we can see still moves its own line.
        expect(lines.find((l) => l.category === 'Food')?.amount).toBe(200);
    });

    it('is trimmed with other flexible spending when income says the plan cannot afford it', () => {
        const p = buildRestructureProposal({
            baselines: [{ category: 'Food', mean_monthly: 300, sample_count: 6 }],
            currentBudgets: { Food: 300, Other: 2500 },
            monthlyIncome: 1000,
            monthlyBillsNeed: 0,
            monthlyGoalsNeed: 0,
            currencySymbol: '£',
            currencyCode: 'GBP',
            now: NOW,
        });
        expect(p.proposedLimits.Other).toBeGreaterThan(0);
        expect(p.proposedLimits.Other).toBeLessThan(2500);
        expect(p.spendableTotal + p.proposedSavings).toBeLessThanOrEqual(1000 + 0.01);
        expect(p.overIncome).toBe(false);
    });

    it('keeps an untracked essential limit and reports the shortfall instead (review 2026-10-30)', () => {
        // Rent £900 fits a £1,500 income; untracked Food £500 and Transport £200
        // limits don't. Those are the amounts the person said they need to live
        // on, logged or not: the plan says the essentials cost more than comes in
        // (they used to be quietly cut, a food allowance lost to missing logs).
        const p = buildRestructureProposal({
            baselines: [
                { category: 'Housing', mean_monthly: 900, sample_count: 6 },
                { category: 'Entertainment', mean_monthly: 150, sample_count: 6 },
                { category: 'Shopping', mean_monthly: 100, sample_count: 6 },
            ],
            currentBudgets: { Housing: 900, Food: 500, Transport: 200, Entertainment: 150, Shopping: 100 },
            monthlyIncome: 1500,
            monthlyBillsNeed: 0,
            monthlyGoalsNeed: 0,
            currencySymbol: '£',
            currencyCode: 'GBP',
            now: NOW,
        });
        expect(p.overIncome).toBe(true);
        expect(p.proposedLimits.Housing).toBe(900);
        expect(p.proposedLimits.Food).toBe(500);
        expect(p.proposedLimits.Transport).toBe(200);
        // Essentials alone are £1,600 of a £1,500 income: £100 over, before any fun money.
        expect(p.reason).toContain('£');
        expect(p.reasonParts[0].text).toBe(REBALANCE_REASONS.overIncome);
    });
});

describe('saving is never a reason to cut money they did not log', () => {
    const plan = (currentBudgets: Record<string, number>) => buildRestructureProposal({
        baselines: [
            { category: 'Housing', mean_monthly: 1000, sample_count: 6 },
            { category: 'Food', mean_monthly: 300, sample_count: 6 },
        ],
        currentBudgets,
        monthlyIncome: 3000,
        monthlyBillsNeed: 0,
        monthlyGoalsNeed: 0,
        currencySymbol: '£',
        currencyCode: 'GBP',
        now: NOW,
    });

    it('keeps unlogged limits when the plan fits, and only saves what is spare', () => {
        const p = plan({ Housing: 1000, Food: 600, Other: 1000 });
        expect(p.proposedLimits.Food).toBe(600);
        expect(p.proposedLimits.Other).toBe(1000);
        expect(p.proposedSavings).toBe(400);
        expect(p.reason).toBe('Your budget leaves £400 a month spare. This plan saves it.');
    });

    it('proposes nothing when the saved plan already uses the income', () => {
        const p = plan({ Housing: 1000, Food: 600, Other: 1200, Savings: 200 });
        expect(p.warranted).toBe(false);
        expect(p.proposedLimits.Other).toBe(1200);
    });
});

describe('a £0 row in the budget', () => {
    it('is an unset category, not a plan to spend nothing, even on sparse data', () => {
        // One month of data makes this a low-confidence (blended) proposal.
        const p = buildRestructureProposal({
            baselines: [{ category: 'Food', mean_monthly: 400, sample_count: 1 }],
            currentBudgets: { Food: 0, Other: 100 },
            monthlyIncome: 0,
            monthlyBillsNeed: 0,
            monthlyGoalsNeed: 0,
            currencySymbol: '£',
            currencyCode: 'GBP',
            now: NOW,
        });
        expect(p.proposedLimits.Food).toBe(400);
    });
});

describe('Build from spending advice', () => {
    it('keeps a saved essential limit when the savings aim wants more (review 2026-10-30)', () => {
        const audit = auditFromCategoryAverages(
            [{ category: 'Housing', monthly_average: 1200 }, { category: 'Shopping', monthly_average: 300 }],
            { income: 2000, monthsCovered: 6, currencySymbol: '£' },
        );
        const budget = buildBudgetFromAudit(audit, {
            currencySymbol: '£',
            currencyCode: 'GBP',
            currentBudgets: { Housing: 1200, Food: 400, Shopping: 300 },
        });
        const food = budget.needs.breakdown.find((l) => l.category === 'Food')?.amount ?? 0;
        expect(food).toBe(400);
        // The gradual step toward the aim comes from Shopping, and says the aim is a default.
        const shopping = budget.wants.breakdown.find((l) => l.category === 'Shopping')?.amount ?? 0;
        expect(shopping).toBeCloseTo(225, 2);
        expect(budget.advice).toContain('Essentials stay as they are');
        expect(budget.advice).toContain('Saving 15% is a starting aim, not a rule.');
    });
});

describe('a forecast that misses by more than it predicts', () => {
    // No saved limits for these categories, so the proposed limit is the amount
    // the engine expects them to spend.
    const unbudgeted = () => demo({ currentBudgets: { Other: 2500 } });

    it('gives way to the observed average', () => {
        const p = unbudgeted();
        // Trend said £0 with a £68 average miss; the observed average is £45.31.
        expect(p.proposedLimits.Subscriptions).toBeCloseTo(45.31, 2);
        // Food: forecast £58.40 missing by £171.64 on average, observed £136.32.
        expect(p.proposedLimits.Food).toBeCloseTo(136.32, 2);
    });

    it('still sets the amount when its miss is smaller than its prediction', () => {
        // Shopping: forecast £9.99 with a £5 average miss beats the £34.29 average.
        expect(unbudgeted().proposedLimits.Shopping).toBeCloseTo(9.99, 2);
    });

    it('keeps a seasonal forecast, whose average miss includes the peak months', () => {
        const p = demo({
            currentBudgets: { Other: 2500 },
            baselines: [...DEMO_BASELINES.filter((b) => b.category !== 'Shopping'), {
                category: 'Shopping',
                mean_monthly: 120,
                sample_count: 3,
                forecast: { ...forecast(20, 90, 200), method: 'seasonal', confidence: 'high', sample_months: 24 },
            }],
        });
        expect(p.proposedLimits.Shopping).toBeCloseTo(20, 2);
    });
});

describe('the explanation shown in the budget editor', () => {
    it('says one plain thing, with no forecast ranges or model names', () => {
        const p = demo();
        expect(p.reason).toBe(REBALANCE_REASONS.noIncome);
        expect(p.reason).not.toMatch(/estimated range|recent trend|seasonal|confidence|expected tracked spending/i);
    });

    it('flags a plan whose bills cost more than the income', () => {
        const p = demo({ monthlyIncome: 300 });
        expect(p.overIncome).toBe(true);
        expect(p.reasonParts[0].text).toBe(REBALANCE_REASONS.overIncome);
        expect(p.reason).toMatch(/^Your essentials and signed-up costs are £[\d,]+ a month more than your income\./);
    });

    it('never says a shortfall is £0', () => {
        const p = buildRestructureProposal({
            baselines: [{ category: 'Entertainment', mean_monthly: 250, sample_count: 6 }],
            currentBudgets: { Entertainment: 250 },
            monthlyIncome: 1500,
            monthlyBillsNeed: 0,
            monthlyObligationFloors: { Housing: 1500.4 },
            monthlyGoalsNeed: 0,
            currencySymbol: '£',
            currencyCode: 'GBP',
            now: NOW,
        });
        expect(p.overIncome).toBe(true);
        expect(p.reason).toContain('are £1 a month more than your income');
    });

    it('fills the amount after translation, so a translated sentence keeps it', () => {
        const part = { text: REBALANCE_REASONS.goalsShort, tokens: { '{amount}': '£120' } };
        expect(fillReasonPart(part, 'Il faut {amount} de plus.')).toBe('Il faut £120 de plus.');
    });

    const LANGS = ['ar', 'de', 'fr', 'es', 'it', 'nl', 'tr'] as const;
    const SOURCES = [...Object.values(REBALANCE_REASONS), 'Your costs are more than your income.'];
    it.each(LANGS)('%s translates every sentence, tokens intact', (lang) => {
        const table = getAutoTranslations(lang);
        for (const source of SOURCES) {
            expect(typeof table[source]).toBe('string');
            expect(table[source]).not.toBe(source);
            for (const token of source.match(/\{\w+\}/g) ?? []) expect(table[source]).toContain(token);
        }
    });
});
