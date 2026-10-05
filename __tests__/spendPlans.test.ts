/**
 * @jest-environment ./__tests__/helpers/tzJestEnvironment.js
 * @jest-environment-options {"tz": "Europe/London"}
 */

// The pure plan helpers (lib/spendPlans.ts, 2026-10-01): the preview a card and a
// sheet print, the comeback offer and its day-by-day replay, the morning-after
// result, the "easiest cut" tip and per-day spend. They all hang off one engine
// result, so the cross-checks below run the REAL engine and assert the helpers agree
// with what the hero would have shown.
//
// Same fixture as spendPlansEngine.test.ts: a user who logged nothing this cycle
// reads a flat £30 a day (£900 ÷ 30), so on 18 Sep (13 days left) the pool is £390.
// Europe/London is pinned: one block crosses the 25 Oct 2026 clock change.

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import {
    deriveSafeToSpend,
    type PlannedDay,
    type SafeToSpendInputs,
    type SafeToSpendProfile,
    type SafeToSpendSubscription,
    type SafeToSpendTxn,
} from '../lib/safeToSpend';
import {
    bigDayResult,
    buildPlanState,
    cleanPlanLabel,
    comebackOffer,
    comebackProgress,
    discretionarySpendByDay,
    easiestCut,
    latestActiveComeback,
    normalizeSpendPlanRow,
    planHistoryNeedFrom,
    plannedDaysFromRows,
    planWindowDayKeys,
    previewPlannedDay,
    spendPlansSinceKey,
    userLoggedSpendByDay,
    yesterdayBigDayRow,
    type SpendPlanRow,
} from '../lib/spendPlans';
import { dayKeyFromNumber, localDayNumber } from '../utils/calendarDays';

const profile: SafeToSpendProfile = {
    monthly_budget: 900,
    monthly_income: 2000,
    pay_frequency: 'monthly',
    pay_day: 1,
    next_payday: '2026-10-01',
    working_days_only: false,
};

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

const spendOn = (k: number, amount: number, hour = 12, extra: Partial<SafeToSpendTxn> = {}): SafeToSpendTxn =>
    ({ amount: -amount, category: 'Food', created_at: day(k, hour), ...extra });

describe('previewPlannedDay', () => {
    const NOW = day(17);
    const base = () => derive(17);

    it('tonight £60 on a £30 day: the day reads £60, the other 12 days read £27.50', () => {
        const p = previewPlannedDay(base(), key(17), 60, [], { now: NOW });
        expect(p).toMatchObject({ plannedAllowance: 60, otherDays: 12, normalDaily: 30, inWindow: true, fits: true });
        expect(p.otherDaily).toBeCloseTo(27.5, 8);
    });

    it('agrees with the engine: the planned figure and the other days are what the hero then shows', () => {
        const today = previewPlannedDay(base(), key(17), 60, [], { now: NOW });
        expect(derive(17, { plannedDays: [plan(17, 60)] }).dailyAllowance).toBeCloseTo(today.plannedAllowance, 8);
        const ahead = previewPlannedDay(base(), key(20), 60, [plan(22, 45)], { now: NOW });
        expect(derive(17, { plannedDays: [plan(20, 60), plan(22, 45)] }).dailyAllowance).toBeCloseTo(ahead.otherDaily, 8);
        expect(ahead.otherDays).toBe(11);
    });

    it('maxAmount keeps every unplanned day at ≥ ½ the plan-less pace: max(0, base·n − S − (n−k−1)·base/2)', () => {
        const p = previewPlannedDay(base(), key(20), 10, [], { now: NOW });
        expect(p.maxAmount).toBe(210);                        // 390 − 12 × 15
        // At the cap, the other days sit exactly on the floor.
        const atCap = previewPlannedDay(base(), key(20), 210, [], { now: NOW });
        expect(atCap.fits).toBe(true);
        expect(atCap.otherDaily).toBeCloseTo(15, 8);
        const over = previewPlannedDay(base(), key(20), 211, [], { now: NOW });
        expect(over.fits).toBe(false);
        expect(over.otherDaily).toBeLessThan(15);
    });

    it('stacking plans cannot ratchet the floor down: it is half the PLAN-LESS pace, not half of what the days read now', () => {
        const stacked = [plan(18, 100), plan(19, 100)];
        const p = previewPlannedDay(base(), key(20), 40, stacked, { now: NOW });
        expect(p.maxAmount).toBe(40);                         // 390 − 200 − 10 × 15
        expect(p.otherDaily).toBeCloseTo(15, 8);
        expect(p.fits).toBe(true);
        expect(previewPlannedDay(base(), key(20), 41, stacked, { now: NOW }).fits).toBe(false);
    });

    it('re-planning a date REPLACES its plan in the maths, never adds to it', () => {
        const existing = [plan(20, 60)];
        const replan = previewPlannedDay(base(), key(20), 100, existing, { now: NOW });
        expect(replan.otherDaily).toBeCloseTo((390 - 100) / 12, 8);        // not (390 − 160) ÷ 11
        expect(replan.otherDays).toBe(12);
        expect(replan.maxAmount).toBe(210);                                // the old £60 is not counted against it
        // The same date, unchanged, is idempotent.
        expect(previewPlannedDay(base(), key(20), 60, existing, { now: NOW }).otherDaily)
            .toBeCloseTo(previewPlannedDay(base(), key(20), 60, [], { now: NOW }).otherDaily, 10);
    });

    it('the last unplanned day has nothing left to protect: the whole remainder is available', () => {
        const others = Array.from({ length: 11 }, (_, i) => plan(18 + i, 10)).concat([plan(17, 10)]);   // every day but 30 Sep
        const p = previewPlannedDay(base(), key(29), 5, others, { now: NOW });
        expect(p.maxAmount).toBe(390 - 120);
        expect(p.otherDays).toBe(0);
    });

    it('a day outside today … payday − 1 is not plannable', () => {
        for (const date of [key(16), key(30), '2027-01-01', 'junk']) {
            expect(previewPlannedDay(base(), date, 50, [], { now: NOW })).toMatchObject({ inWindow: false, fits: false, maxAmount: 0 });
        }
        expect(previewPlannedDay(base(), key(29), 50, [], { now: NOW }).inWindow).toBe(true);
    });

    it('maxAmount is floored to the currency\'s minor unit, so "Plan £x" always fits', () => {
        const odd = { allowanceWithoutPlans: 10.005, daysRemaining: 10 };
        const p = previewPlannedDay(odd, key(20), 1, [], { now: NOW });
        expect(p.maxAmount).toBe(55.02);                       // 100.05 − 9 × 5.0025 = 55.0275 → 55.02
        expect(previewPlannedDay(odd, key(20), p.maxAmount, [], { now: NOW }).fits).toBe(true);
        expect(previewPlannedDay(odd, key(20), 55.03, [], { now: NOW }).fits).toBe(false);
        // Dinars: 3 decimals.
        expect(previewPlannedDay(odd, key(20), 1, [], { now: NOW, minorUnitFactor: 1000 }).maxAmount).toBe(55.027);
    });

    it('stretch mode and a zero pace give an inert preview', () => {
        expect(previewPlannedDay({ ...base(), isStretchMode: true }, key(18), 40, [], { now: NOW }))
            .toMatchObject({ fits: false, inWindow: false, maxAmount: 0 });
        const broke = previewPlannedDay({ allowanceWithoutPlans: 0, daysRemaining: 10 }, key(18), 5, [], { now: NOW });
        expect(broke).toMatchObject({ maxAmount: 0, fits: false });
        expect(previewPlannedDay({ allowanceWithoutPlans: 0, daysRemaining: 10 }, key(18), 0, [], { now: NOW }).fits).toBe(true);
    });

    it('planWindowDayKeys lists today … the day before payday', () => {
        expect(planWindowDayKeys(NOW, 13)).toEqual(Array.from({ length: 13 }, (_, i) => key(17 + i)));
        expect(planWindowDayKeys(NOW, 13).at(-1)).toBe('2026-09-30');
    });
});

