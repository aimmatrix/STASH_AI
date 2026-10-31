/**
 * __tests__/buildFromSpendingReview31Fixes.test.ts
 *
 * Regressions for the 31 Oct 2026 code review of Build from spending
 * (docs/reviews/build-from-spending-code-review-2026-10-31.md), findings 1–3:
 *
 *   1. Two separate bills that only share part of a name, the amount and the
 *      date are both reserved (Build and safe-to-spend), and listed to check.
 *   2. Rebalance adds a new commitment on top of variable spending, and takes
 *      a bill already in its history out first, so it agrees with Build.
 *   3. Each past payment belongs to one bill: a merchant with two
 *      subscriptions matches both.
 *
 * Synthetic values only. Rebalance's baselines come from the server's own
 * computeBaselines over the same transactions, so the parity is end to end.
 */

import { CATEGORIES } from '../constants/Categories';
import {
    budgetCommitmentsFromInputs,
    commitmentChargesByCategory,
    matchCommitmentCharges,
    readSpendingHistory,
    type BudgetBuildInputs,
    type BudgetSubscriptionRow,
} from '../lib/budgetInputs';
import { BUDGET_PLAN_NOTES, planBudgetFromSpending } from '../lib/budgetPlan';
import { buildRestructureProposal } from '../lib/budgetRestructure';
import {
    commitmentOccurrences,
    reconcileCommitments,
    type Commitment,
    type CommitmentSources,
} from '../lib/commitmentInventory';
import type { AuditTransaction } from '../lib/spendingAudit';
import { computeBaselines } from '../supabase/functions/_shared/personality';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

const NOW = new Date(2026, 9, 30, 12, 0, 0);
const CATEGORY_NAMES = CATEGORIES.map(c => c.name);
const empty = (over: Partial<CommitmentSources> = {}): CommitmentSources => ({ recurring: [], obligations: [], pots: [], planned: [], ...over });

let seq = 0;
const tx = (date: string, amount: number, merchant: string, category: string): AuditTransaction => ({
    id: `t${++seq}`, amount: -amount, category, merchant, created_at: `${date}T12:00:00.000Z`, type: 'expense',
});
const sub = (over: Partial<BudgetSubscriptionRow> & { id: string; amount: number }): BudgetSubscriptionRow => ({
    name: 'Apple', merchant: 'Apple', cycle: 'monthly', billing_day: 12, next_billing_date: '2026-11-12',
    is_active: true, is_sample: false, currency_code: null, is_bnpl: false, category: 'Subscriptions', ...over,
});
/** Five months of £120 groceries a month (four £30 shops), June to October. */
const groceries = () => ['06', '07', '08', '09', '10'].flatMap(m => [3, 10, 17, 24].map(d => tx(`2026-${m}-${String(d).padStart(2, '0')}`, 30, 'Grocer', 'Food')));
const inputsWith = (over: Partial<BudgetBuildInputs>): BudgetBuildInputs => ({
    now: NOW, homeCurrency: 'GBP', transactions: [], historyStart: new Date(Date.UTC(2025, 9, 1)).toISOString(),
    subscriptions: [], sources: empty(), rates: new Map(), ratesCheckedAt: null, cash: null, payday: null, ...over,
});
const build = (inputs: BudgetBuildInputs, monthlyIncome = 1000) => planBudgetFromSpending({
    inputs, currentBudgets: {}, monthlyIncome, monthlyGoalsNeed: 0, currencySymbol: '£', categories: CATEGORY_NAMES,
});
/** Rebalance the way the dashboard card runs it: server baselines, the shared
 *  commitments, and the past bill payments in those baselines taken out. */
const rebalance = (inputs: BudgetBuildInputs, monthlyIncome = 1000) => {
    const bills = budgetCommitmentsFromInputs(inputs);
    const { baselines } = computeBaselines(inputs.transactions as never, NOW.toISOString());
    return buildRestructureProposal({
        baselines,
        currentBudgets: {},
        monthlyIncome,
        monthlyGoalsNeed: 0,
        committedMonthly: bills.committedMonthly,
        commitmentChargesMonthly: commitmentChargesByCategory(inputs.transactions, bills.chargeIds, NOW.toISOString()),
        currencySymbol: '£',
        currencyCode: 'GBP',
        now: NOW.toISOString(),
    });
};

