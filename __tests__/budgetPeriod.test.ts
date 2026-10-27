// __tests__/budgetPeriod.test.ts
import { WEEKS_PER_MONTH, weeklyFromMonthly, monthlyFromWeekly, getWeekWindow, budgetPace } from '../lib/budgetPeriod';

describe('weeklyFromMonthly', () => {
    it('splits a monthly limit into the weekly allowance', () => {
        expect(weeklyFromMonthly(400)).toBe(400 / WEEKS_PER_MONTH);
        expect(weeklyFromMonthly(0)).toBe(0);
        expect(weeklyFromMonthly(-50)).toBe(0);
        expect(weeklyFromMonthly(NaN)).toBe(0);
    });
});

describe('getWeekWindow (Monday default)', () => {
    it('anchors to Monday midnight for a mid-week day', () => {
        // Wed 2026-06-10
        const wed = new Date(2026, 5, 10, 15, 30);
        const w = getWeekWindow(wed, 1);
        expect(w.start.getDay()).toBe(1); // Monday
        expect(w.start.getDate()).toBe(8); // Mon 8 Jun
        expect(w.start.getHours()).toBe(0);
        expect(w.end.getDate()).toBe(15); // next Monday, exclusive
        expect(w.daysElapsed).toBe(3); // Mon, Tue, Wed
        expect(w.daysLeft).toBe(4);
        expect(w.dayFraction).toBeCloseTo(3 / 7);
    });

    it('treats Monday as day 1 of 7 (fresh week)', () => {
        const mon = new Date(2026, 5, 8, 9, 0);
        const w = getWeekWindow(mon, 1);
        expect(w.start.getDate()).toBe(8);
        expect(w.daysElapsed).toBe(1);
        expect(w.daysLeft).toBe(6);
    });

    it('treats Sunday as the last day of the week', () => {
        const sun = new Date(2026, 5, 14, 20, 0);
        const w = getWeekWindow(sun, 1);
        expect(w.start.getDate()).toBe(8); // still that Monday
        expect(w.daysElapsed).toBe(7);
        expect(w.daysLeft).toBe(0);
        expect(w.dayFraction).toBe(1);
    });

    it('supports a Sunday-start week when asked', () => {
        const wed = new Date(2026, 5, 10, 12, 0);
        const w = getWeekWindow(wed, 0);
        expect(w.start.getDay()).toBe(0); // Sunday
        expect(w.start.getDate()).toBe(7); // Sun 7 Jun
        expect(w.daysElapsed).toBe(4);
    });
});

describe('budgetPace', () => {
    it('flags over when spend exceeds the full limit', () => {
        expect(budgetPace(120, 100, 0.5)).toBe('over');
    });
    it('flags on-pace-trending-over when past the expected-by-today marker', () => {
        // Half the week elapsed, already spent 80% → ahead of pace
        expect(budgetPace(80, 100, 0.5)).toBe('on');
    });
    it('is under when comfortably below the pace marker', () => {
        expect(budgetPace(30, 100, 0.5)).toBe('under');
    });
    it('never flags a zero/absent limit', () => {
        expect(budgetPace(50, 0, 0.9)).toBe('under');
    });
});


test('52 weekly allowances use exactly twelve monthly budgets', () => {
    expect(weeklyFromMonthly(400) * 52).toBeCloseTo(4800, 8);
});

test('a weekly cap saves as a penny-rounded monthly limit that reads back as the same week', () => {
    expect(monthlyFromWeekly(25)).toBe(108.33);
    expect(weeklyFromMonthly(monthlyFromWeekly(25)).toFixed(2)).toBe('25.00');
    expect(monthlyFromWeekly(0)).toBe(0);
    expect(monthlyFromWeekly(NaN)).toBe(0);
});
