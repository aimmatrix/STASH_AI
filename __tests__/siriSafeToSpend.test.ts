/**
 * What Siri says for "what's my safe to spend" now that the home hero headlines the
 * week (2026-10-06): the week's figure and the daily average it works out to, an
 * overspent week with what next week starts at, and the daily sentence kept for a runway.
 */
import { dailySafeToSpendReply, weeklySafeToSpendReply } from '../lib/siriSafeToSpend';
import { buildWeeklyFigure } from '../lib/weeklySafeToSpend';

const money = (n: number) => `${n.toFixed(2)} pounds`;
const week = (today: number, over: Partial<Parameters<typeof buildWeeklyFigure>[0]> = {}) => buildWeeklyFigure({
    poolNow: 690, spreadDays: 21, elapsed: 3, todaySpending: today, spentBeforeToday: 30,
    window: { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: 17 }, ...over,
});

describe('weekly Siri answer', () => {
    it('says what is left this week and about a day until Sunday', () => {
        expect(weeklySafeToSpendReply(week(20), money))
            .toBe('You have 160.00 pounds left to spend this week, about 40.00 pounds a day until Sunday.');
    });

    it('a week cut short by payday says payday', () => {
        const w = week(20, { window: { daysLeft: 3, endsAtPayday: true, cycleDaysAfter: 0 } });
        expect(weeklySafeToSpendReply(w, money)).toMatch(/a day until payday\.$/);
    });

    it('the last day does not talk about a daily average', () => {
        const last = week(0, { window: { daysLeft: 1, endsAtPayday: false, cycleDaysAfter: 17 } });
        expect(weeklySafeToSpendReply(last, money)).toMatch(/Today is the last day of the week\.$/);
        const lastBeforePay = week(0, { window: { daysLeft: 1, endsAtPayday: true, cycleDaysAfter: 0 } });
        expect(weeklySafeToSpendReply(lastBeforePay, money)).toMatch(/Today is the last day before payday\.$/);
    });

    it('nothing left, over, and no allowance each have their own plain sentence', () => {
        expect(weeklySafeToSpendReply(week(180), money)).toBe('You have nothing left to spend this week.');
        const over = weeklySafeToSpendReply(week(250), money);
        expect(over).toMatch(/^You are 70\.00 pounds over your weekly safe to spend\. Next week starts at \d+\.\d{2} pounds\.$/);
        const none = buildWeeklyFigure({
            poolNow: 0, spreadDays: 12, elapsed: 3, todaySpending: 0, spentBeforeToday: 80,
            window: { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: 5 },
        });
        expect(weeklySafeToSpendReply(none, money)).toBe('You have no weekly safe to spend left.');
    });
});

describe('daily Siri answer (a runway hero is still per day)', () => {
    it('keeps the daily sentences', () => {
        expect(dailySafeToSpendReply(12.5, money)).toBe('You have 12.50 pounds left in your daily safe to spend today.');
        expect(dailySafeToSpendReply(0, money)).toBe('You have no daily safe to spend left today.');
    });
});
