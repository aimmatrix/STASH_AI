// Audit A2 + A4 (2026-09-29) — the goal reserve is a per-CYCLE HOLD taken from
// the pool, and a known £0 wallet caps the headline.
//
// A2: the old reserve was a per-day haircut that never left the cycle pool, so
// unspent reserve rolled forward (£20 → £61 by day 30 with £889 of £900 spent),
// funding a goal raised the headline, and the reserve vanished on the due date.
// These tests pin the replacement: X is fixed for the cycle, the headline is
// FLAT for a user who spends exactly it, ≈ X is left unspent at payday, funding
// is neutral, and there is no due-date cliff inside a cycle.
//
// All dates are built from local Y/M/D parts (TZ-independent). The cycle used
// throughout is 1 Sep → 1 Oct 2026 (30 days).

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import {
    deriveLiquidCash,
    deriveSafeToSpend,
    walletKnownFromTransactions,
    type SafeToSpendProfile,
    type SafeToSpendTxn,
} from '../lib/safeToSpend';
import { cycleHoldForGoal, deriveCycleGoalHold, type ReservableGoal } from '../lib/goalReserve';
import { calendarDaysBetween } from '../utils/calendarDays';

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

/** £3,650 due 365 days after 1 Sep → £10/day of unweighted pace; HIGH → X = £300 over 30 days. */
function farGoal(over: Partial<ReservableGoal> = {}): ReservableGoal {
    return {
        id: 'g1',
        name: 'Trip',
        target_amount: 3650,
        current_amount: 0,
        target_date: '2027-09-01',
        priority: 'high',
        is_shared: false,
        ...over,
    };
}

function derive(k: number, over: Partial<Parameters<typeof deriveSafeToSpend>[0]> = {}) {
    return deriveSafeToSpend({
        profile,
        transactions: [],
        totalLocked: 0,
        walletBalance: 0,
        homeCurrency: 'GBP',
        now: day(k),
        goals: [farGoal()],
        ...over,
    });
}