describe('comebackOffer', () => {
    // £45 on a £30 day: £15 over. The first logged spend is today, so the 17 days before it
    // are assumed at the £30 pace (£510) and tomorrow's number is (900 − 45 − 510) ÷ 12.
    const overToday = (extra: Partial<SafeToSpendInputs> = {}) =>
        derive(17, { transactions: [spendOn(17, 45, 12)], ...extra }, 20);

    it('over today: the deal, how far over, the days, and what an ordinary day read before', () => {
        const r = overToday();
        const offer = comebackOffer(r, { now: day(17, 20) });
        expect(offer).not.toBeNull();
        expect(offer!.over).toBeCloseTo(15, 8);
        expect(offer!.dailyAmount).toBeCloseTo(28.75, 8);
        expect(offer!.unplannedDaily).toBeCloseTo(28.75, 8);
        expect(offer!.days).toBe(12);
        expect(offer!.startDay).toBe(key(18));
        expect(offer!.endsOn).toBe(key(29));
        expect(offer!.normalDaily).toBeCloseTo(30, 8);
    });

    it('the deal is tomorrow\'s real number (what the hero shows the next morning)', () => {
        const offer = comebackOffer(overToday(), { now: day(17, 20) })!;
        const tomorrow = derive(18, { transactions: [spendOn(17, 45, 12)] }, 9);
        expect(offer.dailyAmount).toBeCloseTo(tomorrow.dailyAllowance, 8);
    });

    it('with a big day planned ahead the deal stays the plan-less pace; unplannedDaily is what ordinary days really read', () => {
        const r = overToday({ plannedDays: [plan(20, 60)] });
        const offer = comebackOffer(r, { now: day(17, 20) })!;
        expect(offer.dailyAmount).toBeCloseTo(28.75, 8);                       // the replay pool is 28.75 × 12
        expect(offer.unplannedDaily).toBeCloseTo((28.75 * 12 - 60) / 11, 8);   // what unplanned days will read
        expect(offer.normalDaily).toBeCloseTo((390 - 60) / 12, 8);             // what an ordinary day read before today
    });

    it('over on a PLANNED day is over too (the plan-aware number is the line)', () => {
        const r = derive(17, { plannedDays: [plan(17, 60)], transactions: [spendOn(17, 75, 12)] }, 20);
        const offer = comebackOffer(r, { now: day(17, 20) })!;
        expect(offer.over).toBeCloseTo(15, 8);
        // "Instead of": an ORDINARY day, which a £60 plan today already pulled to (390 − 60) ÷ 12.
        expect(offer.normalDaily).toBeCloseTo(27.5, 8);
    });

    it('null when not over, exactly on the number, or only a sub-penny over', () => {
        expect(comebackOffer(derive(17, { transactions: [spendOn(17, 20)] }, 20), { now: day(17, 20) })).toBeNull();
        expect(comebackOffer(derive(17, { transactions: [spendOn(17, 30)] }, 20), { now: day(17, 20) })).toBeNull();
        expect(comebackOffer(derive(17, { transactions: [spendOn(17, 30.004)] }, 20), { now: day(17, 20) })).toBeNull();
        expect(comebackOffer(derive(17, { transactions: [spendOn(17, 30.006)] }, 20), { now: day(17, 20) })).not.toBeNull();
    });

    it('null on the last day (no tomorrow in this cycle), in stretch mode, and when no money is left to spread', () => {
        expect(comebackOffer(derive(29, { transactions: [spendOn(29, 45)] }, 20), { now: day(29, 20) })).toBeNull();
        const stretch = { pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0 } as SafeToSpendProfile;
        expect(comebackOffer(derive(17, { profile: stretch, walletBalance: 300, liquidCash: 300, transactions: [spendOn(17, 80)] }, 20), { now: day(17, 20) })).toBeNull();
        // The whole budget is gone: a £0-a-day deal is a zero state, not a comeback.
        const broke = derive(17, { transactions: [spendOn(10, 950, 12), spendOn(17, 5, 12)] }, 20);
        expect(broke.projectedTomorrowAllowance).toBe(0);
        expect(comebackOffer(broke, { now: day(17, 20) })).toBeNull();
    });
});

