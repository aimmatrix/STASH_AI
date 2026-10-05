// Review finding 2 (2026-09-29): the CASH-side goal hold was capped at
// ½ × (current start-of-day cash − bills), recomputed every day, so as the user
// spent the cap shrank and released held money. Reviewer simulation: £900
// monthly budget, £400 cash, £300 cycle hold — day 1 reserved £200; spending
// exactly each day's allowance left only £41.03 at payday while the allowance
// climbed £6.67 → £41.03.
//
// The cap basis is now ≈ the cycle-START discretionary cash (start-of-day liquid
// + spend since cycleStart − bills), which does not move when money is spent.
// Pins: flat headline, ≈ the held amount left at payday, bill-posting and
// goal-funding effects as documented in lib/safeToSpend.ts, tomorrow's
// projection, and the breakdown still reconciling to dailyAllowance.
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
import { breakdownPerDay, buildSafeToSpendBreakdown } from '../lib/safeToSpendBreakdown';
import type { ReservableGoal } from '../lib/goalReserve';

const profile: SafeToSpendProfile = {
    monthly_budget: 900,
    monthly_income: 2000,
    pay_frequency: 'monthly',
    pay_day: 1,
    next_payday: '2026-10-01',
    working_days_only: false,
};

/** Noon local on 1 Sep 2026 + k days. */
const day = (k: number) => new Date(2026, 8, 1 + k, 12, 0, 0);

/** HIGH priority, £3,650 due 365 days out -> X = £300 over a 30-day cycle. */
const goal = (over: Partial<ReservableGoal> = {}): ReservableGoal => ({
    id: 'g1',
    name: 'Trip',
    target_amount: 3650,
    current_amount: 0,
    target_date: '2027-09-01',
    priority: 'high',
    is_shared: false,
    ...over,
});

function derive(k: number, over: Partial<SafeToSpendInputs> = {}) {
    return deriveSafeToSpend({
        profile,
        transactions: [],
        totalLocked: 0,
        walletBalance: 0,
        homeCurrency: 'GBP',
        now: day(k),
        goals: [goal()],
        goalContributions: [],
        ...over,
    });
}

/** Spend exactly the headline every day; returns per-day start-of-day results and final cash. */
function simulate(opts: {
    cash: number;
    profile?: SafeToSpendProfile;
    subscriptions?: (k: number) => SafeToSpendSubscription[];
    extraTxns?: SafeToSpendTxn[];
    walletAdjust?: (k: number) => number; // non-spend wallet movement applied before day k
}) {
    const txns: SafeToSpendTxn[] = [...(opts.extraTxns ?? [])];
    let cash = opts.cash;
    const days: ReturnType<typeof derive>[] = [];
    for (let k = 0; k < 30; k++) {
        cash += opts.walletAdjust?.(k) ?? 0;
        const inputs: Partial<SafeToSpendInputs> = {
            transactions: txns,
            walletBalance: cash,
            liquidCash: cash,
            ...(opts.profile ? { profile: opts.profile } : {}),
            ...(opts.subscriptions ? { subscriptions: opts.subscriptions(k) } : {}),
        };
        const start = derive(k, inputs);
        days.push(start);
        const spend = start.safeToSpend;
        txns.push({ amount: -spend, category: 'Food', created_at: day(k) });
        cash -= spend;
    }
    return { days, cashAtPayday: cash, txns };
}

