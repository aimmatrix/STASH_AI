// 2026-10-28 — weekly safe to spend audit (docs/design/weekly-safe-to-spend-audit-2026-10-28.md).
//
// Pins:
//   • weekPaceBase: what an even week has left now; the ring's colour reads against it
//   • weekDays rides along through buildWeeklyFigure and addWeeklySpend
//   • a row dated after today does not drain today, the cycle or the week; a row stamped
//     later today (server clock a little ahead) still counts

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { deriveSafeToSpend, type SafeToSpendProfile, type SafeToSpendTxn } from '../lib/safeToSpend';
import { deriveYesterday } from '../lib/safeToSpendTrend';
import { addWeeklySpend, buildWeeklyFigure, lastWeekResult, weekPaceBase } from '../lib/weeklySafeToSpend';

const win = (daysLeft: number) => ({ daysLeft, endsAtPayday: false, cycleDaysAfter: 30 - daysLeft });

describe('weekPaceBase', () => {
    it('is the whole allowance on the first day of the week', () => {
        const w = buildWeeklyFigure({ poolNow: 900, spreadDays: 30, elapsed: 0, todaySpending: 0, spentBeforeToday: 0, window: win(7) });
        expect(w.weekDays).toBe(7);
        expect(weekPaceBase(w)).toBeCloseTo(w.total);
    });

    it('is the days-left share of the allowance later in the week', () => {
        const w = buildWeeklyFigure({ poolNow: 600, spreadDays: 20, elapsed: 5, todaySpending: 0, spentBeforeToday: 150, window: win(2) });
        expect(w.total).toBeCloseTo(210);
        expect(weekPaceBase(w)).toBeCloseTo(60);
    });

    it('is never above the allowance, and falls back to it without weekDays', () => {
        expect(weekPaceBase({ total: 100, daysLeft: 9, weekDays: 7 })).toBe(100);
        expect(weekPaceBase({ total: 100, daysLeft: 2 })).toBe(100);
        expect(weekPaceBase({ total: 100, daysLeft: 2, weekDays: 0 })).toBe(100);
    });

    it('a short week cut at payday is judged over its own days', () => {
        // Payday on Thursday: Mon–Wed is the whole week (3 days), Wednesday is the last.
        const w = buildWeeklyFigure({ poolNow: 30, spreadDays: 1, elapsed: 2, todaySpending: 0, spentBeforeToday: 60, window: { daysLeft: 1, endsAtPayday: true, cycleDaysAfter: 0 } });
        expect(w.weekDays).toBe(3);
        expect(weekPaceBase(w)).toBeCloseTo(w.total / 3);
    });

    it('addWeeklySpend keeps weekDays', () => {
        const w = buildWeeklyFigure({ poolNow: 690, spreadDays: 23, elapsed: 3, todaySpending: 0, spentBeforeToday: 90, window: win(4) });
        expect(addWeeklySpend(w, 10).weekDays).toBe(7);
    });
});

describe('rows dated after today', () => {
    const profile: SafeToSpendProfile = {
        monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly',
        pay_day: 1, next_payday: '2026-10-01', working_days_only: false,
    };
    // Thursday 10 Sep 2026, noon local. Cycle 1 Sep → 1 Oct.
    const now = new Date(2026, 8, 10, 12, 0, 0);
    const row = (at: Date, amount: number): SafeToSpendTxn => ({ amount: -amount, category: 'Food', merchant: 'Shop', created_at: at });
    const derive = (transactions: SafeToSpendTxn[]) => deriveSafeToSpend({
        profile, transactions, totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now,
    });

    it('a row dated tomorrow does not drain today, the cycle or the week', () => {
        const without = derive([]);
        const withFuture = derive([row(new Date(2026, 8, 11, 9), 50)]);
        expect(withFuture.todaySpending).toBe(0);
        expect(withFuture.cycleSpent).toBe(without.cycleSpent);
        expect(withFuture.safeToSpend).toBeCloseTo(without.safeToSpend);
        expect(withFuture.weekly.left).toBeCloseTo(without.weekly.left);
    });

    it('a row stamped later today still counts (server clock a little ahead)', () => {
        const r = derive([row(new Date(2026, 8, 10, 12, 0, 30), 20)]);
        expect(r.todaySpending).toBe(20);
        expect(r.weekly.spent).toBeGreaterThanOrEqual(20);
    });
});

