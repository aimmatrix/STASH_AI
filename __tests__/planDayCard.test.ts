/**
 * lib/planDayCard.ts: what Atlas's plan_day card says and what "Plan it" writes.
 *
 *   planDayView        the card's states from ONE fresh check and previewPlannedDay
 *   samePlanDayView    the confirm's "are these the numbers the user saw?"
 *   loadPlanDayCheck   the fresh engine result (strict: a failed read throws)
 *
 * Numbers come from the same £900-a-month user as __tests__/spendPlansEngine.test.ts:
 * nothing logged is £30 a day, and from Fri 18 Sep there are 13 days to a 1 Oct payday
 * (pool £390). Plan £60 today and the other 12 days read £27.50; the most that can be
 * planned for a day is 390 − 12 × 15 = £210 (no other day below half its number).
 */

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn() } }));
const mockLoadActiveRunwayState = jest.fn();
jest.mock('../lib/runwayStore', () => ({
    loadActiveRunwayState: (...a: unknown[]) => mockLoadActiveRunwayState(...a),
}));
const mockLoadSafeToSpendInputs = jest.fn();
jest.mock('../lib/safeToSpendInputs', () => ({
    ...jest.requireActual('../lib/safeToSpendInputs'),
    loadSafeToSpendInputs: (...a: unknown[]) => mockLoadSafeToSpendInputs(...a),
}));

import { deriveSafeToSpend, type SafeToSpendProfile } from '../lib/safeToSpend';
import {
    loadPlanDayCheck,
    planDayView,
    samePlanDayView,
    type PlanDayCheck,
    type PlanDayReady,
    type PlanDayView,
} from '../lib/planDayCard';
import { dayKeyFromNumber, localDayNumber } from '../utils/calendarDays';

const NOW = new Date(2026, 8, 18, 12, 0, 0);
const key = (offset: number) => dayKeyFromNumber(localDayNumber(NOW) + offset);

const check = (over: Partial<PlanDayCheck> = {}): PlanDayCheck => ({
    now: NOW,
    supported: true,
    unsupportedReason: null,
    base: { allowanceWithoutPlans: 30, payCycle: { daysRemaining: 13 }, isStretchMode: false },
    plans: [],
    minorUnitFactor: 100,
    homeCurrency: 'GBP',
    ...over,
});
const ready = (view: PlanDayView): PlanDayReady => {
    if (view.kind !== 'ready') throw new Error(`expected a ready view, got ${view.kind}`);
    return view;
};

describe('planDayView: a plan that fits', () => {
    it('today £60 on a £30 day: the other 12 days read £27.50', () => {
        const v = ready(planDayView(check(), { date: key(0), amount: 60 }));
        expect(v).toMatchObject({
            date: key(0), amount: 60, requestedAmount: 60, capped: false, maxAmount: 210,
            normalDaily: 30, otherDays: 12, existingAmount: null, dayLabel: 'today',
        });
        expect(v.otherDaily).toBeCloseTo(27.5, 8);
    });

    it('labels the day Today (never "Tonight": the card is read in the morning too), Tomorrow or a date, by whole calendar days from the check\'s own now', () => {
        expect(ready(planDayView(check(), { date: key(0), amount: 40 })).dayLabel).toBe('today');
        expect(ready(planDayView(check(), { date: key(1), amount: 40 })).dayLabel).toBe('tomorrow');
        expect(ready(planDayView(check(), { date: key(2), amount: 40 })).dayLabel).toBe('date');
        expect(ready(planDayView(check(), { date: key(12), amount: 40 })).dayLabel).toBe('date');
    });

    it('a smaller day than usual is still a plan (£10 on a £30 day lifts the others)', () => {
        const v = ready(planDayView(check(), { date: key(3), amount: 10 }));
        expect(v.capped).toBe(false);
        expect(v.otherDaily).toBeCloseTo((390 - 10) / 12, 8);
    });

    it('re-planning a date that already has a plan replaces it: £30 → £60 never reads as £90', () => {
        const withExisting = check({ plans: [{ date: key(3), amount: 30, label: 'Night out' }] });
        const v = ready(planDayView(withExisting, { date: key(3), amount: 60 }));
        expect(v.existingAmount).toBe(30);
        expect(v.otherDays).toBe(12);
        expect(v.otherDaily).toBeCloseTo((390 - 60) / 12, 8);
        // And the room is the same as with no plan on that date.
        expect(v.maxAmount).toBe(ready(planDayView(check(), { date: key(3), amount: 60 })).maxAmount);
    });

    it('other plans shrink what the rest of the days read, and the room', () => {
        const v = ready(planDayView(check({ plans: [{ date: key(5), amount: 90, label: null }] }), { date: key(0), amount: 60 }));
        expect(v.otherDays).toBe(11);
        expect(v.otherDaily).toBeCloseTo((390 - 90 - 60) / 11, 8);
        // 390 − 90 − (13 − 1 − 1) × 15
        expect(v.maxAmount).toBe(135);
    });
});

