// paydayLogic (imported transitively via lib/safeToSpend → utils/payCycle)
// pulls in expo-calendar at module load; mock it so jest doesn't try to load
// the native module. Matches __tests__/payCycle.test.ts.
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import fs from 'fs';
import path from 'path';

import {
    deriveLiquidCash,
    deriveSafeToSpend,
    type SafeToSpendProfile,
    type SafeToSpendTxn,
    type SafeToSpendSubscription,
} from '../lib/safeToSpend';
import { calculateDailySafeToSpend, calculateDailyAllowance, getPayCycle } from '../utils/payCycle';

// Fixed "now" so the pay-cycle window is deterministic. June 22 2026 local.
const NOW = new Date(2026, 5, 22, 12, 0, 0);

const monthlyProfile: SafeToSpendProfile = {
    pay_frequency: 'monthly',
    monthly_income: 800,
    monthly_budget: 548,
    pay_day: 21,
    next_payday: '2026-07-20',
    stretch_horizon_days: 30,
};

// Cycle for monthlyProfile @ NOW: cycleStart=2026-06-21, payday=2026-07-20,
// daysRemaining=28.
const txns: SafeToSpendTxn[] = [
    { amount: -10, category: 'Food', created_at: '2026-06-22T09:00:00Z' },   // today + in cycle
    { amount: -20, category: 'Food', created_at: '2026-06-21T09:00:00Z' },   // in cycle, not today
    { amount: -15, category: 'Food', created_at: '2026-06-20T09:00:00Z' },   // before cycle start
    { amount: 6, category: 'Split bill', created_at: '2026-06-22T08:00:00Z' }, // income, ignored
];

describe('deriveSafeToSpend — non-stretch (budget) mode', () => {
    it('counts only real spend inside the pay cycle / today windows', () => {
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW });
        expect(r.isStretchMode).toBe(false);
        expect(r.payCycle.daysRemaining).toBe(28);
        expect(r.cycleSpent).toBeCloseTo(30, 2);   // -10 + -20
        expect(r.todaySpending).toBeCloseTo(10, 2); // only today's -10
    });

    it('matches the leaf formula exactly (no divergence from the shared math)', () => {
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW });
        const days = getPayCycle(monthlyProfile, NOW).daysRemaining;
        expect(r.safeToSpend).toBeCloseTo(calculateDailySafeToSpend(548, 30, 10, days), 4);
        expect(r.dailyAllowance).toBeCloseTo(calculateDailyAllowance(548, 30, 10, days), 4);
    });

    // The bug that started all this: a downward manual balance 'Adjustment' must
    // NOT change safe-to-spend. This is the regression guard.
    it('ignores manual balance Adjustment rows', () => {
        const withAdjustment = [
            ...txns,
            { amount: -5908.54, category: 'Adjustment', created_at: '2026-06-22T10:00:00Z' },
        ];
        const base = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW });
        const adj = deriveSafeToSpend({ profile: monthlyProfile, transactions: withAdjustment, totalLocked: 0, walletBalance: 1000, now: NOW });
        expect(adj.cycleSpent).toBeCloseTo(base.cycleSpent, 2);
        expect(adj.safeToSpend).toBeCloseTo(base.safeToSpend, 2);
    });

    it('ignores internal transfers (Manual Stash / Goal)', () => {
        const withTransfers = [
            ...txns,
            { amount: -99.98, category: 'Manual Stash', created_at: '2026-06-22T10:00:00Z' },
            { amount: -335, category: 'Goal', created_at: '2026-06-22T10:00:00Z' },
        ];
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: withTransfers, totalLocked: 0, walletBalance: 1000, now: NOW });
        expect(r.cycleSpent).toBeCloseTo(30, 2); // unchanged
    });

    it('ignores linked credit-card repayments already represented by card purchases', () => {
        const withRepayment: SafeToSpendTxn[] = [
            ...txns,
            {
                amount: -500,
                category: 'Credit Card Payment',
                bank_account_id: 'linked-current-account',
                created_at: '2026-06-22T10:00:00Z',
            },
        ];
        const r = deriveSafeToSpend({
            profile: monthlyProfile,
            transactions: withRepayment,
            totalLocked: 0,
            walletBalance: 1000,
            now: NOW,
        });
        expect(r.cycleSpent).toBeCloseTo(30, 2);
    });

    // Foreign-currency linked-account spend must NOT deflate a home-currency
    // budget: a €500 card charge cannot subtract £500 of budget with no FX.
    // This is the regression guard for the open-banking import polluting the
    // Daily Safe to Spend hero (imported EUR rows counted as home currency).
    it('excludes foreign-currency linked-account spend when homeCurrency is set', () => {
        const withForeignBank: SafeToSpendTxn[] = [
            ...txns,
            // Foreign-currency BANK row — must be dropped from the GBP total.
            { amount: -500, category: 'Shopping', created_at: '2026-06-22T09:00:00Z', currency_code: 'EUR', bank_account_id: 'acc-eur' },
            // Home-currency BANK row — must still count (real GBP card spend).
            { amount: -25, category: 'Food', created_at: '2026-06-22T09:00:00Z', currency_code: 'GBP', bank_account_id: 'acc-gbp' },
        ];
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: withForeignBank, totalLocked: 0, walletBalance: 1000, now: NOW, homeCurrency: 'GBP' });
        // 30 (manual GBP) + 25 (home-currency bank) — the €500 is excluded.
        expect(r.cycleSpent).toBeCloseTo(55, 2);
        expect(r.todaySpending).toBeCloseTo(35, 2); // today's -10 + -25 bank, not the €500
    });

    // Manual entries inherit the currency_code column default and are NOT a
    // trustworthy currency signal — a non-GBP user's manual rows may read 'GBP'.
    // Only bank_account_id rows are currency-filtered, so manual spend always
    // counts regardless of a mismatching stored currency_code.
    it('never drops manual entries on a currency mismatch (only bank rows are filtered)', () => {
        const manualMislabelled: SafeToSpendTxn[] = [
            // Manual row (no bank_account_id) with a stale 'GBP' default while the
            // user is really on EUR — must still count toward the EUR budget.
            { amount: -40, category: 'Food', created_at: '2026-06-22T09:00:00Z', currency_code: 'GBP', bank_account_id: null },
        ];
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: manualMislabelled, totalLocked: 0, walletBalance: 1000, now: NOW, homeCurrency: 'EUR' });
        expect(r.cycleSpent).toBeCloseTo(40, 2);
    });

    // Backward-compatible: with no homeCurrency, every countable row counts
    // (legacy behaviour — existing callers that don't thread currency).
    it('counts every countable row when homeCurrency is omitted', () => {
        const withForeignBank: SafeToSpendTxn[] = [
            ...txns,
            { amount: -500, category: 'Shopping', created_at: '2026-06-22T09:00:00Z', currency_code: 'EUR', bank_account_id: 'acc-eur' },
        ];
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: withForeignBank, totalLocked: 0, walletBalance: 1000, now: NOW });
        expect(r.cycleSpent).toBeCloseTo(530, 2); // 30 + 500, no exclusion
    });

    // The whole point of the refactor: identical inputs → identical output, so
    // the dashboard and both Atlas paths can never report different numbers.
    it('is deterministic for identical inputs (dashboard == Atlas)', () => {
        const a = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW });
        const b = deriveSafeToSpend({ profile: monthlyProfile, transactions: [...txns], totalLocked: 0, walletBalance: 1000, now: NOW });
        expect(b.safeToSpend).toBe(a.safeToSpend);
        expect(b.dailyAllowance).toBe(a.dailyAllowance);
    });
});

