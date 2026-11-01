/**
 * __tests__/stress/paymentWindow.stress.test.ts
 *
 * Stress tests for payday timing and the before-payday window of "Build from
 * spending" (docs/reviews/build-from-spending-review-and-proposal-2026-10-30.md,
 * outcome 5): paymentWindowEnd, buildPaymentWindow, planCommitments (irregular
 * cadences, pots over 366 days), commitmentOccurrences / allocatePotFunding, and
 * how window / windowNote / validated come out of planBudgetFromSpending.
 *
 * Every date is built from LOCAL parts, so the file passes in any zone. Run it
 * normally and once per zone to see clock changes:
 *   npx jest __tests__/stress/paymentWindow.stress.test.ts
 *   TZ=Europe/London npx jest __tests__/stress/paymentWindow.stress.test.ts
 *
 * Formula under test (found in lib/budgetInputs.ts buildPaymentWindow):
 *   billsDue  = sum of items[].amount   (every occurrence in [today, until), AFTER pots)
 *   potFunded = sum of items[].funded   (pot money; never subtracted from cash)
 *   essentials = round(essentialMonthly / 30.44 * days), days = calendar days today -> until
 *   left      = cash - billsDue - essentials            (null when cash is unknown)
 *   shortfall = first bill (by date, then input order) at which
 *               bills so far + essentials through that day > cash;
 *               else, if left < 0, an unnamed shortfall on the window's last day.
 * A bill due ON payday (the exclusive end) is not in the window.
 *
 * Deterministic: the only randomness is a seeded mulberry32.
 */

import { CATEGORIES } from '../../constants/Categories';
import { roundMoney } from '../../constants/Currencies';
import {
    budgetCommitmentsFromInputs,
    buildPaymentWindow,
    loadBudgetBuildInputs,
    paymentWindowEnd,
    planCommitments,
    type BudgetBuildInputs,
    type PaymentWindow,
} from '../../lib/budgetInputs';
import { BUDGET_PLAN_NOTES, planBudgetFromSpending } from '../../lib/budgetPlan';
import {
    allocatePotFunding,
    commitmentOccurrences,
    rawCommitmentOccurrences,
    type Commitment,
    type ObligationRow,
    type PotRow,
    type RecurringPaymentRow,
} from '../../lib/commitmentInventory';
import type { PlannedCashflow } from '../../lib/plannedCashflows';
import { BUILD_FROM_SPENDING_NOTES, fillBuildNote, type AuditTransaction } from '../../lib/spendingAudit';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

// ─── Helpers ─────────────────────────────────────────────────────────────────

const CATEGORY_NAMES = CATEGORIES.map(c => c.name);
const pad = (n: number) => String(n).padStart(2, '0');
/** A LOCAL date-time. */
const L = (y: number, m: number, d: number, h = 12, min = 0, s = 0, ms = 0) => new Date(y, m - 1, d, h, min, s, ms);
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Friday 30 October 2026, noon local. */
const NOW = L(2026, 10, 30, 12);
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
/** A local-midnight Date `offset` calendar days from `base`. */
const D = (offset: number, base: Date = NOW) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset);
/** 'YYYY-MM-DD' `offset` calendar days from `base`. */
const day = (offset: number, base: Date = NOW) => ymd(D(offset, base));

function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const pick = <T,>(rnd: () => number, list: readonly T[]): T => list[Math.floor(rnd() * list.length)];
const int = (rnd: () => number, lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));

function bill(over: Partial<Commitment> & { id: string; name: string; amount: number; nextDue: string }): Commitment {
    return {
        source: 'obligation', cadence: 'monthly', billingDay: Number(over.nextDue.slice(8, 10)),
        remaining: Infinity, holdOverdue: true, fundingPotId: null, ...over,
    };
}

type WindowOpts = Parameters<typeof buildPaymentWindow>[0];
function win(over: Partial<WindowOpts> & { commitments: readonly Commitment[] }): PaymentWindow {
    return buildPaymentWindow({
        funding: {}, now: NOW, until: D(14), untilIsPayday: true, cash: 1000, essentialMonthly: 0, homeCurrency: 'GBP', ...over,
    });
}

/** Everything that is not a finite number, anywhere in a plain structure. */
function nonFinite(value: unknown, path = ''): string[] {
    if (typeof value === 'number') return Number.isFinite(value) ? [] : [`${path}=${value}`];
    if (Array.isArray(value)) return value.flatMap((v, i) => nonFinite(v, `${path}[${i}]`));
    if (value && typeof value === 'object' && !(value instanceof Map) && !(value instanceof Date)) {
        return Object.entries(value).flatMap(([k, v]) => nonFinite(v, `${path}.${k}`));
    }
    return [];
}
function deepFreeze<T>(value: T): T {
    if (value && typeof value === 'object' && !Object.isFrozen(value) && !(value instanceof Map) && !(value instanceof Date)) {
        Object.freeze(value);
        for (const v of Object.values(value as object)) deepFreeze(v);
    }
    return value;
}
const BAD_TEXT = /\{[A-Za-z]+\}|NaN|undefined|Infinity|null|-0\b|£-|-£/;

