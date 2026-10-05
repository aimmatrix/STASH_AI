/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Europe/London"}
 */

// The docblock above pins Europe/London for THIS file, whatever zone the machine
// or CI runs in (`TZ=UTC npx jest ...` and `TZ=America/New_York npx jest ...`
// both still exercise the 25 Oct 2026 clock change). Assigning process.env.TZ
// inside a test body does nothing under jest (the sandbox env is a copy), which
// is why this used to pass only on a London machine. The first test proves the
// zone really took effect: a DST test that silently runs in UTC proves nothing.

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { calendarDaysBetween } from '../utils/calendarDays';
import { daysUntilPayday, getPayCycle } from '../utils/payCycle';
import { daysUntil } from '../utils/paydayLogic';

describe('Europe/London zone is really active', () => {
    it('sees the 25 Oct 2026 clock change', () => {
        // 24 Oct noon is BST (offset -60), 26 Oct noon is GMT (offset 0).
        expect(new Date(2026, 9, 24, 12).getTimezoneOffset()).not.toBe(new Date(2026, 9, 26, 12).getTimezoneOffset());
        expect(new Date(2026, 9, 24, 12).getTimezoneOffset()).toBe(-60);
        // 25 Oct 2026 is a 25-hour local day.
        const ms = new Date(2026, 9, 26).getTime() - new Date(2026, 9, 25).getTime();
        expect(ms).toBe(25 * 60 * 60 * 1000);
    });
});

describe('A1: DST-safe day counts', () => {
    it('20 Oct -> 1 Nov 2026 is 12 days (autumn change inside the span)', () => {
        expect(daysUntilPayday(new Date(2026, 9, 20), new Date(2026, 10, 1))).toBe(12);
    });

    it('29 Sep -> 28 Oct 2026 is 29 days, and getPayCycle agrees', () => {
        expect(daysUntilPayday(new Date(2026, 8, 29), new Date(2026, 9, 28))).toBe(29);
        const cycle = getPayCycle({ pay_day: 28 }, new Date(2026, 8, 29, 14, 30));
        expect(cycle.nextPayday).toEqual(new Date(2026, 9, 28));
        expect(cycle.daysRemaining).toBe(29);
    });

    it('spring change unchanged: 10 Mar -> 1 Apr 2026 is 22 days', () => {
        expect(daysUntilPayday(new Date(2026, 2, 10), new Date(2026, 3, 1))).toBe(22);
    });

    it('ignores time of day on the from-date', () => {
        expect(daysUntilPayday(new Date(2026, 9, 20, 23, 59), new Date(2026, 10, 1))).toBe(12);
    });

    it('never drops below 1', () => {
        expect(daysUntilPayday(new Date(2026, 9, 25), new Date(2026, 9, 25))).toBe(1);
    });

    it('paydayLogic.daysUntil is DST-safe too (time of day ignored)', () => {
        expect(daysUntil(new Date(2026, 10, 1), new Date(2026, 9, 20, 18, 0))).toBe(12);
        expect(daysUntil(new Date(2026, 3, 1), new Date(2026, 2, 10, 18, 0))).toBe(22);
        expect(daysUntil(new Date(2026, 9, 1), new Date(2026, 9, 20))).toBe(0);
    });

    it('calendarDaysBetween is exact across both changes', () => {
        expect(calendarDaysBetween(new Date(2026, 0, 1), new Date(2027, 0, 1))).toBe(365);
        expect(calendarDaysBetween(new Date(2026, 9, 25), new Date(2026, 9, 26))).toBe(1);
    });
});

describe('A3: working_days_only paydays move to the PRECEDING working day', () => {
    // pay_day 31: Sat 31 Oct 2026 is paid Fri 30 Oct.
    const profile = { pay_day: 31, working_days_only: true };

    it('Thu 29 Oct: still the old cycle (Sep 30 -> Fri 30 Oct), 1 day left', () => {
        const c = getPayCycle(profile, new Date(2026, 9, 29));
        expect(c.cycleStart).toEqual(new Date(2026, 8, 30));
        expect(c.nextPayday).toEqual(new Date(2026, 9, 30));
        expect(c.daysRemaining).toBe(1);
    });

    it('Fri 30 Oct: payday today starts the new cycle, counting to Mon 30 Nov', () => {
        const c = getPayCycle(profile, new Date(2026, 9, 30));
        expect(c.cycleStart).toEqual(new Date(2026, 9, 30));
        expect(c.nextPayday).toEqual(new Date(2026, 10, 30));
        expect(c.daysRemaining).toBe(31);
    });

    it('Sat 31 Oct and Sun 1 Nov: still the cycle that began Fri 30 Oct (never reset, never in the future)', () => {
        for (const [today, remaining] of [[new Date(2026, 9, 31), 30], [new Date(2026, 10, 1), 29]] as const) {
            const c = getPayCycle(profile, today);
            expect(c.cycleStart).toEqual(new Date(2026, 9, 30));
            expect(c.cycleStart <= today).toBe(true);
            expect(c.nextPayday).toEqual(new Date(2026, 10, 30));
            expect(c.daysRemaining).toBe(remaining);
        }
    });

    it('a stored unshifted Saturday next_payday (31 Oct) behaves the same on Sun 1 Nov', () => {
        const c = getPayCycle({ ...profile, next_payday: '2026-10-31' }, new Date(2026, 10, 1));
        expect(c.cycleStart).toEqual(new Date(2026, 9, 30));
        expect(c.nextPayday).toEqual(new Date(2026, 10, 30));
        expect(c.daysRemaining).toBe(29);
    });

    it('a configured Saturday next_payday is displayed on the Friday before', () => {
        const c = getPayCycle({ ...profile, next_payday: '2026-10-31' }, new Date(2026, 9, 20));
        expect(c.nextPayday).toEqual(new Date(2026, 9, 30));
        expect(c.cycleStart).toEqual(new Date(2026, 8, 30));
        expect(c.daysRemaining).toBe(10);
    });
});

