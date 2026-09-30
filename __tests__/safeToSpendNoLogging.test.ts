// 2026-09-29 — owner decision + stress findings B5/B6, pinned.
//
//  1. UNLOGGED-DAY PACING. Real prod: 197 of 209 budget users log nothing, so
//     "budget left ÷ days remaining" read as an untouched budget and the day
//     before payday offered the WHOLE remaining budget as "today". A past day is
//     assumed spent at the steady pace when it has no USER-logged spend (auto-billed
//     rows and rows matched to a tracked subscription are not logging) and sits in
//     the leading run before the first log or in a quiet run of 3+ days. So:
//     nothing logged → flat steady pace; first log → continuity; logged daily →
//     plain math; logged once then quiet → back to the steady pace after the
//     3-day grace (P2-D); a cancelled sub / £10.00-vs-£9.99 / a weekly sub charged
//     twice / a finished BNPL no longer flip a non-logger to normal maths
//     (P1-A, P1-B).
//  2. B5. A BNPL plan whose FINAL installment is due today still absorbs its
//     charge (billing has already flipped it to paid-in-full + inactive).
//  3. B6. Yesterday's like-for-like allowance reconstructs a bill that posts
//     TODAY (its subscription row has already advanced) instead of losing it.
//  4. goalHoldToday = what today's allowance actually loses to goals.
//
// Dates are local Y/M/D parts (TZ-independent). Cycle: 1 Sep → 1 Oct 2026 (30
// days) unless a test builds its own.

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
import { allowanceTrend } from '../lib/allowanceTrend';
import { deriveYesterdayAllowance } from '../lib/safeToSpendTrend';

const profile: SafeToSpendProfile = {
    monthly_budget: 900,
    monthly_income: 2000,
    pay_frequency: 'monthly',
    pay_day: 1,
    next_payday: '2026-10-01',
    working_days_only: false,
};

/** Local time on 1 Sep 2026 + k days. */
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

const coffee = (k: number, amount = -3, hour = 9): SafeToSpendTxn => ({
    amount, category: 'Food', merchant: 'Pret', created_at: day(k, hour),
});

/** One coffee on each day from `from` to `to` inclusive — a user who logs every day. */
const dailyCoffees = (from: number, to: number, amount = -1): SafeToSpendTxn[] =>
    Array.from({ length: to - from + 1 }, (_, i) => coffee(from + i, amount, 10));

function derive(k: number, over: Partial<SafeToSpendInputs> = {}, hour = 12) {
    return deriveSafeToSpend({
        profile, transactions: [], totalLocked: 0, walletBalance: 0,
        homeCurrency: 'GBP', now: day(k, hour), ...over,
    });
}