describe('A2 — budget-mode goal hold is a per-cycle pool deduction', () => {
    it('SIMULATION: spending exactly the headline every day keeps the headline FLAT and leaves ≈ X unspent', () => {
        const txns: SafeToSpendTxn[] = [];
        const headlines: number[] = [];
        for (let k = 0; k < 30; k++) {
            const start = derive(k, { transactions: txns });
            headlines.push(start.safeToSpend);
            // Flat at (900 − 300) / 30 = £20 from day 1 to day 30.
            expect(start.safeToSpend).toBeCloseTo(20, 6);
            expect(start.goalReserve.appliedTotal).toBeCloseTo(300, 6);
            expect(start.goalReservePerDay).toBeCloseTo(10, 6);

            txns.push({ amount: -start.safeToSpend, category: 'Food', created_at: day(k) });

            // projectedTomorrowAllowance (with today's spend folded in) must equal
            // what tomorrow's real derivation shows — same model, one fewer day.
            const eod = derive(k, { transactions: txns });
            expect(eod.safeToSpend).toBeCloseTo(0, 6);
            if (k < 29) {
                const tomorrow = derive(k + 1, { transactions: txns });
                expect(eod.projectedTomorrowAllowance).not.toBeNull();
                expect(eod.projectedTomorrowAllowance as number).toBeCloseTo(tomorrow.dailyAllowance, 6);
            } else {
                expect(eod.projectedTomorrowAllowance).toBeNull(); // tomorrow is a new cycle
            }
        }
        const spent = txns.reduce((s, t) => s + Math.abs(Number(t.amount)), 0);
        expect(spent).toBeCloseTo(600, 6);          // £900 budget − £300 hold
        expect(900 - spent).toBeCloseTo(300, 6);    // ≈ X unspent at payday — actually held back
        expect(Math.max(...headlines) - Math.min(...headlines)).toBeLessThan(1e-6);
    });

    it('the old bug is gone: headline does NOT climb when the user underspends', () => {
        // Spend nothing for 20 days. Old model: £20 → £30 (→ £61 by day 30). Now
        // a user who has logged NOTHING sits on the steady pace (pool ÷ whole
        // cycle = £20, flat) — and the hold is still the full £300 (unspent
        // budget never dissolves the reservation).
        const d20 = derive(20);
        expect(d20.pacingMode).toBe('no_logging');
        expect(d20.goalReserve.appliedTotal).toBeCloseTo(300, 6);
        expect(d20.dailyAllowance).toBeCloseTo((900 - 300) / 30, 6);
        // Once ANY spend is logged the normal math applies, from the first logged
        // day: the 19 days before it (the leading run) are assumed spent at the steady £20
        // (£380), so the £600 pool is NOT re-spread into a £60/day jump —
        // (600 − 380 − 1) ÷ 10 days = £21.90, i.e. the steady £20 plus the £19
        // unspent on the first logged day spread over the days left.
        const logged = derive(20, { transactions: [{ amount: -1, category: 'Food', created_at: day(19) }] });
        expect(logged.pacingMode).toBe('partial');
        expect(logged.assumedUnloggedSpend).toBeCloseTo(20 * 19, 6);
        expect(logged.dailyAllowance).toBeCloseTo((900 - 300 - 380 - 1) / 10, 6);
        expect(logged.dailyAllowance).toBeLessThan(d20.dailyAllowance * 1.2);
    });

    it('funding a goal is headline-NEUTRAL in budget mode (cash not binding)', () => {
        const base = derive(9, { walletBalance: 5000, liquidCash: 5000 });
        const funded = derive(9, {
            walletBalance: 4500,
            liquidCash: 4500,
            goals: [farGoal({ current_amount: 500 })],
            goalContributions: [{ goal_id: 'g1', amount: 500, created_at: day(9) }],
        });
        expect(funded.goalReserve.appliedTotal).toBeCloseTo(base.goalReserve.appliedTotal as number, 8);
        expect(funded.dailyAllowance).toBeCloseTo(base.dailyAllowance, 8);
        expect(funded.safeToSpend).toBeCloseTo(base.safeToSpend, 8);
        // Same with no cash input at all (pure budget pace).
        const bareBase = derive(9);
        const bareFunded = derive(9, {
            goals: [farGoal({ current_amount: 500 })],
            goalContributions: [{ goal_id: 'g1', amount: 500, created_at: day(9) }],
        });
        expect(bareFunded.dailyAllowance).toBeCloseTo(bareBase.dailyAllowance, 8);
    });

    it('funding is also neutral when CASH is the binding constraint (liquid falls C, unfunded hold falls C)', () => {
        // £400 cash for 21 remaining days: unfunded hold min(300, ½ × 400) = £200.
        const before = derive(9, { walletBalance: 400, liquidCash: 400 });
        expect(before.limitingConstraint).toBe('cash');
        // Move £100 into the goal: wallet 300, hold still £300, £100 funded →
        // unfunded £200, capped at ½ × 300 = £150.
        const after = derive(9, {
            walletBalance: 300,
            liquidCash: 300,
            goals: [farGoal({ current_amount: 100 })],
            goalContributions: [{ goal_id: 'g1', amount: 100, created_at: day(9) }],
        });
        // before: (400 − min(300, 200)) / 21 ; after: (300 − min(300−100, 150)) / 21
        expect(before.dailyAllowance).toBeCloseTo((400 - 200) / 21, 8);
        expect(after.dailyAllowance).toBeCloseTo((300 - 150) / 21, 8);
        // Uncapped-by-half case (plenty of cash): exactly neutral.
        const b2 = derive(9, { walletBalance: 700, liquidCash: 700 });
        const a2 = derive(9, {
            walletBalance: 600,
            liquidCash: 600,
            goals: [farGoal({ current_amount: 100 })],
            goalContributions: [{ goal_id: 'g1', amount: 100, created_at: day(9) }],
        });
        expect(a2.dailyAllowance).toBeCloseTo(b2.dailyAllowance, 8);
    });

    it('without a contributions input the residual is documented: funding nudges the headline UP by weight × C × fraction', () => {
        const base = derive(9);
        const fundedNoRows = derive(9, { goals: [farGoal({ current_amount: 500 })] });
        // fraction = 30/365, HIGH weight 1 → X falls by 500 × 30/365 ≈ £41.10.
        expect(base.goalReserve.appliedTotal! - fundedNoRows.goalReserve.appliedTotal!)
            .toBeCloseTo(500 * (30 / 365), 6);
        expect(fundedNoRows.dailyAllowance).toBeGreaterThan(base.dailyAllowance);
    });

    it('other members\' contributions on a SHARED goal change R0 but do not offset the viewer\'s cash hold', () => {
        const withOwn = derive(9, {
            walletBalance: 400, liquidCash: 400,
            goals: [farGoal({ current_amount: 300, is_shared: true })],
            goalContributions: [{ goal_id: 'g1', amount: 300, created_at: day(9), own: true }],
        });
        const withOther = derive(9, {
            walletBalance: 400, liquidCash: 400,
            goals: [farGoal({ current_amount: 300, is_shared: true })],
            goalContributions: [{ goal_id: 'g1', amount: 300, created_at: day(9), own: false }],
        });
        // R0 (and so X) is identical...
        expect(withOther.goalReserve.appliedTotal).toBeCloseTo(withOwn.goalReserve.appliedTotal as number, 8);
        // ...but only the viewer's own money reduces the cash-side hold.
        const cashOwn = 400 / 21;                        // unfunded 0
        const cashOther = (400 - Math.min(300, 200)) / 21; // unfunded 300, capped at ½ × 400
        expect(withOwn.limitingConstraint).toBe('cash');
        expect(withOwn.dailyAllowance).toBeCloseTo(Math.min((900 - withOwn.goalReserve.appliedTotal!) / 21, cashOwn), 8);
        expect(withOther.dailyAllowance).toBeCloseTo(Math.min((900 - withOther.goalReserve.appliedTotal!) / 21, cashOther), 8);
    });

    it('NO CLIFF: a target due inside the cycle keeps its whole hold until payday, then drops out next cycle', () => {
        const due = farGoal({ target_amount: 300, target_date: '2026-09-15' }); // due day 15 of 30
        // N = 14 saving days, all inside the cycle → fraction 1 → X = £300.
        for (const k of [0, 5, 13, 14, 15, 16, 20, 29]) {
            const r = derive(k, { goals: [due] });
            expect(r.goalReserve.appliedTotal).toBeCloseTo(300, 8);
            expect(r.goalReservePerDay).toBeCloseTo(10, 8);
        }
        // The old model returned 0 from the due date on (daysUntilTarget → null).
        expect(derive(15, { goals: [due] }).goalReserve.lines).toHaveLength(1);
        // Next cycle (1 Oct → 1 Nov): the target day is before cycleStart → gone.
        const nextCycle = deriveSafeToSpend({
            profile: { ...profile, next_payday: '2026-11-01' },
            transactions: [], totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP',
            now: new Date(2026, 9, 1, 12), goals: [due],
        });
        expect(nextCycle.goalReserve.appliedTotal).toBe(0);
    });

    it('a goal created MID-cycle holds only from its creation day', () => {
        // Created 16 Sep, due 365 days later → N = 365, O = 1 Oct − 16 Sep = 15.
        const created = farGoal({ created_at: new Date(2026, 8, 16, 10).toISOString(), target_date: '2027-09-16' });
        const r = derive(19, { goals: [created] }); // 20 Sep
        expect(r.goalReserve.appliedTotal).toBeCloseTo(3650 * 15 / 365, 6); // £150
        // Same goal with no created_at is assumed to pre-date the cycle: full 30-day slice.
        const undated = derive(19, { goals: [farGoal({ target_date: '2027-09-16' })] });
        expect(undated.goalReserve.appliedTotal).toBeCloseTo(3650 * 30 / 380, 6);
        // A goal created after the due date has no saving days → nothing.
        expect(cycleHoldForGoal(
            farGoal({ created_at: new Date(2026, 8, 20).toISOString(), target_date: '2026-09-20' }),
            { priority: 'high', cycleStart: new Date(2026, 8, 1), nextPayday: new Date(2026, 9, 1), now: day(19) },
        )).toBeNull();
    });

    it('priority weights still apply to the hold (MEDIUM halves it, LOW a fifth)', () => {
        expect(derive(0, { goals: [farGoal({ priority: 'medium' })] }).goalReserve.appliedTotal).toBeCloseTo(150, 6);
        expect(derive(0, { goals: [farGoal({ priority: 'low' })] }).goalReserve.appliedTotal).toBeCloseTo(60, 6);
    });

    it('CAP: total hold ≤ ½ × (cycleBudget − bills), reported as capped, and the pool loses only the capped amount', () => {
        const huge = farGoal({ target_amount: 100000, target_date: '2026-09-30' });
        const r = derive(0, { goals: [huge] });
        expect(r.goalReserve.capped).toBe(true);
        expect(r.goalReserve.requestedTotal).toBeCloseTo(100000 * 29 / 29, 6);
        expect(r.goalReserve.appliedTotal).toBeCloseTo(450, 8);
        expect(r.goalReserve.capTotal).toBeCloseTo(450, 8);
        expect(r.goalReservePerDay).toBeCloseTo(450 / 30, 8);
        expect(r.dailyAllowance).toBeCloseTo((900 - 450) / 30, 8);

        // Bills shrink the cap basis: £200 of bills → cap ½ × 700 = £350.
        const withBills = derive(0, {
            goals: [huge],
            subscriptions: [{ amount: 200, merchant: 'Rent', cycle: 'monthly', next_billing_date: '2026-09-10' }],
        });
        expect(withBills.upcomingBillsReserve).toBe(200);
        expect(withBills.goalReserve.appliedTotal).toBeCloseTo(350, 8);
        expect(withBills.dailyAllowance).toBeCloseTo((900 - 200 - 350) / 30, 8);
    });

    it('WEEKLY cadence: the hold is sized to the 7-day cycle and the prorated weekly budget', () => {
        const weekly: SafeToSpendProfile = {
            monthly_budget: 900,
            monthly_income: 2000,
            pay_frequency: 'weekly',
            next_payday: '2026-09-08',
            working_days_only: false,
        };
        const r = deriveSafeToSpend({
            profile: weekly, transactions: [], totalLocked: 0, walletBalance: 0,
            homeCurrency: 'GBP', now: day(0), goals: [farGoal()],
        });
        expect(r.payCycle.cadence).toBe('weekly');
        expect(r.goalReserve.cycleDays).toBe(7);
        expect(r.goalReserve.appliedTotal).toBeCloseTo(10 * 7, 6); // £10/day × 7-day cycle
        expect(r.goalReservePerDay).toBeCloseTo(10, 6);
        expect(r.dailyAllowance).toBeCloseTo((r.cycleBudget - 70) / 7, 6);
    });

    it('CASH-binding: only the UNFUNDED hold (capped at ½ the cash after bills) is charged to cash', () => {
        // £200 wallet, day 1: budget pace (900 − 300)/30 = 20; cash = (200 − min(300, 100))/30.
        const r = derive(0, { walletBalance: 200, liquidCash: 200 });
        expect(r.limitingConstraint).toBe('cash');
        expect(r.dailyAllowance).toBeCloseTo(100 / 30, 8);
        // Fully funded already (contribution ≥ hold): cash side holds nothing more.
        const funded = derive(0, {
            walletBalance: 200, liquidCash: 200,
            goals: [farGoal({ current_amount: 300 })],
            goalContributions: [{ goal_id: 'g1', amount: 300, created_at: day(0) }],
        });
        expect(funded.dailyAllowance).toBeCloseTo(200 / 30, 8);
    });

    it('a goal funded to completion mid-cycle keeps its hold; completed before the cycle holds nothing', () => {
        const done = farGoal({ target_amount: 300, current_amount: 300, target_date: '2026-09-20',
            completed_at: new Date(2026, 8, 5, 10).toISOString() });
        const rows = [{ goal_id: 'g1', amount: 300, created_at: day(4) }];
        const r = derive(9, { goals: [done], goalContributions: rows });
        expect(r.goalReserve.appliedTotal).toBeCloseTo(300, 8);
        const before = { ...done, completed_at: new Date(2026, 7, 20).toISOString() };
        expect(derive(9, { goals: [before], goalContributions: [] }).goalReserve.appliedTotal).toBe(0);
        // Marked complete but never funded → nothing.
        const marked = farGoal({ target_amount: 300, current_amount: 0, target_date: '2026-09-20',
            completed_at: new Date(2026, 8, 5).toISOString() });
        expect(derive(9, { goals: [marked], goalContributions: [] }).goalReserve.appliedTotal).toBe(0);
    });

    it('STRETCH mode keeps the legacy per-day haircut (no cycle to hold from)', () => {
        const stretch: SafeToSpendProfile = { pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0, stretch_horizon_days: 30 };
        const r = deriveSafeToSpend({
            profile: stretch, transactions: [], totalLocked: 0, walletBalance: 3000, liquidCash: 3000,
            homeCurrency: 'GBP', now: day(0),
            goals: [farGoal({ target_amount: 300, target_date: '2026-10-01' })],
        });
        expect(r.isStretchMode).toBe(true);
        expect(r.goalReserve.basis).not.toBe('cycle');
        // £300 due in 30 days, HIGH → £10/day off a £100/day allowance.
        expect(r.goalReservePerDay).toBeCloseTo(10, 8);
        expect(r.dailyAllowance).toBeCloseTo(90, 8);
    });

    it('deriveCycleGoalHold with no goals is a zero, uncapped result on a cycle basis', () => {
        const r = deriveCycleGoalHold({
            goals: [], cycleStart: new Date(2026, 8, 1), nextPayday: new Date(2026, 9, 1), capBasis: 900,
        });
        expect(r.appliedTotal).toBe(0);
        expect(r.cycleDays).toBe(calendarDaysBetween(new Date(2026, 8, 1), new Date(2026, 9, 1)));
    });
});

