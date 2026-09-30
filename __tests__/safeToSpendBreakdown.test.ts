// Audit B6/B7/B9 (2026-09-29) — the lines behind the hero's daily allowance, the
// reason a hero reads £0, and the like-for-like trend.
//
// The point of the breakdown is that it RECONCILES: every line the sheet shows is
// derived from the engine result, and Σ lines ÷ days must equal `dailyAllowance`
// to half a penny in every branch (budget-limited, cash-limited, goal-held,
// stretch, nothing-left). If the engine changes a rule without the breakdown
// following, these fail.
//
// Dates are local Y/M/D parts (TZ-independent). Cycle: 1 Sep → 1 Oct 2026.

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import {
    deriveSafeToSpend,
    type SafeToSpendInputs,
    type SafeToSpendProfile,
    type SafeToSpendSubscription,
    type SafeToSpendTxn,
} from '../lib/safeToSpend';
import type { ReservableGoal } from '../lib/goalReserve';
import {
    buildSafeToSpendBreakdown,
    breakdownPerDay,
    displayBreakdown,
    heroZeroState,
} from '../lib/safeToSpendBreakdown';
import { allowanceTrend } from '../lib/allowanceTrend';
import { deriveYesterdayAllowance } from '../lib/safeToSpendTrend';
import { computeRunwayState, type RunwayRecord } from '../lib/runway';

const profile: SafeToSpendProfile = {
    monthly_budget: 900,
    monthly_income: 2000,
    pay_frequency: 'monthly',
    pay_day: 1,
    next_payday: '2026-10-01',
    working_days_only: false,
};

/** Noon local on 1 Sep 2026 + k days. */
const day = (k: number, hour = 12) => new Date(2026, 8, 1 + k, hour, 0, 0);

/** £3,650 due 365 days out → unweighted £10/day; HIGH → X = £300 over a 30-day cycle. */
const trip = (over: Partial<ReservableGoal> = {}): ReservableGoal => ({
    id: 'g1', name: 'Trip', target_amount: 3650, current_amount: 0,
    target_date: '2027-09-01', priority: 'high', is_shared: false, ...over,
});

const netflix = (over: Partial<SafeToSpendSubscription> = {}): SafeToSpendSubscription => ({
    merchant: 'Netflix', amount: 60, cycle: 'monthly', billing_day: 20, next_billing_date: '2026-09-20',
    is_active: true, ...over,
});

/** One row of `amount` on each of the first `n` days (a user who logs every day —
 *  no unlogged day, so plain remaining ÷ days-left math). */
const dailyLog = (n: number, amount: number, from = 0): SafeToSpendTxn[] =>
    Array.from({ length: n }, (_, k) => ({ amount: -amount, category: 'Food', created_at: day(from + k, 10) }));

function derive(k: number, over: Partial<SafeToSpendInputs> = {}, hour = 12) {
    return deriveSafeToSpend({
        profile, transactions: [], totalLocked: 0, walletBalance: 0,
        homeCurrency: 'GBP', now: day(k, hour), ...over,
    });
}

function expectReconciles(result: ReturnType<typeof derive>) {
    const b = buildSafeToSpendBreakdown(result);
    expect(breakdownPerDay(b)).toBeCloseTo(result.dailyAllowance, 2);
    expect(b.perDay).toBeCloseTo(result.dailyAllowance, 8);
    // The additive rows sum to the pool the per-day figure is spread from.
    expect(b.rows.reduce((s, r) => s + r.amount, 0)).toBeCloseTo(b.pool, 4);
    return b;
}