describe('no-logging pace', () => {
    it('is a FLAT £30/day across the whole cycle (was £900 on the day before payday)', () => {
        for (let k = 0; k < 30; k++) {
            const r = derive(k);
            expect(r.pacingMode).toBe('no_logging');
            expect(r.cycleDaysTotal).toBe(30);
            expect(r.dailyAllowance).toBeCloseTo(30, 8);
            expect(r.safeToSpend).toBeCloseTo(30, 8);
            if (k < 29) expect(r.projectedTomorrowAllowance).toBeCloseTo(30, 8);
            else expect(r.projectedTomorrowAllowance).toBeNull();
        }
        // The old figure on the last day, for the record: whole budget ÷ 1 day.
        expect(derive(29).payCycle.daysRemaining).toBe(1);
    });

    it('never exceeds the normal remaining ÷ days figure', () => {
        for (const k of [0, 9, 20, 29]) {
            const r = derive(k);
            expect(r.dailyAllowance).toBeLessThanOrEqual(900 / r.payCycle.daysRemaining + 1e-9);
        }
    });

    it('bills for the WHOLE cycle come off the pool — unposted, then posted (tracked charges are not "logging")', () => {
        // £60 Netflix due 20 Sep. Before it posts it is reserved; after, the linked
        // charge sits in spend-before-today. Either way the pool is 900 − 60.
        const before = derive(9, { subscriptions: [netflix()] });
        expect(before.upcomingBillsReserve).toBe(60);
        expect(before.pacingMode).toBe('no_logging');
        expect(before.dailyAllowance).toBeCloseTo((900 - 60) / 30, 8);

        const charge: SafeToSpendTxn = {
            amount: -60, merchant: 'Netflix', category: 'Subscriptions',
            description: 'Netflix – auto-billed subscription', created_at: day(19, 9),
        };
        const posted = derive(24, {
            transactions: [charge],
            subscriptions: [netflix({ next_billing_date: '2026-10-20' })],
        });
        expect(posted.upcomingBillsReserve).toBe(0);
        expect(posted.cycleSpent).toBe(60);
        expect(posted.pacingMode).toBe('no_logging');
        expect(posted.dailyAllowance).toBeCloseTo((900 - 60) / 30, 8);   // flat across the bill
    });

    it('holds the goal reserve from the pool: (900 − bills − 300) ÷ 30, flat', () => {
        for (const k of [0, 12, 25]) {
            const r = derive(k, { goals: [trip()] });
            expect(r.pacingMode).toBe('no_logging');
            expect(r.goalReserve.appliedTotal).toBeCloseTo(300, 8);
            expect(r.dailyAllowance).toBeCloseTo(20, 8);
            expect(r.allowanceBeforeGoalHold).toBeCloseTo(30, 8);
            // In this pace a goal costs exactly the stable cycle figure, every day.
            expect(r.goalHoldToday).toBeCloseTo(10, 8);
            expect(r.goalHoldToday).toBeCloseTo(r.goalReservePerDay, 8);
        }
    });

    it('the cash cap still applies on top of the steady pace', () => {
        const capped = derive(9, { liquidCash: 63 });          // £63 ÷ 21 days = £3/day
        expect(capped.pacingMode).toBe('no_logging');
        expect(capped.limitingConstraint).toBe('cash');
        expect(capped.dailyAllowance).toBeCloseTo(3, 8);
        expect(capped.projectedTomorrowAllowance).toBeCloseTo(63 / 20, 8);

        const rich = derive(9, { liquidCash: 5000 });
        expect(rich.limitingConstraint).toBe('budget');
        expect(rich.dailyAllowance).toBeCloseTo(30, 8);
        expect(derive(9, { liquidCash: null }).limitingConstraint).toBeNull();
    });

    it('a tracked subscription charge alone is NOT logging; any other spend is', () => {
        const charge: SafeToSpendTxn = {
            amount: -60, merchant: 'Netflix', category: 'Subscriptions',
            description: 'Netflix – auto-billed subscription', created_at: day(19, 9),
        };
        const subs = [netflix({ next_billing_date: '2026-10-20' })];
        expect(derive(20, { transactions: [charge], subscriptions: subs }).pacingMode).toBe('no_logging');
        expect(derive(20, { transactions: [charge, coffee(19)], subscriptions: subs }).pacingMode).toBe('partial');
        // An auto-billed row is our own biller's, never the user's: it is not logging
        // even when no live subscription matches it any more (cancelled / deleted).
        expect(derive(20, { transactions: [charge] }).pacingMode).toBe('no_logging');
        // The same charge WITHOUT the marker and with no tracked subscription to
        // explain it is the user's own spending.
        const plain = { ...charge, description: null };
        expect(derive(20, { transactions: [plain] }).pacingMode).toBe('partial');
        // A linked-account purchase counts exactly like a manual one.
        expect(derive(20, { transactions: [{ ...coffee(19), bank_account_id: 'acc' }] }).pacingMode).toBe('partial');
        // Income / transfers / adjustments are not spend, so they do not end no-logging.
        expect(derive(20, {
            transactions: [
                { amount: 500, category: 'Salary', created_at: day(10) },
                { amount: -50, category: 'Manual Stash', created_at: day(11) },
            ],
        }).pacingMode).toBe('no_logging');
    });

    it('logging never jumps the allowance: £900, 6 days left, £30/day → log £3 → £30 allowance, £27 left (was £147)', () => {
        // Day 25 of 30 (6 days left). Nothing logged: the flat £30 steady pace.
        const before = derive(24);
        expect(before.payCycle.daysRemaining).toBe(6);
        expect(before.pacingMode).toBe('no_logging');
        // The flat £30 IS the assumption: 24 elapsed days × £30 = £720 (the pool is
        // then £180 over 6 days) — never shown as spend, never in cycleSpent.
        expect(before.assumedUnloggedSpend).toBeCloseTo(24 * 30, 8);
        expect(before.cycleSpent).toBe(0);
        expect(before.dailyAllowance).toBeCloseTo(30, 8);
        expect(before.safeToSpend).toBeCloseTo(30, 8);

        // Log a £3 coffee. The 24 days before today are assumed spent at £30 (£720),
        // so the pool is £180 over 6 days = £30 — continuity — and today's £3 drains it.
        const after = derive(24, { transactions: [coffee(24, -3, 11)] }, 20);
        expect(after.pacingMode).toBe('partial');
        expect(after.assumedUnloggedSpend).toBeCloseTo(24 * 30, 8);
        expect(after.cycleSpent).toBe(3);                          // the assumption is NOT reported as spend
        expect(after.dailyAllowance).toBeCloseTo(30, 8);
        expect(after.safeToSpend).toBeCloseTo(27, 8);              // £30 − £3
        // Tomorrow is the ordinary rollover of the £27 left today over 5 days
        // ((900 − 720 − 3) ÷ 5 = £35.40), nowhere near the old £179.40 jump.
        expect(after.projectedTomorrowAllowance).toBeCloseTo((900 - 720 - 3) / 5, 8);
        // …and it is what tomorrow really shows.
        const tomorrow = derive(25, { transactions: [coffee(24, -3, 11)] }, 9);
        expect(tomorrow.dailyAllowance).toBeCloseTo((900 - 720 - 3) / 5, 8);
        // The old behaviour, for the record: pool ÷ days left = £150, safe £147.
        expect(900 / 6 - 3).toBeCloseTo(147, 8);
    });

    it('the allowance is identical the instant before and after the first entry, on every day of the cycle', () => {
        for (const k of [0, 1, 5, 14, 22, 28]) {
            const idle = derive(k);
            const logged = derive(k, { transactions: [coffee(k, -3, 11)] }, 20);
            expect(logged.dailyAllowance).toBeCloseTo(idle.dailyAllowance, 8);
            expect(logged.safeToSpend).toBeCloseTo(idle.dailyAllowance - 3, 8);
        }
    });

    it('a mid-cycle start: only the days BEFORE the first logged spend are assumed (tracked bills do not count as logging)', () => {
        // Netflix £60 posted on day 5 (tracked, so not "logging"); first real entry on day 15.
        const charge: SafeToSpendTxn = {
            amount: -60, merchant: 'Netflix', category: 'Subscriptions',
            description: 'Netflix – auto-billed subscription', created_at: day(4, 9),
        };
        const subs = [netflix({ next_billing_date: '2026-10-20' })];
        const s = (900 - 60) / 30;                                 // £28 steady, bill posted
        const r = derive(14, { transactions: [charge, coffee(14, -10, 11)], subscriptions: subs }, 20);
        expect(r.pacingMode).toBe('partial');
        expect(r.assumedUnloggedSpend).toBeCloseTo(s * 14, 8);     // 14 days before day 15, not 4
        expect(r.dailyAllowance).toBeCloseTo(s, 8);                // continuity
        expect(r.safeToSpend).toBeCloseTo(s - 10, 8);
        // Three days later, having logged only that coffee: ordinary remaining ÷ days.
        const later = derive(17, { transactions: [charge, coffee(14, -10, 11)], subscriptions: subs });
        expect(later.dailyAllowance).toBeCloseTo((900 - 60 - 10 - s * 14) / later.payCycle.daysRemaining, 8);
        // A LINKED charge bigger than its subscription (no marker) leaves a discretionary
        // surplus beyond the tolerance: that IS logging, on the charge's own day.
        const linked = (k: number, amount: number): SafeToSpendTxn => ({
            amount, merchant: 'Netflix', category: 'Subscriptions', bank_account_id: 'acc', created_at: day(k, 9),
        });
        const big = derive(19, { transactions: [linked(19, -70)], subscriptions: subs }, 20);
        expect(big.pacingMode).toBe('partial');
        expect(big.assumedUnloggedSpend).toBeCloseTo(s * 19, 8);    // £28 × the 19 days before it
        // A £4 surplus on a £60 sub is within max(£1, 10%) — the whole charge is the bill.
        const near = derive(19, { transactions: [linked(19, -64)], subscriptions: subs }, 20);
        expect(near.pacingMode).toBe('no_logging');
    });

    it('logged EVERY day → no assumption at all: identical to the plain remaining ÷ days-left math', () => {
        for (const k of [1, 6, 15, 27]) {
            const txns = dailyCoffees(0, k - 1, -5);
            const r = derive(k, { transactions: txns });
            expect(r.assumedUnloggedSpend).toBe(0);
            expect(r.pacingMode).toBe('normal');
            const spentBefore = r.cycleSpent - r.todaySpending;
            expect(r.dailyAllowance).toBeCloseTo((900 - spentBefore) / r.payCycle.daysRemaining, 8);
        }
        // A single quiet day (or two) between logged days is a genuine frugal day: rollover kept.
        const gap2 = derive(9, { transactions: [...dailyCoffees(0, 5, -5), ...dailyCoffees(8, 8, -5)] });
        expect(gap2.assumedUnloggedSpend).toBe(0);
        // Three quiet days are not: they are assumed at the steady pace.
        const gap3 = derive(9, { transactions: [...dailyCoffees(0, 4, -5), ...dailyCoffees(8, 8, -5)] });
        expect(gap3.assumedUnloggedSpend).toBeGreaterThan(0);
    });

    it('a genuine underspender after starting to log still sees rollover; an exact spender stays flat', () => {
        // Start on day 10 (10 lead-in days assumed at £30 = £300).
        const under: SafeToSpendTxn[] = [];
        const exact: SafeToSpendTxn[] = [];
        for (let k = 10; k < 20; k++) {
            under.push(coffee(k, -10, 9));
            exact.push(coffee(k, -30, 9));
        }
        const u = derive(20, { transactions: under });
        expect(u.assumedUnloggedSpend).toBeCloseTo(300, 8);
        expect(u.dailyAllowance).toBeCloseTo((900 - 300 - 100) / 10, 8);       // £50 > the £30 steady pace
        expect(u.dailyAllowance).toBeGreaterThan(30);
        const e = derive(20, { transactions: exact });
        expect(e.dailyAllowance).toBeCloseTo(30, 8);                            // flat when spending the allowance
        // …and never below the steady pace by mere logging: an overspender sinks below it.
        const over = derive(20, { transactions: Array.from({ length: 10 }, (_, i) => coffee(10 + i, -40, 9)) });
        expect(over.dailyAllowance).toBeCloseTo((900 - 300 - 400) / 10, 8);     // £20
    });

    it('goal hold: continuous with no-logging (a goal costs the same £10 the moment the first entry lands)', () => {
        const idle = derive(24, { goals: [trip()] });
        expect(idle.dailyAllowance).toBeCloseTo(20, 8);
        expect(idle.goalHoldToday).toBeCloseTo(10, 8);
        const logged = derive(24, { goals: [trip()], transactions: [coffee(24, -3, 11)] }, 20);
        expect(logged.pacingMode).toBe('partial');
        expect(logged.assumedUnloggedSpend).toBeCloseTo(24 * 20, 8);            // steady WITH the hold
        expect(logged.dailyAllowance).toBeCloseTo(20, 8);
        expect(logged.allowanceBeforeGoalHold).toBeCloseTo(30, 8);              // steady WITHOUT it
        expect(logged.goalHoldToday).toBeCloseTo(10, 8);
        expect(logged.goalHoldToday).toBeCloseTo(logged.goalReservePerDay, 8);
        expect(logged.safeToSpend).toBeCloseTo(17, 8);
        // Tomorrow follows: (900 − 300 − 3 − 480) ÷ 5.
        expect(logged.projectedTomorrowAllowance).toBeCloseTo((900 - 300 - 3 - 480) / 5, 8);
        // The day after, "what goals cost today" is still allowanceBeforeGoalHold − dailyAllowance.
        const next = derive(25, { goals: [trip()], transactions: [coffee(24, -3, 11)] });
        expect(next.goalHoldToday).toBeGreaterThan(0);
        expect(next.goalHoldToday).toBeCloseTo(next.allowanceBeforeGoalHold - next.dailyAllowance, 8);
    });

    it('the cash cap still applies on top, today and in tomorrow\'s projection', () => {
        // £18 in the wallet after a £3 manual coffee → £21 at the start of the day ÷ 6 days.
        const r = derive(24, { transactions: [coffee(24, -3, 11)], liquidCash: 18 }, 20);
        expect(r.pacingMode).toBe('partial');
        expect(r.limitingConstraint).toBe('cash');
        expect(r.dailyAllowance).toBeCloseTo(21 / 6, 8);
        expect(r.safeToSpend).toBeCloseTo(21 / 6 - 3, 8);
        expect(r.projectedTomorrowAllowance).toBeCloseTo(18 / 5, 8);
        // Plenty of cash: the (continuous) budget figure stands.
        const rich = derive(24, { transactions: [coffee(24, -3, 11)], liquidCash: 5000 }, 20);
        expect(rich.limitingConstraint).toBe('budget');
        expect(rich.dailyAllowance).toBeCloseTo(30, 8);
    });

    it('weekly cadence: starting to log mid-week is continuous too', () => {
        const weekly: SafeToSpendProfile = {
            monthly_budget: 433.3, monthly_income: 2000, pay_frequency: 'weekly',
            pay_day: 1, next_payday: '2026-09-08', working_days_only: false,
        };
        const perDay = 433.3 / 4.333 / 7;
        const at = (k: number, txns: SafeToSpendTxn[]) => deriveSafeToSpend({
            profile: weekly, transactions: txns, totalLocked: 0, walletBalance: 0,
            homeCurrency: 'GBP', now: day(k, 20),
        });
        const idle = at(4, []);
        const logged = at(4, [coffee(4, -2, 11)]);
        expect(idle.dailyAllowance).toBeCloseTo(perDay, 6);
        expect(logged.pacingMode).toBe('partial');
        expect(logged.assumedUnloggedSpend).toBeCloseTo(perDay * 4, 6);
        expect(logged.dailyAllowance).toBeCloseTo(perDay, 6);
        expect(logged.safeToSpend).toBeCloseTo(perDay - 2, 6);
    });

    it('the trend arrow is flat across the first entry (yesterday had no logging, so it was the steady pace)', () => {
        const now = day(24, 20);
        const inputs: SafeToSpendInputs = {
            profile, transactions: [coffee(24, -3, 11)], totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now,
        };
        const today = deriveSafeToSpend(inputs);
        const yesterday = deriveYesterdayAllowance(inputs, today, now) as number;
        expect(yesterday).toBeCloseTo(30, 8);
        expect(allowanceTrend(today.dailyAllowance, yesterday)).toBe('flat');
        // A day later the arrow compares two like-for-like normal figures (£30 → £35.40).
        const now2 = day(25, 20);
        const inputs2: SafeToSpendInputs = { ...inputs, now: now2 };
        const today2 = deriveSafeToSpend(inputs2);
        expect(deriveYesterdayAllowance(inputs2, today2, now2)).toBeCloseTo(30, 8);
        expect(today2.dailyAllowance).toBeCloseTo(35.4, 8);
    });

    it('normal pacing keeps the goal cost at hold ÷ days left (goalHoldToday ≠ the cycle pace)', () => {
        // Logged every day (no unlogged day), so plain remaining ÷ days-left math.
        const r = derive(9, { goals: [trip()], transactions: dailyCoffees(0, 8) });
        expect(r.pacingMode).toBe('normal');
        expect(r.assumedUnloggedSpend).toBe(0);
        expect(r.goalHoldToday).toBeCloseTo(300 / 21, 6);
        expect(r.goalReservePerDay).toBeCloseTo(10, 8);
    });

    it('weekly cadence: a week\'s share of the budget, flat over 7 days', () => {
        const weekly: SafeToSpendProfile = {
            monthly_budget: 433.3, monthly_income: 2000, pay_frequency: 'weekly',
            pay_day: 1, next_payday: '2026-09-08', working_days_only: false,
        };
        const perWeek = 433.3 / 4.333;
        for (const k of [0, 3, 6]) {
            const r = deriveSafeToSpend({
                profile: weekly, transactions: [], totalLocked: 0, walletBalance: 0,
                homeCurrency: 'GBP', now: day(k),
            });
            expect(r.pacingMode).toBe('no_logging');
            expect(r.cycleBudget).toBeCloseTo(perWeek, 6);
            expect(r.cycleDaysTotal).toBe(7);
            expect(r.dailyAllowance).toBeCloseTo(perWeek / 7, 6);
        }
    });

    it('is budget-mode only: stretch and budgetless cash users stay on the normal math', () => {
        const stretch: SafeToSpendProfile = { pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0, stretch_horizon_days: 30 } as SafeToSpendProfile;
        const s = derive(9, { profile: stretch, walletBalance: 300, liquidCash: 300 });
        expect(s.isStretchMode).toBe(true);
        expect(s.pacingMode).toBe('normal');
        const noBudget = derive(9, { profile: { ...profile, monthly_budget: 0 }, liquidCash: 210 });
        expect(noBudget.pacingMode).toBe('normal');
        expect(noBudget.dailyAllowance).toBeCloseTo(210 / 21, 8);
    });
});

