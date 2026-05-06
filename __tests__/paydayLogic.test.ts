jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { getNormalizedMonthly, toAppPayFrequency, toDbPayFrequency } from '../utils/paydayLogic';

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
