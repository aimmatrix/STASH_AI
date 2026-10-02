// The hero's trend arrow with plans (2026-10-01).
//
// A planned day moves money BETWEEN days, so the plan-aware daily allowance jumps on the
// night out and sits a little lower the days after. The arrow compared today's
// plan-aware figure with yesterday's: "up" on a planned day, "down" the day after, from
// the plan alone. Both sides are now PLAN-NEUTRAL: ordinaryDayAllowance, what an
// ORDINARY (unplanned) day reads (lib/safeToSpendTrend.ts; yesterday's from
// deriveYesterdayAllowance, today's handed to the hero as `trendAllowance`), so a plan
// never fakes a trend and a real movement still shows.
//
// NOT the bare `allowanceWithoutPlans`: that is the pool before the plan is spread, and
// the pool really does fall once the planned money is spent, so a user who spends
// exactly what they planned would read "down" the next morning. The pinned numbers below
// (27.83 against 30, against 27.83 against 27.83) are that case.

import { allowanceTrend } from '../lib/allowanceTrend';
import { deriveSafeToSpend, type SafeToSpendInputs, type SafeToSpendProfile, type SafeToSpendTxn } from '../lib/safeToSpend';
import { deriveYesterdayAllowance, hasOrdinaryDay, ordinaryDayAllowance } from '../lib/safeToSpendTrend';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

const profile: SafeToSpendProfile = {
    monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-10-01', working_days_only: false,
};
const day = (k: number, hour = 12) => new Date(2026, 8, 1 + k, hour, 0, 0);
const key = (k: number) => `2026-09-${String(1 + k).padStart(2, '0')}`;

type Planned = NonNullable<SafeToSpendInputs['plannedDays']>;

/**
 * A user who logs every day and spends exactly what the hero showed them that morning
 * (the plan-aware figure, so £80 on the planned night), with `planned` known from the start.
 */
function followingUser(through: number, planned: Planned = []): SafeToSpendTxn[] {
    const txns: SafeToSpendTxn[] = [];
    for (let k = 0; k < through; k++) {
        const r = deriveSafeToSpend({
            profile, transactions: txns, totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now: day(k, 9), plannedDays: planned,
        });
        txns.push({ amount: -r.safeToSpend, category: 'Food', created_at: day(k, 13) });
    }
    return txns;
}

const inputs = (k: number, transactions: SafeToSpendTxn[], extra: Partial<SafeToSpendInputs> = {}): SafeToSpendInputs => ({
    profile, transactions, totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now: day(k, 9), ...extra,
});

/** Both sides of the arrow for day `k`, exactly as the dashboard builds them. */
function arrow(k: number, txns: SafeToSpendTxn[], plannedDays?: Planned) {
    const input = inputs(k, txns, { plannedDays });
    const today = deriveSafeToSpend(input);
    const yesterday = deriveYesterdayAllowance(input, today, day(k, 9)) as number;
    const todaySide = ordinaryDayAllowance(today, day(k, 9));
    return { today, yesterday, todaySide, trend: allowanceTrend(todaySide, yesterday) };
}

describe('trend arrow with plans', () => {
    const night: Planned = [{ date: key(6), amount: 80, label: 'Night out', id: 'p1' }];

    it('on the planned day it stays flat (the old arrow read "up")', () => {
        const { today, yesterday, trend } = arrow(6, followingUser(6, night), night);
        expect(today.dailyAllowance).toBe(80);
        expect(allowanceTrend(today.dailyAllowance, yesterday)).toBe('up');   // the old arrow: the plan alone
        expect(trend).toBe('flat');
    });

    it('the day after a night that cost what was planned, it stays flat (the old arrow read "down")', () => {
        const txns = followingUser(7, night);
        expect(txns[6].amount).toBe(-80);                  // last night cost the £80 it was planned at
        const { today, yesterday, todaySide, trend } = arrow(7, txns, night);
        // What the other days read did not move: 27.83 yesterday morning, 27.83 now.
        expect(todaySide).toBeCloseTo(yesterday, 8);
        expect(trend).toBe('flat');
        // The old arrow: the planned day's £80 against today's figure.
        expect(allowanceTrend(today.dailyAllowance, 80)).toBe('down');
        // The bare plan-less pool DID fall (the £80 left it), so comparing that would still read "down".
        expect(allowanceTrend(today.allowanceWithoutPlans, 30)).toBe('down');
    });

    it('the days on the way to a plan stay flat (a bare plan-less pool would creep up)', () => {
        const txns = followingUser(4, night);
        const { today, yesterday, trend } = arrow(4, txns, night);
        expect(trend).toBe('flat');
        // They spend the ordinary figure (under the plan-less £30), so the plan-less pool rises a little each day.
        expect(allowanceTrend(today.allowanceWithoutPlans, 30)).toBe('up');
        expect(yesterday).toBeGreaterThan(0);
    });

    it('overspending the plan still shows as down, underspending it as up', () => {
        const over = followingUser(7, night);
        over[6] = { ...over[6], amount: -140 };            // £60 more than planned
        expect(arrow(7, over, night).trend).toBe('down');
        const under = followingUser(7, night);
        under[6] = { ...under[6], amount: -20 };           // £60 less than planned
        expect(arrow(7, under, night).trend).toBe('up');
    });

    it('a real movement with a plan still ahead still shows', () => {
        const txns: SafeToSpendTxn[] = Array.from({ length: 6 }, (_, k) => ({ amount: -5, category: 'Food', created_at: day(k, 13) }));
        expect(arrow(6, txns, [{ date: key(12), amount: 60, id: 'p1' }]).trend).toBe('up');
    });

    it('with no plans nothing changes: yesterday and today are exactly the plain allowance', () => {
        const { today, yesterday, todaySide } = arrow(6, followingUser(6));
        expect(today.allowanceWithoutPlans).toBe(today.dailyAllowance);
        expect(todaySide).toBe(today.dailyAllowance);
        expect(yesterday).toBeCloseTo(today.dailyAllowance, 8);
    });
});

