/**
 * lib/goalCoach/money.ts — the plan review shows EXACTLY what the dashboard
 * will apply, because it runs the dashboard's own engine with the draft on.
 */
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));

import { capacityForGoal, planImpact } from '../lib/goalCoach/money';
import { computeSafeToSpend, type LoadedSafeToSpendInputs } from '../lib/safeToSpendInputs';
import { heldPerDayByGoal } from '../lib/goalReserve';
import type { SafeToSpendProfile } from '../lib/safeToSpend';

const NOW = new Date(2026, 7, 10, 12, 0, 0); // 10 Aug 2026, cycle from 28 Jul

const profile: SafeToSpendProfile = {
    monthly_budget: 1500,
    monthly_income: 2000,
    pay_frequency: 'monthly',
    pay_day: 28,
    next_payday: '2026-08-28',
    working_days_only: false,
};

// £20 logged every day of the cycle so far, so the pace is "normal".
const transactions = Array.from({ length: 14 }, (_, i) => ({
    amount: -20,
    category: 'Food',
    created_at: new Date(2026, 6, 28 + i, 10, 0, 0),
}));

function inputs(over: Partial<LoadedSafeToSpendInputs> = {}): LoadedSafeToSpendInputs {
    return {
        profile,
        transactions,
        totalLocked: 0,
        walletBalance: 1200,
        liquidCash: 1200,
        homeCurrency: 'GBP',
        subscriptions: [],
        goals: [
            { id: 'trip', name: 'Trip', target_amount: 600, current_amount: 20, target_date: null, priority: 'medium', currency_code: 'GBP', created_at: '2026-07-01' },
            { id: 'bike', name: 'Bike', target_amount: 900, current_amount: 0, target_date: '2026-12-01', priority: 'high', currency_code: 'GBP', created_at: '2026-07-01' },
        ],
        goalContributions: [],
        reserveForTargets: true,
        ...over,
    } as LoadedSafeToSpendInputs;
}

describe('planImpact', () => {
    it('reports the same daily number the dashboard computes with the plan saved', () => {
        const draft = { amount: 20, cadence: 'weekly' as const, firstDueDate: '2026-08-10', acceptedDay: '2026-08-10' };
        const impact = planImpact(inputs(), 'trip', draft, NOW);
        expect(impact).not.toBeNull();

        // What the dashboard will show once the plan is accepted.
        const withPlan = inputs();
        withPlan.goals = withPlan.goals!.map((g) => (g.id === 'trip' ? { ...g, plan: draft } : g));
        const dashboard = computeSafeToSpend(withPlan, NOW);

        expect(impact!.dailyAfter).toBe(dashboard.dailyAllowance);
        // And the same weekly figure Home headlines.
        expect(impact!.weekLeftAfter).toBe(dashboard.weekly && !dashboard.weekly.noAllowance ? dashboard.weekly.left : null);
        expect(impact!.heldPerDayAfter).toBeCloseTo(heldPerDayByGoal(dashboard.goalReserve).trip, 10);
        // An undated goal held nothing before its plan; now it holds the plan.
        expect(impact!.heldPerDayBefore).toBe(0);
        expect(impact!.heldPerDayAfter).toBeGreaterThan(0);
        expect(impact!.dailyAfter).toBeLessThan(impact!.dailyBefore);
    });

    it('changes nothing in the daily number when the user switched goal holds off', () => {
        const draft = { amount: 20, cadence: 'weekly' as const, firstDueDate: '2026-08-10', acceptedDay: '2026-08-10' };
        const impact = planImpact(inputs({ reserveForTargets: false }), 'trip', draft, NOW);
        expect(impact!.reservesOff).toBe(true);
        expect(impact!.dailyAfter).toBe(impact!.dailyBefore);
    });

    it('a when-paid plan holds nothing', () => {
        const draft = { amount: 20, cadence: 'when_paid' as const, firstDueDate: null, acceptedDay: '2026-08-10' };
        const impact = planImpact(inputs(), 'trip', draft, NOW);
        expect(impact!.heldPerDayAfter).toBe(0);
        expect(impact!.dailyAfter).toBe(impact!.dailyBefore);
    });
});

describe('capacityForGoal', () => {
    it('counts other goals\' holds as commitments but never this goal\'s own', () => {
        const forTrip = capacityForGoal(inputs(), { id: 'trip', currency: 'GBP' }, NOW).capacity;
        const forBike = capacityForGoal(inputs(), { id: 'bike', currency: 'GBP' }, NOW).capacity;
        if (forTrip.status === 'unknown' || forBike.status === 'unknown') throw new Error(`expected known capacity, got ${JSON.stringify(forTrip)}`);
        // The bike's HIGH hold is a commitment when planning the trip...
        expect(forTrip.breakdown.otherGoalsMinor).toBeGreaterThan(0);
        // ...and the trip holds nothing yet, so the bike sees no other commitment.
        expect(forBike.breakdown.otherGoalsMinor).toBe(0);
        // Same pool, so the trip has less spare than the bike.
        expect(forTrip.breakdown.spareMinor).toBeLessThan(forBike.breakdown.spareMinor);
    });

    it('is unknown when the engine inputs could not be loaded', () => {
        expect(capacityForGoal(null, { id: 'trip', currency: 'GBP' }, NOW).capacity)
            .toEqual({ status: 'unknown', reason: 'data_unavailable' });
    });

    it('is unknown for a goal in another currency (never relabelled)', () => {
        expect(capacityForGoal(inputs(), { id: 'trip', currency: 'EUR' }, NOW).capacity)
            .toEqual({ status: 'unknown', reason: 'foreign_currency' });
    });
});
