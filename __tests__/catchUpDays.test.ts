/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Europe/London"}
 *
 * Check-in days: the captured LOCAL calendar day, Monday–Sunday weeks, DST and
 * travel. The process zone is pinned to Europe/London (the UK autumn clock change
 * makes 25 Oct 2026 a 25-hour day); explicit zones prove the day follows the zone
 * it was captured in, not the zone the phone is in later.
 */
import {
    addDaysToKey,
    deviceLocalDayKey,
    isDayKey,
    localDayKey,
    msUntilNextLocalMidnight,
    weekDayKeys,
    weekStartKey,
} from '../lib/catchUp/days';

declare const __TEST_TZ__: string;

describe('test zone', () => {
    it('really is Europe/London, with different offsets in summer and winter', () => {
        expect(__TEST_TZ__).toBe('Europe/London');
        expect(new Date(2026, 6, 1).getTimezoneOffset()).not.toBe(new Date(2026, 0, 1).getTimezoneOffset());
    });
});

describe('localDayKey', () => {
    it('is the calendar day in the given zone', () => {
        const at = new Date('2026-11-04T23:30:00Z');
        expect(localDayKey(at, 'Europe/London')).toBe('2026-11-04');
        expect(localDayKey(at, 'Asia/Tokyo')).toBe('2026-11-05'); // already tomorrow there
        expect(localDayKey(at, 'America/Los_Angeles')).toBe('2026-11-04');
    });

    it('midnight: one minute either side of local midnight is two different days', () => {
        expect(localDayKey(new Date('2026-11-04T23:59:00Z'), 'Europe/London')).toBe('2026-11-04');
        expect(localDayKey(new Date('2026-11-05T00:00:00Z'), 'Europe/London')).toBe('2026-11-05');
        // BST (UTC+1) in summer: local midnight is 23:00 UTC the evening before.
        expect(localDayKey(new Date('2026-07-19T22:59:00Z'), 'Europe/London')).toBe('2026-07-19');
        expect(localDayKey(new Date('2026-07-19T23:00:00Z'), 'Europe/London')).toBe('2026-07-20');
    });

    it('DST autumn: the 25-hour day 2026-10-25 is ONE day, then the next day starts on time', () => {
        // Clocks go back at 02:00 BST (01:00 UTC): 00:30 BST and 01:30 GMT are both the 25th.
        expect(localDayKey(new Date('2026-10-24T23:30:00Z'), 'Europe/London')).toBe('2026-10-25');
        expect(localDayKey(new Date('2026-10-25T01:30:00Z'), 'Europe/London')).toBe('2026-10-25');
        expect(localDayKey(new Date('2026-10-25T23:59:00Z'), 'Europe/London')).toBe('2026-10-25');
        expect(localDayKey(new Date('2026-10-26T00:00:00Z'), 'Europe/London')).toBe('2026-10-26');
    });

    it('DST spring: the 23-hour day 2026-03-29 loses nothing and skips nothing', () => {
        expect(localDayKey(new Date('2026-03-29T00:30:00Z'), 'Europe/London')).toBe('2026-03-29');
        expect(localDayKey(new Date('2026-03-29T22:59:00Z'), 'Europe/London')).toBe('2026-03-29');
        expect(localDayKey(new Date('2026-03-29T23:00:00Z'), 'Europe/London')).toBe('2026-03-30');
    });

    it('travel: the SAME instant is a different day in different zones, and a stored key never moves', () => {
        const captured = new Date('2026-11-04T22:00:00Z');
        const london = localDayKey(captured, 'Europe/London');
        const auckland = localDayKey(captured, 'Pacific/Auckland');
        expect(london).toBe('2026-11-04');
        expect(auckland).toBe('2026-11-05');
        expect(london).not.toBe(auckland);
        // A stored key is only ever handled as a key: shifting it by days is pure calendar arithmetic.
        expect(addDaysToKey(london, 1)).toBe('2026-11-05');
    });

    it('omitting the zone uses the device zone; an unknown zone falls back to the device day', () => {
        const at = new Date('2026-07-19T23:30:00Z'); // 00:30 BST on the 20th, in the pinned zone
        expect(localDayKey(at)).toBe('2026-07-20');
        expect(deviceLocalDayKey(at)).toBe('2026-07-20');
        expect(localDayKey(at, 'Not/AZone')).toBe('2026-07-20');
    });
});

describe('weeks run Monday to Sunday over day keys', () => {
    it('Monday and Sunday are the ends of their own week', () => {
        expect(weekStartKey('2026-11-02')).toBe('2026-11-02'); // a Monday
        expect(weekStartKey('2026-11-08')).toBe('2026-11-02'); // the Sunday
        expect(weekStartKey('2026-11-09')).toBe('2026-11-09'); // next Monday
        expect(weekDayKeys('2026-11-04')).toEqual([
            '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08',
        ]);
    });

    it('a week that contains the autumn clock change is still seven distinct days', () => {
        const days = weekDayKeys('2026-10-25');
        expect(days).toHaveLength(7);
        expect(days[0]).toBe('2026-10-19');
        expect(days[6]).toBe('2026-10-25');
        expect(new Set(days).size).toBe(7);
        const next = weekDayKeys('2026-10-26');
        expect(next[0]).toBe('2026-10-26');
    });

    it('month and year boundaries', () => {
        expect(weekDayKeys('2026-12-31')[0]).toBe('2026-12-28');
        expect(weekDayKeys('2026-12-31')[6]).toBe('2027-01-03');
    });

    it('invalid keys give nothing, never a guess', () => {
        expect(weekStartKey('2026-02-30')).toBeNull();
        expect(weekDayKeys('nope')).toEqual([]);
        expect(isDayKey('2026-02-30')).toBe(false);
        expect(isDayKey('2026-11-04T10:00:00Z')).toBe(false);
        expect(isDayKey('2026-11-04')).toBe(true);
    });
});

describe('msUntilNextLocalMidnight', () => {
    it('is the real length of the rest of the day, 25-hour day included', () => {
        // 00:30 on the 25-hour day (BST) → next midnight is 24.5 hours away (25h day).
        const early = new Date('2026-10-24T23:30:00Z');
        const hours = msUntilNextLocalMidnight(early) / 3_600_000;
        expect(hours).toBeCloseTo(24.5, 5);
        // An ordinary evening.
        expect(msUntilNextLocalMidnight(new Date('2026-11-04T23:00:00Z')) / 3_600_000).toBeCloseTo(1, 5);
    });

    it('never returns less than one second', () => {
        expect(msUntilNextLocalMidnight(new Date('2026-11-04T23:59:59.999Z'))).toBeGreaterThanOrEqual(1000);
    });
});
