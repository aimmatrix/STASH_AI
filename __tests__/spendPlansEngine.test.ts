/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Europe/London"}
 */

// Planned days in the engine (lib/safeToSpend.ts, 2026-10-01): a user plans a
// bigger day and the other days quietly pay for it. The rule is applied AFTER the
// whole pipeline, budget mode only:
//
//   pool = base × n;  shared = max(0, (pool − S) ÷ (n − k));
//   dailyAllowance = today ∈ F ? min(amount_today, pool) : shared
//
// The numbers below are hand-computed from a user who has logged NOTHING in a
// cycle (steady pace: £900 ÷ 30 days = £30 a day, so the pool on 18 Sep with 13 days
// left is £390) — see __tests__/safeToSpendNoLogging.test.ts for why that pace is
// flat. Europe/London is pinned for the whole file: the last block spans the
// 25 Oct 2026 clock change (a 25-hour day) and asserts the day counts stay right.

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import {
    deriveSafeToSpend,
    plannedDaysInWindow,
    spreadPlannedPool,
    type PlannedDay,
    type SafeToSpendInputs,
    type SafeToSpendProfile,
    type SafeToSpendTxn,
} from '../lib/safeToSpend';
import type { ReservableGoal } from '../lib/goalReserve';
import { dayKeyFromNumber, dayNumberFromKey, localDayNumber } from '../utils/calendarDays';

const profile: SafeToSpendProfile = {
    monthly_budget: 900,
    monthly_income: 2000,
    pay_frequency: 'monthly',
    pay_day: 1,
    next_payday: '2026-10-01',
    working_days_only: false,
};

/** Local time on 1 Sep 2026 + k days (so k = 17 is Thursday 18 Sep, 13 days to 1 Oct). */
const day = (k: number, hour = 12) => new Date(2026, 8, 1 + k, hour, 0, 0);
const key = (k: number) => dayKeyFromNumber(localDayNumber(day(k)));

const plan = (k: number, amount: number, label: string | null = null): PlannedDay =>
    ({ date: key(k), amount, label, id: `plan-${k}` });

function derive(k: number, over: Partial<SafeToSpendInputs> = {}, hour = 12) {
    return deriveSafeToSpend({
        profile, transactions: [], totalLocked: 0, walletBalance: 0,
        homeCurrency: 'GBP', now: day(k, hour), ...over,
    });
}

const trip = (over: Partial<ReservableGoal> = {}): ReservableGoal => ({
    id: 'g1', name: 'Trip', target_amount: 3650, current_amount: 0,
    target_date: '2027-09-01', priority: 'high', is_shared: false, ...over,
});

describe('the plan-less baseline these numbers hang off', () => {
    it('nothing logged: £30 a day, £390 to spread over the 13 days from 18 Sep', () => {
        const r = derive(17);
        expect(r.payCycle.daysRemaining).toBe(13);
        expect(r.dailyAllowance).toBeCloseTo(30, 8);
        expect(r.allowanceWithoutPlans).toBeCloseTo(30, 8);
    });
});

describe('no plans = identical output', () => {
    const noPlans = derive(17);

    it.each([
        ['omitted', undefined],
        ['null', null],
        ['empty', []],
    ])('plannedDays %s', (_label, plannedDays) => {
        expect(derive(17, { plannedDays })).toEqual(noPlans);
    });

    it('the new fields are inert: base = headline, nothing planned, nothing moved', () => {
        expect(noPlans).toMatchObject({
            allowanceWithoutPlans: noPlans.dailyAllowance,
            plannedToday: null,
            plansAhead: [],
            planAdjustment: 0,
            planShortfall: 0,
            projectedTomorrowWithoutPlans: noPlans.projectedTomorrowAllowance,
        });
        expect(Object.is(noPlans.planAdjustment, -0)).toBe(false);
    });

    it('plans outside the window are ignored (a past day, payday itself, a later cycle, junk)', () => {
        const junk = [
            { date: '2026-10-01', amount: 99 },               // payday: belongs to the next cycle
            { date: '2026-10-20', amount: 99 },
            { date: 'not-a-date', amount: 99 },
            { date: '2026-02-30', amount: 99 },               // not a real date
            { date: key(19), amount: -5 },                    // negative
            { date: key(19), amount: Number.NaN },
        ] as PlannedDay[];
        expect(derive(17, { plannedDays: junk })).toEqual(noPlans);
    });

    it('a plan for a day already gone: the daily figures ignore it, the week keeps what it allowed', () => {
        // Yesterday's spend is already in the cycle maths, so today's daily allowance is untouched.
        // The week (Mon 14 – Sun 20 Sep) had that day at the planned £99 instead of an ordinary day
        // (2026-10-28 audit: otherwise a user who spent exactly the plan reads "over").
        const { weekly, ...daily } = derive(17, { plannedDays: [plan(16, 99)] });
        const { weekly: plainWeek, ...plainDaily } = noPlans;
        expect(daily).toEqual(plainDaily);
        expect(weekly.left).toBeGreaterThan(plainWeek.left);
        expect(weekly.left - plainWeek.left).toBeLessThan(99);
    });

    it('stretch mode ignores plans entirely', () => {
        const stretch: SafeToSpendProfile = { pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0, stretch_horizon_days: 20 } as SafeToSpendProfile;
        const base = { profile: stretch, walletBalance: 400, liquidCash: 400 };
        const without = derive(17, base);
        const withPlans = derive(17, { ...base, plannedDays: [plan(17, 100), plan(20, 60)] });
        expect(withPlans.isStretchMode).toBe(true);
        expect(withPlans).toEqual(without);
        expect(withPlans.plannedToday).toBeNull();
    });
});

