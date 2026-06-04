/**
 * __tests__/importBillingSchedule.test.ts
 *
 * Verifies that the bank-statement import flow anchors every detected
 * subscription to its REAL day-of-month and computes the NEXT billing date
 * relative to TODAY: a charge day that has not yet passed this period stays in
 * this period, one that has already passed rolls to the next period.
 *
 * Bug history: imports used to collapse every row onto the 1st of next month
 * (bug-101), then onto "last charge + exactly one cycle" — which could land in
 * the PAST for a stale statement. The resolver now rolls forward to the next
 * FUTURE occurrence and reports whether this period's charge already passed.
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
    const NOW = new Date(2026, 3, 30); // April 30, 2026

    it('rolls a past charge day forward to its next FUTURE occurrence', () => {
        // last charge March 22; imported April 30. April-22 already passed →
        // the next 22nd is May 22, NOT a date in the past.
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
        expect(result.nextBillingDate).toBe('2026-05-22');
        expect(result.billingDay).toBe(22);
        expect(result.alreadyPassedThisPeriod).toBe(true);
        expect(result.lastOccurrenceDate).toBe('2026-04-22');
    });

    it('preserves the actual billing day for a variety of merchants (next future occurrence)', () => {
        // The smoking-gun scenario: subscriptions billed on the 3rd / 7th /
        // 15th / 22nd / 28th must NOT all collapse to the 1st of next month —
        // and must land on a FUTURE date.
        const cases = [
            { day: 3, last: '2026-03-03', expectedNext: '2026-05-03' },
            { day: 7, last: '2026-03-07', expectedNext: '2026-05-07' },
            { day: 15, last: '2026-03-15', expectedNext: '2026-05-15' },
            { day: 22, last: '2026-03-22', expectedNext: '2026-05-22' },
            { day: 28, last: '2026-03-28', expectedNext: '2026-05-28' },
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
                NOW, // April 30 → all of April's days already passed → May
            );
            expect(result.nextBillingDate).toBe(c.expectedNext);
            expect(result.billingDay).toBe(c.day);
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
        expect(result.alreadyPassedThisPeriod).toBe(true);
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

    it('falls back to (now + 1 cycle) only when no charge day can be recovered', () => {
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
        expect(result.alreadyPassedThisPeriod).toBe(false);
    });

    it('does NOT default any subscription to the 1st of next month', () => {
        const fixedNow = new Date(2026, 3, 15); // April 15
        const result = resolveBillingSchedule(
            { name: 'X', amount: 1, frequency: 'monthly' },
            fixedNow,
        );
        expect(result.nextBillingDate).toBe('2026-05-15');
        expect(result.billingDay).toBe(15);
    });

    it('handles malformed dates gracefully via the (now + 1 cycle) fallback', () => {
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

    // ── The user's exact scenario ─────────────────────────────────────────────
    // "today is the 4th of June. A sub billed on the 1st → next billing July 1
    //  (the 1st already passed). A sub billed on the 7th → June 7 (not passed)."
    describe('next-billing relative to today (June 4th scenario)', () => {
        const JUNE_4 = new Date(2026, 5, 4); // June 4, 2026

        it('rolls a charge billed on the 1st to NEXT month (already passed)', () => {
            const result = resolveBillingSchedule(
                { name: 'Disney+', amount: 7.99, frequency: 'monthly', last_transaction_date: '2026-05-01' },
                JUNE_4,
            );
            expect(result.nextBillingDate).toBe('2026-07-01');
            expect(result.billingDay).toBe(1);
            expect(result.alreadyPassedThisPeriod).toBe(true);
            expect(result.lastOccurrenceDate).toBe('2026-06-01');
        });

        it('keeps a charge billed on the 7th in THIS month (not yet passed)', () => {
            const result = resolveBillingSchedule(
                { name: 'Netflix', amount: 15.99, frequency: 'monthly', last_transaction_date: '2026-05-07' },
                JUNE_4,
            );
            expect(result.nextBillingDate).toBe('2026-06-07');
            expect(result.billingDay).toBe(7);
            expect(result.alreadyPassedThisPeriod).toBe(false);
            expect(result.lastOccurrenceDate).toBeNull();
        });

        it('treats a charge due exactly today as already passed (rolls forward)', () => {
            const result = resolveBillingSchedule(
                { name: 'Gym', amount: 20, frequency: 'monthly', last_transaction_date: '2026-05-04' },
                JUNE_4,
            );
            expect(result.nextBillingDate).toBe('2026-07-04');
            expect(result.alreadyPassedThisPeriod).toBe(true);
            expect(result.lastOccurrenceDate).toBe('2026-06-04');
        });

        it('works off an explicit server billing_day when both date hints are null', () => {
            const result = resolveBillingSchedule(
                { name: 'iCloud', amount: 2.99, frequency: 'monthly', billing_day: 7 },
                JUNE_4,
            );
            expect(result.nextBillingDate).toBe('2026-06-07');
            expect(result.billingDay).toBe(7);
            expect(result.alreadyPassedThisPeriod).toBe(false);
        });

        it('does NOT place a yearly billing_day-only sub in the import month (no anniversary known)', () => {
            // A bare day-of-month can't anchor a yearly charge to a month. It must
            // fall back to one year out from today, NOT fabricate June as the
            // anniversary month.
            const result = resolveBillingSchedule(
                { name: 'Domain', amount: 12, frequency: 'yearly', billing_day: 15 },
                JUNE_4, // June 4, 2026
            );
            expect(result.nextBillingDate).toBe('2027-06-04'); // now + 1 year
            expect(result.alreadyPassedThisPeriod).toBe(false);
        });
    });

    // ── Short-month clamp edge cases ──────────────────────────────────────────
    describe('short-month clamping', () => {
        it('clamps a day-31 charge into a 30-day month', () => {
            const result = resolveBillingSchedule(
                { name: 'Rent', amount: 800, frequency: 'monthly', last_transaction_date: '2026-05-31' },
                new Date(2026, 5, 4), // June 4 — June has 30 days
            );
            // June 30 is in the future relative to June 4.
            expect(result.nextBillingDate).toBe('2026-06-30');
            expect(result.billingDay).toBe(31); // canonical charge day preserved
        });

        it('clamps a day-31 charge into February (non-leap)', () => {
            const result = resolveBillingSchedule(
                { name: 'Rent', amount: 800, frequency: 'monthly', billing_day: 31 },
                new Date(2027, 1, 10), // Feb 10, 2027 (non-leap)
            );
            expect(result.nextBillingDate).toBe('2027-02-28');
            expect(result.billingDay).toBe(31);
        });

        it('rolls a day-31 charge from a passed June into July as the 31st', () => {
            const result = resolveBillingSchedule(
                { name: 'Rent', amount: 800, frequency: 'monthly', billing_day: 31 },
                new Date(2026, 5, 30), // June 30 — this month's clamped day (30) already today
            );
            expect(result.nextBillingDate).toBe('2026-07-31');
            expect(result.alreadyPassedThisPeriod).toBe(true);
        });
    });

    it('always returns a non-null future date (subscriptions.next_billing_date is NOT NULL)', () => {
        const result = resolveBillingSchedule(
            { name: 'Anything', amount: 1, frequency: 'monthly' },
            new Date(2026, 5, 4),
        );
        expect(result.nextBillingDate).toBeTruthy();
        expect(new Date(`${result.nextBillingDate}T00:00:00`).getTime()).toBeGreaterThan(
            new Date(2026, 5, 4).getTime(),
        );
    });
});
