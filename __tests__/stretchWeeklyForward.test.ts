/**
 * A fixed-date stretch has no start date and its cash is already net of what was spent
 * earlier in the week, so its weekly figure is forward-looking only: daily x days left in
 * the week, less today's spend. (Review finding: £140 to 18 Nov read £61.25 for the five days
 * left on a Wednesday, instead of £50, because the week was rewound to Monday.)
 */
process.env.TZ = 'Europe/London';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { deriveSafeToSpend, type SafeToSpendProfile, type SafeToSpendTxn } from '../lib/safeToSpend';
import { isFirstDayOfWeek } from '../lib/safeToSpendTrend';
import { lastWeekResult } from '../lib/weeklySafeToSpend';

const profile: SafeToSpendProfile = {
    pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0, stretch_horizon_days: 30, next_payday: '2026-11-18',
};

const derive = (cash: number, now: Date, transactions: SafeToSpendTxn[] = [], p: SafeToSpendProfile = profile) =>
    deriveSafeToSpend({
        profile: p, transactions, totalLocked: 0, walletBalance: cash, liquidCash: cash, homeCurrency: 'GBP', now,
    } as any);

const spend = (amount: number, at: Date): SafeToSpendTxn =>
    ({ amount: -amount, category: 'Food', created_at: at.toISOString(), merchant: 'Shop' } as any);

describe('fixed-date stretch: the weekly figure is forward-looking', () => {
    it('£140 to 18 Nov on Wednesday 4 Nov: daily £10, weekly £50 over the 5 days left (not £61.25)', () => {
        const r = derive(140, new Date(2026, 10, 4, 12));
        expect(r.dailyAllowance).toBeCloseTo(10, 6);
        expect(r.weekly.daysLeft).toBe(5);
        expect(r.weekly.left).toBeCloseTo(50, 6);
        expect(r.weekly.total).toBeCloseTo(50, 6);
    });

    it('today\'s spend comes off it pound for pound', () => {
        const now = new Date(2026, 10, 4, 12);
        const r = derive(137, now, [spend(3, new Date(2026, 10, 4, 9))]); // wallet already net of the £3
        expect(r.weekly.left).toBeCloseTo(50 - 3, 6);
        expect(r.weekly.spent).toBeCloseTo(3, 6);
    });

    it('earlier spend this week is already in the cash: it adds to total/spent but never to left', () => {
        const now = new Date(2026, 10, 4, 12);
        const r = derive(140, now, [spend(20, new Date(2026, 10, 3, 10))]);
        expect(r.weekly.left).toBeCloseTo(50, 6);
        expect(r.weekly.spent).toBeCloseTo(20, 6);
        expect(r.weekly.total).toBeCloseTo(70, 6);
    });

    it.each([2, 3, 4, 5, 6, 7, 8])('Nov %i: weekly left equals the daily figure x the days left in the week', (day) => {
        const now = new Date(2026, 10, day, 12);
        const r = derive(140, now);
        const daysToPayday = 18 - day;
        const daysLeftInWeek = Math.min(8 - day + 1, daysToPayday);
        expect(r.weekly.daysLeft).toBe(daysLeftInWeek);
        expect(r.dailyAllowance).toBeCloseTo(140 / daysToPayday, 6);
        expect(r.weekly.left).toBeCloseTo(r.dailyAllowance * daysLeftInWeek, 6);
    });

    it('the week is cut at the day the money arrives, and says so', () => {
        const r = derive(40, new Date(2026, 10, 16, 12)); // 16 Nov: 2 days to the 18th
        expect(r.weekly.daysLeft).toBe(2);
        expect(r.weekly.endsAtPayday).toBe(true);
        expect(r.weekly.left).toBeCloseTo(40, 6);
    });

    it('the legacy rolling horizon (no date) is unchanged', () => {
        const r = derive(300, new Date(2026, 10, 4, 12), [], { ...profile, next_payday: null });
        expect(r.stretchNeedsDate).toBe(true);
        expect(r.dailyAllowance).toBeCloseTo(10, 6);
        // Rolling horizon, no end date: a plain Monday-Sunday week at the rolling rate, exactly as before (£10 x 7).
        expect(r.weekly.left).toBeCloseTo(70, 6);
    });

    it('the Monday line still works: Monday is a first day, Sunday a 7-day week, and the result is what was left', () => {
        const monday = derive(140, new Date(2026, 10, 9, 12), [], { ...profile, next_payday: '2026-11-25' });
        expect(isFirstDayOfWeek(monday)).toBe(true);
        expect(monday.weekly.weekDays).toBe(monday.weekly.daysLeft);

        const sunday = derive(140, new Date(2026, 10, 8, 23, 59), [], { ...profile, next_payday: '2026-11-25' });
        expect(sunday.weekly.daysLeft).toBe(1);
        expect(sunday.weekly.weekDays).toBe(7);
        expect(sunday.weekly.endsAtPayday).toBe(false);
        const line = lastWeekResult(monday.weekly, sunday.weekly);
        expect(line).toEqual({ status: 'kept', amount: sunday.weekly.left });
        // A Sunday overspend reads as "went over".
        const over = derive(140, new Date(2026, 10, 8, 23, 59), [spend(30, new Date(2026, 10, 8, 15))], { ...profile, next_payday: '2026-11-25' });
        expect(lastWeekResult(monday.weekly, over.weekly)?.status).toBe('over');
    });

    it('non-stretch weekly maths is untouched (budget mode still rewinds to Monday)', () => {
        const budget: SafeToSpendProfile = { pay_frequency: 'monthly', monthly_income: 2000, monthly_budget: 1500, pay_day: 23, next_payday: '2026-11-23', working_days_only: false } as any;
        const r = derive(1000, new Date(2026, 10, 4, 12), [spend(60, new Date(2026, 10, 2, 10))], budget);
        expect(r.isStretchMode).toBe(false);
        expect(r.weekly.weekDays).toBe(7);
        expect(r.weekly.total).toBeGreaterThan(0);
    });
});