describe('deriveSafeToSpend — stretch mode', () => {
    const stretchProfile: SafeToSpendProfile = {
        pay_frequency: 'ondemand', // irregular
        monthly_income: 0,          // no estimate → stretch
        stretch_horizon_days: 30,
    };

    // The allowance is the START-OF-DAY envelope: today's manual spend is
    // added back (the balance trigger already deducted it from the wallet)
    // before dividing by the horizon, then today's spending drains the
    // headline — exactly like budget mode. totalLocked is NOT subtracted:
    // transfer_to_pot already removed stashed money from the wallet at
    // transfer time (audit F4 — subtracting again double-deducted the move).
    it('spreads the start-of-day wallet over the horizon and drains by today\'s spending', () => {
        // txns include a manual −10 today, so start-of-day wallet = 689.17 + 10.
        const r = deriveSafeToSpend({ profile: stretchProfile, transactions: txns, totalLocked: 99.98, walletBalance: 689.17, now: NOW });
        expect(r.isStretchMode).toBe(true);
        expect(r.dailyAllowance).toBeCloseTo((689.17 + 10) / 30, 4);
        expect(r.safeToSpend).toBeCloseTo(r.dailyAllowance - 10, 4);
    });

    it('uses the FULL liquid position when provided — linked cash counts in stretch mode (audit 2026-08-27)', () => {
        // £50 manual wallet beside a £1,200 linked current account used to
        // show £50/30 ≈ £1.67/day: the stretch branch read the manual wallet
        // only. With liquidCash provided (wallet + linked, via
        // deriveLiquidCash) the envelope must spread the whole position.
        const r = deriveSafeToSpend({
            profile: stretchProfile,
            transactions: [],
            totalLocked: 0,
            walletBalance: 50,
            liquidCash: 1250,
            now: NOW,
        });
        expect(r.dailyAllowance).toBeCloseTo(1250 / 30, 4);
        expect(r.projectedTomorrowAllowance).toBeCloseTo(1250 / 30, 4);
    });

    it('falls back to the manual wallet when the liquid position is unknown', () => {
        const r = deriveSafeToSpend({
            profile: stretchProfile,
            transactions: [],
            totalLocked: 0,
            walletBalance: 300,
            liquidCash: null,
            now: NOW,
        });
        expect(r.dailyAllowance).toBeCloseTo(300 / 30, 4);
    });

    it('keeps the allowance stable through the day as manual spend lands', () => {
        // Same user before vs after a £10 manual purchase today: the wallet
        // dropped by 10 and the txn appeared. The envelope must not move; only
        // the headline drains.
        const before = deriveSafeToSpend({ profile: stretchProfile, transactions: [], totalLocked: 99.98, walletBalance: 699.17, now: NOW });
        const after = deriveSafeToSpend({
            profile: stretchProfile,
            transactions: [{ amount: -10, category: 'Food', created_at: '2026-06-22T09:00:00Z' }],
            totalLocked: 99.98,
            walletBalance: 689.17,
            now: NOW,
        });
        expect(after.dailyAllowance).toBeCloseTo(before.dailyAllowance, 4);
        expect(after.safeToSpend).toBeCloseTo(before.safeToSpend - 10, 4);
    });

    it('drains for linked-card spend WITHOUT adding it back to the wallet', () => {
        // A bank-account purchase never touches the manual wallet, so there is
        // nothing to add back — but it still counts as spending today.
        const r = deriveSafeToSpend({
            profile: stretchProfile,
            transactions: [{ amount: -10, category: 'Food', created_at: '2026-06-22T09:00:00Z', bank_account_id: 'acc-1' }],
            totalLocked: 0,
            walletBalance: 600,
            now: NOW,
        });
        expect(r.dailyAllowance).toBeCloseTo(600 / 30, 4);
        expect(r.safeToSpend).toBeCloseTo(600 / 30 - 10, 4);
    });

    it('reserves subscription charges due within the stretch horizon', () => {
        const subs: SafeToSpendSubscription[] = [
            // Due inside the 30-day horizon (22 Jun → 22 Jul window).
            { amount: 60, cycle: 'monthly', billing_day: 1, next_billing_date: '2026-07-01' },
            // Due after the horizon — must not reserve.
            { amount: 500, cycle: 'monthly', billing_day: 25, next_billing_date: '2026-07-25' },
        ];
        const r = deriveSafeToSpend({ profile: stretchProfile, transactions: [], totalLocked: 0, walletBalance: 600, now: NOW, subscriptions: subs });
        expect(r.upcomingBillsReserve).toBeCloseTo(60, 2);
        expect(r.dailyAllowance).toBeCloseTo((600 - 60) / 30, 4);
    });

    it('ignores totalLocked — the wallet is already net of pot transfers (audit F4)', () => {
        const r = deriveSafeToSpend({ profile: stretchProfile, transactions: [], totalLocked: 1000, walletBalance: 500, now: NOW });
        expect(r.safeToSpend).toBeCloseTo(500 / 30, 4);
    });

    it('floors at 0 when the wallet is overdrawn', () => {
        const r = deriveSafeToSpend({ profile: stretchProfile, transactions: [], totalLocked: 0, walletBalance: -120, now: NOW });
        expect(r.dailyAllowance).toBe(0);
        expect(r.safeToSpend).toBe(0);
    });
});

