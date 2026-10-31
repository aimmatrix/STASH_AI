/**
 * Re-review 2026-10-31, R3: Rebalance took the bills' HISTORICAL average out of
 * a FORECAST that already held the bill's trend or season, then added the bill
 * at today's amount. A £120 → £130 → £140 bill forecast at £150, minus its £130
 * average, plus the £150 bill: £170 for a £150 bill. Now a category with bill
 * payments plans what is forecast besides them (lib/budgetInputs
 * residualSpendingForecasts), or its rolling average less the payments' average
 * over the same months, then adds each bill once at its current amount.
 * Real forecast engine (supabase/functions/_shared/spendingForecast) throughout.
 * Synthetic values only.
 */
import { buildRestructureProposal, type BaselineLite } from '../lib/budgetRestructure';
import { commitmentChargesByCategory, residualSpendingForecasts } from '../lib/budgetInputs';
import { forecastMonthlySpending } from '../supabase/functions/_shared/spendingForecast';
import type { AuditTransaction } from '../lib/spendingAudit';

jest.mock('expo-calendar', () => ({}));

const NOW = '2026-10-30T12:00:00.000Z';

let seq = 0;
const tx = (month: string, day: number, amount: number, category: string, merchant: string): AuditTransaction => ({
    id: `t${++seq}`, amount: -amount, category, merchant, description: null,
    created_at: `${month}-${String(day).padStart(2, '0')}T12:00:00.000Z`, type: 'expense',
} as AuditTransaction);

/** Build the card's inputs from transactions the way BudgetRebalanceCard does. */
function rebalance(opts: {
    transactions: AuditTransaction[];
    billIds: Set<string>;
    committed: Record<string, number>;
    /** Monthly totals per category for the server forecast (defaults to the transactions). */
    history?: Record<string, { month: string; amount: number }[]>;
    residual?: boolean;
}) {
    const byCategory = new Map<string, Map<string, number>>();
    for (const t of opts.transactions) {
        const month = t.created_at.slice(0, 7);
        const m = byCategory.get(t.category!) ?? new Map<string, number>();
        m.set(month, (m.get(month) ?? 0) + Math.abs(Number(t.amount)));
        byCategory.set(t.category!, m);
    }
    const baselines: BaselineLite[] = [...byCategory].map(([category, months]) => {
        const recent = ['2026-07', '2026-08', '2026-09'].map(m => months.get(m) ?? 0);
        const series = opts.history?.[category] ?? ['2026-07', '2026-08', '2026-09'].map(month => ({ month, amount: months.get(month) ?? 0 }));
        return {
            category,
            mean_monthly: recent.reduce((s, n) => s + n, 0) / 3,
            sample_count: 3,
            forecast: forecastMonthlySpending(series, '2026-10'),
        };
    });
    return buildRestructureProposal({
        baselines,
        currentBudgets: {},
        monthlyIncome: 3000,
        monthlyGoalsNeed: 0,
        committedMonthly: opts.committed,
        commitmentChargesMonthly: commitmentChargesByCategory(opts.transactions, opts.billIds, NOW, 3),
        variableForecasts: opts.residual === false ? undefined : residualSpendingForecasts(opts.transactions, opts.billIds, NOW, 3),
        // The transactions are the whole history the forecast saw, unless a longer one is given.
        variableForecastsComplete: opts.residual !== false && !opts.history,
        currencySymbol: '£',
        currencyCode: 'GBP',
        now: NOW,
    });
}

describe('R3: the review reproduction', () => {
    const bill = [tx('2026-07', 5, 120, 'Bills', 'Energy'), tx('2026-08', 5, 130, 'Bills', 'Energy'), tx('2026-09', 5, 140, 'Bills', 'Energy')];
    const forecast = forecastMonthlySpending([{ month: '2026-07', amount: 120 }, { month: '2026-08', amount: 130 }, { month: '2026-09', amount: 140 }], '2026-10');

    it('the engine forecasts £150 for October (the trend the bill is on)', () => {
        expect(forecast).toMatchObject({ target_month: '2026-10', expected_amount: 150, method: 'trend' });
    });

    it('£120, £130, £140 bill, £150 now, no other spending: Bills is £150, not £170 (exact review inputs)', () => {
        const p = buildRestructureProposal({
            baselines: [{ category: 'Bills', mean_monthly: 130, sample_count: 3, forecast }],
            currentBudgets: {}, monthlyIncome: 1000, monthlyGoalsNeed: 0,
            committedMonthly: { Bills: 150 }, commitmentChargesMonthly: { Bills: 130 },
            currencyCode: 'GBP', currencySymbol: '£', now: NOW,
        });
        expect(p.proposedLimits.Bills).toBe(150);
    });

    it('the same through the card\'s inputs, with and without the residual forecast', () => {
        const ids = new Set(bill.map(t => String(t.id)));
        expect(rebalance({ transactions: bill, billIds: ids, committed: { Bills: 150 } }).proposedLimits.Bills).toBe(150);
        expect(rebalance({ transactions: bill, billIds: ids, committed: { Bills: 150 }, residual: false }).proposedLimits.Bills).toBe(150);
    });
});

