jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { calculateDailySafeToSpend, daysUntilPayday, getPayCycle } from '../utils/payCycle';

describe('pay cycle helpers', () => {
    it('uses next_payday rather than the calendar month end', () => {
        const cycle = getPayCycle(
            { next_payday: '2026-05-25', pay_day: 25, working_days_only: false },
            new Date(2026, 3, 30),
        );

        expect(cycle.cycleStart).toEqual(new Date(2026, 3, 25));
        expect(cycle.nextPayday).toEqual(new Date(2026, 4, 25));
        expect(cycle.daysRemaining).toBe(25);
    });

    it('rolls a stale next_payday forward using pay_day', () => {
        const cycle = getPayCycle(
            { next_payday: '2026-04-25', pay_day: 25, working_days_only: false },
            new Date(2026, 3, 30),
        );

        expect(cycle.cycleStart).toEqual(new Date(2026, 3, 25));
        expect(cycle.nextPayday).toEqual(new Date(2026, 4, 25));
        expect(cycle.daysRemaining).toBe(25);
    });

    it('falls back to a sensible monthly payday (25th) when nothing is configured', () => {
        // Bug: previously fell back to 1st-of-next-month, so on the last day of any
        // month a user with no configured payday saw safe-to-spend = monthlyBudget / 1.
        // User report: "had £800 wallet, budget £600, safe-to-spend showed £600 because
        // the next day was a new month." The fix uses the 25th as the default fallback
        // (matches profile.tsx default and the most common UK monthly payday).
        const cycle = getPayCycle(null, new Date(2026, 3, 30));

        expect(cycle.nextPayday).toEqual(new Date(2026, 4, 25));
        expect(cycle.cycleStart).toEqual(new Date(2026, 3, 25));
        expect(cycle.daysRemaining).toBe(25);
    });

    it('does not collapse to a single day on the last day of the month when pay_day is configured', () => {
        // Regression for the user's report — even with a configured pay_day=25,
        // the safe-to-spend should spread across the cycle, not collapse to /1.
        const cycle = getPayCycle({ pay_day: 25 }, new Date(2026, 3, 30));
        const safe = calculateDailySafeToSpend(600, 0, 0, cycle.daysRemaining);

        expect(cycle.daysRemaining).toBe(25);
        expect(safe).toBeCloseTo(24);
    });

    it('honors pay_day for any day of the month, not just the 25th', () => {
        // "Match the user's pay day whenever it is" — pay_day=15 → next 15th
        const cycle15 = getPayCycle({ pay_day: 15 }, new Date(2026, 3, 30));
        expect(cycle15.nextPayday).toEqual(new Date(2026, 4, 15));
        expect(cycle15.daysRemaining).toBe(15);

        // pay_day=5 on April 30 → next May 5
        const cycle5 = getPayCycle({ pay_day: 5 }, new Date(2026, 3, 30));
        expect(cycle5.nextPayday).toEqual(new Date(2026, 4, 5));
        expect(cycle5.daysRemaining).toBe(5);
    });

    it('keeps the payday date exclusive when counting spendable days', () => {
        expect(daysUntilPayday(new Date(2026, 3, 30), new Date(2026, 4, 25))).toBe(25);
    });

    it('spreads the remaining daily allowance across the pay cycle', () => {
        const safe = calculateDailySafeToSpend(640, 18.44, 0, 25);

        expect(safe).toBeCloseTo(24.8624);
    });

    describe('irregular pay frequency', () => {
        it('uses calendar-month cycle when pay_frequency is irregular', () => {
            const cycle = getPayCycle(
                { pay_frequency: 'irregular' },
                new Date(2026, 4, 15), // May 15, 2026
            );

            expect(cycle.cycleStart).toEqual(new Date(2026, 4, 1));   // May 1
            expect(cycle.nextPayday).toEqual(new Date(2026, 5, 1));   // June 1
            expect(cycle.daysRemaining).toBe(17);                      // May 15 → June 1 (exclusive) = 17 days
        });

        it('uses calendar-month cycle when pay_frequency is ondemand (app value)', () => {
            const cycle = getPayCycle(
                { pay_frequency: 'ondemand' },
                new Date(2026, 4, 15),
            );

            expect(cycle.cycleStart).toEqual(new Date(2026, 4, 1));
            expect(cycle.nextPayday).toEqual(new Date(2026, 5, 1));
        });

        it('ignores stale pay_day / next_payday when irregular', () => {
            // Even if the row has stale pay_day/next_payday from before the user
            // switched to irregular, the irregular branch overrides them.
            const cycle = getPayCycle(
                {
                    pay_frequency: 'irregular',
                    pay_day: 25,
                    next_payday: '2026-05-25',
                    working_days_only: true,
                },
                new Date(2026, 4, 15),
            );

            expect(cycle.cycleStart).toEqual(new Date(2026, 4, 1));
            expect(cycle.nextPayday).toEqual(new Date(2026, 5, 1));
        });

        it('regression: monthly users are unchanged across the pay-day boundary', () => {
            const cases: Array<[Date, Date, Date]> = [
                // [today, expected cycleStart, expected nextPayday]
                [new Date(2026, 4, 1),  new Date(2026, 3, 25), new Date(2026, 4, 25)], // May 1 — pre pay-day
                [new Date(2026, 4, 15), new Date(2026, 3, 25), new Date(2026, 4, 25)], // May 15 — mid-cycle
                [new Date(2026, 4, 30), new Date(2026, 4, 25), new Date(2026, 5, 25)], // May 30 — post pay-day
            ];
            for (const [today, expectedStart, expectedNext] of cases) {
                const cycle = getPayCycle({ pay_frequency: 'monthly', pay_day: 25 }, today);
                expect(cycle.cycleStart).toEqual(expectedStart);
                expect(cycle.nextPayday).toEqual(expectedNext);
                expect(cycle.cadence).toBe('monthly');
            }
        });
    });

    describe('payday-day boundary (audit F10)', () => {
        it('starts a fresh monthly cycle ON payday instead of collapsing to daysRemaining=1', () => {
            // June 22 2026 with pay_day=22: today IS payday → new cycle starts
            // today and runs to July 22. The old behaviour kept nextPayday ===
            // today, so the whole remaining budget was offered in one day.
            const cycle = getPayCycle({ pay_frequency: 'monthly', pay_day: 22 }, new Date(2026, 5, 22));
            expect(cycle.cycleStart).toEqual(new Date(2026, 5, 22));
            expect(cycle.nextPayday).toEqual(new Date(2026, 6, 22));
            expect(cycle.daysRemaining).toBe(30);
        });

        it('rolls a configured next_payday equal to today into the new cycle', () => {
            const cycle = getPayCycle(
                { next_payday: '2026-06-22', pay_day: 22, working_days_only: false },
                new Date(2026, 5, 22),
            );
            expect(cycle.cycleStart).toEqual(new Date(2026, 5, 22));
            expect(cycle.nextPayday).toEqual(new Date(2026, 6, 22));
        });
    });

    describe('weekly / bi-weekly cadence', () => {
        // June 2026: the 1st is a Monday, so the 22nd is a Monday and the
        // 5th/12th/19th/26th are Fridays.
        const MONDAY_22 = new Date(2026, 5, 22);

        it('runs a 7-day cycle anchored on next_payday', () => {
            const cycle = getPayCycle({ pay_frequency: 'weekly', next_payday: '2026-06-26' }, MONDAY_22);
            expect(cycle.cadence).toBe('weekly');
            expect(cycle.nextPayday).toEqual(new Date(2026, 5, 26));
            expect(cycle.cycleStart).toEqual(new Date(2026, 5, 19));
            expect(cycle.daysRemaining).toBe(4);
        });

        it('rolls a stale weekly anchor forward preserving the weekday', () => {
            // Anchor Friday 5 June, three weeks stale → next Friday after today.
            const cycle = getPayCycle({ pay_frequency: 'weekly', next_payday: '2026-06-05' }, MONDAY_22);
            expect(cycle.nextPayday).toEqual(new Date(2026, 5, 26)); // still a Friday
            expect(cycle.nextPayday.getDay()).toBe(5);
            expect(cycle.cycleStart).toEqual(new Date(2026, 5, 19));
        });

        it('starts a fresh cycle ON payday (no daysRemaining=1 collapse)', () => {
            const cycle = getPayCycle({ pay_frequency: 'weekly', next_payday: '2026-06-22' }, MONDAY_22);
            expect(cycle.cycleStart).toEqual(new Date(2026, 5, 22)); // today begins the new cycle
            expect(cycle.nextPayday).toEqual(new Date(2026, 5, 29));
            expect(cycle.daysRemaining).toBe(7);
        });

        it('runs a 14-day cycle for bi-weekly (both DB and app spellings)', () => {
            for (const freq of ['bi_weekly', 'biweekly']) {
                const cycle = getPayCycle({ pay_frequency: freq, next_payday: '2026-07-03' }, MONDAY_22);
                expect(cycle.cadence).toBe('biweekly');
                expect(cycle.nextPayday).toEqual(new Date(2026, 6, 3));
                expect(cycle.cycleStart).toEqual(new Date(2026, 5, 19));
                expect(cycle.daysRemaining).toBe(11);
            }
        });

        it('falls back to monthly math when a weekly user has no next_payday anchor', () => {
            const cycle = getPayCycle({ pay_frequency: 'weekly', pay_day: 25 }, MONDAY_22);
            expect(cycle.cadence).toBe('monthly');
            expect(cycle.nextPayday).toEqual(new Date(2026, 5, 25));
        });

        it('shifts a weekend payday to the preceding Friday when working_days_only is set', () => {
            // Anchor Saturday 27 June; the paid payday is Friday 26, and the
            // cadence keeps rolling from the Saturday anchor (previous cycle
            // boundary = Saturday 20 June shifted to Friday 19).
            const cycle = getPayCycle(
                { pay_frequency: 'weekly', next_payday: '2026-06-27', working_days_only: true },
                MONDAY_22,
            );
            expect(cycle.nextPayday).toEqual(new Date(2026, 5, 26));
            expect(cycle.cycleStart).toEqual(new Date(2026, 5, 19));
        });
    });
});


test('a null payday uses the configured next date instead of silently choosing the first', () => {
    const cycle = getPayCycle({ pay_frequency: 'monthly', pay_day: null, next_payday: '2026-07-25' }, new Date(2026, 6, 10));
    expect(cycle.cycleStart.getDate()).toBe(25);
    expect(cycle.cycleStart.getMonth()).toBe(5);
});

test('days to payday count calendar days through the autumn clock change', () => {
    expect(daysUntilPayday(new Date(2026, 9, 24), new Date(2026, 9, 26))).toBe(2);
});
