jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import {
    isIrregularFrequency,
    hasIncomeEstimate,
    shouldUseStretchMode,
} from '../utils/paydayLogic';

describe('isIrregularFrequency', () => {
    it('matches irregular and ondemand (case-insensitive)', () => {
        expect(isIrregularFrequency('irregular')).toBe(true);
        expect(isIrregularFrequency('IRREGULAR')).toBe(true);
        expect(isIrregularFrequency('ondemand')).toBe(true);
        expect(isIrregularFrequency('On-demand')).toBe(true);
        expect(isIrregularFrequency('on_demand')).toBe(true);
    });

    it('returns false for monthly / weekly / biweekly / null / undefined / empty', () => {
        expect(isIrregularFrequency('monthly')).toBe(false);
        expect(isIrregularFrequency('weekly')).toBe(false);
        expect(isIrregularFrequency('biweekly')).toBe(false);
        expect(isIrregularFrequency(null)).toBe(false);
        expect(isIrregularFrequency(undefined)).toBe(false);
        expect(isIrregularFrequency('')).toBe(false);
    });
});

describe('hasIncomeEstimate', () => {
    it('returns true only when monthly_income > 0', () => {
        expect(hasIncomeEstimate({ monthly_income: 1200 })).toBe(true);
        expect(hasIncomeEstimate({ monthly_income: 0.01 })).toBe(true);
    });

    it('returns false for 0, null, undefined, missing', () => {
        expect(hasIncomeEstimate({ monthly_income: 0 })).toBe(false);
        expect(hasIncomeEstimate({ monthly_income: null })).toBe(false);
        expect(hasIncomeEstimate({ monthly_income: undefined })).toBe(false);
        expect(hasIncomeEstimate({})).toBe(false);
    });
});

describe('shouldUseStretchMode', () => {
    it('returns true only when irregular AND no estimate', () => {
        expect(shouldUseStretchMode({ pay_frequency: 'irregular', monthly_income: 0 })).toBe(true);
        expect(shouldUseStretchMode({ pay_frequency: 'ondemand', monthly_income: null })).toBe(true);
    });

    it('returns false for irregular with estimate', () => {
        expect(shouldUseStretchMode({ pay_frequency: 'irregular', monthly_income: 1200 })).toBe(false);
    });

    it('returns false for monthly users regardless of estimate', () => {
        expect(shouldUseStretchMode({ pay_frequency: 'monthly', monthly_income: 0 })).toBe(false);
        expect(shouldUseStretchMode({ pay_frequency: 'monthly', monthly_income: 1200 })).toBe(false);
    });
});