describe('comebackProgress', () => {
    // Five days (18–22 Sep) at £20: pool₀ = £100.
    const comeback = { day: key(18), ends_on: key(22), daily_amount: 20 };
    const spend = (...amounts: number[]) => Object.fromEntries(amounts.map((a, i) => [key(18 + i), a]));

    it('replays day by day: a day over shrinks the later days, and today is the ring', () => {
        // 18: 20 ≤ 100/5 ✓ · 19: 25 > 80/4 ✗ · 20: 18 ≤ 55/3 = 18.33 ✓ · 21 is today.
        const p = comebackProgress(comeback, spend(20, 25, 18, 10), key(21), 18.5, []);
        expect(p.dots).toEqual(['kept', 'over', 'kept', 'today', 'ahead']);
        expect(p).toMatchObject({ started: true, dayIndex: 4, totalDays: 5, kept: 2, missed: 1, finished: false, finishedYesterday: false });
    });

    it('today reads over once today\'s spend has passed the LIVE allowance (it is not counted in kept/missed yet)', () => {
        const p = comebackProgress(comeback, spend(20, 20, 20, 25), key(21), 20, []);
        expect(p.dots[3]).toBe('over');
        expect(p.kept).toBe(3);
        expect(p.missed).toBe(0);
        expect(comebackProgress(comeback, spend(20, 20, 20, 20), key(21), 20, []).dots[3]).toBe('today');
    });

    it('a big day inside the comeback takes its amount first, and its own day is judged against it', () => {
        const big = [{ date: key(21), amount: 40 }];
        // 18: 15 ≤ (100−40)/4 ✓ · 19: 15 ≤ (85−40)/3 ✓ · 20: 20 > (70−40)/2 = 15 ✗ · 21 (big): 38 ≤ min(40, 50) ✓.
        const p = comebackProgress(comeback, spend(15, 15, 20, 38, 0), key(22), 12, big);
        expect(p.dots).toEqual(['kept', 'kept', 'over', 'kept', 'today']);
        expect(p).toMatchObject({ kept: 3, missed: 1, dayIndex: 5 });
    });

    it('a day with no spend is kept (and hands its money to the later days)', () => {
        const p = comebackProgress(comeback, {}, key(22), 20, []);
        expect(p.dots).toEqual(['kept', 'kept', 'kept', 'kept', 'today']);
        expect(p.kept).toBe(4);
    });

    it('before it starts everything is ahead; the day it finishes is the last; the morning after is "finished yesterday" once', () => {
        const before = comebackProgress(comeback, {}, key(17), 20, []);
        expect(before).toMatchObject({ started: false, dayIndex: 0, kept: 0, missed: 0, finished: false });
        expect(before.dots).toEqual(['ahead', 'ahead', 'ahead', 'ahead', 'ahead']);

        const lastDay = comebackProgress(comeback, spend(20, 20, 20, 20, 5), key(22), 20, []);
        expect(lastDay).toMatchObject({ dayIndex: 5, finished: false, finishedYesterday: false });

        const morningAfter = comebackProgress(comeback, spend(20, 25, 18, 10, 12), key(23), 20, []);
        expect(morningAfter).toMatchObject({ finished: true, finishedYesterday: true, dayIndex: 5, totalDays: 5 });
        expect(morningAfter.kept + morningAfter.missed).toBe(5);
        expect(morningAfter.dots.every(d => d === 'kept' || d === 'over')).toBe(true);

        const later = comebackProgress(comeback, spend(20, 25, 18, 10, 12), key(24), 20, []);
        expect(later).toMatchObject({ finished: true, finishedYesterday: false });
    });

    // Stress B3 (seed 30000000 family): planning a night out on day 4 re-judged days 1-3 against a
    // pool that already held its money, flipping "3 kept" into "3 over" for a user who kept to
    // every number the hero showed. A day's dot is judged by what the hero knew THAT day.
    it('a plan made later does not re-judge the days before it was made', () => {
        const spent = spend(20, 20, 20);                                    // 18, 19, 20: exactly the number shown each day
        const today = key(21);
        const before = comebackProgress(comeback, spent, today, 20, []);
        expect(before).toMatchObject({ kept: 3, missed: 0 });
        // Night out on 22nd, planned on the 21st (today): days 18-20 predate it.
        const late = [{ date: key(22), amount: 60, createdOn: key(21) }];
        const after = comebackProgress(comeback, spent, today, 20, late);
        expect(after.dots.slice(0, 3)).toEqual(['kept', 'kept', 'kept']);
        expect(after).toMatchObject({ kept: 3, missed: 0 });
        // The same plan with no creation day (cached / older rows) keeps the old, retroactive reading.
        expect(comebackProgress(comeback, spent, today, 20, [{ date: key(22), amount: 60 }]).missed).toBe(3);
        // Made on the 19th: the 20th's morning already knew (its pool is spoken for: 12 > (60 − 60) ÷ 2),
        // the 18th and the 19th did not (20 ≤ 100 ÷ 5 and 20 ≤ 80 ÷ 4).
        const mid = comebackProgress(comeback, spend(20, 20, 12), today, 20, [{ date: key(22), amount: 60, createdOn: key(19) }]);
        expect(mid.dots.slice(0, 3)).toEqual(['kept', 'kept', 'over']);
    });

    it('a plan made BEFORE the day counts for it; one made the same day only from the next morning; its own day always reads its amount', () => {
        const big = (createdOn: string) => [{ date: key(22), amount: 40, createdOn }];
        // 18th: pool 100, plan (40) made on the 17th is known → allowance (100-40)/4 = 15.
        expect(comebackProgress(comeback, spend(16), key(19), 20, big(key(17))).dots[0]).toBe('over');
        expect(comebackProgress(comeback, spend(15), key(19), 20, big(key(17))).dots[0]).toBe('kept');
        // Made ON the 18th: the 18th's morning number did not have it (20 ≤ 100/5 kept), the 19th's does.
        const sameDay = comebackProgress(comeback, spend(20, 16), key(20), 20, big(key(18)));
        expect(sameDay.dots.slice(0, 2)).toEqual(['kept', 'over']);          // 19th: 16 > (80-40)/3 = 13.33
        // The planned day itself: judged against its amount whenever it was made.
        const own = comebackProgress(comeback, spend(15, 15, 15, 15, 38), key(23), 20, big(key(22)));
        expect(own.dots[4]).toBe('kept');
    });

    it('an unreadable range is an empty, unstarted result, never a crash', () => {
        expect(comebackProgress({ day: 'x', ends_on: null, daily_amount: 5 }, {}, key(20), 5, []).totalDays).toBe(0);
        expect(comebackProgress({ day: key(22), ends_on: key(18), daily_amount: 5 }, {}, key(20), 5, []).dots).toEqual([]);
    });

    describe('agrees with the engine: every dot is what the hero said that day', () => {
        // Day 17: £45 on a £30 day. Then the user spends each day's REAL engine allowance, except
        // one day when they spend £5 more. The replay must call exactly that day 'over'.
        const run = (plannedDays: PlannedDay[], overDay: number) => {
            const txns: SafeToSpendTxn[] = [spendOn(17, 45, 12)];
            const offer = comebackOffer(derive(17, { transactions: txns, plannedDays }, 20), { now: day(17, 20) })!;
            const row = { day: offer.startDay, ends_on: offer.endsOn, daily_amount: offer.dailyAmount };
            const expected: ('kept' | 'over')[] = [];
            for (let k = 18; k <= 22; k++) {
                const allowance = derive(k, { transactions: txns, plannedDays }, 9).dailyAllowance;
                const spent = k === overDay ? allowance + 5 : allowance;
                txns.push(spendOn(k, spent, 12));
                expected.push(k === overDay ? 'over' : 'kept');
            }
            const spendByDay = discretionarySpendByDay(txns, [], 'GBP', day(18), day(22));
            const today = derive(23, { transactions: txns, plannedDays }, 9);
            const progress = comebackProgress(row, spendByDay, key(23), today.dailyAllowance, plannedDays);
            return { progress, expected };
        };

        it.each([
            ['no plan', [] as PlannedDay[], 20],
            ['no plan, a different day over', [] as PlannedDay[], 22],
            ['a big day inside the comeback (kept on the day)', [plan(20, 60)], 19],
            ['a big day inside the comeback (over ON the big day)', [plan(20, 60)], 20],
        ])('%s', (_label, plannedDays, overDay) => {
            const { progress, expected } = run(plannedDays, overDay);
            expect(progress.dots.slice(0, 5)).toEqual(expected);
            expect(progress.missed).toBe(1);
            expect(progress.kept).toBe(4);
            expect(progress.dayIndex).toBe(6);
            expect(progress.totalDays).toBe(12);
        });
    });
});

