import {
    computeDayPulse,
    computeGoalsMomentum,
    typicalDailyFromBaselines,
} from '../lib/moneyFormPulse';

describe('computeDayPulse', () => {
    it('scores 100 with nothing spent against an allowance', () => {
        const p = computeDayPulse({ todaySpending: 0, dailyAllowance: 40, typicalDailySpend: 0 });
        expect(p.score).toBe(100);
        expect(p.status).toBe('fresh');
        expect(p.reference).toBe('allowance');
        expect(p.remaining).toBe(40);
        expect(p.pctUsed).toBe(0);
    });

    it('scores 70 at exactly the allowance — using it is not a failure', () => {
        const p = computeDayPulse({ todaySpending: 40, dailyAllowance: 40, typicalDailySpend: 0 });
        expect(p.score).toBe(70);
        expect(p.status).toBe('onTrack');
        expect(p.remaining).toBe(0);
    });

    it('interpolates linearly inside the allowance', () => {
        const p = computeDayPulse({ todaySpending: 20, dailyAllowance: 40, typicalDailySpend: 0 });
        expect(p.score).toBe(85); // 100 - 0.5 * 30
        expect(p.status).toBe('onTrack');
        expect(p.remaining).toBe(20);
    });

    it('drops to 40 at 1.5x and flags stretched', () => {
        const p = computeDayPulse({ todaySpending: 60, dailyAllowance: 40, typicalDailySpend: 0 });
        expect(p.score).toBe(40);
        expect(p.status).toBe('stretched');
        expect(p.remaining).toBe(0);
    });

    it('bottoms out at 0 from 2.5x onward and flags over', () => {
        const at25 = computeDayPulse({ todaySpending: 100, dailyAllowance: 40, typicalDailySpend: 0 });
        expect(at25.score).toBe(0);
        expect(at25.status).toBe('over');
        const beyond = computeDayPulse({ todaySpending: 400, dailyAllowance: 40, typicalDailySpend: 0 });
        expect(beyond.score).toBe(0);
        expect(beyond.status).toBe('over');
    });

    it('falls back to typical daily spend when there is no allowance', () => {
        const p = computeDayPulse({ todaySpending: 10, dailyAllowance: 0, typicalDailySpend: 20 });
        expect(p.reference).toBe('typical');
        expect(p.score).toBe(85);
        expect(p.remaining).toBe(10);
    });

    it('prefers the allowance over the typical reference', () => {
        const p = computeDayPulse({ todaySpending: 10, dailyAllowance: 40, typicalDailySpend: 20 });
        expect(p.reference).toBe('allowance');
        expect(p.pctUsed).toBeCloseTo(0.25);
    });

    it('returns a null score with no reference at all', () => {
        const p = computeDayPulse({ todaySpending: 12, dailyAllowance: 0, typicalDailySpend: 0 });
        expect(p.score).toBeNull();
        expect(p.pctUsed).toBeNull();
        expect(p.remaining).toBeNull();
        expect(p.reference).toBeNull();
        expect(p.spent).toBe(12);
    });

    it('sanitizes negative and non-finite inputs to zero', () => {
        const p = computeDayPulse({ todaySpending: -5, dailyAllowance: NaN, typicalDailySpend: Infinity });
        expect(p.spent).toBe(0);
        expect(p.score).toBeNull();
    });
});

describe('typicalDailyFromBaselines', () => {
    it('spreads the summed monthly baselines over an average month', () => {
        expect(typicalDailyFromBaselines([
            { mean_monthly: 300 },
            { mean_monthly: 308.8 },
        ])).toBeCloseTo(20, 5);
    });

    it('ignores negative baselines and handles empty input', () => {
        expect(typicalDailyFromBaselines([])).toBe(0);
        expect(typicalDailyFromBaselines([{ mean_monthly: -100 }])).toBe(0);
    });
});

describe('computeGoalsMomentum', () => {
    const goal = (over: Record<string, unknown>) => ({
        name: 'Trip',
        emoji: '✈️',
        target_amount: 1000,
        current_amount: 250,
        is_top_goal: false,
        completed_at: null,
        currency_code: 'GBP',
        ...over,
    });

    it('sums saved/target across active goals and clamps pct', () => {
        const m = computeGoalsMomentum([
            goal({}),
            goal({ name: 'Car', current_amount: 750 }),
        ], 'GBP');
        expect(m).not.toBeNull();
        expect(m!.activeCount).toBe(2);
        expect(m!.totalSaved).toBe(1000);
        expect(m!.totalTarget).toBe(2000);
        expect(m!.pct).toBeCloseTo(0.5);
    });

    it('returns null with no active goals', () => {
        expect(computeGoalsMomentum([], 'GBP')).toBeNull();
        expect(computeGoalsMomentum([goal({ completed_at: '2026-01-01' })], 'GBP')).toBeNull();
        expect(computeGoalsMomentum([goal({ target_amount: 0 })], 'GBP')).toBeNull();
    });

    it('returns null when every active goal is in another currency', () => {
        expect(computeGoalsMomentum([
            goal({ currency_code: 'USD' }),
            goal({ name: 'EU trip', currency_code: 'EUR' }),
        ], 'GBP')).toBeNull();
    });

    it('prefers the pinned top goal, else the furthest-along goal', () => {
        const pinned = computeGoalsMomentum([
            goal({ name: 'Far', current_amount: 900 }),
            goal({ name: 'Pinned', is_top_goal: true, current_amount: 100 }),
        ], 'GBP');
        expect(pinned!.topGoal!.name).toBe('Pinned');

        const unpinned = computeGoalsMomentum([
            goal({ name: 'Near', current_amount: 100 }),
            goal({ name: 'Far', current_amount: 900 }),
        ], 'GBP');
        expect(unpinned!.topGoal!.name).toBe('Far');
        expect(unpinned!.topGoal!.pct).toBeCloseTo(0.9);
    });

    it('excludes other-currency goals from the sums but reports them', () => {
        const m = computeGoalsMomentum([
            goal({}),
            goal({ name: 'US trip', currency_code: 'USD', current_amount: 5000 }),
        ], 'GBP');
        expect(m!.activeCount).toBe(1);
        expect(m!.totalSaved).toBe(250);
        expect(m!.otherCurrencyCount).toBe(1);
    });

    it('counts goals with no currency code as home-currency goals', () => {
        const m = computeGoalsMomentum([goal({ currency_code: null })], 'GBP');
        expect(m!.activeCount).toBe(1);
    });

    it('caps a goal saved past its target at 100% progress', () => {
        const m = computeGoalsMomentum([goal({ current_amount: 1500 })], 'GBP');
        expect(m!.topGoal!.pct).toBe(1);
        expect(m!.pct).toBe(1);
    });
});
