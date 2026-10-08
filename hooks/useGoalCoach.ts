// hooks/useGoalCoach.ts
//
// Everything the goal coach section and the plan sheet need for ONE goal:
// the viewer's accepted plan, the same safe-to-spend inputs the dashboard
// loads (for capacity and the draft's spending impact), the derived coach
// view, and the write actions. Keyed on the user ID (never the auth user
// object) so a token refresh does not wipe state and an account switch
// resets it.
//
// Nothing here calls a language model; see useGoalCoachNote for the optional
// Atlas line. Plans, progress and the deterministic coaching work offline as
// far as their data allows, and the plan stays readable when the AI is down.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { loadSafeToSpendInputs, type LoadedSafeToSpendInputs } from '../lib/safeToSpendInputs';
import { clearGoalPlan, fetchGoalPlan, newRequestId, saveGoalPlan, snoozeGoalPlan, type PlanWrite } from '../lib/goalPlans';
import { deriveCoachView, snoozeUntilKey, type CoachActivity, type CoachGoal, type CoachView, type JustRecorded } from '../lib/goalCoach/coach';
import { capacityForGoal, planImpact, type PlanImpact } from '../lib/goalCoach/money';
import { localDayKey } from '../lib/goalCoach/schedule';
import { getCelebratedCheckpoint, markCheckpointCelebrated } from '../lib/goalCoach/store';
import type { GoalPlan, GoalPlanDraft, ReservablePlan } from '../lib/goalCoach/types';
import type { Capacity } from '../lib/goalCoach/capacity';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { emitGoalsChanged } from '../lib/goals';

export type PlanAvailability = 'loading' | 'ready' | 'unavailable' | 'error';

export interface UseGoalCoach {
    view: CoachView | null;
    plan: GoalPlan | null;
    capacity: Capacity;
    availability: PlanAvailability;
    /** The loaded engine inputs, or null (still loading / failed). */
    moneyInputs: LoadedSafeToSpendInputs | null;
    impactFor: (draft: ReservablePlan | null) => PlanImpact | null;
    savePlan: (draft: GoalPlanDraft, requestId: string, assumptions?: Record<string, unknown>) => Promise<PlanWrite>;
    snooze: () => Promise<boolean>;
    clearPlan: () => Promise<boolean>;
    markRecorded: (recorded: JustRecorded) => void;
    refresh: () => Promise<void>;
    newRequestId: () => string;
}

