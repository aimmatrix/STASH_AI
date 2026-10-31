/**
 * __tests__/budgetPlan.test.ts
 *
 * "Build from spending" review (docs/reviews/build-from-spending-review-and-proposal-2026-10-30.md):
 * one test per acceptance check, run through the real pure planner
 * (lib/budgetPlan.ts → lib/budgetInputs.ts → lib/spendingAudit.ts →
 * lib/commitmentInventory.ts). Synthetic, invented values only.
 */

import { CATEGORIES } from '../constants/Categories';
import { budgetCommitmentsFromInputs, type BudgetBuildInputs } from '../lib/budgetInputs';
import { BUDGET_PLAN_NOTES, planBudgetFromSpending } from '../lib/budgetPlan';
import { buildRestructureProposal } from '../lib/budgetRestructure';
import { rawCommitmentOccurrences, type ObligationRow, type PotRow, type RecurringPaymentRow } from '../lib/commitmentInventory';
import type { PlannedCashflow } from '../lib/plannedCashflows';
import { BUILD_FROM_SPENDING_NOTES, fillBuildNote, type AuditTransaction } from '../lib/spendingAudit';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

const CATEGORY_NAMES = CATEGORIES.map(c => c.name);
// Friday 30 October 2026, noon (jest runs in UTC).
const NOW = new Date(2026, 9, 30, 12, 0, 0);
const day = (offset: number) => {
    const d = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

let seq = 0;
const spend = (date: string, category: string, amount: number, merchant: string, extra: Partial<AuditTransaction> = {}): AuditTransaction => ({
    id: `t${++seq}`, amount: -amount, category, merchant, created_at: `${date}T12:00:00.000Z`, type: 'expense', ...extra,
});
const credit = (date: string, amount: number, merchant: string, extra: Partial<AuditTransaction> = {}): AuditTransaction => ({
    id: `t${++seq}`, amount, category: 'Income', merchant, created_at: `${date}T12:00:00.000Z`, type: 'income', ...extra,
});

/** Four months of steady everyday food: £20 six times a month, Jul–Oct. */
function foodHistory(): AuditTransaction[] {
    const rows: AuditTransaction[] = [];
    for (const month of ['07', '08', '09', '10']) {
        for (const d of [3, 7, 11, 15, 19, 23]) rows.push(spend(`2026-${month}-${String(d).padStart(2, '0')}`, 'Food', 20, 'Grocer'));
    }
    return rows;
}

function makeInputs(over: {
    transactions?: AuditTransaction[];
    subscriptions?: BudgetBuildInputs['subscriptions'];
    obligations?: ObligationRow[];
    recurring?: RecurringPaymentRow[];
    pots?: PotRow[];
    planned?: PlannedCashflow[];
    rates?: [string, number][];
    cash?: number | null;
    payday?: string | null;
    homeCurrency?: string;
} = {}): BudgetBuildInputs {
    return {
        now: NOW,
        homeCurrency: over.homeCurrency ?? 'GBP',
        transactions: over.transactions ?? foodHistory(),
        historyStart: new Date(Date.UTC(2025, 9, 1)).toISOString(),
        subscriptions: over.subscriptions ?? [],
        sources: {
            recurring: over.recurring ?? [],
            obligations: over.obligations ?? [],
            pots: over.pots ?? [],
            planned: over.planned ?? [],
        },
        rates: new Map(over.rates ?? []),
        ratesCheckedAt: over.rates?.length ? NOW.toISOString() : null,
        cash: over.cash ?? null,
        payday: over.payday ?? null,
    };
}

const obligation = (over: Partial<ObligationRow> & { id: string; name: string; total_amount: number }): ObligationRow => ({
    currency_code: 'GBP', frequency: 'monthly', next_due_date: day(12), is_active: true, associated_pot_id: null, ...over,
});
const subscription = (over: Record<string, unknown> & { id: string; name: string; amount: number }) => ({
    merchant: over.name, cycle: 'monthly', category: 'Subscriptions', next_billing_date: day(8), is_active: true,
    is_sample: false, currency_code: null, ...over,
});

function plan(inputs: BudgetBuildInputs, opts: { currentBudgets?: Record<string, number>; monthlyIncome?: number; monthlyGoalsNeed?: number } = {}) {
    return planBudgetFromSpending({
        inputs,
        currentBudgets: opts.currentBudgets ?? {},
        monthlyIncome: opts.monthlyIncome ?? 3000,
        monthlyGoalsNeed: opts.monthlyGoalsNeed ?? 0,
        currencySymbol: '£',
        categories: CATEGORY_NAMES,
    });
}
const texts = (parts: { text: string }[]) => parts.map(p => p.text);

describe('commitment coverage and reconciliation', () => {
    it('£120 of bills and a separate £30 subscription in Bills are £150, not the larger of the two', () => {
        const p = plan(makeInputs({
            obligations: [obligation({ id: 'o1', name: 'Council tax', total_amount: 120 })],
            subscriptions: [subscription({ id: 's1', name: 'Broadband', amount: 30, category: 'Bills' })],
        }));
        expect(p.status).toBe('ready');
        expect(p.committedMonthly.Bills).toBe(150);
        expect(p.limits!.Bills).toBeGreaterThanOrEqual(150);
    });

    it('rent in history, as an obligation and as a recurring companion is one future rent, not two', () => {
        const rent = ['2026-07-01', '2026-08-01', '2026-09-01', '2026-10-01'].map(d => spend(d, 'Housing', 1000, 'Flat payment'));
        const p = plan(makeInputs({
            transactions: [...foodHistory(), ...rent],
            // Named so its words do not say "rent": by name alone it would be Bills.
            obligations: [obligation({ id: 'o1', name: 'Flat payment', total_amount: 1000, next_due_date: day(2) })],
            recurring: [
                { id: 'r1', name: 'Flat payment', amount: 1000, frequency: 'monthly', next_due_date: day(2), source: 'ai_detected' },
                { id: 'r2', name: 'Flat payment', amount: 1000, frequency: 'monthly', next_due_date: day(2), source: 'manual' },
            ],
        }));
        const rents = p.commitments.filter(c => c.name === 'Flat payment');
        expect(rents).toHaveLength(1);
        expect(rents[0]).toMatchObject({ source: 'obligation', category: 'Housing', categorySource: 'history' });
        // The past payments are that bill's, so they are not also spending.
        expect(p.matches).toEqual([expect.objectContaining({ basis: 'name', category: 'Housing', transactionIds: rent.map(t => t.id) })]);
        expect(p.limits!.Housing).toBe(1000);
        expect(p.limits!.Bills).toBe(0);
    });

    it('a payee matched on amount alone counts once and is listed to check', () => {
        const landlord = ['2026-08-01', '2026-09-01', '2026-10-01'].map(d => spend(d, 'Housing', 950, 'LNDLRD LTD'));
        const p = plan(makeInputs({
            transactions: [...foodHistory(), ...landlord],
            obligations: [obligation({ id: 'o1', name: 'Home', total_amount: 950 })],
        }));
        expect(p.limits!.Housing + p.limits!.Bills).toBe(950);
        expect(texts(p.checks)).toContain(BUDGET_PLAN_NOTES.matchedByAmount);
    });

    it('two payees at the same amount are not guessed between: both counted, the bill listed as possible', () => {
        const rows = [
            ...['2026-08-05', '2026-09-05', '2026-10-05'].map(d => spend(d, 'Bills', 45, 'Energy Co')),
            ...['2026-08-09', '2026-09-09', '2026-10-09'].map(d => spend(d, 'Bills', 45, 'Water Co')),
        ];
        const p = plan(makeInputs({ transactions: [...foodHistory(), ...rows], obligations: [obligation({ id: 'o1', name: 'Utilities', total_amount: 45 })] }));
        expect(p.possible).toEqual([expect.objectContaining({ commitmentId: 'obligation:o1' })]);
        expect(texts(p.checks)).toContain(BUDGET_PLAN_NOTES.possibleDuplicate);
        expect(p.limits!.Bills).toBeGreaterThanOrEqual(45 + 90);
    });

    it('a tracked Stash Pro charge follows the subscription rules: once, converted, or named when it cannot be', () => {
        const pro = subscription({ id: 'pro', name: 'Stash Pro', amount: 5.99, currency_code: 'USD' });
        const companion = { id: 'r1', name: 'Stash Pro', amount: 5.99, frequency: 'monthly', next_due_date: day(8), currency_code: 'USD', source: 'stash_pro' };
        const converted = plan(makeInputs({ subscriptions: [pro], recurring: [companion], rates: [['USD', 0.8]] }));
        expect(converted.commitments.filter(c => c.name === 'Stash Pro')).toEqual([
            expect.objectContaining({ amount: 4.79, original: { currency: 'USD', amount: 5.99, rate: 0.8 } }),
        ]);
        expect(converted.committedMonthly.Subscriptions).toBe(4.79);
        const unresolved = plan(makeInputs({ subscriptions: [pro], recurring: [companion] }));
        expect(unresolved.unresolved).toEqual([expect.objectContaining({ name: 'Stash Pro', reason: 'needs_exchange_rate', currency: 'USD' })]);
    });
});

describe('currency', () => {
    it('a GBP plan with a EUR subscription converts it, with the rate in the explanation', () => {
        const p = plan(makeInputs({ subscriptions: [subscription({ id: 's1', name: 'Streaming', amount: 20, currency_code: 'EUR' })], rates: [['EUR', 0.86]] }));
        expect(p.committedMonthly.Subscriptions).toBe(17.2);
        expect(p.validated).toBe(true);
        const evidence = fillBuildNote(p.evidence);
        expect(evidence).toContain('EUR converted at 0.86');
    });

    it('without a rate the EUR subscription is never silently absent: the plan says so and claims no fit', () => {
        const p = plan(makeInputs({ subscriptions: [
            subscription({ id: 's1', name: 'Streaming', amount: 20, currency_code: 'EUR' }),
            subscription({ id: 's2', name: 'Music', amount: 10 }),
        ] }));
        expect(p.validated).toBe(false);
        expect(p.unresolved).toEqual([expect.objectContaining({ id: 'subscription:s1', name: 'Streaming' })]);
        expect(fillBuildNote(p.checks)).toContain('Some bills need checking: Streaming.');
        expect(texts(p.adviceParts)).not.toContain(BUILD_FROM_SPENDING_NOTES.fits);
        expect(texts(p.adviceParts)).not.toContain(BUILD_FROM_SPENDING_NOTES.spare);
        expect(p.committedMonthly.Subscriptions).toBe(10);
    });

    it('an obligation whose tag still says USD after a switch to GBP is read once, in GBP', () => {
        // Convert rescaled total_amount into GBP and left currency_code alone.
        const p = plan(makeInputs({ obligations: [obligation({ id: 'o1', name: 'Phone', total_amount: 40, currency_code: 'USD' })], rates: [['USD', 0.8]] }));
        expect(p.commitments.find(c => c.id === 'obligation:o1')).toMatchObject({ amount: 40, monthly: 40 });
        expect(p.committedMonthly.Bills).toBe(40);
    });

    it('rounds in the currency\'s own minor unit (OMR keeps baisa) and the limits add up to the plan', () => {
        const p = plan(makeInputs({
            homeCurrency: 'OMR',
            transactions: foodHistory().map(t => ({ ...t, amount: Number(t.amount) / 10 })),
            subscriptions: [subscription({ id: 's1', name: 'Gym app', amount: 1.234, cycle: 'weekly' })],
        }), { monthlyIncome: 400 });
        expect(p.committedMonthly.Subscriptions).toBe(5.343); // 1.234 × 4.33 = 5.34322
        const sum = Object.values(p.limits!).reduce((s, n) => s + Math.round(n * 1000), 0);
        expect(Number.isInteger(sum)).toBe(true);
        for (const amount of Object.values(p.limits!)) expect(Math.round(amount * 1000)).toBeCloseTo(amount * 1000, 6);
    });
});

describe('payment timing and funding', () => {
    it('an annual £1,200 renewal with £900 in its pot, due next week: £300 to find before it, £100 a month to plan', () => {
        const p = plan(makeInputs({
            obligations: [obligation({ id: 'o1', name: 'Car insurance', total_amount: 1200, frequency: 'yearly', next_due_date: day(6), associated_pot_id: 'pot1' })],
            pots: [{ id: 'pot1', amount_locked: 900 }],
            cash: 2000,
            payday: day(20),
        }));
        const bill = p.commitments.find(c => c.id === 'obligation:o1')!;
        expect(bill.steadyMonthly).toBe(100);
        expect(bill.monthly).toBe(100); // the renewal itself is the window's, not planned twice
        expect(p.window.items).toEqual([expect.objectContaining({ name: 'Car insurance', due: day(6), amount: 300, funded: 900 })]);
        // Never both the full bill and the pot that funds it.
        expect(p.window.billsDue).toBe(300);
        expect(p.window.potFunded).toBe(900);
    });

    it('a yearly bill due after payday is saved toward each month, net of its pot', () => {
        const p = plan(makeInputs({
            obligations: [obligation({ id: 'o1', name: 'Car insurance', total_amount: 1200, frequency: 'yearly', next_due_date: day(91), associated_pot_id: 'pot1' })],
            pots: [{ id: 'pot1', amount_locked: 300 }],
            payday: day(20),
        }));
        const bill = p.commitments.find(c => c.id === 'obligation:o1')!;
        // £900 still to find over the calendar months to 29 Jan (2 + 30/31).
        expect(bill.monthly).toBeCloseTo(900 / (2 + 30 / 31), 1);
        expect(p.window.items).toEqual([]);
    });

    it('one £50 BNPL installment left: exactly £50 on its date, nothing after', () => {
        const bnpl = subscription({ id: 'k1', name: 'Klarna', amount: 50, cycle: 'weekly', next_billing_date: day(3), is_bnpl: true, bnpl_installment_count: 4, bnpl_installments_paid: 3 });
        const p = plan(makeInputs({ subscriptions: [bnpl], payday: day(25), cash: 1500 }));
        const plan50 = p.commitments.find(c => c.name === 'Klarna')!;
        expect(plan50).toMatchObject({ remaining: 1, monthly: 50, endsOn: day(3) });
        expect(p.window.items).toEqual([expect.objectContaining({ name: 'Klarna', due: day(3), amount: 50 })]);
        expect(rawCommitmentOccurrences([plan50], NOW, new Date(2027, 11, 31))).toHaveLength(1);
    });

    it('an overdue bill is held today, once, then falls due again on its own day', () => {
        const p = plan(makeInputs({ obligations: [obligation({ id: 'o1', name: 'Water', total_amount: 35, next_due_date: day(-9) })], cash: 500 }));
        // 21 Oct missed: held on 30 Oct (not 21 Oct and 30 Oct), then 21 Nov inside the 30-day window.
        expect(p.window.items.filter(i => i.name === 'Water')).toEqual([
            expect.objectContaining({ due: day(0), amount: 35 }),
            expect.objectContaining({ due: '2026-11-21', amount: 35 }),
        ]);
    });

    it('the monthly plan fits but a bill before payday does not: the dated shortfall names the bill', () => {
        const p = plan(makeInputs({
            obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 800, next_due_date: day(5) })],
            cash: 600,
            payday: day(15),
        }), { monthlyIncome: 2500 });
        expect(p.status).toBe('ready');
        expect(p.window.shortfall).toMatchObject({ date: day(5), name: 'Rent' });
        expect(p.window.shortfall!.amount).toBeGreaterThan(200);
        expect(p.windowNote?.text).toBe(BUDGET_PLAN_NOTES.windowShortNamed);
    });

    it('with no known balance the window claims nothing, and asks for it', () => {
        const p = plan(makeInputs({ obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 800, next_due_date: day(5) })], payday: day(15) }));
        expect(p.window.left).toBeNull();
        expect(p.window.shortfall).toBeNull();
        expect(p.windowNote?.text).toBe(BUDGET_PLAN_NOTES.windowNoCash);
    });
});

