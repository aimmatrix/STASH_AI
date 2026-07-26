jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import {
    calculateNextPayday,
    getNormalizedMonthly,
    nextDateForWeekday,
    parseLocalDate,
    toAppPayFrequency,
    toDbPayFrequency,
    toDateString,
} from '../utils/paydayLogic';

describe('paydayLogic', () => {
    it('normalizes app labels and values to database pay frequencies', () => {
        expect(toDbPayFrequency('Bi-Weekly')).toBe('bi_weekly');
        expect(toDbPayFrequency('biweekly')).toBe('bi_weekly');
        expect(toDbPayFrequency('On-demand')).toBe('irregular');
        expect(toDbPayFrequency('ondemand')).toBe('irregular');
        expect(toDbPayFrequency('Monthly')).toBe('monthly');
    });

    it('normalizes database pay frequencies back to app values', () => {
        expect(toAppPayFrequency('bi_weekly')).toBe('biweekly');
        expect(toAppPayFrequency('biweekly')).toBe('biweekly');
        expect(toAppPayFrequency('irregular')).toBe('ondemand');
        expect(toAppPayFrequency('ondemand')).toBe('ondemand');
        expect(toAppPayFrequency('weekly')).toBe('weekly');
    });

    it('keeps biweekly monthly income calculation correct after DB normalization', () => {
        const appFrequency = toAppPayFrequency('bi_weekly');

        expect(getNormalizedMonthly(1000, appFrequency)).toBeCloseTo(2166);
    });
});

describe('calculateNextPayday', () => {
    afterEach(() => {
        jest.useRealTimers();
    });

    const setToday = (iso: string) => {
        jest.useFakeTimers();
        // Noon local time — payday must still count as "today" after midnight.
        jest.setSystemTime(new Date(`${iso}T12:00:00`));
    };

    it('returns today when today is payday (not next month)', () => {
        setToday('2026-06-25');
        const next = calculateNextPayday(25, false, []);
        expect(toDateString(next)).toBe('2026-06-25');
    });

    it('returns this month when payday is still ahead', () => {
        setToday('2026-06-12');
        expect(toDateString(calculateNextPayday(25, false, []))).toBe('2026-06-25');
    });

    it('rolls to next month when payday has passed', () => {
        setToday('2026-06-26');
        expect(toDateString(calculateNextPayday(25, false, []))).toBe('2026-07-25');
    });

    it('clamps to the last day of short months', () => {
        setToday('2026-02-10');
        expect(toDateString(calculateNextPayday(31, false, []))).toBe('2026-02-28');
    });

    it('keeps the working-day-adjusted payday even when the intended day has passed', () => {
        // 2026-07-25 is a Saturday → adjusted payday is Monday 2026-07-27.
        // On Sunday the 26th the next payday is still the 27th, not August.
        setToday('2026-07-26');
        expect(toDateString(calculateNextPayday(25, true, []))).toBe('2026-07-27');
    });

    it('moves weekend paydays to the next working day when enabled', () => {
        setToday('2026-07-01');
        expect(toDateString(calculateNextPayday(25, true, []))).toBe('2026-07-27');
        expect(toDateString(calculateNextPayday(25, false, []))).toBe('2026-07-25');
    });
});

describe('parseLocalDate', () => {
    it('keeps date-only strings on their calendar day regardless of timezone', () => {
        const d = parseLocalDate('2026-06-15');
        expect(d.getFullYear()).toBe(2026);
        expect(d.getMonth()).toBe(5);
        expect(d.getDate()).toBe(15);
        expect(d.getHours()).toBe(0);
    });

    it('falls back to native parsing for full timestamps', () => {
        const iso = '2026-06-15T14:30:00.000Z';
        expect(parseLocalDate(iso).getTime()).toBe(new Date(iso).getTime());
    });
});

describe('nextDateForWeekday', () => {
    // 2026-06-15 is a Monday.
    const monday = new Date(2026, 5, 15);

    it('finds the next occurrence later in the same week', () => {
        // Friday = 5
        expect(toDateString(nextDateForWeekday(5, monday))).toBe('2026-06-19');
    });

    it('wraps into next week when the weekday has already passed', () => {
        // Sunday = 0, the day before this Monday
        expect(toDateString(nextDateForWeekday(0, monday))).toBe('2026-06-21');
    });

    it('keeps TODAY when the weekdays match — a payday you are standing on must not roll forward', () => {
        expect(toDateString(nextDateForWeekday(1, monday))).toBe('2026-06-15');
    });

    it('returns local midnight, so it round-trips through toDateString', () => {
        const d = nextDateForWeekday(3, new Date(2026, 5, 15, 23, 45));
        expect(d.getHours()).toBe(0);
        expect(d.getMinutes()).toBe(0);
        expect(toDateString(d)).toBe('2026-06-17');
    });
});