// ─── Finding 1 ───────────────────────────────────────────────────────────────

describe('finding 1: overlapping names are not proof of one bill', () => {
    const insurance = empty({
        obligations: [{ id: 'o1', name: 'Insurance', total_amount: 50, frequency: 'monthly', next_due_date: '2026-11-02', is_active: true, associated_pot_id: null }],
        recurring: [{ id: 'r1', name: 'Car insurance', amount: 50, frequency: 'monthly', next_due_date: '2026-11-02', source: 'manual' }],
    });

    it('home and car insurance, £50 each on the same day, are both reserved: £100', () => {
        const inv = reconcileCommitments(insurance, [], { homeCurrency: 'GBP', now: NOW });
        expect(inv.commitments.map(c => c.id).sort()).toEqual(['obligation:o1', 'recurring_payment:r1']);
        expect(inv.excluded).toEqual([]);
        // Safe-to-spend reserves from the same inventory.
        const held = commitmentOccurrences(inv.commitments, inv.funding, NOW, new Date(2026, 10, 30));
        expect(held.reduce((s, o) => s + o.amount, 0)).toBe(100);
    });

    it('the pair is listed for review instead of silently merged', () => {
        const inv = reconcileCommitments(insurance, [], { homeCurrency: 'GBP', now: NOW });
        expect(inv.possibleDuplicates).toEqual([{ ids: ['obligation:o1', 'recurring_payment:r1'] }]);
        const plan = build(inputsWith({ sources: insurance }));
        expect(plan.committedMonthly.Bills).toBe(100);
        expect(plan.checks).toContainEqual({ text: BUDGET_PLAN_NOTES.possibleSameBill, tokens: { '{first}': 'Insurance', '{second}': 'Car insurance' } });
    });

    it('an exact copy (same name, amount, cadence and date) is still one bill, and keeps its pot', () => {
        const inv = reconcileCommitments(empty({
            obligations: [{ id: 'o1', name: 'Rent', total_amount: 800, frequency: 'monthly', next_due_date: '2026-11-01', is_active: true, associated_pot_id: 'pot1' }],
            recurring: [{ id: 'r1', name: 'rent', amount: 800, frequency: 'monthly', next_due_date: '2026-11-01', source: 'manual' }],
            pots: [{ id: 'pot1', amount_locked: 300 }],
        }), [], { homeCurrency: 'GBP', now: NOW });
        expect(inv.commitments.map(c => c.id)).toEqual(['obligation:o1']);
        expect(inv.commitments[0].fundingPotId).toBe('pot1');
        expect(inv.excluded).toEqual([{ id: 'recurring_payment:r1', reason: 'duplicate_commitment' }]);
        expect(inv.possibleDuplicates).toEqual([]);
        const held = commitmentOccurrences(inv.commitments, inv.funding, NOW, new Date(2026, 10, 30));
        expect(held).toEqual([expect.objectContaining({ amount: 500, funded: 300 })]);
    });

    it('the same name on different days is not proven either: both kept, listed', () => {
        const inv = reconcileCommitments(empty({
            obligations: [{ id: 'o1', name: 'Phone', total_amount: 20, frequency: 'monthly', next_due_date: '2026-11-03', is_active: true }],
            recurring: [{ id: 'r1', name: 'Phone', amount: 20, frequency: 'monthly', next_due_date: '2026-11-20', source: 'manual' }],
        }), [], { homeCurrency: 'GBP', now: NOW });
        expect(inv.commitments).toHaveLength(2);
        expect(inv.possibleDuplicates).toEqual([{ ids: ['obligation:o1', 'recurring_payment:r1'] }]);
    });

    it('a subscription copied into a bill keeps its pot (proven duplicate, unchanged)', () => {
        const inv = reconcileCommitments(empty({
            obligations: [{ id: 'o1', name: 'Gym', total_amount: 40, frequency: 'monthly', next_due_date: '2026-11-05', is_active: true, associated_pot_id: 'pot1' }],
            pots: [{ id: 'pot1', amount_locked: 40 }],
        }), [sub({ id: 's1', name: 'Gym', merchant: 'Gym', amount: 40, next_billing_date: '2026-11-05' })], { homeCurrency: 'GBP', now: NOW });
        expect(inv.commitments).toEqual([]);
        expect(inv.subscriptionFunding).toEqual({ 'subscription:s1': 'pot1' });
    });
});

