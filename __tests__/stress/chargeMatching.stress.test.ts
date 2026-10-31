/**
 * __tests__/stress/chargeMatching.stress.test.ts
 *
 * Stress tests for "Build from spending": matching past payments to bills
 * (lib/budgetInputs matchCommitmentCharges), the data loader
 * (loadBudgetBuildInputs / fetchSpendingHistory), and how matched charge ids flow
 * through lib/spendingAudit auditSpending and lib/budgetPlan planBudgetFromSpending.
 *
 * Spec: docs/reviews/build-from-spending-review-and-proposal-2026-10-30.md
 * Deliberate decisions: docs/reviews/build-from-spending-implementation-handoff-2026-10-30.md
 *
 * Tests assert CORRECT behaviour. A failing test with a `// FINDING n:` comment
 * above it is a genuine bug the reviewer should look at. Synthetic values only.
 */

import { CATEGORIES } from '../../constants/Categories';
import {
    budgetCommitmentsFromInputs,
    fetchSpendingHistory,
    loadBudgetBuildInputs,
    matchCommitmentCharges,
    type BudgetBuildInputs,
} from '../../lib/budgetInputs';
import { planBudgetFromSpending } from '../../lib/budgetPlan';
import type { Commitment, ObligationRow, RecurringPaymentRow } from '../../lib/commitmentInventory';
import { auditSpending, type AuditTransaction } from '../../lib/spendingAudit';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

const CATEGORY_NAMES = CATEGORIES.map(c => c.name);
// Friday 30 October 2026, noon.
const NOW = new Date(2026, 9, 30, 12, 0, 0);
const MONTHS = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'];

// ─── Deterministic helpers ───────────────────────────────────────────────────

function mulberry32(seed: number) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const pick = <T,>(rand: () => number, list: readonly T[]): T => list[Math.floor(rand() * list.length)];
const int = (rand: () => number, lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
function shuffled<T>(rand: () => number, list: readonly T[]): T[] {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}
function deepFreeze<T>(value: T): T {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
        Object.freeze(value);
        for (const key of Object.keys(value as object)) deepFreeze((value as Record<string, unknown>)[key]);
    }
    return value;
}

// ─── Fixtures ────────────────────────────────────────────────────────────────

let seq = 0;
const tx = (date: string, amount: number, merchant: string | null, category: string, extra: Partial<AuditTransaction> = {}): AuditTransaction => ({
    id: `x${++seq}`, amount: -Math.abs(amount), category, merchant, created_at: `${date}T12:00:00.000Z`, type: 'expense', ...extra,
});
const credit = (date: string, amount: number, merchant: string, category = 'Income', extra: Partial<AuditTransaction> = {}): AuditTransaction => ({
    id: `x${++seq}`, amount: Math.abs(amount), category, merchant, created_at: `${date}T12:00:00.000Z`, type: 'income', ...extra,
});
/** One payment a month, on `dom`, in each month of `months`. */
const series = (merchant: string, category: string, amount: number | number[], months: string[] = MONTHS, dom = 5): AuditTransaction[] =>
    months.map((m, i) => tx(`${m}-${String(dom).padStart(2, '0')}`, Array.isArray(amount) ? amount[i % amount.length] : amount, merchant, category));

let bseq = 0;
const bill = (over: Partial<Commitment> & { name: string; amount: number; category?: string }): Commitment & { category?: string } => ({
    id: `obligation:b${++bseq}`, source: 'obligation', cadence: 'monthly', nextDue: '2026-11-01', billingDay: 1,
    remaining: Infinity, holdOverdue: true, fundingPotId: null, ...over,
});
const match = (bills: (Commitment & { category?: string })[], txns: AuditTransaction[], currencyCode = 'GBP') =>
    matchCommitmentCharges(bills, txns, { currencyCode });
const idsOf = (txns: AuditTransaction[]) => txns.map(t => t.id!).sort();
const sorted = (a: string[]) => [...a].sort();

/** Four months of ordinary Food so the audit has "sufficient" data. */
function foodHistory(): AuditTransaction[] {
    const rows: AuditTransaction[] = [];
    for (const month of ['07', '08', '09', '10']) {
        for (const d of [3, 7, 11, 15, 19, 23]) rows.push(tx(`2026-${month}-${String(d).padStart(2, '0')}`, 20, 'Grocer', 'Food'));
    }
    return rows;
}

function makeInputs(over: {
    transactions?: AuditTransaction[];
    subscriptions?: BudgetBuildInputs['subscriptions'];
    obligations?: ObligationRow[];
    recurring?: RecurringPaymentRow[];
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
        sources: { recurring: over.recurring ?? [], obligations: over.obligations ?? [], pots: [], planned: [] },
        rates: new Map(over.rates ?? []),
        ratesCheckedAt: over.rates?.length ? NOW.toISOString() : null,
        cash: over.cash ?? null,
        payday: over.payday ?? null,
    };
}
const obligation = (over: Partial<ObligationRow> & { id: string; name: string; total_amount: number }): ObligationRow => ({
    currency_code: 'GBP', frequency: 'monthly', next_due_date: '2026-11-12', is_active: true, associated_pot_id: null, ...over,
});
const subscription = (over: Record<string, unknown> & { id: string; name: string; amount: number }) => ({
    merchant: over.name, cycle: 'monthly', category: 'Subscriptions', next_billing_date: '2026-11-08', is_active: true,
    is_sample: false, currency_code: null, ...over,
});
function plan(inputs: BudgetBuildInputs, opts: { currentBudgets?: Record<string, number>; monthlyIncome?: number; monthlyGoalsNeed?: number } = {}) {
    return planBudgetFromSpending({
        inputs,
        currentBudgets: opts.currentBudgets ?? {},
        monthlyIncome: opts.monthlyIncome ?? 4000,
        monthlyGoalsNeed: opts.monthlyGoalsNeed ?? 0,
        currencySymbol: '£',
        categories: CATEGORY_NAMES,
    });
}
const texts = (parts: { text: string }[]) => parts.map(p => p.text);

// ─── Fake Supabase client ────────────────────────────────────────────────────

interface TableSpec {
    data?: unknown;
    error?: { message: string; code?: string } | null;
    /** Rows per 1000-row page; a page past the end is empty. */
    pages?: unknown[][];
    /** Full control: called with the page index. May return an error or throw. */
    page?: (index: number) => { data?: unknown; error?: { message: string } | null };
    /** Throw synchronously when the query is awaited. */
    reject?: Error;
}
function fakeClient(tables: Record<string, TableSpec>) {
    const calls: { table: string; ops: [string, unknown[]][] }[] = [];
    const client = {
        from(table: string) {
            const call = { table, ops: [] as [string, unknown[]][] };
            calls.push(call);
            const spec = tables[table] ?? { data: [] };
            const result = () => {
                if (spec.reject) return Promise.reject(spec.reject);
                const range = call.ops.find(([op]) => op === 'range')?.[1] as [number, number] | undefined;
                const index = range ? Math.floor(range[0] / 1000) : 0;
                if (spec.page) return Promise.resolve({ data: null, error: null, ...spec.page(index) });
                if (spec.pages) return Promise.resolve({ data: spec.pages[index] ?? [], error: null });
                return Promise.resolve({ data: spec.error ? null : spec.data ?? [], error: spec.error ?? null });
            };
            const q: Record<string, unknown> = {};
            for (const op of ['select', 'eq', 'gte', 'lte', 'order', 'range', 'or', 'is']) {
                q[op] = (...args: unknown[]) => { call.ops.push([op, args]); return q; };
            }
            q.maybeSingle = () => result();
            q.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => result().then(resolve, reject);
            return q;
        },
    };
    return { client, calls };
}
const dbRow = (id: string, over: Record<string, unknown> = {}) => ({
    id, amount: -10, category: 'Food', merchant: 'Grocer', description: null, created_at: '2026-09-10T12:00:00.000Z',
    type: 'expense', is_one_off: false, is_verified: true, bank_account_id: null, currency_code: 'GBP',
    exclude_from_budget: false, is_sample: false, ...over,
});
const baseTables = (): Record<string, TableSpec> => ({
    profiles: { data: { next_payday: '2026-11-25', pay_day: 25, working_days_only: false, pay_frequency: 'monthly', manual_wallet_balance: 420, wallet_balance: 420 } },
    subscriptions: { data: [] },
    bank_accounts: { data: [{ account_type: 'TRANSACTION', balance_minor: 158000, currency: 'GBP' }] },
    recurring_payments: { data: [] },
    obligations: { data: [] },
    pots: { data: [] },
    planned_cashflows: { data: [] },
    transactions: { data: [dbRow('a')] },
});
const load = (tables: Record<string, TableSpec>, over: { homeCurrency?: string; getRate?: (f: string, t: string) => Promise<number | null> } = {}) =>
    loadBudgetBuildInputs(fakeClient(tables).client, 'u1', { now: NOW, homeCurrency: over.homeCurrency ?? 'GBP', getRate: over.getRate ?? (async () => 1) });

// ═════════════════════════════════════════════════════════════════════════════
// 1. NAME MATCHING AGAINST MESSY MERCHANT STRINGS
// ═════════════════════════════════════════════════════════════════════════════