describe('bigDayResult', () => {
    const planned = { amount: 30 };

    it('under: £26 of £30 — £4 went back', () => {
        expect(bigDayResult(planned, 26, true, false)).toEqual({ kind: 'under', spent: 26, diff: 4 });
    });
    it('over: £38 on a £30 day — £8 over', () => {
        expect(bigDayResult(planned, 38, true, false)).toEqual({ kind: 'over', spent: 38, diff: 8 });
    });
    it('exact: within half a minor unit of the plan', () => {
        expect(bigDayResult(planned, 30, true, false)).toEqual({ kind: 'exact', spent: 30, diff: 0 });
        expect(bigDayResult(planned, 30.004, true, false).kind).toBe('exact');
        expect(bigDayResult(planned, 30.006, true, false).kind).toBe('over');
    });
    it('ask: a manual user with nothing logged that day has told us nothing', () => {
        expect(bigDayResult(planned, 0, false, false)).toEqual({ kind: 'ask', spent: 0, diff: 0 });
        expect(bigDayResult(planned, 0.001, false, false).kind).toBe('ask');
    });
    it('a LINKED user with nothing spent really spent nothing: everything went back', () => {
        expect(bigDayResult(planned, 0, false, true)).toEqual({ kind: 'under', spent: 0, diff: 30 });
    });
    it('anything logged that day is an answer, even a small one', () => {
        expect(bigDayResult(planned, 4, true, false)).toEqual({ kind: 'under', spent: 4, diff: 26 });
        expect(bigDayResult(planned, 4, false, false).kind).toBe('under');
    });
    it('dinars: half a minor unit is half a baisa', () => {
        expect(bigDayResult({ amount: 5 }, 5.0004, true, false, { minorUnitFactor: 1000 }).kind).toBe('exact');
        expect(bigDayResult({ amount: 5 }, 5.0006, true, false, { minorUnitFactor: 1000 }).kind).toBe('over');
    });
});