describe('breakdown reconciles to dailyAllowance (within half a penny)', () => {
    it('budget-limited: budget left − bills − goal hold = pool ÷ days', () => {
        // Logged every day (9 × £15 = £135), so there is no assumed row (see the next test).
        const txns = dailyLog(9, 15);
        const r = derive(9, { transactions: txns, subscriptions: [netflix()], goals: [trip()] });
        expect(r.limitingConstraint).toBeNull();
        const b = expectReconciles(r);
        expect(b.basis).toBe('budget');
        expect(b.rows.map(x => x.key)).toEqual(['budgetLeft', 'bills', 'goals']);
        expect(b.rows[0].amount).toBeCloseTo(900 - 135, 6);
        expect(b.rows[1].amount).toBeCloseTo(-60, 6);
        expect(b.rows[2].amount).toBeCloseTo(-300, 6);
        expect(b.days).toBe(r.payCycle.daysRemaining);
        // Named single goal → template carries {goal}.
        expect(b.rows[2].label).toBe('Held for {goal}');
        expect(b.rows[2].goalName).toBe('Trip');
    });

    it('started logging part-way: one extra "assumed" row, and every line still reconciles', () => {
        // First logged spend on day 4, then every day → 3 lead-in days at the steady
        // pace (900 − 60 − 300) ÷ 30 = £18/day → £54 assumed.
        const txns = dailyLog(6, 25, 3);
        const r = derive(9, { transactions: txns, subscriptions: [netflix()], goals: [trip()] });
        expect(r.assumedUnloggedSpend).toBeCloseTo(54, 8);
        const b = expectReconciles(r);
        expect(b.rows.map(x => x.key)).toEqual(['budgetLeft', 'assumed', 'bills', 'goals']);
        expect(b.rows[1].label).toBe("Days you didn't log are counted at your usual pace");
        expect(b.rows[1].amount).toBeCloseTo(-54, 6);
        expect(b.pool).toBeCloseTo(900 - 150 - 54 - 60 - 300, 6);
        // Logged every day → no row at all.
        const plain = derive(9, { transactions: dailyLog(9, 15), subscriptions: [netflix()], goals: [trip()] });
        expect(plain.assumedUnloggedSpend).toBe(0);
        expect(buildSafeToSpendBreakdown(plain).rows.map(x => x.key)).not.toContain('assumed');
    });

    it('two goals fall back to the plural label with no name', () => {
        const r = derive(5, { goals: [trip(), trip({ id: 'g2', name: 'Bike', priority: 'medium' })] });
        const b = expectReconciles(r);
        const goals = b.rows.find(x => x.key === 'goals')!;
        expect(goals.label).toBe('Held for your goals');
        expect(goals.goalName).toBeNull();
    });

    it('a same-day tracked subscription charge stays inside "before today", so the sum is still exact', () => {
        const txns: SafeToSpendTxn[] = [
            { amount: -60, category: 'Subscriptions', merchant: 'Netflix', description: 'Netflix – auto-billed subscription', created_at: day(19, 9) },
            { amount: -12, category: 'Food', created_at: day(19, 10) },
        ];
        // Netflix billed today: next_billing_date has advanced out of the window.
        const r = derive(19, { transactions: txns, subscriptions: [netflix({ next_billing_date: '2026-10-20' })] });
        expect(r.todaySubscriptionCharges).toBeGreaterThan(0);
        expectReconciles(r);
    });

    it('cash-limited: cash − bills − unfunded goal hold = pool ÷ days (branches on limitingConstraint)', () => {
        const r = derive(9, {
            liquidCash: 210, subscriptions: [netflix()], goals: [trip()],
        });
        expect(r.limitingConstraint).toBe('cash');
        const b = expectReconciles(r);
        expect(b.basis).toBe('cash');
        expect(b.rows[0]).toMatchObject({ key: 'cash', amount: 210 });
        expect(r.startOfDayLiquid).toBeCloseTo(210, 6);
        const goalRow = b.rows.find(x => x.key === 'goals');
        if (goalRow) expect(-goalRow.amount).toBeCloseTo(r.cashGoalHold, 6);
    });

    it('a budgeted user can be cash-bound without a cash row lying about the budget', () => {
        const r = derive(2, { liquidCash: 100 });
        expect(r.cycleBudget).toBeGreaterThan(0);
        expect(r.limitingConstraint).toBe('cash');
        expectReconciles(r);
    });

    it('start-of-day cash adds back today\'s manual spend (the breakdown shows the morning figure)', () => {
        const txns: SafeToSpendTxn[] = [{ amount: -20, category: 'Food', created_at: day(4, 9) }];
        // Wallet now is £180 after the £20 spend; the morning figure was £200.
        const r = derive(4, { transactions: txns, liquidCash: 180 });
        expect(r.startOfDayLiquid).toBeCloseTo(200, 6);
        expectReconciles(r);
    });

    it('stretch mode: (cash − bills) ÷ horizon − per-day goal haircut', () => {
        const stretchProfile: SafeToSpendProfile = { pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0, stretch_horizon_days: 20 } as SafeToSpendProfile;
        const goal = trip({ target_date: '2026-12-01', target_amount: 400, priority: 'high' });
        const r = derive(4, {
            profile: stretchProfile, walletBalance: 500, liquidCash: 500, subscriptions: [netflix({ next_billing_date: '2026-09-10' })], goals: [goal],
        });
        expect(r.isStretchMode).toBe(true);
        const b = expectReconciles(r);
        expect(b.basis).toBe('stretch');
        expect(b.days).toBe(20);
        expect(b.perDayHold).toBeGreaterThan(0);
        expect(b.perDayBeforeHold - b.perDayHold).toBeCloseTo(r.dailyAllowance, 6);
    });

    it('nothing left: pool ≤ 0 reconciles to £0/day, never negative', () => {
        const txns: SafeToSpendTxn[] = [{ amount: -950, category: 'Food', created_at: day(3) }];
        const r = derive(9, { transactions: txns });
        expect(r.dailyAllowance).toBe(0);
        const b = expectReconciles(r);
        expect(b.pool).toBeLessThan(0);
        expect(breakdownPerDay(b)).toBe(0);
    });

    it('carries tomorrow through when the cycle continues, null on the last day', () => {
        expect(buildSafeToSpendBreakdown(derive(9)).tomorrow).toBeCloseTo(derive(10).dailyAllowance, 6);
        expect(buildSafeToSpendBreakdown(derive(29)).tomorrow).toBeNull();
    });
});

