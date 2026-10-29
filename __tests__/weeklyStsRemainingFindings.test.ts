/**
 * The five weekly safe-to-spend review findings still open at 1b631870
 * (docs/reviews/weekly-ota-code-review-2026-10-28.md, R1–R5), each pinned with the
 * reviewer's own reproduction. The bill findings go through the real standard loader
 * (lib/safeToSpendInputs.ts loadSafeToSpendInputs → loadCommitmentInventory → engine)
 * with a fake database client, and are compared with the weekly-plan Home's allocation
 * (commitmentOccurrences over the same reconciled inventory, the hook's window).
 *
 *   R1  an onboarding estimate dated at the plan end is reserved from day one;
 *       a genuinely dated bill on that day is not pulled forward.
 *   R2  a bill with no exchange rate makes the inventory fail, not price it at £0.
 *   R3  a subscription and its duplicate obligation keep the obligation's pot.
 *   R4  no saved allowance = no Monday line (never a gross-credit reconstruction).
 *   R5  a saved allowance is read only in its own currency; Convert converts it.
 */
process.env.TZ = 'Europe/London';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/goalReserveLoader', () => ({
    loadGoalReserveInputs: jest.fn(async () => ({ goals: [], prefs: new Map() })),
}));
const mockRate: { impl: (from: string, to: string) => Promise<number | null> } = { impl: async () => null };
jest.mock('../lib/exchangeRates', () => ({
    getExchangeRate: jest.fn((from: string, to: string) => mockRate.impl(from, to)),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    commitmentOccurrences,
    loadCommitmentInventory,
    reconcileCommitments,
    subscriptionCommitments,
    withSubscriptionFunding,
    type CommitmentSources,
    type InventorySubscriptionRow,
} from '../lib/commitmentInventory';
import { deriveSafeToSpend, type SafeToSpendInputs, type SafeToSpendTxn } from '../lib/safeToSpend';
import { computeSafeToSpend, loadLastWeekResult, loadSafeToSpend, loadSafeToSpendInputs } from '../lib/safeToSpendInputs';
import { deriveLastWeekResult, deriveYesterday, lastWeekStartDay, weekStartDayOf } from '../lib/safeToSpendTrend';
import {
    convertSavedWeekTotals,
    loadWeekTotals,
    recordedWeekTotal,
    rememberWeekTotal,
    saveWeekTotals,
} from '../lib/weekAllowanceRecord';
import type { PlannedCashflow } from '../lib/plannedCashflows';

// Monday 19 October 2026, local noon: the reviewer's reference day.
const NOW = new Date(2026, 9, 19, 12, 0, 0);
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d);

type Result = { data?: unknown; error?: { message: string; code?: string } | null };

/** Chainable, awaitable query stub: each table answers with its own rows. */
function makeClient(tables: Record<string, Result>) {
    const from = jest.fn((table: string) => {
        const chain: any = {};
        for (const m of ['select', 'eq', 'gte', 'lt', 'order', 'neq', 'is', 'or', 'in', 'limit']) chain[m] = () => chain;
        const result = () => tables[table] ?? { data: [], error: null };
        chain.single = () => Promise.resolve(result());
        chain.maybeSingle = () => Promise.resolve(table === 'profiles' ? result() : { data: null, error: null });
        chain.then = (res: any, rej: any) => Promise.resolve(result()).then(res, rej);
        return chain;
    });
    return { from };
}

const stretchProfile = {
    monthly_income: 0, monthly_budget: 0, currency_code: 'GBP', pay_frequency: 'irregular', pay_day: null,
    next_payday: '2026-11-01', working_days_only: false, stretch_horizon_days: 13,
    manual_wallet_balance: 1000, wallet_balance: 1000,
};

async function standard(tables: Record<string, Result>, now = NOW) {
    const client = makeClient({ subscriptions: { data: [], error: null }, ...tables });
    const inputs = await loadSafeToSpendInputs(client as any, 'user-1', { now });
    return { inputs, result: computeSafeToSpend(inputs, now) };
}

const empty = (over: Partial<CommitmentSources> = {}): CommitmentSources => ({
    recurring: [], obligations: [], pots: [], planned: [], ...over,
});

/** What weekly-plan Home reserves (hooks/usePlanWeek.ts): [today, end + 1 day). */
function planHomeReserve(sources: CommitmentSources, subs: InventorySubscriptionRow[], now: Date, endDay: Date) {
    const inv = reconcileCommitments(sources, subs, { homeCurrency: 'GBP', now });
    const subBills = subscriptionCommitments(subs, 'GBP');
    const afterEnd = new Date(endDay.getFullYear(), endDay.getMonth(), endDay.getDate() + 1);
    const occ = commitmentOccurrences(
        [...withSubscriptionFunding(subBills.commitments, inv), ...inv.commitments], inv.funding,
        new Date(now.getFullYear(), now.getMonth(), now.getDate()), afterEnd);
    return Math.round(occ.reduce((s, o) => s + o.amount, 0) * 100) / 100;
}

// ─── R1 ──────────────────────────────────────────────────────────────────────

describe('R1: an onboarding estimate dated at the plan end', () => {
    // The persist shape lib/plan/planPersist.ts writes for a six-habit "do you pay rent?".
    const estimate = (over: Partial<PlannedCashflow> = {}): PlannedCashflow => ({
        id: 'rent', label: 'Rent', direction: 'expense', source: 'rent', amount: 500, currency_code: 'GBP',
        due_date: '2026-11-01', status: 'planned', origin_key: 'weekly-plan:estimate:rent', ...over,
    });

    it('is reserved by the standard engine on plan creation day (£500, about £269.23 a week)', async () => {
        const { result } = await standard({ profiles: { data: stretchProfile, error: null }, planned_cashflows: { data: [estimate()], error: null } });
        expect(result.isStretchMode).toBe(true);
        expect(result.upcomingBillsReserve).toBeCloseTo(500, 6);
        expect(result.weekly?.left).toBeCloseTo((1000 - 500) / 13 * 7, 2);
        expect(result.weekly?.left).toBeCloseTo(269.23, 2);
    });

    it('agrees with weekly-plan Home on creation day, the next day and the end day', async () => {
        for (const now of [NOW, new Date(2026, 9, 20, 12), new Date(2026, 10, 1, 12)]) {
            const { result } = await standard(
                { profiles: { data: stretchProfile, error: null }, planned_cashflows: { data: [estimate()], error: null } }, now);
            expect(result.upcomingBillsReserve).toBeCloseTo(500, 6);
            expect(planHomeReserve(empty({ planned: [estimate()] }), [], now, day(2026, 11, 1))).toBe(500);
        }
    });

    it('still expires the day after its date', async () => {
        const after = new Date(2026, 10, 2, 12);
        const { result } = await standard(
            { profiles: { data: stretchProfile, error: null }, planned_cashflows: { data: [estimate()], error: null } }, after);
        expect(result.upcomingBillsReserve).toBe(0);
    });

    it('a genuinely dated bill on the same day keeps its date: next window, not this one', async () => {
        const dated = estimate({ id: 'dated', origin_key: 'weekly-plan:rent' });
        const { result } = await standard({ profiles: { data: stretchProfile, error: null }, planned_cashflows: { data: [dated], error: null } });
        expect(result.upcomingBillsReserve).toBe(0);
        expect(result.weekly?.left).toBeCloseTo(1000 / 13 * 7, 2);
    });

    it('a real payday bill in budget mode is still not moved into the cycle before payday', async () => {
        const budgetProfile = {
            ...stretchProfile, monthly_income: 2000, monthly_budget: 900, pay_frequency: 'monthly', pay_day: 1,
            manual_wallet_balance: 5000, wallet_balance: 5000,
        };
        const obligation = { id: 'o', name: 'Rent', total_amount: 500, frequency: 'monthly', next_due_date: '2026-11-01', is_active: true };
        const dated = estimate({ id: 'dated', origin_key: null });
        const plain = await standard({ profiles: { data: budgetProfile, error: null } });
        const withBills = await standard({
            profiles: { data: budgetProfile, error: null },
            obligations: { data: [obligation], error: null },
            planned_cashflows: { data: [dated], error: null },
        });
        expect(withBills.result.upcomingBillsReserve).toBe(0);
        expect(withBills.result.dailyAllowance).toBeCloseTo(plain.result.dailyAllowance, 6);
        // The estimate on the same payday IS reserved: it covers this window.
        const withEstimate = await standard({ profiles: { data: budgetProfile, error: null }, planned_cashflows: { data: [estimate()], error: null } });
        expect(withEstimate.result.upcomingBillsReserve).toBeCloseTo(500, 6);
    });
});

// ─── R2 ──────────────────────────────────────────────────────────────────────

describe('R2: a required bill without an exchange rate', () => {
    const budgetProfile = {
        ...stretchProfile, monthly_income: 2000, monthly_budget: 0, pay_frequency: 'monthly', pay_day: 1,
        manual_wallet_balance: 1000, wallet_balance: 1000,
    };
    const tuition = { id: 'fx', name: 'Tuition', amount: 500, currency_code: 'USD', frequency: 'once', next_due_date: '2026-10-25', source: 'manual' };
    const tables = () => ({ profiles: { data: budgetProfile, error: null }, recurring_payments: { data: [tuition], error: null } });

    it.each([
        ['returns null', async () => null],
        ['rejects', async () => { throw new Error('offline'); }],
    ])('the loader fails closed when the lookup %s (no £0 bill, no fresh figure)', async (_label, impl) => {
        mockRate.impl = impl;
        await expect(loadCommitmentInventory({} as any, 'u', {
            homeCurrency: 'GBP', subscriptions: [], now: NOW, sources: Promise.resolve(empty({ recurring: [tuition] })),
            getRate: impl,
        })).rejects.toThrow(/exchange rate/);
        // Every standard consumer goes through these: widget / Atlas / audit / calendar loaders.
        await expect(loadSafeToSpendInputs(makeClient(tables()) as any, 'user-1', { now: NOW })).rejects.toThrow(/exchange rate/);
        await expect(loadSafeToSpend(makeClient(tables()) as any, 'user-1', NOW)).rejects.toThrow(/exchange rate/);
    });

    it('with a valid rate the converted bill is reserved', async () => {
        mockRate.impl = async () => 0.8;
        const { result, inputs } = await standard(tables());
        expect(inputs.commitments?.excluded.some(e => e.reason === 'needs_exchange_rate')).toBe(false);
        expect(result.upcomingBillsReserve).toBeCloseTo(400, 6);
        const { result: none } = await standard({ profiles: { data: budgetProfile, error: null } });
        expect(result.dailyAllowance).toBeLessThan(none.dailyAllowance);
    });
});

// ─── R3 ──────────────────────────────────────────────────────────────────────

describe('R3: a subscription and its duplicate obligation keep the pot funding', () => {
    // Stretch window 19 Oct → 1 Nov (13 days), so both paths see the same occurrences.
    const profile600 = { ...stretchProfile, manual_wallet_balance: 600, wallet_balance: 600 };
    const sub = (over: Partial<InventorySubscriptionRow> = {}): InventorySubscriptionRow => ({
        id: 'rent-sub', name: 'Rent', merchant: 'Rent', amount: 500, cycle: 'monthly', billing_day: 25,
        next_billing_date: '2026-10-25', is_active: true, is_sample: false, currency_code: null, is_bnpl: false, ...over,
    });
    const obligation = (over: Record<string, unknown> = {}) => ({
        id: 'rent-ob', name: 'Rent', total_amount: 500, frequency: 'monthly', next_due_date: '2026-10-25',
        is_active: true, associated_pot_id: 'rent-pot', ...over,
    });

    async function both(subs: InventorySubscriptionRow[], obligations: Record<string, unknown>[], pots: { id: string; amount_locked: number }[]) {
        const { result } = await standard({
            profiles: { data: profile600, error: null },
            subscriptions: { data: subs, error: null },
            obligations: { data: obligations, error: null },
            pots: { data: pots, error: null },
        });
        const plan = planHomeReserve(empty({ obligations: obligations as any, pots }), subs, NOW, day(2026, 10, 31));
        return { engine: result.upcomingBillsReserve, plan, bills: result.upcomingBills ?? [] };
    }

    it('£400 already in the pot: £100 more is held, not £500 (both paths)', async () => {
        const { engine, plan } = await both([sub()], [obligation()], [{ id: 'rent-pot', amount_locked: 400 }]);
        expect(engine).toBeCloseTo(100, 6);
        expect(plan).toBe(100);
    });

    it('a fully funded duplicate holds nothing more', async () => {
        const { engine, plan, bills } = await both([sub()], [obligation()], [{ id: 'rent-pot', amount_locked: 500 }]);
        expect(engine).toBe(0);
        expect(plan).toBe(0);
        expect(bills).toEqual([]);
    });

    it('a weekly duplicate spends the pot over its occurrences, earliest first', async () => {
        const gymSub = sub({ id: 'gym-sub', name: 'Gym', merchant: 'Gym', amount: 100, cycle: 'weekly', billing_day: null, next_billing_date: '2026-10-21' });
        const gymOb = obligation({ id: 'gym-ob', name: 'Gym', total_amount: 100, frequency: 'weekly', next_due_date: '2026-10-21', associated_pot_id: 'gym-pot' });
        const { engine, plan, bills } = await both([gymSub], [gymOb], [{ id: 'gym-pot', amount_locked: 150 }]);
        // 21 Oct and 28 Oct: £100 + £100 − £150.
        expect(engine).toBeCloseTo(50, 6);
        expect(plan).toBe(50);
        expect(bills).toEqual([{ name: 'Gym', amount: 50, due: '2026-10-28' }]);
    });

    it('a pot shared by the duplicate and another bill is spent once', async () => {
        const council = obligation({ id: 'ct', name: 'Council tax', total_amount: 100, next_due_date: '2026-10-22', associated_pot_id: 'bills' });
        const rent = obligation({ associated_pot_id: 'bills' });
        const { engine, plan } = await both([sub()], [rent, council], [{ id: 'bills', amount_locked: 450 }]);
        // Council tax (22 Oct) takes £100, Rent (25 Oct) the remaining £350: £150 held.
        expect(engine).toBeCloseTo(150, 6);
        expect(plan).toBe(150);
    });

    it('a finite BNPL plan still reserves only its remaining installments, net of the pot', async () => {
        const bnpl = sub({
            id: 'k', name: 'Klarna', merchant: 'Klarna', amount: 50, cycle: 'weekly', billing_day: null,
            next_billing_date: '2026-10-21', is_bnpl: true, bnpl_installment_count: 3, bnpl_installments_paid: 1,
        });
        const dup = obligation({ id: 'k-ob', name: 'Klarna', total_amount: 50, frequency: 'weekly', next_due_date: '2026-10-21', associated_pot_id: 'k-pot' });
        const { engine, plan } = await both([bnpl], [dup], [{ id: 'k-pot', amount_locked: 60 }]);
        expect(engine).toBeCloseTo(40, 6);
        expect(plan).toBe(40);
    });

    it('a duplicate with no pot behaves as before: the subscription alone, in full', async () => {
        const { engine, plan } = await both([sub()], [obligation({ associated_pot_id: null })], []);
        expect(engine).toBeCloseTo(500, 6);
        expect(plan).toBe(500);
    });
});

// ─── R4 / R5 ─────────────────────────────────────────────────────────────────

describe('R4 + R5: the Monday line rests on the saved allowance, in its own currency', () => {
    const profile = { monthly_budget: 0, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-11-01', working_days_only: false };
    const week: SafeToSpendTxn[] = Array.from({ length: 7 }, (_, j) =>
        ({ amount: -10, category: 'Food', merchant: 'Shop', currency_code: 'GBP', created_at: new Date(2026, 9, 12 + j, 12) }));
    const monday = NOW;
    const sunday = new Date(2026, 9, 18, 9);
    const from = day(2026, 10, 1);
    const base = (over: Partial<SafeToSpendInputs> = {}): SafeToSpendInputs => ({
        profile, transactions: week, totalLocked: 0, homeCurrency: 'GBP', now: monday,
        walletBalance: 200, liquidCash: 200, hasLinkedCashAccount: true, ...over,
    });
    // What the dashboard recorded on Sunday morning (£210 cash, Sunday's £10 not yet spent).
    const sundayResult = deriveSafeToSpend(base({ now: sunday, walletBalance: 210, liquidCash: 210, transactions: week.slice(0, 6) }));
    const recordedGBP = sundayResult.weekly!.total;

    async function mondayLine(inputs: SafeToSpendInputs, recordedTotal: number | null) {
        const today = deriveSafeToSpend(inputs);
        const yesterday = deriveYesterday(inputs, today, monday);
        // The dashboard's own call; history from 1 Oct covers last week, so no extra read.
        return loadLastWeekResult(makeClient({}) as any, 'user-1', { inputs, today, now: monday, yesterday, windowStart: from, recordedTotal });
    }
    const signed = (r: { status: string; amount: number } | null) => (r ? (r.status === 'kept' ? r.amount : -r.amount) : null);

    const refund = { amount: 100, category: 'Refund', merchant: 'Card refund', bank_account_id: 'credit-card-1', currency_code: 'GBP', created_at: new Date(2026, 9, 19, 10) };
    const transfer = [
        { amount: -100, category: 'Transfer', merchant: 'To savings current', bank_account_id: 'current-1', currency_code: 'GBP', created_at: new Date(2026, 9, 19, 10) },
        { amount: 100, category: 'Transfer', merchant: 'From main current', bank_account_id: 'current-2', currency_code: 'GBP', created_at: new Date(2026, 9, 19, 10) },
    ];

    it('Sunday\'s saved allowance is £94.50 and Monday reads £24.50 kept', async () => {
        expect(recordedGBP).toBeCloseTo(94.5, 6);
        expect(await mondayLine(base(), recordedGBP)).toEqual({ status: 'kept', amount: expect.closeTo(24.5, 6) });
    });

    it('R4: without a saved allowance there is no line — not £10.50 over after a refund or a transfer', async () => {
        expect(await mondayLine(base(), null)).toBeNull();
        expect(await mondayLine(base({ transactions: [...week, refund] }), null)).toBeNull();
        expect(await mondayLine(base({ transactions: [...week, ...transfer] }), null)).toBeNull();
    });

    it('R4: with the saved allowance a refund, a transfer or a Monday balance edit change nothing', async () => {
        for (const inputs of [
            base({ transactions: [...week, refund] }),
            base({ transactions: [...week, ...transfer] }),
            base({ walletBalance: 400, liquidCash: 400 }),
        ]) {
            expect(signed(await mondayLine(inputs, recordedGBP))).toBeCloseTo(24.5, 6);
        }
    });

    it('R4: a purchase logged late for last week still counts', async () => {
        const late = { amount: -30, category: 'Food', merchant: 'Shop', currency_code: 'GBP', created_at: new Date(2026, 9, 17, 15) };
        const result = await mondayLine(base({ transactions: [...week, late], walletBalance: 170, liquidCash: 170 }), recordedGBP);
        expect(signed(result)).toBeCloseTo(24.5 - 30, 6);
    });

    describe('R5: currency', () => {
        const userId = 'fx-user';
        const weekStart = weekStartDayOf(sundayResult, sunday);
        // The Convert flow's data at the fixture rate 1.25: cash and every row rescaled.
        const usd = base({
            homeCurrency: 'USD', profile: { ...profile, monthly_income: 2500 }, walletBalance: 250, liquidCash: 250,
            transactions: week.map(t => ({ ...t, amount: Number(t.amount) * 1.25, currency_code: 'USD' })),
        });
        const usdYesterday = () => {
            const today = deriveSafeToSpend(usd);
            return deriveYesterday(usd, today, monday)!;
        };

        beforeEach(async () => {
            await AsyncStorage.removeItem(`stash:weekTotal:v1:${userId}`);
            await saveWeekTotals(userId, rememberWeekTotal(null, weekStart, recordedGBP, 'GBP'));
        });

        it('before: the GBP record is not read as dollars (was $7 kept)', async () => {
            const rec = await loadWeekTotals(userId);
            expect(recordedWeekTotal(rec, lastWeekStartDay(usdYesterday(), monday), 'USD')).toBeNull();
            expect(await mondayLine(usd, recordedWeekTotal(rec, weekStart, 'USD'))).toBeNull();
        });

        it('Convert converts the saved record with the transactions: $30.625, shown as $30.63', async () => {
            await convertSavedWeekTotals(userId, 'GBP', 'USD', 1.25);
            const rec = await loadWeekTotals(userId);
            const total = recordedWeekTotal(rec, lastWeekStartDay(usdYesterday(), monday), 'USD');
            expect(total).toBeCloseTo(118.125, 6);
            const result = await mondayLine(usd, total);
            expect(result?.status).toBe('kept');
            expect(result!.amount).toBeCloseTo(30.625, 6);
            expect(result!.amount.toFixed(2)).toBe('30.63');
            // And it is no longer read as pounds.
            expect(recordedWeekTotal(rec, weekStart, 'GBP')).toBeNull();
        });

        it('a relabel-only switch (Keep Original) leaves the record unread', async () => {
            const rec = await loadWeekTotals(userId);
            expect(recordedWeekTotal(rec, weekStart, 'USD')).toBeNull();
            expect(recordedWeekTotal(rec, weekStart, 'GBP')).toBeCloseTo(94.5, 6);
        });

        it('a record written before currencies were stored is never read', async () => {
            await AsyncStorage.setItem(`stash:weekTotal:v1:${userId}`, JSON.stringify({ current: { weekStartDay: weekStart, total: 94.5 } }));
            const rec = await loadWeekTotals(userId);
            expect(recordedWeekTotal(rec, weekStart, 'GBP')).toBeNull();
            expect(recordedWeekTotal(rec, weekStart, 'USD')).toBeNull();
            await convertSavedWeekTotals(userId, 'GBP', 'USD', 1.25);
            expect(recordedWeekTotal(await loadWeekTotals(userId), weekStart, 'USD')).toBeNull();
            // The next total seen that week replaces it with a tagged entry.
            const next = rememberWeekTotal(rec, weekStart, 94.5, 'GBP');
            expect(recordedWeekTotal(next, weekStart, 'GBP')).toBeCloseTo(94.5, 6);
        });

        it('the pure recap never subtracts across currencies', () => {
            const today = deriveSafeToSpend(usd);
            const yesterday = deriveYesterday(usd, today, monday);
            const rec = rememberWeekTotal(null, weekStart, recordedGBP, 'GBP');
            expect(deriveLastWeekResult(usd, today, monday, yesterday, from, recordedWeekTotal(rec, weekStart, 'USD'))).toBeNull();
        });
    });
});