describe('R3: related cases', () => {
    it('a falling bill beside steady spending in the same category: the spending is kept, the bill counted once', () => {
        // Phone £160 → £150 → £140 (now £130) and £100 a month of other bills-category spending.
        const t = [
            ...[['2026-07', 160], ['2026-08', 150], ['2026-09', 140]].map(([m, a]) => tx(m as string, 3, a as number, 'Bills', 'Phone')),
            ...['2026-07', '2026-08', '2026-09'].map(m => tx(m, 20, 100, 'Bills', 'Water meter top-up')),
        ];
        const ids = new Set(t.filter(x => x.merchant === 'Phone').map(x => String(x.id)));
        // Gross forecast £230 (260, 250, 240): minus the £150 average plus £130 was £210.
        expect(rebalance({ transactions: t, billIds: ids, committed: { Bills: 130 } }).proposedLimits.Bills).toBe(230);
        expect(rebalance({ transactions: t, billIds: ids, committed: { Bills: 130 }, residual: false }).proposedLimits.Bills).toBe(230);
    });

    it('a seasonal bill: the season stays in the bill, not added again from the category forecast', () => {
        // £30 broadband monthly and a £240 yearly charge every October, three years of it.
        const history: { month: string; amount: number }[] = [];
        for (let i = 0; i < 39; i++) {
            const d = new Date(Date.UTC(2023, 6 + i, 1));
            const month = d.toISOString().slice(0, 7);
            if (month >= '2026-10') break;
            history.push({ month, amount: 30 + (month.endsWith('-10') ? 240 : 0) });
        }
        const seasonal = forecastMonthlySpending(history, '2026-10');
        expect(seasonal).toMatchObject({ method: 'seasonal' });
        expect(seasonal!.expected_amount).toBeGreaterThan(250);
        const t = ['2026-07', '2026-08', '2026-09'].map(m => tx(m, 12, 30, 'Bills', 'Broadband'));
        const ids = new Set(t.map(x => String(x.id)));
        // The bills' own monthly amounts: broadband £30, the yearly one set aside at £20 a month.
        const p = rebalance({ transactions: t, billIds: ids, committed: { Bills: 50 }, history: { Bills: history } });
        expect(p.proposedLimits.Bills).toBe(50);
        expect(rebalance({ transactions: t, billIds: ids, committed: { Bills: 50 }, history: { Bills: history }, residual: false }).proposedLimits.Bills).toBe(50);
    });

    it('a mixed category with rising everyday spending keeps that rise; the subscription is added once', () => {
        // Groceries £100 → £120 → £140, a £30 meal subscription paid every month.
        const t = [
            ...[['2026-07', 100], ['2026-08', 120], ['2026-09', 140]].map(([m, a]) => tx(m as string, 9, a as number, 'Food', 'Grocer')),
            ...['2026-07', '2026-08', '2026-09'].map(m => tx(m, 2, 30, 'Food', 'Meal box')),
        ];
        const ids = new Set(t.filter(x => x.merchant === 'Meal box').map(x => String(x.id)));
        const residual = residualSpendingForecasts(t, ids, NOW, 3);
        expect(residual.Food).toMatchObject({ expected_amount: 160, method: 'trend' });
        expect(rebalance({ transactions: t, billIds: ids, committed: { Food: 30 } }).proposedLimits.Food).toBe(190);
        // Without a residual forecast: the aligned average (£120 of groceries) plus the £30.
        expect(rebalance({ transactions: t, billIds: ids, committed: { Food: 30 }, residual: false }).proposedLimits.Food).toBe(150);
    });

    it('a residual forecast for another month is stale: the aligned average is used instead', () => {
        const forecast = forecastMonthlySpending([{ month: '2026-07', amount: 120 }, { month: '2026-08', amount: 130 }, { month: '2026-09', amount: 140 }], '2026-10');
        const stale = { ...forecast!, target_month: '2026-09', expected_amount: 999, upper_amount: 1200 };
        const p = buildRestructureProposal({
            baselines: [{ category: 'Bills', mean_monthly: 130, sample_count: 3, forecast }],
            currentBudgets: {}, monthlyIncome: 1000, monthlyGoalsNeed: 0,
            committedMonthly: { Bills: 150 }, commitmentChargesMonthly: { Bills: 130 },
            variableForecasts: { Bills: stale },
            currencyCode: 'GBP', currencySymbol: '£', now: NOW,
        });
        expect(p.proposedLimits.Bills).toBe(150);
    });

    it('a stale gross forecast is ignored too, and a current one still drives a category with no bills', () => {
        const rising = forecastMonthlySpending([{ month: '2026-07', amount: 200 }, { month: '2026-08', amount: 220 }, { month: '2026-09', amount: 240 }], '2026-10')!;
        const current = buildRestructureProposal({
            baselines: [{ category: 'Food', mean_monthly: 220, sample_count: 3, forecast: rising }],
            currentBudgets: {}, monthlyIncome: 3000, monthlyGoalsNeed: 0,
            committedMonthly: {}, commitmentChargesMonthly: {}, variableForecasts: {},
            currencyCode: 'GBP', currencySymbol: '£', now: NOW,
        });
        expect(current.proposedLimits.Food).toBe(260);
        const stale = buildRestructureProposal({
            baselines: [{ category: 'Food', mean_monthly: 220, sample_count: 3, forecast: { ...rising, target_month: '2026-09' } }],
            currentBudgets: {}, monthlyIncome: 3000, monthlyGoalsNeed: 0,
            committedMonthly: {}, commitmentChargesMonthly: {}, variableForecasts: {},
            currencyCode: 'GBP', currencySymbol: '£', now: NOW,
        });
        expect(stale.proposedLimits.Food).toBe(220);
    });

    it('a new commitment with no past payments is still added on top of the spending', () => {
        const t = ['2026-07', '2026-08', '2026-09'].map(m => tx(m, 9, 120, 'Food', 'Grocer'));
        expect(rebalance({ transactions: t, billIds: new Set(), committed: { Food: 30 } }).proposedLimits.Food).toBe(150);
    });

    it('a steady bill already in the history is counted once', () => {
        const t = ['2026-07', '2026-08', '2026-09'].map(m => tx(m, 1, 150, 'Bills', 'Energy'));
        const ids = new Set(t.map(x => String(x.id)));
        expect(rebalance({ transactions: t, billIds: ids, committed: { Bills: 150 } }).proposedLimits.Bills).toBe(150);
    });
});

