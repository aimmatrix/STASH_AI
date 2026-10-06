// 2026-10-06 — weekly safe to spend (the home hero's headline), pinned.
//
// The daily engine stays the one rule; the weekly figure re-reads its pool over the
// Monday–Sunday week (lib/weeklySafeToSpend.ts). These tests pin:
//   • the week window: Monday start, Sunday end, cut at payday, cut at cycle start
//   • the week's allowance is FIXED once it starts: money not spent on Monday is
//     still there on Friday, and the ring's total never moves while the user spends
//   • left = allowance − spent (signed); over empties the ring and projects next week
//   • carry-over: an earlier overspend lowers next week by itself, nothing remembers it
//   • tracked bills are not spend, planned big days count, stretch mode has no payday
//
// Dates are local Y/M/D parts. Cycle: 1 Sep → 1 Oct 2026 (30 days, £900 → £30 a day
// at the steady pace). 1 Sep 2026 is a Tuesday, so 7 Sep is a Monday.

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { deriveSafeToSpend, type SafeToSpendInputs, type SafeToSpendProfile, type SafeToSpendTxn } from '../lib/safeToSpend';
import { addWeeklySpend, buildWeeklyFigure, weekWindow } from '../lib/weeklySafeToSpend';

const profile: SafeToSpendProfile = {
    monthly_budget: 900,
    monthly_income: 2000,
    pay_frequency: 'monthly',
    pay_day: 1,
    next_payday: '2026-10-01',
    working_days_only: false,
};

/** Local time on 1 Sep 2026 + k days. */
const day = (k: number, hour = 12) => new Date(2026, 8, 1 + k, hour, 0, 0);
const spend = (k: number, amount: number, hour = 9): SafeToSpendTxn => ({
    amount: -amount, category: 'Food', merchant: 'Shop', created_at: day(k, hour),
});

function derive(k: number, over: Partial<SafeToSpendInputs> = {}, hour = 12) {
    return deriveSafeToSpend({
        profile, transactions: [], totalLocked: 0, walletBalance: 0,
        homeCurrency: 'GBP', now: day(k, hour), ...over,
    });
}

const THU = 2;   // 3 Sep
const SUN = 5;   // 6 Sep
const MON = 6;   // 7 Sep
const THU2 = 9;  // 10 Sep: Thursday of the first FULL week of the cycle (Mon 7 – Sun 13)

/** A user who logged £10 on each of Mon 7, Tue 8, Wed 9 Sep: week 7–13 Sep is then fully "known". */
const loggedThisWeek = [spend(MON, 10), spend(MON + 1, 10), spend(MON + 2, 10)];

describe('weekWindow', () => {
    const cycle = (daysRemaining: number, cycleStart = new Date(2026, 8, 1)) => ({
        cycleStart, nextPayday: new Date(2026, 9, 1), daysRemaining,
    });

    it('starts on Monday and counts today through Sunday', () => {
        expect(weekWindow(new Date(2026, 8, 9, 12), cycle(22)).weekStart.getDate()).toBe(7);  // Wed 9 Sep → Mon 7
        const mon = weekWindow(new Date(2026, 8, 7, 12), cycle(25));
        expect(mon.daysLeft).toBe(7);
        expect(mon.endsAtPayday).toBe(false);
        expect(weekWindow(new Date(2026, 8, 6, 12), cycle(26)).daysLeft).toBe(1); // Sunday
    });

    it('a week that began before the cycle starts at the cycle start', () => {
        const w = weekWindow(day(THU), cycle(28));
        expect(w.weekStart.getMonth()).toBe(8);
        expect(w.weekStart.getDate()).toBe(1); // Tue 1 Sep, not Mon 31 Aug
    });

    it('payday ends the week early and leaves no cycle days after it', () => {
        const w = weekWindow(new Date(2026, 8, 29, 12), cycle(2)); // Tue 29 Sep, payday 1 Oct
        expect(w.daysLeft).toBe(2);
        expect(w.endsAtPayday).toBe(true);
        expect(w.cycleDaysAfter).toBe(0);
    });

    it('paid weekly, the week is the pay cycle itself, not Monday to Sunday', () => {
        // Cycle Fri 4 Sep → Fri 11 Sep; today is Mon 7 Sep with 4 days left (Mon–Thu).
        const w = weekWindow(new Date(2026, 8, 7, 12), {
            cycleStart: new Date(2026, 8, 4), nextPayday: new Date(2026, 8, 11), daysRemaining: 4, cadence: 'weekly',
        });
        expect(w.weekStart.getDate()).toBe(4);
        expect(w.daysLeft).toBe(4);
        expect(w.endsAtPayday).toBe(true);
        expect(w.cycleDaysAfter).toBe(0);
    });

    it('stretch mode (no cycle) is always a Sunday week with no cycle days', () => {
        const w = weekWindow(day(THU), null);
        expect(w.daysLeft).toBe(4);
        expect(w.endsAtPayday).toBe(false);
        expect(w.cycleDaysAfter).toBeNull();
    });
});

