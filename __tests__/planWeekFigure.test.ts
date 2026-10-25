// A plan account's week (lib/weeklySafeToSpend.planWeekFigure): the onboarding plan
// says the week on Home, on the budget week's own maths.

import { planWeekFigure } from '../lib/weeklySafeToSpend';

// Local dates throughout: the week and its days are the person's calendar days.
const at = (month: number, day: number, hour = 10) => new Date(2026, month - 1, day, hour);
const iso = (d: Date) => d.toISOString();

describe('planWeekFigure', () => {
    it('gives a plan saved on a Monday its whole week', () => {
        // £900 spread over 18 days (Mon 26 Oct to Thu 12 Nov) is £50 a day.
        const week = planWeekFigure({
            left: 900, days: 18, savedAt: iso(at(10, 26, 9)), now: at(10, 26),
            weekSpend: { before: 0, today: 0 },
        })!;
        expect(week.total).toBeCloseTo(350, 2);
        expect(week.left).toBeCloseTo(350, 2);
        expect(week.perDay).toBeCloseTo(50, 2);
        expect(week.daysLeft).toBe(7);
        expect(week.endsAtPayday).toBe(false);
    });

    it('drains the week by what is spent, without moving its allowance', () => {
        // The wallet already fell by today's £12.40, so the plan has £887.60 left.
        const week = planWeekFigure({
            left: 887.6, days: 18, savedAt: iso(at(10, 26, 9)), now: at(10, 26, 18),
            weekSpend: { before: 0, today: 12.4 },
        })!;
        expect(week.total).toBeCloseTo(350, 2);
        expect(week.left).toBeCloseTo(337.6, 2);
        expect(week.spent).toBeCloseTo(12.4, 2);
    });

    it('keeps money not spent earlier in the week for the rest of it', () => {
        // Thursday: £100 spent Mon to Wed, so £800 is left over 15 days.
        const week = planWeekFigure({
            left: 800, days: 15, savedAt: iso(at(10, 26, 9)), now: at(10, 29),
            weekSpend: { before: 100, today: 0 },
        })!;
        expect(week.total).toBeCloseTo(350, 2);
        expect(week.left).toBeCloseTo(250, 2);
        expect(week.daysLeft).toBe(4);
        expect(week.perDay).toBeCloseTo(62.5, 2);
    });

    it('starts a mid-week plan on the day it was saved', () => {
        // Saved Wednesday 28 Oct: Wednesday to Sunday is five days at £50.
        const week = planWeekFigure({
            left: 800, days: 16, savedAt: iso(at(10, 28, 9)), now: at(10, 28),
            weekSpend: { before: 0, today: 0 },
        })!;
        expect(week.daysLeft).toBe(5);
        expect(week.total).toBeCloseTo(250, 2);
        expect(week.left).toBeCloseTo(250, 2);
    });

    it('cuts the week at payday', () => {
        // Payday on Friday: three days left, Tuesday to Thursday.
        const week = planWeekFigure({
            left: 150, days: 3, savedAt: iso(at(10, 26, 9)), now: at(10, 27),
            weekSpend: { before: 0, today: 0 },
        })!;
        expect(week.daysLeft).toBe(3);
        expect(week.endsAtPayday).toBe(true);
        expect(week.left).toBeCloseTo(150, 2);
    });

    it('says how far over the week is', () => {
        const week = planWeekFigure({
            left: 500, days: 14, savedAt: iso(at(10, 26, 9)), now: at(10, 30),
            weekSpend: { before: 400, today: 0 },
        })!;
        expect(week.left).toBeLessThan(0);
        expect(week.progress).toBe(0);
        expect(week.nextWeek).not.toBeNull();
    });

    it('has no week to show without a plan figure or the week spend', () => {
        const base = { days: 18, now: at(10, 26), weekSpend: { before: 0, today: 0 } };
        expect(planWeekFigure({ ...base, left: null })).toBeNull();
        expect(planWeekFigure({ ...base, left: -20 })).toBeNull();
        expect(planWeekFigure({ ...base, left: 900, days: 0 })).toBeNull();
        expect(planWeekFigure({ left: 900, days: 18, now: at(10, 26), weekSpend: undefined })).toBeNull();
    });

    it('treats an unknown or future save date as a Monday start', () => {
        const unknown = planWeekFigure({ left: 600, days: 12, now: at(10, 28), weekSpend: { before: 0, today: 0 } })!;
        const future = planWeekFigure({
            left: 600, days: 12, savedAt: iso(at(11, 2)), now: at(10, 28), weekSpend: { before: 0, today: 0 },
        })!;
        // Wednesday, two days gone: £600 over 12 days plus the two gone is a £42.86 rate.
        expect(unknown.daysLeft).toBe(5);
        expect(unknown.total).toBeCloseTo((600 / 14) * 7, 2);
        expect(future.total).toBeCloseTo(unknown.total, 6);
    });
});
