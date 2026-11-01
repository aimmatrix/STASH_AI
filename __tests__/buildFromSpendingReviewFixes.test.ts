/**
 * __tests__/buildFromSpendingReviewFixes.test.ts
 *
 * Regressions for the code review of the Build from spending change (30 Oct
 * 2026): the shared inventory's undated and foreign-currency bills, matching
 * edges, bill categories, the catch-up explanation, deep-cut attribution and
 * the calendar-month helper both engines use.
 */

import { CATEGORIES } from '../constants/Categories';
import { matchCommitmentCharges, type BudgetBuildInputs } from '../lib/budgetInputs';
import { planBudgetFromSpending } from '../lib/budgetPlan';
import { buildRestructureProposal, computeMonthlyGoalContribution } from '../lib/budgetRestructure';
import {
    foreignCurrencies,
    reconcileCommitments,
    type Commitment,
    type CommitmentSources,
    type InventorySubscriptionRow,
} from '../lib/commitmentInventory';
import type { PlannedCashflow } from '../lib/plannedCashflows';
import { buildBudgetFromAudit, commitmentCategoryFromName, type AuditTransaction, type SpendingAudit } from '../lib/spendingAudit';
import { calendarMonthsBetween } from '../utils/calendarDays';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

const NOW = new Date(2026, 9, 30, 12, 0, 0);
const empty = (over: Partial<CommitmentSources> = {}): CommitmentSources => ({ recurring: [], obligations: [], pots: [], planned: [], ...over });
const sub = (over: Partial<InventorySubscriptionRow> = {}): InventorySubscriptionRow => ({
    id: 's1', name: 'Netflix', merchant: 'Netflix', amount: 10.99, cycle: 'monthly', billing_day: 8,
    next_billing_date: '2026-11-08', is_active: true, is_sample: false, currency_code: null, is_bnpl: false, ...over,
});
const planned = (over: Partial<PlannedCashflow> = {}): PlannedCashflow => ({
    id: 'p1', label: 'Deposit', direction: 'expense', source: 'other', amount: 300,
    currency_code: 'GBP', due_date: '2026-12-29', status: 'planned', ...over,
});

let seq = 0;
const tx = (date: string, amount: number, merchant: string, category: string): AuditTransaction => ({
    id: `r${++seq}`, amount: -amount, category, merchant, created_at: `${date}T12:00:00.000Z`, type: 'expense',
});
const bill = (over: Partial<Commitment> & { name: string; amount: number }): Commitment => ({
    id: `obligation:${over.name}`, source: 'obligation', cadence: 'monthly', nextDue: '2026-11-01', billingDay: 1,
    remaining: Infinity, holdOverdue: true, fundingPotId: null, ...over,
});
const months = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `2026-${String(from + i).padStart(2, '0')}`);

describe('shared inventory: safe-to-spend gets the same fixes as Build', () => {
    it('an undated subscription no longer shadows a dated manual copy of itself, so the bill is reserved once', () => {
        const inv = reconcileCommitments(
            empty({ recurring: [{ id: 'r1', name: 'Netflix', amount: 10.99, frequency: 'monthly', next_due_date: '2026-11-08', source: 'manual' }] }),
            [sub({ next_billing_date: null })],
            { homeCurrency: 'GBP', now: NOW },
        );
        expect(inv.commitments.map(c => c.id)).toEqual(['recurring_payment:r1']);
    });

    it('a dated subscription still shadows its manual copy', () => {
        const inv = reconcileCommitments(
            empty({ recurring: [{ id: 'r1', name: 'Netflix', amount: 10.99, frequency: 'monthly', next_due_date: '2026-11-08', source: 'manual' }] }),
            [sub()],
            { homeCurrency: 'GBP', now: NOW },
        );
        expect(inv.commitments).toEqual([]);
        expect(inv.excluded).toEqual([{ id: 'recurring_payment:r1', reason: 'subscription_companion' }]);
    });

    it('a planned expense still tagged with another currency is converted with its rate', () => {
        const inv = reconcileCommitments(empty({ planned: [planned({ currency_code: 'USD', amount: 400 })] }), [],
            { homeCurrency: 'GBP', rates: new Map([['USD', 0.75]]), now: NOW });
        expect(inv.commitments).toEqual([expect.objectContaining({ id: 'planned_cashflow:p1', amount: 300 })]);
    });

    it('without a rate it is unresolved (never silently dropped as "not pending"), and its rate is asked for', () => {
        const sources = empty({ planned: [planned({ currency_code: 'EUR' })] });
        const inv = reconcileCommitments(sources, [], { homeCurrency: 'GBP', now: NOW });
        expect(inv.excluded).toEqual([{ id: 'planned_cashflow:p1', reason: 'needs_exchange_rate' }]);
        expect(foreignCurrencies(sources, 'GBP')).toEqual(['EUR']);
    });
});