describe('deriveSafeToSpend — upcoming-bill reserve (budget mode)', () => {
    // Cycle @ NOW: cycleStart=2026-06-21, payday=2026-07-20 (exclusive),
    // daysRemaining=28, cycleSpent=30, todaySpending=10 (from `txns`).

    it('reserves a bill due before payday off the top', () => {
        const subs: SafeToSpendSubscription[] = [
            { amount: 84, cycle: 'monthly', billing_day: 1, next_billing_date: '2026-07-01' },
        ];
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW, subscriptions: subs });
        expect(r.upcomingBillsReserve).toBeCloseTo(84, 2);
        // (548 − 20 spent-before-today − 84 reserved) / 28 days
        expect(r.dailyAllowance).toBeCloseTo((548 - 20 - 84) / 28, 4);
        expect(r.safeToSpend).toBeCloseTo(r.dailyAllowance - 10, 4);
        // Matches the leaf formula with the reserve threaded through.
        expect(r.safeToSpend).toBeCloseTo(calculateDailySafeToSpend(548, 30, 10, 28, 84), 4);
        expect(r.dailyAllowance).toBeCloseTo(calculateDailyAllowance(548, 30, 10, 28, 84), 4);
    });

    it('rolls a weekly subscription across every billing date left in the cycle', () => {
        const subs: SafeToSpendSubscription[] = [
            // 25 Jun, 2 Jul, 9 Jul, 16 Jul all fall before the 20 Jul payday → 4 × £10.
            { amount: 10, cycle: 'weekly', billing_day: 25, next_billing_date: '2026-06-25' },
        ];
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW, subscriptions: subs });
        expect(r.upcomingBillsReserve).toBeCloseTo(40, 2);
    });

    it('counts a charge due today but not one due on payday', () => {
        const subs: SafeToSpendSubscription[] = [
            // Due today (22 Jun): unprocessed → reserve. Once billing runs, the
            // date advances and the real transaction takes over — no double count.
            { amount: 9.99, cycle: 'monthly', billing_day: 22, next_billing_date: '2026-06-22' },
            // Due exactly on payday: paid from the NEXT cycle's income.
            { amount: 50, cycle: 'monthly', billing_day: 20, next_billing_date: '2026-07-20' },
        ];
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW, subscriptions: subs });
        expect(r.upcomingBillsReserve).toBeCloseTo(9.99, 2);
    });

    it('ignores inactive, sample, and foreign-currency rows', () => {
        const subs: SafeToSpendSubscription[] = [
            { amount: 10, cycle: 'monthly', billing_day: 1, next_billing_date: '2026-07-01', is_active: false },
            { amount: 20, cycle: 'monthly', billing_day: 1, next_billing_date: '2026-07-01', is_sample: true },
            // Store-billed row priced in USD — cannot subtract from a GBP budget.
            { amount: 30, cycle: 'monthly', billing_day: 1, next_billing_date: '2026-07-01', currency_code: 'USD' },
            // Home-currency row — counts.
            { amount: 5, cycle: 'monthly', billing_day: 1, next_billing_date: '2026-07-01', currency_code: 'GBP' },
        ];
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW, homeCurrency: 'GBP', subscriptions: subs });
        expect(r.upcomingBillsReserve).toBeCloseTo(5, 2);
    });

    it('floors safe-to-spend at 0 when the reserve exceeds the remaining budget', () => {
        const subs: SafeToSpendSubscription[] = [
            { amount: 10000, cycle: 'monthly', billing_day: 1, next_billing_date: '2026-07-01' },
        ];
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW, subscriptions: subs });
        expect(r.dailyAllowance).toBe(0);
        expect(r.safeToSpend).toBe(0);
    });

    it('caps a finite BNPL plan at its remaining installments', () => {
        const subs: SafeToSpendSubscription[] = [
            // Weekly £50 Klarna plan, 3 of 4 installments paid → only ONE more
            // charge exists, even though 4 weekly billing dates fit before payday.
            {
                amount: 50, cycle: 'weekly', billing_day: 25, next_billing_date: '2026-06-25',
                is_bnpl: true, bnpl_installment_count: 4, bnpl_installments_paid: 3,
            },
        ];
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW, subscriptions: subs });
        expect(r.upcomingBillsReserve).toBeCloseTo(50, 2);
    });

    it('reads toISOString-stored billing dates as their stored calendar day in any timezone', () => {
        // Billing writers store next_billing_date via toISOString(). The LEADING
        // date must be used (same rule as next_payday in utils/payCycle.ts) —
        // local-day truncation in a negative-UTC-offset zone would shift a
        // midnight-UTC timestamp onto the previous day and move the charge
        // across the payday boundary.
        const subs: SafeToSpendSubscription[] = [
            // Stored day 2026-07-19 = last day before the 20 Jul payday → reserved.
            { amount: 12, cycle: 'monthly', billing_day: 19, next_billing_date: '2026-07-19T00:00:00.000Z' },
            // Stored day 2026-07-20 = payday itself → NOT reserved, even where
            // local-day truncation would read it as 19 Jul.
            { amount: 99, cycle: 'monthly', billing_day: 20, next_billing_date: '2026-07-20T00:00:00.000Z' },
        ];
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW, subscriptions: subs });
        expect(r.upcomingBillsReserve).toBeCloseTo(12, 2);
    });

    it('is unchanged when no subscriptions input is provided (legacy callers)', () => {
        const withEmpty = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW, subscriptions: [] });
        const without = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW });
        expect(without.upcomingBillsReserve).toBe(0);
        expect(withEmpty.safeToSpend).toBe(without.safeToSpend);
        expect(withEmpty.dailyAllowance).toBe(without.dailyAllowance);
    });
});

describe('deriveSafeToSpend — weekly/bi-weekly cadence', () => {
    // NOW = Monday 22 June 2026; anchor Friday 26 June → cycle 19–25 June,
    // daysRemaining = 4. All three spend fixtures (20th/21st/22nd) fall inside
    // this week-long cycle: cycleSpent = 45, todaySpending = 10.
    const weeklyProfile: SafeToSpendProfile = {
        pay_frequency: 'weekly',
        monthly_income: 800,
        monthly_budget: 548,
        next_payday: '2026-06-26',
    };

    it('spreads a prorated weekly share of the monthly budget across the week', () => {
        const r = deriveSafeToSpend({ profile: weeklyProfile, transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW });
        expect(r.payCycle.cadence).toBe('weekly');
        expect(r.payCycle.daysRemaining).toBe(4);
        expect(r.cycleSpent).toBeCloseTo(45, 2);
        // Same divisor getNormalizedMonthly multiplies weekly income by.
        expect(r.cycleBudget).toBeCloseTo(548 / 4.333, 4);
        // First logged spend is the 20th, one day into the 19–25 cycle: that lead-in
        // day is assumed spent at the steady pace (budget ÷ 7 days).
        const weekBudget = 548 / 4.333;
        expect(r.assumedUnloggedSpend).toBeCloseTo(weekBudget / 7, 4);
        expect(r.dailyAllowance).toBeCloseTo((weekBudget - 35 - weekBudget / 7) / 4, 4);
        expect(r.safeToSpend).toBeCloseTo(r.dailyAllowance - 10, 4);
    });

    it('uses the fortnight share for bi-weekly users', () => {
        const r = deriveSafeToSpend({
            profile: { ...weeklyProfile, pay_frequency: 'bi_weekly', next_payday: '2026-07-03' },
            transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW,
        });
        expect(r.payCycle.cadence).toBe('biweekly');
        expect(r.cycleBudget).toBeCloseTo(548 / 2.166, 4);
    });

    it('keeps the FULL monthly budget when a weekly user has no anchor (monthly fallback cycle)', () => {
        const r = deriveSafeToSpend({
            profile: { ...weeklyProfile, next_payday: null, pay_day: 21 },
            transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW,
        });
        expect(r.payCycle.cadence).toBe('monthly');
        expect(r.cycleBudget).toBe(548);
    });

    it('only reserves bills due inside the week-long cycle', () => {
        const subs: SafeToSpendSubscription[] = [
            // Due Wednesday 24 June — inside the cycle → reserved.
            { amount: 9, cycle: 'monthly', billing_day: 24, next_billing_date: '2026-06-24' },
            // Due 10 July — after this week's payday → NOT this cycle's problem.
            { amount: 80, cycle: 'monthly', billing_day: 10, next_billing_date: '2026-07-10' },
        ];
        const r = deriveSafeToSpend({ profile: weeklyProfile, transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW, subscriptions: subs });
        expect(r.upcomingBillsReserve).toBeCloseTo(9, 2);
    });
});