describe('a plan today', () => {
    it('lifts today to the planned amount; the headline is that amount minus what is spent', () => {
        const r = derive(17, { plannedDays: [plan(17, 60, 'Night out')] });
        expect(r.dailyAllowance).toBeCloseTo(60, 8);
        expect(r.safeToSpend).toBeCloseTo(60, 8);
        expect(r.allowanceWithoutPlans).toBeCloseTo(30, 8);
        expect(r.planAdjustment).toBeCloseTo(30, 8);
        expect(r.plannedToday).toEqual({ date: key(17), amount: 60, label: 'Night out', id: 'plan-17' });
        expect(r.plansAhead).toEqual([]);
        expect(r.planShortfall).toBe(0);
    });

    it('spending drains the PLANNED number, and the day can be overspent', () => {
        const spend = (amount: number): SafeToSpendTxn[] => [{ amount: -amount, category: 'Food', created_at: day(17, 11) }];
        const some = derive(17, { plannedDays: [plan(17, 60)], transactions: spend(20) }, 20);
        expect(some.todaySpending).toBeCloseTo(20, 8);
        expect(some.dailyAllowance).toBeCloseTo(60, 8);
        expect(some.safeToSpend).toBeCloseTo(40, 8);
        const over = derive(17, { plannedDays: [plan(17, 60)], transactions: spend(75) }, 20);
        expect(over.safeToSpend).toBe(0);
        expect(over.dailyAllowance).toBeCloseTo(60, 8);
    });

    it('a plan can also be LOWER than usual (a quiet day): the other days gain', () => {
        const r = derive(17, { plannedDays: [plan(17, 0)] });
        expect(r.dailyAllowance).toBe(0);
        expect(r.planAdjustment).toBeCloseTo(-30, 8);
        const ahead = derive(17, { plannedDays: [plan(20, 0)] });
        expect(ahead.dailyAllowance).toBeCloseTo(390 / 12, 8);
        expect(ahead.planAdjustment).toBeGreaterThan(0);
    });
});

describe('a plan ahead: the other days pay for it', () => {
    it('shared = (pool − S) ÷ (n − k), the planned day itself keeps its amount', () => {
        const r = derive(17, { plannedDays: [plan(20, 60, 'Night out')] });
        expect(r.dailyAllowance).toBeCloseTo((390 - 60) / 12, 8);          // £27.50
        expect(r.safeToSpend).toBeCloseTo(27.5, 8);
        expect(r.planAdjustment).toBeCloseTo(-2.5, 8);
        expect(r.plannedToday).toBeNull();
        expect(r.plansAhead).toEqual([{ date: key(20), amount: 60, label: 'Night out', id: 'plan-20' }]);
        // On the day itself it reads the amount.
        expect(derive(20, { plannedDays: [plan(20, 60)] }).dailyAllowance).toBeCloseTo(60, 8);
    });

    it('two plans ahead split the rest between the unplanned days, ascending', () => {
        const r = derive(17, { plannedDays: [plan(22, 45), plan(20, 60)] });
        expect(r.dailyAllowance).toBeCloseTo((390 - 105) / 11, 8);
        expect(r.plansAhead.map(p => p.date)).toEqual([key(20), key(22)]);
    });

    it('today planned AND a plan ahead: today is its own amount, the plan ahead is listed', () => {
        const r = derive(17, { plannedDays: [plan(17, 60), plan(22, 45)] });
        expect(r.dailyAllowance).toBeCloseTo(60, 8);
        expect(r.plannedToday?.amount).toBe(60);
        expect(r.plansAhead.map(p => p.amount)).toEqual([45]);
    });

    it('re-sending the same date twice never counts it twice (the later entry wins)', () => {
        const r = derive(17, { plannedDays: [plan(20, 100), plan(20, 60)] });
        expect(r.dailyAllowance).toBeCloseTo((390 - 60) / 12, 8);
        expect(r.plansAhead).toHaveLength(1);
    });

    it('the last day of the cycle is inside the window; payday is not', () => {
        const last = derive(17, { plannedDays: [plan(29, 60)] });          // 30 Sep
        expect(last.plansAhead).toHaveLength(1);
        expect(last.dailyAllowance).toBeCloseTo(330 / 12, 8);
        const payday = derive(17, { plannedDays: [plan(30, 60)] });        // 1 Oct
        expect(payday.plansAhead).toEqual([]);
        expect(payday.dailyAllowance).toBeCloseTo(30, 8);
    });
});