describe('essential living costs and goals', () => {
    it('saved Food £300 with no food logged keeps its £300 when a goal asks for £300; the goal gap is reported', () => {
        const shopping: AuditTransaction[] = [];
        const rent: AuditTransaction[] = [];
        for (const month of ['07', '08', '09', '10']) {
            for (const d of [2, 9, 16, 23]) shopping.push(spend(`2026-${month}-${String(d).padStart(2, '0')}`, 'Shopping', 25, 'Shop'));
            for (const d of [4, 12, 20]) shopping.push(spend(`2026-${month}-${String(d).padStart(2, '0')}`, 'Transport', 1, 'Bus'));
            rent.push(spend(`2026-${month}-01`, 'Housing', 600, 'Landlord'));
        }
        const p = plan(makeInputs({ transactions: [...shopping, ...rent] }), {
            currentBudgets: { Housing: 600, Food: 300, Shopping: 100, Transport: 3 },
            monthlyIncome: 1000,
            monthlyGoalsNeed: 300,
        });
        expect(p.status).toBe('ready');
        expect(p.limits!.Food).toBe(300);
        expect(p.limits!.Housing).toBe(600);
        expect(p.limits!.Savings).toBeLessThan(300);
        expect(texts(p.adviceParts)).toContain(BUILD_FROM_SPENDING_NOTES.goalGap);
        // Everything has one home within income.
        expect(Object.values(p.limits!).reduce((s, n) => s + n, 0)).toBeLessThanOrEqual(1000 + 0.01);
    });

    it('a first large Housing payment is kept as this month\'s rent and asked about, not spread to £83 a month', () => {
        const rows: AuditTransaction[] = [];
        for (let d = 1; d <= 12; d++) rows.push(spend(`2026-10-${String(d * 2).padStart(2, '0')}`, 'Shopping', 10, 'Shop'));
        rows.push(spend('2026-10-03', 'Housing', 1000, 'New Flat Lettings'));
        const p = plan(makeInputs({ transactions: rows }), { monthlyIncome: 2500 });
        expect(p.audit.byCategory.find(c => c.category === 'Housing')?.monthlyAvg).toBe(1000);
        expect(p.audit.provisionalCharges).toEqual([expect.objectContaining({ category: 'Housing', amount: 1000, treatment: 'monthly' })]);
        expect(texts(p.checks)).toContain(BUDGET_PLAN_NOTES.regularBill);
    });
});