describe('B5 — the final BNPL installment still absorbs its charge on the day', () => {
    const klarnaDone = (over: Partial<SafeToSpendSubscription> = {}): SafeToSpendSubscription => ({
        merchant: 'Klarna', amount: 50, cycle: 'monthly', billing_day: 10, next_billing_date: '2026-09-10',
        is_bnpl: true, bnpl_installment_count: 3, bnpl_installments_paid: 3, is_active: false, ...over,
    });
    const linkedCharge = (k: number): SafeToSpendTxn => ({
        amount: -50, merchant: 'Klarna', category: 'Shopping', bank_account_id: 'acc', created_at: day(k, 9),
    });

    it('3/3 due today, linked charge lands: absorbed, allowance unchanged, headline not zeroed', () => {
        // BEFORE the last installment: 2/3 paid, £50 reserved, due today.
        const before = derive(9, {
            subscriptions: [klarnaDone({ bnpl_installments_paid: 2, is_active: true })],
            transactions: [coffee(3, -1)],
        });
        expect(before.upcomingBillsReserve).toBe(50);
        // AFTER: billing has marked it 3/3 + inactive and the linked charge landed.
        const after = derive(9, {
            subscriptions: [klarnaDone()],
            transactions: [coffee(3, -1), linkedCharge(9)],
        });
        expect(after.upcomingBillsReserve).toBe(0);
        expect(after.todaySubscriptionCharges).toBeCloseTo(50, 8);
        expect(after.todaySpending).toBe(0);
        expect(after.dailyAllowance).toBeCloseTo(before.dailyAllowance, 8);
        expect(after.safeToSpend).toBeCloseTo(before.safeToSpend, 8);
        expect(after.safeToSpend).toBeGreaterThan(0);
    });

    it('a finished plan OUTSIDE the grace window reserves nothing and absorbs nothing', () => {
        // Final due date 3 days ago (grace is 2): a charge today is fresh spending.
        const old = derive(9, {
            subscriptions: [klarnaDone({ next_billing_date: '2026-09-07', billing_day: 7 })],
            transactions: [{ ...linkedCharge(9), description: 'Klarna – auto-billed subscription' }],
        });
        expect(old.todaySubscriptionCharges).toBe(0);
        expect(old.todaySpending).toBeCloseTo(50, 8);
        // Two days late (posting lag) is still inside the window.
        const late = derive(9, {
            subscriptions: [klarnaDone({ next_billing_date: '2026-09-08', billing_day: 8 })],
            transactions: [linkedCharge(9)],
        });
        expect(late.todaySubscriptionCharges).toBeCloseTo(50, 8);
    });

    it('a cancelled (inactive) plan that was NOT finished never absorbs', () => {
        const r = derive(9, {
            subscriptions: [klarnaDone({ bnpl_installments_paid: 1 })],
            transactions: [linkedCharge(9)],
        });
        expect(r.todaySubscriptionCharges).toBe(0);
    });
});

