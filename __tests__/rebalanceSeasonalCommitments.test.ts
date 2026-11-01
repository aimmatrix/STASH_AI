/**
 * Re-review 2026-10-31 (36dbc074), S2: Rebalance took "no bill payment in the
 * last three months" to mean "no bill in the forecast". A yearly bill paid
 * every October is in October's seasonal forecast (£240) with no payment in
 * July–September, so Rebalance planned the £240 forecast as everyday spending
 * and added the bill's £20 a month on top: £260 for a category holding nothing
 * but that bill.
 *
 * Now the bills are matched over the same 36 months the server's forecasts
 * learn from, and a category holding a matched payment there plans its
 * forecast without them (lib/budgetInputs residualSpendingForecasts). When that
 * history was not read in full, a category holding a commitment plans its
 * recent average instead of a forecast that may contain it.
 *
 * End to end: the server's own computeBaselines + attachSpendingForecasts over
 * the same transactions, the real matcher and planner (budgetCommitmentsFromInputs),
 * the real forecast engine. Synthetic values only.
 */
import {
    commitmentChargesByCategory,
    forecastHistoryStart,
    rebalanceCommitmentsFromInputs,
    residualSpendingForecasts,
    type BudgetBuildInputs,
} from '../lib/budgetInputs';
import { buildRestructureProposal } from '../lib/budgetRestructure';
import type { CommitmentSources } from '../lib/commitmentInventory';
import type { AuditTransaction } from '../lib/spendingAudit';
import { attachSpendingForecasts, computeBaselines } from '../supabase/functions/_shared/personality';
import { forecastMonthlySpending } from '../supabase/functions/_shared/spendingForecast';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));

const NOW = new Date('2026-10-30T12:00:00.000Z');
const NOW_ISO = NOW.toISOString();

let seq = 0;
const tx = (day: string, amount: number, merchant: string, category: string): AuditTransaction => ({
    id: `t${++seq}`, amount: -amount, category, merchant, description: null, created_at: `${day}T08:00:00.000Z`, type: 'expense',
} as AuditTransaction);
const pay = (day: string, amount: number): AuditTransaction => ({
    id: `t${++seq}`, amount, category: 'Salary', merchant: 'Employer', description: null, created_at: `${day}T08:00:00.000Z`, type: 'income',
} as AuditTransaction);

/** 'YYYY-MM' for every month from October 2023 to October 2026 (this month). */
const MONTHS = Array.from({ length: 37 }, (_, i) => new Date(Date.UTC(2023, 9 + i, 1)).toISOString().slice(0, 7));
const october = (m: string) => m.endsWith('-10');
/** Pay and £200 of groceries every month: every month is observed. */
const everyday = () => MONTHS.flatMap(m => [pay(`${m}-01`, 2000), tx(`${m}-06`, 200, 'Grocer', 'Food')]);
const yearly = (amount: number, over: Record<string, unknown> = {}) =>
    ({ id: 'r-ins', name: 'Home insurance', amount, frequency: 'yearly', next_due_date: '2027-10-30', source: 'manual', ...over });
const sources = (recurring: Record<string, unknown>[]): CommitmentSources => ({ recurring: recurring as never, obligations: [], pots: [], planned: [] });
const inputsOf = (transactions: AuditTransaction[], recurring: Record<string, unknown>[], historyStart = forecastHistoryStart(NOW).toISOString()): BudgetBuildInputs => ({
    now: NOW, homeCurrency: 'GBP', transactions, historyStart,
    subscriptions: [], sources: sources(recurring), rates: new Map(), ratesCheckedAt: null, cash: null, payday: null,
});

/** The server's baselines for these transactions, forecasts included (personality-engine). */
function serverBaselines(transactions: AuditTransaction[]) {
    const base = computeBaselines(transactions as never, NOW_ISO);
    return attachSpendingForecasts(transactions as never, NOW_ISO, base.baselines, base.monthsObserved);
}