// P1 (2026-10-28): the Monday line, "You kept £X last week" / "Last week went £X over".
describe('lastWeekResult', () => {
    const monday = { daysLeft: 7, weekDays: 7 };
    const sundayEnd = (left: number) => ({ left, daysLeft: 1, endsAtPayday: false, noAllowance: false });

    it('says what was kept, or how far over, on the first day of the week', () => {
        expect(lastWeekResult(monday, sundayEnd(18.4))).toEqual({ status: 'kept', amount: 18.4 });
        expect(lastWeekResult(monday, sundayEnd(-12))).toEqual({ status: 'over', amount: 12 });
    });

    it('says nothing any other day, after a payday week, with no allowance, or within one unit', () => {
        expect(lastWeekResult({ daysLeft: 6, weekDays: 7 }, sundayEnd(18))).toBeNull();
        expect(lastWeekResult({ daysLeft: 7 }, sundayEnd(18))).toBeNull(); // cached before weekDays
        expect(lastWeekResult(monday, { ...sundayEnd(18), endsAtPayday: true })).toBeNull();
        expect(lastWeekResult(monday, { ...sundayEnd(18), noAllowance: true })).toBeNull();
        expect(lastWeekResult(monday, { ...sundayEnd(18), daysLeft: 2 })).toBeNull();
        expect(lastWeekResult(monday, sundayEnd(0.6))).toBeNull();
        expect(lastWeekResult(monday, sundayEnd(-0.6))).toBeNull();
        expect(lastWeekResult(monday, null)).toBeNull();
    });
});

describe('last week, rebuilt on Monday from the engine', () => {
    const profile: SafeToSpendProfile = {
        monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly',
        pay_day: 1, next_payday: '2026-10-01', working_days_only: false,
    };
    const at = (d: number, h = 9) => new Date(2026, 8, d, h, 0, 0);
    const row = (d: number, amount: number): SafeToSpendTxn => ({ amount: -amount, category: 'Food', merchant: 'Shop', created_at: at(d) });
    // Logged every day 1–13 Sep (Tue 1 – Sun 13), so no day is "assumed".
    const everyDay = (perDay: number, lastWeekPerDay: number) => [
        ...[1, 2, 3, 4, 5, 6].map(d => row(d, perDay)),
        ...[7, 8, 9, 10, 11, 12, 13].map(d => row(d, lastWeekPerDay)),
    ];
    const monday = (txns: SafeToSpendTxn[], now = at(14, 12)) => {
        const inputs = { profile, transactions: txns, totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now };
        const today = deriveSafeToSpend(inputs);
        return { today, result: lastWeekResult(today.weekly, deriveYesterday(inputs, today, now)?.weekly) };
    };

    it('a light week reads as kept, by exactly what that week had left', () => {
        const { result } = monday(everyDay(30, 10));
        expect(result?.status).toBe('kept');
        // The week of 7 Sep had £210 (£30 a day): £70 spent, £140 kept.
        expect(result?.amount).toBeCloseTo(140, 0);
    });

    it('a heavy week reads as over', () => {
        const { result } = monday(everyDay(30, 40));
        expect(result?.status).toBe('over');
        expect(result?.amount).toBeCloseTo(70, 0);
    });

    it('Tuesday says nothing', () => {
        const { result } = monday([...everyDay(30, 10), row(14, 5)], at(15, 12));
        expect(result).toBeNull();
    });
});

describe('stress-test fixes (2026-10-28)', () => {
    it('a week shorter than four days gets no Monday line', () => {
        const monday = { daysLeft: 7, weekDays: 7 };
        const short = (weekDays: number) => ({ left: 20, daysLeft: 1, endsAtPayday: false, noAllowance: false, weekDays });
        expect(lastWeekResult(monday, short(3))).toBeNull();
        expect(lastWeekResult(monday, short(4))?.status).toBe('kept');
    });

    it('a planned day earlier this week keeps what it was allowed', () => {
        const base = { poolNow: 600, spreadDays: 20, elapsed: 2, todaySpending: 0, window: win(5) };
        // Mon £30, Tue a planned £100 that was spent exactly.
        const without = buildWeeklyFigure({ ...base, spentBeforeToday: 130 });
        const withPlan = buildWeeklyFigure({ ...base, spentBeforeToday: 130, pastPlanned: [100] });
        const rate = (600 + 130) / 22;
        expect(withPlan.left - without.left).toBeCloseTo(100 - rate, 6);
        expect(withPlan.left).toBeGreaterThan(0);
    });
});