describe('planDayView: over the room', () => {
    it('plans the most that fits, and says what that is; the lines are for the capped plan', () => {
        const v = ready(planDayView(check(), { date: key(0), amount: 500 }));
        expect(v).toMatchObject({ capped: true, requestedAmount: 500, amount: 210, maxAmount: 210 });
        // At the max every other day sits exactly on half its number.
        expect(v.otherDaily).toBeCloseTo(15, 8);
        expect(v.otherDays).toBe(12);
    });

    it('the max is floored to the minor unit, so "Plan £x" always fits', () => {
        // A £10.005 usual number: pool 130.065, max = 130.065 − 12 × 5.0025 = 70.035, which is
        // not a price. The card offers £70.03 (never £70.04, which would not fit).
        const odd = check({ base: { allowanceWithoutPlans: 10.005, payCycle: { daysRemaining: 13 }, isStretchMode: false } });
        const v = ready(planDayView(odd, { date: key(0), amount: 1000 }));
        expect(v.capped).toBe(true);
        expect(v.amount).toBe(70.03);
        expect(v.maxAmount).toBe(70.03);
    });

    it('exactly the max is not "over"', () => {
        const v = ready(planDayView(check(), { date: key(0), amount: 210 }));
        expect(v).toMatchObject({ capped: false, amount: 210 });
    });
});

describe('planDayView: nothing to offer', () => {
    it.each([
        ['a day that has passed', -1],
        ['payday itself', 13],
        ['after payday', 20],
    ])('%s is outside the window', (_label, offset) => {
        expect(planDayView(check(), { date: key(offset), amount: 40 })).toEqual({ kind: 'outside' });
    });

    it('a date that is not a date is outside, not a crash', () => {
        expect(planDayView(check(), { date: 'tonight', amount: 40 })).toEqual({ kind: 'outside' });
    });

    it('the last day before payday is still inside', () => {
        expect(planDayView(check(), { date: key(12), amount: 40 }).kind).toBe('ready');
    });

    it('no room when other plans already hold every day at its floor', () => {
        const crowded = check({ plans: [{ date: key(1), amount: 150, label: null }, { date: key(2), amount: 150, label: null }] });
        expect(planDayView(crowded, { date: key(3), amount: 30 })).toEqual({ kind: 'no_room' });
    });

    it('no room when the most that fits is less than a normal day', () => {
        // A £210 plan on the 2nd leaves 390 − 210 − 11 × 15 = £15 for one more: below a usual £30.
        const nearlyFull = check({ plans: [{ date: key(1), amount: 205, label: null }] });
        const v = planDayView(nearlyFull, { date: key(3), amount: 100 });
        expect(v).toEqual({ kind: 'no_room' });
    });

    it('a £0 usual number leaves no room to plan anything', () => {
        expect(planDayView(check({ base: { allowanceWithoutPlans: 0, payCycle: { daysRemaining: 13 }, isStretchMode: false } }), { date: key(0), amount: 20 }))
            .toEqual({ kind: 'no_room' });
    });

    it('stretch mode and a runway are unsupported, with the reason', () => {
        expect(planDayView(check({ supported: false, unsupportedReason: 'stretch', base: null }), { date: key(0), amount: 40 }))
            .toEqual({ kind: 'unsupported', reason: 'stretch' });
        expect(planDayView(check({ supported: false, unsupportedReason: 'runway', base: null }), { date: key(0), amount: 40 }))
            .toEqual({ kind: 'unsupported', reason: 'runway' });
    });

    it('a single day left has no other day to pay for the plan', () => {
        const last = check({ base: { allowanceWithoutPlans: 30, payCycle: { daysRemaining: 1 }, isStretchMode: false } });
        const v = ready(planDayView(last, { date: key(0), amount: 30 }));
        expect(v.otherDays).toBe(0);
        expect(v.maxAmount).toBe(30);
    });
});

describe('planDayView is pure: the same check and ask always give the same view', () => {
    it('does not depend on the real clock', () => {
        const a = planDayView(check(), { date: key(2), amount: 45 });
        const b = planDayView(check(), { date: key(2), amount: 45 });
        expect(a).toEqual(b);
    });
});

describe('samePlanDayView', () => {
    const base = () => ready(planDayView(check(), { date: key(0), amount: 60 }));

    it('is true for the same plan', () => {
        expect(samePlanDayView(base(), base(), 100)).toBe(true);
    });

    it('is false when the amount, the other-days number, the date or the existing plan differs', () => {
        const a = base();
        expect(samePlanDayView(a, { ...a, amount: 61 }, 100)).toBe(false);
        expect(samePlanDayView(a, { ...a, otherDaily: a.otherDaily - 0.5 }, 100)).toBe(false);
        expect(samePlanDayView(a, { ...a, date: key(1) }, 100)).toBe(false);
        expect(samePlanDayView(a, { ...a, existingAmount: 40 }, 100)).toBe(false);
        expect(samePlanDayView({ ...a, existingAmount: 40 }, { ...a, existingAmount: 41 }, 100)).toBe(false);
        expect(samePlanDayView({ ...a, existingAmount: 40 }, { ...a, existingAmount: 40 }, 100)).toBe(true);
    });

    it('ignores float noise below half a minor unit', () => {
        const a = base();
        expect(samePlanDayView(a, { ...a, otherDaily: a.otherDaily + 0.0004 }, 100)).toBe(true);
    });
});