describe('cash-side goal hold uses a STABLE cap basis', () => {
    it('SIMULATION (reviewer case): £900 budget, £400 cash, £300 hold — spending the headline daily keeps it flat and leaves ≈ the held £200', () => {
        const { days, cashAtPayday } = simulate({ cash: 400 });
        for (const r of days) {
            expect(r.limitingConstraint).toBe('cash');
            expect(r.cashGoalHold).toBeCloseTo(200, 6);            // ½ × £400, never shrinks
            expect(r.dailyAllowance).toBeCloseTo(200 / 30, 6);     // flat £6.67
            expect(r.startOfDayLiquid).not.toBeNull();
        }
        // Old behaviour ended at £41.03; now the held amount is what is left.
        expect(cashAtPayday).toBeCloseTo(200, 4);
        // Day 30's headline is still ≈ day 1's (was £41.03).
        expect(days[29].dailyAllowance).toBeCloseTo(days[0].dailyAllowance, 6);
    });

    it('the hold and headline stay put when the user underspends (nothing dissolves the reservation)', () => {
        const r0 = derive(0, { walletBalance: 400, liquidCash: 400 });
        expect(r0.cashGoalHold).toBeCloseTo(200, 8);
        // 15 days in, spent only £30 so far (well under the headline).
        const txns: SafeToSpendTxn[] = [{ amount: -30, category: 'Food', created_at: day(2) }];
        const r15 = derive(15, { transactions: txns, walletBalance: 370, liquidCash: 370 });
        // basis = 370 + 30 = 400 -> hold still £200; pace = (370 − 200) / 15.
        expect(r15.cashGoalHold).toBeCloseTo(200, 8);
        expect(r15.dailyAllowance).toBeCloseTo(170 / 15, 8);
    });

    it('breakdown still reconciles to dailyAllowance every day of the cycle', () => {
        const { days } = simulate({ cash: 400 });
        for (const r of days) {
            const b = buildSafeToSpendBreakdown(r);
            expect(b.basis).toBe('cash');
            expect(breakdownPerDay(b)).toBeCloseTo(r.dailyAllowance, 6);
            expect(r.allowanceBeforeGoalHold).toBeGreaterThan(r.dailyAllowance);
        }
    });

    it('projectedTomorrowAllowance equals what tomorrow really shows (same hold, one fewer day)', () => {
        const txns: SafeToSpendTxn[] = [];
        let cash = 400;
        for (let k = 0; k < 29; k++) {
            const start = derive(k, { transactions: txns, walletBalance: cash, liquidCash: cash });
            txns.push({ amount: -start.safeToSpend, category: 'Food', created_at: day(k) });
            cash -= start.safeToSpend;
            const eod = derive(k, { transactions: txns, walletBalance: cash, liquidCash: cash });
            const tomorrow = derive(k + 1, { transactions: txns, walletBalance: cash, liquidCash: cash });
            expect(eod.projectedTomorrowAllowance).toBeCloseTo(tomorrow.dailyAllowance, 6);
        }
    });

    it('the cash-only cycle (no budget) is stable too: the hold total does not decay as cash is spent', () => {
        const noBudget: SafeToSpendProfile = { ...profile, monthly_budget: 0 };
        const { days, cashAtPayday } = simulate({ cash: 400, profile: noBudget });
        for (const r of days) {
            expect(r.goalReserve.appliedTotal).toBeCloseTo(200, 6);
            expect(r.dailyAllowance).toBeCloseTo(200 / 30, 6);
        }
        expect(cashAtPayday).toBeCloseTo(200, 4);
    });

    it('a tracked bill posting mid-cycle neither lifts nor drops the hold, and the headline is continuous', () => {
        const sub = (nextBilling: string): SafeToSpendSubscription => ({
            amount: 30, merchant: 'Netflix', cycle: 'monthly', billing_day: 10, next_billing_date: nextBilling,
        });
        // The 10 Sep charge (day 9) posts and billing then advances next_billing_date.
        const bill: SafeToSpendTxn = { amount: -30, category: 'Subscriptions', merchant: 'Netflix', created_at: day(9) };
        const { days, cashAtPayday } = simulate({
            cash: 400,
            extraTxns: [bill],
            walletAdjust: (k) => (k === 9 ? -30 : 0),
            subscriptions: (k) => [sub(k >= 9 ? '2026-10-10' : '2026-09-10')],
        });
        // basis = 400 − 30 bills = 370 -> hold ½ × 370 = £185 throughout.
        for (const r of days) expect(r.cashGoalHold).toBeCloseTo(185, 6);
        const pace = days.map(r => r.dailyAllowance);
        expect(Math.max(...pace) - Math.min(...pace)).toBeLessThan(0.02);
        // Cash at payday ≈ the held amount (bill paid on the way).
        expect(cashAtPayday).toBeCloseTo(185, 1);
    });

    it('funding a goal while the cap BINDS: the unfunded hold falls by C but the cap-bound hold by ½ × C (documented)', () => {
        const before = derive(9, { walletBalance: 400, liquidCash: 400 });
        expect(before.cashGoalHold).toBeCloseTo(200, 8);
        const after = derive(9, {
            walletBalance: 300,
            liquidCash: 300,
            goals: [goal({ current_amount: 100 })],
            goalContributions: [{ goal_id: 'g1', amount: 100, created_at: day(9) }],
        });
        // unfunded 200; basis 300 -> cap 150.
        expect(after.cashGoalHold).toBeCloseTo(150, 8);
        // ...and once the cap no longer binds, funding is exactly neutral.
        const b = derive(9, { walletBalance: 900, liquidCash: 900 });
        const a = derive(9, {
            walletBalance: 800,
            liquidCash: 800,
            goals: [goal({ current_amount: 100 })],
            goalContributions: [{ goal_id: 'g1', amount: 100, created_at: day(9) }],
        });
        expect(a.dailyAllowance).toBeCloseTo(b.dailyAllowance, 8);
    });

    it('cash unknown: no cash hold is computed (budget pace stands)', () => {
        const r = derive(5);
        expect(r.cashGoalHold).toBe(0);
        expect(r.startOfDayLiquid).toBeNull();
    });
});
