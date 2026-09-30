/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Europe/London"}
 */

/**
 * Regression suite for the 2026-09-29 payday stress-test findings that live in
 * utils/payCycle.ts / utils/paydayLogic.ts (crediting flow lives in
 * paydayCreditFlow.test.ts, client/server parity in payCycleServerParity.test.ts).
 */

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import fs from 'fs';
import path from 'path';

import { SUPPLEMENTAL_TRANSLATIONS } from '../constants/i18n/supplementalStrings';
import { calendarDaysBetween } from '../utils/calendarDays';
import { calculateNextPayday, getActualPaydayForMonth } from '../utils/paydayLogic';
import {
    anchorPaidDate,
    getPayCycle,
    nominalMonthOf,
    resolveNextPaydayForSave,
} from '../utils/payCycle';

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);
const iso = (x: Date) =>
    `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
const noon = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate(), 12);

describe('P0-1: nominalMonthOf on a holiday-shifted stored date', () => {
    it('Thu 31 Dec 2026 (pay_day 1, wdo) is JANUARY\'s payday, not December\'s', () => {
        expect(nominalMonthOf(d(2026, 12, 31), 1, true)).toEqual({ year: 2027, month: 0 });
    });

    it('getPayCycle on 20 Dec with the stored 31 Dec is a ~31-day cycle, not 62', () => {
        const c = getPayCycle({ pay_day: 1, working_days_only: true, next_payday: '2026-12-31' }, noon(d(2026, 12, 20)));
        expect(iso(c.nextPayday)).toBe('2026-12-31');
        expect(iso(c.cycleStart)).toBe('2026-12-01');
        expect(calendarDaysBetween(c.cycleStart, c.nextPayday)).toBe(30);
    });

    it('May 2027 bank holidays: Fri 30 Apr for pay_day 3 and Fri 28 May for pay_day 31 resolve to May', () => {
        expect(nominalMonthOf(d(2027, 4, 30), 3, true)).toEqual({ year: 2027, month: 4 });
        expect(nominalMonthOf(d(2027, 5, 28), 31, true)).toEqual({ year: 2027, month: 4 });
    });

    it('keeps the tested behaviours: exact forms first, legacy Monday, and a genuinely disagreeing date', () => {
        // legacy Monday: Mon 2 Nov, pay_day 31 is OCTOBER's
        expect(nominalMonthOf(d(2026, 11, 2), 31, true)).toEqual({ year: 2026, month: 9 });
        // shifted Friday: Fri 30 Oct, pay_day 1 is NOVEMBER's
        expect(nominalMonthOf(d(2026, 10, 30), 1, true)).toEqual({ year: 2026, month: 10 });
        // 15 Jun for pay_day 25 is 10 days from any intended day: its own month
        expect(nominalMonthOf(d(2026, 6, 15), 25, true)).toEqual({ year: 2026, month: 5 });
        expect(nominalMonthOf(d(2026, 6, 15), 25, false)).toEqual({ year: 2026, month: 5 });
    });

    it('anchorPaidDate keeps an earlier holiday-shifted date, and moves a legacy Monday to its Friday', () => {
        expect(iso(anchorPaidDate(d(2026, 12, 31), 1, true))).toBe('2026-12-31');
        expect(iso(anchorPaidDate(d(2026, 11, 2), 31, true))).toBe('2026-10-30');
        expect(iso(anchorPaidDate(d(2026, 11, 2), 31, false))).toBe('2026-11-02');
    });

    it('the income screen no longer stores a holiday-shifted date: 10 Dec 2026 saves Fri 1 Jan, not Thu 31 Dec', () => {
        expect(iso(resolveNextPaydayForSave({ payDay: 1, workingDaysOnly: true, today: d(2026, 12, 10) }))).toBe('2027-01-01');
    });
});

describe('B1/B3: a future next_payday that disagrees with pay_day, or is later than the next payday pay_day derives', () => {
    const cycleOn = (profile: Record<string, unknown>, day: Date) => getPayCycle(profile as never, noon(day));

    it('pay_day 31, next_payday 2027-03-23, 24 Feb 2027: cycle is 31 Jan -> 28 Feb and does not drift day to day', () => {
        const profile = { pay_day: 31, next_payday: '2027-03-23', working_days_only: false };
        const starts = [d(2027, 2, 24), d(2027, 2, 25), d(2027, 2, 26), d(2027, 2, 27)].map((day) => cycleOn(profile, day));
        for (const c of starts) {
            expect(iso(c.cycleStart)).toBe('2027-01-31');
            expect(iso(c.nextPayday)).toBe('2027-02-28');
        }
    });

    it('pay_day 1, next_payday 2026-07-21, 10 Jul: 1 Jul -> 1 Aug (31 days), not the 50-day 1 Jun -> 21 Jul', () => {
        const c = cycleOn({ pay_day: 1, next_payday: '2026-07-21', working_days_only: false }, d(2026, 7, 10));
        expect(iso(c.cycleStart)).toBe('2026-07-01');
        expect(iso(c.nextPayday)).toBe('2026-08-01');
    });

    it('B3: pay_day 1, next_payday 2027-05-01 skips no payday: 26 and 27 Mar both end on 1 Apr', () => {
        for (const day of [d(2027, 3, 26), d(2027, 3, 27), d(2027, 3, 31)]) {
            const c = cycleOn({ pay_day: 1, next_payday: '2027-05-01', working_days_only: false }, day);
            expect(iso(c.nextPayday)).toBe('2027-04-01');
            expect(iso(c.cycleStart)).toBe('2027-03-01');
        }
    });

    it('a matching anchor still wins (the very next payday, weekend-shifted)', () => {
        const c = cycleOn({ pay_day: 1, next_payday: '2026-10-30', working_days_only: true }, d(2026, 10, 20));
        expect(iso(c.nextPayday)).toBe('2026-10-30');
        expect(iso(c.cycleStart)).toBe('2026-10-01');
    });

    it('property: with pay_day set the monthly cycle is <= 31 days, never clamped to today, and stable while the payday is unchanged', () => {
        const anchorOffsets = [-40, -20, -3, 0, 3, 8, 20, 30, 40];
        let checked = 0;
        for (let payDay = 1; payDay <= 31; payDay++) {
            for (const wdo of [true, false]) {
                for (const off of anchorOffsets) {
                    const base = d(2027, 2, 24);
                    const anchor = new Date(base.getFullYear(), base.getMonth(), base.getDate() + off);
                    // Out of scope for this property: a weekend anchor under wdo (a
                    // stored date is always a paid day), and an anchor 1-4 days BEFORE
                    // an intended day — indistinguishable from a holiday-shifted
                    // payday, which the processor credits as that month's (see P0-1).
                    if (wdo && (anchor.getDay() === 0 || anchor.getDay() === 6)) continue;
                    const nearIntended = [-1, 0, 1].some((m) => {
                        const k = new Date(anchor.getFullYear(), anchor.getMonth() + m, 1);
                        const intended = new Date(k.getFullYear(), k.getMonth(), Math.min(payDay, new Date(k.getFullYear(), k.getMonth() + 1, 0).getDate()));
                        const gap = calendarDaysBetween(anchor, intended);
                        return gap >= 1 && gap <= 4;
                    });
                    if (nearIntended) continue;
                    const profile = { pay_day: payDay, next_payday: iso(anchor), working_days_only: wdo };
                    let prev: ReturnType<typeof getPayCycle> | null = null;
                    for (let t = 0; t < 70; t++) {
                        const today = new Date(2027, 1, 24 + t);
                        // Only while the anchor is still in the FUTURE: a lapsed
                        // disagreeing anchor is a real past payday that legitimately
                        // starts the cycle (covered by payCycle.test.ts).
                        if (anchor.getTime() <= today.getTime()) break;
                        const c = getPayCycle(profile, noon(today));
                        checked++;
                        const len = calendarDaysBetween(c.cycleStart, c.nextPayday);
                        expect(len).toBeGreaterThanOrEqual(26);
                        expect(len).toBeLessThanOrEqual(35);
                        expect(c.cycleStart.getTime()).toBeLessThanOrEqual(today.getTime());
                        if (prev && prev.nextPayday.getTime() === c.nextPayday.getTime()) {
                            expect(iso(c.cycleStart)).toBe(iso(prev.cycleStart));
                        }
                        prev = c;
                    }
                }
            }
        }
        expect(checked).toBeGreaterThan(2000);
    });
});

describe('B2: pay_day null / empty is "not configured", not the 1st', () => {
    it.each([[null], [''], [undefined], ['  ']])('pay_day %p falls back to next_payday\'s day', (payDay) => {
        const c = getPayCycle({ pay_day: payDay as never, next_payday: '2026-10-20', working_days_only: false }, noon(d(2026, 10, 5)));
        expect(iso(c.nextPayday)).toBe('2026-10-20');
        expect(iso(c.cycleStart)).toBe('2026-09-20');
    });

    it('no pay_day and no next_payday still defaults to the 25th', () => {
        expect(iso(getPayCycle({ pay_day: null }, noon(d(2026, 10, 5))).nextPayday)).toBe('2026-10-25');
    });
});

describe('B4: a legacy forward-Monday anchor turns the cycle over on the new Friday', () => {
    const profile = { pay_day: 31, working_days_only: true, next_payday: '2026-11-02' };
    it('cycle is 30 Sep -> 30 Oct until Fri 30 Oct, then 30 Oct -> 30 Nov (stays there on 2 Nov)', () => {
        const before = getPayCycle(profile, noon(d(2026, 10, 29)));
        expect([iso(before.cycleStart), iso(before.nextPayday)]).toEqual(['2026-09-30', '2026-10-30']);
        for (const day of [d(2026, 10, 30), d(2026, 11, 1), d(2026, 11, 2), d(2026, 11, 3)]) {
            const c = getPayCycle(profile, noon(day));
            expect([iso(c.cycleStart), iso(c.nextPayday)]).toEqual(['2026-10-30', '2026-11-30']);
        }
    });
});

describe('B7: a corrupt anchor never hangs the roll loops', () => {
    it.each([['weekly'], ['bi_weekly']])('%s with an Invalid Date, garbage text and a year-9999 anchor all return', (pay_frequency) => {
        const bad: unknown[] = [new Date(NaN), 'garbage', '9999-12-31', '0001-01-01', 'Invalid Date'];
        for (const next_payday of bad) {
            const started = Date.now();
            const c = getPayCycle({ pay_frequency, next_payday: next_payday as never, working_days_only: true }, noon(d(2026, 10, 5)));
            expect(Date.now() - started).toBeLessThan(2000);
            expect(Number.isNaN(c.nextPayday.getTime())).toBe(false);
            expect(Number.isNaN(c.cycleStart.getTime())).toBe(false);
        }
    });
});

/** Source with comments stripped, so guards look at code, not at explanations. */
function codeOf(file: string): string {
    return fs
        .readFileSync(path.join(__dirname, '..', file), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('P2: calendar cycle length uses the nominal month (getPayCycle), not next.getMonth() - 1', () => {
    /** The removed formula from app/(tabs)/calendar.tsx. */
    function oldCalendarCycle(payDay: number, wdo: boolean, today: Date): number {
        const next = calculateNextPayday(payDay, wdo, [], today);
        const prevMonthIndex = next.getMonth() - 1;
        const prev = getActualPaydayForMonth(
            payDay,
            next.getFullYear() + (prevMonthIndex < 0 ? -1 : 0),
            (prevMonthIndex + 12) % 12,
            wdo,
        );
        return Math.max(1, Math.round((next.getTime() - prev.getTime()) / 86_400_000));
    }

    it('reproduces the 59-day bug: pay_day 1 wdo, payday shifted into the previous month', () => {
        // 1 Nov 2026 is Sunday -> paid Fri 30 Oct. next = 30 Oct, next.getMonth()-1 = September.
        const today = d(2026, 10, 20);
        expect(oldCalendarCycle(1, true, today)).toBe(59);
        const c = getPayCycle({ pay_day: 1, working_days_only: true }, noon(today));
        expect(iso(c.nextPayday)).toBe('2026-10-30');
        expect(calendarDaysBetween(c.cycleStart, c.nextPayday)).toBe(29); // 1 Oct -> 30 Oct
    });

    it('pay_day 1 and 2 with wdo: every cycle across two years is 26-33 days', () => {
        for (const payDay of [1, 2, 3, 30, 31]) {
            for (let t = 0; t < 730; t += 2) {
                const today = new Date(2026, 5, 1 + t);
                const c = getPayCycle({ pay_day: payDay, working_days_only: true }, noon(today));
                const len = calendarDaysBetween(c.cycleStart, c.nextPayday);
                expect(len).toBeGreaterThanOrEqual(26);
                expect(len).toBeLessThanOrEqual(33);
            }
        }
    });

    it('the calendar screen derives its cycle from getPayCycle and never touches device holidays', () => {
        const src = codeOf('app/(tabs)/calendar.tsx');
        expect(src).toContain("getPayCycle({");
        expect(src).not.toMatch(/next\.getMonth\(\)\s*-\s*1/);
        expect(src).not.toContain('calculateNextPayday');
        expect(src).not.toContain('getHolidayDates');
        expect(src).not.toMatch(/holidays/);
    });
});

describe('device-calendar holidays never reach a stored or cycle date', () => {
    it.each(['app/profile/income.tsx', 'app/(tabs)/profile.tsx', 'app/(tabs)/calendar.tsx'])('%s does not load or pass holidays', (file) => {
        const src = codeOf(file);
        expect(src).not.toContain('getHolidayDates');
        expect(src).not.toMatch(/holidays/i);
    });
});

describe('copy: the weekend rule is backward-only and weekends-only', () => {
    const LANGS = ['ar', 'de', 'es', 'fr', 'it', 'nl', 'tr'] as const;
    const SOURCE = 'If payday lands on a weekend, we count it on the Friday before';
    const BANNER = '. Weekend paydays count on the Friday before.';

    it('the income screen hint says exactly what the app does', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'app', 'profile', 'income.tsx'), 'utf8');
        expect(src).toContain(SOURCE);
        expect(src).not.toContain('weekend or holiday');
    });

    it('the calendar banner no longer claims holidays', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'app', '(tabs)', 'calendar.tsx'), 'utf8');
        expect(src).toContain(BANNER);
        expect(src).not.toContain('& holidays');
    });

    it.each(LANGS)('%s has both strings translated (not the English source)', (lang) => {
        const table = SUPPLEMENTAL_TRANSLATIONS[lang] ?? {};
        for (const key of [SOURCE, BANNER]) {
            expect(typeof table[key]).toBe('string');
            expect(table[key]).not.toBe(key);
            expect(table[key].length).toBeGreaterThan(8);
        }
    });
});