// Planner fixtures (the shape of __tests__/budgetPlan.test.ts).
let seq = 0;
const spend = (date: string, category: string, amount: number, merchant: string): AuditTransaction => ({
    id: `t${++seq}`, amount: -amount, category, merchant, created_at: `${date}T12:00:00.000Z`, type: 'expense',
});
function foodHistory(): AuditTransaction[] {
    const rows: AuditTransaction[] = [];
    for (const month of ['07', '08', '09', '10']) {
        for (const d of [3, 7, 11, 15, 19, 23]) rows.push(spend(`2026-${month}-${pad(d)}`, 'Food', 20, 'Grocer'));
    }
    return rows;
}
function makeInputs(over: {
    now?: Date;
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
    const now = over.now ?? NOW;
    return {
        now,
        homeCurrency: over.homeCurrency ?? 'GBP',
        transactions: over.transactions ?? foodHistory(),
        historyStart: new Date(Date.UTC(2025, 9, 1)).toISOString(),
        subscriptions: over.subscriptions ?? [],
        sources: { recurring: over.recurring ?? [], obligations: over.obligations ?? [], pots: over.pots ?? [], planned: over.planned ?? [] },
        rates: new Map(over.rates ?? []),
        ratesCheckedAt: over.rates?.length ? now.toISOString() : null,
        cash: over.cash === undefined ? null : over.cash,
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
const noteText = (p: { windowNote: { text: string; tokens?: Record<string, string> } | null }) => (p.windowNote ? fillBuildNote([p.windowNote]) : null);
const FITS_OR_TIGHT = new Set<string>([
    BUDGET_PLAN_NOTES.windowFits, BUDGET_PLAN_NOTES.windowFits30, BUDGET_PLAN_NOTES.windowTight, BUDGET_PLAN_NOTES.windowTight30,
]);

// ─── paymentWindowEnd ────────────────────────────────────────────────────────

describe('paymentWindowEnd', () => {
    it('no payday: the next 30 days, and it says it is not a payday', () => {
        const r = paymentWindowEnd(NOW, null);
        expect(ymd(r.until)).toBe(day(30));
        expect(r.untilIsPayday).toBe(false);
    });

    it('payday tomorrow: a one-day window that ends on payday', () => {
        const r = paymentWindowEnd(NOW, day(1));
        expect(ymd(r.until)).toBe(day(1));
        expect(r.untilIsPayday).toBe(true);
    });

    it('payday 90 days away is used as given, not capped', () => {
        const r = paymentWindowEnd(NOW, day(90));
        expect(ymd(r.until)).toBe(day(90));
        expect(r.untilIsPayday).toBe(true);
    });

    // DECISION: payday today is not "ahead" (money for today has already landed or
    // is unknown), so the window falls back to 30 days and does not claim a payday.
    it('payday today: not ahead, so the 30-day fallback (and no payday claim)', () => {
        const r = paymentWindowEnd(NOW, day(0));
        expect(ymd(r.until)).toBe(day(30));
        expect(r.untilIsPayday).toBe(false);
    });

    it('a stale payday (yesterday, last month) never shrinks or inverts the window', () => {
        for (const stale of [day(-1), day(-30), '2020-01-01']) {
            const r = paymentWindowEnd(NOW, stale);
            expect(ymd(r.until)).toBe(day(30));
            expect(r.untilIsPayday).toBe(false);
        }
    });

    it.each([
        [''], ['tomorrow'], ['2026-13-01'], ['2026-02-30'], ['2026-11-31'], ['30/11/2026'], ['2026-11'], ['null'], ['NaN'], ['  '],
    ])('malformed payday %j falls back to 30 days without throwing', (bad) => {
        const r = paymentWindowEnd(NOW, bad);
        expect(ymd(r.until)).toBe(day(30));
        expect(r.untilIsPayday).toBe(false);
    });

    it('a non-string payday (number, object) from a bad row does not throw', () => {
        for (const bad of [20261105, {}, [], true]) {
            const r = paymentWindowEnd(NOW, bad as never);
            expect(ymd(r.until)).toBe(day(30));
        }
    });

    it('a payday written as a timestamp uses its date part', () => {
        const r = paymentWindowEnd(NOW, `${day(5)}T00:00:00+00:00`);
        expect(ymd(r.until)).toBe(day(5));
        expect(r.untilIsPayday).toBe(true);
    });

    it('"today" is the local calendar day: 00:00:00.000 and 23:59:59.999 give the same window', () => {
        for (const at of [L(2026, 10, 30, 0, 0, 0, 0), L(2026, 10, 30, 0, 0, 0, 1), L(2026, 10, 30, 23, 59, 59, 999)]) {
            const r = paymentWindowEnd(at, '2026-11-02');
            expect(ymd(r.until)).toBe('2026-11-02');
            expect(r.untilIsPayday).toBe(true);
        }
    });

    it('crossing midnight onto payday turns the window into the 30-day fallback, not a zero-day payday window', () => {
        const before = paymentWindowEnd(L(2026, 11, 1, 23, 59, 59, 999), '2026-11-02');
        const after = paymentWindowEnd(L(2026, 11, 2, 0, 0, 0, 0), '2026-11-02');
        expect(before.untilIsPayday).toBe(true);
        expect(ymd(after.until)).toBe('2026-12-02');
        expect(after.untilIsPayday).toBe(false);
    });

    it('returns a local-midnight Date, so day arithmetic never carries a time of day', () => {
        const r = paymentWindowEnd(L(2026, 10, 30, 17, 45), day(3));
        expect([r.until.getHours(), r.until.getMinutes(), r.until.getSeconds(), r.until.getMilliseconds()]).toEqual([0, 0, 0, 0]);
        const f = paymentWindowEnd(L(2026, 10, 30, 17, 45), null);
        expect([f.until.getHours(), f.until.getMinutes()]).toEqual([0, 0]);
    });

    it('the 30-day fallback counts calendar days across the 25 Oct 2026 clock change', () => {
        const r = paymentWindowEnd(L(2026, 10, 20, 12), null);
        expect(ymd(r.until)).toBe('2026-11-19');
        const r2 = paymentWindowEnd(L(2026, 10, 25, 0, 30), null);
        expect(ymd(r2.until)).toBe('2026-11-24');
    });

    it('a far-future payday (data error) does not hang or produce non-finite numbers', () => {
        const r = paymentWindowEnd(NOW, '9999-12-31');
        expect(r.untilIsPayday).toBe(true);
        const w = win({ commitments: [bill({ id: 'w', name: 'Weekly', amount: 10, cadence: 'weekly', nextDue: day(1) })], until: r.until, essentialMonthly: 300, cash: 1e6 });
        expect(nonFinite(w)).toEqual([]);
    });
});

// ─── buildPaymentWindow: cash ────────────────────────────────────────────────

describe('buildPaymentWindow: what is known about the balance', () => {
    const rent = bill({ id: 'o:rent', name: 'Rent', amount: 800, nextDue: day(5) });

    it('unknown cash (null): left and shortfall stay null, the bills are still listed', () => {
        const w = win({ commitments: [rent], cash: null, essentialMonthly: 300 });
        expect(w.cash).toBeNull();
        expect(w.left).toBeNull();
        expect(w.shortfall).toBeNull();
        expect(w.billsDue).toBe(800);
        expect(w.items).toHaveLength(1);
        expect(w.essentials).toBeGreaterThan(0);
    });

    it.each([[NaN], [Infinity], [-Infinity], [undefined]])('a non-finite balance (%p) is unknown, not £0 and not a number to subtract', (cash) => {
        const w = win({ commitments: [rent], cash: cash as never });
        expect(w.cash).toBeNull();
        expect(w.left).toBeNull();
        expect(w.shortfall).toBeNull();
        expect(nonFinite(w)).toEqual([]);
    });

    it('£0 in hand and a bill due: short by the bill, named, on its date', () => {
        const w = win({ commitments: [rent], cash: 0 });
        expect(w.left).toBe(-800);
        expect(w.shortfall).toEqual({ date: day(5), amount: 800, name: 'Rent' });
    });

    it('£0 in hand and nothing due: left is 0 and nothing is short', () => {
        const w = win({ commitments: [], cash: 0, essentialMonthly: 0 });
        expect(w.left).toBe(0);
        expect(Object.is(w.left, 0)).toBe(true);
        expect(w.shortfall).toBeNull();
    });

    it('overdrawn (-£100) with a £50 bill: short by 150 on the bill date', () => {
        const w = win({ commitments: [bill({ id: 'o:b', name: 'Phone', amount: 50, nextDue: day(3) })], cash: -100 });
        expect(w.left).toBe(-150);
        expect(w.shortfall).toEqual({ date: day(3), amount: 150, name: 'Phone' });
    });

    it('a huge balance stays finite and is never short', () => {
        for (const cash of [1e9, 1e12, 9e15]) {
            const w = win({ commitments: [rent], cash, essentialMonthly: 5000 });
            expect(w.shortfall).toBeNull();
            expect(nonFinite(w)).toEqual([]);
            expect(w.left!).toBeGreaterThan(cash - 800 - 5000);
        }
    });

    it('a negative essentials figure is treated as none', () => {
        const w = win({ commitments: [], cash: 100, essentialMonthly: -500 });
        expect(w.essentials).toBe(0);
        expect(w.left).toBe(100);
    });
});

// ─── buildPaymentWindow: which bills are in it ───────────────────────────────

describe('buildPaymentWindow: occurrences in [today, payday)', () => {
    it('a weekly bill with several occurrences lists each one, in date order', () => {
        const w = win({
            commitments: [bill({ id: 'o:w', name: 'Cleaner', amount: 40, cadence: 'weekly', nextDue: day(1) })],
            until: D(22), cash: 5000,
        });
        expect(w.items.map(i => i.due)).toEqual([day(1), day(8), day(15)]);
        expect(w.billsDue).toBe(120);
    });

    it('a bill due ON payday is not in the window (the exclusive end); one the day before is', () => {
        const w = win({
            commitments: [
                bill({ id: 'o:a', name: 'On payday', amount: 100, nextDue: day(14) }),
                bill({ id: 'o:b', name: 'Day before', amount: 70, nextDue: day(13) }),
            ],
            until: D(14),
        });
        expect(w.items.map(i => i.name)).toEqual(['Day before']);
        expect(w.billsDue).toBe(70);
    });

    it('a bill due today is in the window (the window starts today, inclusive)', () => {
        const w = win({ commitments: [bill({ id: 'o:a', name: 'Today', amount: 30, nextDue: day(0) })] });
        expect(w.items).toEqual([expect.objectContaining({ name: 'Today', due: day(0), amount: 30 })]);
    });

    it('an overdue obligation is counted once, held on today, not on its old date and not once per missed month', () => {
        const w = win({
            commitments: [bill({ id: 'o:w', name: 'Water', amount: 35, nextDue: day(-70), cadence: 'monthly' })],
            until: D(10),
        });
        expect(w.items.map(i => ({ due: i.due, amount: i.amount }))).toEqual([{ due: day(0), amount: 35 }]);
    });

    it('two different overdue bills are both held on today', () => {
        const w = win({
            commitments: [
                bill({ id: 'o:a', name: 'A', amount: 10, nextDue: day(-3) }),
                bill({ id: 'o:b', name: 'B', amount: 20, nextDue: day(-40), cadence: 'quarterly' }),
            ],
            until: D(5),
        });
        expect(w.items.map(i => `${i.name}:${i.due}`).sort()).toEqual([`A:${day(0)}`, `B:${day(0)}`]);
        expect(w.billsDue).toBe(30);
    });

    it('an overdue bill that does not hold (a subscription the biller advances) is not charged to today', () => {
        const sub = bill({ id: 's:1', source: 'subscription', name: 'Streaming', amount: 12, nextDue: day(-5), holdOverdue: false });
        const w = win({ commitments: [sub], until: D(10) });
        expect(w.items).toEqual([]);
        const long = win({ commitments: [sub], until: D(30) });
        expect(long.items.map(i => i.due)).toEqual([day(26)]); // 25 Nov: the biller moved it on, one cycle after the stale 25 Oct
    });

    it('a one-off planned expense is in the window only once, on its date', () => {
        const w = win({ commitments: [bill({ id: 'p:1', source: 'planned_cashflow', name: 'Deposit', amount: 300, cadence: 'once', nextDue: day(4), remaining: 1 })] });
        expect(w.items).toHaveLength(1);
        expect(w.billsDue).toBe(300);
    });

    it('an overdue one-off is held on today', () => {
        const w = win({ commitments: [bill({ id: 'p:1', source: 'planned_cashflow', name: 'Deposit', amount: 300, cadence: 'once', nextDue: day(-4), remaining: 1 })] });
        expect(w.items).toEqual([expect.objectContaining({ due: day(0), amount: 300 })]);
    });

    it('a window of zero or negative length has no bills, no essentials, and left = cash', () => {
        for (const until of [D(0), D(-3)]) {
            const w = win({ commitments: [bill({ id: 'o:a', name: 'A', amount: 10, nextDue: day(0) })], until, cash: 500, essentialMonthly: 900 });
            expect(w.items).toEqual([]);
            expect(w.essentials).toBe(0);
            expect(w.left).toBe(500);
            expect(w.shortfall).toBeNull();
        }
    });

    it('monthly on the 31st: 31 Jan, 28 Feb (not 3 Mar), 31 Mar, and back to the 31st', () => {
        const c = [bill({ id: 'o:m', name: 'Gym', amount: 20, nextDue: '2027-01-31', billingDay: 31 })];
        const now = L(2027, 1, 29);
        const w = win({ commitments: c, now, until: D(100, now) });
        expect(w.items.map(i => i.due)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
    });

    it('monthly on the 31st through a 30-day month does not drift to the 30th', () => {
        const c = [bill({ id: 'o:m', name: 'Gym', amount: 20, nextDue: '2027-03-31', billingDay: 31 })];
        const now = L(2027, 3, 29);
        const w = win({ commitments: c, now, until: L(2027, 7, 1) });
        expect(w.items.map(i => i.due)).toEqual(['2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30']);
    });

    it('February: a 29th-billed monthly bill lands on 28 Feb in 2027 and 29 Feb in 2028', () => {
        const mk = (due: string) => [bill({ id: 'o:m', name: 'Gym', amount: 20, nextDue: due, billingDay: 29 })];
        const a = win({ commitments: mk('2027-01-29'), now: L(2027, 1, 28), until: L(2027, 3, 2) });
        expect(a.items.map(i => i.due)).toEqual(['2027-01-29', '2027-02-28']);
        const b = win({ commitments: mk('2028-01-29'), now: L(2028, 1, 28), until: L(2028, 3, 2) });
        expect(b.items.map(i => i.due)).toEqual(['2028-01-29', '2028-02-29']);
    });

    it('a quarterly bill anchored on 31 Dec keeps the 31st (31 Mar, 30 Jun)', () => {
        const c = [bill({ id: 'o:q', name: 'Water', amount: 90, cadence: 'quarterly', nextDue: '2026-12-31', billingDay: 31 })];
        const w = win({ commitments: c, now: L(2026, 12, 30), until: L(2027, 7, 1) });
        expect(w.items.map(i => i.due)).toEqual(['2026-12-31', '2027-03-31', '2027-06-30']);
    });

    it('a yearly bill on 29 Feb moves to 28 Feb in a common year', () => {
        const c = [bill({ id: 'o:y', name: 'Domain', amount: 60, cadence: 'yearly', nextDue: '2028-02-29', billingDay: 29 })];
        const w = win({ commitments: c, now: L(2028, 2, 20), until: L(2029, 3, 5) });
        expect(w.items.map(i => i.due)).toEqual(['2028-02-29', '2029-02-28']);
    });
});

// ─── buildPaymentWindow: pots ────────────────────────────────────────────────

describe('buildPaymentWindow: pot funding is applied once', () => {
    const renewal = (extra: Partial<Commitment> = {}) => bill({
        id: 'o:car', name: 'Car insurance', amount: 1200, cadence: 'yearly', nextDue: day(6), fundingPotId: 'pot1', ...extra,
    });

    it('partly funded (£900 of £1,200): £300 is due, £900 is the pot, and cash is only reduced by the £300', () => {
        const w = win({ commitments: [renewal()], funding: { pot1: 900 }, cash: 1000 });
        expect(w.items).toEqual([expect.objectContaining({ amount: 300, funded: 900, due: day(6) })]);
        expect(w.billsDue).toBe(300);
        expect(w.potFunded).toBe(900);
        expect(w.left).toBe(700);
        expect(w.shortfall).toBeNull();
    });

    it('fully funded: nothing is due from cash, and even £0 in hand is not short', () => {
        const w = win({ commitments: [renewal()], funding: { pot1: 1200 }, cash: 0 });
        expect(w.billsDue).toBe(0);
        expect(w.potFunded).toBe(1200);
        expect(w.left).toBe(0);
        expect(w.shortfall).toBeNull();
        expect(w.items).toEqual([expect.objectContaining({ amount: 0, funded: 1200 })]);
    });

    it('over-funded (£2,000 pot for a £1,200 bill): only the bill is covered, never more than it costs', () => {
        const w = win({ commitments: [renewal()], funding: { pot1: 2000 }, cash: 50 });
        expect(w.potFunded).toBe(1200);
        expect(w.billsDue).toBe(0);
        expect(w.left).toBe(50);
    });

    it('an empty or missing pot funds nothing', () => {
        for (const funding of [{}, { pot1: 0 }, { other: 900 }, { pot1: -50 }] as Record<string, number>[]) {
            const w = win({ commitments: [renewal()], funding, cash: 5000 });
            expect(w.billsDue).toBe(1200);
            expect(w.potFunded).toBe(0);
        }
    });

    it('one pot shared by two bills is spent once, earliest first, whatever order the bills are listed in', () => {
        const a = bill({ id: 'o:a', name: 'Early', amount: 300, nextDue: day(3), fundingPotId: 'p' });
        const b = bill({ id: 'o:b', name: 'Late', amount: 300, nextDue: day(5), fundingPotId: 'p' });
        for (const order of [[a, b], [b, a]]) {
            const w = win({ commitments: order, funding: { p: 500 }, cash: 2000 });
            expect(w.potFunded).toBe(500);
            expect(w.billsDue).toBe(100);
            expect(w.items.find(i => i.name === 'Early')).toMatchObject({ amount: 0, funded: 300 });
            expect(w.items.find(i => i.name === 'Late')).toMatchObject({ amount: 100, funded: 200 });
        }
    });

    it('a pot is spent on the first occurrences of a repeating bill, then the rest are due in full', () => {
        const w = win({
            commitments: [bill({ id: 'o:w', name: 'Weekly', amount: 50, cadence: 'weekly', nextDue: day(1), fundingPotId: 'p' })],
            funding: { p: 120 }, until: D(30), cash: 5000,
        });
        expect(w.items.map(i => [i.amount, i.funded])).toEqual([[0, 50], [0, 50], [30, 20], [50, 0], [50, 0]]);
        expect(w.potFunded).toBe(120);
    });

    it('the shortfall ignores a fully funded bill and names the first one that really needs cash', () => {
        const funded = bill({ id: 'o:a', name: 'Funded', amount: 500, nextDue: day(2), fundingPotId: 'p' });
        const unfunded = bill({ id: 'o:b', name: 'Unfunded', amount: 200, nextDue: day(4) });
        const w = win({ commitments: [funded, unfunded], funding: { p: 500 }, cash: 150 });
        expect(w.shortfall).toEqual({ date: day(4), amount: 50, name: 'Unfunded' });
    });

    it('OMR keeps its third decimal in pots, bills, essentials and left', () => {
        const c = bill({ id: 'o:o', name: 'Rent', amount: 100.125, nextDue: day(2), fundingPotId: 'p' });
        const w = win({ commitments: [c], funding: { p: 40.0005 }, cash: 500.5, essentialMonthly: 150, homeCurrency: 'OMR' });
        const dec = (n: number) => Math.round(n * 1000) / 1000;
        for (const n of [w.billsDue, w.potFunded, w.essentials, w.left!, ...w.items.flatMap(i => [i.amount, i.funded])]) expect(dec(n)).toBeCloseTo(n, 9);
        expect(w.left).toBeCloseTo(500.5 - w.billsDue - w.essentials, 3);
    });

    it('OMR: a bill one baisa over what is held is short by one baisa, not rounded away', () => {
        const w = win({ commitments: [bill({ id: 'o:o', name: 'Fee', amount: 10.001, nextDue: day(1) })], cash: 10, homeCurrency: 'OMR' });
        expect(w.shortfall).toEqual({ date: day(1), amount: 0.001, name: 'Fee' });
    });
});

// ─── buildPaymentWindow: finite plans ────────────────────────────────────────

describe('buildPaymentWindow: BNPL and other finite plans', () => {
    const klarna = (remaining: number, due = day(3)) => bill({
        id: 'subscription:k', source: 'subscription', name: 'Klarna', amount: 50, cadence: 'weekly', nextDue: due, remaining, holdOverdue: false,
    });

    it('one installment left: exactly one £50 item and nothing after it, however long the window', () => {
        for (const until of [D(10), D(90), D(400)]) {
            const w = win({ commitments: [klarna(1)], until, cash: 5000 });
            expect(w.items.map(i => [i.due, i.amount])).toEqual([[day(3), 50]]);
        }
    });

    it('three installments left: exactly three items, then nothing', () => {
        const w = win({ commitments: [klarna(3)], until: D(120), cash: 5000 });
        expect(w.items.map(i => i.due)).toEqual([day(3), day(10), day(17)]);
    });

    it('the final installment on payday itself is outside the window; the one before it is inside', () => {
        const w = win({ commitments: [klarna(2)], until: D(10), cash: 5000 });
        expect(w.items.map(i => i.due)).toEqual([day(3)]);
    });

    it('an installment plan with zero left contributes nothing', () => {
        expect(win({ commitments: [klarna(0)], until: D(30) }).items).toEqual([]);
    });
});

// ─── buildPaymentWindow: essentials ──────────────────────────────────────────

describe('buildPaymentWindow: essentials are pro-rated per day', () => {
    it('one day: a thirtieth-ish of the month', () => {
        const w = win({ commitments: [], until: D(1), essentialMonthly: 3044, cash: 1000 });
        expect(w.essentials).toBe(100);
        expect(w.left).toBe(900);
    });

    it('30 days: 30 / 30.44 of a month (not a whole month)', () => {
        const w = win({ commitments: [], until: D(30), essentialMonthly: 3044, cash: 10000 });
        expect(w.essentials).toBe(3000);
    });

    it('zero days: no essentials', () => {
        const w = win({ commitments: [], until: D(0), essentialMonthly: 3044, cash: 10 });
        expect(w.essentials).toBe(0);
        expect(w.left).toBe(10);
    });

    it('counts calendar days across the 25 Oct 2026 clock change (a 25-hour day is one day)', () => {
        const now = L(2026, 10, 23, 12);
        const w = win({ commitments: [], now, until: L(2026, 10, 28), essentialMonthly: 3044, cash: 10000 });
        expect(w.essentials).toBe(500); // 5 calendar days, not 4.96 or 5.04
        const w2 = win({ commitments: [], now: L(2026, 10, 25, 0, 30), until: L(2026, 10, 26), essentialMonthly: 3044, cash: 10000 });
        expect(w2.essentials).toBe(100);
        expect(w2.from).toBe('2026-10-25');
    });

    it('weekly bills across the clock change stay on the same local weekday', () => {
        const now = L(2026, 10, 22, 12);
        const w = win({ commitments: [bill({ id: 'o:w', name: 'Weekly', amount: 10, cadence: 'weekly', nextDue: '2026-10-24' })], now, until: L(2026, 11, 15), cash: 1000 });
        expect(w.items.map(i => i.due)).toEqual(['2026-10-24', '2026-10-31', '2026-11-07', '2026-11-14']);
    });

    it('a monthly bill due on the clock-change day itself is on that day', () => {
        const now = L(2026, 10, 24, 23, 59, 59, 999);
        const w = win({ commitments: [bill({ id: 'o:m', name: 'Rent', amount: 500, nextDue: '2026-10-25' })], now, until: L(2026, 10, 26), cash: 1000 });
        expect(w.items.map(i => i.due)).toEqual(['2026-10-25']);
        expect(w.from).toBe('2026-10-24');
    });

    it('at the stroke of midnight a bill due yesterday becomes overdue and is held on the new today', () => {
        const dueYesterday = [bill({ id: 'o:m', name: 'Rent', amount: 500, nextDue: '2026-10-30' })];
        const eve = win({ commitments: dueYesterday, now: L(2026, 10, 30, 23, 59, 59, 999), until: L(2026, 11, 2) });
        const morning = win({ commitments: dueYesterday, now: L(2026, 10, 31, 0, 0, 0, 0), until: L(2026, 11, 2) });
        expect(eve.items.map(i => i.due)).toEqual(['2026-10-30']);
        expect(morning.items.map(i => i.due)).toEqual(['2026-10-31']);
    });
});

// ─── buildPaymentWindow: the shortfall ───────────────────────────────────────

describe('buildPaymentWindow: the shortfall names the first bill that cannot be covered', () => {
    it('names the bill that tips the balance, not an earlier one that fit', () => {
        const w = win({
            commitments: [
                bill({ id: 'o:a', name: 'A', amount: 300, nextDue: day(2) }),
                bill({ id: 'o:b', name: 'B', amount: 300, nextDue: day(5) }),
            ],
            cash: 400,
        });
        expect(w.shortfall).toEqual({ date: day(5), amount: 200, name: 'B' });
        expect(w.left).toBe(-200);
    });

    it('goes by date, not by the order the bills were listed in', () => {
        const w = win({
            commitments: [
                bill({ id: 'o:b', name: 'B', amount: 300, nextDue: day(5) }),
                bill({ id: 'o:a', name: 'A', amount: 300, nextDue: day(2) }),
            ],
            cash: 400,
        });
        expect(w.shortfall).toMatchObject({ date: day(5), name: 'B', amount: 200 });
        expect(w.items.map(i => i.name)).toEqual(['A', 'B']);
    });

    it('a bill that does not fit on its own is named even when it is the first', () => {
        const w = win({ commitments: [bill({ id: 'o:a', name: 'Big', amount: 900, nextDue: day(1) })], cash: 100 });
        expect(w.shortfall).toEqual({ date: day(1), amount: 800, name: 'Big' });
    });

    it('two bills the same day that together do not fit: the date and amount are right', () => {
        const a = bill({ id: 'o:a', name: 'A', amount: 300, nextDue: day(5) });
        const b = bill({ id: 'o:b', name: 'B', amount: 300, nextDue: day(5) });
        const w = win({ commitments: [a, b], cash: 400 });
        expect(w.shortfall).toMatchObject({ date: day(5), amount: 200 });
        expect(['A', 'B']).toContain(w.shortfall!.name);
    });

    // QUESTION (low): on a tie the NAME follows input order, which is database row
    // order, so the same two bills can be reported as A or B on different loads.
    // The date and the amount do not change.
    it('two bills the same day: date and amount do not depend on the order the rows arrive in', () => {
        const a = bill({ id: 'o:a', name: 'A', amount: 300, nextDue: day(5) });
        const b = bill({ id: 'o:b', name: 'B', amount: 300, nextDue: day(5) });
        const one = win({ commitments: [a, b], cash: 400 }).shortfall!;
        const two = win({ commitments: [b, a], cash: 400 }).shortfall!;
        expect({ date: one.date, amount: one.amount }).toEqual({ date: two.date, amount: two.amount });
    });

    it('fits exactly: cash equal to the bills means no shortfall and left of 0', () => {
        const w = win({
            commitments: [bill({ id: 'o:a', name: 'A', amount: 123.45, nextDue: day(2) }), bill({ id: 'o:b', name: 'B', amount: 76.55, nextDue: day(6) })],
            cash: 200,
        });
        expect(w.shortfall).toBeNull();
        expect(w.left).toBe(0);
    });

    it('one penny short is a shortfall of one penny', () => {
        const w = win({ commitments: [bill({ id: 'o:a', name: 'A', amount: 200, nextDue: day(2) })], cash: 199.99 });
        expect(w.shortfall).toEqual({ date: day(2), amount: 0.01, name: 'A' });
    });

    it('everyday costs count on the day: bill £100 today, £120 in hand, £30 a day of essentials is short by £10', () => {
        const w = win({ commitments: [bill({ id: 'o:a', name: 'A', amount: 100, nextDue: day(0) })], cash: 120, essentialMonthly: 30 * 30.44, until: D(10) });
        expect(w.shortfall).toMatchObject({ date: day(0), name: 'A', amount: 10 });
    });

    it('every bill fits on its date but the essentials run out by payday: an unnamed shortfall on the last day', () => {
        // £100 a day for 10 days; £50 bill on day 1 (needs 50 + 200 = 250 by then); £1,020 in hand.
        const w = win({ commitments: [bill({ id: 'o:a', name: 'A', amount: 50, nextDue: day(1) })], cash: 1020, essentialMonthly: 3044, until: D(10) });
        expect(w.left).toBe(-30);
        expect(w.shortfall).toEqual({ date: day(9), amount: 30, name: null });
    });

    it('a pot-funded bill with no cash need never produces a shortfall by itself', () => {
        const w = win({
            commitments: [bill({ id: 'o:a', name: 'A', amount: 400, nextDue: day(1), fundingPotId: 'p' })],
            funding: { p: 400 }, cash: 0,
        });
        expect(w.shortfall).toBeNull();
    });
});

// ─── planCommitments: monthly planning vs the window ─────────────────────────

describe('planCommitments: the monthly amount of irregular bills', () => {
    const ctx = (over: Partial<Parameters<typeof planCommitments>[1]> = {}) => ({
        now: NOW, windowEnd: D(14), funding: {}, homeCurrency: 'GBP',
        subscriptionCategories: new Map<string, string>(), originals: new Map(), matches: [], ...over,
    });
    const yearly = (nextDue: string, extra: Partial<Commitment> = {}) => bill({ id: 'o:y', name: 'Car insurance', amount: 1200, cadence: 'yearly', nextDue, ...extra });
    const monthlyOf = (c: Commitment, over: Partial<Parameters<typeof planCommitments>[1]> = {}) => planCommitments([c], ctx(over))[0];

    it('a yearly renewal inside the window is the window\'s: the monthly plan keeps only the average month', () => {
        const p = monthlyOf(yearly(day(6)));
        expect(p.steadyMonthly).toBe(100);
        expect(p.monthly).toBe(100);
    });

    // FINDING 1 (low): a yearly bill due TODAY has its next renewal 365 days away,
    // inside the 366-day horizon (lib/budgetInputs.ts:415 IRREGULAR_HORIZON_DAYS), so
    // the plan also saves toward it: 1200 / (365 / 30.44) = £100.08 a month, not the
    // £100 average month. Any other day in the window is exactly £100.
    it('a yearly renewal due today (inside the window) does not also get a saving target for next year', () => {
        const p = monthlyOf(yearly(day(0)));
        expect(p.monthly).toBe(p.steadyMonthly);
    });

    // QUESTION: the plan's monthly figure is a catch-up (amount / months to go, at
    // least one month) for a renewal just after payday, and the average month for
    // the same renewal just before it. The plan swings by a factor of 12.
    it('characterisation: a yearly renewal one day after the window is planned as the whole bill this month', () => {
        const before = monthlyOf(yearly(day(13)));
        const after = monthlyOf(yearly(day(15)));
        expect(before.monthly).toBe(100);
        expect(after.monthly).toBe(1200);
    });

    it('a yearly renewal about 6.5 months out is saved toward at the catch-up rate (never below the average month)', () => {
        const p = monthlyOf(yearly(day(200)));
        // Calendar months to 18 May: 6 + 18/30.
        expect(p.monthly).toBeCloseTo(1200 / (6 + 18 / 30), 1);
        expect(p.monthly).toBeGreaterThan(p.steadyMonthly);
    });

    it('the pot lowers the catch-up but never the average month', () => {
        const p = monthlyOf(yearly(day(200), { fundingPotId: 'p' }), { funding: { p: 900 } });
        expect(p.monthly).toBe(100);
        const q = monthlyOf(yearly(day(60), { fundingPotId: 'p' }), { funding: { p: 900 } });
        expect(q.monthly).toBeCloseTo(300 / (1 + 29 / 30), 1); // to 29 Dec, calendar months
    });

    it('a fully funded renewal after the window plans the average month, not zero', () => {
        const p = monthlyOf(yearly(day(60), { fundingPotId: 'p' }), { funding: { p: 1200 } });
        expect(p.monthly).toBe(100);
    });

    it('over 366 days a shared pot is spent earliest-first across all its bills, inside and outside the window', () => {
        const a = bill({ id: 'o:a', name: 'A', amount: 400, cadence: 'yearly', nextDue: day(100), fundingPotId: 'p' });
        const b = bill({ id: 'o:b', name: 'B', amount: 400, cadence: 'yearly', nextDue: day(200), fundingPotId: 'p' });
        const [pa, pb] = planCommitments([b, a].reverse(), ctx({ funding: { p: 500 } }));
        // A (earlier) is fully funded; B has £300 left to find.
        expect(pa.monthly).toBeCloseTo(Math.max(400 / 12, 0), 2);
        expect(pb.monthly).toBeCloseTo(Math.max(400 / 12, 300 / (6 + 18 / 30)), 2);
    });

    it('a yearly bill whose date is past the 366-day horizon is planned at its average month', () => {
        expect(monthlyOf(yearly(day(400))).monthly).toBe(100);
    });

    it('a quarterly bill inside the window plans its average month (£100), not the next one\'s catch-up', () => {
        const p = monthlyOf(bill({ id: 'o:q', name: 'Water', amount: 300, cadence: 'quarterly', nextDue: day(5) }));
        expect(p.monthly).toBe(100);
    });

    it('a planned one-off inside the window has no monthly amount (the window has it)', () => {
        const p = monthlyOf(bill({ id: 'p:1', source: 'planned_cashflow', name: 'Deposit', amount: 300, cadence: 'once', nextDue: day(4), remaining: 1 }));
        expect(p.monthly).toBe(0);
        expect(p.steadyMonthly).toBe(0);
    });

    it('an overdue one-off is held in the window, so it has no monthly amount either', () => {
        const p = monthlyOf(bill({ id: 'p:1', source: 'planned_cashflow', name: 'Deposit', amount: 300, cadence: 'once', nextDue: day(-10), remaining: 1 }));
        expect(p.monthly).toBe(0);
    });

    it('a one-off after the window is saved toward over the months left', () => {
        const p = monthlyOf(bill({ id: 'p:1', source: 'planned_cashflow', name: 'Deposit', amount: 300, cadence: 'once', nextDue: day(60), remaining: 1 }));
        expect(p.monthly).toBeCloseTo(300 / (1 + 29 / 30), 1);
    });

    it('a finite plan is never planned for more than is left to pay', () => {
        const k = (remaining: number) => bill({ id: 'subscription:k', source: 'subscription', name: 'Klarna', amount: 50, cadence: 'weekly', nextDue: day(3), remaining, holdOverdue: false });
        expect(monthlyOf(k(1)).monthly).toBe(50);
        expect(monthlyOf(k(3)).monthly).toBe(150);
        expect(monthlyOf(k(40)).monthly).toBe(216.5);
        expect(monthlyOf(k(1)).endsOn).toBe(day(3));
        expect(monthlyOf(k(3)).endsOn).toBe(day(17));
    });

    // FINDING 6 (low-medium): endsOn is the last occurrence inside the 366-day
    // horizon (lib/budgetInputs.ts:425 `own[own.length - 1]`), not the plan's last
    // payment. A 24-instalment monthly plan reports its "last payment" a year early
    // in "How this was worked out" ("{name}: {monthly} this month, last payment {date}").
    it('a finite plan longer than a year reports its real last payment date', () => {
        const car = bill({ id: 'subscription:car', source: 'subscription', name: 'Car finance', amount: 100, cadence: 'monthly', nextDue: day(5), remaining: 24, holdOverdue: false });
        const p = monthlyOf(car);
        expect(p.monthly).toBe(100);
        expect(p.endsOn).toBe('2028-10-04'); // 24th instalment: 4 Nov 2026 + 23 months
    });

    it('weekly and fortnightly average months are 4.33 and 2.17 weeks', () => {
        expect(monthlyOf(bill({ id: 'o:w', name: 'W', amount: 10, cadence: 'weekly', nextDue: day(2) })).monthly).toBe(43.3);
        expect(monthlyOf(bill({ id: 'o:b', name: 'B', amount: 10, cadence: 'biweekly', nextDue: day(2) })).monthly).toBe(21.7);
    });

    it('OMR: the monthly amount keeps its third decimal', () => {
        const p = monthlyOf(bill({ id: 'o:w', name: 'W', amount: 1.234, cadence: 'weekly', nextDue: day(2) }), { homeCurrency: 'OMR' });
        expect(p.monthly).toBe(5.343);
    });

    it('nothing planned is NaN or negative, whatever the cadence, date or pot', () => {
        const rnd = mulberry32(2026_10_30);
        const problems: string[] = [];
        for (let i = 0; i < 300; i++) {
            const cadence = pick(rnd, ['once', 'weekly', 'biweekly', 'monthly', 'quarterly', 'semi_annual', 'yearly'] as const);
            const c = bill({
                id: 'o:r', name: 'R', amount: int(rnd, 1, 200000) / 100, cadence, nextDue: day(int(rnd, -500, 700)),
                remaining: cadence === 'once' ? 1 : rnd() < 0.3 ? int(rnd, 0, 8) : Infinity, fundingPotId: rnd() < 0.5 ? 'p' : null,
            });
            const p = planCommitments([c], ctx({ windowEnd: D(int(rnd, 1, 60)), funding: { p: int(rnd, 0, 150000) / 100 } }))[0];
            if (!Number.isFinite(p.monthly) || p.monthly < 0 || !Number.isFinite(p.steadyMonthly)) problems.push(`${i}: ${JSON.stringify({ c, monthly: p.monthly })}`);
        }
        expect(problems).toEqual([]);
    });
});

describe('planCommitments: bounds over 600 seeded random bills', () => {
    it('the monthly amount is between the average month and one whole occurrence; a renewal in the window adds at most 1%', () => {
        const rnd = mulberry32(0x5EED_0006);
        const failures: string[] = [];
        for (let n = 0; n < 600; n++) {
            const cadence = pick(rnd, ['once', 'weekly', 'biweekly', 'monthly', 'quarterly', 'semi_annual', 'yearly'] as const);
            const amount = int(rnd, 100, 200000) / 100;
            const windowDays = int(rnd, 1, 45);
            const nextDue = D(int(rnd, -40, 400));
            const infinite = cadence !== 'once' && rnd() < 0.75;
            const c = bill({
                id: 'o:r', name: 'R', amount, cadence, nextDue: ymd(nextDue), remaining: cadence === 'once' ? 1 : infinite ? Infinity : int(rnd, 1, 30),
                fundingPotId: rnd() < 0.5 ? 'p' : null,
            });
            const funding = { p: int(rnd, 0, 200000) / 100 };
            const [out] = planCommitments([c], {
                now: NOW, windowEnd: D(windowDays), funding, homeCurrency: 'GBP',
                subscriptionCategories: new Map(), originals: new Map(), matches: [],
            });
            const tag = `#${n} ${cadence} £${amount} due ${ymd(nextDue)} window ${windowDays}d remaining ${c.remaining}`;
            const occ = allocatePotFunding(rawCommitmentOccurrences([c], NOW, D(366)), funding);
            const inWindow = occ.some(o => o.due < ymd(D(windowDays)));
            if (out.monthly < -1e-9) failures.push(`${tag} negative monthly ${out.monthly}`);
            if (out.monthly > Math.max(out.steadyMonthly, amount) + 0.011) failures.push(`${tag} monthly ${out.monthly} > one occurrence`);
            if (Number.isFinite(c.remaining)) {
                if (out.monthly > amount * c.remaining + 0.011) failures.push(`${tag} planned ${out.monthly} for ${c.remaining} payments of ${amount}`);
            } else if (cadence !== 'once' && out.monthly < out.steadyMonthly - 0.011) {
                failures.push(`${tag} monthly ${out.monthly} below the average month ${out.steadyMonthly}`);
            }
            // (An overdue renewal held on today is different: its next one is less than a full period
            // away, so the catch-up rate is legitimately above the average month.)
            if (inWindow && ymd(nextDue) >= ymd(NOW) && ['quarterly', 'semi_annual', 'yearly'].includes(cadence) && Number.isFinite(c.remaining) === false
                && out.monthly > out.steadyMonthly * 1.011 + 0.011) {
                failures.push(`${tag} renewal in the window still planned at ${out.monthly} vs average ${out.steadyMonthly}`);
            }
            if (cadence === 'once' && inWindow && out.monthly !== 0) failures.push(`${tag} one-off in the window planned monthly ${out.monthly}`);
        }
        expect(failures.slice(0, 8)).toEqual([]);
    });
});

// ─── allocatePotFunding / commitmentOccurrences ──────────────────────────────

describe('allocatePotFunding and commitmentOccurrences', () => {
    const occ = (amount: number, due: string, potId: string | null) => ({ amount, funded: 0, due, potId });

    it('does not mutate its input and spends each pot once', () => {
        const items = deepFreeze([occ(100, day(3), 'p'), occ(100, day(1), 'p'), occ(100, day(2), null)]);
        const out = allocatePotFunding(items, deepFreeze({ p: 150 }));
        expect(out.map(o => [o.amount, o.funded])).toEqual([[50, 50], [0, 100], [100, 0]]);
        expect(items[0]).toEqual(occ(100, day(3), 'p'));
    });

    it('ties on the same day go in list order', () => {
        const out = allocatePotFunding([occ(100, day(2), 'p'), occ(100, day(2), 'p')], { p: 100 });
        expect(out.map(o => o.funded)).toEqual([100, 0]);
    });

    it('a pot never covers more than the sum of what it is asked to fund', () => {
        const out = allocatePotFunding([occ(10, day(1), 'p'), occ(20, day(2), 'p')], { p: 1000 });
        expect(out.reduce((s, o) => s + o.funded, 0)).toBe(30);
    });

    it('pennies add up without float drift', () => {
        const out = allocatePotFunding([occ(0.1, day(1), 'p'), occ(0.2, day(2), 'p'), occ(0.3, day(3), 'p')], { p: 0.6 });
        expect(out.map(o => o.amount)).toEqual([0, 0, 0]);
        expect(out.reduce((s, o) => s + o.funded, 0)).toBeCloseTo(0.6, 9);
    });

    it('commitmentOccurrences drops fully covered occurrences and keeps the unfunded part', () => {
        const cs = [bill({ id: 'o:a', name: 'A', amount: 100, nextDue: day(1), fundingPotId: 'p' }), bill({ id: 'o:b', name: 'B', amount: 100, nextDue: day(2), fundingPotId: 'p' })];
        const out = commitmentOccurrences(cs, { p: 150 }, NOW, D(10));
        expect(out.map(o => [o.name, o.amount, o.funded])).toEqual([['B', 50, 50]]);
    });

    it('rawCommitmentOccurrences of a window ending today or earlier is empty', () => {
        const cs = [bill({ id: 'o:a', name: 'A', amount: 100, nextDue: day(0) })];
        expect(rawCommitmentOccurrences(cs, NOW, D(0))).toEqual([]);
        expect(rawCommitmentOccurrences(cs, NOW, D(-5))).toEqual([]);
    });

    it('a malformed due date, a zero or negative amount contribute no occurrence and do not throw', () => {
        const cs = [
            bill({ id: 'o:a', name: 'bad date', amount: 100, nextDue: '2026-02-30' }),
            bill({ id: 'o:b', name: 'zero', amount: 0, nextDue: day(2) }),
            bill({ id: 'o:c', name: 'negative', amount: -5, nextDue: day(2) }),
            bill({ id: 'o:d', name: 'nan', amount: NaN, nextDue: day(2) }),
        ];
        expect(rawCommitmentOccurrences(cs, NOW, D(30))).toEqual([]);
    });
});

// ─── Through planBudgetFromSpending ──────────────────────────────────────────

describe('planBudgetFromSpending: the window, the note and the payday', () => {
    const rent = (extra: Partial<ObligationRow> = {}) => obligation({ id: 'o1', name: 'Rent', total_amount: 800, next_due_date: day(5), ...extra } as Parameters<typeof obligation>[0]);

    it('no payday: a 30-day window, said as such', () => {
        const p = plan(makeInputs({ obligations: [rent()], cash: 5000 }));
        expect(p.window).toMatchObject({ from: day(0), until: day(30), untilIsPayday: false });
        expect(p.windowNote!.text).toBe(BUDGET_PLAN_NOTES.windowFits30);
    });

    it('a stale payday (yesterday) is treated as no payday', () => {
        const p = plan(makeInputs({ obligations: [rent()], cash: 5000, payday: day(-1) }));
        expect(p.window).toMatchObject({ until: day(30), untilIsPayday: false });
        expect(p.windowNote!.text).toBe(BUDGET_PLAN_NOTES.windowFits30);
    });

    it('payday tomorrow: only today\'s bills are in a one-day window, essentials for one day', () => {
        const p = plan(makeInputs({
            obligations: [rent({ next_due_date: day(0) }), obligation({ id: 'o2', name: 'Later', total_amount: 50, next_due_date: day(1) })],
            cash: 5000, payday: day(1),
        }));
        expect(p.window).toMatchObject({ until: day(1), untilIsPayday: true });
        expect(p.window.items.map(i => i.name)).toEqual(['Rent']);
        expect(p.window.essentials).toBeLessThan(40);
    });

    it('a malformed payday string reaches the planner as no payday', () => {
        for (const bad of ['soon', '2026-02-30', '']) {
            const p = plan(makeInputs({ obligations: [rent()], cash: 5000, payday: bad }));
            expect(p.window.untilIsPayday).toBe(false);
            expect(p.window.until).toBe(day(30));
        }
    });

    it('a bill due on payday is not before payday, and an irregular one then belongs to the monthly plan', () => {
        const p = plan(makeInputs({
            obligations: [
                obligation({ id: 'o1', name: 'Rent', total_amount: 800, next_due_date: day(10) }),
                obligation({ id: 'o2', name: 'Insurance', total_amount: 1200, frequency: 'yearly', next_due_date: day(10) }),
            ],
            cash: 5000, payday: day(10),
        }));
        expect(p.window.items).toEqual([]);
        const ins = p.commitments.find(c => c.name === 'Insurance')!;
        expect(ins.monthly).toBe(1200); // due on payday: the whole bill is this month's saving (catch-up rule)
        expect(p.commitments.find(c => c.name === 'Rent')!.monthly).toBe(800);
    });

    it('a weekly bill is in the window once per week, and the window total matches', () => {
        const p = plan(makeInputs({
            obligations: [obligation({ id: 'o1', name: 'Cleaner', total_amount: 40, frequency: 'weekly', next_due_date: day(1) })],
            cash: 5000, payday: day(22),
        }));
        expect(p.window.items.map(i => i.due)).toEqual([day(1), day(8), day(15)]);
        expect(p.window.billsDue).toBe(120);
    });

    it('a legacy recurring payment that is overdue is held on today once, not once per missed month', () => {
        const p = plan(makeInputs({
            recurring: [{ id: 'r1', name: 'Parking', amount: 60, frequency: 'monthly', next_due_date: day(-75), source: 'manual' }],
            cash: 5000, payday: day(10),
        }));
        expect(p.window.items.map(i => [i.name, i.due, i.amount])).toEqual([['Parking', day(0), 60]]);
    });

    it('an overdue planned expense is held on today', () => {
        const p = plan(makeInputs({
            planned: [{ id: 'p1', label: 'Deposit', direction: 'expense', source: 'other', amount: 300, currency_code: 'GBP', due_date: day(-9), status: 'planned' }],
            cash: 5000, payday: day(10),
        }));
        expect(p.window.items.map(i => [i.name, i.due, i.amount])).toEqual([['Deposit', day(0), 300]]);
    });

    it('a pot-funded renewal: partly, fully and over-funded, the window never takes the pot out of cash too', () => {
        const run = (locked: number) => plan(makeInputs({
            obligations: [obligation({ id: 'o1', name: 'Car insurance', total_amount: 1200, frequency: 'yearly', next_due_date: day(6), associated_pot_id: 'pot1' })],
            pots: [{ id: 'pot1', amount_locked: locked }],
            cash: 1000, payday: day(20),
        })).window;
        expect(run(900)).toMatchObject({ billsDue: 300, potFunded: 900 });
        expect(run(1200)).toMatchObject({ billsDue: 0, potFunded: 1200, shortfall: null });
        expect(run(5000)).toMatchObject({ billsDue: 0, potFunded: 1200 });
        const w = run(900);
        expect(w.left).toBeCloseTo(1000 - 300 - w.essentials, 2);
    });

    it('a pot shared by an obligation and a subscription (a duplicate of it) is spent once in the window', () => {
        const p = plan(makeInputs({
            obligations: [obligation({ id: 'o1', name: 'Netflix', total_amount: 20, next_due_date: day(3), associated_pot_id: 'pot1' })],
            subscriptions: [subscription({ id: 's1', name: 'Netflix', amount: 20, next_billing_date: day(3) })],
            pots: [{ id: 'pot1', amount_locked: 15 }],
            cash: 500, payday: day(10),
        }));
        expect(p.window.items).toEqual([expect.objectContaining({ name: 'Netflix', amount: 5, funded: 15 })]);
        expect(p.window.potFunded).toBe(15);
    });

    it('one BNPL installment left: £50 once, on its date, with nothing after payday', () => {
        const bnpl = subscription({ id: 'k1', name: 'Klarna', amount: 50, cycle: 'weekly', next_billing_date: day(3), is_bnpl: true, bnpl_installment_count: 4, bnpl_installments_paid: 3 });
        const p = plan(makeInputs({ subscriptions: [bnpl], cash: 1500, payday: day(60) }));
        expect(p.window.items.map(i => [i.name, i.due, i.amount])).toEqual([['Klarna', day(3), 50]]);
    });

    it('a EUR subscription is converted for the window at the rate used for the build', () => {
        const p = plan(makeInputs({
            subscriptions: [subscription({ id: 's1', name: 'Cloud', amount: 20, currency_code: 'EUR', next_billing_date: day(4) })],
            rates: [['EUR', 0.86]], cash: 500, payday: day(10),
        }));
        expect(p.window.items.map(i => [i.name, i.amount])).toEqual([['Cloud', 17.2]]);
        expect(p.validated).toBe(true);
    });

    it('a subscription filed under Savings is money put aside, so it is not a bill before payday', () => {
        const p = plan(makeInputs({
            subscriptions: [subscription({ id: 's1', name: 'Round-ups', amount: 100, category: 'Savings', next_billing_date: day(3) })],
            cash: 500, payday: day(10),
        }));
        // QUESTION (low): the £100 does leave spendable money before payday.
        expect(p.window.items).toEqual([]);
    });

    it('cash unknown: no left, no shortfall, and the note asks for the balance (never claims a fit)', () => {
        const p = plan(makeInputs({ obligations: [rent()], cash: null, payday: day(15) }));
        expect(p.window).toMatchObject({ cash: null, left: null, shortfall: null });
        expect(p.windowNote!.text).toBe(BUDGET_PLAN_NOTES.windowNoCash);
        expect(p.windowNote!.tokens).toEqual({ '{bills}': '£800' });
    });

    it('cash unknown and nothing due: no window note at all', () => {
        const p = plan(makeInputs({ cash: null, payday: day(15) }));
        expect(p.windowNote).toBeNull();
    });

    it('cash unknown without a payday uses the 30-day wording', () => {
        const p = plan(makeInputs({ obligations: [rent()], cash: null }));
        expect(p.windowNote!.text).toBe(BUDGET_PLAN_NOTES.windowNoCash30);
    });

    it('£0 in hand with a bill before payday is short, named, and not described as fitting', () => {
        const p = plan(makeInputs({ obligations: [rent()], cash: 0, payday: day(15) }));
        expect(p.window.shortfall).toMatchObject({ date: day(5), name: 'Rent' });
        expect(p.windowNote!.text).toBe(BUDGET_PLAN_NOTES.windowShortNamed);
        const text = noteText(p)!;
        expect(text).toContain(day(5));
        expect(text).toContain('Rent');
        expect(text).not.toMatch(BAD_TEXT);
    });

    it('a bill with a blank name falls back to the unnamed shortfall sentence, with its amount', () => {
        const p = plan(makeInputs({ obligations: [rent({ name: '   ' })], cash: 100, payday: day(15) }));
        expect(p.window.shortfall).not.toBeNull();
        expect(p.windowNote!.text).toBe(BUDGET_PLAN_NOTES.windowShort);
        expect(noteText(p)).not.toMatch(BAD_TEXT);
    });

    it('a bill name that looks like a template token is printed as typed, not filled', () => {
        for (const name of ['Rent {left}', '{amount} club', 'Cash $& $$ $1', 'Fish & {date}']) {
            const p = plan(makeInputs({ obligations: [rent({ name })], cash: 0, payday: day(15) }));
            expect(noteText(p)).toContain(name);
        }
    });

    it('every window sentence fills completely: no {token}, NaN, undefined, Infinity or negative zero', () => {
        const base = (cash: number | null, payday: string | null, bills = true) =>
            plan(makeInputs({ obligations: bills ? [rent()] : [], cash, payday }));
        const probe = base(5000, day(15));
        const cashNeeded = probe.window.billsDue + probe.window.essentials;
        const withPay = (c: number | null) => base(c, day(15));
        const without = (c: number | null) => base(c, null);
        const seen = new Map<string, string>();
        const record = (label: string, p: ReturnType<typeof plan>) => {
            expect(p.status).toBe('ready');
            const text = noteText(p);
            expect(text).not.toBeNull();
            expect(text).not.toMatch(BAD_TEXT);
            seen.set(p.windowNote!.text, label);
        };
        record('fits', withPay(5000));
        record('fits30', without(5000));
        record('tight', withPay(cashNeeded + 0.4));
        record('tight30', without(plan(makeInputs({ obligations: [rent()], cash: 5000 })).window.billsDue + plan(makeInputs({ obligations: [rent()], cash: 5000 })).window.essentials + 0.4));
        record('shortNamed', withPay(0));
        record('shortNamed30', without(0));
        record('short', plan(makeInputs({ cash: 1, payday: day(15) })));
        record('short30', plan(makeInputs({ cash: 1 })));
        record('noCash', withPay(null));
        record('noCash30', without(null));
        expect([...seen.keys()].sort()).toEqual([
            BUDGET_PLAN_NOTES.windowFits, BUDGET_PLAN_NOTES.windowFits30, BUDGET_PLAN_NOTES.windowTight, BUDGET_PLAN_NOTES.windowTight30,
            BUDGET_PLAN_NOTES.windowShortNamed, BUDGET_PLAN_NOTES.windowShortNamed30, BUDGET_PLAN_NOTES.windowShort, BUDGET_PLAN_NOTES.windowShort30,
            BUDGET_PLAN_NOTES.windowNoCash, BUDGET_PLAN_NOTES.windowNoCash30,
        ].sort());
    });

    it('the "fits" sentence says what the window holds: cash, bills, essentials and the remainder agree', () => {
        const p = plan(makeInputs({ obligations: [rent()], cash: 3000, payday: day(15) }));
        const t = p.windowNote!.tokens!;
        const num = (s: string) => Number(s.replace(/[^0-9.]/g, ''));
        expect(num(t['{cash}'])).toBe(3000);
        expect(num(t['{bills}'])).toBe(p.window.billsDue);
        expect(num(t['{left}'])).toBe(p.window.left);
        expect(Math.abs(num(t['{cash}']) - num(t['{bills}']) - num(t['{essentials}']) - num(t['{left}']))).toBeLessThanOrEqual(0.5);
    });

    it('left under £1 is "tight", never "leaving £0"', () => {
        const probe = plan(makeInputs({ obligations: [rent()], cash: 5000, payday: day(15) }));
        const p = plan(makeInputs({ obligations: [rent()], cash: probe.window.billsDue + probe.window.essentials + 0.4, payday: day(15) }));
        expect(p.window.left!).toBeGreaterThanOrEqual(0);
        expect(p.window.left!).toBeLessThan(1);
        expect(p.windowNote!.text).toBe(BUDGET_PLAN_NOTES.windowTight);
    });

    it('exactly enough: no shortfall and the tight sentence', () => {
        const probe = plan(makeInputs({ obligations: [rent()], cash: 5000, payday: day(15) }));
        const cash = roundMoney(probe.window.billsDue + probe.window.essentials, 'GBP');
        const p = plan(makeInputs({ obligations: [rent()], cash, payday: day(15) }));
        expect(p.window.shortfall).toBeNull();
        expect(p.windowNote!.text).toBe(BUDGET_PLAN_NOTES.windowTight);
    });

    // ── unresolved bills: no claim that the plan fits ──

    const fitsClaims = (p: ReturnType<typeof plan>) => [
        ...(p.windowNote && FITS_OR_TIGHT.has(p.windowNote.text) ? ['window'] : []),
        ...p.adviceParts.filter(a => a.text === BUILD_FROM_SPENDING_NOTES.fits || a.text === BUILD_FROM_SPENDING_NOTES.spare).map(() => 'advice'),
    ];

    it('a EUR subscription with no exchange rate: not validated, named, and no "fits" or "spare" claim anywhere', () => {
        const p = plan(makeInputs({
            subscriptions: [subscription({ id: 's1', name: 'Cloud', amount: 20, currency_code: 'EUR', next_billing_date: day(4) })],
            obligations: [rent()], cash: 9000, payday: day(15),
        }));
        expect(p.status).toBe('ready');
        expect(p.validated).toBe(false);
        expect(p.unresolved).toEqual([expect.objectContaining({ name: 'Cloud', reason: 'needs_exchange_rate' })]);
        expect(p.checks.map(c => c.text)).toContain(BUDGET_PLAN_NOTES.needsChecking);
        expect(fitsClaims(p)).toEqual([]);
    });

    it('a foreign legacy recurring bill with no rate is the same: no fit claim', () => {
        const p = plan(makeInputs({
            recurring: [{ id: 'r1', name: 'Storage', amount: 15, frequency: 'monthly', next_due_date: day(4), currency_code: 'USD', source: 'manual' }],
            cash: 9000, payday: day(15),
        }));
        expect(p.validated).toBe(false);
        expect(fitsClaims(p)).toEqual([]);
    });

    it('a bill with an amount but no due date is named, the plan is not validated, and nothing claims it fits', () => {
        const p = plan(makeInputs({ obligations: [rent({ next_due_date: null })], cash: 9000, payday: day(15) }));
        expect(p.validated).toBe(false);
        expect(p.checks.map(c => c.text)).toContain(BUDGET_PLAN_NOTES.noDueDate);
        expect(fitsClaims(p)).toEqual([]);
    });

    // FINDING 2 (medium): lib/budgetInputs.ts collectCommitments says it names each
    // "unconvertible or undated bill", but subscriptionCommitments
    // (lib/commitmentInventory.ts:316) silently skips an active subscription whose
    // next_billing_date is missing or unreadable. Obligations and recurring rows
    // with no date ARE named. The subscription is not in the monthly plan, not in the
    // window, not in `unresolved`, and the plan is validated: "fits" is claimed.
    it('an active subscription with an amount but no usable date is named like an undated obligation', () => {
        for (const date of [null, undefined, '', 'not a date', '2026-02-30']) {
            const p = plan(makeInputs({
                subscriptions: [subscription({ id: 's1', name: 'Gym', amount: 40, next_billing_date: date as never })],
                cash: 9000, payday: day(15),
            }));
            expect({ date, validated: p.validated, claims: fitsClaims(p) }).toEqual({ date, validated: false, claims: [] });
        }
    });

    it('a shortfall is still reported when a bill is unresolved (what is known is not hidden)', () => {
        const p = plan(makeInputs({
            subscriptions: [subscription({ id: 's1', name: 'Cloud', amount: 20, currency_code: 'EUR', next_billing_date: day(4) })],
            obligations: [rent()], cash: 100, payday: day(15),
        }));
        expect(p.validated).toBe(false);
        expect(p.windowNote!.text).toBe(BUDGET_PLAN_NOTES.windowShortNamed);
    });

    it('with an unresolved bill and no balance, the note still asks for the balance, not "all clear"', () => {
        const p = plan(makeInputs({
            subscriptions: [subscription({ id: 's1', name: 'Cloud', amount: 20, currency_code: 'EUR', next_billing_date: day(4) })],
            obligations: [rent()], cash: null, payday: day(15),
        }));
        expect(fitsClaims(p)).toEqual([]);
    });

    // ── everyday costs and the other statuses ──

    // FINDING 3 (medium): with too little history for everyday limits ("bills only"),
    // every everyday limit is £0, so the window prices essentials at £0 and the note
    // says "about £0 for essentials, leaving <cash minus bills>". That is a claim
    // built on an essentials figure the plan itself says it does not have
    // (lib/budgetPlan.ts:183-185 empties byCategory, :215 sums the resulting £0 limits,
    // :253-256 prints the "fits" sentence).
    it('a bills-only plan (no history for everyday limits) does not claim "about £0 for essentials, leaving …"', () => {
        const p = plan(makeInputs({
            transactions: [spend('2026-10-20', 'Food', 12, 'Cafe')],
            obligations: [rent()], cash: 3000, payday: day(15),
        }));
        expect(p.adviceParts[0].text).toBe(BUDGET_PLAN_NOTES.billsOnly);
        const text = noteText(p) ?? '';
        expect(text).not.toMatch(/about £0 for essentials/);
    });

    it('over income: no window sentence is shown (the limits are not offered)', () => {
        const p = plan(makeInputs({
            obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 2500, next_due_date: day(5) }), obligation({ id: 'o2', name: 'Loan', total_amount: 900, next_due_date: day(7) })],
            cash: 9999, payday: day(15),
        }), { monthlyIncome: 1500 });
        expect(p.status).toBe('over_income');
        expect(p.windowNote).toBeNull();
        expect(p.limits).toBeNull();
    });

    it('everyday essentials in the window come from the limits above the bills, not the bills themselves', () => {
        const p = plan(makeInputs({ obligations: [rent({ name: 'Flat payment' })], cash: 5000, payday: day(31) }));
        const needsEssential = CATEGORY_NAMES
            .filter(c => ['Housing', 'Bills', 'Transport', 'Health', 'Food'].includes(c))
            .reduce((s, c) => s + Math.max(0, (p.limits![c] ?? 0) - (p.committedMonthly[c] ?? 0)), 0);
        expect(p.window.essentials).toBeCloseTo((needsEssential / 30.44) * 31, 0);
    });

    it('income planned or expected before payday is never counted as money in hand', () => {
        const income: PlannedCashflow = { id: 'in1', label: 'Student finance', direction: 'income', source: 'student_finance', amount: 2000, currency_code: 'GBP', due_date: day(2), status: 'planned' };
        const bills = [obligation({ id: 'o1', name: 'Rent', total_amount: 500, next_due_date: day(5) })];
        const without = plan(makeInputs({ obligations: bills, cash: 100, payday: day(10) }));
        const withIncome = plan(makeInputs({ obligations: bills, planned: [income], cash: 100, payday: day(10) }));
        expect(withIncome.window.cash).toBe(100);
        expect(withIncome.window.shortfall).toEqual(without.window.shortfall);
        expect(withIncome.window.items).toEqual(without.window.items);
        expect(withIncome.windowNote!.text).toBe(BUDGET_PLAN_NOTES.windowShortNamed);
    });

    it('a profile income figure does not change the money in hand or the bills in the window', () => {
        const bills = [obligation({ id: 'o1', name: 'Rent', total_amount: 500, next_due_date: day(5) })];
        const low = plan(makeInputs({ obligations: bills, cash: 100, payday: day(10) }), { monthlyIncome: 1500 });
        const high = plan(makeInputs({ obligations: bills, cash: 100, payday: day(10) }), { monthlyIncome: 9000 });
        expect(low.window.cash).toBe(high.window.cash);
        expect(low.window.items).toEqual(high.window.items);
        expect(low.window.shortfall).toMatchObject({ date: day(5), name: 'Rent' });
        expect(high.window.shortfall).toMatchObject({ date: day(5), name: 'Rent' });
    });

    it('Build and Rebalance split every bill at the same payday: same window end, same monthly amounts', () => {
        const inputs = makeInputs({
            obligations: [obligation({ id: 'o1', name: 'Insurance', total_amount: 1200, frequency: 'yearly', next_due_date: day(14) }), rent()],
            payday: day(10),
        });
        const rebalance = budgetCommitmentsFromInputs(inputs);
        const build = plan(inputs);
        expect(ymd(rebalance.windowEnd)).toBe(build.window.until);
        expect(rebalance.untilIsPayday).toBe(build.window.untilIsPayday);
        expect(rebalance.commitments.map(c => [c.id, c.monthly])).toEqual(build.commitments.map(c => [c.id, c.monthly]));
        // Just after payday: the whole renewal is this month's saving; both agree.
        expect(build.commitments.find(c => c.name === 'Insurance')!.monthly).toBe(1200);
    });

    // ── purity ──

    it('is deterministic and does not touch its inputs (frozen inputs, same answer twice)', () => {
        const inputs = deepFreeze(makeInputs({
            obligations: [rent(), obligation({ id: 'o2', name: 'Car', total_amount: 1200, frequency: 'yearly', next_due_date: day(6), associated_pot_id: 'pot1' })],
            subscriptions: [subscription({ id: 's1', name: 'Cloud', amount: 20, currency_code: 'EUR', next_billing_date: day(4) })],
            pots: [{ id: 'pot1', amount_locked: 900 }], rates: [['EUR', 0.86]], cash: 1500, payday: day(15),
        }));
        const one = plan(inputs);
        const two = plan(inputs);
        expect(JSON.stringify(one)).toEqual(JSON.stringify(two));
    });

    it('garbage income and goal figures do not put NaN into the window or the limits', () => {
        for (const [monthlyIncome, monthlyGoalsNeed] of [[NaN, 0], [3000, NaN], [-500, -500], [0, 0]] as const) {
            const p = plan(makeInputs({ obligations: [rent()], cash: 1000, payday: day(15) }), { monthlyIncome, monthlyGoalsNeed });
            expect({ monthlyIncome, monthlyGoalsNeed, bad: nonFinite({ w: p.window, l: p.limits }) }).toEqual({ monthlyIncome, monthlyGoalsNeed, bad: [] });
        }
    });

    it('the 25 Oct 2026 clock change: a window from 23 Oct to a 27 Oct payday has four whole days of bills and essentials', () => {
        const now = L(2026, 10, 23, 12);
        const p = plan(makeInputs({
            now,
            obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 500, next_due_date: '2026-10-25' }), obligation({ id: 'o2', name: 'Water', total_amount: 30, next_due_date: '2026-10-27' })],
            cash: 5000, payday: '2026-10-27',
        }));
        expect(p.window).toMatchObject({ from: '2026-10-23', until: '2026-10-27', untilIsPayday: true });
        expect(p.window.items.map(i => i.name)).toEqual(['Rent']);
    });

    // FINDING 4 (low, shows only when the zone is not UTC, e.g. TZ=Europe/London):
    // "{currency} converted at {rate}, checked {date}" prints the UTC date of `now`
    // (lib/budgetPlan.ts:331 ratesCheckedAt.slice(0, 10), set at lib/budgetInputs.ts:706
    // from now.toISOString()), the day before the local
    // date in the first hours of a local day east of UTC (00:30 BST on 15 Jul).
    it('the exchange-rate evidence line is dated with the local day, not the UTC day', () => {
        const now = L(2026, 7, 15, 0, 30);
        const p = plan(makeInputs({
            now,
            subscriptions: [subscription({ id: 's1', name: 'Cloud', amount: 20, currency_code: 'EUR', next_billing_date: '2026-07-20' })],
            rates: [['EUR', 0.86]],
        }));
        const line = p.evidence.find(e => e.text === BUDGET_PLAN_NOTES.evidenceRate)!;
        expect(line.tokens!['{date}']).toBe(ymd(now));
    });
});

