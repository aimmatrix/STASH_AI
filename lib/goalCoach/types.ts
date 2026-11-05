// lib/goalCoach/types.ts
//
// The persisted shape of an accepted goal plan (table public.goal_plans, see
// supabase/migrations/20261008220034_goal_plans.sql). One row per person per
// goal. It is the user's agreement, kept apart from chat text, so clearing a
// chat never erases it and another account never sees it (RLS: owner only).

import type { PlanCadence } from './schedule';

export interface GoalPlan {
    id: string;
    goalId: string;
    userId: string;
    /** Per contribution, in the goal's currency (major units). */
    amount: number;
    currency: string;
    cadence: PlanCadence;
    /** First scheduled day ('YYYY-MM-DD'); null for 'when_paid'. */
    firstDueDate: string | null;
    /** Optional next checkpoint as a saved TOTAL in the goal's currency. */
    checkpointAmount: number | null;
    /** The user's own words: what they are looking forward to. Private. */
    reason: string | null;
    /** The user's own constraint ("I need room for weekends"). Private. */
    constraintNote: string | null;
    /** 'in_app' shows the plan's due state on the goal; 'off' keeps it quiet. */
    reminders: 'in_app' | 'off';
    /**
     * Phone-reminder preference (goal_plans.push_reminders), written only by the
     * set_goal_plan_push_reminders RPC. null/undefined = not read (column not
     * deployed yet), which counts as on, the column default.
     */
    pushReminders?: boolean | null;
    /** Reminders hidden until this day. Never changes money or reservations. */
    snoozedUntil: string | null;
    revision: number;
    acceptedAt: string;
    updatedAt: string;
}

/** A plan the user is editing, before "Use this plan". */
export interface GoalPlanDraft {
    amount: number;
    cadence: PlanCadence;
    firstDueDate: string | null;
    checkpointAmount: number | null;
    reason: string | null;
    constraintNote: string | null;
    reminders: 'in_app' | 'off';
}

/** What the reservation engine needs from a plan. */
export interface ReservablePlan {
    amount: number;
    cadence: PlanCadence;
    firstDueDate: string | null;
    /** The day the plan (or its latest revision) was accepted ('YYYY-MM-DD'). */
    acceptedDay: string;
}

export function toReservablePlan(plan: Pick<GoalPlan, 'amount' | 'cadence' | 'firstDueDate' | 'acceptedAt'> | null | undefined): ReservablePlan | null {
    if (!plan) return null;
    const accepted = new Date(plan.acceptedAt);
    if (Number.isNaN(accepted.getTime())) return null;
    const y = accepted.getFullYear();
    const m = String(accepted.getMonth() + 1).padStart(2, '0');
    const d = String(accepted.getDate()).padStart(2, '0');
    return { amount: plan.amount, cadence: plan.cadence, firstDueDate: plan.firstDueDate, acceptedDay: `${y}-${m}-${d}` };
}
