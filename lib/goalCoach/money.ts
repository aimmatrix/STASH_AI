// lib/goalCoach/money.ts
//
// Bridges the safe-to-spend engine and the goal coach. Pure: give it the
// inputs the dashboard loads (lib/safeToSpendInputs.loadSafeToSpendInputs) and
// it returns (1) the capacity estimate for one goal and (2) what accepting a
// draft plan would do to the daily spending number.
//
// The impact is not re-derived: the draft is put on the goal and the SAME
// engine the dashboard runs is run again. So the review sheet can never promise
// one spending impact while the dashboard applies another.

import { computeSafeToSpend, type LoadedSafeToSpendInputs } from '../safeToSpendInputs';
import { heldPerDayByGoal } from '../goalReserve';
import type { SafeToSpendResult } from '../safeToSpend';
import { estimateCapacity, type Capacity } from './capacity';
import type { ReservablePlan } from './types';

export interface PlanImpact {
    /** Today's daily allowance now, and with the draft accepted. */
    dailyBefore: number;
    dailyAfter: number;
    /** Held per day for THIS goal now, and with the draft (after the cap). */
    heldPerDayBefore: number;
    heldPerDayAfter: number;
    /** The draft asks for more than the cap lets the daily number hold back. */
    capped: boolean;
    /** profiles.sts_reserve_basis = false: goals are never taken off the daily number. */
    reservesOff: boolean;
    homeCurrency: string;
    /** What is left this week now, and with the draft (result.weekly.left): the
     *  figure Home headlines. Null when the engine has no weekly figure or the
     *  week has no allowance, in which case the sheet shows the daily number. */
    weekLeftBefore: number | null;
    weekLeftAfter: number | null;
}

function heldForGoal(result: SafeToSpendResult, goalId: string): number {
    return heldPerDayByGoal(result.goalReserve)[goalId] ?? 0;
}

/** Capacity for one goal from loaded engine inputs (null inputs = unavailable). */
export function capacityForGoal(
    inputs: LoadedSafeToSpendInputs | null,
    goal: { id: string; currency: string },
    now: Date = new Date(),
): { capacity: Capacity; result: SafeToSpendResult | null } {
    if (!inputs) return { capacity: { status: 'unknown', reason: 'data_unavailable' }, result: null };
    let result: SafeToSpendResult;
    try {
        result = computeSafeToSpend(inputs, now);
    } catch {
        return { capacity: { status: 'unknown', reason: 'data_unavailable' }, result: null };
    }
    const held = heldPerDayByGoal(result.goalReserve);
    const cycleDays = Math.max(1, result.cycleDaysTotal || 1);
    const otherHeld = Object.entries(held)
        .filter(([id]) => id !== goal.id)
        .reduce((sum, [, perDay]) => sum + perDay, 0) * cycleDays;
    const profile = inputs.profile ?? null;
    const capacity = estimateCapacity({
        homeCurrency: inputs.homeCurrency || goal.currency,
        goalCurrency: goal.currency,
        dataAvailable: true,
        isStretchMode: result.isStretchMode,
        payCadence: result.payCycle.cadence === 'weekly' || result.payCycle.cadence === 'biweekly'
            ? result.payCycle.cadence
            : 'monthly',
        monthlyIncome: profile?.monthly_income != null ? Number(profile.monthly_income) : null,
        monthlyBudget: profile?.monthly_budget != null ? Number(profile.monthly_budget) : null,
        cycleDaysTotal: result.cycleDaysTotal,
        daysRemaining: result.payCycle.daysRemaining,
        billsThisCycle: result.billsThisCycle,
        upcomingBillsReserve: result.upcomingBillsReserve,
        cycleSpent: result.cycleSpent,
        todaySpending: result.todaySpending,
        pacingMode: result.pacingMode,
        startOfDayLiquid: result.startOfDayLiquid,
        // Only goals the reserve is actually allowed to subtract count as
        // commitments; with reserves switched off nothing is held for them.
        otherGoalHoldsThisCycle: inputs.reserveForTargets === false ? 0 : otherHeld,
    });
    return { capacity, result };
}

function weekLeft(result: ReturnType<typeof computeSafeToSpend>): number | null {
    const week = result.weekly;
    return week && !week.noAllowance && Number.isFinite(week.left) ? week.left : null;
}

/** What accepting `draft` (or clearing the plan, with null) would do today. */
export function planImpact(
    inputs: LoadedSafeToSpendInputs,
    goalId: string,
    draft: ReservablePlan | null,
    now: Date = new Date(),
): PlanImpact | null {
    try {
        const before = computeSafeToSpend(inputs, now);
        const goals = (inputs.goals ?? []).map((g) => (g.id === goalId ? { ...g, plan: draft } : g));
        const after = computeSafeToSpend({ ...inputs, goals }, now);
        return {
            dailyBefore: before.dailyAllowance,
            dailyAfter: after.dailyAllowance,
            heldPerDayBefore: heldForGoal(before, goalId),
            heldPerDayAfter: heldForGoal(after, goalId),
            capped: after.goalReserve.capped,
            reservesOff: inputs.reserveForTargets === false,
            homeCurrency: inputs.homeCurrency || '',
            weekLeftBefore: weekLeft(before),
            weekLeftAfter: weekLeft(after),
        };
    } catch {
        return null;
    }
}