describe('A3 reverse edge: a 1st-of-month payday shifts BACK into the previous month', () => {
    // pay_day 1: Sun 1 Nov 2026 is paid Fri 30 Oct.
    const profile = { pay_day: 1, working_days_only: true };

    it('Thu 29 Oct: cycle Oct 1 -> Fri 30 Oct', () => {
        const c = getPayCycle(profile, new Date(2026, 9, 29));
        expect(c.cycleStart).toEqual(new Date(2026, 9, 1));
        expect(c.nextPayday).toEqual(new Date(2026, 9, 30));
        expect(c.daysRemaining).toBe(1);
    });

    it('Fri 30 Oct, Sat 31 Oct, Sun 1 Nov: cycle Fri 30 Oct -> Tue 1 Dec (no skipped or doubled cycle)', () => {
        for (const today of [new Date(2026, 9, 30), new Date(2026, 9, 31), new Date(2026, 10, 1)]) {
            const c = getPayCycle(profile, today);
            expect(c.cycleStart).toEqual(new Date(2026, 9, 30));
            expect(c.cycleStart <= today).toBe(true);
            expect(c.nextPayday).toEqual(new Date(2026, 11, 1));
        }
        expect(getPayCycle(profile, new Date(2026, 10, 1)).daysRemaining).toBe(30);
    });

    it('a stored (already shifted) next_payday of Fri 30 Oct is November\'s payday: cycle starts 1 Oct', () => {
        const c = getPayCycle({ ...profile, next_payday: '2026-10-30' }, new Date(2026, 9, 15));
        expect(c.cycleStart).toEqual(new Date(2026, 9, 1));
        expect(c.nextPayday).toEqual(new Date(2026, 9, 30));
        expect(c.daysRemaining).toBe(15);
    });

    it('Saturday 1 Aug 2026 shifts back into July (31 Jul)', () => {
        const c = getPayCycle(profile, new Date(2026, 6, 31));
        expect(c.cycleStart).toEqual(new Date(2026, 6, 31));
        expect(c.nextPayday).toEqual(new Date(2026, 8, 1));
    });
});

describe('A3 sweep: every day, several pay days, no double/skipped cycles and no weekend paydays', () => {
    for (const payDay of [1, 2, 15, 28, 29, 30, 31]) {
        it(`pay_day ${payDay}, working_days_only (Aug 2026 - Apr 2027)`, () => {
            let prev: ReturnType<typeof getPayCycle> | null = null;
            for (let d = new Date(2026, 7, 1); d < new Date(2027, 3, 1); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
                const c = getPayCycle({ pay_day: payDay, working_days_only: true }, d);
                expect(c.cycleStart <= d).toBe(true);
                expect(c.nextPayday > d).toBe(true);
                expect(c.daysRemaining).toBeGreaterThanOrEqual(1);
                expect([0, 6]).not.toContain(c.nextPayday.getDay());
                expect([0, 6]).not.toContain(c.cycleStart.getDay());
                if (prev) {
                    if (c.cycleStart.getTime() !== prev.cycleStart.getTime()) {
                        // A cycle only ever turns over ON the previous cycle's payday,
                        // and that payday is the new cycle's first day.
                        expect(c.cycleStart).toEqual(prev.nextPayday);
                        expect(c.cycleStart).toEqual(d);
                    } else {
                        expect(c.nextPayday).toEqual(prev.nextPayday);
                    }
                }
                prev = c;
            }
        });
    }
});

