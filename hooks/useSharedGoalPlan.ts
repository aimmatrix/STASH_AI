// hooks/useSharedGoalPlan.ts
//
// The persisted group plan for ONE shared goal: the verified roster, every
// member's explicitly shared commitment, the viewer's own row (for their
// private snooze), and the deterministic plan built from them. Plus the
// viewer's write actions, which only ever touch the viewer's own commitment.
//
// Keyed on the user ID (never the auth user object) so a token refresh does
// not wipe state and an account switch resets it. Nothing here calls a model:
// the plan stays readable offline (last good read) and when AI is unavailable.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
import { clearGoalPlan, fetchGoalPlan, newRequestId, snoozeGoalPlan } from '../lib/goalPlans';
import { localDayKey, type PlanCadence } from '../lib/goalCoach/schedule';
import { snoozeUntilKey } from '../lib/goalCoach/coach';
import type { GoalPlan } from '../lib/goalCoach/types';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { emitGoalsChanged, GOALS_CHANGED_EVENT } from '../lib/goals';
import {
    fetchSharedGoalPlan,
    saveSharedCommitment,
    type CommitmentWrite,
    type SharedPlanData,
} from '../lib/sharedGoalPlan/client';
import { buildGroupPlan, type GroupPlan, type GroupPlanInput } from '../lib/sharedGoalPlan/planning';
import type { SharedPlanAvailability } from '../lib/sharedGoalPlan/view';

export interface SharedCommitmentDraft {
    amount: number;
    cadence: PlanCadence;
    firstDueDate: string | null;
}

export interface UseSharedGoalPlan {
    availability: SharedPlanAvailability;
    /** The last refresh failed; what's shown is the last good read. */
    stale: boolean;
    data: SharedPlanData | null;
    plan: GroupPlan | null;
    /** Inputs the plan was built from (for "what if I change mine" previews). */
    planInput: GroupPlanInput | null;
    /** The viewer's own goal_plans row on this goal (private fields included). */
    ownRow: GoalPlan | null;
    todayKey: string;
    refresh: () => Promise<void>;
    share: (draft: SharedCommitmentDraft, requestId: string) => Promise<CommitmentWrite>;
    end: () => Promise<'ended' | 'conflict' | 'error'>;
    snooze: () => Promise<boolean>;
    newRequestId: () => string;
}

export function useSharedGoalPlan(
    goalId: string | null | undefined,
    userId: string | null | undefined,
): UseSharedGoalPlan {
    const [availability, setAvailability] = useState<SharedPlanAvailability>('loading');
    const [data, setData] = useState<SharedPlanData | null>(null);
    const [ownRow, setOwnRow] = useState<GoalPlan | null>(null);
    const [stale, setStale] = useState(false);
    const [todayKey, setTodayKey] = useState(() => localDayKey(new Date()));
    const seq = useRef(0);

    const load = useCallback(async () => {
        if (!goalId || !userId) return;
        const mine = ++seq.current;
        const [read, own] = await Promise.all([
            fetchSharedGoalPlan(goalId, userId),
            fetchGoalPlan(userId, goalId),
        ]);
        if (mine !== seq.current) return; // a newer load (or account switch) won
        setTodayKey(localDayKey(new Date()));
        if (read.status === 'ok') {
            setData(read.data);
            setAvailability('ready');
            setStale(false);
        } else if (read.status === 'unavailable') {
            setAvailability('unavailable');
        } else {
            // Keep the last good read on screen (offline), but say it failed.
            setAvailability((prev) => {
                if (prev === 'ready') setStale(true);
                return prev === 'ready' ? 'ready' : 'error';
            });
        }
        if (own.status === 'ok') setOwnRow(own.plan);
    }, [goalId, userId]);

    // Account or goal switch: drop everything from the previous one first.
    useEffect(() => {
        seq.current++;
        setData(null);
        setOwnRow(null);
        setStale(false);
        setAvailability('loading');
        void load();
    }, [load]);

    // Contributions, withdrawals, target/date edits and membership changes all
    // emit GOALS_CHANGED; the plan recomputes from fresh server facts.
    useEffect(() => {
        const sub = DeviceEventEmitter.addListener(GOALS_CHANGED_EVENT, (e?: { goalId?: string }) => {
            if (!e?.goalId || e.goalId === goalId) void load();
        });
        return () => sub.remove();
    }, [goalId, load]);

    const planInput = useMemo<GroupPlanInput | null>(() => {
        if (!data) return null;
        return {
            goal: {
                target_amount: data.goal.target_amount,
                current_amount: data.goal.current_amount,
                target_date: data.goal.target_date,
                currency: data.goal.currency,
            },
            roster: data.roster,
            commitments: data.commitments,
            activity: data.activity,
            todayKey,
            viewer: userId ? { userId, snoozedThroughKey: ownRow?.snoozedUntil ?? null } : null,
        };
    }, [data, todayKey, userId, ownRow?.snoozedUntil]);

    const plan = useMemo(() => (planInput ? buildGroupPlan(planInput) : null), [planInput]);

    const myCommitment = useMemo(
        () => (data && userId ? data.commitments.find((c) => c.userId === userId) ?? null : null),
        [data, userId],
    );

    const share = useCallback(async (draft: SharedCommitmentDraft, requestId: string) => {
        if (!goalId) return { status: 'error', code: 'no_goal' } as CommitmentWrite;
        // The revision the member reviewed: their own row, shared or private.
        const expected = ownRow?.revision ?? myCommitment?.revision ?? null;
        const res = await saveSharedCommitment({
            goalId,
            amount: draft.amount,
            cadence: draft.cadence,
            firstDueDate: draft.firstDueDate,
            expectedRevision: expected,
            requestId,
        });
        if (res.status === 'saved') {
            // The viewer's own commitment holds back their amount in the daily
            // number (lib/goalReserve ReservableGoal.plan).
            emitDashboardInvalidate('goal-plan');
            emitGoalsChanged({ reason: 'updated', goalId });
        }
        if (res.status === 'saved' || res.status === 'conflict') void load();
        return res;
    }, [goalId, ownRow?.revision, myCommitment?.revision, load]);

    const end = useCallback(async () => {
        const rev = ownRow?.revision ?? myCommitment?.revision;
        if (!goalId || rev == null) return 'error' as const;
        const res = await clearGoalPlan(goalId, rev);
        if (res.ok) {
            emitDashboardInvalidate('goal-plan');
            emitGoalsChanged({ reason: 'updated', goalId });
            void load();
            return 'ended' as const;
        }
        if (res.conflict) { void load(); return 'conflict' as const; }
        return 'error' as const;
    }, [goalId, ownRow?.revision, myCommitment?.revision, load]);

    const snooze = useCallback(async () => {
        if (!goalId || !myCommitment) return false;
        const until = snoozeUntilKey(myCommitment, todayKey);
        const res = await snoozeGoalPlan(goalId, until);
        if (res.status === 'saved') {
            setOwnRow(res.plan);
            return true;
        }
        return false;
    }, [goalId, myCommitment, todayKey]);

    return {
        availability,
        stale,
        data,
        plan,
        planInput,
        ownRow,
        todayKey,
        refresh: load,
        share,
        end,
        snooze,
        newRequestId,
    };
}
