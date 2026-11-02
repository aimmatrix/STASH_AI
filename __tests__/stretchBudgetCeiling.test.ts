/**
 * Stretch mode (irregular pay, no income estimate) spreads cash over a rolling
 * horizon. A monthly budget the user set must still cap the daily figure: the
 * 2 Nov 2026 audit found a £359.56/month budget with £5,000 cash and a 19-day
 * horizon showing £263.16/day.
 */
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { deriveSafeToSpend, type SafeToSpendProfile } from '../lib/safeToSpend';

const now = new Date(2026, 10, 2, 12, 0, 0);
const stretch = (over: Partial<SafeToSpendProfile> = {}): SafeToSpendProfile => ({
    pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0, stretch_horizon_days: 19, ...over,
});
const run = (profile: SafeToSpendProfile, cash: number) => deriveSafeToSpend({
    profile, transactions: [], totalLocked: 0, walletBalance: cash, liquidCash: cash, homeCurrency: 'GBP', now,
});

describe('stretch mode respects the monthly budget', () => {
    it('caps the daily figure at the budget pace when cash alone would allow more', () => {
        const r = run(stretch({ monthly_budget: 359.56 }), 5000);
        expect(r.isStretchMode).toBe(true);
        expect(r.dailyAllowance).toBeCloseTo((359.56 * 12) / 365, 6);
        expect(r.limitingConstraint).toBe('budget');
        expect(r.projectedTomorrowAllowance ?? 0).toBeLessThanOrEqual((359.56 * 12) / 365 + 1e-9);
    });

    it('lets cash win when cash is the tighter limit', () => {
        const r = run(stretch({ monthly_budget: 3000, stretch_horizon_days: 30 }), 300);
        expect(r.dailyAllowance).toBeCloseTo(10, 6);
        expect(r.limitingConstraint).toBe('cash');
    });

    it('is unchanged with no budget set', () => {
        const r = run(stretch({ monthly_budget: 0 }), 5000);
        expect(r.dailyAllowance).toBeCloseTo(5000 / 19, 6);
        expect(r.limitingConstraint).toBe('cash');
    });
});
