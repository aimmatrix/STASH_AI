/**
 * utils/calendarDays.calendarDaysBetweenKeys: whole calendar days between two
 * 'YYYY-MM-DD' keys, used by the plan / swipe onboarding (daysBetweenIso).
 *
 * No zone is pinned here on purpose: it runs in the zone jest was launched in
 * (`TZ=Europe/London|America/New_York|Asia/Dubai|UTC npx jest ...`), and the
 * answer must be the same calendar-day count in every one of them. The London
 * clock change itself is proven in __tests__/swipeDstLondon.test.ts.
 */

import { addDaysIso, daysBetweenIso } from '../lib/plan/planMath';
import { calendarDaysBetweenKeys, dayNumberFromKey, localDayNumber } from '../utils/calendarDays';

describe('calendarDaysBetweenKeys', () => {
    it('counts whole calendar days, forward, backward and zero', () => {
        expect(calendarDaysBetweenKeys('2026-10-05', '2026-10-05')).toBe(0);
        expect(calendarDaysBetweenKeys('2026-10-05', '2026-10-06')).toBe(1);
        expect(calendarDaysBetweenKeys('2026-10-06', '2026-10-05')).toBe(-1);
        expect(calendarDaysBetweenKeys('2026-01-01', '2027-01-01')).toBe(365);
        expect(calendarDaysBetweenKeys('2028-02-28', '2028-03-01')).toBe(2); // leap year
    });

    it('is exact over both clock changes of 2026 in every zone', () => {
        expect(calendarDaysBetweenKeys('2026-03-28', '2026-03-30')).toBe(2); // UK/US spring change
        expect(calendarDaysBetweenKeys('2026-10-24', '2026-10-27')).toBe(3); // UK autumn change
        expect(calendarDaysBetweenKeys('2026-11-01', '2026-11-02')).toBe(1); // US autumn change
        expect(calendarDaysBetweenKeys('2026-10-05', '2026-11-02')).toBe(28);
    });

    it('agrees with the Date-based day numbers the rest of the app uses', () => {
        for (let offset = 0; offset < 800; offset += 7) {
            const a = addDaysIso('2026-01-01', offset);
            const b = addDaysIso(a, 28);
            const [ay, am, ad] = a.split('-').map(Number);
            const [by, bm, bd] = b.split('-').map(Number);
            expect(calendarDaysBetweenKeys(a, b)).toBe(localDayNumber(new Date(by, bm - 1, bd)) - localDayNumber(new Date(ay, am - 1, ad)));
            expect(calendarDaysBetweenKeys(a, b)).toBe((dayNumberFromKey(b) as number) - (dayNumberFromKey(a) as number));
            expect(calendarDaysBetweenKeys(a, b)).toBe(28);
        }
    });

    it('is NaN for anything that is not a real calendar date, so comparisons are false', () => {
        for (const bad of ['', 'x', '2026-02-30', '2026-13-01']) {
            expect(calendarDaysBetweenKeys(bad, '2026-10-05')).toBeNaN();
            expect(calendarDaysBetweenKeys('2026-10-05', bad)).toBeNaN();
        }
        expect(calendarDaysBetweenKeys('2026-10-05', '2026-02-30') > 0).toBe(false);
    });

    it('is what daysBetweenIso (the plan maths) returns', () => {
        expect(daysBetweenIso('2026-10-05', '2026-11-02')).toBe(28);
        expect(daysBetweenIso('2026-11-02', '2026-10-05')).toBe(-28);
        expect(daysBetweenIso('2026-10-05', 'nope')).toBeNaN();
    });
});