describe('easiestCut', () => {
    const NOW = new Date(2026, 8, 18, 12);
    const ago = (days: number, hour = 12) => new Date(2026, 8, 18 - days, hour).toISOString();
    const buy = (amount: number, category: string, daysAgo: number, extra: Partial<SafeToSpendTxn> = {}): SafeToSpendTxn =>
        ({ amount: -amount, category, created_at: ago(daysAgo), ...extra });

    const takeaways = [buy(14, 'Food', 2, { merchant: 'Deliveroo' }), buy(14, 'Food', 5, { merchant: 'Just Eat' }), buy(15, 'Food', 9, { merchant: 'Deliveroo' })];

    it('one fewer takeaway: the biggest discretionary category, the median purchase, enough to cover the overspend', () => {
        expect(easiestCut(takeaways, 14, NOW, 'GBP')).toEqual({ category: 'Food', count: 1, typical: 14 });
        expect(easiestCut(takeaways, 15, NOW, 'GBP')).toEqual({ category: 'Food', count: 2, typical: 14 });
        expect(easiestCut(takeaways, 42, NOW, 'GBP')).toEqual({ category: 'Food', count: 3, typical: 14 });
    });

    it('null when it would take more than 3 purchases (a tip the data does not support is not a tip)', () => {
        expect(easiestCut(takeaways, 43, NOW, 'GBP')).toBeNull();
    });

    it('needs ≥ 2 purchases in a category, and picks the biggest TOTAL among those that qualify', () => {
        const rows = [...takeaways, buy(90, 'Shopping', 3), buy(9, 'Entertainment', 4), buy(9, 'Entertainment', 6), buy(25, 'Entertainment', 8), buy(30, 'Entertainment', 12)];
        // Shopping has one purchase (excluded); Entertainment totals £73 vs Food £43.
        expect(easiestCut(rows, 20, NOW, 'GBP')).toEqual({ category: 'Entertainment', count: 2, typical: 17 });   // median of 9, 9, 25, 30; ⌈20 ÷ 17⌉
    });

    it('median of an even count is the mean of the middle two', () => {
        expect(easiestCut([buy(10, 'Food', 1), buy(20, 'Food', 2)], 15, NOW)).toEqual({ category: 'Food', count: 1, typical: 15 });
    });

    it('leaves out groceries, bills, rent, transport, subscriptions, debt, savings, adjustments, transfers', () => {
        const rows = [
            buy(60, 'Food', 1, { merchant: 'Tesco' }), buy(55, 'Food', 2, { merchant: 'Sainsbury\'s' }), buy(70, 'Groceries', 3), buy(50, 'Groceries', 4),
            buy(900, 'Housing', 5), buy(900, 'Housing', 6), buy(80, 'Bills', 5), buy(80, 'Bills', 6),
            buy(12, 'Transport', 5), buy(12, 'Transport', 6), buy(10, 'Subscriptions', 5), buy(10, 'Subscriptions', 6),
            buy(200, 'Debt Payment', 5), buy(200, 'Debt Payment', 6), buy(100, 'Savings', 5), buy(100, 'Savings', 6),
            buy(50, 'Adjustment', 5), buy(50, 'Adjustment', 6), buy(40, 'Manual Stash', 5), buy(40, 'Goal', 6),
            buy(9, 'Other', 5), buy(9, 'Other', 6), buy(9, 'Health', 5), buy(9, 'Health', 6),
        ];
        expect(easiestCut(rows, 10, NOW, 'GBP')).toBeNull();
    });

    it('counts only the last 30 local days, countable rows and home-currency rows', () => {
        const old = [buy(14, 'Food', 31), buy(14, 'Food', 40)];
        expect(easiestCut(old, 10, NOW)).toBeNull();
        const edge = [buy(14, 'Food', 30), buy(14, 'Food', 29)];
        expect(easiestCut(edge, 10, NOW)).toEqual({ category: 'Food', count: 1, typical: 14 });
        const foreign = [
            buy(14, 'Food', 2, { bank_account_id: 'b', currency_code: 'EUR' }),
            buy(14, 'Food', 3, { bank_account_id: 'b', currency_code: 'EUR' }),
        ];
        expect(easiestCut(foreign, 10, NOW, 'GBP')).toBeNull();
        const excluded = [buy(14, 'Food', 2, { exclude_from_budget: true } as Partial<SafeToSpendTxn>), buy(14, 'Food', 3, { exclude_from_budget: true } as Partial<SafeToSpendTxn>)];
        expect(easiestCut(excluded, 10, NOW)).toBeNull();
        const billed = [
            buy(14, 'Food', 2, { description: 'Gym – auto-billed subscription' }),
            buy(14, 'Food', 3, { description: 'Gym – auto-billed subscription' }),
        ];
        expect(easiestCut(billed, 10, NOW)).toBeNull();
    });

    it('no overspend, no tip', () => {
        expect(easiestCut(takeaways, 0, NOW)).toBeNull();
        expect(easiestCut([], 10, NOW)).toBeNull();
        expect(easiestCut(null, 10, NOW)).toBeNull();
    });
});

describe('discretionarySpendByDay / userLoggedSpendByDay', () => {
    const netflix: SafeToSpendSubscription = {
        merchant: 'Netflix', amount: 12, cycle: 'monthly', billing_day: 18, next_billing_date: '2026-10-18', is_active: true,
    };
    const txns: SafeToSpendTxn[] = [
        spendOn(17, 12, 7, { merchant: 'Netflix', description: 'Netflix – auto-billed subscription' }),
        spendOn(17, 9, 13),
        spendOn(17, 6, 19),
        spendOn(16, 25, 12),
        { amount: 100, category: 'Income', created_at: day(17, 8) },
        spendOn(17, 40, 14, { bank_account_id: 'b', currency_code: 'EUR' }),
        spendOn(15, 99, 12, { category: 'Adjustment' }),
    ];

    it('is the engine\'s own todaySpending rule per day: countable home spend minus tracked subscription charges', () => {
        const byDay = discretionarySpendByDay(txns, [netflix], 'GBP', day(10), day(17));
        expect(byDay[key(17)]).toBeCloseTo(15, 8);        // £12 Netflix absorbed; £9 + £6 stays
        expect(byDay[key(16)]).toBeCloseTo(25, 8);
        expect(byDay[key(15)]).toBeUndefined();            // an Adjustment is not spend
    });

    it('can never disagree with the engine\'s todaySpending', () => {
        for (const subs of [[netflix], []]) {
            const r = derive(17, { transactions: txns, subscriptions: subs }, 22);
            const byDay = discretionarySpendByDay(txns, subs, 'GBP', day(17), day(17));
            expect(byDay[key(17)] ?? 0).toBeCloseTo(r.todaySpending, 8);
        }
    });

    it('respects the window, and has no upper bound when none is given', () => {
        const later = [...txns, spendOn(19, 7, 12)];
        expect(Object.keys(discretionarySpendByDay(later, [], 'GBP', day(16))).sort()).toEqual([key(16), key(17), key(19)].sort());
        expect(Object.keys(discretionarySpendByDay(later, [], 'GBP', day(17))).sort()).toEqual([key(17), key(19)].sort());
        expect(Object.keys(discretionarySpendByDay(later, [], 'GBP', day(17), day(17)))).toEqual([key(17)]);
    });

    it('a linked foreign-currency row is not home spend; a manual row always is', () => {
        const rows = [spendOn(17, 40, 14, { bank_account_id: 'b', currency_code: 'EUR' }), spendOn(17, 3, 15, { currency_code: 'EUR' })];
        expect(discretionarySpendByDay(rows, [], 'GBP', day(17))[key(17)]).toBe(3);
        expect(discretionarySpendByDay(rows, [], null, day(17))[key(17)]).toBe(43);
    });

    it('userLoggedSpendByDay: what the USER logged (auto-billed rows and tracked charges are not logging)', () => {
        const rows: SafeToSpendTxn[] = [
            spendOn(17, 12, 7, { merchant: 'Netflix', description: 'Netflix – auto-billed subscription' }),
            spendOn(16, 4, 12),
        ];
        const logged = userLoggedSpendByDay(rows, [netflix], 'GBP', day(10), day(17));
        expect(logged[key(17)] ?? 0).toBe(0);
        expect(logged[key(16)]).toBe(4);
    });
});