// ─── The payday the loader hands to the window ───────────────────────────────

interface Call { table: string; ops: [string, unknown[]][] }
function fakeClient(tables: Record<string, { data?: unknown; error?: { message: string; code?: string } | null }>) {
    return {
        from(table: string) {
            const call: Call = { table, ops: [] };
            const spec = tables[table] ?? { data: [] };
            const result = () => Promise.resolve({ data: spec.error ? null : spec.data ?? [], error: spec.error ?? null });
            const q: Record<string, unknown> = {};
            for (const op of ['select', 'eq', 'gte', 'lte', 'order', 'range', 'or', 'is']) {
                q[op] = (...args: unknown[]) => { call.ops.push([op, args]); return q; };
            }
            q.maybeSingle = () => result();
            q.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => result().then(resolve, reject);
            return q;
        },
    };
}
const loadWith = (profile: Record<string, unknown> | null, now: Date = NOW) =>
    loadBudgetBuildInputs(fakeClient({ profiles: { data: profile } }), 'u1', { now, homeCurrency: 'GBP', getRate: async () => 1 });

describe('loadBudgetBuildInputs: the payday it gives the window', () => {
    const monthly = (extra: Record<string, unknown> = {}) => ({ pay_frequency: 'monthly', pay_day: 25, next_payday: '2026-11-25', working_days_only: false, manual_wallet_balance: 100, ...extra });

    it('a monthly payday ahead is the window end', async () => {
        expect((await loadWith(monthly())).payday).toBe('2026-11-25');
    });

    it('no profile row, or a profile with no payday at all: no payday (the 30-day fallback is not a payday)', async () => {
        expect((await loadWith(null)).payday).toBeNull();
        expect((await loadWith({ pay_frequency: 'monthly', pay_day: null, next_payday: null })).payday).toBeNull();
    });

    it('a stale next_payday rolls to the real next payday, never to yesterday', async () => {
        const inputs = await loadWith(monthly({ next_payday: '2026-10-25' }));
        expect(inputs.payday).toBe('2026-11-25');
        expect(inputs.payday! > ymd(NOW)).toBe(true);
    });

    it('payday today: the next payday is a month away, not today', async () => {
        const inputs = await loadWith(monthly({ pay_day: 30, next_payday: '2026-10-30' }));
        expect(inputs.payday).toBe('2026-11-30');
    });

    it('a weekly payer: a window of at most a week', async () => {
        const inputs = await loadWith({ pay_frequency: 'weekly', next_payday: day(3), pay_day: null });
        expect(inputs.payday).toBe(day(3));
        const stale = await loadWith({ pay_frequency: 'weekly', next_payday: day(-10), pay_day: null });
        expect(stale.payday! > day(0) && stale.payday! <= day(7)).toBe(true);
    });

    // FINDING 5 (medium): an irregular-income user has no payday. The loader's
    // comment says "the calendar-month fallback is not a payday", but when a
    // leftover pay_day / next_payday sits on the profile (profile/income.tsx clears
    // them on save; other writers may not), getPayCycle answers its synthetic
    // "1st of next month" cycle and the window is announced as "Before payday on 1 Nov"
    // (lib/budgetInputs.ts:694: the gate is `next_payday || pay_day`, not the frequency).
    it('an irregular-income profile that still holds a leftover payday has no payday', async () => {
        // 'other' is not irregular in the app's own rule (utils/paydayLogic isIrregularFrequency).
        for (const frequency of ['irregular', 'ondemand']) {
            const inputs = await loadWith({ pay_frequency: frequency, pay_day: 15, next_payday: '2026-11-15' });
            expect({ frequency, payday: inputs.payday }).toEqual({ frequency, payday: null });
        }
    });

    it('an irregular-income profile with no payday columns has no payday', async () => {
        expect((await loadWith({ pay_frequency: 'irregular', pay_day: null, next_payday: null })).payday).toBeNull();
    });

    it('a profile that cannot be read leaves the payday and the balance unknown, and the window says so', async () => {
        const inputs = await loadBudgetBuildInputs(fakeClient({ profiles: { error: { message: 'offline' } } }), 'u1', { now: NOW, homeCurrency: 'GBP', getRate: async () => 1 });
        expect(inputs.payday).toBeNull();
        const p = plan({ ...inputs, sources: { ...inputs.sources, obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 800, next_due_date: day(5) })] } });
        expect(p.window.untilIsPayday).toBe(false);
        expect(p.window.left).toBeNull();
    });
});