describe('buildWeeklyFigure', () => {
    const win = { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: 17 };
    // Thursday of a full week at £30 a day: 21 cycle days left (Thu 10 – Wed 30 Sep), Mon–Wed gone.
    const base = { poolNow: 690, spreadDays: 21, elapsed: 3, assumedBeforeToday: 0, window: win };

    it('sizes the week from the pool rewound to Monday and drains by what was spent', () => {
        const w = buildWeeklyFigure({ ...base, todaySpending: 20, spentBeforeToday: 30 });
        // (690 + 30) ÷ (21 + 3) = £30 a day → a £210 week.
        expect(w.total).toBeCloseTo(210);
        expect(w.spent).toBeCloseTo(50);
        expect(w.left).toBeCloseTo(160);
        expect(w.progress).toBeCloseTo(160 / 210);
        expect(w.perDay).toBeCloseTo(40);
        expect(w.nextWeek).toBeNull();
    });

    it('over: signed left, empty ring, no per-day line, next week spreads what is left of the pool', () => {
        const w = buildWeeklyFigure({ ...base, todaySpending: 250, spentBeforeToday: 30 });
        expect(w.left).toBeCloseTo(-70);
        expect(w.progress).toBe(0);
        expect(w.perDay).toBe(0);
        // 690 − 250 = £440 over the 17 cycle days after this week → £25.88 a day, 7 days.
        expect(w.nextWeek).toBeCloseTo((440 / 17) * 7, 4);
    });

    it('no pool at all is a state, not "over"', () => {
        const w = buildWeeklyFigure({ ...base, poolNow: 0, todaySpending: 12, spentBeforeToday: 40 });
        expect(w.noAllowance).toBe(true);
        expect(w.left).toBe(0);
        expect(w.total).toBe(0);
        expect(w.nextWeek).toBeNull();
    });

    it('stretch mode rolls its horizon: the week rate is (pool + spent) ÷ horizon', () => {
        const w = buildWeeklyFigure({
            poolNow: 300, spreadDays: 30, rolling: true, elapsed: 3, assumedBeforeToday: 99,
            todaySpending: 0, spentBeforeToday: 30, window: { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: null },
        });
        expect(w.total).toBeCloseTo(11 * 7); // (300 + 30) ÷ 30 = £11 a day
        expect(w.spent).toBeCloseTo(30);     // assumed spend never applies
        expect(w.nextWeek).toBeNull();
    });

    it('adding a spend moves left and spent by the same amount and never the total', () => {
        const w = buildWeeklyFigure({ ...base, todaySpending: 20, spentBeforeToday: 30 });
        const more = addWeeklySpend(w, 15);
        expect(more.left).toBeCloseTo(w.left - 15);
        expect(more.spent).toBeCloseTo(w.spent + 15);
        expect(more.total).toBeCloseTo(w.total);
        expect(more.progress).toBeLessThan(w.progress);
        const over = addWeeklySpend(w, 500);
        expect(over.left).toBeLessThan(0);
        expect(over.progress).toBe(0);
        // 690 − 20 − 500 = £170 of pool left over the 17 days after Sunday.
        expect(over.nextWeek).toBeCloseTo((170 / 17) * 7, 4);
        expect(addWeeklySpend(w, 0)).toBe(w);
        expect(addWeeklySpend(w, -4)).toBe(w);
    });

    it('ignores penny float noise at the line', () => {
        const w = buildWeeklyFigure({ ...base, todaySpending: 180.001, spentBeforeToday: 30 });
        expect(w.left).toBe(0);
        expect(w.progress).toBe(0);
    });
});