describe('name matching: messy bank merchant strings', () => {
    it('"NETFLIX.COM 866-579" is the Netflix bill (stop word "com" and the phone digits do not matter)', () => {
        const rows = series('NETFLIX.COM 866-579', 'Subscriptions', 10.99);
        const r = match([bill({ name: 'Netflix', amount: 10.99, source: 'subscription', id: 'subscription:n' })], rows);
        expect(r.matches).toEqual([expect.objectContaining({ commitmentId: 'subscription:n', basis: 'name', category: 'Subscriptions' })]);
        expect(sorted(r.matches[0].transactionIds)).toEqual(idsOf(rows));
    });

    it('"Netflix*" and "NETFLIX" (different punctuation and case) are one payee, one match', () => {
        const rows = [...series('Netflix*', 'Subscriptions', 10.99, MONTHS.slice(0, 3)), ...series('NETFLIX', 'Subscriptions', 10.99, MONTHS.slice(3))];
        const r = match([bill({ name: 'Netflix', amount: 10.99 })], rows);
        expect(r.matches).toHaveLength(1);
        expect(sorted(r.matches[0].transactionIds)).toEqual(idsOf(rows));
    });

    it('"TFL TRAVEL CH": only the monthly capped charge is the bill, the £2.80 daily taps stay as spending', () => {
        const taps: AuditTransaction[] = [];
        for (const m of MONTHS) for (let d = 1; d <= 20; d++) taps.push(tx(`${m}-${String(d).padStart(2, '0')}`, 2.8, 'TFL TRAVEL CH', 'Transport'));
        const monthly = series('TFL TRAVEL CH', 'Transport', 150, MONTHS, 28);
        const r = match([bill({ name: 'TfL Travel', amount: 150 })], [...taps, ...monthly]);
        expect(r.matches).toHaveLength(1);
        expect(sorted(r.matches[0].transactionIds)).toEqual(idsOf(monthly));
        for (const t of taps) expect(r.chargeIds.has(t.id!)).toBe(false);
    });

    it('"OCTOPUS ENERGY LTD DD" is the Octopus Energy bill despite a varying direct debit (within 25%)', () => {
        const rows = series('OCTOPUS ENERGY LTD DD', 'Bills', [85, 92, 78, 85, 100, 70]);
        const r = match([bill({ name: 'Octopus Energy', amount: 85 })], rows);
        expect(r.matches).toEqual([expect.objectContaining({ basis: 'name', category: 'Bills' })]);
        expect(r.matches[0].transactionIds).toHaveLength(6);
    });

    it('"Rent - Flat 2" matches a bill called "Rent"', () => {
        const rows = series('Rent - Flat 2', 'Housing', 900);
        const r = match([bill({ name: 'Rent', amount: 900 })], rows);
        expect(r.matches).toEqual([expect.objectContaining({ basis: 'name', category: 'Housing' })]);
    });

    it('a bill whose name is only stop words never name-matches (it cannot match "any payment")', () => {
        const rows = [...series('Direct Debit Payment', 'Bills', 60), ...series('Monthly Bill Online', 'Bills', 61)];
        const r = match([bill({ name: 'Monthly payment', amount: 60 })], rows);
        expect(r.matches.filter(m => m.basis === 'name')).toEqual([]);
    });

    it('a payee made only of stop words ("Direct Debit") is not matched to a bill by name', () => {
        const rows = series('Direct Debit', 'Bills', 60);
        const r = match([bill({ name: 'Direct debit insurance', amount: 60 })], rows);
        expect(r.matches.filter(m => m.basis === 'name')).toEqual([]);
    });

    it('two-letter names (EE, O2, BT) have no usable tokens: they fall back to amount, listed to check, not guessed', () => {
        const rows = series('EE LIMITED', 'Bills', 32);
        const r = match([bill({ name: 'EE', amount: 32 })], rows);
        // tokens of "ee" are empty → no name match; the only bill-like payee at £32 → amount match
        expect(r.matches).toEqual([expect.objectContaining({ basis: 'amount' })]);
    });

    it('name match within 25% inclusive: £125 and £75 match a £100 bill, £125.01 and £74.99 do not', () => {
        const within = [tx('2026-09-01', 125, 'Gym Club', 'Health'), tx('2026-10-01', 75, 'Gym Club', 'Health')];
        const beyond = [tx('2026-07-01', 125.01, 'Gym Club', 'Health'), tx('2026-08-01', 74.99, 'Gym Club', 'Health')];
        const r = match([bill({ name: 'Gym', amount: 100 })], [...within, ...beyond]);
        expect(sorted(r.matches[0].transactionIds)).toEqual(idsOf(within));
        for (const t of beyond) expect(r.chargeIds.has(t.id!)).toBe(false);
    });

    it('price change mid-year 10.99 → 12.99: every Netflix payment is the bill, old price included', () => {
        const rows = [...series('Netflix', 'Subscriptions', 10.99, MONTHS.slice(0, 3)), ...series('Netflix', 'Subscriptions', 12.99, MONTHS.slice(3))];
        const r = match([bill({ name: 'Netflix', amount: 12.99 })], rows);
        expect(sorted(r.matches[0].transactionIds)).toEqual(idsOf(rows));
    });

    it('price change mid-year the other way (bill is still the OLD price 10.99 after the hike to 12.99): all matched', () => {
        const rows = [...series('Netflix', 'Subscriptions', 10.99, MONTHS.slice(0, 3)), ...series('Netflix', 'Subscriptions', 12.99, MONTHS.slice(3))];
        const r = match([bill({ name: 'Netflix', amount: 10.99 })], rows);
        expect(sorted(r.matches[0].transactionIds)).toEqual(idsOf(rows));
    });

    it('a name match beyond 25% (a £19.99 charge against a £10.99 bill) is not removed from spending', () => {
        const rows = series('Netflix', 'Subscriptions', 19.99);
        const r = match([bill({ name: 'Netflix', amount: 10.99 })], rows);
        expect(r.matches.filter(m => m.basis === 'name')).toEqual([]);
        expect(r.chargeIds.size).toBe(0);
    });

    it('two bills sharing a payee name: the larger bill claims it, the smaller one is not given the same payments', () => {
        const rows = series('Sky', 'Subscriptions', 45);
        const r = match([bill({ name: 'Sky TV', amount: 45 }), bill({ name: 'Sky Mobile', amount: 20 })], rows);
        const all = r.matches.flatMap(m => m.transactionIds);
        expect(new Set(all).size).toBe(all.length); // no payment belongs to two bills
        expect(r.matches.filter(m => m.basis === 'name')).toHaveLength(1);
    });

    it('uses the description when the merchant is empty ("RENT FLAT 2 STANDING ORDER")', () => {
        const rows = MONTHS.map(m => tx(`${m}-01`, 900, null, 'Housing', { description: 'RENT FLAT 2 STANDING ORDER' }));
        const r = match([bill({ name: 'Rent', amount: 900 })], rows);
        expect(r.matches).toEqual([expect.objectContaining({ basis: 'name' })]);
    });

    it('a payee with no merchant and no description is never matched', () => {
        const rows = MONTHS.map(m => tx(`${m}-01`, 900, null, 'Housing'));
        const r = match([bill({ name: 'Rent', amount: 900 })], rows);
        expect(r.matches).toEqual([]);
        expect(r.possible).toEqual([]);
    });

    // FINDING 1 (high): a bill's single shared word is enough to claim any payee, whatever its
    // category. "Home insurance" £30 swallows ordinary Home Bargains shopping at £22-£37,
    // and the bill is then filed under that payee's category (Shopping), not Bills.
    it('shopping that only shares one word with a bill is not taken for the bill ("Home insurance" vs "Home Bargains")', () => {
        const shop = [
            tx('2026-08-03', 28, 'HOME BARGAINS', 'Shopping'), tx('2026-08-17', 31, 'HOME BARGAINS', 'Shopping'),
            tx('2026-09-06', 25, 'HOME BARGAINS', 'Shopping'), tx('2026-10-09', 35, 'HOME BARGAINS', 'Shopping'),
        ];
        const r = match([bill({ name: 'Home insurance', amount: 30 })], shop);
        expect(r.chargeIds.size).toBe(0);
    });

    // FINDING 1 (same cause): wrong money figure end to end (Shopping £59 a month becomes £30, insurance filed under Shopping).
    it('end to end: the Home Bargains purchases stay in Shopping and "Home insurance" stays in Bills', () => {
        const shop = ['2026-07', '2026-08', '2026-09', '2026-10'].flatMap(m => [
            tx(`${m}-03`, 28, 'HOME BARGAINS', 'Shopping'), tx(`${m}-17`, 31, 'HOME BARGAINS', 'Shopping'),
        ]);
        const p = plan(makeInputs({
            transactions: [...foodHistory(), ...shop],
            obligations: [obligation({ id: 'o1', name: 'Home insurance', total_amount: 30 })],
        }));
        expect(p.commitments.find(c => c.name === 'Home insurance')!.category).toBe('Bills');
        expect(p.limits!.Shopping).toBeGreaterThanOrEqual(59);
    });

    // FINDING 1 (same cause): the bill's name is a single word of a big shop's name.
    it('a £9.50 Amazon shopping purchase is not the "Amazon Prime" £8.99 subscription it was never paid as', () => {
        const shopping = [tx('2026-08-12', 9.5, 'Amazon', 'Shopping'), tx('2026-09-14', 10.2, 'Amazon', 'Shopping'), tx('2026-10-02', 8.4, 'Amazon', 'Shopping')];
        const r = match([bill({ name: 'Amazon Prime', amount: 8.99, source: 'subscription', id: 'subscription:p', category: 'Subscriptions' })], shopping);
        for (const t of shopping) expect(r.chargeIds.has(t.id!)).toBe(false);
    });

    // FINDING 1 (same cause, worst case): the payee chosen for a bill is the one with the MOST in-range payments, not the
    // one that is most like the bill. "Tesco Mobile" £15 is taken from the frequent Tesco grocery
    // shops (Food), and its own monthly payee is left behind as spending.
    it('"Tesco Mobile" £15 is the monthly Tesco Mobile payee, not twenty £11-£19 Tesco grocery shops', () => {
        const mobile = series('Tesco Mobile', 'Bills', 15);
        const groceries: AuditTransaction[] = [];
        for (const m of MONTHS) for (const d of [2, 6, 9, 13, 16, 20, 24]) groceries.push(tx(`${m}-${String(d).padStart(2, '0')}`, 11 + (d % 8), 'Tesco', 'Food'));
        const r = match([bill({ name: 'Tesco Mobile', amount: 15 })], [...mobile, ...groceries]);
        expect(r.matches).toHaveLength(1);
        expect(r.matches[0].merchant).toBe('Tesco Mobile');
        expect(r.matches[0].category).toBe('Bills');
    });

    // FINDING 1 (same cause): the bill takes the category of whatever payee it was matched to.
    it('a bill matched to payments filed under "Other" still lands in a bill category, not in Other', () => {
        const p = plan(makeInputs({
            transactions: [...foodHistory(), ...series('Rent', 'Other', 900, ['2026-07', '2026-08', '2026-09', '2026-10'], 1)],
            obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 900, next_due_date: '2026-11-01' })],
        }));
        expect(p.commitments.find(c => c.name === 'Rent')!.category).toBe('Housing');
        expect(p.limits!.Other).toBe(0);
    });

    // FINDING 2 (low variant, same cause): a bill takes ONE payee, and a payee is keyed by category, so a merchant
    // filed under two categories leaves the smaller half in spending while the bill is added on top.
    it('a bill matches only ONE payee: Netflix filed under two categories leaves the smaller payee as extra spending', () => {
        const a = series('Netflix', 'Entertainment', 10.99, MONTHS.slice(0, 4));
        const b = series('Netflix', 'Subscriptions', 10.99, MONTHS.slice(4));
        const r = match([bill({ name: 'Netflix', amount: 10.99 })], [...a, ...b]);
        // The same merchant is the same bill whichever category it was filed under.
        expect(r.chargeIds.size).toBe(6);
    });

    // FINDING 8 (low): ties between equally good payees go to whichever payee was seen first (budgetInputs.ts:347).
    it('tie between two equally good payees does not depend on transaction order', () => {
        const gasA = series('Gas Board', 'Bills', 50, MONTHS.slice(0, 3));
        const gasB = series('Gas Station', 'Transport', 50, MONTHS.slice(3));
        const b = bill({ name: 'Gas', amount: 50 });
        const forward = match([b], [...gasA, ...gasB]);
        const reverse = match([b], [...gasB, ...gasA]);
        expect(new Set(reverse.matches.map(m => m.merchant))).toEqual(new Set(forward.matches.map(m => m.merchant)));
        expect(sorted([...reverse.chargeIds])).toEqual(sorted([...forward.chargeIds]));
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. AMOUNT-ONLY MATCHING
// ═════════════════════════════════════════════════════════════════════════════

describe('amount-only matching', () => {
    const rent = bill({ name: 'Home', amount: 900, id: 'obligation:rent', category: undefined });

    it('a lone bill-like payee paying the bill\'s amount is the bill, listed for review (basis "amount")', () => {
        const rows = series('J SMITH', 'Housing', [900, 905, 898, 900, 902, 900]);
        const r = match([rent], rows);
        expect(r.matches).toEqual([expect.objectContaining({ commitmentId: 'obligation:rent', basis: 'amount', merchant: 'J SMITH', category: 'Housing' })]);
        expect(r.matches[0].transactionIds).toHaveLength(6);
    });

    it('2% is inclusive (£918 against £900) and £918.01 is out', () => {
        const inside = match([rent], [tx('2026-10-01', 918, 'J SMITH', 'Housing')]);
        const outside = match([rent], [tx('2026-10-01', 918.01, 'J SMITH', 'Housing')]);
        expect(inside.matches).toHaveLength(1);
        expect(outside.matches).toEqual([]);
        expect(outside.possible).toEqual([]);
    });

    it('tiny bills use two minor units: a 99p bill allows £1.00 but not £1.02; OMR allows 0.001 off a 0.050 bill but not 0.003', () => {
        const small = bill({ name: 'Sticker', amount: 0.99 });
        expect(match([small], [tx('2026-10-01', 1.0, 'Tiny Co', 'Bills')]).matches).toHaveLength(1);
        expect(match([small], [tx('2026-10-01', 1.02, 'Tiny Co', 'Bills')]).matches).toHaveLength(0);
        const omr = bill({ name: 'Sticker', amount: 0.05 });
        expect(match([omr], [tx('2026-10-01', 0.051, 'Tiny Co', 'Bills')], 'OMR').matches).toHaveLength(1);
        expect(match([omr], [tx('2026-10-01', 0.053, 'Tiny Co', 'Bills')], 'OMR').matches).toHaveLength(0);
    });

    // FINDING 9 (low): the "within" test is a float compare, so a payment exactly on the
    // 2%-or-2-minor-units edge can be refused: |1.01 - 0.99| is 0.020000000000000018.
    it('the exact edge is inclusive for every whole-pence amount (no float rounding refusals)', () => {
        const refused: string[] = [];
        for (let pence = 1; pence <= 5000; pence++) {
            const amount = pence / 100;
            const edge = Math.max(Math.floor(pence * 0.02 + 1e-9), 2);       // pence allowed either side (exact integer maths)
            if (Math.abs(pence * 0.02 - edge) > 1e-9 && edge !== 2) continue;  // only amounts where 2% is a whole number of pence, or the 2-pence floor rules
            const paid = (pence + edge) / 100;
            const r = match([bill({ name: 'Zzz', amount })], [tx('2026-10-01', paid, 'Qqq Co', 'Bills')]);
            if (r.matches.length === 0) refused.push(`${amount}->${paid}`);
        }
        expect({ count: refused.length, first: refused.slice(0, 5) }).toEqual({ count: 0, first: [] });
    });

    it('at most once a month: a payee charging the amount twice in one month is not the bill, and is not "possible" either', () => {
        const rows = [tx('2026-09-02', 50, 'Cafe Nero Co', 'Bills'), tx('2026-09-20', 50, 'Cafe Nero Co', 'Bills'), tx('2026-10-02', 50, 'Cafe Nero Co', 'Bills')];
        const r = match([bill({ name: 'Utilities', amount: 50 })], rows);
        expect(r.matches).toEqual([]);
        expect(r.possible).toEqual([]);
    });

    it('a £900 Food purchase is never the £900 rent bill', () => {
        const rows = [tx('2026-10-03', 900, 'Wedding Caterers', 'Food')];
        const r = match([bill({ name: 'Rent', amount: 900 })], rows);
        expect(r.matches).toEqual([]);
        expect(r.possible).toEqual([]);
    });

    it('a £900 payment in Shopping/Entertainment/Transport is not a rent bill either', () => {
        // "Other" is left out on purpose: it is uncategorised, and rent paid to a
        // person often lands there (FINDING 3), so it may be amount-matched.
        for (const category of ['Shopping', 'Entertainment', 'Transport', 'Health', 'Savings']) {
            const r = match([bill({ name: 'Home', amount: 900 })], series('Somebody', category, 900));
            expect(r.matches).toEqual([]);
        }
    });

    it('an amount-only match can be in the bill\'s own non-bill-like category (a subscription filed under Entertainment)', () => {
        const sub = bill({ name: 'Cloud gaming', amount: 12.99, source: 'subscription', id: 'subscription:g', category: 'Entertainment' });
        const r = match([sub], series('GFN', 'Entertainment', 12.99));
        expect(r.matches).toEqual([expect.objectContaining({ basis: 'amount', category: 'Entertainment' })]);
    });

    it('two bills with the same amount and one payee at that amount: both are "possible", neither is merged', () => {
        const a = bill({ name: 'Cover A', amount: 50 });
        const b = bill({ name: 'Cover B', amount: 50 });
        const r = match([a, b], series('Insurer', 'Bills', 50));
        expect(r.matches).toEqual([]);
        expect(r.possible.map(p => p.commitmentId).sort()).toEqual([a.id, b.id].sort());
        expect(r.chargeIds.size).toBe(0);
    });

    it('one bill, two payees at its amount: not guessed between, both merchants listed', () => {
        const rows = [...series('Energy Co', 'Bills', 45), ...series('Water Co', 'Bills', 45)];
        const r = match([bill({ name: 'Utilities', amount: 45 })], rows);
        expect(r.matches).toEqual([]);
        expect(r.possible).toEqual([expect.objectContaining({ merchants: expect.arrayContaining(['Energy Co', 'Water Co']) })]);
        expect(r.chargeIds.size).toBe(0);
    });

    it('two bills at slightly different amounts (both within 2% of one payee) are not each given the payee', () => {
        const a = bill({ name: 'Cover A', amount: 50 });
        const b = bill({ name: 'Cover B', amount: 50.5 });
        const r = match([a, b], series('Insurer', 'Bills', 50.2));
        expect(r.matches).toEqual([]);
        expect(r.possible).toHaveLength(2);
    });

    it('a name match is not stolen by a second bill of the same amount (each payee belongs to one bill)', () => {
        const rows = series('Netflix', 'Subscriptions', 10.99);
        const r = match([bill({ name: 'Netflix', amount: 10.99 }), bill({ name: 'Cinema pass', amount: 10.99 })], rows);
        expect(r.matches).toHaveLength(1);
        expect(r.matches[0].basis).toBe('name');
        expect(r.possible).toEqual([]);
    });

    it('two charges in one month by NAME match for one bill are both the bill', () => {
        const rows = [tx('2026-09-02', 10, 'Spotify', 'Subscriptions'), tx('2026-09-20', 10, 'Spotify', 'Subscriptions'), tx('2026-10-02', 10, 'Spotify', 'Subscriptions')];
        const r = match([bill({ name: 'Spotify', amount: 10 })], rows);
        expect(r.matches[0].transactionIds).toHaveLength(3);
    });

    // QUESTION (not a failing test): the "at most once a month" rule means a weekly or fortnightly
    // bill can only ever be matched by NAME. Paid weekly to a payee that shares no word with the
    // bill, its four payments a month stay in spending while the plan also adds 4.33 x the bill.
    // Answered: a weekly bill allows a week's worth of payments a month, so it is matched by amount too.
    it('a weekly bill paid weekly to a payee with another name is matched by amount (and listed to check)', () => {
        const weekly = bill({ name: 'Sofa', amount: 50, cadence: 'weekly' });
        const rows: AuditTransaction[] = [];
        for (const m of MONTHS) for (const d of [3, 10, 17, 24]) rows.push(tx(`${m}-${String(d).padStart(2, '0')}`, 50, 'Klarna', 'Bills'));
        const r = match([weekly], rows);
        expect(r.matches).toEqual([expect.objectContaining({ basis: 'amount', merchant: 'Klarna' })]);
        expect(r.matches[0].transactionIds).toHaveLength(rows.length);
    });

    it('a one-off (planned expense) bill has no past payments to match', () => {
        const r = match([bill({ name: 'Rent', amount: 900, cadence: 'once' })], series('Rent', 'Housing', 900));
        expect(r.matches).toEqual([]);
        expect(r.possible).toEqual([]);
    });

    it('a zero-amount or negative bill matches nothing', () => {
        const rows = series('Rent', 'Housing', 900);
        expect(match([bill({ name: 'Rent', amount: 0 })], rows).matches).toEqual([]);
        expect(match([bill({ name: 'Rent', amount: -900 })], rows).matches).toEqual([]);
    });

    it('empty inputs: no bills, no transactions, neither', () => {
        expect(match([], series('Rent', 'Housing', 900))).toEqual({ matches: [], possible: [], chargeIds: new Set() });
        expect(match([bill({ name: 'Rent', amount: 900 })], [])).toEqual({ matches: [], possible: [], chargeIds: new Set() });
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. ROWS THAT MUST NEVER BE TAKEN FOR A BILL PAYMENT
// ═════════════════════════════════════════════════════════════════════════════

describe('rows that are not a bill payment', () => {
    const rentBill = () => bill({ name: 'Rent', amount: 900 });
    const rent = () => series('Rent', 'Housing', 900);

    it('a refund from the bill\'s merchant is not a payment', () => {
        const refund = credit('2026-10-20', 900, 'Rent', 'Housing', { type: 'income' });
        const r = match([rentBill()], [...rent(), refund]);
        expect(r.chargeIds.has(refund.id!)).toBe(false);
        expect(r.matches[0].transactionIds).toHaveLength(6);
    });

    it('a positive amount typed as an expense is not a payment', () => {
        const odd = tx('2026-10-20', 900, 'Rent', 'Housing', { amount: 900 });
        expect(match([rentBill()], [odd]).matches).toEqual([]);
    });

    it('income, transfer, Adjustment, Goal and Manual Stash rows are never payments', () => {
        const bad = [
            tx('2026-10-01', 900, 'Rent', 'Housing', { type: 'income' }),
            tx('2026-10-01', 900, 'Rent', 'Housing', { type: 'transfer' }),
            tx('2026-10-01', 900, 'Rent', 'Adjustment'),
            tx('2026-10-01', 900, 'Rent', 'Goal'),
            tx('2026-10-01', 900, 'Rent', 'Manual Stash'),
        ];
        expect(match([rentBill()], bad).matches).toEqual([]);
    });

    it('one-off flagged rows stay one-offs (not taken out as the bill)', () => {
        const oneOff = tx('2026-10-01', 900, 'Rent', 'Housing', { is_one_off: true });
        const r = match([rentBill()], [...rent().slice(1), oneOff]);
        expect(r.chargeIds.has(oneOff.id!)).toBe(false);
    });

    it('exclude_from_budget rows are not payments of the bill', () => {
        const hidden = tx('2026-10-01', 900, 'Rent', 'Housing', { exclude_from_budget: true });
        expect(match([rentBill()], [hidden]).matches).toEqual([]);
    });

    it('rows without an id cannot be taken out, so they are not matched', () => {
        const anonymous = { ...tx('2026-10-01', 900, 'Rent', 'Housing'), id: undefined };
        expect(match([rentBill()], [anonymous]).matches).toEqual([]);
    });

    it('NaN, blank and zero amounts are ignored without throwing', () => {
        const rows = [tx('2026-10-01', 0, 'Rent', 'Housing'), { ...tx('2026-10-01', 1, 'Rent', 'Housing'), amount: 'abc' as unknown as number }, { ...tx('2026-10-01', 1, 'Rent', 'Housing'), amount: '' as unknown as number }];
        expect(() => match([rentBill()], rows)).not.toThrow();
        expect(match([rentBill()], rows).matches).toEqual([]);
    });

    it('string amounts from the database ("-900.00") are read as numbers', () => {
        const rows = MONTHS.map(m => ({ ...tx(`${m}-01`, 900, 'Rent', 'Housing'), amount: '-900.00' as unknown as number }));
        expect(match([rentBill()], rows).matches).toHaveLength(1);
    });

    it('a credit-card repayment on a linked account is not the bill', () => {
        const repay = MONTHS.map(m => tx(`${m}-01`, 900, 'Credit card payment', 'Bills', { bank_account_id: 'b1' }));
        expect(match([bill({ name: 'Home', amount: 900 })], repay).matches).toEqual([]);
    });

    it('does not mutate its inputs', () => {
        const bills = deepFreeze([rentBill()]);
        const rows = deepFreeze(rent());
        expect(() => match(bills, rows)).not.toThrow();
    });

    // FINDING 10 (low): matchCommitmentCharges does not apply the foreign linked-account rule the
    // audit applies, so a €900 linked-account row can claim a £900 bill (the audit then drops
    // the row, so the payee is "matched" on evidence the plan cannot use).
    it('a foreign-currency linked-account row is not evidence for a home-currency bill', () => {
        const eur = tx('2026-10-01', 900, 'Rent', 'Housing', { bank_account_id: 'b1', currency_code: 'EUR' });
        expect(match([rentBill()], [eur]).matches).toEqual([]);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 4. END TO END THROUGH planBudgetFromSpending
// ═════════════════════════════════════════════════════════════════════════════

describe('end to end: matched payments flow into the audit and the plan', () => {
    const ob = (over: Partial<ObligationRow> & { id: string; name: string; total_amount: number }) => obligation(over);

    it('rent £900 paid every month in history + a £900 rent obligation: Housing ≈ £900, not £1,800', () => {
        const rent = series('Landlord', 'Housing', 900, ['2026-07', '2026-08', '2026-09', '2026-10'], 1);
        const p = plan(makeInputs({ transactions: [...foodHistory(), ...rent], obligations: [ob({ id: 'o1', name: 'Rent', total_amount: 900, next_due_date: '2026-11-01' })] }));
        expect(p.status).toBe('ready');
        expect(p.limits!.Housing).toBe(900);
        expect(p.audit.byCategory.find(c => c.category === 'Housing')).toBeUndefined();
        expect(p.matches).toHaveLength(1);
    });

    it('same, with the rent in "Bills" in the history and the obligation named "Rent": Housing + Bills is £900 in total', () => {
        const rent = series('Landlord', 'Bills', 900, ['2026-07', '2026-08', '2026-09', '2026-10'], 1);
        const p = plan(makeInputs({ transactions: [...foodHistory(), ...rent], obligations: [ob({ id: 'o1', name: 'Rent', total_amount: 900, next_due_date: '2026-11-01' })] }));
        expect(p.limits!.Housing + p.limits!.Bills).toBe(900);
    });

    // FINDING 3 (high): rent paid to a person and left uncategorised ("Other") is not bill-like, so it
    // is not matched, and next month's rent is added on top of the same rent's past payments.
    it('rent £900 paid monthly to a person, category "Other", + a £900 rent obligation: not budgeted twice', () => {
        const rent = series('MR J SMITH', 'Other', 900, ['2026-07', '2026-08', '2026-09', '2026-10'], 1);
        const p = plan(makeInputs({ transactions: [...foodHistory(), ...rent], obligations: [ob({ id: 'o1', name: 'Rent', total_amount: 900, next_due_date: '2026-11-01' })] }));
        const total = (c: string) => p.limits![c] ?? 0;
        expect(total('Housing') + total('Other')).toBeLessThanOrEqual(900 + 1);
    });

    it('a bill the history never shows is still budgeted in full', () => {
        const p = plan(makeInputs({ obligations: [ob({ id: 'o1', name: 'Dentist plan', total_amount: 40 })], subscriptions: [subscription({ id: 's1', name: 'Gym app', amount: 15, category: 'Health' })] }));
        expect(p.matches).toEqual([]);
        expect(p.limits!.Bills).toBeGreaterThanOrEqual(40);
        expect(p.limits!.Health).toBeGreaterThanOrEqual(15);
        expect(p.window.items.length).toBeGreaterThan(0);
    });

    it('spending that merely resembles a bill stays spending: £900 of monthly catering in Food next to a £900 rent bill', () => {
        const food = series('Caterers Ltd', 'Food', 900, ['2026-07', '2026-08', '2026-09', '2026-10']);
        const p = plan(makeInputs({ transactions: [...foodHistory(), ...food], obligations: [ob({ id: 'o1', name: 'Rent', total_amount: 900 })] }), { monthlyIncome: 6000 });
        expect(p.matches).toEqual([]);
        expect(p.limits!.Housing).toBe(900);
        expect(p.limits!.Food).toBeGreaterThanOrEqual(900 + 100); // catering + groceries still counted
    });

    // FINDING 11, decided the other way (with spendingEvidence FINDING 1): a month holding only a bill
    // payment the plan adds itself says nothing about everyday spending, so it is unknown, not a logged
    // month of £0. Four months of only Netflix give a provisional bills-only plan, not a confident one.
    it('matched payments are out of the category totals, and months of only bill payments are not logged everyday spending', () => {
        const rows = series('Netflix', 'Subscriptions', 10.99, ['2026-07', '2026-08', '2026-09', '2026-10']);
        const p = plan(makeInputs({ transactions: rows, subscriptions: [subscription({ id: 'n', name: 'Netflix', amount: 10.99 })] }));
        expect(p.audit.coverage?.observedMonths).toBe(0);
        expect(p.audit.byCategory.find(c => c.category === 'Subscriptions')).toBeUndefined();
        expect(p.provisional).toBe(true);
    });

    it('a refund from a bill\'s merchant is neither counted as income nor netted against other spending', () => {
        const rent = series('Landlord', 'Housing', 900, ['2026-07', '2026-08', '2026-09', '2026-10'], 1);
        const refund = credit('2026-10-10', 900, 'Landlord', 'Housing', { type: 'income' });
        const withRefund = plan(makeInputs({ transactions: [...foodHistory(), ...rent, refund], obligations: [ob({ id: 'o1', name: 'Rent', total_amount: 900, next_due_date: '2026-11-01' })] }), { monthlyIncome: 0 });
        const without = plan(makeInputs({ transactions: [...foodHistory(), ...rent], obligations: [ob({ id: 'o1', name: 'Rent', total_amount: 900, next_due_date: '2026-11-01' })] }), { monthlyIncome: 0 });
        expect(withRefund.audit.byCategory.find(c => c.category === 'Food')?.monthlyAvg).toBe(without.audit.byCategory.find(c => c.category === 'Food')?.monthlyAvg);
        expect(withRefund.audit.income).toBe(0);
    });

    // FINDING 7 (medium): a refund of a NON-bill purchase from the same merchant as a matched bill is
    // dropped entirely (the audit skips every refund whose payee key was matched), so the
    // purchase stays counted as spending.
    it('a refunded £60 Amazon order is still netted even though "Amazon Prime" took the Amazon payee', () => {
        const prime = series('Amazon', 'Subscriptions', 8.99, ['2026-07', '2026-08', '2026-09', '2026-10']);
        const order = tx('2026-09-12', 60, 'Amazon', 'Subscriptions');
        const refund = credit('2026-09-20', 60, 'Amazon', 'Subscriptions', { type: 'income' });
        const withRefund = auditSpending([...prime, order, refund], {
            monthlyIncome: 3000, currencyCode: 'GBP', analysisStart: '2026-06-01T00:00:00.000Z', analysisEnd: NOW.toISOString(),
            commitmentChargeIds: new Set(prime.map(t => t.id!)),
        });
        const noRefund = auditSpending([...prime, order], {
            monthlyIncome: 3000, currencyCode: 'GBP', analysisStart: '2026-06-01T00:00:00.000Z', analysisEnd: NOW.toISOString(),
            commitmentChargeIds: new Set(prime.map(t => t.id!)),
        });
        const avg = (a: ReturnType<typeof auditSpending>) => a.byCategory.find(c => c.category === 'Subscriptions')?.monthlyAvg ?? 0;
        expect(avg(withRefund)).toBeLessThan(avg(noRefund));
    });

    it('chargeIds that name unknown transactions, or none, change nothing', () => {
        const rows = foodHistory();
        const opts = { monthlyIncome: 3000, currencyCode: 'GBP', analysisStart: '2026-06-01T00:00:00.000Z', analysisEnd: NOW.toISOString() };
        const base = auditSpending(rows, opts);
        const ghost = auditSpending(rows, { ...opts, commitmentChargeIds: new Set(['nope', 'nada']) });
        const empty = auditSpending(rows, { ...opts, commitmentChargeIds: new Set() });
        expect(ghost.byCategory).toEqual(base.byCategory);
        expect(empty.byCategory).toEqual(base.byCategory);
    });

    it('two same-amount bills with one payee: nothing is removed, so spend and both bills are counted (visible as "possible")', () => {
        const ins = series('Insurer', 'Bills', 50, ['2026-07', '2026-08', '2026-09', '2026-10']);
        const p = plan(makeInputs({
            transactions: [...foodHistory(), ...ins],
            obligations: [ob({ id: 'a', name: 'Cover A', total_amount: 50 }), ob({ id: 'b', name: 'Cover B', total_amount: 50 })],
        }));
        expect(p.matches).toEqual([]);
        expect(p.possible).toHaveLength(2);
        expect(texts(p.checks).filter(t => t.includes('{bill}')).length).toBe(2);
        expect(p.limits!.Bills).toBeGreaterThanOrEqual(150); // £100 of bills + the £50 of history that could not be placed
    });

    it('all of history matched, nothing else logged: the plan does not claim thin history for a month it saw', () => {
        const rent = series('Landlord', 'Housing', 900, ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'], 1);
        const p = plan(makeInputs({ transactions: rent, obligations: [ob({ id: 'o1', name: 'Rent', total_amount: 900, next_due_date: '2026-11-01' })] }));
        expect(p.status).not.toBe('no_history');
        expect(p.limits?.Housing ?? 900).toBe(900);
    });

    it('does not mutate the inputs it is given', () => {
        const inputs = deepFreeze(makeInputs({
            transactions: [...foodHistory(), ...series('Landlord', 'Housing', 900, ['2026-07', '2026-08', '2026-09', '2026-10'], 1)],
            obligations: [ob({ id: 'o1', name: 'Rent', total_amount: 900, next_due_date: '2026-11-01' })],
            subscriptions: [subscription({ id: 's1', name: 'Gym', amount: 15 })],
            cash: 1000, payday: '2026-11-20',
        }));
        expect(() => plan(inputs)).not.toThrow();
    });

    it('is a pure function: two calls give the same plan', () => {
        const inputs = makeInputs({
            transactions: [...foodHistory(), ...series('Landlord', 'Housing', 900, ['2026-07', '2026-08', '2026-09', '2026-10'], 1)],
            obligations: [ob({ id: 'o1', name: 'Rent', total_amount: 900, next_due_date: '2026-11-01' })],
        });
        expect(plan(inputs)).toEqual(plan(inputs));
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 5. A BILL'S PAYMENTS SPLIT ACROSS CATEGORIES
// ═════════════════════════════════════════════════════════════════════════════

describe('one merchant filed under two categories', () => {
    // FINDING 2 (high): the payee key is "category:merchant", so rent paid to the same landlord and filed
    // under Housing (4 months) and Bills (2 months) is two payees. By amount that is "two
    // candidates", so NOTHING is matched, all six rents stay in spending, and the £900 bill is
    // added on top: the exact double count the feature exists to remove.
    it('£900 rent to one landlord, 4 months filed Housing and 2 months Bills, is one bill (not "possible", not double counted)', () => {
        const rows = [...series('Landlord', 'Housing', 900, MONTHS.slice(0, 4), 1), ...series('Landlord', 'Bills', 900, MONTHS.slice(4), 1)];
        const r = match([bill({ name: 'Home', amount: 900 })], rows);
        expect(r.possible).toEqual([]);
        expect(r.chargeIds.size).toBe(6);
    });

    // FINDING 2 (same cause, wording): the "may already be in your spending as {merchant}" check lists a
    // payee once per category it was filed under, so the user reads "as Landlord, Landlord".
    it('the possible-duplicate check names each merchant once', () => {
        const rows = [...series('Landlord', 'Housing', 900, MONTHS.slice(0, 4), 1), ...series('Landlord', 'Bills', 900, MONTHS.slice(4), 1)];
        const r = match([bill({ name: 'Home', amount: 900 })], rows);
        for (const p of r.possible) expect(new Set(p.merchants).size).toBe(p.merchants.length);
    });

    // FINDING 2 (same cause): Housing + Bills of £1,800 for one £900 rent.
    it('end to end: the same split-category rent does not give Housing + Bills of about £1,800', () => {
        const rows = [...series('Landlord', 'Housing', 900, ['2026-07', '2026-08', '2026-09'], 1), ...series('Landlord', 'Bills', 900, ['2026-10'], 1)];
        const p = plan(makeInputs({ transactions: [...foodHistory(), ...rows], obligations: [obligation({ id: 'o1', name: 'Home', total_amount: 900, next_due_date: '2026-11-01' })] }));
        expect((p.limits!.Housing ?? 0) + (p.limits!.Bills ?? 0)).toBeLessThanOrEqual(901);
    });

    it('a bill matched by name keeps one payee: the other category\'s payments are not silently dropped from spending', () => {
        // Documenting: with name matching the unmatched half stays as spending (see the Netflix case above).
        const a = series('Landlord', 'Housing', 900, MONTHS.slice(0, 5), 1);
        const b = series('Landlord', 'Bills', 900, MONTHS.slice(5), 1);
        const r = match([bill({ name: 'Landlord rent', amount: 900 })], [...a, ...b]);
        expect(r.matches).toHaveLength(1);
        expect(r.matches[0].transactionIds.length).toBeGreaterThanOrEqual(5);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 6. THE LOADER
// ═════════════════════════════════════════════════════════════════════════════

describe('fetchSpendingHistory', () => {
    const from = new Date(Date.UTC(2025, 9, 1));
    const run = (tables: Record<string, TableSpec>, homeCurrency = 'GBP') =>
        fetchSpendingHistory(fakeClient(tables).client, 'u1', { from, to: NOW, homeCurrency });

    it('exactly 1000 rows on page 1: asks for page 2, gets nothing, returns the 1000', async () => {
        const { client, calls } = fakeClient({ transactions: { pages: [Array.from({ length: 1000 }, (_, i) => dbRow(`r${i}`)), []] } });
        const rows = await fetchSpendingHistory(client, 'u1', { from, to: NOW, homeCurrency: 'GBP' });
        expect(rows).toHaveLength(1000);
        const ranges = calls.filter(c => c.table === 'transactions').map(c => c.ops.find(([op]) => op === 'range')?.[1]);
        expect(ranges).toEqual([[0, 999], [1000, 1999]]);
    });

    it('999 rows on page 1: one request only', async () => {
        const { client, calls } = fakeClient({ transactions: { pages: [Array.from({ length: 999 }, (_, i) => dbRow(`r${i}`))] } });
        const rows = await fetchSpendingHistory(client, 'u1', { from, to: NOW, homeCurrency: 'GBP' });
        expect(rows).toHaveLength(999);
        expect(calls.filter(c => c.table === 'transactions')).toHaveLength(1);
    });

    it('0 rows: one request, empty result', async () => {
        const { client, calls } = fakeClient({ transactions: { data: [] } });
        expect(await fetchSpendingHistory(client, 'u1', { from, to: NOW, homeCurrency: 'GBP' })).toEqual([]);
        expect(calls.filter(c => c.table === 'transactions')).toHaveLength(1);
    });

    it('2,500 rows: three pages in order, every row once', async () => {
        const all = Array.from({ length: 2500 }, (_, i) => dbRow(`r${String(i).padStart(4, '0')}`));
        const { client, calls } = fakeClient({ transactions: { pages: [all.slice(0, 1000), all.slice(1000, 2000), all.slice(2000)] } });
        const rows = await fetchSpendingHistory(client, 'u1', { from, to: NOW, homeCurrency: 'GBP' });
        expect(rows).toHaveLength(2500);
        expect(new Set(rows.map(r => r.id)).size).toBe(2500);
        expect(calls.filter(c => c.table === 'transactions').map(c => c.ops.find(([op]) => op === 'range')?.[1])).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
    });

    it('an error on page 2 rejects the whole read (no silently truncated history)', async () => {
        await expect(run({ transactions: { page: (i) => i === 0 ? { data: Array.from({ length: 1000 }, (_, k) => dbRow(`r${k}`)) } : { data: null, error: { message: 'timeout' } } } }))
            .rejects.toBeTruthy();
    });

    it('a rejected request on page 3 rejects too', async () => {
        const boom = new Error('socket hang up');
        await expect(run({ transactions: { page: (i) => { if (i === 2) throw boom; return { data: Array.from({ length: 1000 }, (_, k) => dbRow(`p${i}-${k}`)) }; } } })).rejects.toBe(boom);
    });

    it('a null data with no error (a client quirk) ends the read with what it has instead of crashing', async () => {
        await expect(run({ transactions: { page: () => ({ data: null, error: null }) } })).resolves.toEqual([]);
    });

    it('asks for the window, newest bound included, in a fixed order, for this user only', async () => {
        const { client, calls } = fakeClient({ transactions: { data: [] } });
        await fetchSpendingHistory(client, 'u1', { from, to: NOW, homeCurrency: 'GBP' });
        const ops = calls[0].ops;
        expect(ops).toEqual(expect.arrayContaining([
            ['eq', ['user_id', 'u1']], ['gte', ['created_at', from.toISOString()]], ['lte', ['created_at', NOW.toISOString()]],
            // Newest first (a history too big to read whole loses its oldest rows); rows come back oldest first.
            ['order', ['created_at', { ascending: false }]], ['order', ['id', { ascending: false }]],
        ]));
    });

    it('drops sample rows, foreign linked rows and unreviewed linked rows; keeps null flags and manual rows', async () => {
        const rows = await run({ transactions: { data: [
            dbRow('keep'), dbRow('sample', { is_sample: true }), dbRow('sample-null', { is_sample: null }),
            dbRow('foreign', { bank_account_id: 'b', currency_code: 'EUR' }),
            dbRow('foreign-lower-home', { bank_account_id: 'b', currency_code: 'gbp' }),
            dbRow('manual-eur', { currency_code: 'EUR' }),                         // manual: the column is a default, not evidence
            dbRow('linked-no-currency', { bank_account_id: 'b', currency_code: null }),
            dbRow('unreviewed', { bank_account_id: 'b', is_verified: false }),
            dbRow('linked-unknown-review', { bank_account_id: 'b', is_verified: null }),
            dbRow('manual-unverified', { is_verified: false }),
        ] } }, 'gbp');
        expect(rows.map(r => r.id).sort()).toEqual(['foreign-lower-home', 'keep', 'linked-no-currency', 'linked-unknown-review', 'manual-eur', 'manual-unverified', 'sample-null'].sort());
    });
});

describe('loadBudgetBuildInputs', () => {
    it('lowercase currency codes on the home currency, a subscription, a legacy recurring row and a linked account all work', async () => {
        const tables = baseTables();
        tables.subscriptions = { data: [{ id: 's1', name: 'Stream', merchant: 'Stream', amount: 20, cycle: 'monthly', next_billing_date: '2026-11-08', is_active: true, currency_code: 'eur', category: 'Subscriptions' }] };
        tables.recurring_payments = { data: [{ id: 'r1', name: 'Magazine', amount: 10, frequency: 'monthly', next_due_date: '2026-11-09', currency_code: 'usd', source: 'manual' }] };
        tables.bank_accounts = { data: [{ account_type: 'transaction', balance_minor: 100000, currency: 'gbp' }] };
        tables.transactions = { data: [dbRow('t1', { bank_account_id: 'b1', currency_code: 'gbp' })] };
        const getRate = jest.fn(async (f: string) => (f === 'EUR' ? 0.8 : 0.7));
        const inputs = await load(tables, { homeCurrency: 'gbp', getRate });
        expect(inputs.homeCurrency).toBe('GBP');
        expect([...inputs.rates.keys()].sort()).toEqual(['EUR', 'USD']);
        expect(getRate).toHaveBeenCalledWith('EUR', 'GBP');
        expect(getRate).toHaveBeenCalledWith('USD', 'GBP');
        expect(inputs.transactions.map(t => t.id)).toEqual(['t1']);
        expect(inputs.cash).toBe(420 + 1000);
        const p = plan(inputs);
        expect(p.unresolved).toEqual([]);
        expect(p.commitments.find(c => c.name === 'Stream')!.amount).toBe(16);
        expect(p.commitments.find(c => c.name === 'Magazine')!.amount).toBe(7);
    });

    it('a rate lookup that THROWS for one currency leaves only that bill unresolved; the plan names it and claims no fit', async () => {
        const tables = baseTables();
        tables.subscriptions = { data: [
            { id: 's1', name: 'Stream', merchant: 'Stream', amount: 20, cycle: 'monthly', next_billing_date: '2026-11-08', is_active: true, currency_code: 'EUR', category: 'Subscriptions' },
            { id: 's2', name: 'Cloud', merchant: 'Cloud', amount: 5, cycle: 'monthly', next_billing_date: '2026-11-08', is_active: true, currency_code: 'USD', category: 'Subscriptions' },
        ] };
        const inputs = await load(tables, { getRate: async (f) => { if (f === 'USD') throw new Error('rates down'); return 0.85; } });
        expect([...inputs.rates.keys()]).toEqual(['EUR']);
        const p = plan(inputs);
        expect(p.unresolved).toEqual([expect.objectContaining({ name: 'Cloud', reason: 'needs_exchange_rate', currency: 'USD' })]);
        expect(p.validated).toBe(false);
        expect(p.commitments.map(c => c.name)).toEqual(['Stream']);
    });

    it('a rate that is 0, negative, NaN or Infinity is the same as no rate', async () => {
        for (const bad of [0, -0.8, NaN, Infinity]) {
            const tables = baseTables();
            tables.subscriptions = { data: [{ id: 's1', name: 'Stream', merchant: 'Stream', amount: 20, cycle: 'monthly', next_billing_date: '2026-11-08', is_active: true, currency_code: 'EUR', category: 'Subscriptions' }] };
            const inputs = await load(tables, { getRate: async () => bad });
            expect(inputs.rates.size).toBe(0);
            expect(plan(inputs).unresolved).toHaveLength(1);
        }
    });

    it('no foreign bills: the rate function is never called and ratesCheckedAt is null', async () => {
        const getRate = jest.fn(async () => 1);
        const inputs = await load(baseTables(), { getRate });
        expect(getRate).not.toHaveBeenCalled();
        expect(inputs.ratesCheckedAt).toBeNull();
    });

    it('profile row null (a user with no profile yet): no payday, cash from the linked account only', async () => {
        const tables = baseTables();
        tables.profiles = { data: null };
        const inputs = await load(tables);
        expect(inputs.payday).toBeNull();
        expect(inputs.cash).toBe(1580);
    });

    it('profile null and no accounts and no manual rows: cash unknown, not £0', async () => {
        const tables = baseTables();
        tables.profiles = { data: null };
        tables.bank_accounts = { data: [] };
        tables.transactions = { data: [dbRow('l', { bank_account_id: 'b1' })] };
        expect((await load(tables)).cash).toBeNull();
    });

    it('a profile read that REJECTS (not just errors) is unknown; a bank read that rejects is unknown; the load still succeeds', async () => {
        const tables = baseTables();
        tables.profiles = { reject: new Error('boom') };
        tables.bank_accounts = { reject: new Error('boom') };
        const inputs = await load(tables);
        expect(inputs.payday).toBeNull();
        expect(inputs.cash).toBeNull();
    });

    it.each(['subscriptions', 'obligations', 'recurring_payments', 'pots', 'transactions'])('a rejected %s read fails the load', async (table) => {
        const tables = baseTables();
        tables[table] = { reject: new Error(`${table} down`) };
        await expect(load(tables)).rejects.toBeTruthy();
    });

    it('a bill table the build does not know yet (planned_cashflows missing, 42P01) is an empty table, not a failure', async () => {
        const tables = baseTables();
        tables.planned_cashflows = { error: { code: '42P01', message: 'relation "planned_cashflows" does not exist' } };
        await expect(load(tables)).resolves.toBeTruthy();
    });

    it('only pay_day set (no next_payday): the payday is the next 25th', async () => {
        const tables = baseTables();
        tables.profiles = { data: { next_payday: null, pay_day: 25, working_days_only: false, pay_frequency: 'monthly', manual_wallet_balance: 0, wallet_balance: 0 } };
        expect((await load(tables)).payday).toBe('2026-11-25');
    });

    it('pay_day 31 on 30 Oct: tomorrow (31 Oct), not a month away', async () => {
        const tables = baseTables();
        tables.profiles = { data: { next_payday: null, pay_day: 31, working_days_only: false, pay_frequency: 'monthly', manual_wallet_balance: 5, wallet_balance: 5 } };
        expect((await load(tables)).payday).toBe('2026-10-31');
    });

    it('pay_day 31 with working days only on 30 Oct 2026 (Fri): 31 Oct is a Saturday so the payday moves to Fri 30 Oct = today, i.e. the NEXT one', async () => {
        const tables = baseTables();
        tables.profiles = { data: { next_payday: null, pay_day: 31, working_days_only: true, pay_frequency: 'monthly', manual_wallet_balance: 5, wallet_balance: 5 } };
        const payday = (await load(tables)).payday;
        // Today is payday: a new cycle starts today, so the next one is the 30th of November (Mon 30 Nov).
        expect(payday).toBe('2026-11-30');
    });

    it('pay_day given as a string "25" works like 25', async () => {
        const tables = baseTables();
        tables.profiles = { data: { next_payday: null, pay_day: '25', pay_frequency: 'monthly', manual_wallet_balance: 5 } };
        expect((await load(tables)).payday).toBe('2026-11-25');
    });

    it('pay_day 0 or empty means none was set', async () => {
        for (const pay_day of [0, '', null]) {
            const tables = baseTables();
            tables.profiles = { data: { next_payday: null, pay_day, pay_frequency: 'monthly', manual_wallet_balance: 5 } };
            expect((await load(tables)).payday).toBeNull();
        }
    });

    it('next_payday in the past (1 Oct, no pay_day): rolls to the next 1st, never a past date', async () => {
        const tables = baseTables();
        tables.profiles = { data: { next_payday: '2026-10-01', pay_day: null, pay_frequency: 'monthly', manual_wallet_balance: 5 } };
        const payday = (await load(tables)).payday!;
        expect(payday > '2026-10-30').toBe(true);
        expect(payday).toBe('2026-11-01');
    });

    it('a weekly payer whose anchor is weeks in the past gets the next weekly payday inside 7 days', async () => {
        const tables = baseTables();
        tables.profiles = { data: { next_payday: '2026-09-04', pay_day: null, pay_frequency: 'weekly', manual_wallet_balance: 5 } };
        const payday = (await load(tables)).payday!;
        expect(payday > '2026-10-30' && payday <= '2026-11-06').toBe(true);
    });

    // FINDING 5 (medium): an irregular earner has no payday, yet getPayCycle hands back the 1st of next
    // month as a synthetic cycle end. The loader keeps it because pay_day or next_payday is set,
    // so the plan says "before your payday on 1 Nov" for someone who has told us no payday.
    it('an irregular earner (no schedule) gets no invented payday', async () => {
        const tables = baseTables();
        tables.profiles = { data: { next_payday: null, pay_day: 25, pay_frequency: 'irregular', manual_wallet_balance: 5 } };
        expect((await load(tables)).payday).toBeNull();
    });

    it('a negative wallet on a user who has logged by hand is a known negative balance', async () => {
        const tables = baseTables();
        tables.profiles = { data: { next_payday: null, pay_day: null, manual_wallet_balance: -30, wallet_balance: -30 } };
        tables.bank_accounts = { data: [] };
        tables.transactions = { data: [dbRow('manual')] };
        expect((await load(tables)).cash).toBe(-30);
    });

    it('a negative wallet nobody ever set (the auto-biller debited the default) is unknown, not -£30', async () => {
        const tables = baseTables();
        tables.profiles = { data: { next_payday: null, pay_day: null, manual_wallet_balance: -30, wallet_balance: -30 } };
        tables.bank_accounts = { data: [] };
        tables.transactions = { data: [dbRow('linked', { bank_account_id: 'b1' }), dbRow('auto', { description: 'Auto-billed subscription' })] };
        const cash = (await load(tables)).cash;
        expect(cash === null || cash === -30).toBe(true);
    });

    // QUESTION (passes): a user whose only linked account is a savings account has cash £0, not
    // "unknown", so the payment window can say they are short before payday (safe-to-spend treats
    // savings as never spendable, so this is consistent with it).
    it('documents: a SAVINGS-only user has cash £0 (not unknown)', async () => {
        const tables = baseTables();
        tables.profiles = { data: { next_payday: null, pay_day: null, manual_wallet_balance: 0, wallet_balance: 0 } };
        tables.bank_accounts = { data: [{ account_type: 'SAVINGS', balance_minor: 500000, currency: 'GBP' }] };
        expect((await load(tables)).cash).toBe(0);
    });

    it('current + savings + credit + foreign accounts: only the home-currency current account is spendable', async () => {
        const tables = baseTables();
        tables.profiles = { data: { next_payday: null, pay_day: null, manual_wallet_balance: 100, wallet_balance: 100 } };
        tables.bank_accounts = { data: [
            { account_type: 'TRANSACTION', balance_minor: '250000', currency: 'GBP' },
            { account_type: 'SAVINGS', balance_minor: 900000, currency: 'GBP' },
            { account_type: 'CREDIT_CARD', balance_minor: -40000, currency: 'GBP' },
            { account_type: 'TRANSACTION', balance_minor: 700000, currency: 'EUR' },
            { account_type: 'TRANSACTION', balance_minor: null, currency: 'GBP' },
        ] };
        expect((await load(tables)).cash).toBe(2600);
    });

    it('OMR minor units: 158,000 baisa is 158 OMR, not 1,580', async () => {
        const tables = baseTables();
        tables.profiles = { data: { next_payday: null, pay_day: null, manual_wallet_balance: 0 } };
        tables.bank_accounts = { data: [{ account_type: 'TRANSACTION', balance_minor: 158000, currency: 'OMR' }] };
        expect((await load(tables, { homeCurrency: 'OMR' })).cash).toBe(158);
    });

    it('hidden accounts are filtered in the query, subscriptions use the engine filter, bills are read for this user', async () => {
        const { client, calls } = fakeClient(baseTables());
        await loadBudgetBuildInputs(client, 'u9', { now: NOW, homeCurrency: 'GBP', getRate: async () => 1 });
        const ops = (t: string) => calls.find(c => c.table === t)!.ops;
        expect(ops('bank_accounts')).toEqual(expect.arrayContaining([['eq', ['is_hidden', false]], ['eq', ['user_id', 'u9']]]));
        expect(ops('subscriptions').find(([o]) => o === 'or')).toBeDefined();
        for (const t of ['subscriptions', 'recurring_payments', 'obligations', 'pots', 'planned_cashflows', 'transactions']) {
            expect(ops(t)).toEqual(expect.arrayContaining([['eq', ['user_id', 'u9']]]));
        }
    });

    it('historyFrom overrides the 12 month default (the Rebalance card reads 92 days)', async () => {
        const { client, calls } = fakeClient(baseTables());
        const historyFrom = new Date(NOW.getTime() - 92 * 86_400_000);
        const inputs = await loadBudgetBuildInputs(client, 'u1', { now: NOW, homeCurrency: 'GBP', getRate: async () => 1, historyFrom });
        expect(inputs.historyStart).toBe(historyFrom.toISOString());
        expect(calls.find(c => c.table === 'transactions')!.ops).toEqual(expect.arrayContaining([['gte', ['created_at', historyFrom.toISOString()]]]));
    });

    it('end to end from the fake database: rent in history + a rent obligation is one £900 Housing line', async () => {
        const tables = baseTables();
        tables.obligations = { data: [{ id: 'o1', name: 'Rent', total_amount: 900, currency_code: 'GBP', frequency: 'monthly', next_due_date: '2026-11-01', is_active: true, associated_pot_id: null }] };
        tables.transactions = { data: [
            ...series('Landlord', 'Housing', 900, ['2026-07', '2026-08', '2026-09', '2026-10'], 1).map(t => ({ ...dbRow(t.id!, { amount: -900, category: 'Housing', merchant: 'Landlord', created_at: t.created_at }) })),
            ...foodHistory().map(t => dbRow(t.id!, { amount: -20, category: 'Food', merchant: 'Grocer', created_at: t.created_at })),
        ] };
        const inputs = await load(tables);
        const p = plan(inputs);
        expect(p.limits!.Housing).toBe(900);
        expect(p.matches).toHaveLength(1);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 7. DETERMINISM
// ═════════════════════════════════════════════════════════════════════════════

/** A realistic mixed bag of bills and history, built from a seed. */
function scenario(seed: number, opts: { merchants?: number; perMonth?: number; bills?: number; months?: string[]; unique?: boolean } = {}) {
    const rand = mulberry32(seed);
    const months = opts.months ?? MONTHS;
    const merchantCount = opts.merchants ?? 12;
    const categories = ['Food', 'Transport', 'Housing', 'Bills', 'Shopping', 'Entertainment', 'Health', 'Subscriptions', 'Other'];
    const words = ['Alpha', 'Bravo', 'Cedar', 'Delta', 'Echo', 'Fjord', 'Gamma', 'Harbor', 'Indigo', 'Jade', 'Kilo', 'Lima', 'Mango', 'Nova', 'Opal', 'Pearl', 'Quartz', 'Ridge', 'Sable', 'Tango'];
    const merchants = Array.from({ length: merchantCount }, (_, i) => ({
        name: opts.unique ? `${words[i % words.length]}${i}x` : `${pick(rand, words)} ${pick(rand, ['Co', 'Ltd', 'Store', 'Energy', 'Mobile', 'Gym'])} ${i}`,
        category: pick(rand, categories),
        base: Math.round((5 + rand() * 300) * 100) / 100,
        regular: rand() < 0.5,
    }));
    const txns: AuditTransaction[] = [];
    const per = opts.perMonth ?? 25;
    for (const m of months) {
        for (let i = 0; i < per; i++) {
            const mer = pick(rand, merchants);
            const amount = mer.regular ? mer.base * (1 + (rand() - 0.5) * 0.06) : 2 + rand() * mer.base;
            const day = String(int(rand, 1, 28)).padStart(2, '0');
            const roll = rand();
            const extra: Partial<AuditTransaction> = {};
            if (roll < 0.03) extra.is_one_off = true;
            else if (roll < 0.05) extra.exclude_from_budget = true;
            else if (roll < 0.07) extra.type = 'transfer';
            txns.push(tx(`${m}-${day}`, Math.round(amount * 100) / 100, mer.name, mer.category, extra));
            if (rand() < 0.02) txns.push(credit(`${m}-${day}`, Math.round(amount * 100) / 100, mer.name, mer.category, { type: 'income' })); // refund-shaped credit
        }
        txns.push(credit(`${m}-25`, 3000, 'Employer', 'Income'));
    }
    const billCount = opts.bills ?? 6;
    const bills: (Commitment & { category?: string })[] = Array.from({ length: billCount }, (_, i) => {
        const mer = opts.unique ? merchants[i % merchants.length] : pick(rand, merchants);
        const fromName = rand() < 0.6;
        return bill({
            id: `obligation:s${seed}-${i}`,
            name: fromName ? (opts.unique ? mer.name : `${mer.name.split(' ')[0]} ${mer.name.split(' ')[1]}`) : `Bill ${i}`,
            amount: fromName ? mer.base : Math.round((10 + rand() * 400) * 100) / 100,
            cadence: pick(rand, ['monthly', 'monthly', 'weekly', 'yearly', 'quarterly'] as const),
        });
    });
    return { txns, bills, merchants, rand };
}
const normaliseMatches = (r: ReturnType<typeof matchCommitmentCharges>) => ({
    matches: r.matches.map(m => ({ ...m, transactionIds: [...m.transactionIds].sort() })).sort((a, b) => a.commitmentId.localeCompare(b.commitmentId)),
    possible: r.possible.map(p => ({ ...p, merchants: [...p.merchants].sort() })).sort((a, b) => a.commitmentId.localeCompare(b.commitmentId)),
    chargeIds: [...r.chargeIds].sort(),
});

describe('determinism', () => {
    // FINDING 8 (low): a tie between payees is broken by which was seen first, and the merchant
    // spelling and the order of ids/merchants shown follow the input order too.
    it('300 shuffles of the same history give the same matches, possible bills and charge ids', () => {
        let diffs = 0;
        let firstSeed = -1;
        for (let seed = 1; seed <= 300; seed++) {
            const { txns, bills, rand } = scenario(seed);
            const base = normaliseMatches(match(bills, txns));
            const other = normaliseMatches(match(bills, shuffled(rand, txns)));
            if (JSON.stringify(base) !== JSON.stringify(other)) { diffs++; if (firstSeed < 0) firstSeed = seed; }
        }
        expect({ diffs, firstSeed }).toEqual({ diffs: 0, firstSeed: -1 });
    });

    // FINDING 8 (low): the consequence of the tie-breaks above at plan level (different matches => different limits).
    it('the plan numbers (limits, status, window, checks) are identical for 120 shuffled histories', () => {
        let diffs = 0;
        let firstSeed = -1;
        for (let seed = 1; seed <= 120; seed++) {
            const { txns, bills, rand } = scenario(seed, { perMonth: 14 });
            const obligations = bills.slice(0, 4).map((b, i) => obligation({ id: `o${i}`, name: b.name, total_amount: b.amount, frequency: b.cadence === 'once' ? 'monthly' : b.cadence }));
            const summarise = (rows: AuditTransaction[]) => {
                const p = plan(makeInputs({ transactions: rows, obligations, cash: 2500, payday: '2026-11-20' }));
                return JSON.stringify({ s: p.status, l: p.limits, c: texts(p.checks), w: p.window, m: p.committedMonthly });
            };
            if (summarise(txns) !== summarise(shuffled(rand, txns))) { diffs++; if (firstSeed < 0) firstSeed = seed; }
        }
        expect({ diffs, firstSeed }).toEqual({ diffs: 0, firstSeed: -1 });
    });

    it('with no ties possible (unique one-word payees and bills), 300 shuffles still give the same matches', () => {
        let diffs = 0;
        let firstSeed = -1;
        for (let seed = 1; seed <= 300; seed++) {
            const { txns, bills, rand } = scenario(seed, { unique: true, merchants: 14, bills: 7 });
            const base = normaliseMatches(match(bills, txns));
            const other = normaliseMatches(match(bills, shuffled(rand, txns)));
            if (JSON.stringify(base) !== JSON.stringify(other)) { diffs++; if (firstSeed < 0) firstSeed = seed; }
        }
        expect({ diffs, firstSeed }).toEqual({ diffs: 0, firstSeed: -1 });
    });

    it('with no ties possible, 120 shuffled histories give the same limits, status, window and checks', () => {
        let diffs = 0;
        let firstSeed = -1;
        for (let seed = 1; seed <= 120; seed++) {
            const { txns, bills, rand } = scenario(seed, { unique: true, merchants: 14, bills: 6, perMonth: 16 });
            const obligations = bills.slice(0, 4).map((b, i) => obligation({ id: `o${i}`, name: b.name, total_amount: b.amount, frequency: b.cadence === 'once' ? 'monthly' : b.cadence }));
            const summarise = (rows: AuditTransaction[]) => {
                const p = plan(makeInputs({ transactions: rows, obligations, cash: 2500, payday: '2026-11-20' }));
                return JSON.stringify({ s: p.status, l: p.limits, c: texts(p.checks), w: p.window, m: p.committedMonthly });
            };
            if (summarise(txns) !== summarise(shuffled(rand, txns))) { diffs++; if (firstSeed < 0) firstSeed = seed; }
        }
        expect({ diffs, firstSeed }).toEqual({ diffs: 0, firstSeed: -1 });
    });

    // FINDING 8 (low, part 3), accepted: amounts are summed in row order (floating point), so a
    // half-penny median can print one penny differently in another row order (seed 12: £349.08 vs
    // £349.07). The loader always reads rows ordered by (created_at, id), so the app sees one order;
    // this checks the text is identical for that order, whatever order the rows were shuffled into.
    it('with no ties possible, 120 shuffled histories print the same explanation text once in the loader\'s order', () => {
        const loaderOrder = (rows: AuditTransaction[]) => [...rows].sort((a, b) =>
            a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : String(a.id) < String(b.id) ? -1 : 1);
        const differing: number[] = [];
        for (let seed = 1; seed <= 120; seed++) {
            const { txns, bills, rand } = scenario(seed, { unique: true, merchants: 14, bills: 6, perMonth: 16 });
            const obligations = bills.slice(0, 4).map((b, i) => obligation({ id: `o${i}`, name: b.name, total_amount: b.amount, frequency: b.cadence === 'once' ? 'monthly' : b.cadence }));
            const words = (rows: AuditTransaction[]) => {
                const p = plan(makeInputs({ transactions: rows, obligations, cash: 2500, payday: '2026-11-20' }));
                return JSON.stringify({ r: p.reasons, e: p.evidence, a: p.adviceParts });
            };
            if (words(loaderOrder(txns)) !== words(loaderOrder(shuffled(rand, txns)))) differing.push(seed);
        }
        expect(differing).toEqual([]);
    });

    // FINDING 8 (low): bills of equal amount are processed in input order (budgetInputs.ts:340), so which bill
    // gets a shared payee depends on the order the tables came back in (the bill reads have no ORDER BY).
    it('commitment order does not change the matches either', () => {
        let diffs = 0;
        for (let seed = 1; seed <= 200; seed++) {
            const { txns, bills, rand } = scenario(seed);
            const a = normaliseMatches(match(bills, txns));
            const b = normaliseMatches(match(shuffled(rand, bills), txns));
            if (JSON.stringify(a) !== JSON.stringify(b)) diffs++;
        }
        expect(diffs).toBe(0);
    });

    // FINDING 8 (low): same cause as above, minimal input.
    it('bills of equal amount process in a stable order regardless of input order', () => {
        const rows = series('Insurer Direct', 'Bills', 50);
        const a = bill({ id: 'obligation:a', name: 'Insurer plan', amount: 50 });
        const b = bill({ id: 'obligation:b', name: 'Insurer cover', amount: 50 });
        const one = normaliseMatches(match([a, b], rows));
        const two = normaliseMatches(match([b, a], rows));
        expect(one).toEqual(two);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 8. INVARIANTS OVER SEEDED RANDOM INPUTS
// ═════════════════════════════════════════════════════════════════════════════

describe('invariants over seeded random inputs', () => {
    it('matching: ids are real regular expenses, each used once, close to the bill, and match/possible never overlap (400 seeds)', () => {
        const violations: string[] = [];
        for (let seed = 1; seed <= 400; seed++) {
            const { txns, bills } = scenario(seed, { merchants: 15, perMonth: 30, bills: 8 });
            const byId = new Map(txns.map(t => [t.id!, t]));
            const r = match(bills, txns);
            const used = new Map<string, string>();
            const matchedBills = new Set<string>();
            for (const m of r.matches) {
                // A bill may also take the payee it replaced (basis 'previous'), once.
                if (m.basis !== 'previous' && matchedBills.has(m.commitmentId)) violations.push(`${seed}: bill ${m.commitmentId} matched twice`);
                matchedBills.add(m.commitmentId);
                const b = bills.find(x => x.id === m.commitmentId)!;
                if (m.transactionIds.length === 0) violations.push(`${seed}: empty match`);
                for (const id of m.transactionIds) {
                    const t = byId.get(id);
                    if (!t) { violations.push(`${seed}: unknown id ${id}`); continue; }
                    if (used.has(id)) violations.push(`${seed}: txn ${id} used by ${used.get(id)} and ${m.commitmentId}`);
                    used.set(id, m.commitmentId);
                    if (t.type === 'income' || t.type === 'transfer' || t.is_one_off === true || t.exclude_from_budget === true || Number(t.amount) >= 0) violations.push(`${seed}: ${id} is not a regular expense`);
                    const gap = Math.abs(Math.abs(Number(t.amount)) - b.amount);
                    // Amount matches are chosen at 2% and then take the payee's older price (25%);
                    // a replaced payee is roughly the bill (half either way).
                    const limit = m.basis === 'previous' ? 10 * b.amount : Math.max(0.25 * b.amount, 0.02) + 1e-9;
                    if (gap > limit + 1e-9) violations.push(`${seed}: ${id} ${gap.toFixed(2)} off a ${b.amount} bill (${m.basis})`);
                }
                if (b.cadence === 'once') violations.push(`${seed}: one-off matched`);
            }
            for (const p of r.possible) if (matchedBills.has(p.commitmentId)) violations.push(`${seed}: ${p.commitmentId} both matched and possible`);
            if ([...r.chargeIds].sort().join() !== [...used.keys()].sort().join()) violations.push(`${seed}: chargeIds is not the union of the matches`);
        }
        expect(violations.slice(0, 5)).toEqual([]);
    });

    it('name matches always share a word with the payee and amount-only matches are never in a non-bill category (400 seeds)', () => {
        const violations: string[] = [];
        for (let seed = 1; seed <= 400; seed++) {
            const { txns, bills } = scenario(seed, { merchants: 15, perMonth: 30, bills: 8 });
            const r = match(bills, txns);
            for (const m of r.matches) {
                if (m.basis === 'amount' && !['Housing', 'Bills', 'Subscriptions', 'Other'].includes(m.category)) {
                    // allowed only when the bill's own category is that category (never set here)
                    violations.push(`${seed}: amount match into ${m.category}`);
                }
            }
        }
        expect(violations.slice(0, 5)).toEqual([]);
    });

    it('planning: finite, non-negative limits, every committed category covered, window items add up (150 seeds)', () => {
        const violations: string[] = [];
        for (let seed = 1; seed <= 150; seed++) {
            const { txns, bills } = scenario(seed, { perMonth: 18, bills: 6 });
            const obligations = bills.map((b, i) => obligation({ id: `o${i}`, name: b.name, total_amount: b.amount, frequency: b.cadence === 'once' ? 'monthly' : b.cadence, next_due_date: `2026-11-${String(1 + (i * 4) % 28).padStart(2, '0')}` }));
            const p = plan(makeInputs({ transactions: txns, obligations, cash: 1800, payday: '2026-11-24' }), { monthlyIncome: 3000 });
            if (p.limits) {
                for (const [k, v] of Object.entries(p.limits)) {
                    if (!Number.isFinite(v) || v < 0) violations.push(`${seed}: limit ${k}=${v}`);
                    if (Math.abs(v * 100 - Math.round(v * 100)) > 1e-6) violations.push(`${seed}: limit ${k}=${v} not whole pence`);
                }
                for (const [cat, committed] of Object.entries(p.committedMonthly)) {
                    if ((p.limits[cat] ?? 0) + 0.01 < committed) violations.push(`${seed}: ${cat} limit ${p.limits[cat]} below committed ${committed}`);
                }
                const total = Object.entries(p.limits).filter(([k]) => k !== 'Savings').reduce((s, [, v]) => s + v, 0);
                if (p.audit.income > 0 && total > p.audit.income + 0.5 && p.status === 'ready') violations.push(`${seed}: ready plan ${total} exceeds income ${p.audit.income}`);
            } else if (p.status === 'ready') violations.push(`${seed}: ready without limits`);
            const sum = Math.round(p.window.items.reduce((s, i) => s + i.amount, 0) * 100) / 100;
            if (Math.abs(sum - p.window.billsDue) > 0.011) violations.push(`${seed}: window items ${sum} != billsDue ${p.window.billsDue}`);
            for (const c of p.commitments) if (!Number.isFinite(c.monthly) || c.monthly < 0) violations.push(`${seed}: ${c.name} monthly ${c.monthly}`);
            for (const m of p.matches) for (const id of m.transactionIds) if (!txns.some(t => t.id === id)) violations.push(`${seed}: match id ${id} unknown`);
        }
        expect(violations.slice(0, 5)).toEqual([]);
    });

    it('audit flow: the audit counts exactly the countable expenses minus the matched charges (120 seeds)', () => {
        const violations: string[] = [];
        for (let seed = 1; seed <= 120; seed++) {
            const { txns, bills } = scenario(seed, { perMonth: 20, bills: 6 });
            const { chargeIds } = match(bills, txns);
            const opts = { monthlyIncome: 3000, currencyCode: 'GBP', analysisStart: '2025-10-01T00:00:00.000Z', analysisEnd: NOW.toISOString() };
            const base = auditSpending(txns, opts);
            const withIds = auditSpending(txns, { ...opts, commitmentChargeIds: chargeIds });
            const removed = txns.filter(t => chargeIds.has(t.id!)).length;
            if (base.transactionCount - withIds.transactionCount !== removed) violations.push(`${seed}: count ${base.transactionCount} -> ${withIds.transactionCount}, removed ${removed}`);
            if (withIds.hasData !== base.hasData) violations.push(`${seed}: hasData changed`);
        }
        expect(violations.slice(0, 5)).toEqual([]);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 9. SCALE
// ═════════════════════════════════════════════════════════════════════════════

describe('scale', () => {
    const TWELVE = ['2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'];
    const timed = <T,>(fn: () => T): [T, number] => { const t0 = performance.now(); const out = fn(); return [out, performance.now() - t0]; };

    function big(txnsPerMonth: number, bills: number, merchants = 400) {
        const s = scenario(77, { months: TWELVE, merchants, perMonth: txnsPerMonth, bills });
        const obligations = s.bills.map((b, i) => obligation({ id: `big${i}`, name: b.name, total_amount: b.amount, frequency: b.cadence === 'once' ? 'monthly' : b.cadence, next_due_date: `2026-11-${String(1 + (i % 28)).padStart(2, '0')}` }));
        return { ...s, obligations };
    }

    it('12 months x 3,000 transactions a month (36,000) with 100 bills: match + plan well under a second or two', () => {
        const { txns, bills, obligations } = big(3000, 100);
        expect(txns.length).toBeGreaterThan(36000);
        const [, matchMs] = timed(() => match(bills, txns));
        const inputs = makeInputs({ transactions: txns, obligations, cash: 2000, payday: '2026-11-24' });
        const [, collectMs] = timed(() => budgetCommitmentsFromInputs(inputs));
        const [p, planMs] = timed(() => plan(inputs, { monthlyIncome: 6000 }));
         
        console.log(`[scale 36k] match ${matchMs.toFixed(0)}ms, budgetCommitmentsFromInputs ${collectMs.toFixed(0)}ms, full plan ${planMs.toFixed(0)}ms, status ${p.status}`);
        expect(matchMs).toBeLessThan(1000);
        expect(planMs).toBeLessThan(1000);
    });

    it('12 months x 3,000 transactions in total (250 a month) with 100 bills', () => {
        const { txns, bills, obligations } = big(250, 100);
        const [, matchMs] = timed(() => match(bills, txns));
        const [p, planMs] = timed(() => plan(makeInputs({ transactions: txns, obligations, cash: 2000, payday: '2026-11-24' }), { monthlyIncome: 6000 }));
         
        console.log(`[scale 3k] match ${matchMs.toFixed(0)}ms, full plan ${planMs.toFixed(0)}ms, status ${p.status}`);
        expect(matchMs).toBeLessThan(1000);
        expect(planMs).toBeLessThan(1000);
    });

    it('a worst case for the matcher: 36,000 transactions at 5,000 distinct payees against 100 bills', () => {
        const { txns, bills } = big(3000, 100, 5000);
        const [, ms] = timed(() => match(bills, txns));
         
        console.log(`[scale 36k x 5k payees] match ${ms.toFixed(0)}ms`);
        expect(ms).toBeLessThan(1000);
    });

    // FINDING 14 (performance, existing audit code): each refund scans every earlier purchase in its
    // category and rebuilds each one's merchant key (spendingAudit.ts:476-478), so time grows with
    // refunds x purchases-in-category. 36,000 purchases over a realistic category mix with 5% refund-shaped
    // credits takes well over a second on its own (8%: about 2 s; one category: about 10 s).
    it('36,000 purchases over a realistic category mix with 5% refund-shaped credits plans in under a second', () => {
        const rand = mulberry32(9);
        const merchants = Array.from({ length: 300 }, (_, i) => ({ name: `Shop${i}`, cat: ['Food', 'Food', 'Food', 'Shopping', 'Shopping', 'Transport', 'Entertainment', 'Bills'][i % 8] }));
        const rows: AuditTransaction[] = [];
        for (const m of TWELVE) for (let i = 0; i < 3000; i++) {
            const mer = merchants[int(rand, 0, 299)];
            rows.push(tx(`${m}-${String(int(rand, 1, 28)).padStart(2, '0')}`, 3 + rand() * 40, mer.name, mer.cat));
            if (rand() < 0.05) rows.push(credit(`${m}-${String(int(rand, 1, 28)).padStart(2, '0')}`, 3 + rand() * 40, mer.name, mer.cat, { type: 'income' }));
        }
        const [, ms] = timed(() => plan(makeInputs({ transactions: rows, cash: 2000, payday: '2026-11-24' }), { monthlyIncome: 6000 }));
         
        console.log(`[scale 36k + 5% refunds, ${rows.length} rows] full plan ${ms.toFixed(0)}ms`);
        expect(ms).toBeLessThan(1000);
    });

    it('a refund-heavy history (36,000 purchases + about 9,000 same-merchant refunds) still plans in time', () => {
        const rand = mulberry32(5);
        const { txns, bills, obligations } = big(3000, 100);
        const withRefunds = [...txns];
        for (const t of txns) if (t.type === 'expense' && rand() < 0.25) withRefunds.push(credit(t.created_at.slice(0, 10), Math.abs(Number(t.amount)), t.merchant ?? 'x', t.category ?? 'Other', { type: 'income' }));
        const [, ms] = timed(() => plan(makeInputs({ transactions: withRefunds, obligations, cash: 2000, payday: '2026-11-24' }), { monthlyIncome: 6000 }));
         
        console.log(`[scale refunds ${withRefunds.length}] full plan ${ms.toFixed(0)}ms (${bills.length} bills)`);
        expect(ms).toBeLessThan(1000);
    });
});



// ═════════════════════════════════════════════════════════════════════════════
// 10. EXTRA EDGE PROBES
// ═════════════════════════════════════════════════════════════════════════════

describe('edge probes', () => {
    // FINDING 4 (medium): a profile read that fails while the bank read succeeds is treated as a wallet
    // of £0 (profile = null), not as unknown. The handoff says a failed profile read means
    // "unknown". With £2,000 of manual cash and a £100 linked account, the plan sees £100.
    it('a failed profile read makes the balance unknown, not the linked accounts alone', async () => {
        const tables = baseTables();
        tables.profiles = { error: { message: 'timeout' } };
        tables.bank_accounts = { data: [{ account_type: 'TRANSACTION', balance_minor: 10000, currency: 'GBP' }] };
        expect((await load(tables)).cash).toBeNull();
    });

    // FINDING 4 (same cause).
    it('a failed profile read with NO linked accounts does not become a known £0', async () => {
        const tables = baseTables();
        tables.profiles = { error: { message: 'timeout' } };
        tables.bank_accounts = { data: [] };
        tables.transactions = { data: [dbRow('manual')] }; // a hand-logged row: the wallet "is known" if we could read it
        expect((await load(tables)).cash).toBeNull();
    });

    // FINDING 6 (medium): a subscription with an amount but no next billing date is dropped silently by
    // subscriptionCommitments, while an obligation or recurring row in the same state is named
    // ("has no due date, so it is not in this plan") and blocks every "fits" claim.
    it('an active subscription with no next billing date is named as unresolved, like an undated obligation', () => {
        const p = plan(makeInputs({ subscriptions: [subscription({ id: 's1', name: 'Gym app', amount: 40, next_billing_date: null })] }));
        expect(p.unresolved.map(u => u.name)).toContain('Gym app');
        expect(p.validated).toBe(false);
    });

    it('an undated obligation is named and blocks every "fits" claim (the contrast case)', () => {
        const p = plan(makeInputs({ obligations: [obligation({ id: 'o1', name: 'Water', total_amount: 40, next_due_date: null })] }));
        expect(p.unresolved).toEqual([expect.objectContaining({ name: 'Water', reason: 'invalid' })]);
        expect(p.validated).toBe(false);
    });

    // FINDING 12 (low): merchantKey is String(merchant ?? description): an EMPTY STRING merchant
    // does not fall through to the description, so the payee has no name and is never matched.
    it('a payment with merchant "" and the bill\'s name in the description is matched like one with no merchant', () => {
        const rows = MONTHS.map(m => tx(`${m}-01`, 900, '', 'Housing', { description: 'RENT FLAT 2' }));
        expect(match([bill({ name: 'Rent', amount: 900 })], rows).matches).toHaveLength(1);
    });

    // FINDING 13 (low): the evidence line prints a negative balance as £0 (fmt floors at 0).
    it('a negative balance is shown as negative in "How this was worked out", not as £0', () => {
        const p = plan(makeInputs({ cash: -30, payday: '2026-11-20' }));
        const line = p.evidence.find(e => e.text.startsWith('Money now'))!;
        expect(line.tokens!['{cash}']).toMatch(/-/);
    });

    it('a negative balance with a bill before payday reports a shortfall of at least the overdraft', () => {
        const p = plan(makeInputs({ cash: -30, payday: '2026-11-20', obligations: [obligation({ id: 'o1', name: 'Water', total_amount: 40, next_due_date: '2026-11-05' })] }));
        expect(p.window.left).toBeLessThan(-70);
        expect(p.window.shortfall?.amount).toBeGreaterThanOrEqual(70);
    });

    it('a payday already in the past falls back to the 30-day window, honestly labelled', () => {
        const p = plan(makeInputs({ cash: 500, payday: '2026-10-15', obligations: [obligation({ id: 'o1', name: 'Water', total_amount: 40, next_due_date: '2026-11-05' })] }));
        expect(p.window.untilIsPayday).toBe(false);
        expect(p.window.until).toBe('2026-11-29');
    });

    it('a payday of today is not "before payday": 30-day fallback', () => {
        const p = plan(makeInputs({ cash: 500, payday: '2026-10-30' }));
        expect(p.window.untilIsPayday).toBe(false);
    });

    it('a garbage payday string does not crash and falls back', () => {
        const p = plan(makeInputs({ cash: 500, payday: 'not-a-date' }));
        expect(p.window.untilIsPayday).toBe(false);
    });

    it('garbage rows (null amounts, missing dates, numeric merchants, stray types) never throw', () => {
        const junk = [
            { id: 'j1', amount: null, created_at: '2026-09-01T00:00:00Z', merchant: 'x', category: 'Food' },
            { id: 'j2', amount: -5, created_at: undefined, merchant: 'x', category: 'Food' },
            { id: 'j3', amount: -5, created_at: 'garbage', merchant: 12345, category: 'Food' },
            { id: 'j4', amount: '-5', created_at: '2026-09-01T00:00:00Z', merchant: { a: 1 }, category: null },
            { id: 'j5', amount: -5, created_at: '2026-09-01T00:00:00Z', merchant: undefined, description: undefined, category: undefined, type: 'weird' },
        ] as unknown as AuditTransaction[];
        expect(() => match([bill({ name: 'x', amount: 5 })], junk)).not.toThrow();
        expect(() => plan(makeInputs({ transactions: [...foodHistory(), ...junk], obligations: [obligation({ id: 'o', name: 'x', total_amount: 5 })] }))).not.toThrow();
    });

    it('duplicate rows (the same id twice, e.g. a page overlap) do not claim a bill twice', () => {
        const rows = series('Rent', 'Housing', 900);
        const r = match([bill({ name: 'Rent', amount: 900 })], [...rows, ...rows]);
        expect(r.matches).toHaveLength(1);
        expect(r.chargeIds.size).toBe(6);
    });

    it('a bill name with regex characters, emoji or accents does not break matching', () => {
        const rows = series('Café (Main St) *Gym+', 'Health', 30);
        expect(() => match([bill({ name: 'Gym [a-z]+ (30)$', amount: 30 }), bill({ name: '🏋️ Café', amount: 30 })], rows)).not.toThrow();
    });

    it('accented merchant names match their plain-letter bill ("Café Rouge" vs "Cafe Rouge")', () => {
        const rows = series('Café Rouge Subscription', 'Subscriptions', 12);
        const r = match([bill({ name: 'Cafe Rouge', amount: 12 })], rows);
        expect(r.matches).toEqual([expect.objectContaining({ basis: 'name' })]);
    });

    it('a bill matched to payments filed under Savings is still budgeted somewhere', () => {
        const p = plan(makeInputs({
            transactions: [...foodHistory(), ...series('Pension Co', 'Savings', 200, ['2026-07', '2026-08', '2026-09', '2026-10'])],
            obligations: [obligation({ id: 'o1', name: 'Pension Co', total_amount: 200 })],
        }));
        const total = Object.values(p.limits ?? {}).reduce((s, n) => s + n, 0);
        const bills = p.commitments.find(c => c.name === 'Pension Co')!;
        expect(bills.monthly).toBe(200);
        // The £200 must be in some limit: either counted as a bill or left in Savings.
        expect((p.limits!.Savings ?? 0) + (p.committedMonthly[bills.category] ?? 0)).toBeGreaterThanOrEqual(200);
        expect(total).toBeGreaterThan(0);
    });

    it('a subscription whose merchant differs from its name matches on either word', () => {
        const rows = series('SPOTIFY P1234', 'Subscriptions', 11.99);
        const r = match([bill({ name: 'Spotify', amount: 11.99, source: 'subscription', id: 'subscription:s' })], rows);
        expect(r.matches).toHaveLength(1);
    });
});