// ─── Seeded property tests ───────────────────────────────────────────────────

type Cadence = Commitment['cadence'];
const CADENCES: Cadence[] = ['once', 'weekly', 'biweekly', 'monthly', 'quarterly', 'semi_annual', 'yearly'];

function randomCommitments(rnd: () => number, now: Date) {
    const commitments: Commitment[] = [];
    const n = int(rnd, 0, 7);
    for (let i = 0; i < n; i++) {
        const cadence = pick(rnd, CADENCES);
        const nextDue = D(int(rnd, -45, 70), now);
        commitments.push(bill({
            id: `o:${i}`, name: `Bill ${i}`, amount: int(rnd, 1, 150000) / 100, cadence, nextDue: ymd(nextDue),
            billingDay: rnd() < 0.2 ? 31 : nextDue.getDate(),
            remaining: cadence === 'once' ? 1 : rnd() < 0.25 ? int(rnd, 1, 6) : Infinity,
            holdOverdue: rnd() < 0.7,
            fundingPotId: rnd() < 0.4 ? pick(rnd, ['p1', 'p2', 'p3']) : null,
        }));
    }
    const funding: Record<string, number> = {};
    for (const id of ['p1', 'p2', 'p3']) if (rnd() < 0.7) funding[id] = int(rnd, 0, 150000) / 100;
    return { commitments, funding };
}