// ─── Finding 2 ───────────────────────────────────────────────────────────────

describe('finding 2: Build and Rebalance plan a commitment the same way', () => {
    const mealBox = () => sub({ id: 'm1', name: 'Meal Box', merchant: 'Meal Box', amount: 30, category: 'Food', billing_day: 5, next_billing_date: '2026-11-05' });

    it('£120 of groceries plus a NEW £30 Food subscription is £150 in both', () => {
        const inputs = inputsWith({ transactions: groceries(), subscriptions: [mealBox()] });
        expect(build(inputs).limits?.Food).toBe(150);
        const p = rebalance(inputs);
        expect(p.proposedLimits.Food).toBe(150);
        expect(p.billsCovered).toBe(true);
    });

    it('a subscription already paid in the history is not added twice: £150 in both', () => {
        const paid = ['06', '07', '08', '09', '10'].map(m => tx(`2026-${m}-05`, 30, 'Meal Box', 'Food'));
        const inputs = inputsWith({ transactions: [...groceries(), ...paid], subscriptions: [mealBox()] });
        expect(build(inputs).limits?.Food).toBe(150);
        expect(rebalance(inputs).proposedLimits.Food).toBe(150);
    });

    it('a price rise counts the new price once (£25 paid, now £30): £150 in both', () => {
        const paid = ['06', '07', '08', '09', '10'].map(m => tx(`2026-${m}-05`, 25, 'Meal Box', 'Food'));
        const inputs = inputsWith({ transactions: [...groceries(), ...paid], subscriptions: [mealBox()] });
        expect(build(inputs).limits?.Food).toBe(150);
        expect(rebalance(inputs).proposedLimits.Food).toBe(150);
    });

    it('a bill paid under Other and planned under Bills moves, it is not kept twice', () => {
        const rent = ['06', '07', '08', '09', '10'].map(m => tx(`2026-${m}-01`, 400, 'MR LANDLORD', 'Other'));
        const inputs = inputsWith({
            transactions: [...groceries(), ...rent],
            sources: empty({ obligations: [{ id: 'o1', name: 'Rent', total_amount: 400, frequency: 'monthly', next_due_date: '2026-11-01', is_active: true }] }),
        });
        const b = build(inputs, 2000).limits!;
        const r = rebalance(inputs, 2000).proposedLimits;
        expect(b.Housing).toBe(400);
        expect(r.Housing).toBe(400);
        expect(r.Other ?? 0).toBe(b.Other ?? 0);
    });

    it('without the history decomposition (legacy callers) commitments stay floors', () => {
        const p = buildRestructureProposal({
            baselines: [{ category: 'Food', mean_monthly: 150, sample_count: 3 }],
            currentBudgets: {}, monthlyIncome: 1000, monthlyGoalsNeed: 0, committedMonthly: { Food: 30 },
            currencySymbol: '£', currencyCode: 'GBP', now: NOW.toISOString(),
        });
        expect(p.proposedLimits.Food).toBe(150);
    });

    it('charges are averaged over the same complete months the baseline uses', () => {
        const rows = [tx('2026-07-05', 30, 'Meal Box', 'Food'), tx('2026-08-05', 30, 'Meal Box', 'Food'), tx('2026-09-05', 30, 'Meal Box', 'Food'),
            tx('2026-10-05', 30, 'Meal Box', 'Food'), tx('2026-06-05', 30, 'Meal Box', 'Food')];
        const ids = new Set(rows.map(r => r.id!));
        // June is outside the last three complete months; October is the current month.
        expect(commitmentChargesByCategory(rows, ids, NOW.toISOString())).toEqual({ Food: 30 });
    });
});