describe('plans that ask for more than the pool holds are said out loud, never clamped silently', () => {
    it('shortfall = S − pool; the unplanned days read 0', () => {
        const r = derive(17, { plannedDays: [plan(19, 500), plan(20, 100)] });
        expect(r.planShortfall).toBeCloseTo(600 - 390, 8);
        expect(r.dailyAllowance).toBe(0);
        expect(r.safeToSpend).toBe(0);
    });

    it('a planned TODAY is capped at the pool, and the overshoot is still reported', () => {
        const r = derive(17, { plannedDays: [plan(17, 500)] });
        expect(r.dailyAllowance).toBeCloseTo(390, 8);
        expect(r.planShortfall).toBeCloseTo(110, 8);
    });

    it('every remaining day planned leaves nothing shared (and no division by zero)', () => {
        const everyDay = Array.from({ length: 13 }, (_, i) => plan(17 + i, 20));
        const r = derive(17, { plannedDays: everyDay });
        expect(Number.isFinite(r.dailyAllowance)).toBe(true);
        expect(r.dailyAllowance).toBeCloseTo(20, 8);
        expect(r.plansAhead).toHaveLength(12);
    });
});

describe('tomorrow\'s projection takes tomorrow\'s own pool and the plans from tomorrow on', () => {
    it('a plan ahead (not tomorrow) lowers "From tomorrow", and it IS what tomorrow shows', () => {
        const plans = [plan(20, 60)];
        const today = derive(17, { plannedDays: plans });
        const tomorrow = derive(18, { plannedDays: plans });
        expect(today.projectedTomorrowWithoutPlans).toBeCloseTo(30, 8);
        expect(today.projectedTomorrowAllowance as number).toBeCloseTo((30 * 12 - 60) / 11, 8);
        expect(today.projectedTomorrowAllowance as number).toBeCloseTo(tomorrow.dailyAllowance, 6);
    });

    it('a plan TOMORROW makes tomorrow read the planned amount', () => {
        const plans = [plan(18, 60)];
        const today = derive(17, { plannedDays: plans });
        expect(today.projectedTomorrowAllowance).toBeCloseTo(60, 8);
        expect(today.projectedTomorrowAllowance as number).toBeCloseTo(derive(18, { plannedDays: plans }).dailyAllowance, 6);
        // Today (unplanned) pays for it.
        expect(today.dailyAllowance).toBeCloseTo((390 - 60) / 12, 8);
    });

    it('a plan tomorrow is capped at tomorrow\'s pool, exactly as tomorrow will cap it', () => {
        const plans = [plan(18, 5000)];
        const today = derive(17, { plannedDays: plans });
        expect(today.projectedTomorrowAllowance as number).toBeCloseTo(derive(18, { plannedDays: plans }).dailyAllowance, 6);
        expect(today.projectedTomorrowAllowance as number).toBeLessThan(5000);
    });

    it('after a planned TODAY: today\'s plan has happened, so tomorrow only sees the plans from tomorrow', () => {
        const plans = [plan(17, 60), plan(22, 45)];
        const spend = (amount: number): SafeToSpendTxn[] => [{ amount: -amount, category: 'Food', created_at: day(17, 22) }];
        for (const spent of [60, 30, 75]) {
            const evening = derive(17, { plannedDays: plans, transactions: spend(spent) }, 23);
            const next = derive(18, { plannedDays: plans, transactions: spend(spent) }, 9);
            expect(evening.projectedTomorrowAllowance as number).toBeCloseTo(next.dailyAllowance, 6);
        }
        // Spent exactly the plan: the £30 over the usual pace comes out of the other days.
        const exact = derive(17, { plannedDays: [plan(17, 60)], transactions: spend(60) }, 23);
        expect(exact.projectedTomorrowAllowance as number).toBeCloseTo((900 - 60 - 510) / 12, 6);   // £27.50
        // Spent only half: the unspent £30 goes back into the days.
        const half = derive(17, { plannedDays: [plan(17, 60)], transactions: spend(30) }, 23);
        expect(half.projectedTomorrowAllowance as number).toBeCloseTo(30, 6);
    });

    it('null on the last day of the cycle (tomorrow is a new cycle), plan or not', () => {
        // 30 Sep, one day left: the whole £30 pool IS the day, so a plan can only lower it.
        const r = derive(29, { plannedDays: [plan(29, 20)] });
        expect(r.dailyAllowance).toBeCloseTo(20, 8);
        expect(r.projectedTomorrowAllowance).toBeNull();
        expect(r.projectedTomorrowWithoutPlans).toBeNull();
        const capped = derive(29, { plannedDays: [plan(29, 50)] });
        expect(capped.dailyAllowance).toBeCloseTo(30, 8);
        expect(capped.planShortfall).toBeCloseTo(20, 8);
    });
});