describe('B6 — yesterday\'s allowance includes a bill that posts TODAY', () => {
    // Cycle 21 Sep → 21 Oct (30 days). Today = 1 Oct (20 days left); yesterday
    // 30 Sep had 21. Netflix £60 posts today; its row has already advanced.
    const cycleProfile: SafeToSpendProfile = { ...profile, pay_day: 21, next_payday: '2026-10-21' };
    const now = new Date(2026, 9, 1, 12, 0, 0);
    const charge: SafeToSpendTxn = {
        amount: -60, merchant: 'Netflix', category: 'Subscriptions', bank_account_id: 'acc',
        created_at: new Date(2026, 9, 1, 9, 0, 0),
    };
    const subs = [netflix({ billing_day: 1, next_billing_date: '2026-11-01' })];
    const inputs = (txns: SafeToSpendTxn[]): SafeToSpendInputs => ({
        profile: cycleProfile, transactions: txns, totalLocked: 0, walletBalance: 0,
        homeCurrency: 'GBP', now, subscriptions: subs,
    });

    it('yesterday reads the £60 as reserved: (900 − 60 − 21) ÷ 21, and the arrow is up not down', () => {
        // £2.10 logged on each of 21–30 Sep (£21), so no day is assumed.
        const earlier = Array.from({ length: 10 }, (_, i): SafeToSpendTxn => (
            { amount: -2.1, category: 'Food', created_at: new Date(2026, 8, 21 + i, 10, 0, 0) }));
        const txns = [...earlier, charge];
        const today = deriveSafeToSpend(inputs(txns));
        expect(today.payCycle.daysRemaining).toBe(20);
        expect(today.pacingMode).toBe('normal');
        expect(today.dailyAllowance).toBeCloseTo((900 - 60 - 21) / 20, 8);

        const yesterday = deriveYesterdayAllowance(inputs(txns), today, now) as number;
        // 30 Sep: £18.90 spent before it, the £60 reserved (posted today).
        expect(yesterday).toBeCloseTo((900 - 60 - 18.9) / 21, 8);            // £39.10
        // Without the fix yesterday ignored the bill: (900 − 18.9) ÷ 21 = £41.96.
        expect(yesterday).toBeLessThan((900 - 18.9) / 21 - 1);
        expect(allowanceTrend(today.dailyAllowance, yesterday)).toBe('up');
    });

    it('a user who has logged nothing sees a flat £28 both days (no-logging pace, bill folded in)', () => {
        const today = deriveSafeToSpend(inputs([charge]));
        expect(today.pacingMode).toBe('no_logging');
        expect(today.dailyAllowance).toBeCloseTo(28, 8);                   // (900 − 60) ÷ 30
        const yesterday = deriveYesterdayAllowance(inputs([charge]), today, now) as number;
        expect(yesterday).toBeCloseTo(28, 8);
        expect(allowanceTrend(today.dailyAllowance, yesterday)).toBe('flat');
    });

    it('an untracked charge today is NOT pulled into yesterday (only tracked subscription charges are)', () => {
        const lunch: SafeToSpendTxn = { amount: -60, merchant: 'Restaurant', category: 'Food', created_at: new Date(2026, 9, 1, 9) };
        const earlier = Array.from({ length: 10 }, (_, i): SafeToSpendTxn => (
            { amount: -2.1, category: 'Food', created_at: new Date(2026, 8, 21 + i, 10) }));
        const today = deriveSafeToSpend(inputs([...earlier, lunch]));
        const yesterday = deriveYesterdayAllowance(inputs([...earlier, lunch]), today, now) as number;
        expect(yesterday).toBeCloseTo((900 - 18.9) / 21, 8);
    });
});