describe('"From tomorrow" is right under the cycle hold (projection = the next day\'s real derivation)', () => {
    const cases: [string, Partial<SafeToSpendInputs>][] = [
        ['budget-limited', {}],
        ['budget + goal hold', { goals: [trip()] }],
        ['cash-limited', { liquidCash: 260 }],
        ['cash-limited + goal hold + bills', { liquidCash: 420, goals: [trip()], subscriptions: [netflix()] }],
    ];
    it.each(cases)('%s', (_label, over) => {
        // Spend the whole headline today, then compare with tomorrow's real figure.
        const morning = derive(9, over);
        const spend: SafeToSpendTxn[] = [{ amount: -morning.safeToSpend, category: 'Food', created_at: day(9, 13) }];
        const cashAfter = over.liquidCash != null ? { liquidCash: (over.liquidCash as number) - morning.safeToSpend } : {};
        const evening = derive(9, { ...over, transactions: spend, ...cashAfter }, 20);
        const tomorrow = derive(10, { ...over, transactions: spend, ...cashAfter }, 9);
        expect(evening.projectedTomorrowAllowance).not.toBeNull();
        expect(evening.projectedTomorrowAllowance as number).toBeCloseTo(tomorrow.dailyAllowance, 2);
    });
});

describe('allowanceBeforeGoalHold', () => {
    it('is the same pipeline with no hold — what the create-target flow adds back', () => {
        const held = derive(9, { goals: [trip()] });
        const none = derive(9, { goals: [] });
        expect(held.allowanceBeforeGoalHold).toBeCloseTo(none.dailyAllowance, 8);
        expect(held.dailyAllowance).toBeLessThan(held.allowanceBeforeGoalHold);
    });
    it('the old reconstruction (dailyAllowance + goalReservePerDay) no longer recovers it', () => {
        // Logged every day → NORMAL pacing (the £300 hold spreads over the days left).
        const held = derive(9, { goals: [trip()], transactions: dailyLog(9, 1) });
        expect(held.pacingMode).toBe('normal');
        const old = held.dailyAllowance + held.goalReservePerDay;
        // hold ÷ days-remaining (£300 ÷ 21) ≠ hold ÷ cycle days (£300 ÷ 30).
        expect(Math.abs(old - held.allowanceBeforeGoalHold)).toBeGreaterThan(0.5);
        expect(held.goalHoldToday).toBeCloseTo(300 / 21, 6);
        expect(held.goalReservePerDay).toBeCloseTo(300 / 30, 6);
    });
    it('cash-limited: no-hold cash pace, stretch: pre-haircut', () => {
        const cash = derive(9, { goals: [trip()], liquidCash: 210 });
        const cashNone = derive(9, { goals: [], liquidCash: 210 });
        expect(cash.allowanceBeforeGoalHold).toBeCloseTo(cashNone.dailyAllowance, 8);
        const st: SafeToSpendProfile = { pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0 } as SafeToSpendProfile;
        const goal = trip({ target_date: '2026-12-01', target_amount: 400 });
        const stretch = derive(4, { profile: st, walletBalance: 300, liquidCash: 300, goals: [goal] });
        expect(stretch.allowanceBeforeGoalHold).toBeCloseTo(300 / 30, 8);
    });
});