describe('deriveSafeToSpend — liquid-cash cap (budget mode, audit F3)', () => {
    // monthlyProfile @ NOW: cycleSpent=30, todaySpending=10 (manual),
    // daysRemaining=28 → budget allowance = (548 − 20) / 28 ≈ 18.857/day.

    it('caps the allowance when cash is the binding constraint', () => {
        // £100 in the wallet now; today's manual −10 is added back → 110
        // start-of-day liquid → 110/28 ≈ £3.93/day, well under budget pace.
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 100, now: NOW, liquidCash: 100 });
        expect(r.limitingConstraint).toBe('cash');
        expect(r.dailyAllowance).toBeCloseTo(110 / 28, 4);
        expect(r.safeToSpend).toBe(0); // 3.93 allowance − 10 spent → floors at 0
    });

    it('keeps budget pace when cash comfortably covers it', () => {
        const uncapped = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 5000, now: NOW });
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 5000, now: NOW, liquidCash: 5000 });
        expect(r.limitingConstraint).toBe('budget');
        expect(r.dailyAllowance).toBeCloseTo(uncapped.dailyAllowance, 4);
        expect(r.safeToSpend).toBeCloseTo(uncapped.safeToSpend, 4);
    });

    it('applies no cap when the cash position is unknown (null)', () => {
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 0, now: NOW, liquidCash: null });
        expect(r.limitingConstraint).toBeNull();
        expect(r.dailyAllowance).toBeCloseTo((548 - 20) / 28, 4);
    });

    it('reserves upcoming bills out of the cash constraint too', () => {
        const subs: SafeToSpendSubscription[] = [
            { amount: 56, cycle: 'monthly', billing_day: 1, next_billing_date: '2026-07-01' },
        ];
        // Start-of-day liquid 110 − 56 reserved = 54 → 54/28 ≈ 1.93/day.
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 100, now: NOW, liquidCash: 100, subscriptions: subs });
        expect(r.upcomingBillsReserve).toBeCloseTo(56, 2);
        expect(r.dailyAllowance).toBeCloseTo((110 - 56) / 28, 4);
        expect(r.limitingConstraint).toBe('cash');
    });

    it('floors the cash constraint at 0 when liquid is negative (overdrawn)', () => {
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: [], totalLocked: 0, walletBalance: -50, now: NOW, liquidCash: -50 });
        expect(r.dailyAllowance).toBe(0);
        expect(r.safeToSpend).toBe(0);
        expect(r.limitingConstraint).toBe('cash');
    });

    it('spreads wallet cash until next payday when the amount is unknown', () => {
        // Weekly pocket money, no fixed amount, no budget — must not min() with
        // a £0 budget pace. NOW=22 Jun, next Friday=26 Jun → 4 days remaining.
        const r = deriveSafeToSpend({
            profile: {
                pay_frequency: 'weekly',
                monthly_income: 0,
                monthly_budget: 0,
                next_payday: '2026-06-26',
            },
            transactions: [],
            totalLocked: 0,
            walletBalance: 80,
            now: NOW,
            liquidCash: 80,
        });
        expect(r.payCycle.daysRemaining).toBe(4);
        expect(r.limitingConstraint).toBe('cash');
        expect(r.dailyAllowance).toBeCloseTo(80 / 4, 4);
        expect(r.safeToSpend).toBeCloseTo(80 / 4, 4);
    });
});