describe('ordinaryDayAllowance', () => {
    it('is the plan-less allowance with no plan in the window, and the spread figure with one', () => {
        const r = deriveSafeToSpend(inputs(0, [], { plannedDays: [] }));
        expect(ordinaryDayAllowance(r, day(0, 9))).toBe(r.allowanceWithoutPlans);
        const planned = deriveSafeToSpend(inputs(0, [], { plannedDays: [{ date: key(3), amount: 90, id: 'p' }] }));
        // £30 × 30 days = £900; the other 29 days share £810.
        expect(ordinaryDayAllowance(planned, day(0, 9))).toBeCloseTo(810 / 29, 8);
        // A plan on today reads the same for the other days.
        const today = deriveSafeToSpend(inputs(0, [], { plannedDays: [{ date: key(0), amount: 90, id: 'p' }] }));
        expect(ordinaryDayAllowance(today, day(0, 9))).toBeCloseTo(810 / 29, 8);
    });

    it('a plan outside the window (a past day) does not count', () => {
        const r = deriveSafeToSpend(inputs(5, followingUser(5), { plannedDays: [{ date: key(1), amount: 90, id: 'p' }] }));
        expect(ordinaryDayAllowance(r, day(5, 9))).toBe(r.allowanceWithoutPlans);
    });
});

// Stress B (seed 10000009): with EVERY remaining day planned (the planned last day of the cycle)
// there is no ordinary day: ordinaryDayAllowance reads 0 only because nothing is left to spread,
// and the arrow compared that 0 with yesterday's real £24: a red "down" on the very day the user
// is on plan. deriveYesterdayAllowance now returns no figure then, so the hero shows no arrow
// (allowanceTrend(x, undefined) is null). A behaviour change: the arrow is hidden in that state.
describe('no ordinary day left: no arrow', () => {
    const lastDay: Planned = [{ date: key(29), amount: 40, label: 'Payday eve', id: 'p1' }];

    it('hasOrdinaryDay: false only when every remaining day is planned', () => {
        const last = deriveSafeToSpend(inputs(29, followingUser(29, lastDay), { plannedDays: lastDay }));
        expect(last.payCycle.daysRemaining).toBe(1);
        expect(hasOrdinaryDay(last, day(29, 9))).toBe(false);
        // The same plan with a day to spare is a normal state.
        const spare = deriveSafeToSpend(inputs(28, followingUser(28, lastDay), { plannedDays: lastDay }));
        expect(hasOrdinaryDay(spare, day(28, 9))).toBe(true);
        // No plan at all, or a plan outside the window, is a normal state too.
        expect(hasOrdinaryDay(deriveSafeToSpend(inputs(29, followingUser(29))), day(29, 9))).toBe(true);
        const past = deriveSafeToSpend(inputs(29, followingUser(29), { plannedDays: [{ date: key(3), amount: 90, id: 'x' }] }));
        expect(hasOrdinaryDay(past, day(29, 9))).toBe(true);
    });

    it('the planned last day has no yesterday figure to compare (the old arrow read "down")', () => {
        const txns = followingUser(29, lastDay);
        const input = inputs(29, txns, { plannedDays: lastDay });
        const today = deriveSafeToSpend(input);
        expect(ordinaryDayAllowance(today, day(29, 9))).toBe(0);
        // What the hero used to show: 0 against yesterday's ordinary £24.
        const yesterdayOld = deriveYesterdayAllowance({ ...input, plannedDays: lastDay }, { ...today, plannedToday: null, plansAhead: [] }, day(29, 9)) as number;
        expect(allowanceTrend(0, yesterdayOld)).toBe('down');
        expect(deriveYesterdayAllowance(input, today, day(29, 9))).toBeUndefined();
        expect(allowanceTrend(ordinaryDayAllowance(today, day(29, 9)), deriveYesterdayAllowance(input, today, day(29, 9)))).toBeNull();
        // Every day planned two days out: still no comparison; a day to spare keeps its arrow.
        const both: Planned = [{ date: key(28), amount: 30, id: 'a' }, { date: key(29), amount: 40, id: 'b' }];
        const bothInput = inputs(29, followingUser(29, both), { plannedDays: both });
        expect(deriveYesterdayAllowance(bothInput, deriveSafeToSpend(bothInput), day(29, 9))).toBeUndefined();
        const spareInput = inputs(28, followingUser(28, lastDay), { plannedDays: lastDay });
        expect(typeof deriveYesterdayAllowance(spareInput, deriveSafeToSpend(spareInput), day(28, 9))).toBe('number');
    });
});

describe('the hero hands the trend its plan-neutral figure', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs') as typeof import('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path') as typeof import('path');
    const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

    it('the dashboard derives today\'s side from the same result and the screen passes it on', () => {
        expect(read('hooks/useDashboardData.ts')).toMatch(/const trendAllowance = ordinaryDayAllowance\(sts, now\)/);
        expect(read('app/(tabs)/index.tsx')).toMatch(/trendAllowance=\{activeRunwayState \|\| planFigure \? undefined : data\.trendAllowance\}/);
        expect(read('components/BalanceHeader.tsx')).toMatch(/allowanceTrend\(trendAllowance \?\? dailyBudget \?\? 0, yesterdayAllowance\)/);
    });
});