// ─── Finding 3 ───────────────────────────────────────────────────────────────

describe('finding 3: each payment belongs to one bill, not each merchant', () => {
    const appleHistory = (prices: number[], months = ['07', '08', '09', '10']) =>
        months.flatMap(m => prices.map((p, i) => tx(`2026-${m}-${String(12 + i).padStart(2, '0')}`, p, 'Apple', 'Subscriptions')));
    const bill = (id: string, amount: number): Commitment => ({
        id, source: 'subscription', name: 'Apple', amount, cadence: 'monthly', nextDue: '2026-11-12', billingDay: 12,
        remaining: Infinity, holdOverdue: false, fundingPotId: null,
    });

    it('£20 and £5 Apple subscriptions with both paid: Subscriptions £25, not £30', () => {
        const inputs = inputsWith({
            transactions: [...groceries(), ...appleHistory([20, 5])],
            subscriptions: [sub({ id: 'a1', amount: 20 }), sub({ id: 'a2', amount: 5 })],
        });
        const plan = build(inputs, 2000);
        expect(plan.limits?.Subscriptions).toBe(25);
        expect(plan.matches.map(m => m.commitmentId).sort()).toEqual(['subscription:a1', 'subscription:a2']);
    });

    it('no payment is claimed by two bills', () => {
        const r = matchCommitmentCharges([bill('a1', 20), bill('a2', 5)], appleHistory([20, 5]), { currencyCode: 'GBP' });
        const all = r.matches.flatMap(m => m.transactionIds);
        expect(new Set(all).size).toBe(all.length);
        expect(all).toHaveLength(8);
    });

    it('a price change on the smaller one still matches both (£4 then £5)', () => {
        const rows = [...appleHistory([20, 4], ['07', '08']), ...appleHistory([20, 5], ['09', '10'])];
        const r = matchCommitmentCharges([bill('a1', 20), bill('a2', 5)], rows, { currencyCode: 'GBP' });
        expect(r.matches.map(m => [m.commitmentId, m.transactionIds.length])).toEqual([['a1', 4], ['a2', 4]]);
        expect(r.chargeIds.size).toBe(8);
    });

    it('two subscriptions at the same price share the payments, one each a month', () => {
        const r = matchCommitmentCharges([bill('a1', 5), bill('a2', 5)], appleHistory([5, 5]), { currencyCode: 'GBP' });
        expect(r.matches.map(m => m.transactionIds.length)).toEqual([4, 4]);
        const all = r.matches.flatMap(m => m.transactionIds);
        expect(new Set(all).size).toBe(8);
        const plan = build(inputsWith({
            transactions: [...groceries(), ...appleHistory([5, 5])],
            subscriptions: [sub({ id: 'a1', amount: 5 }), sub({ id: 'a2', amount: 5 })],
        }), 2000);
        expect(plan.limits?.Subscriptions).toBe(10);
    });

    it('two same-price subscriptions with only one paid: the second is new, £10 planned, £5 history not added', () => {
        const plan = build(inputsWith({
            transactions: [...groceries(), ...appleHistory([5])],
            subscriptions: [sub({ id: 'a1', amount: 5 }), sub({ id: 'a2', amount: 5 })],
        }), 2000);
        expect(plan.limits?.Subscriptions).toBe(10);
        expect(plan.matches).toHaveLength(1);
    });

    it('weekly shopping at a bill\'s price is still not the bill', () => {
        const shop = ['07', '08', '09', '10'].flatMap(m => [2, 9, 16, 23].map(d => tx(`2026-${m}-${String(d).padStart(2, '0')}`, 30, 'Tesco', 'Food')));
        const r = matchCommitmentCharges([{ ...bill('t1', 30), name: 'Tesco Mobile' }], shop, { currencyCode: 'GBP' });
        expect(r.matches).toEqual([]);
    });
});