describe('rows', () => {
    const raw = (over: Record<string, unknown> = {}) => ({
        id: 'a', kind: 'big_day', day: '2026-09-20', ends_on: null, amount: '60.00', daily_amount: '27.5', normal_daily: 30,
        label: '  Night out ', currency_code: 'GBP', source: 'atlas', status: 'active',
        created_at: '2026-09-18T10:00:00Z', updated_at: '2026-09-18T10:00:00Z', ...over,
    });

    it('coerces PostgREST numeric strings and trims the label', () => {
        expect(normalizeSpendPlanRow(raw())).toMatchObject({
            id: 'a', kind: 'big_day', day: '2026-09-20', ends_on: null, amount: 60, daily_amount: 27.5, normal_daily: 30,
            label: 'Night out', currency_code: 'GBP', source: 'atlas', status: 'active',
        });
    });

    it('drops rows it cannot use, and defaults an unknown source/status', () => {
        for (const bad of [null, 'x', raw({ id: undefined }), raw({ kind: 'weekend' }), raw({ day: 'nope' }), raw({ amount: 'abc' }), raw({ day: '2026-02-30' })]) {
            expect(normalizeSpendPlanRow(bad)).toBeNull();
        }
        expect(normalizeSpendPlanRow(raw({ source: 'robot', status: 'weird', label: '   ' }))).toMatchObject({ source: 'manual', status: 'active', label: null });
    });

    it('cleanPlanLabel trims, collapses whitespace, caps at 60 characters and nulls an empty one', () => {
        expect(cleanPlanLabel('  Night   out  ')).toBe('Night out');
        expect(cleanPlanLabel('   ')).toBeNull();
        expect(cleanPlanLabel(null)).toBeNull();
        expect(Array.from(cleanPlanLabel('x'.repeat(80)) as string)).toHaveLength(60);
        expect(Array.from(cleanPlanLabel('🎉'.repeat(80)) as string)).toHaveLength(60);
    });

    const rows: SpendPlanRow[] = [
        normalizeSpendPlanRow(raw({ id: 'gbp-active', day: key(20) })) as SpendPlanRow,
        normalizeSpendPlanRow(raw({ id: 'eur', day: key(21), currency_code: 'EUR' })) as SpendPlanRow,
        normalizeSpendPlanRow(raw({ id: 'cancelled', day: key(22), status: 'cancelled' })) as SpendPlanRow,
        normalizeSpendPlanRow(raw({ id: 'yesterday', day: key(16), amount: 40 })) as SpendPlanRow,
        normalizeSpendPlanRow(raw({ id: 'c-old', kind: 'comeback', day: key(5), ends_on: key(9), created_at: '2026-09-05T10:00:00Z' })) as SpendPlanRow,
        normalizeSpendPlanRow(raw({ id: 'c-new', kind: 'comeback', day: key(12), ends_on: key(29), created_at: '2026-09-12T10:00:00Z' })) as SpendPlanRow,
        normalizeSpendPlanRow(raw({ id: 'c-done', kind: 'comeback', day: key(15), ends_on: key(29), status: 'done' })) as SpendPlanRow,
    ];

    it('plannedDaysFromRows: ACTIVE big days in the home currency only', () => {
        expect(plannedDaysFromRows(rows, 'GBP').map(p => p.id).sort()).toEqual(['gbp-active', 'yesterday']);
        expect(plannedDaysFromRows(rows, 'gbp')).toHaveLength(2);
        // An unknown home currency excludes nothing (same rule as isForeignLinkedTxn).
        expect(plannedDaysFromRows(rows, null).map(p => p.id).sort()).toEqual(['eur', 'gbp-active', 'yesterday']);
        expect(plannedDaysFromRows(null, 'GBP')).toEqual([]);
        expect(plannedDaysFromRows(rows, 'GBP')[0]).toEqual({ date: key(20), amount: 60, label: 'Night out', id: 'gbp-active' });
    });

    it('"the" comeback is the latest ACTIVE one; yesterday\'s big day is its own lookup', () => {
        expect(latestActiveComeback(rows)?.id).toBe('c-new');
        expect(latestActiveComeback([])).toBeNull();
        expect(yesterdayBigDayRow(rows, day(17))?.id).toBe('yesterday');
        expect(yesterdayBigDayRow(rows, day(18))).toBeNull();
    });

    it('spendPlansSinceKey is 40 calendar days back, across the clock change too', () => {
        expect(spendPlansSinceKey(new Date(2026, 8, 18, 12))).toBe('2026-08-09');
        expect(spendPlansSinceKey(new Date(2026, 9, 25, 12))).toBe('2026-09-15');
        expect(spendPlansSinceKey(new Date(2026, 9, 26, 0, 30))).toBe('2026-09-16');
        expect(spendPlansSinceKey(new Date(2026, 10, 3, 0, 30))).toBe('2026-09-24');
    });
});