describe('deriveLiquidCash', () => {
    it('returns null when there is no cash signal at all', () => {
        expect(deriveLiquidCash({ profile: {}, cashAccounts: [], homeCurrency: 'GBP' })).toBeNull();
        expect(deriveLiquidCash({ profile: null, cashAccounts: null, homeCurrency: null })).toBeNull();
    });

    it('a zero wallet ALONE is not a signal — DB DEFAULT 0 is indistinguishable from deliberate £0 (review M1)', () => {
        // Both wallet columns are NUMERIC DEFAULT 0, so a wallet-less budget
        // user reads 0 — capping them to £0 would zero every such headline.
        expect(deriveLiquidCash({ profile: { manual_wallet_balance: 0 }, cashAccounts: [], homeCurrency: 'GBP' })).toBeNull();
        // With a home cash account present, a 0 wallet is fine — the account
        // is the signal and the wallet contributes nothing.
        expect(deriveLiquidCash({
            profile: { manual_wallet_balance: 0 },
            cashAccounts: [{ account_type: 'TRANSACTION', balance_minor: 10000, currency: 'GBP' }],
            homeCurrency: 'GBP',
        })).toBeCloseTo(100, 2);
    });

    it('sums NO linked accounts when homeCurrency is unknown (review m1)', () => {
        // Can't tell home from foreign without a home currency — mixed-currency
        // sums are meaningless, so only the wallet counts.
        expect(deriveLiquidCash({
            profile: { manual_wallet_balance: 100 },
            cashAccounts: [
                { account_type: 'TRANSACTION', balance_minor: 50000, currency: 'EUR' },
                { account_type: 'TRANSACTION', balance_minor: 30000, currency: 'GBP' },
            ],
            homeCurrency: null,
        })).toBe(100);
        // …and a zero wallet with unclassifiable accounts stays unknown.
        expect(deriveLiquidCash({
            profile: { manual_wallet_balance: 0 },
            cashAccounts: [{ account_type: 'TRANSACTION', balance_minor: 50000, currency: 'EUR' }],
            homeCurrency: null,
        })).toBeNull();
    });

    it('foreign-only accounts with a default-0 wallet stay unknown — no false £0 cap (review M1)', () => {
        expect(deriveLiquidCash({
            profile: { manual_wallet_balance: 0, wallet_balance: 0 },
            cashAccounts: [{ account_type: 'TRANSACTION', balance_minor: 50000, currency: 'EUR' }],
            homeCurrency: 'GBP',
        })).toBeNull();
    });

    it('sums wallet + home-currency CURRENT accounts; SAVINGS is a signal, never spendable (audit 2026-08-27)', () => {
        // TrueLayer surfaces bank-native pots (e.g. a locked Monzo pot) as
        // separate SAVINGS accounts. Counting them as spendable inflated the
        // headline with money the user deliberately set aside — the wallet =
        // net-of-pots rule (F4) applied to linked accounts. £250 wallet +
        // £100 current; the £50 SAVINGS pot no longer raises the figure.
        const liquid = deriveLiquidCash({
            profile: { manual_wallet_balance: 250 },
            cashAccounts: [
                { account_type: 'TRANSACTION', balance_minor: 10000, currency: 'GBP' }, // £100
                { account_type: 'SAVINGS', balance_minor: 5000, currency: 'GBP' },      // excluded
                { account_type: 'CREDIT_CARD', balance_minor: 99999, currency: 'GBP' }, // ignored
            ],
            homeCurrency: 'GBP',
        });
        expect(liquid).toBeCloseTo(350, 2);
    });

    it('a savings-only user still reads as a KNOWN cash position (wallet only), not uncapped', () => {
        // hasHomeCashAccount must still count SAVINGS — returning null here
        // would lift the cash cap entirely for a user whose only linked
        // account is a savings pot.
        expect(deriveLiquidCash({
            profile: { manual_wallet_balance: 0 },
            cashAccounts: [{ account_type: 'SAVINGS', balance_minor: 300000, currency: 'GBP' }],
            homeCurrency: 'GBP',
        })).toBe(0);
    });

    it('uses 1000-minor-unit factors for OMR accounts (audit F9)', () => {
        const liquid = deriveLiquidCash({
            profile: { manual_wallet_balance: 0 },
            cashAccounts: [{ account_type: 'TRANSACTION', balance_minor: 10000, currency: 'OMR' }],
            homeCurrency: 'OMR',
        });
        expect(liquid).toBeCloseTo(10, 2); // 10.000 OMR, not 100
    });

    it('never sums foreign-currency accounts, and foreign-only users stay unknown', () => {
        // Wallet set → foreign account simply excluded.
        expect(deriveLiquidCash({
            profile: { manual_wallet_balance: 100 },
            cashAccounts: [{ account_type: 'TRANSACTION', balance_minor: 5000, currency: 'EUR' }],
            homeCurrency: 'GBP',
        })).toBe(100);
        // No wallet signal + only foreign accounts → null (no cap), never a
        // fake "you have £0" cap built from unconvertible money.
        expect(deriveLiquidCash({
            profile: {},
            cashAccounts: [{ account_type: 'TRANSACTION', balance_minor: 5000, currency: 'EUR' }],
            homeCurrency: 'GBP',
        })).toBeNull();
    });

    it('includes overdrawn home accounts at their real negative value', () => {
        expect(deriveLiquidCash({
            profile: { manual_wallet_balance: 100 },
            cashAccounts: [{ account_type: 'TRANSACTION', balance_minor: -3000, currency: 'GBP' }],
            homeCurrency: 'GBP',
        })).toBeCloseTo(70, 2);
    });
});

describe('deriveSafeToSpend — edge cases', () => {
    it('handles a null profile without throwing', () => {
        const r = deriveSafeToSpend({ profile: null, transactions: [], totalLocked: 0, walletBalance: 0, now: NOW });
        expect(r.monthlyBudget).toBe(0);
        expect(r.safeToSpend).toBe(0);
    });

    it('handles string amounts', () => {
        const r = deriveSafeToSpend({
            profile: monthlyProfile,
            transactions: [{ amount: '-10.00', category: 'Food', created_at: '2026-06-22T09:00:00Z' }],
            totalLocked: 0,
            walletBalance: 1000,
            now: NOW,
        });
        expect(r.todaySpending).toBeCloseTo(10, 2);
    });
});