describe('residualSpendingForecasts', () => {
    it('forecasts each category without the bill payments, over the months that had spending', () => {
        const t = [
            tx('2026-07', 5, 120, 'Bills', 'Energy'), tx('2026-08', 5, 130, 'Bills', 'Energy'), tx('2026-09', 5, 140, 'Bills', 'Energy'),
            tx('2026-08', 9, 50, 'Food', 'Grocer'),
            // This month and the future are not complete months.
            tx('2026-10', 5, 150, 'Bills', 'Energy'),
        ];
        const ids = new Set(t.filter(x => x.merchant === 'Energy').map(x => String(x.id)));
        const r = residualSpendingForecasts(t, ids, NOW, 3);
        expect(r.Bills).toMatchObject({ target_month: '2026-10', expected_amount: 0, sample_months: 3 });
        // Food holds no bill payment: its own forecast stands, so it has no entry (re-review S2).
        expect(r.Food).toBeUndefined();
        // With a bill in Food too, July and September (bill months, no food) count as £0 of food.
        const withMeal = [...t, tx('2026-08', 2, 30, 'Food', 'Meal box')];
        const r2 = residualSpendingForecasts(withMeal, new Set([...ids, String(withMeal[withMeal.length - 1].id)]), NOW, 3);
        expect(r2.Food).toMatchObject({ target_month: '2026-10', sample_months: 3 });
    });

    it('no complete month: no forecast (the caller falls back to the aligned average)', () => {
        expect(residualSpendingForecasts([tx('2026-10', 5, 150, 'Bills', 'Energy')], new Set(), NOW, 3)).toEqual({});
    });
});