describe('honest evidence', () => {
    it('three logged months then six empty ones: no confident £0, the older amount, and a prompt to update', () => {
        const rows: AuditTransaction[] = [];
        for (const month of ['01', '02', '03']) {
            for (let i = 0; i < 8; i++) rows.push(spend(`2026-${month}-${String(2 + i * 3).padStart(2, '0')}`, 'Food', 10, 'Grocer'));
        }
        const p = plan(makeInputs({ transactions: rows }), { currentBudgets: { Food: 100 } });
        expect(p.audit.confidence).toBe('low');
        expect(p.audit.coverage).toMatchObject({ observedMonths: 3, unknownMonths: 6, stale: true });
        expect(p.audit.byCategory.find(c => c.category === 'Food')?.monthlyAvg).toBe(80);
        expect(p.limits!.Food).toBe(100);
        expect(p.provisional).toBe(true);
        expect(texts(p.checks)).toContain(BUDGET_PLAN_NOTES.stale);
    });

    it('statements imported from before sign-up count, with their own dates', () => {
        // History from July; the account is "created" in October. Nothing cuts July off.
        const p = plan(makeInputs());
        expect(p.audit.coverage?.observedMonths).toBe(3); // Jul, Aug, Sep (+ Oct in progress)
        expect(fillBuildNote(p.evidence)).toContain('Spending: 3 of 3 months have records.');
    });

    it('irregular income: months that paid nothing count as £0, so two £2,000 months in nine is not £2,000 a month', () => {
        const rows: AuditTransaction[] = [];
        for (let m = 1; m <= 9; m++) {
            const month = String(m).padStart(2, '0');
            for (const d of [3, 10, 17]) rows.push(spend(`2026-${month}-${String(d).padStart(2, '0')}`, 'Food', 30, 'Grocer'));
        }
        for (let d = 3; d <= 27; d += 4) rows.push(spend(`2026-10-${String(d).padStart(2, '0')}`, 'Food', 30, 'Grocer'));
        rows.push(credit('2026-01-25', 2000, 'Client A'), credit('2026-03-25', 2000, 'Client B'));
        const p = plan(makeInputs({ transactions: rows }), { monthlyIncome: 0 });
        expect(p.audit.incomeBasis).toMatchObject({ source: 'history_irregular', monthsWithIncome: 2, observedMonths: 9 });
        expect(p.audit.income).toBeCloseTo(4000 / 9, 2);
        expect(texts(p.checks)).toContain(BUDGET_PLAN_NOTES.incomeIrregular);
        expect(p.provisional).toBe(true);
    });

    it('income from months with records and gaps without any is an estimate, never confirmed', () => {
        const rows: AuditTransaction[] = [];
        for (const month of ['01', '03']) {
            for (const d of [3, 10, 17, 24]) rows.push(spend(`2026-${month}-${String(d).padStart(2, '0')}`, 'Food', 30, 'Grocer'));
            rows.push(credit(`2026-${month}-25`, 2000, 'Employer'));
        }
        const p = plan(makeInputs({ transactions: rows }), { monthlyIncome: 0, currentBudgets: { Food: 150 } });
        expect(p.audit.incomeBasis).toMatchObject({ source: 'history', unknownMonths: expect.any(Number) });
        expect(p.audit.incomeBasis!.unknownMonths).toBeGreaterThan(0);
        expect(texts(p.checks)).toContain(BUDGET_PLAN_NOTES.incomeEstimated);
        expect(p.provisional).toBe(true);
        // The payday window never counts future income as cash.
        expect(p.window.cash).toBeNull();
    });

    it('a new user with bills and almost no history gets a bills-only plan, clearly provisional', () => {
        const p = plan(makeInputs({
            transactions: [spend('2026-10-20', 'Food', 12, 'Cafe')],
            obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 700 })],
        }));
        expect(p.status).toBe('ready');
        expect(p.limits!.Housing).toBe(700);
        expect(p.limits!.Food).toBe(0);
        expect(p.adviceParts[0].text).toBe(BUDGET_PLAN_NOTES.billsOnly);
        expect(p.provisional).toBe(true);
    });
});