describe('planHistoryNeedFrom', () => {
    const r = (over: Partial<SpendPlanRow>): SpendPlanRow => ({
        id: 'x', kind: 'big_day', day: key(20), ends_on: null, amount: 60, daily_amount: null, normal_daily: null,
        label: null, currency_code: 'GBP', source: 'manual', status: 'active', ...over,
    });
    const now = day(20, 9);

    it('null with nothing that reads older days', () => {
        expect(planHistoryNeedFrom([], now)).toBeNull();
        expect(planHistoryNeedFrom(null, now)).toBeNull();
        expect(planHistoryNeedFrom([r({ day: key(25) })], now)).toBeNull();                   // a plan ahead is not history
    });

    it('the active comeback\'s first day, at local midnight', () => {
        const d = planHistoryNeedFrom([r({ kind: 'comeback', day: key(12), ends_on: key(29), daily_amount: 20 })], now);
        expect(d).toEqual(new Date(2026, 8, 13));
    });

    it('yesterday when a big day was planned for it', () => {
        expect(planHistoryNeedFrom([r({ day: key(19) })], now)).toEqual(new Date(2026, 8, 20));
    });

    it('the earlier of the two, and only ACTIVE rows count', () => {
        const comeback = r({ id: 'c', kind: 'comeback', day: key(15), ends_on: key(29), daily_amount: 20 });
        const yesterday = r({ id: 'y', day: key(19) });
        expect(planHistoryNeedFrom([yesterday, comeback], now)).toEqual(new Date(2026, 8, 16));
        expect(planHistoryNeedFrom([yesterday, { ...comeback, status: 'done' }], now)).toEqual(new Date(2026, 8, 20));
    });
});

describe('buildPlanState', () => {
    const sub = { merchant: 'Netflix', amount: 12, cycle: 'monthly', billing_day: 20, next_billing_date: '2026-09-20', is_active: true };
    const rows = (over: Partial<SpendPlanRow>[]): SpendPlanRow[] => over.map((o, i) => ({
        id: `r${i}`, kind: 'big_day', day: key(20), ends_on: null, amount: 60, daily_amount: null, normal_daily: null,
        label: 'Night out', currency_code: 'GBP', source: 'manual', status: 'active', ...o,
    }));

    it('the morning after a planned day: spend, logging and the linked-cash flag decide the line', () => {
        const planRows = rows([{ day: key(16), amount: 40 }]);
        const now = day(17, 9);
        const base = (transactions: SafeToSpendTxn[], hasLinkedCash: boolean) => {
            const result = derive(17, { transactions, plannedDays: plannedDaysFromRows(planRows, 'GBP') }, 9);
            return buildPlanState({ result, rows: planRows, transactions, subscriptions: [sub], homeCurrency: 'GBP', hasLinkedCash, now });
        };
        expect(base([spendOn(16, 31, 22)], false).yesterdayBigDayResult).toEqual({ kind: 'under', spent: 31, diff: 9 });
        expect(base([spendOn(16, 52, 22)], false).yesterdayBigDayResult).toEqual({ kind: 'over', spent: 52, diff: 12 });
        expect(base([], false).yesterdayBigDayResult).toEqual({ kind: 'ask', spent: 0, diff: 0 });
        expect(base([], true).yesterdayBigDayResult).toEqual({ kind: 'under', spent: 0, diff: 40 });
        expect(base([], false).yesterdayBigDay?.id).toBe('r0');
    });

    it('an active comeback carries its replay; today over carries the offer with its tip', () => {
        const planRows = rows([{ kind: 'comeback', day: key(18), ends_on: key(29), amount: 15, daily_amount: 28.75, label: null }]);
        const other = { category: 'Other' };
        const txns: SafeToSpendTxn[] = [
            spendOn(17, 45, 12, other), spendOn(18, 28.75, 12, other),
            spendOn(10, 14, 12, { merchant: 'Deliveroo' }), spendOn(12, 14, 12, { merchant: 'Deliveroo' }),
        ];
        const now = day(19, 20);
        const withToday = [...txns, spendOn(19, 40, 18, other)];
        const result = derive(19, { transactions: withToday }, 20);
        const state = buildPlanState({
            result, rows: planRows, transactions: withToday, subscriptions: [], homeCurrency: 'GBP',
            hasLinkedCash: false, now,
        });
        expect(state.supported).toBe(true);
        expect(state.activeComeback?.id).toBe('r0');
        expect(state.comebackProgress).toMatchObject({ started: true, dayIndex: 2, totalDays: 12, kept: 1, missed: 0 });
        expect(state.comebackProgress?.dots.slice(0, 2)).toEqual(['kept', 'over']);   // 40 > today's allowance
        expect(state.comebackOffer).not.toBeNull();
        expect(state.comebackOffer?.over).toBeGreaterThan(0);
        expect(state.comebackOffer?.cut).toEqual({ category: 'Food', count: 1, typical: 14 });
    });

    // Stress B3: planning a night out mid-comeback must not turn the days already kept into misses.
    it('a big day made today does not re-judge the comeback days before it existed', () => {
        const other = { category: 'Other' };
        const txns: SafeToSpendTxn[] = [18, 19, 20].map(k => spendOn(k, 28.75, 12, other));
        const now = day(21, 9);
        const build = (madeAt: string | null) => {
            const planRows = rows([
                { kind: 'comeback', day: key(18), ends_on: key(29), amount: 15, daily_amount: 28.75, label: null },
                { id: 'night', day: key(25), amount: 60, created_at: madeAt },
            ]);
            const result = derive(21, { transactions: txns, plannedDays: plannedDaysFromRows(planRows, 'GBP') }, 9);
            return buildPlanState({ result, rows: planRows, transactions: txns, subscriptions: [], homeCurrency: 'GBP', hasLinkedCash: false, now });
        };
        // Made this morning (the 21st): the 18th-20th predate it.
        expect(build(day(21, 8).toISOString()).comebackProgress).toMatchObject({ kept: 3, missed: 0 });
        // No creation time on the row (a cached snapshot): the old, retroactive reading.
        expect(build(null).comebackProgress).toMatchObject({ kept: 0, missed: 3 });
    });

    // The comeback began on day 18 (a window that starts later, e.g. the 1st of the month, never
    // fetched its first days): the older rows are passed separately and read like any others.
    describe('olderTransactions / historyComplete: days before the caller\'s window', () => {
        const planRows = rows([{ kind: 'comeback', day: key(18), ends_on: key(29), amount: 15, daily_amount: 28.75, label: null }]);
        const now = day(20, 9);
        const older = [spendOn(18, 45, 12, { category: 'Other' })];          // the comeback's first day: £45 against ~£28.75
        const inWindow = [spendOn(19, 10, 12, { category: 'Other' })];
        const build = (extra: Record<string, unknown>) => {
            const result = derive(20, { transactions: inWindow }, 9);
            return buildPlanState({ result, rows: planRows, transactions: inWindow, subscriptions: [], homeCurrency: 'GBP', hasLinkedCash: false, now, ...extra });
        };

        it('without them the unread first day counts as £0 and kept (the bug this fixes)', () => {
            expect(build({}).comebackProgress).toMatchObject({ kept: 2, missed: 0 });
        });

        it('with them the first day is the day it was: missed, and the dots say so', () => {
            const state = build({ olderTransactions: older });
            expect(state.comebackProgress).toMatchObject({ kept: 1, missed: 1 });
            expect(state.comebackProgress?.dots.slice(0, 3)).toEqual(['over', 'kept', 'today']);
            expect(state.comebackProgress?.tallyKnown).toBeUndefined();
        });

        it('historyComplete: false withholds the tally (0 / 0 / no dots), keeps the day count, and never guesses', () => {
            const state = build({ olderTransactions: [], historyComplete: false });
            expect(state.comebackProgress).toMatchObject({ started: true, dayIndex: 3, totalDays: 12, kept: 0, missed: 0, dots: [], tallyKnown: false });
        });

        it('historyComplete: false also withholds yesterday\'s big-day result (its spend may be unread)', () => {
            const yRows = rows([{ day: key(19), amount: 40 }]);
            const result = derive(20, { transactions: [], plannedDays: plannedDaysFromRows(yRows, 'GBP') }, 9);
            const args = { result, rows: yRows, transactions: [] as SafeToSpendTxn[], subscriptions: [], homeCurrency: 'GBP', hasLinkedCash: true, now };
            expect(buildPlanState(args).yesterdayBigDayResult).toEqual({ kind: 'under', spent: 0, diff: 40 });
            expect(buildPlanState({ ...args, historyComplete: false }).yesterdayBigDayResult).toBeNull();
            expect(buildPlanState({ ...args, historyComplete: false }).yesterdayBigDay?.id).toBe('r0');
        });
    });

    it('carries the engine\'s plan numbers through and flags stretch mode as unsupported', () => {
        const planned = plannedDaysFromRows(rows([{ day: key(20) }]), 'GBP');
        const result = derive(17, { plannedDays: planned });
        const state = buildPlanState({ result, rows: rows([{ day: key(20) }]), transactions: [], subscriptions: [], homeCurrency: 'GBP', hasLinkedCash: false, now: day(17) });
        expect(state).toMatchObject({ supported: true, allowanceWithoutPlans: result.allowanceWithoutPlans, planAdjustment: result.planAdjustment, planShortfall: 0 });
        expect(state.plansAhead.map(p => p.amount)).toEqual([60]);
        expect(state.comebackOffer).toBeNull();
        expect(state.activeComeback).toBeNull();

        const stretch = { pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0 } as SafeToSpendProfile;
        const sResult = derive(17, { profile: stretch, walletBalance: 300, liquidCash: 300 });
        expect(buildPlanState({ result: sResult, rows: [], transactions: [], subscriptions: [], homeCurrency: 'GBP', hasLinkedCash: false, now: day(17) }).supported).toBe(false);
    });
});

