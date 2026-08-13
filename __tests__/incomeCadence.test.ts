jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { amountPerPeriod, formatIncomeCadenceLine } from '../lib/incomeCadence';

describe('amountPerPeriod', () => {
    it('prefers the raw amount the user typed', () => {
        expect(amountPerPeriod({
            incomeAmount: 50,
            monthlyIncome: 216.65,
            payFrequency: 'weekly',
        })).toBe(50);
    });

    it('derives a weekly figure from a normalised monthly when raw is missing', () => {
        expect(amountPerPeriod({
            incomeAmount: 0,
            monthlyIncome: 433.3,
            payFrequency: 'weekly',
        })).toBeCloseTo(100, 5);
    });
});

describe('formatIncomeCadenceLine', () => {
    it('shows weekly pocket money as amount + weekday', () => {
        expect(formatIncomeCadenceLine({
            incomeAmount: 50,
            monthlyIncome: 216.65,
            payFrequency: 'weekly',
            nextPayday: '2026-08-14', // Friday
            currencyCode: 'GBP',
        })).toBe('£50.00 every Friday');
    });

    it('shows every-other-week without an amount as Usually {weekday}s', () => {
        expect(formatIncomeCadenceLine({
            incomeAmount: 0,
            monthlyIncome: 0,
            payFrequency: 'bi_weekly',
            nextPayday: '2026-08-14',
            currencyCode: 'GBP',
        })).toBe('Usually Fridays');
    });

    it('shows monthly salary as amount on the ordinal', () => {
        expect(formatIncomeCadenceLine({
            incomeAmount: 2000,
            monthlyIncome: 2000,
            payFrequency: 'monthly',
            payDay: 25,
            currencyCode: 'GBP',
        })).toBe('£2,000.00 on the 25th');
    });

    it('shows an irregular estimate with a log hint', () => {
        expect(formatIncomeCadenceLine({
            incomeAmount: 0,
            monthlyIncome: 1200,
            payFrequency: 'irregular',
            currencyCode: 'GBP',
        })).toBe('about £1,200.00/month · log when it lands');
    });

    it('returns null when irregular and there is no estimate', () => {
        expect(formatIncomeCadenceLine({
            incomeAmount: 0,
            monthlyIncome: 0,
            payFrequency: 'irregular',
            currencyCode: 'GBP',
        })).toBeNull();
    });
});