describe('bills that were paid, refunded, cancelled or changed', () => {
    it('a refund of a bill payment is not netted against other spending in its category', () => {
        const rows = [
            ...foodHistory(),
            ...['2026-08-12', '2026-09-12', '2026-10-12'].map(d => spend(d, 'Subscriptions', 10.99, 'Netflix')),
            ...['2026-08-14', '2026-09-14', '2026-10-14'].map(d => spend(d, 'Subscriptions', 9.99, 'Spotify')),
            { id: 'refund', amount: 10.99, category: 'Subscriptions', merchant: 'Netflix', created_at: '2026-09-20T12:00:00.000Z', type: 'income' },
        ];
        const p = plan(makeInputs({ transactions: rows, subscriptions: [subscription({ id: 's1', name: 'Netflix', amount: 10.99 })] }));
        expect(p.audit.byCategory.find(c => c.category === 'Subscriptions')?.monthlyAvg).toBeCloseTo(9.99, 2);
        expect(p.committedMonthly.Subscriptions).toBe(10.99);
    });

    it('a cancelled planned expense and an inactive bill are not reserved', () => {
        const p = plan(makeInputs({
            obligations: [obligation({ id: 'o1', name: 'Old gym', total_amount: 40, is_active: false })],
            planned: [{ id: 'p1', label: 'Deposit', direction: 'expense', source: 'other', amount: 300, currency_code: 'GBP', due_date: day(4), status: 'cancelled' }],
            cash: 1000,
        }));
        expect(p.commitments.map(c => c.name)).toEqual([]);
        expect(p.window.items).toEqual([]);
    });

    it('a bill whose price changed matches its old payments by name and plans the new amount', () => {
        const gym = ['2026-08-06', '2026-09-06', '2026-10-06'].map(d => spend(d, 'Health', 30, 'PureGym'));
        const p = plan(makeInputs({ transactions: [...foodHistory(), ...gym], obligations: [obligation({ id: 'o1', name: 'PureGym membership', total_amount: 35 })] }));
        expect(p.matches).toEqual([expect.objectContaining({ basis: 'name', category: 'Health' })]);
        expect(p.limits!.Health).toBe(35);
    });
});