describe('buildPaymentWindow: invariants over 500 seeded random windows', () => {
    it('items are dated, ordered and inside the window; money adds up; the shortfall matches a day-by-day walk', () => {
        const rnd = mulberry32(0x5EED_0001);
        const failures: string[] = [];
        const check = (ok: boolean, msg: string) => { if (!ok && failures.length < 12) failures.push(msg); };
        for (let n = 0; n < 500; n++) {
            const now = L(2026, int(rnd, 1, 12), int(rnd, 1, 28), int(rnd, 0, 23), int(rnd, 0, 59));
            const { commitments, funding } = randomCommitments(rnd, now);
            const days = int(rnd, 0, 75);
            const until = D(days, now);
            const cash = rnd() < 0.1 ? null : rnd() < 0.1 ? 0 : int(rnd, -30000, 400000) / 100;
            const essentialMonthly = rnd() < 0.2 ? 0 : int(rnd, 0, 200000) / 100;
            const homeCurrency = rnd() < 0.15 ? 'OMR' : 'GBP';
            deepFreeze(commitments); deepFreeze(funding);
            const args = { commitments, funding, now, until, untilIsPayday: true, cash, essentialMonthly, homeCurrency };
            const w = buildPaymentWindow(args);
            const tag = `#${n} ${JSON.stringify({ now: now.toISOString(), days, cash, essentialMonthly, homeCurrency })}`;
            const unit = homeCurrency === 'OMR' ? 0.001 : 0.01;

            check(JSON.stringify(buildPaymentWindow(args)) === JSON.stringify(w), `${tag} not deterministic`);
            check(nonFinite(w).length === 0, `${tag} non-finite ${nonFinite(w)}`);
            check(w.from === ymd(midnight(now)) && w.until === ymd(until), `${tag} from/until strings`);

            // Items: ordered, in the window, never negative, each one a real bill.
            const todayStr = ymd(midnight(now));
            let prev = '';
            for (const item of w.items) {
                check(item.due >= prev, `${tag} items out of order at ${item.due}`);
                prev = item.due;
                check(item.due >= todayStr && item.due < w.until, `${tag} item ${item.name} on ${item.due} outside [${todayStr}, ${w.until})`);
                check(item.amount >= 0 && item.funded >= 0, `${tag} negative item ${JSON.stringify(item)}`);
                const c = commitments.find(x => x.id === item.commitmentId);
                check(!!c && Math.abs(item.amount + item.funded - c.amount) <= unit + 1e-9, `${tag} item ${JSON.stringify(item)} is not ${c?.amount} split into due + funded`);
            }
            if (days === 0) check(w.items.length === 0 && w.essentials === 0, `${tag} zero-day window has content`);

            // Pots: spent once, earliest first, never beyond their balance.
            const spent: Record<string, number> = {};
            const exhausted = new Set<string>();
            for (const item of w.items) {
                const pot = commitments.find(x => x.id === item.commitmentId)?.fundingPotId;
                if (!pot) { check(item.funded === 0, `${tag} unfunded bill got pot money`); continue; }
                spent[pot] = (spent[pot] ?? 0) + item.funded;
                if (exhausted.has(pot)) check(item.funded === 0, `${tag} pot ${pot} funded ${item.name} after running dry`);
                if (item.amount > 0) exhausted.add(pot);
            }
            for (const [pot, total] of Object.entries(spent)) check(total <= (funding[pot] ?? 0) + unit * 2, `${tag} pot ${pot} spent ${total} of ${funding[pot]}`);

            // Totals and the formula.
            const sumAmount = w.items.reduce((s, i) => s + i.amount, 0);
            const sumFunded = w.items.reduce((s, i) => s + i.funded, 0);
            check(Math.abs(w.billsDue - sumAmount) <= unit, `${tag} billsDue ${w.billsDue} vs ${sumAmount}`);
            check(Math.abs(w.potFunded - sumFunded) <= unit, `${tag} potFunded ${w.potFunded} vs ${sumFunded}`);
            const perDay = essentialMonthly / 30.44;
            check(Math.abs(w.essentials - perDay * days) <= unit / 2 + 1e-9, `${tag} essentials ${w.essentials} vs ${perDay * days}`);
            check(w.cash === (cash == null ? null : roundMoney(cash, homeCurrency)), `${tag} cash echo`);
            if (cash == null) {
                check(w.left === null && w.shortfall === null, `${tag} unknown cash produced left/shortfall`);
                continue;
            }
            check(w.left !== null && Math.abs(w.left - (cash - w.billsDue - w.essentials)) <= unit + 1e-9, `${tag} left ${w.left} vs ${cash - w.billsDue - w.essentials}`);

            // Shortfall <=> left < 0 (to within half a minor unit), and it sits in the window.
            const tol = unit / 2;
            const left = w.left!;
            if (left < -tol - 1e-9) check(w.shortfall !== null && w.shortfall.amount > 0, `${tag} left ${left} but no shortfall`);
            if (left > unit) check(w.shortfall === null, `${tag} left ${left} but shortfall ${JSON.stringify(w.shortfall)}`);
            if (w.shortfall) {
                check(w.shortfall.amount > 0, `${tag} non-positive shortfall`);
                check(w.shortfall.date >= todayStr && w.shortfall.date < w.until, `${tag} shortfall date ${w.shortfall.date} outside window`);
                if (w.shortfall.name !== null) check(w.items.some(i => i.due === w.shortfall!.date && i.name === w.shortfall!.name && i.amount > 0), `${tag} shortfall names ${w.shortfall.name} which is not due ${w.shortfall.date}`);
            }

            // Reference walk: each day spend a day of essentials, then pay that day's bills in order.
            let balance = cash;
            let firstFail: { date: string; amount: number } | null = null;
            const byDay = new Map<string, typeof w.items>();
            for (const item of w.items) byDay.set(item.due, [...(byDay.get(item.due) ?? []), item]);
            for (let d = 0; d < days && !firstFail; d++) {
                balance -= perDay;
                for (const item of byDay.get(ymd(D(d, now))) ?? []) {
                    balance -= item.amount;
                    if (item.amount > 0 && balance < -tol - 1e-6 && !firstFail) firstFail = { date: item.due, amount: -balance };
                }
            }
            if (firstFail) {
                check(w.shortfall !== null && w.shortfall.date === firstFail.date && Math.abs(w.shortfall.amount - firstFail.amount) <= unit * 1.5,
                    `${tag} shortfall ${JSON.stringify(w.shortfall)} vs walk ${JSON.stringify(firstFail)}`);
            } else if (w.shortfall && w.shortfall.name !== null) {
                // The code named a bill the walk says was covered: only a rounding edge can explain that.
                check(Math.abs(w.shortfall.amount) <= unit * 1.5, `${tag} named shortfall ${JSON.stringify(w.shortfall)} but the walk never goes under`);
            }
        }
        expect(failures).toEqual([]);
    });

    it('a window that fits exactly (cash = bills + essentials, to the penny) is never short', () => {
        const rnd = mulberry32(0x5EED_0002);
        const failures: string[] = [];
        for (let n = 0; n < 300; n++) {
            const now = L(2026, int(rnd, 1, 12), int(rnd, 1, 28), 12);
            const { commitments, funding } = randomCommitments(rnd, now);
            const days = int(rnd, 1, 45);
            const essentialMonthly = int(rnd, 0, 150000) / 100;
            const base = buildPaymentWindow({ commitments, funding, now, until: D(days, now), untilIsPayday: true, cash: 0, essentialMonthly, homeCurrency: 'GBP' });
            const cash = roundMoney(base.billsDue + base.essentials, 'GBP');
            const w = buildPaymentWindow({ commitments, funding, now, until: D(days, now), untilIsPayday: true, cash, essentialMonthly, homeCurrency: 'GBP' });
            if (w.shortfall) failures.push(`#${n} cash=${cash} bills=${w.billsDue} ess=${w.essentials} left=${w.left} shortfall=${JSON.stringify(w.shortfall)}`);
        }
        expect(failures.slice(0, 8)).toEqual([]);
    });

    it('one penny less than exact is always short by about a penny', () => {
        const rnd = mulberry32(0x5EED_0003);
        const failures: string[] = [];
        for (let n = 0; n < 300; n++) {
            const now = L(2026, int(rnd, 1, 12), int(rnd, 1, 28), 12);
            const { commitments, funding } = randomCommitments(rnd, now);
            const days = int(rnd, 1, 45);
            const essentialMonthly = int(rnd, 0, 150000) / 100;
            const base = buildPaymentWindow({ commitments, funding, now, until: D(days, now), untilIsPayday: true, cash: 0, essentialMonthly, homeCurrency: 'GBP' });
            const cash = roundMoney(base.billsDue + base.essentials - 0.01, 'GBP');
            const w = buildPaymentWindow({ commitments, funding, now, until: D(days, now), untilIsPayday: true, cash, essentialMonthly, homeCurrency: 'GBP' });
            if (!w.shortfall || w.shortfall.amount > 0.03) failures.push(`#${n} cash=${cash} bills=${w.billsDue} ess=${w.essentials} left=${w.left} shortfall=${JSON.stringify(w.shortfall)}`);
        }
        expect(failures.slice(0, 8)).toEqual([]);
    });

    it('moving the clock within the same local day does not change the window', () => {
        const rnd = mulberry32(0x5EED_0004);
        const failures: string[] = [];
        for (let n = 0; n < 200; n++) {
            const month = int(rnd, 1, 12);
            const dayOfMonth = int(rnd, 1, 28);
            const { commitments, funding } = randomCommitments(rnd, L(2026, month, dayOfMonth));
            const run = (h: number, m: number, s: number, ms: number) => buildPaymentWindow({
                commitments, funding, now: L(2026, month, dayOfMonth, h, m, s, ms), until: L(2026, month, dayOfMonth + 9),
                untilIsPayday: true, cash: 321.5, essentialMonthly: 900, homeCurrency: 'GBP',
            });
            const a = JSON.stringify(run(0, 0, 0, 0));
            for (const [h, m, s, ms] of [[0, 0, 0, 1], [3, 15, 0, 0], [12, 0, 0, 0], [23, 59, 59, 999]]) {
                if (JSON.stringify(run(h, m, s, ms)) !== a) failures.push(`#${n} ${month}/${dayOfMonth} ${h}:${m}`);
            }
        }
        expect(failures.slice(0, 8)).toEqual([]);
    });
});

