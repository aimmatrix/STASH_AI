/**
 * __tests__/calendarMarks.test.ts
 *
 * Coverage for lib/calendarMarks.ts — the month-grid layout and day-marker
 * logic behind the redesigned payday calendar.
 *
 * This logic replaced react-native-calendars, which previously owned the month
 * arithmetic. Everything the library used to guarantee (whole weeks, correct
 * padding, leap years) is now ours to get right, so it is pinned here.
 *
 * The July 2026 expectations are taken from the design mock itself
 * ("Stash AI Screens.dc.html"), which lays out 28/29/30 muted, then 1–31, then
 * a muted 1 — 35 cells.
 */

// calendarMarks reaches paydayLogic for date parsing, which imports
// expo-calendar and blows up loading expo-modules-core under jest.
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import {
    buildMonthCells,
    describeDay,
    MAX_DOTS,
    selectDots,
    type MarkKind,
} from '../lib/calendarMarks';
import { toDateString } from '../utils/paydayLogic';

describe('buildMonthCells', () => {
    it('lays out July 2026 exactly as the design mock does', () => {
        const cells = buildMonthCells(new Date(2026, 6, 1));

        expect(cells).toHaveLength(35);

        // Three trailing days of June, dimmed.
        expect(cells.slice(0, 3).map((c) => toDateString(c.date))).toEqual([
            '2026-06-28',
            '2026-06-29',
            '2026-06-30',
        ]);
        expect(cells.slice(0, 3).every((c) => c.outside)).toBe(true);

        // July 1st through 31st, all in-month.
        expect(toDateString(cells[3].date)).toBe('2026-07-01');
        expect(toDateString(cells[33].date)).toBe('2026-07-31');
        expect(cells.slice(3, 34).every((c) => !c.outside)).toBe(true);

        // A single dimmed day of August closes the final week.
        expect(toDateString(cells[34].date)).toBe('2026-08-01');
        expect(cells[34].outside).toBe(true);
    });

    it('adds no padding when a month starts on Sunday and fills whole weeks', () => {
        // February 2026 starts on a Sunday and has 28 days — exactly four weeks.
        const cells = buildMonthCells(new Date(2026, 1, 1));

        expect(cells).toHaveLength(28);
        expect(cells.some((c) => c.outside)).toBe(false);
        expect(toDateString(cells[0].date)).toBe('2026-02-01');
        expect(toDateString(cells[27].date)).toBe('2026-02-28');
    });

    it('includes the 29th in a leap February', () => {
        const cells = buildMonthCells(new Date(2024, 1, 1));
        const inMonth = cells.filter((c) => !c.outside);

        expect(inMonth).toHaveLength(29);
        expect(toDateString(inMonth[28].date)).toBe('2024-02-29');
    });

    it('returns whole Sunday-first weeks for every month across four years', () => {
        for (let i = 0; i < 48; i++) {
            const month = new Date(2024, i, 1);
            const cells = buildMonthCells(month);

            expect(cells.length % 7).toBe(0);
            expect(cells[0].date.getDay()).toBe(0);
            expect(cells[cells.length - 1].date.getDay()).toBe(6);

            // Every in-month day appears exactly once, in order.
            const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
            const inMonth = cells.filter((c) => !c.outside);
            expect(inMonth).toHaveLength(daysInMonth);
            expect(inMonth.map((c) => c.date.getDate())).toEqual(
                Array.from({ length: daysInMonth }, (_, n) => n + 1),
            );
        }
    });

    it('accepts any date within the month, not just the 1st', () => {
        const fromFirst = buildMonthCells(new Date(2026, 6, 1)).map((c) => toDateString(c.date));
        const fromMiddle = buildMonthCells(new Date(2026, 6, 20)).map((c) => toDateString(c.date));

        expect(fromMiddle).toEqual(fromFirst);
    });
});

describe('selectDots', () => {
    it('returns nothing for a day with no marks', () => {
        expect(selectDots(undefined)).toEqual([]);
        expect(selectDots([])).toEqual([]);
    });

    it('never draws a dot for today or default', () => {
        // Today is drawn as a ring around the number, not a dot.
        expect(selectDots(['today'])).toEqual([]);
        expect(selectDots(['default'])).toEqual([]);
        expect(selectDots(['today', 'payday'])).toEqual(['payday']);
    });

    it('orders dots by priority rather than by input order', () => {
        expect(selectDots(['subscription', 'payday'])).toEqual(['payday', 'subscription']);
        expect(selectDots(['intended', 'goal'])).toEqual(['goal', 'intended']);
    });

    it('caps a crowded day and drops the lowest-priority mark', () => {
        const crowded: MarkKind[] = ['intended', 'subscription', 'goal', 'payday'];

        const dots = selectDots(crowded);

        expect(dots).toHaveLength(MAX_DOTS);
        expect(dots).toEqual(['payday', 'goal', 'subscription']);
        expect(dots).not.toContain('intended');
    });

    it('collapses duplicates so a day billed twice shows one dot', () => {
        expect(selectDots(['subscription', 'subscription', 'subscription'])).toEqual(['subscription']);
    });
});

describe('describeDay', () => {
    /**
     * The weekday/day/month wording is the platform's to decide and varies with
     * the bundled ICU data, so derive the prefix the same way rather than
     * pinning a punctuation style. What's asserted below is our part: which
     * events get named, how they're worded, and how they're joined.
     */
    const prefix = (dateStr: string) =>
        new Date(
            Number(dateStr.slice(0, 4)),
            Number(dateStr.slice(5, 7)) - 1,
            Number(dateStr.slice(8, 10)),
        ).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

    it('reads out just the date when nothing happens', () => {
        expect(describeDay('2026-07-20', [])).toBe(prefix('2026-07-20'));
    });

    it('names every kind of event on the day', () => {
        expect(describeDay('2026-07-25', ['payday'])).toBe(`${prefix('2026-07-25')}, payday`);
        expect(describeDay('2026-07-22', ['subscription'])).toBe(
            `${prefix('2026-07-22')}, subscription billing`,
        );
        expect(describeDay('2026-07-24', ['intended'])).toBe(
            `${prefix('2026-07-24')}, intended payday`,
        );
        expect(describeDay('2026-07-30', ['goal'])).toBe(`${prefix('2026-07-30')}, goal deadline`);
        expect(describeDay('2026-07-20', ['today'])).toBe(`${prefix('2026-07-20')}, today`);
    });

    it('joins several events into one label', () => {
        expect(describeDay('2026-07-20', ['subscription', 'goal', 'today'])).toBe(
            `${prefix('2026-07-20')}, subscription billing, goal deadline, today`,
        );
    });

    it('ignores the default placeholder and deduplicates', () => {
        expect(describeDay('2026-07-20', ['default'])).toBe(prefix('2026-07-20'));
        expect(describeDay('2026-07-20', ['payday', 'payday'])).toBe(
            `${prefix('2026-07-20')}, payday`,
        );
    });

    it('names the date itself correctly', () => {
        // Guards the parse: '2026-07-20' must not drift a day via UTC parsing.
        expect(describeDay('2026-07-20', [])).toContain('20');
        expect(describeDay('2026-07-20', [])).toContain('July');
        expect(describeDay('2026-07-20', [])).toContain('Monday');
    });
});