describe('B6 — why the hero reads zero', () => {
    it('no budget and no cash signal → set a budget', () => {
        const r = derive(4, { profile: { ...profile, monthly_budget: 0 } });
        expect(r.cycleBudget).toBe(0);
        expect(r.limitingConstraint).toBeNull();
        expect(heroZeroState(r)).toEqual({ kind: 'set_budget' });
    });

    it('budget used up → days to payday, not held by bills/goals', () => {
        const r = derive(9, { transactions: [{ amount: -950, category: 'Food', created_at: day(3) }] });
        expect(heroZeroState(r)).toEqual({ kind: 'budget_used_up', daysLeft: r.payCycle.daysRemaining, heldByBillsAndGoals: false });
    });

    it('budget left but bills + goals claim all of it → the "holding the rest" variant', () => {
        const r = derive(9, {
            transactions: [{ amount: -700, category: 'Food', created_at: day(3) }],
            subscriptions: [netflix({ amount: 190 })], goals: [trip()],
        });
        expect(r.dailyAllowance).toBe(0);
        expect(heroZeroState(r)).toMatchObject({ kind: 'budget_used_up', heldByBillsAndGoals: true });
    });

    it('cash-limited to zero by bills → covering bills; empty wallet with no bills → no cash', () => {
        const covering = derive(9, { liquidCash: 40, subscriptions: [netflix()] });
        expect(covering.limitingConstraint).toBe('cash');
        expect(covering.dailyAllowance).toBe(0);
        // £40 of cash against a £60 bill: short by £20, and the hero says so.
        expect(heroZeroState(covering)).toEqual({ kind: 'covering_bills', shortfall: 20 });

        const empty = derive(9, { liquidCash: 0, walletKnown: undefined } as Partial<SafeToSpendInputs>);
        expect(empty.dailyAllowance).toBe(0);
        expect(heroZeroState(empty)).toEqual({ kind: 'no_cash' });
    });

    it('spent out today with allowance left → the existing "From tomorrow" note', () => {
        // A logged purchase earlier in the cycle puts the user on NORMAL pacing (with
        // nothing logged the day is the steady pace and the FIRST logged spend flips
        // the mode — see the no-logging tests).
        const prior: SafeToSpendTxn = { amount: -1, category: 'Food', created_at: day(3) };
        const morning = derive(9, { transactions: [prior] });
        const r = derive(9, { transactions: [prior, { amount: -morning.dailyAllowance - 5, category: 'Food', created_at: day(9, 13) }] }, 20);
        expect(r.safeToSpend).toBe(0);
        expect(heroZeroState(r)).toEqual({ kind: 'spent_today', tomorrow: r.projectedTomorrowAllowance });
    });

    it('a normal positive figure has nothing to explain', () => {
        expect(heroZeroState(derive(9))).toBeNull();
    });
});

describe('B7 — trend arrow is like-for-like', () => {
    it('a goal user who spends exactly the headline sees a FLAT arrow (was permanently red)', () => {
        const inputs = (k: number, txns: SafeToSpendTxn[]): SafeToSpendInputs => ({
            profile, transactions: txns, totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP',
            now: day(k, 9), goals: [trip()],
        });
        const txns: SafeToSpendTxn[] = [];
        for (let k = 0; k < 6; k++) {
            const r = derive(k, { transactions: txns, goals: [trip()] });
            txns.push({ amount: -r.safeToSpend, category: 'Food', created_at: day(k, 13) });
        }
        const today = deriveSafeToSpend(inputs(6, txns));
        const yesterday = deriveYesterdayAllowance(inputs(6, txns), today, day(6, 9));
        expect(yesterday).toBeCloseTo(today.dailyAllowance, 6);
        expect(allowanceTrend(today.dailyAllowance, yesterday)).toBe('flat');
    });

    it('cash-capped users compare cash pace with cash pace', () => {
        const txns: SafeToSpendTxn[] = [{ amount: -30, category: 'Food', created_at: day(4, 13) }];
        const base = (): SafeToSpendInputs => ({
            profile, transactions: txns, totalLocked: 0, walletBalance: 170, homeCurrency: 'GBP',
            now: day(5, 9), liquidCash: 170, goals: [trip()],
        });
        const today = deriveSafeToSpend(base());
        expect(today.limitingConstraint).toBe('cash');
        const yesterday = deriveYesterdayAllowance(base(), today, day(5, 9)) as number;
        // Yesterday morning she held £200 over 26 days; today £170 over 25.
        expect(yesterday).toBeGreaterThan(0);
        expect(allowanceTrend(today.dailyAllowance, yesterday)).not.toBeNull();
        // The same engine, hand-checked: yesterday = same derivation one day earlier.
        const direct = deriveSafeToSpend({ ...base(), now: new Date(2026, 8, 6, 0, 0, 0, -1), transactions: txns, liquidCash: today.startOfDayLiquid });
        expect(yesterday).toBeCloseTo(direct.dailyAllowance, 8);
    });

    it('a real drop shows as down, a rise as up, two zeros as nothing', () => {
        expect(allowanceTrend(18, 20)).toBe('down');
        expect(allowanceTrend(22, 20)).toBe('up');
        expect(allowanceTrend(20, 20.001)).toBe('flat');
        expect(allowanceTrend(0, 0)).toBeNull();
        expect(allowanceTrend(20, undefined)).toBeNull();
    });

    it('no honest comparison across a payday or in stretch mode', () => {
        const first = derive(0);
        expect(deriveYesterdayAllowance({ profile, transactions: [], totalLocked: 0, walletBalance: 0, now: day(0) }, first, day(0))).toBeUndefined();
        const st: SafeToSpendProfile = { pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0 } as SafeToSpendProfile;
        const stretch = derive(4, { profile: st, walletBalance: 300, liquidCash: 300 });
        expect(deriveYesterdayAllowance({ profile: st, transactions: [], totalLocked: 0, walletBalance: 300, now: day(4) }, stretch, day(4))).toBeUndefined();
    });
});