describe('planBudgetFromSpending: window invariants over 300 seeded random users', () => {
    function randomInputs(rnd: () => number): BudgetBuildInputs {
        const obligations: ObligationRow[] = [];
        const pots: PotRow[] = [];
        for (let i = 0; i < int(rnd, 0, 4); i++) {
            const pot = rnd() < 0.35 ? `pot${i}` : null;
            if (pot) pots.push({ id: pot, amount_locked: int(rnd, 0, 150000) / 100 });
            obligations.push(obligation({
                id: `o${i}`, name: `Bill ${i}`, total_amount: int(rnd, 500, 150000) / 100,
                frequency: pick(rnd, ['weekly', 'biweekly', 'monthly', 'quarterly', 'semi_annual', 'yearly', 'once-ish']),
                next_due_date: rnd() < 0.05 ? null : day(int(rnd, -40, 70)), associated_pot_id: pot,
            }));
        }
        const subscriptions = [];
        for (let i = 0; i < int(rnd, 0, 3); i++) {
            const bnpl = rnd() < 0.3;
            const count = int(rnd, 2, 6);
            subscriptions.push(subscription({
                id: `s${i}`, name: `Sub ${i}`, amount: int(rnd, 200, 8000) / 100, cycle: pick(rnd, ['weekly', 'biweekly', 'monthly', 'yearly']),
                next_billing_date: day(int(rnd, -35, 45)), is_bnpl: bnpl, bnpl_installment_count: bnpl ? count : null, bnpl_installments_paid: bnpl ? int(rnd, 0, count - 1) : null,
                currency_code: rnd() < 0.25 ? 'EUR' : null, category: pick(rnd, ['Subscriptions', 'Bills', 'Shopping']),
            }));
        }
        const planned: PlannedCashflow[] = [];
        if (rnd() < 0.4) planned.push({ id: 'pl1', label: 'Deposit', direction: 'expense', source: 'other', amount: int(rnd, 1000, 60000) / 100, currency_code: 'GBP', due_date: day(int(rnd, -10, 50)), status: 'planned' });
        const paydayChoice = rnd();
        return makeInputs({
            obligations, pots, subscriptions, planned,
            rates: rnd() < 0.7 ? [['EUR', 0.86]] : [],
            cash: rnd() < 0.15 ? null : rnd() < 0.08 ? 0 : int(rnd, -20000, 600000) / 100,
            payday: paydayChoice < 0.25 ? null : paydayChoice < 0.3 ? day(0) : paydayChoice < 0.35 ? day(-3) : day(int(rnd, 1, 60)),
        });
    }

    it('window, note and validation agree for every one', () => {
        const rnd = mulberry32(0x5EED_0005);
        const failures: string[] = [];
        const kinds = new Set<string>();
        const check = (ok: boolean, msg: string) => { if (!ok && failures.length < 12) failures.push(msg); };
        for (let n = 0; n < 300; n++) {
            const inputs = randomInputs(rnd);
            const opts = {
                monthlyIncome: pick(rnd, [1200, 2500, 3000, 6000]),
                currentBudgets: (rnd() < 0.4 ? { Food: int(rnd, 50, 400), Housing: int(rnd, 300, 1500) } : {}) as Record<string, number>,
            };
            const p = plan(inputs, opts);
            const w = p.window;
            const tag = `#${n} ${JSON.stringify({ cash: inputs.cash, payday: inputs.payday, status: p.status, validated: p.validated })}`;
            check(JSON.stringify(plan(inputs, opts)) === JSON.stringify(p), `${tag} not deterministic`);
            const bad = [...nonFinite(w), ...nonFinite(p.limits), ...nonFinite(p.committedMonthly), ...p.commitments.flatMap(c => nonFinite({ m: c.monthly, s: c.steadyMonthly }))];
            check(bad.length === 0, `${tag} non-finite ${bad}`);
            const paydayAhead = !!inputs.payday && inputs.payday > ymd(NOW) && /^\d{4}-\d{2}-\d{2}$/.test(inputs.payday);
            check(w.untilIsPayday === paydayAhead, `${tag} untilIsPayday ${w.untilIsPayday}`);
            check(w.until === (paydayAhead ? inputs.payday : day(30)), `${tag} until ${w.until}`);
            check(w.items.every((item, i, a) => i === 0 || a[i - 1].due <= item.due), `${tag} items unordered`);
            check(w.items.every(i => i.due >= w.from && i.due < w.until), `${tag} item outside window`);
            for (const item of w.items) {
                const c = p.commitments.find(x => x.id === item.commitmentId);
                check(!!c && Math.abs(item.amount + item.funded - c.amount) <= 0.011, `${tag} item ${item.name} does not add to its bill`);
            }
            const potTotals: Record<string, number> = {};
            for (const item of w.items) {
                const pot = p.commitments.find(x => x.id === item.commitmentId)?.fundingPotId;
                if (pot) potTotals[pot] = (potTotals[pot] ?? 0) + item.funded;
            }
            for (const [pot, total] of Object.entries(potTotals)) {
                check(total <= (p.commitments.length ? (inputs.sources.pots.find(x => x.id === pot)?.amount_locked as number ?? 0) : 0) + 0.011, `${tag} pot ${pot} over-spent ${total}`);
            }
            if (inputs.cash == null) {
                check(w.left === null && w.shortfall === null, `${tag} unknown cash gave left/shortfall`);
                check(p.windowNote === null || p.windowNote.text === BUDGET_PLAN_NOTES.windowNoCash || p.windowNote.text === BUDGET_PLAN_NOTES.windowNoCash30, `${tag} note with unknown cash: ${p.windowNote?.text}`);
            } else {
                check(Math.abs(w.left! - (inputs.cash - w.billsDue - w.essentials)) <= 0.011, `${tag} left formula`);
                check((w.shortfall === null) === (w.left! >= -0.005 - 1e-9) || Math.abs(w.left!) <= 0.011, `${tag} shortfall/left disagree: left=${w.left} shortfall=${JSON.stringify(w.shortfall)}`);
            }
            // Every sentence the plan can show fills completely.
            const sentences = [...p.checks, ...p.evidence, ...p.adviceParts, ...Object.values(p.reasons)];
            for (const part of sentences) {
                // An overdraft is shown as one ("Money now: -£88.08"), never as £0.
                const filled = fillBuildNote([part]).replace(/^Money now: -/, 'Money now: ');
                check(!BAD_TEXT.test(filled), `${tag} bad sentence: ${filled}`);
            }
            if (p.status !== 'ready') {
                // Without a plan the window may still warn (short, or add your balance), never say it fits.
                const warning = [BUDGET_PLAN_NOTES.windowShortNamed, BUDGET_PLAN_NOTES.windowShortNamed30, BUDGET_PLAN_NOTES.windowShort,
                    BUDGET_PLAN_NOTES.windowShort30, BUDGET_PLAN_NOTES.windowNoCash, BUDGET_PLAN_NOTES.windowNoCash30] as string[];
                check(p.windowNote === null || warning.includes(p.windowNote.text), `${tag} non-warning note on a ${p.status} plan`);
                continue;
            }
            if (p.windowNote) {
                const text = noteText(p)!;
                kinds.add(p.windowNote.text);
                check(!BAD_TEXT.test(text), `${tag} bad text: ${text}`);
                const isFit = FITS_OR_TIGHT.has(p.windowNote.text);
                const is30 = new Set<string>([
                    BUDGET_PLAN_NOTES.windowFits30, BUDGET_PLAN_NOTES.windowTight30, BUDGET_PLAN_NOTES.windowShortNamed30,
                    BUDGET_PLAN_NOTES.windowShort30, BUDGET_PLAN_NOTES.windowNoCash30,
                ]).has(p.windowNote.text);
                check(is30 === !w.untilIsPayday, `${tag} wording ${p.windowNote.text} vs untilIsPayday ${w.untilIsPayday}`);
                if (isFit) check(p.validated && inputs.cash != null && !w.shortfall && w.left! >= -0.005, `${tag} claims a fit: ${p.windowNote.text} validated=${p.validated} left=${w.left} shortfall=${JSON.stringify(w.shortfall)}`);
                if (w.shortfall) check(!isFit, `${tag} shortfall but "${p.windowNote.text}"`);
            } else if (inputs.cash != null && p.validated && !w.shortfall) {
                check(false, `${tag} validated, balance known, nothing short, yet no window sentence`);
            }
            if (!p.validated) check(!(p.windowNote && FITS_OR_TIGHT.has(p.windowNote.text)), `${tag} unvalidated plan claims a fit`);
            if (!p.validated) check(!p.adviceParts.some(a => a.text === BUILD_FROM_SPENDING_NOTES.fits || a.text === BUILD_FROM_SPENDING_NOTES.spare), `${tag} unvalidated plan has fits/spare advice`);
        }
        expect([...kinds].length).toBeGreaterThanOrEqual(6);
        expect(failures).toEqual([]);
    });
});