// ---------------------------------------------------------------------------
// Charge-day smoothing (2026-07-29 feature request):
// "If my daily safe-to-spend is £30 and two subscriptions totalling £40 charge
//  today, I go red — even though those subscriptions were already accounted
//  for."
//
// The reserve (sumUpcomingBills) already holds committed bills back all cycle.
// The bug was the HANDOFF: on charge day billing inserts a real transaction and
// advances next_billing_date, so the bill left the reserve AND drained the day's
// headline — charged twice against the same day. These tests pin the invariant:
// the figure must be continuous across that handoff, and the cycle total must
// still reconcile to the penny.
// ---------------------------------------------------------------------------
describe('deriveSafeToSpend — subscription charge day (budget mode)', () => {
    // £450 budget, 30 days to payday → £15/day before any bills exist.
    const chargeDayProfile: SafeToSpendProfile = {
        pay_frequency: 'monthly',
        monthly_income: 900,
        monthly_budget: 450,
        pay_day: 22,
        next_payday: '2026-07-22',
        stretch_horizon_days: 30,
    };

    // BEFORE billing runs: the bill is still due today, so it sits in the reserve.
    const subDueToday: SafeToSpendSubscription[] = [
        { amount: 40, merchant: 'Netflix', cycle: 'monthly', billing_day: 22, next_billing_date: '2026-06-22' },
    ];
    // AFTER billing runs: next_billing_date advanced out of the window, and the
    // charge exists as a real transaction (lib/subscriptionBilling.ts shape).
    const subCharged: SafeToSpendSubscription[] = [
        { amount: 40, merchant: 'Netflix', cycle: 'monthly', billing_day: 22, next_billing_date: '2026-07-22' },
    ];
    const chargeTxn: SafeToSpendTxn[] = [{
        amount: -40,
        merchant: 'Netflix',
        description: 'Netflix – auto-billed subscription',
        category: 'Subscriptions',
        created_at: '2026-06-22T09:00:00Z',
    }];

    const base = { totalLocked: 0, walletBalance: 1000, now: NOW } as const;

    it('is IDENTICAL before and after the reserve → spend handoff', () => {
        const before = deriveSafeToSpend({ profile: chargeDayProfile, transactions: [], subscriptions: subDueToday, ...base });
        const after = deriveSafeToSpend({ profile: chargeDayProfile, transactions: chargeTxn, subscriptions: subCharged, ...base });

        expect(before.upcomingBillsReserve).toBeCloseTo(40, 2);
        expect(after.upcomingBillsReserve).toBe(0);
        // Same day, same money: the charge posting must not move the figure.
        expect(after.dailyAllowance).toBeCloseTo(before.dailyAllowance, 6);
        expect(after.safeToSpend).toBeCloseTo(before.safeToSpend, 6);
        expect(after.safeToSpend).toBeCloseTo((450 - 40) / 30, 4);
    });

    it('does not go red — the headline survives a charge that exceeds a day of budget', () => {
        // The reported case: two subs totalling £40 land on a ~£15/day figure.
        const twoSubs: SafeToSpendSubscription[] = [
            { amount: 25, merchant: 'Netflix', cycle: 'monthly', billing_day: 22, next_billing_date: '2026-07-22' },
            { amount: 15, merchant: 'Spotify', cycle: 'monthly', billing_day: 22, next_billing_date: '2026-07-22' },
        ];
        const twoCharges: SafeToSpendTxn[] = [
            { amount: -25, merchant: 'Netflix', description: 'Netflix – auto-billed subscription', category: 'Subscriptions', created_at: '2026-06-22T09:00:00Z' },
            { amount: -15, merchant: 'Spotify', description: 'Spotify – auto-billed subscription', category: 'Subscriptions', created_at: '2026-06-22T09:05:00Z' },
        ];
        const r = deriveSafeToSpend({ profile: chargeDayProfile, transactions: twoCharges, subscriptions: twoSubs, ...base });

        expect(r.todaySubscriptionCharges).toBeCloseTo(40, 2);
        expect(r.todaySpending).toBe(0);          // nothing discretionary happened
        expect(r.safeToSpend).toBeGreaterThan(0); // was 0 before this fix
        expect(r.safeToSpend).toBeCloseTo((450 - 40) / 30, 4);
    });

    it('keeps the cycle total exact — the charge is spend, just not TODAY\'s spend', () => {
        const r = deriveSafeToSpend({ profile: chargeDayProfile, transactions: chargeTxn, subscriptions: subCharged, ...base });
        expect(r.cycleSpent).toBeCloseTo(40, 2);            // still real money out
        expect(r.todayTotalSpending).toBeCloseTo(40, 2);    // still left the account today
        expect(r.todaySubscriptionCharges).toBeCloseTo(40, 2);
        expect(r.todaySpending).toBe(0);                    // but not discretionary
        // Ring invariant preserved: allowance = headline + today's drain.
        expect(r.dailyAllowance).toBeCloseTo(r.safeToSpend + r.todaySpending, 6);
    });

    it('reconciles to the penny across the day-before / day-after boundary', () => {
        const dayBefore = new Date(2026, 5, 21, 12, 0, 0);
        // The boundary is a charge day INSIDE a cycle. (Reusing chargeDayProfile,
        // whose payday is the 22nd itself, put the day-before on the last day of
        // the previous cycle with a next_payday a MONTH out — an anchor later
        // than the pay_day-derived next payday, which getPayCycle now correctly
        // ignores; the bill then fell into the NEXT cycle and was not reserved.)
        const midCycleProfile: SafeToSpendProfile = { ...chargeDayProfile, pay_day: 10, next_payday: '2026-07-10' };
        const before = deriveSafeToSpend({ profile: midCycleProfile, transactions: [], subscriptions: subDueToday, ...base, now: dayBefore });
        const after = deriveSafeToSpend({ profile: midCycleProfile, transactions: chargeTxn, subscriptions: subCharged, ...base });

        // Same envelope left (£450 − the £40 bill). Nothing has been logged, so
        // both sides sit on the steady pace (£410 ÷ the whole cycle) — and the
        // day the charge posts (a day later, one fewer day left) does not move it.
        expect(before.pacingMode).toBe('no_logging');
        expect(after.pacingMode).toBe('no_logging');
        expect(before.dailyAllowance).toBeCloseTo(410 / before.cycleDaysTotal, 6);
        expect(after.dailyAllowance).toBeCloseTo(410 / after.cycleDaysTotal, 6);
        expect(after.dailyAllowance).toBeCloseTo(before.dailyAllowance, 6);
    });

    it('drains discretionary spend on charge day exactly as usual', () => {
        const withCoffee = [...chargeTxn, { amount: -4, merchant: 'Pret', category: 'Food', created_at: '2026-06-22T10:00:00Z' }];
        const r = deriveSafeToSpend({ profile: chargeDayProfile, transactions: withCoffee, subscriptions: subCharged, ...base });
        expect(r.todaySpending).toBeCloseTo(4, 2);
        expect(r.safeToSpend).toBeCloseTo((450 - 40) / 30 - 4, 4);
    });

    // --- Cap protection: an ordinary purchase at a subscription merchant ------
    it('reclassifies at most the subscription\'s own amount, never the whole purchase', () => {
        const amazonSub: SafeToSpendSubscription[] = [
            { amount: 8, merchant: 'Amazon', cycle: 'monthly', billing_day: 22, next_billing_date: '2026-07-22' },
        ];
        // A £200 Amazon order on the sub's billing day — NOT auto-billed.
        const bigPurchase: SafeToSpendTxn[] = [
            { amount: -200, merchant: 'Amazon', category: 'Shopping', created_at: '2026-06-22T09:00:00Z' },
        ];
        const r = deriveSafeToSpend({ profile: chargeDayProfile, transactions: bigPurchase, subscriptions: amazonSub, ...base });
        expect(r.todaySubscriptionCharges).toBeCloseTo(8, 2);
        expect(r.todaySpending).toBeCloseTo(192, 2);
    });

    it('gives the reserved amount to the REAL charge, not to a same-merchant purchase', () => {
        const amazonSub: SafeToSpendSubscription[] = [
            { amount: 8, merchant: 'Amazon', cycle: 'monthly', billing_day: 22, next_billing_date: '2026-07-22' },
        ];
        const both: SafeToSpendTxn[] = [
            { amount: -200, merchant: 'Amazon', category: 'Shopping', created_at: '2026-06-22T09:00:00Z' },
            { amount: -8, merchant: 'Amazon Prime', category: 'Subscriptions', created_at: '2026-06-22T06:00:00Z' },
        ];
        const r = deriveSafeToSpend({ profile: chargeDayProfile, transactions: both, subscriptions: amazonSub, ...base });
        // The £8 row is consumed (closest amount); the £200 order drains in full.
        expect(r.todaySubscriptionCharges).toBeCloseTo(8, 2);
        expect(r.todaySpending).toBeCloseTo(200, 2);
    });

    it('never reclassifies spend at an untracked merchant', () => {
        const r = deriveSafeToSpend({
            profile: chargeDayProfile,
            transactions: [{ amount: -40, merchant: 'Tesco', category: 'Food', created_at: '2026-06-22T09:00:00Z' }],
            subscriptions: subCharged,
            ...base,
        });
        expect(r.todaySubscriptionCharges).toBe(0);
        expect(r.todaySpending).toBeCloseTo(40, 2);
    });

    it('never reclassifies a tracked merchant\'s charge that is off-schedule', () => {
        // Netflix bills on the 22nd; a 22 June purchase is on-schedule, so shift
        // the subscription's billing day well away from today instead.
        const offSchedule: SafeToSpendSubscription[] = [
            { amount: 40, merchant: 'Netflix', cycle: 'monthly', billing_day: 8, next_billing_date: '2026-07-08' },
        ];
        const r = deriveSafeToSpend({
            profile: chargeDayProfile,
            transactions: [{ amount: -40, merchant: 'Netflix', category: 'Entertainment', created_at: '2026-06-22T09:00:00Z' }],
            subscriptions: offSchedule,
            ...base,
        });
        expect(r.todaySubscriptionCharges).toBe(0);
        expect(r.todaySpending).toBeCloseTo(40, 2);
    });

    it('still gates on the schedule when billing_day is missing', () => {
        // A row with no billing_day must fall back to next_billing_date's day
        // (what sumUpcomingBills does). Passing 0 straight through makes
        // billingDateMatches substitute the charge's OWN day, which matches
        // every date — an ordinary purchase would then absorb the sub's amount
        // on any day of the cycle while the bill is still fully reserved.
        const noBillingDay: SafeToSpendSubscription[] = [
            { amount: 8, merchant: 'Amazon', cycle: 'monthly', billing_day: null, next_billing_date: '2026-07-08' },
        ];
        const r = deriveSafeToSpend({
            profile: chargeDayProfile,
            transactions: [{ amount: -120, merchant: 'Amazon', category: 'Shopping', created_at: '2026-06-22T09:00:00Z' }],
            subscriptions: noBillingDay,
            ...base,
        });
        expect(r.todaySubscriptionCharges).toBe(0);
        expect(r.todaySpending).toBeCloseTo(120, 2);
    });

    it('ignores a row with no parseable billing date — the reserve held nothing for it', () => {
        const undated: SafeToSpendSubscription[] = [
            { amount: 40, merchant: 'Netflix', cycle: 'monthly', billing_day: 22, next_billing_date: null },
        ];
        const r = deriveSafeToSpend({ profile: chargeDayProfile, transactions: chargeTxn, subscriptions: undated, ...base });
        expect(r.upcomingBillsReserve).toBe(0);
        expect(r.todaySubscriptionCharges).toBe(0);
        expect(r.todaySpending).toBeCloseTo(40, 2);
    });

    it('trusts our own auto-billed marker even when billing posts late', () => {
        const offSchedule: SafeToSpendSubscription[] = [
            { amount: 40, merchant: 'Netflix', cycle: 'monthly', billing_day: 8, next_billing_date: '2026-07-08' },
        ];
        const r = deriveSafeToSpend({ profile: chargeDayProfile, transactions: chargeTxn, subscriptions: offSchedule, ...base });
        expect(r.todaySubscriptionCharges).toBeCloseTo(40, 2);
    });

    it('applies the SAME eligibility rules as the reserve (inactive / sample / foreign / finished BNPL)', () => {
        const ineligible: SafeToSpendSubscription[] = [
            { amount: 40, merchant: 'Netflix', cycle: 'monthly', billing_day: 22, next_billing_date: '2026-07-22', is_active: false },
            { amount: 40, merchant: 'Spotify', cycle: 'monthly', billing_day: 22, next_billing_date: '2026-07-22', is_sample: true },
            { amount: 40, merchant: 'Hulu', cycle: 'monthly', billing_day: 22, next_billing_date: '2026-07-22', currency_code: 'USD' },
            // Finished BNPL plan: nothing was reserved, so nothing may be excluded.
            { amount: 40, merchant: 'Klarna', cycle: 'monthly', billing_day: 22, next_billing_date: '2026-07-22', is_bnpl: true, bnpl_installment_count: 4, bnpl_installments_paid: 4 },
        ];
        const charges: SafeToSpendTxn[] = ['Netflix', 'Spotify', 'Hulu', 'Klarna'].map((m, i) => ({
            amount: -40,
            merchant: m,
            description: `${m} – auto-billed subscription`,
            category: 'Subscriptions',
            created_at: `2026-06-22T0${i + 1}:00:00Z`,
        }));
        const r = deriveSafeToSpend({ profile: chargeDayProfile, transactions: charges, subscriptions: ineligible, homeCurrency: 'GBP', ...base });
        expect(r.todaySubscriptionCharges).toBe(0);
        expect(r.todaySpending).toBeCloseTo(160, 2);
    });

    it('reclassifies a BNPL installment while the plan still has payments left', () => {
        const livePlan: SafeToSpendSubscription[] = [
            { amount: 40, merchant: 'Klarna', cycle: 'monthly', billing_day: 22, next_billing_date: '2026-07-22', is_bnpl: true, bnpl_installment_count: 4, bnpl_installments_paid: 2 },
        ];
        const r = deriveSafeToSpend({
            profile: chargeDayProfile,
            transactions: [{ amount: -40, merchant: 'Klarna', category: 'Shopping', created_at: '2026-06-22T09:00:00Z' }],
            subscriptions: livePlan,
            ...base,
        });
        expect(r.todaySubscriptionCharges).toBeCloseTo(40, 2);
    });

    it('changes nothing for legacy callers (no subscriptions, or rows without a merchant)', () => {
        const noSubs = deriveSafeToSpend({ profile: chargeDayProfile, transactions: chargeTxn, ...base });
        const merchantless = deriveSafeToSpend({
            profile: chargeDayProfile,
            transactions: chargeTxn,
            subscriptions: [{ amount: 40, cycle: 'monthly', billing_day: 22, next_billing_date: '2026-07-22' }],
            ...base,
        });
        expect(noSubs.todaySubscriptionCharges).toBe(0);
        expect(noSubs.todaySpending).toBeCloseTo(40, 2);
        expect(merchantless.safeToSpend).toBeCloseTo(noSubs.safeToSpend, 6);
    });

    it('holds the cash cap steady across charge day too', () => {
        // Cash is the binding constraint: £200 liquid, £40 bill.
        const before = deriveSafeToSpend({ profile: chargeDayProfile, transactions: [], subscriptions: subDueToday, ...base, walletBalance: 200, liquidCash: 200 });
        const after = deriveSafeToSpend({ profile: chargeDayProfile, transactions: chargeTxn, subscriptions: subCharged, ...base, walletBalance: 160, liquidCash: 160 });
        expect(before.limitingConstraint).toBe('cash');
        expect(after.limitingConstraint).toBe('cash');
        expect(after.dailyAllowance).toBeCloseTo(before.dailyAllowance, 6);
        expect(after.dailyAllowance).toBeCloseTo(160 / 30, 4);
    });
});