/** Rebalance as the dashboard card runs it (components/BudgetRebalanceCard). */
function cardRebalance(inputs: BudgetBuildInputs, opts: { baselinesFrom?: AuditTransaction[] } = {}) {
    const bills = rebalanceCommitmentsFromInputs(inputs);
    const baselines = serverBaselines(opts.baselinesFrom ?? inputs.transactions);
    const proposal = buildRestructureProposal({
        baselines,
        currentBudgets: {},
        monthlyIncome: 2000,
        monthlyGoalsNeed: 0,
        committedMonthly: bills.committedMonthly,
        commitmentChargesMonthly: commitmentChargesByCategory(inputs.transactions, bills.chargeIds, NOW_ISO),
        variableForecasts: residualSpendingForecasts(inputs.transactions, bills.chargeIds, NOW_ISO),
        variableForecastsComplete: Date.parse(inputs.historyStart) <= forecastHistoryStart(NOW).getTime(),
        currencySymbol: '£',
        currencyCode: 'GBP',
        now: NOW_ISO,
    });
    return { bills, baselines, proposal };
}

describe('S2: the review reproduction', () => {
    // 36 monthly observations, £240 every October, £0 in Bills otherwise.
    const series = MONTHS.slice(0, 36).map(month => ({ month, amount: october(month) ? 240 : 0 }));
    const forecast = forecastMonthlySpending(series, '2026-10');

    it('the engine forecasts £240 for October, seasonal, from 36 months', () => {
        expect(forecast).toMatchObject({ expected_amount: 240, method: 'seasonal', confidence: 'high', sample_months: 36 });
    });

    it('no recent charges and no residual forecast: Bills is the bill\'s £20, not £260 (exact review inputs)', () => {
        const p = buildRestructureProposal({
            // As personality.ts keeps a seasonal category absent from recent history.
            baselines: [
                { category: 'Bills', mean_monthly: 0, sample_count: 3, forecast },
                { category: 'Food', mean_monthly: 200, sample_count: 3 },
            ],
            currentBudgets: {}, monthlyIncome: 2000, monthlyGoalsNeed: 0,
            committedMonthly: { Bills: 20 }, commitmentChargesMonthly: {},
            currencyCode: 'GBP', currencySymbol: '£', now: NOW_ISO,
        });
        expect(p.proposedLimits.Bills).toBe(20);
        expect(p.proposedLimits.Food).toBe(200);
    });

    it('with the payments matched over the forecast\'s own history: the residual forecast is £0, Bills is £20', () => {
        const ids = new Set<string>();
        const t = MONTHS.slice(0, 36).filter(october).map(m => { const x = tx(`${m}-30`, 240, 'Home insurance', 'Bills'); ids.add(String(x.id)); return x; });
        const residual = residualSpendingForecasts([...everyday(), ...t], ids, NOW_ISO);
        expect(residual.Bills).toMatchObject({ expected_amount: 0 });
        const p = buildRestructureProposal({
            baselines: [{ category: 'Bills', mean_monthly: 0, sample_count: 3, forecast }],
            currentBudgets: {}, monthlyIncome: 2000, monthlyGoalsNeed: 0,
            committedMonthly: { Bills: 20 }, commitmentChargesMonthly: {},
            variableForecasts: residual, variableForecastsComplete: true,
            currencyCode: 'GBP', currencySymbol: '£', now: NOW_ISO,
        });
        expect(p.proposedLimits.Bills).toBe(20);
    });
});