describe('working_days_only weekly anchor: paid on the preceding Friday', () => {
    it('Saturday anchor 31 Oct, today Fri 30 Oct: payday is today, new cycle starts', () => {
        const c = getPayCycle(
            { pay_frequency: 'weekly', next_payday: '2026-10-31', working_days_only: true },
            new Date(2026, 9, 30),
        );
        expect(c.cycleStart).toEqual(new Date(2026, 9, 30));
        expect(c.nextPayday).toEqual(new Date(2026, 10, 6));
        expect(c.daysRemaining).toBe(7);
    });
});

describe('A5: monthly next_payday far ahead / disagreeing with pay_day', () => {
    it('ignores a next_payday ~6 months away and derives from pay_day', () => {
        const c = getPayCycle(
            { next_payday: '2026-12-25', pay_day: 25, working_days_only: false },
            new Date(2026, 5, 10),
        );
        expect(c.cycleStart).toEqual(new Date(2026, 4, 25));
        expect(c.nextPayday).toEqual(new Date(2026, 5, 25));
        expect(c.daysRemaining).toBe(15);
    });

    it('a far-ahead next_payday with no pay_day falls back to the default 25th', () => {
        const c = getPayCycle({ next_payday: '2026-12-25' }, new Date(2026, 5, 10));
        expect(c.cycleStart <= new Date(2026, 5, 10)).toBe(true);
        expect(c.daysRemaining).toBeLessThanOrEqual(31);
    });

    it('lapsed next_payday 15 Jun with pay_day 25: cycle starts 15 Jun, spend not double-counted', () => {
        const c = getPayCycle(
            { next_payday: '2026-06-15', pay_day: 25, working_days_only: false },
            new Date(2026, 5, 16),
        );
        expect(c.cycleStart).toEqual(new Date(2026, 5, 15));
        expect(c.nextPayday).toEqual(new Date(2026, 5, 25));
        expect(c.daysRemaining).toBe(9);
    });

    it('on the lapsed payday itself the new cycle starts today', () => {
        const c = getPayCycle(
            { next_payday: '2026-06-15', pay_day: 25, working_days_only: false },
            new Date(2026, 5, 15),
        );
        expect(c.cycleStart).toEqual(new Date(2026, 5, 15));
        expect(c.nextPayday).toEqual(new Date(2026, 5, 25));
    });

    it('a lapsed next_payday that AGREES with pay_day changes nothing', () => {
        const c = getPayCycle(
            { next_payday: '2026-05-25', pay_day: 25, working_days_only: false },
            new Date(2026, 5, 3),
        );
        expect(c.cycleStart).toEqual(new Date(2026, 4, 25));
        expect(c.nextPayday).toEqual(new Date(2026, 5, 25));
    });

    it('cycleStart is never in the future', () => {
        const c = getPayCycle({ next_payday: '2026-07-04', pay_day: 4 }, new Date(2026, 5, 30));
        expect(c.cycleStart <= new Date(2026, 5, 30)).toBe(true);
    });
});

describe('A6: weekly/biweekly anchor more than one step ahead', () => {
    it('weekly anchor 3 weeks out rolls back into (today, today+7]', () => {
        // Mon 5 Oct 2026 today; anchor Mon 26 Oct.
        const c = getPayCycle({ pay_frequency: 'weekly', next_payday: '2026-10-26' }, new Date(2026, 9, 5, 9));
        expect(c.nextPayday).toEqual(new Date(2026, 9, 12));
        expect(c.cycleStart).toEqual(new Date(2026, 9, 5));
        expect(c.daysRemaining).toBe(7);
        expect(c.cadence).toBe('weekly');
    });

    it('weekly anchor exactly one step ahead is untouched', () => {
        const c = getPayCycle({ pay_frequency: 'weekly', next_payday: '2026-10-12' }, new Date(2026, 9, 5));
        expect(c.nextPayday).toEqual(new Date(2026, 9, 12));
        expect(c.daysRemaining).toBe(7);
    });

    it('biweekly anchor 5 weeks out rolls back in 14-day steps', () => {
        // today Mon 5 Oct; anchor Mon 9 Nov (35 days) -> 26 Oct (21) -> 12 Oct (7)
        const c = getPayCycle({ pay_frequency: 'biweekly', next_payday: '2026-11-09' }, new Date(2026, 9, 5));
        expect(c.nextPayday).toEqual(new Date(2026, 9, 12));
        expect(c.cycleStart).toEqual(new Date(2026, 8, 28)); // previous payday (next - 14)
        expect(c.daysRemaining).toBe(7);
    });

    it('stale weekly anchor still rolls forward and DST does not skew the count', () => {
        // Anchor Mon 12 Oct; today Sat 24 Oct -> next Mon 26 Oct (clock change in between)
        const c = getPayCycle({ pay_frequency: 'weekly', next_payday: '2026-10-12' }, new Date(2026, 9, 24));
        expect(c.nextPayday).toEqual(new Date(2026, 9, 26));
        expect(c.daysRemaining).toBe(2);
    });
});