// ─── PR review (31 Oct) ──────────────────────────────────────────────────────

describe('PR review: unproven copies and shared payees', () => {
    it('a manual "Netflix" at £15.99 next to a £10.99 Netflix subscription is reserved too, and listed', () => {
        const inv = reconcileCommitments(empty({
            recurring: [{ id: 'r1', name: 'Netflix', amount: 15.99, frequency: 'monthly', next_due_date: '2026-11-20', source: 'manual' }],
        }), [sub({ id: 's1', name: 'Netflix', merchant: 'Netflix', amount: 10.99, next_billing_date: '2026-11-08' })], { homeCurrency: 'GBP', now: NOW });
        expect(inv.commitments.map(c => c.id)).toEqual(['recurring_payment:r1']);
        expect(inv.possibleDuplicates).toEqual([{ ids: ['subscription:s1', 'recurring_payment:r1'] }]);
    });

    it('a manual copy at the subscription\'s own amount is still its shadow', () => {
        const inv = reconcileCommitments(empty({
            recurring: [{ id: 'r1', name: 'Netflix', amount: 10.99, frequency: 'monthly', next_due_date: '2026-11-20', source: 'manual' }],
        }), [sub({ id: 's1', name: 'Netflix', merchant: 'Netflix', amount: 10.99, next_billing_date: '2026-11-08' })], { homeCurrency: 'GBP', now: NOW });
        expect(inv.commitments).toEqual([]);
        expect(inv.excluded).toEqual([{ id: 'recurring_payment:r1', reason: 'subscription_companion' }]);
    });

    it('a same-price bill paid elsewhere does not halve another bill\'s payments ("Gym" at GYM, "Gym kids club" at KIDS CLUB)', () => {
        const weekly = (merchant: string) => ['07', '08', '09', '10'].flatMap(m => [2, 9, 16, 23].map(d => tx(`2026-${m}-${String(d).padStart(2, '0')}`, 10, merchant, 'Health')));
        const gym: Commitment = { id: 'g1', source: 'obligation', name: 'Gym', amount: 10, cadence: 'weekly', nextDue: '2026-11-02', billingDay: 2, remaining: Infinity, holdOverdue: true, fundingPotId: null };
        const kids: Commitment = { ...gym, id: 'g2', name: 'Gym kids club' };
        const r = matchCommitmentCharges([gym, kids], [...weekly('GYM'), ...weekly('KIDS CLUB')], { currencyCode: 'GBP' });
        expect(r.matches.map(m => [m.commitmentId, m.transactionIds.length]).sort()).toEqual([['g1', 16], ['g2', 16]]);
    });

    it('Rebalance can read unreviewed linked rows (the server baselines count them); Build still leaves them out', async () => {
        const rows = [
            { id: 'a', amount: -40, category: 'Bills', merchant: 'EE', created_at: '2026-09-05T12:00:00.000Z', type: 'expense', bank_account_id: 'b1', is_verified: false },
            { id: 'b', amount: -20, category: 'Food', merchant: 'Shop', created_at: '2026-09-06T12:00:00.000Z', type: 'expense', bank_account_id: 'b1', is_verified: true },
        ];
        const q: Record<string, unknown> = {};
        for (const m of ['select', 'eq', 'gte', 'lte', 'order']) q[m] = () => q;
        q.range = async () => ({ data: rows, error: null });
        const client = { from: () => q };
        const opts = { from: new Date(Date.UTC(2026, 6, 1)), to: NOW, homeCurrency: 'GBP' };
        expect((await readSpendingHistory(client, 'u1', opts)).rows.map(r => r.id)).toEqual(['b']);
        expect((await readSpendingHistory(client, 'u1', { ...opts, includeUnreviewed: true })).rows.map(r => r.id)).toEqual(['a', 'b']);
    });
});