describe('goal hold and plans', () => {
    it('allowanceBeforeGoalHold is the same transform on its own pool: it equals the no-goals figure planned the same way', () => {
        const held = derive(9, { goals: [trip()], plannedDays: [plan(12, 60)] });
        const none = derive(9, { goals: [], plannedDays: [plan(12, 60)] });
        expect(held.allowanceBeforeGoalHold).toBeCloseTo(none.dailyAllowance, 8);
        expect(held.dailyAllowance).toBeLessThan(held.allowanceBeforeGoalHold);
        expect(held.goalHoldToday).toBeGreaterThan(0);
        // Every number is still a like-for-like difference, never negative and never more than the day.
        expect(held.goalHoldToday).toBeCloseTo(held.allowanceBeforeGoalHold - held.dailyAllowance, 8);
    });

    it('on the planned day the goal hold costs nothing (the plan sets the day), and goalHoldToday reads 0', () => {
        const r = derive(12, { goals: [trip()], plannedDays: [plan(12, 60)] });
        expect(r.dailyAllowance).toBeCloseTo(60, 8);
        expect(r.allowanceBeforeGoalHold).toBeCloseTo(60, 8);
        expect(r.goalHoldToday).toBe(0);
    });

    it('goalHoldToday is sane with no plans too (unchanged by this feature)', () => {
        const r = derive(9, { goals: [trip()] });
        expect(r.goalHoldToday).toBeGreaterThanOrEqual(0);
        expect(r.goalHoldToday).toBeCloseTo(r.allowanceBeforeGoalHold - r.dailyAllowance, 8);
    });
});

describe('cash-limited users: plans spread what the cash cap allows, no more', () => {
    it('the pool is the cash-bound base × n, so a plan cannot conjure money the wallet lacks', () => {
        const base = derive(17, { liquidCash: 130, hasLinkedCashAccount: true });
        expect(base.limitingConstraint).toBe('cash');
        const r = derive(17, { liquidCash: 130, hasLinkedCashAccount: true, plannedDays: [plan(20, 60)] });
        expect(r.allowanceWithoutPlans).toBeCloseTo(base.dailyAllowance, 8);
        expect(r.dailyAllowance).toBeCloseTo((base.dailyAllowance * 13 - 60) / 12, 8);
        expect(r.limitingConstraint).toBe('cash');
    });
});