describe('goalHoldToday', () => {
    it('is what today actually loses: hold ÷ days left mid-cycle (268-vs-143 class of gap), not the cycle pace', () => {
        // £900 budget, HIGH goal X = £300, 6 days left, one logged coffee.
        const r = derive(24, { goals: [trip()], transactions: dailyCoffees(0, 23) });
        expect(r.goalHoldToday).toBeCloseTo(300 / 6, 6);                  // £50/day
        expect(r.goalReservePerDay).toBeCloseTo(10, 8);                   // stable cycle pace
        expect(r.allowanceBeforeGoalHold - r.dailyAllowance).toBeCloseTo(r.goalHoldToday, 8);
    });

    it('is 0 with no goals, and the cash-bound figure when cash binds', () => {
        expect(derive(9).goalHoldToday).toBe(0);
        const r = derive(9, { goals: [trip()], liquidCash: 210, transactions: dailyCoffees(0, 8) });
        expect(r.limitingConstraint).toBe('cash');
        expect(r.goalHoldToday).toBeCloseTo(r.allowanceBeforeGoalHold - r.dailyAllowance, 10);
        expect(r.goalHoldToday).toBeCloseTo(r.cashGoalHold / r.payCycle.daysRemaining, 8);
    });

    it('stretch mode: the per-day haircut', () => {
        const stretch: SafeToSpendProfile = { pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0, stretch_horizon_days: 20 } as SafeToSpendProfile;
        const r = derive(4, {
            profile: stretch, walletBalance: 500, liquidCash: 500,
            goals: [trip({ target_date: '2026-12-01', target_amount: 400 })],
        });
        expect(r.isStretchMode).toBe(true);
        expect(r.goalHoldToday).toBeGreaterThan(0);
        expect(r.goalHoldToday).toBeCloseTo(r.goalReservePerDay, 8);
    });
});