describe('deriveSafeToSpend — subscription charge day (stretch mode)', () => {
    const stretchProfile: SafeToSpendProfile = {
        pay_frequency: 'ondemand',
        monthly_income: 0,
        stretch_horizon_days: 30,
    };

    it('keeps the stretch envelope flat across the handoff', () => {
        const before = deriveSafeToSpend({
            profile: stretchProfile,
            transactions: [],
            subscriptions: [{ amount: 40, merchant: 'Netflix', cycle: 'monthly', billing_day: 22, next_billing_date: '2026-06-22' }],
            totalLocked: 0,
            walletBalance: 600,
            now: NOW,
        });
        const after = deriveSafeToSpend({
            profile: stretchProfile,
            // Wallet already down £40 (the balance trigger fired on insert).
            transactions: [{ amount: -40, merchant: 'Netflix', description: 'Netflix – auto-billed subscription', category: 'Subscriptions', created_at: '2026-06-22T09:00:00Z' }],
            subscriptions: [{ amount: 40, merchant: 'Netflix', cycle: 'monthly', billing_day: 22, next_billing_date: '2026-07-22' }],
            totalLocked: 0,
            walletBalance: 560,
            now: NOW,
        });
        expect(before.dailyAllowance).toBeCloseTo((600 - 40) / 30, 4);
        // The charge must NOT be added back to the start-of-day wallet: the
        // reserve released it, so adding it back would jump the figure UP.
        expect(after.dailyAllowance).toBeCloseTo(before.dailyAllowance, 6);
        expect(after.safeToSpend).toBeCloseTo(before.safeToSpend, 6);
    });
});

