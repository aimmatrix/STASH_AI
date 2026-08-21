import {
    calculateConfirmedHourlyPay,
    estimateHourlyMonthlyIncome,
    estimateHourlyPaycheck,
    hoursPromptDate,
    isHourlyPayType,
} from '../lib/hourlyPay';

describe('hourly pay calculations', () => {
    it('uses average weekly hours only for estimates', () => {
        expect(estimateHourlyMonthlyIncome(15, 20)).toBeCloseTo(1299.9, 2);
        expect(estimateHourlyPaycheck(15, 20, 'weekly')).toBe(300);
        expect(estimateHourlyPaycheck(15, 20, 'biweekly')).toBe(600);
    });

    it('uses the confirmed hours for the real paycheck', () => {
        expect(calculateConfirmedHourlyPay(15, 8)).toBe(120);
        expect(calculateConfirmedHourlyPay(15, 20)).toBe(300);
    });

    it('never creates negative or invalid pay', () => {
        expect(calculateConfirmedHourlyPay(15, -2)).toBe(0);
        expect(calculateConfirmedHourlyPay(Number.NaN, 10)).toBe(0);
        expect(estimateHourlyMonthlyIncome(-10, 20)).toBe(0);
    });

    it('calculates a local reminder day before payday', () => {
        const prompt = hoursPromptDate(new Date(2026, 7, 23), 1);
        expect(prompt).toEqual(new Date(2026, 7, 22));
    });

    it('recognises only the explicit hourly pay type', () => {
        expect(isHourlyPayType('hourly')).toBe(true);
        expect(isHourlyPayType(' Hourly ')).toBe(true);
        expect(isHourlyPayType('fixed')).toBe(false);
        expect(isHourlyPayType(null)).toBe(false);
    });
});