describe('Build and Rebalance follow the same rules', () => {
    it('the same inputs give the same commitments, categories and monthly amounts', () => {
        const inputs = makeInputs({
            obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 900 }), obligation({ id: 'o2', name: 'Council tax', total_amount: 120 })],
            subscriptions: [subscription({ id: 's1', name: 'Broadband', amount: 30, category: 'Bills' })],
        });
        expect(budgetCommitmentsFromInputs(inputs).committedMonthly).toEqual(plan(inputs).committedMonthly);
    });

    it('a dated goal is funded from flexible money in both, not capped at a quarter of income in Rebalance only', () => {
        const p = buildRestructureProposal({
            baselines: [
                { category: 'Housing', mean_monthly: 800, sample_count: 6 },
                { category: 'Shopping', mean_monthly: 900, sample_count: 6 },
            ],
            currentBudgets: { Housing: 800, Shopping: 900 },
            monthlyIncome: 2000,
            monthlyGoalsNeed: 700, // more than 25% of income
            currencySymbol: '£',
            currencyCode: 'GBP',
            now: NOW.toISOString(),
        });
        expect(p.proposedSavings).toBeGreaterThanOrEqual(700 - 0.01);
        expect(p.goalsCovered).toBe(true);
        expect(p.proposedLimits.Housing).toBe(800);
    });
});