describe('B9 — runway "Left to spend" row adds up to the headline', () => {
    const runway: RunwayRecord = {
        id: 'rw', user_id: 'u', starting_amount: 500, currency: 'GBP',
        start_date: '2026-07-05', end_date: '2026-07-14', reason: null,
        status: 'active', outcome: null, topups: [],
    };
    it('spendableRemaining (post bill reserve) ÷ days = the allowance; remaining is the gross figure', () => {
        const state = computeRunwayState({
            runway, transactions: [], now: new Date(2026, 6, 5, 12),
            billReserve: { reserved: 100, paidToday: 0 },
        });
        expect(state.remaining).toBe(500);
        expect(state.spendableRemaining).toBe(400);
        expect(state.dailyAllowance).toBeCloseTo(state.spendableRemaining / state.daysLeft, 1);
        expect(state.dailyAllowance).not.toBeCloseTo(state.remaining / state.daysLeft, 1);
    });
    it('the card shows spendableRemaining in that row', () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'components', 'RunwayWidget.tsx'), 'utf8') as string;
        const row = src.slice(src.indexOf('>Left to spend<'));
        expect(row.slice(0, 900)).toContain('money(state.spendableRemaining)');
        expect(row.slice(0, 900)).not.toContain('money(state.remaining)');
    });
});


// ── 2026-09-29: no-logging pace, sheet polish (stress-4) ────────────────────

describe('unlogged-day pace — the breakdown reconciles and says why', () => {
    it('nothing logged: the assumed row makes the pool the steady pace × days left, and it reconciles', () => {
        const r = derive(9, { subscriptions: [netflix()], goals: [trip()] });
        expect(r.pacingMode).toBe('no_logging');
        const b = expectReconciles(r);
        expect(b.pacing).toBe('no_logging');
        expect(b.days).toBe(21);
        // steady = (900 − 60 − 300) ÷ 30 = £18; nine unlogged days = £162 assumed.
        expect(b.rows.map(x => x.key)).toEqual(['budgetLeft', 'assumed', 'bills', 'goals']);
        expect(b.rows[1].amount).toBeCloseTo(-162, 6);
        expect(b.pool).toBeCloseTo(18 * 21, 6);
        expect(breakdownPerDay(b)).toBeCloseTo(18, 6);
    });

    it('normal pacing (logged every day) divides by the days left, and says nothing about assuming', () => {
        const r = derive(9, { transactions: dailyLog(9, 10) });
        const b = expectReconciles(r);
        expect(b.pacing).toBe('normal');
        expect(b.days).toBe(21);
        expect(b.rows.map(x => x.key)).toEqual(['budgetLeft']);
    });

    it('a cash-bound manual-wallet figure carries the assumed row too, and reconciles', () => {
        // £300 in the wallet, nothing logged, no linked account: cash pace (300 ÷ 30 = £10)
        // is below the budget pace (£30), so 9 unlogged days cost £90 of the wallet.
        const r = derive(9, { liquidCash: 300, hasLinkedCashAccount: false });
        expect(r.pacingMode).toBe('no_logging');
        expect(r.limitingConstraint).toBe('cash');
        expect(r.cashAssumedUnlogged).toBeCloseTo(90, 6);
        const b = expectReconciles(r);
        expect(b.basis).toBe('cash');
        expect(b.pacing).toBe('no_logging');
        expect(b.rows.map(x => x.key)).toEqual(['cash', 'assumed']);
        expect(b.pool).toBeCloseTo(210, 6);
        expect(breakdownPerDay(b)).toBeCloseTo(10, 6);
    });

    it('a cash-bound figure with LIVE linked cash has no assumed row (the balance is real)', () => {
        const r = derive(9, { liquidCash: 50, hasLinkedCashAccount: true });
        expect(r.limitingConstraint).toBe('cash');
        expect(r.cashAssumedUnlogged).toBe(0);
        const b = expectReconciles(r);
        expect(b.rows.map(x => x.key)).toEqual(['cash']);
        expect(b.days).toBe(21);
    });
});