describe('matching edges', () => {
    it('a partial-name payee after one price rise is still the bill ("PureGym" £30 then £33 for "PureGym membership")', () => {
        const rows = [...months(1, 8).map(m => tx(`${m}-05`, 30, 'PureGym', 'Health')), ...months(9, 10).map(m => tx(`${m}-05`, 33, 'PureGym', 'Health'))];
        const r = matchCommitmentCharges([bill({ name: 'PureGym membership', amount: 33 })], rows, { currencyCode: 'GBP' });
        expect(r.matches).toEqual([expect.objectContaining({ basis: 'name', merchant: 'PureGym' })]);
        expect(r.chargeIds.size).toBe(10);
    });

    it('two different shop orders near a subscription price are still not that subscription', () => {
        const rows = [tx('2026-09-12', 9.5, 'Amazon', 'Shopping'), tx('2026-10-14', 10.2, 'Amazon', 'Shopping')];
        const r = matchCommitmentCharges([bill({ name: 'Amazon Prime', amount: 8.99 })], rows, { currencyCode: 'GBP' });
        expect(r.matches).toEqual([]);
    });

    it('a stopped payee filed under Other is not taken as the rent\'s previous landlord', () => {
        const rent = months(6, 10).map(m => tx(`${m}-01`, 900, 'MR J SMITH', 'Other'));
        const friend = months(1, 5).map(m => tx(`${m}-15`, 600, 'A FRIEND', 'Other'));
        const r = matchCommitmentCharges([bill({ name: 'Rent', amount: 900 })], [...rent, ...friend], { currencyCode: 'GBP' });
        expect(r.matches.map(m => m.basis)).toEqual(['amount']);
        for (const t of friend) expect(r.chargeIds.has(t.id!)).toBe(false);
    });

    it('a stopped landlord filed under Housing is still the new rent\'s previous payee', () => {
        const rent = months(8, 10).map(m => tx(`${m}-01`, 1000, 'NEW LETTINGS', 'Housing'));
        const old = months(1, 7).map(m => tx(`${m}-01`, 700, 'OLD LANDLORD', 'Housing'));
        const r = matchCommitmentCharges([bill({ name: 'Rent', amount: 1000 })], [...rent, ...old], { currencyCode: 'GBP' });
        expect(r.matches.map(m => m.basis).sort()).toEqual(['amount', 'previous']);
    });
});

describe('bill categories by name', () => {
    it.each([['Car rental'], ['Van hire rent'], ['Equipment rental'], ['TV rental']])('%s is Bills, not Housing', (name) => {
        expect(commitmentCategoryFromName(name)).toBe('Bills');
    });

    it.each([['Rent'], ['Flat rental'], ['Mortgage'], ['Ground rent']])('%s is Housing', (name) => {
        expect(commitmentCategoryFromName(name)).toBe('Housing');
    });
});