describe('S2: through the server baselines, the matcher and the card\'s decomposition', () => {
    it('a yearly-only category: the bill is matched over 36 months and counted once at its monthly amount', () => {
        const t = [...everyday(), ...MONTHS.filter(october).map(m => tx(`${m}-30`, 240, 'Home insurance', 'Bills'))];
        const { bills, baselines, proposal } = cardRebalance(inputsOf(t, [yearly(240)]));
        // The server keeps the seasonal category with no recent spending.
        expect(baselines.find(b => b.category === 'Bills')).toMatchObject({ mean_monthly: 0, forecast: { method: 'seasonal', expected_amount: 240 } });
        // Matched where Build matches it (the last 12 months), and every October payment leaves the forecast.
        expect(bills.matches).toEqual([expect.objectContaining({ commitmentId: 'recurring_payment:r-ins', transactionIds: expect.any(Array) })]);
        const octobers = t.filter(x => x.merchant === 'Home insurance').map(x => String(x.id));
        expect(octobers.every(id => bills.chargeIds.has(id))).toBe(true);
        expect(bills.committedMonthly.Bills).toBe(20);
        expect(proposal.proposedLimits.Bills).toBe(20);
        expect(proposal.proposedLimits.Food).toBe(200);
    });

    it('a quarterly bill (£90 in Jan, Apr, Jul, Oct) is counted once: £30 a month', () => {
        const quarter = (m: string) => ['01', '04', '07', '10'].includes(m.slice(5));
        const t = [...everyday(), ...MONTHS.filter(quarter).map(m => tx(`${m}-30`, 90, 'Water Co', 'Bills'))];
        const { bills, proposal } = cardRebalance(inputsOf(t, [{ id: 'r-water', name: 'Water Co', amount: 90, frequency: 'quarterly', next_due_date: '2027-01-30', source: 'manual' }]));
        expect(bills.committedMonthly.Bills).toBe(30);
        expect(proposal.proposedLimits.Bills).toBe(30);
    });

    it('a yearly bill beside seasonal everyday spending: the season is kept, the bill counted once', () => {
        // £10 of water top-ups a month, an untracked £60 boiler service every
        // October, and the tracked £240 yearly insurance (October too).
        const t = [
            ...everyday(),
            ...MONTHS.map(m => tx(`${m}-12`, 10, 'Water top-up', 'Bills')),
            ...MONTHS.filter(october).flatMap(m => [tx(`${m}-30`, 240, 'Home insurance', 'Bills'), tx(`${m}-20`, 60, 'Boiler service', 'Bills')]),
        ];
        const inputs = inputsOf(t, [yearly(240)]);
        const { bills, baselines, proposal } = cardRebalance(inputs);
        // The gross forecast holds both October costs.
        expect(baselines.find(b => b.category === 'Bills')!.forecast).toMatchObject({ method: 'seasonal', expected_amount: 310 });
        const residual = residualSpendingForecasts(t, bills.chargeIds, NOW_ISO);
        expect(residual.Bills).toMatchObject({ method: 'seasonal', expected_amount: 70 });
        // £70 of October everyday spending + the insurance's £20 a month. Was £330.
        expect(proposal.proposedLimits.Bills).toBe(90);
    });

    it('a new yearly bill with no payments yet is added on top of the category\'s own forecast', () => {
        const t = [...everyday(), ...MONTHS.map(m => tx(`${m}-12`, 50, 'Water top-up', 'Bills'))];
        const { bills, proposal } = cardRebalance(inputsOf(t, [yearly(240)]));
        expect(bills.matches).toEqual([]);
        expect(proposal.proposedLimits.Bills).toBe(70);
    });

    it('a price rise (£200 the last three years, £240 now) still matches: counted once at the new amount', () => {
        const t = [
            ...everyday(),
            ...MONTHS.filter(october).map(m => tx(`${m}-30`, m === '2026-10' ? 240 : 200, 'Home insurance', 'Bills')),
        ];
        const { bills, proposal } = cardRebalance(inputsOf(t, [yearly(240)]));
        expect(t.filter(x => x.merchant === 'Home insurance').every(x => bills.chargeIds.has(String(x.id)))).toBe(true);
        expect(proposal.proposedLimits.Bills).toBe(20);
    });

    it('a yearly bill paid under Other leaves Other\'s forecast and is added to Bills once', () => {
        const t = [...everyday(), ...MONTHS.filter(october).map(m => tx(`${m}-30`, 240, 'Home insurance', 'Other'))];
        const { bills, baselines, proposal } = cardRebalance(inputsOf(t, [yearly(240)]));
        expect(baselines.find(b => b.category === 'Other')!.forecast).toMatchObject({ method: 'seasonal', expected_amount: 240 });
        expect(bills.committedMonthly.Bills).toBe(20);
        expect(proposal.proposedLimits.Other ?? 0).toBe(0);
        expect(proposal.proposedLimits.Bills).toBe(20);
    });

    it('a bill re-filed from Housing to Bills eight months ago is planned in Bills, where it is paid now (as Build plans it)', () => {
        // Council tax £150 a month: under Housing for 28 months, then under Bills.
        const t = [
            ...everyday(),
            ...MONTHS.slice(0, 36).map((m, i) => tx(`${m}-02`, 150, 'Council tax', i < 28 ? 'Housing' : 'Bills')),
        ];
        const { bills, proposal } = cardRebalance(inputsOf(t, [{ id: 'r-ct', name: 'Council tax', amount: 150, frequency: 'monthly', next_due_date: '2026-11-02', source: 'manual' }]));
        expect(bills.committedMonthly).toMatchObject({ Bills: 150 });
        expect(bills.committedMonthly.Housing ?? 0).toBe(0);
        expect(proposal.proposedLimits.Bills).toBe(150);
        expect(proposal.proposedLimits.Housing ?? 0).toBe(0);
    });

    it('a cancelled yearly bill (no longer listed) is planned from its forecast once, never twice', () => {
        // Its record is gone, so nothing says it stopped: the forecast still
        // holds it (outstanding: inactive bills are not loaded). It is not added again.
        const t = [...everyday(), ...MONTHS.slice(0, 36).filter(october).map(m => tx(`${m}-30`, 240, 'Home insurance', 'Bills'))];
        const { proposal } = cardRebalance(inputsOf(t, []));
        expect(proposal.proposedLimits.Bills).toBe(240);
    });

    it('history read in part (it starts in January): a category holding a commitment plans its recent average, not the forecast', () => {
        const all = [...everyday(), ...MONTHS.filter(october).map(m => tx(`${m}-30`, 240, 'Home insurance', 'Bills'))];
        // The server learned from everything; the client read only this year
        // (the 2026 payment is the current month's and still matches).
        const read = all.filter(t => t.created_at >= '2026-01-01');
        const { proposal } = cardRebalance(inputsOf(read, [yearly(240)], '2026-01-01T00:00:00.000Z'), { baselinesFrom: all });
        expect(proposal.proposedLimits.Bills).toBe(20);
        // A category with no commitment keeps its own forecast.
        expect(proposal.proposedLimits.Food).toBe(200);
    });

    it('history read in part, seasonal everyday spending beside the bill: the recent average is the explicit fallback (the season is not double counted, nor known)', () => {
        const all = [
            ...everyday(),
            ...MONTHS.map(m => tx(`${m}-12`, 10, 'Water top-up', 'Bills')),
            ...MONTHS.filter(october).flatMap(m => [tx(`${m}-30`, 240, 'Home insurance', 'Bills'), tx(`${m}-20`, 60, 'Boiler service', 'Bills')]),
        ];
        const read = all.filter(t => t.created_at >= '2026-01-01');
        const { proposal } = cardRebalance(inputsOf(read, [yearly(240)], '2026-01-01T00:00:00.000Z'), { baselinesFrom: all });
        // £10 recent average + £20: the October boiler service cannot be told
        // apart from the insurance without the older months.
        expect(proposal.proposedLimits.Bills).toBe(30);
    });
});