describe('A4 — a known £0 wallet caps the headline', () => {
    it('unchanged default: wallet 0 with no linked account is UNKNOWN (null)', () => {
        expect(deriveLiquidCash({ profile: { manual_wallet_balance: 0 }, cashAccounts: [], homeCurrency: 'GBP' })).toBeNull();
        expect(deriveLiquidCash({ profile: { manual_wallet_balance: 0 }, homeCurrency: 'GBP', walletKnown: false })).toBeNull();
    });

    it('walletKnown: true turns a £0 wallet into a known £0', () => {
        expect(deriveLiquidCash({ profile: { manual_wallet_balance: 0 }, cashAccounts: [], homeCurrency: 'GBP', walletKnown: true })).toBe(0);
    });

    it('walletKnown does not alter non-zero wallets or linked-account sums', () => {
        expect(deriveLiquidCash({ profile: { manual_wallet_balance: 40 }, homeCurrency: 'GBP', walletKnown: true })).toBe(40);
        expect(deriveLiquidCash({
            profile: { manual_wallet_balance: 0 },
            cashAccounts: [{ account_type: 'TRANSACTION', balance_minor: 12500, currency: 'GBP' }],
            homeCurrency: 'GBP', walletKnown: true,
        })).toBe(125);
    });

    it('END TO END: a wallet spent to exactly £0 no longer jumps to the full budget pace', () => {
        const unknown = deriveLiquidCash({ profile: { manual_wallet_balance: 0 }, homeCurrency: 'GBP' });
        const known = deriveLiquidCash({ profile: { manual_wallet_balance: 0 }, homeCurrency: 'GBP', walletKnown: true });
        // A coffee logged EVERY day so the plain NORMAL pace applies (with nothing
        // logged the steady pace is a flat £30, and quiet days are assumed at it —
        // either would mask this cash-known-vs-unknown contrast; see
        // safeToSpendNoLogging.test.ts).
        const logged: SafeToSpendTxn[] = Array.from({ length: 9 }, (_, k) => (
            { amount: -1, category: 'Food', created_at: day(k) }));
        const base = { profile, transactions: logged, totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now: day(9) };
        const jump = deriveSafeToSpend({ ...base, liquidCash: unknown });
        const capped = deriveSafeToSpend({ ...base, liquidCash: known });
        expect(jump.safeToSpend).toBeGreaterThan(40);          // the bug: full £900 / 21
        expect(capped.safeToSpend).toBe(0);
        expect(capped.limitingConstraint).toBe('cash');
    });

    it('walletKnownFromTransactions: a manual wallet-moving row is proof; linked, sample, zero and empty are not', () => {
        expect(walletKnownFromTransactions([{ amount: -4.5, created_at: '2026-09-01T10:00:00Z' }])).toBe(true);
        expect(walletKnownFromTransactions([{ amount: 100, category: 'Initial Setup', created_at: '2026-08-01T10:00:00Z' }])).toBe(true);
        expect(walletKnownFromTransactions([{ amount: -4.5, bank_account_id: 'acc', created_at: '2026-09-01' }])).toBe(false);
        expect(walletKnownFromTransactions([{ amount: -4.5, created_at: '2026-09-01', is_sample: true }])).toBe(false);
        expect(walletKnownFromTransactions([{ amount: 0, created_at: '2026-09-01' }])).toBe(false);
        expect(walletKnownFromTransactions([])).toBe(false);
        expect(walletKnownFromTransactions(null)).toBe(false);
    });
});