// ─── Every local day, at the edges of the day ────────────────────────────────

describe('buildPaymentWindow: a sweep of every local day (clock changes in whatever zone this runs in)', () => {
    const TIMES: [number, number, number, number][] = [[0, 0, 0, 0], [0, 30, 0, 0], [12, 0, 0, 0], [23, 30, 0, 0], [23, 59, 59, 999]];
    /** 'YYYY-MM-DD' of day `n` counted from 1 Jan 2026, by plain UTC arithmetic (no zone involved). */
    const utcDay = (n: number) => {
        const d = new Date(Date.UTC(2026, 0, 1 + n));
        return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    };

    it('weekly bills, the window ends and the essentials land on exactly the calendar days they should', () => {
        const failures: string[] = [];
        for (let n = 0; n < 430; n++) {
            const [y, m, d] = utcDay(n).split('-').map(Number);
            for (const [h, min, sec, ms] of TIMES) {
                const now = new Date(y, m - 1, d, h, min, sec, ms);
                const stamp = `${utcDay(n)} ${pad(h)}:${pad(min)}`;
                // Guard the fixture itself: in a zone where this wall time does not exist the clock moved on.
                if (now.getFullYear() !== y || now.getMonth() !== m - 1 || now.getDate() !== d) continue;
                const payday = utcDay(n + 25);
                const end = paymentWindowEnd(now, payday);
                if (ymd(end.until) !== payday || !end.untilIsPayday) failures.push(`${stamp} payday window ${ymd(end.until)}`);
                const weekly = bill({ id: 'o:w', name: 'Weekly', amount: 40, cadence: 'weekly', nextDue: utcDay(n + 3) });
                const w = buildPaymentWindow({
                    commitments: [weekly], funding: {}, now, until: end.until, untilIsPayday: true, cash: 1000, essentialMonthly: 3044, homeCurrency: 'GBP',
                });
                const expected = [3, 10, 17, 24].map(k => utcDay(n + k));
                if (JSON.stringify(w.items.map(i => i.due)) !== JSON.stringify(expected)) failures.push(`${stamp} items ${w.items.map(i => i.due)} vs ${expected}`);
                if (w.from !== utcDay(n) || w.until !== payday) failures.push(`${stamp} from/until ${w.from}/${w.until}`);
                if (w.essentials !== 2500) failures.push(`${stamp} essentials ${w.essentials}`); // 25 whole days at 3044 / 30.44 = 100 a day
            }
        }
        expect(failures.slice(0, 8)).toEqual([]);
    });

    it('a bill due today is in the window and one due on payday is not, at every edge of every day', () => {
        const failures: string[] = [];
        for (let n = 0; n < 430; n += 3) {
            const [y, m, d] = utcDay(n).split('-').map(Number);
            for (const [h, min, sec, ms] of TIMES) {
                const now = new Date(y, m - 1, d, h, min, sec, ms);
                if (now.getDate() !== d) continue;
                const w = buildPaymentWindow({
                    commitments: [
                        bill({ id: 'o:a', name: 'Today', amount: 10, nextDue: utcDay(n) }),
                        bill({ id: 'o:b', name: 'Payday', amount: 20, nextDue: utcDay(n + 6) }),
                        bill({ id: 'o:c', name: 'Yesterday', amount: 30, nextDue: utcDay(n - 1) }),
                    ],
                    funding: {}, now, until: new Date(y, m - 1, d + 6), untilIsPayday: true, cash: 1000, essentialMonthly: 0, homeCurrency: 'GBP',
                });
                const got = w.items.map(i => `${i.name}@${i.due}`).sort();
                const want = [`Today@${utcDay(n)}`, `Yesterday@${utcDay(n)}`].sort();
                if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`${utcDay(n)} ${h}:${min} ${got}`);
            }
        }
        expect(failures.slice(0, 8)).toEqual([]);
    });
});