describe('heroZeroState / breakdown polish (stress-4)', () => {
    it('(a) short of bills: liquid < bills carries the shortfall; covering has none', () => {
        const short = derive(9, { liquidCash: 40, subscriptions: [netflix()] });
        expect(heroZeroState(short)).toEqual({ kind: 'covering_bills', shortfall: 20 });
        // Cash exactly covers the bill: nothing short, so no shortfall on the state.
        const covering = derive(9, { liquidCash: 60, subscriptions: [netflix()] });
        expect(covering.dailyAllowance).toBe(0);
        expect(heroZeroState(covering)).toEqual({ kind: 'covering_bills' });
    });

    it('(b) never prints -£0.00: −0 is normalised on every row', () => {
        const zeroLeft = derive(9, { transactions: dailyLog(9, 100) });
        const b = buildSafeToSpendBreakdown(zeroLeft);
        const dust = buildSafeToSpendBreakdown({ ...zeroLeft, upcomingBillsReserve: 1e-9 });
        for (const row of [...b.rows, ...dust.rows, ...displayBreakdown(dust).rows]) {
            expect(Object.is(row.amount, -0)).toBe(false);
        }
        expect(Object.is(b.rows[0].amount, 0)).toBe(true);
        expect(Object.is(displayBreakdown(dust).pool, -0)).toBe(false);
    });

    it('(c) printed rows add up EXACTLY to the printed total (rounded rows, total from them)', () => {
        const rows = [
            { key: 'budgetLeft' as const, label: 'x', amount: 1.004 },
            { key: 'bills' as const, label: 'y', amount: 2.004 },
        ];
        const shown = displayBreakdown({ rows }, 100);
        // Rounding the exact total separately would print 3.01 beside 1.00 + 2.00.
        expect(shown.rows.map(r => r.amount)).toEqual([1, 2]);
        expect(shown.pool).toBe(3);
        // Whole-unit currencies (JPY) round every row to a whole number too.
        const yen = displayBreakdown({ rows: [{ ...rows[0], amount: 1200.4 }, { ...rows[1], amount: -300.4 }] }, 1);
        expect(yen.rows.map(r => r.amount)).toEqual([1200, -300]);
        expect(yen.pool).toBe(900);
    });

    it('(d) an overspent cycle says how far over, and reconciles to £0', () => {
        const r = derive(9, { transactions: dailyLog(8, 100).concat([{ amount: -200, category: 'Food', created_at: day(8, 10) }]) });
        const b = expectReconciles(r);
        expect(b.rows[0]).toMatchObject({ key: 'budgetLeft', amount: -100 });
        expect(b.overBudget).toBe(100);
        // Not over budget → 0; bills/goals taking the rest is NOT "over budget".
        const held = derive(9, { transactions: dailyLog(7, 100), subscriptions: [netflix({ amount: 190 })] });
        expect(buildSafeToSpendBreakdown(held).overBudget).toBe(0);
    });

    it('(e) a sub-penny allowance is a zero state, not a bare "£0.00 / of £0.00/day"', () => {
        const dust = { ...derive(9, { transactions: dailyLog(9, 99.9999) }) };
        expect(dust.dailyAllowance).toBeGreaterThan(0);
        expect(dust.dailyAllowance).toBeLessThan(0.005);
        expect(heroZeroState(dust)).toMatchObject({ kind: 'budget_used_up' });
        const cash = { ...derive(9, { liquidCash: 0.001 }) };
        expect(cash.dailyAllowance).toBeLessThan(0.005);
        expect(heroZeroState(cash)).not.toBeNull();
    });
});