// Charge-day smoothing matches a posted transaction back to a tracked bill by
// MERCHANT. Nothing in the type system makes that column mandatory —
// SafeToSpendSubscription.merchant is optional so legacy callers still compile —
// so a select that forgets it silently turns the whole feature off (every charge
// falls back to being discretionary spend, which is exactly the bug it fixes).
describe('safe-to-spend subscription fetches', () => {
    it.each([
        ['hooks/useDashboardData.ts'],
        ['hooks/useChatContext.ts'],
    ])('%s selects merchant with the subscription reserve columns', (file) => {
        const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
        const selects = source.match(/\.select\('[^']*next_billing_date[^']*'\)/g) ?? [];
        expect(selects.length).toBeGreaterThan(0);
        for (const select of selects) expect(select).toContain('merchant');
    });
});

// ---------------------------------------------------------------------------
// projectedTomorrowAllowance — the overspent-day hero note reads this figure,
// so it must EXACTLY mirror the branch pipeline run for "tomorrow" (today's
// spend folded into the cycle, zero spent-so-far, one fewer day; stretch mode
// keeps its rolling horizon). An ad-hoc division drifting from these rules is
// the bug class this block guards against.
// ---------------------------------------------------------------------------
describe('deriveSafeToSpend — projectedTomorrowAllowance', () => {
    it('budget mode: folds today into the cycle and divides by one fewer day', () => {
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW });
        // cycleSpent=30, daysRemaining=28 → tomorrow: (548 − 30) / 27.
        expect(r.projectedTomorrowAllowance).toBeCloseTo((548 - 30) / 27, 4);
        expect(r.projectedTomorrowAllowance).toBeCloseTo(
            calculateDailyAllowance(548, 30, 0, 27), 4);
    });

    it('drops as today\'s overspend grows — the projection IS the consequence', () => {
        const calm = deriveSafeToSpend({ profile: monthlyProfile, transactions: txns, totalLocked: 0, walletBalance: 1000, now: NOW });
        const blowout = deriveSafeToSpend({
            profile: monthlyProfile,
            transactions: [...txns, { amount: -120, category: 'Shopping', created_at: '2026-06-22T10:00:00Z' }],
            totalLocked: 0, walletBalance: 1000, now: NOW,
        });
        expect(blowout.projectedTomorrowAllowance!).toBeLessThan(calm.projectedTomorrowAllowance!);
        expect(blowout.projectedTomorrowAllowance).toBeCloseTo((548 - 150) / 27, 4);
    });

    it('applies tomorrow\'s cash cap from the CURRENT liquid figure (no add-back)', () => {
        // Liquid cash low enough that the cash constraint binds tomorrow:
        // budget pace (548−30)/27 ≈ 19.19 vs cash 100/27 ≈ 3.70.
        const r = deriveSafeToSpend({
            profile: monthlyProfile, transactions: txns, totalLocked: 0,
            walletBalance: 100, liquidCash: 100, now: NOW,
        });
        expect(r.projectedTomorrowAllowance).toBeCloseTo(100 / 27, 4);
    });

    it('is null on the last day of the cycle — tomorrow is a new payday, not a pace', () => {
        const lastDay = new Date(2026, 6, 19, 12, 0, 0); // payday 2026-07-20 → daysRemaining 1
        const r = deriveSafeToSpend({ profile: monthlyProfile, transactions: [], totalLocked: 0, walletBalance: 1000, now: lastDay });
        expect(r.payCycle.daysRemaining).toBe(1);
        expect(r.projectedTomorrowAllowance).toBeNull();
    });

    it('stretch mode: current wallet over the SAME rolling horizon, never null', () => {
        const stretchProfile: SafeToSpendProfile = {
            pay_frequency: 'ondemand',
            monthly_income: 0,
            stretch_horizon_days: 30,
        };
        // txns include a manual −10 today: today's envelope adds it back
        // ((689.17+10)/30) but tomorrow starts from the drained wallet.
        const r = deriveSafeToSpend({ profile: stretchProfile, transactions: txns, totalLocked: 0, walletBalance: 689.17, now: NOW });
        expect(r.projectedTomorrowAllowance).toBeCloseTo(689.17 / 30, 4);
    });

    it('floors at 0 when the budget is fully spent — shown as "nothing to give", not negative', () => {
        const r = deriveSafeToSpend({
            profile: monthlyProfile,
            transactions: [{ amount: -600, category: 'Rent', created_at: '2026-06-21T09:00:00Z' }],
            totalLocked: 0, walletBalance: 1000, now: NOW,
        });
        expect(r.projectedTomorrowAllowance).toBe(0);
    });
});