describe('residualSpendingForecasts mirrors the server forecast\'s history', () => {
    it('reads 36 months back and counts a month with only pay in it as observed', () => {
        // Bills: a £100 bill every month from 2024, plus £30 of other bills spending
        // in two months; a month with only pay in it is still a month of £0.
        const t = [
            pay('2023-11-01', 2000),
            ...MONTHS.slice(3, 36).flatMap(m => [tx(`${m}-03`, 100, 'Energy', 'Bills')]),
            tx('2026-08-10', 30, 'Water top-up', 'Bills'), tx('2026-09-10', 30, 'Water top-up', 'Bills'),
        ];
        const ids = new Set(t.filter(x => x.merchant === 'Energy').map(x => String(x.id)));
        const r = residualSpendingForecasts(t, ids, NOW_ISO);
        expect(r.Bills).toBeDefined();
        expect(r.Bills!.sample_months).toBe(34);
    });

    it('only categories holding a matched payment get an entry', () => {
        const t = [tx('2026-08-03', 100, 'Energy', 'Bills'), tx('2026-08-06', 50, 'Grocer', 'Food'), tx('2026-09-06', 50, 'Grocer', 'Food')];
        const r = residualSpendingForecasts(t, new Set([String(t[0].id)]), NOW_ISO);
        expect(Object.keys(r)).toEqual(['Bills']);
    });
});