describe('helpers', () => {
    it('plannedDaysInWindow keeps one entry per date, ascending, with its day number', () => {
        const todayNum = localDayNumber(day(17));
        const out = plannedDaysInWindow([plan(22, 1), plan(20, 2), plan(20, 3), plan(16, 9), plan(30, 9)], todayNum, 13);
        expect(out.map(p => [p.date, p.amount])).toEqual([[key(20), 3], [key(22), 1]]);
        expect(out[0].dayNum).toBe(todayNum + 3);
    });

    it('spreadPlannedPool: shared, first-day amount, shortfall', () => {
        const spread = spreadPlannedPool(390, 13, [{ dayNum: 10, amount: 60 }, { dayNum: 12, amount: 45 }], 10);
        expect(spread.shared).toBeCloseTo(285 / 11, 8);
        expect(spread.first).toBe(60);
        expect(spread.sum).toBe(105);
        expect(spread.count).toBe(2);
        expect(spread.shortfall).toBe(0);
        expect(spreadPlannedPool(100, 4, [{ dayNum: 1, amount: 150 }], 2)).toMatchObject({ shared: 0, shortfall: 50 });
    });

    it('dayNumberFromKey / dayKeyFromNumber round-trip and reject non-dates', () => {
        expect(dayKeyFromNumber(dayNumberFromKey('2026-10-25') as number)).toBe('2026-10-25');
        expect(dayNumberFromKey('2026-10-25')).toBe(localDayNumber(new Date(2026, 9, 25, 3)));
        expect(dayNumberFromKey('2026-10-26T00:00:00Z')).toBe((dayNumberFromKey('2026-10-25') as number) + 1);
        for (const bad of ['', '2026-13-01', '2026-02-30', 'tomorrow', null, undefined]) {
            expect(dayNumberFromKey(bad as string)).toBeNull();
        }
    });
});

describe('25 Oct 2026 clock change (a 25-hour day): the window and the spread stay on whole calendar days', () => {
    const dstProfile: SafeToSpendProfile = { ...profile, next_payday: '2026-11-01' };
    const dstNow = new Date(2026, 9, 20, 12, 0, 0);                      // Tue 20 Oct, 12 days to 1 Nov
    const dstKey = (m: number, d: number) => dayKeyFromNumber(localDayNumber(new Date(2026, m, d, 12)));
    const run = (plannedDays: PlannedDay[], now = dstNow) => deriveSafeToSpend({
        profile: dstProfile, transactions: [], totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now, plannedDays,
    });

    it('is really running in Europe/London (a zone-less run would prove nothing)', () => {
        expect(new Date(2026, 9, 26).getTime() - new Date(2026, 9, 25).getTime()).toBe(25 * 60 * 60 * 1000);
    });

    it('12 days to payday, not 13: the ms-ceil bug would divide by one day too many', () => {
        const r = run([]);
        expect(r.payCycle.daysRemaining).toBe(12);
        const withPlan = run([{ date: dstKey(9, 28), amount: 60 }]);
        const base = withPlan.allowanceWithoutPlans;
        expect(withPlan.dailyAllowance).toBeCloseTo((base * 12 - 60) / 11, 8);
    });

    it('plans on both sides of the change, and on the 25-hour day itself, all land in the window', () => {
        const r = run([
            { date: dstKey(9, 24), amount: 40 },     // BST
            { date: dstKey(9, 25), amount: 50 },     // the 25-hour day
            { date: dstKey(9, 26), amount: 60 },     // GMT
            { date: dstKey(9, 31), amount: 70 },     // the last day of the cycle
            { date: dstKey(10, 1), amount: 80 },     // payday: outside
        ]);
        expect(r.plansAhead.map(p => p.date)).toEqual([dstKey(9, 24), dstKey(9, 25), dstKey(9, 26), dstKey(9, 31)]);
        const base = r.allowanceWithoutPlans;
        expect(r.dailyAllowance).toBeCloseTo((base * 12 - 220) / 8, 8);
    });

    it('planned today on the 25-hour day, and the next day after it, are each one day on', () => {
        const onChangeDay = run([{ date: dstKey(9, 25), amount: 90 }], new Date(2026, 9, 25, 12));
        expect(onChangeDay.payCycle.daysRemaining).toBe(7);
        expect(onChangeDay.plannedToday?.amount).toBe(90);
        expect(onChangeDay.dailyAllowance).toBeCloseTo(90, 8);
        const nextDay = run([{ date: dstKey(9, 25), amount: 90 }], new Date(2026, 9, 26, 12));
        expect(nextDay.payCycle.daysRemaining).toBe(6);
        expect(nextDay.plannedToday).toBeNull();
        expect(nextDay.plansAhead).toEqual([]);
    });

    it('a plan the day before the change projects correctly across it', () => {
        const plans: PlannedDay[] = [{ date: dstKey(9, 26), amount: 60 }];
        const eve = run(plans, new Date(2026, 9, 25, 21));
        const morning = run(plans, new Date(2026, 9, 26, 9));
        expect(eve.projectedTomorrowAllowance).toBeCloseTo(60, 8);
        expect(morning.dailyAllowance).toBeCloseTo(60, 8);
    });
});