describe('deriveSafeToSpend().weekly', () => {
    it('nothing logged: a flat £30 pace, the unlogged days so far counted as spent', () => {
        const r = derive(THU); // Tue 1 – Wed 2 gone, Thu–Sun left
        expect(r.dailyAllowance).toBeCloseTo(30);
        expect(r.weekly.daysLeft).toBe(4);
        expect(r.weekly.total).toBeCloseTo(180);   // 6 days of the week (cycle began Tuesday) × £30
        expect(r.weekly.spent).toBeCloseTo(60);    // the 2 assumed days
        expect(r.weekly.left).toBeCloseTo(120);
        expect(r.weekly.perDay).toBeCloseTo(30);
    });

    it('a full week at the steady pace is £210, the same all week however the user spends', () => {
        const calm = derive(THU2, { transactions: loggedThisWeek }).weekly;
        expect(calm.total).toBeCloseTo(210);
        expect(calm.spent).toBeCloseTo(30);
        expect(calm.left).toBeCloseTo(180);
        const loud = derive(THU2, { transactions: [...loggedThisWeek, spend(THU2, 60)] }).weekly;
        expect(loud.total).toBeCloseTo(210);
        expect(loud.left).toBeCloseTo(120);
    });

    it('spending today drains left but never moves the week total', () => {
        const before = derive(THU2, { transactions: loggedThisWeek }).weekly;
        const after = derive(THU2, { transactions: [...loggedThisWeek, spend(THU2, 20)] }).weekly;
        expect(after.left).toBeCloseTo(before.left - 20);
        expect(after.spent).toBeCloseTo(before.spent + 20);
        expect(after.total).toBeCloseTo(before.total);
        const more = derive(THU2, { transactions: [...loggedThisWeek, spend(THU2, 20), spend(THU2, 35, 10)] }).weekly;
        expect(more.total).toBeCloseTo(before.total);
        expect(more.progress).toBeLessThan(after.progress);
    });

    it('money not spent early in the week is still there later in it', () => {
        // Same Thursday, but Mon–Wed spent next to nothing: the unspent money stays in THIS week.
        const frugal = derive(THU2, { transactions: [spend(MON, 1), spend(MON + 1, 1), spend(MON + 2, 1)] }).weekly;
        const normal = derive(THU2, { transactions: loggedThisWeek }).weekly;
        expect(frugal.total).toBeCloseTo(210);
        expect(frugal.left - normal.left).toBeCloseTo(27); // £3 spent instead of £30
    });

    it('does not count a tracked subscription charge as week spend', () => {
        const sub = { merchant: 'Netflix', amount: 12, cycle: 'monthly', billing_day: 8, next_billing_date: '2026-10-08', is_active: true };
        const charge: SafeToSpendTxn = { amount: -12, category: 'Subscriptions', merchant: 'Netflix', created_at: day(MON + 1, 8) };
        const withBill = derive(THU2, { transactions: [spend(MON, 10), charge, spend(MON + 1, 10, 11), spend(MON + 2, 10)], subscriptions: [sub] }).weekly;
        expect(withBill.spent).toBeCloseTo(30);
    });

    it('carry-over: an overspent day empties the week and lowers next week without any memory of it', () => {
        const base = derive(THU2, { transactions: loggedThisWeek });
        const r = derive(THU2, { transactions: [...loggedThisWeek, spend(THU2, 250)] });
        expect(r.weekly.left).toBeCloseTo(210 - 30 - 250);
        expect(r.weekly.left).toBeLessThan(0);
        expect(r.weekly.progress).toBe(0);
        // Next week starts below the ordinary £210: the pool left is spread over the days after Sunday.
        expect(r.weekly.nextWeek as number).toBeLessThan(210);
        expect(r.weekly.nextWeek as number).toBeGreaterThan(0);
        // The daily figure is untouched by all this: still clamped at £0 and re-spread over the cycle.
        expect(r.safeToSpend).toBe(0);
        expect(base.weekly.nextWeek).toBeNull();
    });

    it('Sunday is a one-day week; Monday a full seven with nothing spent', () => {
        expect(derive(SUN).weekly.daysLeft).toBe(1);
        const mon = derive(MON).weekly;
        expect(mon.daysLeft).toBe(7);
        expect(mon.left).toBeCloseTo(210);
        expect(mon.total).toBeCloseTo(210);
        expect(mon.progress).toBe(1);
    });

    it('the last days before payday end the week at payday', () => {
        const r = derive(28); // 29 Sep, 2 days left in the cycle
        expect(r.weekly.daysLeft).toBe(2);
        expect(r.weekly.endsAtPayday).toBe(true);
        expect(r.weekly.nextWeek).toBeNull();
    });

    it('a budget with nothing left is "no allowance", not over', () => {
        const r = derive(THU2, { transactions: [spend(THU2 - 1, 900)] });
        expect(r.dailyAllowance).toBe(0);
        expect(r.weekly.noAllowance).toBe(true);
        expect(r.weekly.left).toBe(0);
    });

    it('a planned big day inside the week is part of the week', () => {
        const plans = [{ date: '2026-09-05', amount: 100, label: 'Night out' }]; // Sat 5 Sep
        // 28 days left on 3 Sep = an £840 pool; the plan takes £100, the other 27 days share £740.
        const r = derive(THU, { plannedDays: plans });
        const shared = (840 - 100) / 27;
        expect(r.dailyAllowance).toBeCloseTo(shared, 4);
        expect(r.weekly.left).toBeCloseTo(3 * shared + 100, 4); // Thu, Fri, Sun + the planned Sat
        // …and it is more than an ordinary week-end would have been: the plan moves money INTO this week.
        expect(r.weekly.left).toBeGreaterThan(derive(THU).weekly.left);
    });

    describe('stretch mode', () => {
        const stretch: SafeToSpendProfile = { pay_frequency: 'ondemand', monthly_income: 0, stretch_horizon_days: 30 };

        it('a Sunday week with no payday cut and no next-week projection', () => {
            const r = derive(THU, { profile: stretch, walletBalance: 300 });
            expect(r.isStretchMode).toBe(true);
            expect(r.weekly.daysLeft).toBe(4);
            expect(r.weekly.endsAtPayday).toBe(false);
            // Mon 31 Aug → Thu: nothing was spent, so the whole £10-a-day week is still there.
            expect(r.weekly.total).toBeCloseTo(r.dailyAllowance * 7);
            expect(r.weekly.left).toBeCloseTo(r.dailyAllowance * 7);
            expect(r.weekly.perDay).toBeCloseTo(r.dailyAllowance * 7 / 4);
            const over = derive(THU, { profile: stretch, walletBalance: 300, transactions: [{ ...spend(THU, 200), bank_account_id: null }] });
            expect(over.weekly.left).toBeLessThan(0);
            expect(over.weekly.nextWeek).toBeNull();
        });
    });
});