export function useGoalCoach(
    userId: string | null | undefined,
    goal: CoachGoal | null,
    activity: CoachActivity[] | null,
): UseGoalCoach {
    const goalId = goal?.id ?? null;
    const [plan, setPlan] = useState<GoalPlan | null>(null);
    const [availability, setAvailability] = useState<PlanAvailability>('loading');
    const [moneyInputs, setMoneyInputs] = useState<LoadedSafeToSpendInputs | null>(null);
    const [moneyFailed, setMoneyFailed] = useState(false);
    const [justRecorded, setJustRecorded] = useState<JustRecorded | null>(null);
    const [celebrated, setCelebrated] = useState<number | null>(null);
    const loadSeq = useRef(0);

    const load = useCallback(async () => {
        if (!userId || !goalId) return;
        const seq = ++loadSeq.current;
        const [planRead, inputs, cp] = await Promise.all([
            fetchGoalPlan(userId, goalId),
            loadSafeToSpendInputs(supabase, userId).catch(() => null),
            getCelebratedCheckpoint(userId, goalId),
        ]);
        if (seq !== loadSeq.current) return; // a newer load (or account switch) won
        if (planRead.status === 'ok') {
            setPlan(planRead.plan);
            setAvailability('ready');
        } else {
            setAvailability(planRead.status === 'unavailable' ? 'unavailable' : 'error');
        }
        setMoneyInputs(inputs);
        setMoneyFailed(inputs == null);
        setCelebrated(cp);
    }, [userId, goalId]);

    // Account or goal switch: drop everything from the previous one first.
    useEffect(() => {
        setPlan(null);
        setAvailability('loading');
        setMoneyInputs(null);
        setMoneyFailed(false);
        setJustRecorded(null);
        setCelebrated(null);
        void load();
    }, [load]);

    const capacity = useMemo<Capacity>(() => {
        if (!goal) return { status: 'unknown', reason: 'data_unavailable' };
        if (!moneyInputs) return { status: 'unknown', reason: 'data_unavailable' };
        // The goal's own saved amount moves after a contribution; keep the
        // engine's copy in step so capacity and impact use today's figures.
        const inputs = {
            ...moneyInputs,
            goals: (moneyInputs.goals ?? []).map((g) => (g.id === goal.id ? { ...g, current_amount: goal.current_amount } : g)),
        };
        return capacityForGoal(inputs, { id: goal.id, currency: goal.currency }).capacity;
    }, [goal, moneyInputs]);

    const view = useMemo<CoachView | null>(() => {
        if (!goal || availability === 'loading') return null;
        if (!moneyInputs && !moneyFailed) return null;
        return deriveCoachView({
            goal,
            plan,
            capacity,
            todayKey: localDayKey(new Date()),
            activity,
            justRecorded,
            celebratedCheckpoint: celebrated,
        });
    }, [goal, plan, capacity, availability, moneyInputs, moneyFailed, activity, justRecorded, celebrated]);

    // Remember a crossed checkpoint so undo + redeposit never celebrates it again.
    useEffect(() => {
        if (userId && goalId && view?.checkpointReached) {
            void markCheckpointCelebrated(userId, goalId, view.checkpointReached);
        }
    }, [userId, goalId, view?.checkpointReached]);

    const impactFor = useCallback((draft: ReservablePlan | null) => {
        if (!moneyInputs || !goalId) return null;
        return planImpact(moneyInputs, goalId, draft);
    }, [moneyInputs, goalId]);

    const savePlan = useCallback(async (draft: GoalPlanDraft, requestId: string, assumptions?: Record<string, unknown>) => {
        if (!goalId) return { status: 'error', code: 'no_goal' } as PlanWrite;
        const res = await saveGoalPlan({
            goalId,
            draft,
            expectedRevision: plan?.revision ?? null,
            requestId,
            assumptions,
        });
        if (res.status === 'saved' || res.status === 'conflict') {
            setPlan(res.plan);
            setJustRecorded(null);
            // The dashboard's daily number follows the accepted plan (lib/goalReserve).
            if (res.status === 'saved') {
                emitDashboardInvalidate('goal-plan');
                emitGoalsChanged({ reason: 'updated', goalId });
            }
            // Reload the engine inputs so the impact shown next matches the dashboard.
            void load();
        }
        return res;
    }, [goalId, plan?.revision, load]);

    const snooze = useCallback(async () => {
        if (!goalId || !plan) return false;
        const until = snoozeUntilKey(plan, localDayKey(new Date()));
        const res = await snoozeGoalPlan(goalId, until);
        if (res.status === 'saved') {
            setPlan(res.plan);
            return true;
        }
        return false;
    }, [goalId, plan]);

    const clearPlan = useCallback(async () => {
        if (!goalId || !plan) return false;
        const res = await clearGoalPlan(goalId, plan.revision);
        if (res.ok) {
            setPlan(null);
            emitDashboardInvalidate('goal-plan');
            emitGoalsChanged({ reason: 'updated', goalId });
            void load();
            return true;
        }
        if (res.conflict) void load();
        return false;
    }, [goalId, plan, load]);

    const markRecorded = useCallback((recorded: JustRecorded) => {
        setJustRecorded(recorded);
        // The saved amount changed: capacity and holds move with it.
        void load();
    }, [load]);

    // Leaving the success state: once the goal changes again (another
    // contribution, a withdrawal, a refresh), the acknowledgement is stale.
    const lastAmount = useRef(goal?.current_amount);
    useEffect(() => {
        const moved = (a: number, b: number) => Math.abs(a - b) > 0.0005; // float-safe
        if (justRecorded && lastAmount.current !== undefined && goal
            && moved(goal.current_amount, lastAmount.current)
            && moved(goal.current_amount, justRecorded.previousTotal + justRecorded.amount)) {
            setJustRecorded(null);
        }
        lastAmount.current = goal?.current_amount;
    }, [goal, justRecorded]);

    return {
        view,
        plan,
        capacity,
        availability,
        moneyInputs,
        impactFor,
        savePlan,
        snooze,
        clearPlan,
        markRecorded,
        refresh: load,
        newRequestId,
    };
}
