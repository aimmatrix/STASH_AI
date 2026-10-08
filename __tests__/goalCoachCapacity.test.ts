/**
 * lib/goalCoach/capacity.ts — capacity from one pay cycle, never from
 * "safe-to-spend × 30" or a percentage of income.
 */
import {
    affordableContributionMinor,
    estimateCapacity,
    planFits,
    roundDownFriendly,
    type CapacityInputs,
} from '../lib/goalCoach/capacity';

const base: CapacityInputs = {
    homeCurrency: 'GBP',
    goalCurrency: 'GBP',
    dataAvailable: true,
    isStretchMode: false,
    payCadence: 'monthly',
    monthlyIncome: 2000,
    monthlyBudget: null,
    cycleDaysTotal: 30,
    daysRemaining: 16, // 14 days of evidence
    billsThisCycle: 800,
    upcomingBillsReserve: 200,
    cycleSpent: 1020, // 600 bills posted + 420 living over 14 days = £30/day
    todaySpending: 0,
    pacingMode: 'normal',
    startOfDayLiquid: 1500,
    otherGoalHoldsThisCycle: 0,
};

describe('estimateCapacity', () => {
    it('subtracts bills, observed living costs, other goals and a buffer from the cycle basis', () => {
        const cap = estimateCapacity(base);
        expect(cap.status).toBe('known');
        if (cap.status !== 'known') throw new Error('unreachable');
        expect(cap.breakdown).toMatchObject({
            basis: 'income',
            basisMinor: 200000,
            billsMinor: 80000,
            livingMinor: 90000, // £30/day × 30
            bufferMinor: 20000,
            spareMinor: 10000, // £100 this cycle
        });
        // Cash to payday: 1500 − 200 bills due − £30 × 16 days = £820
        expect(cap.cashTightMinor).toBe(82000);
    });

    it('does not count this goal as a commitment but does count other goals', () => {
        const cap = estimateCapacity({ ...base, otherGoalHoldsThisCycle: 60 });
        if (cap.status !== 'known') throw new Error('expected known');
        expect(cap.breakdown.spareMinor).toBe(4000);
    });

    it('uses the smaller of income and budget', () => {
        const cap = estimateCapacity({ ...base, monthlyBudget: 1900 });
        if (cap.status !== 'known') throw new Error('expected known');
        expect(cap.breakdown.basis).toBe('budget');
        expect(cap.breakdown.basisMinor).toBe(190000);
    });

    it('reports no room (not a token amount) when the cycle is fully used', () => {
        expect(estimateCapacity({ ...base, monthlyIncome: 1800 }).status).toBe('none');
    });

    it('is unknown, never zero or unlimited, when the evidence is missing', () => {
        expect(estimateCapacity({ ...base, isStretchMode: true })).toEqual({ status: 'unknown', reason: 'irregular_income' });
        expect(estimateCapacity({ ...base, monthlyIncome: null })).toEqual({ status: 'unknown', reason: 'no_income_or_budget' });
        expect(estimateCapacity({ ...base, daysRemaining: 26 })).toEqual({ status: 'unknown', reason: 'not_enough_history' });
        expect(estimateCapacity({ ...base, pacingMode: 'partial' })).toEqual({ status: 'unknown', reason: 'unlogged_days' });
        expect(estimateCapacity({ ...base, goalCurrency: 'EUR' })).toEqual({ status: 'unknown', reason: 'foreign_currency' });
        expect(estimateCapacity({ ...base, dataAvailable: false })).toEqual({ status: 'unknown', reason: 'data_unavailable' });
    });

    it('ignores a huge daily allowance: capacity comes from the whole cycle, not one day × 30', () => {
        // Nothing in the inputs is a daily allowance; doubling startOfDayLiquid
        // (cash) changes the cash check but never the recurring spare.
        const a = estimateCapacity(base);
        const b = estimateCapacity({ ...base, startOfDayLiquid: 30000 });
        if (a.status !== 'known' || b.status !== 'known') throw new Error('expected known');
        expect(b.breakdown.spareMinor).toBe(a.breakdown.spareMinor);
    });
});

describe('affordableContributionMinor', () => {
    const cap = estimateCapacity(base); // £100 spare over 30 days

    it('spreads the cycle spare over the cadence and rounds DOWN to a friendly amount', () => {
        // 100 / 30 × 7 = 23.33 → £20
        expect(affordableContributionMinor({ capacity: cap, cadence: 'weekly', currency: 'GBP', remainingMinor: 100000 })).toBe(2000);
        // monthly: 100/30 × 30.44 = 101.4 → £100
        expect(affordableContributionMinor({ capacity: cap, cadence: 'monthly', currency: 'GBP', remainingMinor: 100000 })).toBe(10000);
    });

    it('never suggests more than the goal or the date needs', () => {
        expect(affordableContributionMinor({ capacity: cap, cadence: 'weekly', currency: 'GBP', remainingMinor: 1500 })).toBe(1500);
        expect(affordableContributionMinor({ capacity: cap, cadence: 'weekly', currency: 'GBP', remainingMinor: 100000, requiredPerContributionMinor: 1200 })).toBe(1200);
    });

    it('returns null for unknown capacity or a when-paid trigger', () => {
        expect(affordableContributionMinor({ capacity: { status: 'unknown', reason: 'irregular_income' }, cadence: 'weekly', currency: 'GBP', remainingMinor: 100 })).toBeNull();
        expect(affordableContributionMinor({ capacity: cap, cadence: 'when_paid', currency: 'GBP', remainingMinor: 100000 })).toBeNull();
    });
});

describe('planFits / roundDownFriendly', () => {
    it('labels a too-large plan and leaves unknown as unknown', () => {
        const cap = estimateCapacity(base);
        expect(planFits({ capacity: cap, cadence: 'weekly', amountMinor: 2000 })).toBe('fits');
        expect(planFits({ capacity: cap, cadence: 'weekly', amountMinor: 6000 })).toBe('too_much');
        expect(planFits({ capacity: { status: 'unknown', reason: 'not_enough_history' }, cadence: 'weekly', amountMinor: 1 })).toBe('unknown');
    });

    it('rounds down by sensible steps', () => {
        expect(roundDownFriendly(1999, 'GBP')).toBe(1900);
        expect(roundDownFriendly(2333, 'GBP')).toBe(2000);
        expect(roundDownFriendly(23999, 'GBP')).toBe(23000);
        expect(roundDownFriendly(99, 'GBP')).toBe(0);
    });
});
