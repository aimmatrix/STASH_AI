// paydayLogic (imported transitively via lib/safeToSpend → utils/payCycle)
// pulls in expo-calendar at module load; mock it so jest doesn't try to load
// the native module. Matches __tests__/payCycle.test.ts.
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import {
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
    // headline — exactly like budget mode.
    it('spreads the start-of-day wallet over the horizon and drains by today\'s spending', () => {
        // txns include a manual −10 today, so start-of-day wallet = 689.17 + 10.
        const r = deriveSafeToSpend({ profile: stretchProfile, transactions: txns, totalLocked: 99.98, walletBalance: 689.17, now: NOW });
        expect(r.isStretchMode).toBe(true);
        expect(r.dailyAllowance).toBeCloseTo((689.17 + 10 - 99.98) / 30, 4);
        expect(r.safeToSpend).toBeCloseTo(r.dailyAllowance - 10, 4);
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

    it('floors at 0 when locked exceeds wallet', () => {
        const r = deriveSafeToSpend({ profile: stretchProfile, transactions: [], totalLocked: 1000, walletBalance: 500, now: NOW });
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
