// paydayLogic (imported transitively via lib/safeToSpend → utils/payCycle)
// pulls in expo-calendar at module load; mock it so jest doesn't try to load
// the native module. Matches __tests__/payCycle.test.ts.
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { deriveSafeToSpend, type SafeToSpendProfile, type SafeToSpendTxn } from '../lib/safeToSpend';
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

    it('uses (wallet − locked) ÷ horizon and ignores budget/cycle spend', () => {
        const r = deriveSafeToSpend({ profile: stretchProfile, transactions: txns, totalLocked: 99.98, walletBalance: 689.17, now: NOW });
        expect(r.isStretchMode).toBe(true);
        expect(r.safeToSpend).toBeCloseTo((689.17 - 99.98) / 30, 4);
        expect(r.dailyAllowance).toBe(r.safeToSpend);
    });

    it('floors at 0 when locked exceeds wallet', () => {
        const r = deriveSafeToSpend({ profile: stretchProfile, transactions: [], totalLocked: 1000, walletBalance: 500, now: NOW });
        expect(r.safeToSpend).toBe(0);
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
