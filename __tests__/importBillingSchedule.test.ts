/**
 * __tests__/importBillingSchedule.test.ts
 *
 * Verifies that the bank-statement import flow preserves the actual billing
 * day-of-month for each detected subscription, instead of collapsing every
 * row onto the 1st of next month.
 *
 * Bug history: see bug-101 in .wolf/buglog.json. Before this fix,
 * BankImportScreen.handleApplyToProfile computed
 *     const nextMonthFirst = new Date();
 *     nextMonthFirst.setMonth(nextMonthFirst.getMonth() + 1, 1);
 * and applied THAT SAME VALUE to every row, divorcing every imported sub
 * from its real billing date.
 */

import {
    formatLocalDate,
    resolveBillingSchedule,
    rollForwardByCycle,
} from '../lib/importBillingSchedule';

describe('formatLocalDate', () => {
    it('returns YYYY-MM-DD using LOCAL components', () => {
        const date = new Date(2026, 3, 15); // April 15, 2026 (local)
        expect(formatLocalDate(date)).toBe('2026-04-15');
    });

    it('zero-pads single-digit months and days', () => {
        const date = new Date(2026, 0, 7); // January 7, 2026
        expect(formatLocalDate(date)).toBe('2026-01-07');
    });
});

describe('rollForwardByCycle', () => {
    it('rolls a monthly subscription forward one month preserving the day', () => {
        const from = new Date(2026, 0, 15); // Jan 15
        const next = rollForwardByCycle(from, 'monthly');
        expect(next.getFullYear()).toBe(2026);
        expect(next.getMonth()).toBe(1); // Feb
        expect(next.getDate()).toBe(15);
    });

    it('rolls Jan 31 monthly to Feb 28 in a non-leap year (clamped)', () => {
        const from = new Date(2027, 0, 31);
        const next = rollForwardByCycle(from, 'monthly');
        expect(next.getMonth()).toBe(1); // Feb
        expect(next.getDate()).toBe(28); // 2027 is not a leap year
    });

    it('rolls Jan 31 monthly to Feb 29 in a leap year', () => {
        const from = new Date(2028, 0, 31); // 2028 is a leap year
        const next = rollForwardByCycle(from, 'monthly');
        expect(next.getMonth()).toBe(1);
        expect(next.getDate()).toBe(29);
    });

    it('rolls a December monthly subscription into next January', () => {
        const from = new Date(2026, 11, 22); // Dec 22, 2026
        const next = rollForwardByCycle(from, 'monthly');
        expect(next.getFullYear()).toBe(2027);
        expect(next.getMonth()).toBe(0); // Jan
        expect(next.getDate()).toBe(22);
    });

    it('rolls a yearly subscription forward one year preserving day-of-month', () => {
        const from = new Date(2026, 5, 7); // June 7, 2026
        const next = rollForwardByCycle(from, 'yearly');
        expect(next.getFullYear()).toBe(2027);
        expect(next.getMonth()).toBe(5);
        expect(next.getDate()).toBe(7);
    });

    it('clamps yearly Feb 29 from a leap year to Feb 28 the next year', () => {
        const from = new Date(2028, 1, 29); // Feb 29, 2028 (leap)
        const next = rollForwardByCycle(from, 'yearly');
        expect(next.getFullYear()).toBe(2029);
        expect(next.getMonth()).toBe(1);
        expect(next.getDate()).toBe(28);
    });

    it('rolls a weekly subscription forward 7 days', () => {
        const from = new Date(2026, 3, 10);
        const next = rollForwardByCycle(from, 'weekly');
        expect(next.getDate()).toBe(17);
    });

    it('rolls a biweekly subscription forward 14 days', () => {
        const from = new Date(2026, 3, 1);
        const next = rollForwardByCycle(from, 'biweekly');
        expect(next.getDate()).toBe(15);
    });
});