describe('loadPlanDayCheck', () => {
    const profile: SafeToSpendProfile = {
        monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 1,
        next_payday: '2026-10-01', working_days_only: false,
    };
    const inputs = (over: Record<string, unknown> = {}) => ({
        profile, transactions: [], totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP', subscriptions: [],
        plannedDays: [], spendPlans: [], activeComeback: null, yesterdayBigDay: null, ...over,
    });

    beforeEach(() => {
        mockLoadActiveRunwayState.mockReset();
        mockLoadSafeToSpendInputs.mockReset();
        mockLoadActiveRunwayState.mockResolvedValue(null);
        mockLoadSafeToSpendInputs.mockResolvedValue(inputs());
    });

    it('derives a supported check from the engine at one `now`, with the plan-less pace', async () => {
        const c = await loadPlanDayCheck('user-1', NOW);
        expect(c).toMatchObject({
            supported: true, unsupportedReason: null, homeCurrency: 'GBP', minorUnitFactor: 100, plans: [],
            base: { allowanceWithoutPlans: 30, payCycle: { daysRemaining: 13 }, isStretchMode: false },
        });
        expect(c.now).toBe(NOW);
        expect(mockLoadSafeToSpendInputs).toHaveBeenCalledWith(expect.anything(), 'user-1', { now: NOW });
        // The card prices the plan the way the engine does: £60 today leaves £27.50.
        expect(ready(planDayView(c, { date: key(0), amount: 60 })).otherDaily).toBeCloseTo(27.5, 8);
    });

    it('carries the days already planned (today\'s and the coming ones), as the engine applied them', async () => {
        mockLoadSafeToSpendInputs.mockResolvedValue(inputs({
            plannedDays: [
                { date: key(0), amount: 60, label: 'Birthday', id: 'a' },
                { date: key(4), amount: 90, label: null, id: 'b' },
            ],
        }));
        const c = await loadPlanDayCheck('user-1', NOW);
        expect(c.plans.map(p => [p.date, p.amount])).toEqual([[key(0), 60], [key(4), 90]]);
        // Planning another day sees them.
        expect(ready(planDayView(c, { date: key(2), amount: 40 })).existingAmount).toBeNull();
    });

    it('an active runway is unsupported, and the engine is never asked', async () => {
        mockLoadActiveRunwayState.mockResolvedValue({ runway: { status: 'active' } });
        const c = await loadPlanDayCheck('user-1', NOW);
        expect(c).toMatchObject({ supported: false, unsupportedReason: 'runway', base: null });
        expect(mockLoadSafeToSpendInputs).not.toHaveBeenCalled();
    });

    it('asks for a STRICT runway read: a failed one must throw, not look like "no runway"', async () => {
        await loadPlanDayCheck('user-1', NOW);
        expect(mockLoadActiveRunwayState).toHaveBeenCalledWith('user-1', true);
    });

    it('stretch mode (no payday cadence) is unsupported', async () => {
        mockLoadSafeToSpendInputs.mockResolvedValue(inputs({
            profile: { pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0, stretch_horizon_days: 20 },
            walletBalance: 400, liquidCash: 400,
        }));
        const c = await loadPlanDayCheck('user-1', NOW);
        expect(c).toMatchObject({ supported: false, unsupportedReason: 'stretch', base: null });
    });

    it('a failed runway read or engine read REJECTS: never a "supported, nothing planned" check', async () => {
        mockLoadActiveRunwayState.mockRejectedValueOnce(new Error('runways down'));
        await expect(loadPlanDayCheck('user-1', NOW)).rejects.toThrow('runways down');
        mockLoadSafeToSpendInputs.mockRejectedValueOnce(new Error('safe-to-spend bank_accounts read failed: boom'));
        await expect(loadPlanDayCheck('user-1', NOW)).rejects.toThrow('boom');
    });

    it('agrees with the engine on the day count and the plan-less number', async () => {
        const engine = deriveSafeToSpend({ ...inputs(), now: NOW } as never);
        const c = await loadPlanDayCheck('user-1', NOW);
        expect(c.base?.allowanceWithoutPlans).toBe(engine.allowanceWithoutPlans);
        expect(c.base?.payCycle?.daysRemaining).toBe(engine.payCycle.daysRemaining);
    });
});