describe('accountWeekFigure: a current account page in weekly mode', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { accountWeekFigure } = require('../lib/weeklySafeToSpend');
    const page = { kind: 'account', accountType: 'TRANSACTION', amount: 50, balanceMajor: 1000, spreadDays: 20 };
    const sunday = { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: 16 };

    it('nothing spent, Monday: its share of the balance, of that same weekly allowance', () => {
        const w = accountWeekFigure(page, sunday);
        expect(w.left).toBeCloseTo(1000 * 4 / 20, 6);
        expect(w.total).toBeCloseTo(200, 6);
        expect(w.perDay).toBeCloseTo(50, 6);
        expect(w.progress).toBe(1);
    });

    it('with spend this week: a fixed allowance, and left = allowance − spent (the budget week\'s own maths)', () => {
        // £1,000 now after £20 today; £60 earlier this week; Thursday (3 days gone).
        const w = accountWeekFigure({ ...page, weekSpentBefore: 60, weekSpentToday: 20, weekElapsed: 3 }, sunday);
        const rate = (1000 + 20 + 60) / (20 + 3);
        expect(w.total).toBeCloseTo(rate * 7, 6);
        expect(w.spent).toBeCloseTo(80, 6);
        expect(w.left).toBeCloseTo(rate * 7 - 80, 6);
        expect(w.progress).toBeCloseTo(w.left / w.total, 6);
        // Spending more today drains left by the same amount and leaves the allowance alone.
        const more = accountWeekFigure({ ...page, balanceMajor: 990, weekSpentBefore: 60, weekSpentToday: 30, weekElapsed: 3 }, sunday);
        expect(more.total).toBeCloseTo(w.total, 6);
        expect(more.left).toBeCloseTo(w.left - 10, 6);
    });

    it('over the week: signed, an empty ring and where next week starts', () => {
        const w = accountWeekFigure({ ...page, balanceMajor: 200, spreadDays: 10, weekSpentBefore: 400, weekElapsed: 3 },
            { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: 6 });
        expect(w.left).toBeLessThan(0);
        expect(w.progress).toBe(0);
        expect(w.nextWeek).toBeCloseTo(200, 6);
    });

    it('is the whole balance when the week runs to payday and nothing was spent', () => {
        const w = accountWeekFigure({ ...page, spreadDays: 3 }, { daysLeft: 3, endsAtPayday: true, cycleDaysAfter: 0 });
        expect(w.left).toBeCloseTo(1000, 6);
        expect(w.endsAtPayday).toBe(true);
    });

    it('never counts more days than the balance is spread over', () => {
        expect(accountWeekFigure({ ...page, spreadDays: 2 }, { daysLeft: 6, endsAtPayday: true, cycleDaysAfter: 0 }).left).toBeCloseTo(1000, 6);
    });

    it('stretch mode (no cycle) rolls its horizon', () => {
        const w = accountWeekFigure({ ...page, spreadDays: 30, weekSpentBefore: 60, weekElapsed: 3 },
            { daysLeft: 4, endsAtPayday: false, cycleDaysAfter: null });
        expect(w.total).toBeCloseTo(((1000 + 60) / 30) * 7, 6);
        expect(w.nextWeek).toBeNull();
    });

    it('an empty account has no allowance (no fake week)', () => {
        expect(accountWeekFigure({ ...page, amount: 0, balanceMajor: 0 }, sunday)).toMatchObject({ left: 0, total: 0, noAllowance: true });
    });

    it('is null for cards, savings, an overdrawn account, the budget page and a page without spreadDays', () => {
        expect(accountWeekFigure({ ...page, accountType: 'CREDIT_CARD' }, sunday)).toBeNull();
        expect(accountWeekFigure({ ...page, accountType: 'SAVINGS' }, sunday)).toBeNull();
        expect(accountWeekFigure({ ...page, balanceMajor: -42, isNegativeBalance: true }, sunday)).toBeNull();
        expect(accountWeekFigure({ ...page, kind: 'total' }, sunday)).toBeNull();
        expect(accountWeekFigure({ ...page, spreadDays: undefined }, sunday)).toBeNull();
    });
});