describe('how this was worked out', () => {
    it('a one-off saved toward over the months left says what it is for, not "this month, last payment"', () => {
        const inputs: BudgetBuildInputs = {
            now: NOW, homeCurrency: 'GBP', transactions: [], historyStart: new Date(Date.UTC(2025, 9, 1)).toISOString(),
            subscriptions: [], sources: empty({ planned: [planned()] }), rates: new Map(), ratesCheckedAt: null, cash: null, payday: null,
        };
        const p = planBudgetFromSpending({
            inputs, currentBudgets: {}, monthlyIncome: 3000, monthlyGoalsNeed: 0, currencySymbol: '£', categories: CATEGORIES.map(c => c.name),
        });
        const line = p.evidence.find(e => e.tokens?.['{name}'] === 'Deposit');
        expect(line?.text).toBe('{name}: {monthly} a month, so the {amount} still to pay is ready by {date}.');
        expect(line?.tokens?.['{amount}']).toBe('£300');
    });
});

describe('deep cut attribution', () => {
    const audit = (wants: number): SpendingAudit => ({
        transactionCount: 60, monthsCovered: 4, income: 2000, totalSpend: 1000 + wants, byCategory: [
            { category: 'Housing', bucket: 'needs', monthlyAvg: 1000, pctOfIncome: 0.5, sampleMonths: 4 },
            { category: 'Shopping', bucket: 'wants', monthlyAvg: wants, pctOfIncome: wants / 2000, sampleMonths: 4 },
        ],
        buckets: { needs: 1000, wants, savings: 0 }, confidence: 'high', hasSufficientData: true, incomeWasEstimated: false,
        oneOffMonthlyReserve: 0, flags: [], insights: [], hasData: true,
    } as unknown as SpendingAudit);

    it('only the part of a cut that funds the goal is named, against the line after fitting income', () => {
        // Shopping £1,200 on £2,000 with £1,000 rent: £200 is cut to fit income, then £300 more for a goal.
        const budget = buildBudgetFromAudit(audit(1200), { currencySymbol: '£', currencyCode: 'GBP', monthlyGoalsNeed: 300, savingsAimPct: 0 });
        const deep = budget.adviceParts.find(p => p.text.startsWith('To fund your goals'));
        expect(deep?.tokens).toMatchObject({ '{pct}': '30', '{from}': '£1,000', '{to}': '£700' });
    });
});

describe('Rebalance inputs', () => {
    it('a NaN legacy bills figure is 0, not a NaN floor that makes every bill look uncovered', () => {
        const p = buildRestructureProposal({
            baselines: [{ category: 'Food', mean_monthly: 300, sample_count: 4 }],
            currentBudgets: { Food: 200 }, monthlyIncome: 2000, monthlyBillsNeed: Number.NaN, monthlyGoalsNeed: 0,
            currencySymbol: '£', currencyCode: 'GBP', now: NOW.toISOString(),
        });
        expect(p.billsCovered).toBe(true);
    });
});

describe('calendarMonthsBetween (shared by bill catch-ups and goal needs)', () => {
    const d = (year: number, month: number, day: number) => ({ year, month: month - 1, day });
    it.each([
        [d(2026, 10, 30), d(2027, 10, 30), 12],
        [d(2026, 10, 30), d(2026, 12, 4), 1 + 4 / 30],
        [d(2027, 1, 31), d(2027, 2, 28), 1],
        [d(2026, 10, 30), d(2026, 10, 30), 0],
    ])('%o → %o is %d months', (from, to, expected) => {
        expect(calendarMonthsBetween(from, to)).toBeCloseTo(expected, 10);
    });

    it('a goal and a bill due the same day get the same month count', () => {
        // £1,200 left, due in 12 calendar months: £100 a month, exactly.
        expect(computeMonthlyGoalContribution({ target_amount: 1200, current_amount: 0, target_date: '2027-10-30' }, '2026-10-30T12:00:00.000Z')).toBeCloseTo(100, 10);
    });
});