describe('25 Oct 2026 (a 25-hour day)', () => {
    const dstProfile: SafeToSpendProfile = { ...profile, next_payday: '2026-11-01' };
    const at = (m: number, d: number, h = 12) => new Date(2026, m, d, h);
    const k = (m: number, d: number) => dayKeyFromNumber(localDayNumber(at(m, d)));

    it('window keys, preview and offer count whole calendar days across the change', () => {
        const now = at(9, 20);
        const r = deriveSafeToSpend({ profile: dstProfile, transactions: [], totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', now });
        expect(r.payCycle.daysRemaining).toBe(12);
        const keys = planWindowDayKeys(now, r.payCycle.daysRemaining);
        expect(keys[0]).toBe('2026-10-20');
        expect(keys.at(-1)).toBe('2026-10-31');
        expect(keys).toContain('2026-10-25');
        expect(keys).toContain('2026-10-26');
        expect(keys).toHaveLength(12);
        expect(previewPlannedDay(r, '2026-10-31', 50, [], { now }).inWindow).toBe(true);
        expect(previewPlannedDay(r, '2026-11-01', 50, [], { now }).inWindow).toBe(false);
        const over = deriveSafeToSpend({
            profile: dstProfile, transactions: [{ amount: -80, category: 'Food', created_at: at(9, 20, 18) }], totalLocked: 0, walletBalance: 0,
            homeCurrency: 'GBP', now: at(9, 20, 20),
        });
        const offer = comebackOffer(over, { now: at(9, 20, 20) })!;
        expect(offer.days).toBe(11);
        expect(offer.startDay).toBe('2026-10-21');
        expect(offer.endsOn).toBe('2026-10-31');
    });

    it('a comeback that straddles the change replays 12 days, the change day included', () => {
        const row = { day: '2026-10-21', ends_on: '2026-10-31', daily_amount: 10 };
        const p = comebackProgress(row, {}, k(9, 26), 10, []);
        expect(p.totalDays).toBe(11);
        expect(p.dayIndex).toBe(6);                 // 21, 22, 23, 24, 25, 26
        expect(p.dots.filter(d => d === 'kept')).toHaveLength(5);
        const done = comebackProgress(row, {}, '2026-11-01', 10, []);
        expect(done).toMatchObject({ finished: true, finishedYesterday: true, totalDays: 11 });
    });
});
