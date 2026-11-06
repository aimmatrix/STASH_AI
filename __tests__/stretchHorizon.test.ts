jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import {
    daysForStretchUnit,
    inferStretchHorizonUnit,
    parseStretchHorizonInput,
    stretchHorizonDisplay,
    stretchNextPaydayForSave,
} from '../lib/stretchHorizon';

describe('stretchHorizon', () => {
    it('shows an empty field when the stored value is 0', () => {
        expect(stretchHorizonDisplay(0, 'days')).toBe('');
        expect(stretchHorizonDisplay(0, 'weeks')).toBe('');
    });

    it('shows days as-is and weeks as a rounded week count', () => {
        expect(stretchHorizonDisplay(30, 'days')).toBe('30');
        expect(stretchHorizonDisplay(30, 'weeks')).toBe('4');
        expect(stretchHorizonDisplay(28, 'weeks')).toBe('4');
        expect(stretchHorizonDisplay(7, 'weeks')).toBe('1');
    });

    it('parses day and week input into stored days', () => {
        expect(parseStretchHorizonInput('', 'days')).toBe(0);
        expect(parseStretchHorizonInput('30', 'days')).toBe(30);
        expect(parseStretchHorizonInput('4', 'weeks')).toBe(28);
        expect(parseStretchHorizonInput('53', 'weeks')).toBeNull();
        expect(parseStretchHorizonInput('366', 'days')).toBeNull();
    });

    it('snaps to whole weeks when switching unit without changing days back', () => {
        expect(daysForStretchUnit(30, 'weeks')).toBe(28);
        expect(daysForStretchUnit(28, 'days')).toBe(28);
        expect(daysForStretchUnit(0, 'weeks')).toBe(0);
    });

    it('infers weeks when the stored horizon is an exact week multiple', () => {
        expect(inferStretchHorizonUnit(30)).toBe('days');
        expect(inferStretchHorizonUnit(28)).toBe('weeks');
        expect(inferStretchHorizonUnit(0)).toBe('days');
    });
});

describe('stretchNextPaydayForSave', () => {
    const now = new Date(2026, 10, 5, 12);
    const base = { hasIncomeEstimate: false, wasIrregular: true, horizonDays: 14, loadedHorizonDays: 14, now };

    it('keeps the saved date when a stretch user saves without changing the length', () => {
        expect(stretchNextPaydayForSave(base)).toBeUndefined();
    });

    it('turns a changed length into a fixed date from today', () => {
        expect(stretchNextPaydayForSave({ ...base, horizonDays: 21 })).toBe('2026-11-26');
    });

    it('clears the date for an income estimate, which has no stretch to count down', () => {
        expect(stretchNextPaydayForSave({ ...base, hasIncomeEstimate: true, horizonDays: 21 })).toBeNull();
    });

    it('does not carry a real payday into a stretch when moving from a pay cycle', () => {
        expect(stretchNextPaydayForSave({ ...base, wasIrregular: false })).toBeNull();
    });
});