describe('resolveBillingSchedule', () => {
    // Fixed reference time so the third-fallback branch is deterministic.
    const NOW = new Date(2026, 3, 30); // April 30, 2026

    it('uses server-provided next_due_date verbatim', () => {
        const result = resolveBillingSchedule(
            {
                name: 'Netflix',
                amount: 15.99,
                frequency: 'monthly',
                last_transaction_date: '2026-03-15',
                next_due_date: '2026-04-15',
            },
            NOW,
        );
        expect(result.nextBillingDate).toBe('2026-04-15');
        expect(result.billingDay).toBe(15);
    });

    it('rolls last_transaction_date forward when next_due_date is missing', () => {
        const result = resolveBillingSchedule(
            {
                name: 'Spotify',
                amount: 9.99,
                frequency: 'monthly',
                last_transaction_date: '2026-03-22',
                next_due_date: null,
            },
            NOW,
        );
        expect(result.nextBillingDate).toBe('2026-04-22');
        expect(result.billingDay).toBe(22);
    });

    it('preserves the actual billing day for a variety of merchants', () => {
        // The smoking-gun scenario from the user report: subscriptions billed
        // on the 3rd / 7th / 15th / 22nd / 28th must NOT all collapse to the
        // 1st of the next month.
        const cases = [
            { day: 3, last: '2026-03-03', expectedNext: '2026-04-03' },
            { day: 7, last: '2026-03-07', expectedNext: '2026-04-07' },
            { day: 15, last: '2026-03-15', expectedNext: '2026-04-15' },
            { day: 22, last: '2026-03-22', expectedNext: '2026-04-22' },
            { day: 28, last: '2026-03-28', expectedNext: '2026-04-28' },
        ];
        for (const c of cases) {
            const result = resolveBillingSchedule(
                {
                    name: `Merchant-${c.day}`,
                    amount: 10,
                    frequency: 'monthly',
                    last_transaction_date: c.last,
                    next_due_date: null,
                },
                NOW,
            );
            expect(result.nextBillingDate).toBe(c.expectedNext);
            expect(result.billingDay).toBe(c.day);
            // Critical regression guard: the billing day must NOT be 1
            // unless that's the user's actual billing day.
            expect(result.billingDay).not.toBe(1);
        }
    });

    it('rolls forward by ONE YEAR when frequency is yearly', () => {
        const result = resolveBillingSchedule(
            {
                name: 'Amazon Prime',
                amount: 95,
                frequency: 'yearly',
                last_transaction_date: '2026-02-12',
                next_due_date: null,
            },
            NOW,
        );
        expect(result.nextBillingDate).toBe('2027-02-12');
        expect(result.billingDay).toBe(12);
    });

    it('treats legacy "annual" frequency as yearly', () => {
        const result = resolveBillingSchedule(
            {
                name: 'iCloud',
                amount: 79.99,
                frequency: 'annual',
                last_transaction_date: '2026-01-08',
                next_due_date: null,
            },
            NOW,
        );
        expect(result.nextBillingDate).toBe('2027-01-08');
        expect(result.billingDay).toBe(8);
    });

    it('falls back to (now + 1 cycle) only when both date hints are missing', () => {
        const result = resolveBillingSchedule(
            {
                name: 'Mystery Subscription',
                amount: 5,
                frequency: 'monthly',
                last_transaction_date: null,
                next_due_date: null,
            },
            NOW, // April 30, 2026
        );
        // April 30 + monthly cycle = May 30, NOT June 1.
        expect(result.nextBillingDate).toBe('2026-05-30');
        expect(result.billingDay).toBe(30);
    });

    it('does NOT default any subscription to the 1st of next month', () => {
        // Regression guard: even with no statement hints at all, the
        // resolver must NOT produce a nextBillingDate ending in "-01" unless
        // today is the last day of a month whose successor naturally lands
        // on the 1st (which never happens with our +1 cycle math).
        const fixedNow = new Date(2026, 3, 15); // April 15
        const result = resolveBillingSchedule(
            { name: 'X', amount: 1, frequency: 'monthly' },
            fixedNow,
        );
        expect(result.nextBillingDate).toBe('2026-05-15');
        expect(result.billingDay).toBe(15);
    });

    it('handles malformed last_transaction_date gracefully via the (now+1 cycle) fallback', () => {
        const result = resolveBillingSchedule(
            {
                name: 'Bad Date',
                amount: 1,
                frequency: 'monthly',
                last_transaction_date: 'not-a-date',
                next_due_date: 'also-not-a-date',
            },
            new Date(2026, 3, 15),
        );
        expect(result.nextBillingDate).toBe('2026-05-15');
    });
});
