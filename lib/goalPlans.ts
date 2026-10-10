// lib/goalPlans.ts
//
// Reads and writes the viewer's accepted goal plans (public.goal_plans). Every
// write goes through a SECURITY DEFINER RPC that checks membership, validates
// the amount, and enforces revision + request-id idempotency, so a lost
// response or a double tap can never create two plans or overwrite a newer
// revision from another device.
//
// "unavailable" means the backend does not have the feature yet (table or RPC
// missing — the migration ships separately). Callers must then DISABLE plan
// activation with an explanation rather than pretend a commitment was saved.

import { v4 as uuidv4 } from 'uuid';
import { supabase } from './supabase';
import { isPlanCadence } from './goalCoach/schedule';
import type { GoalPlan, GoalPlanDraft } from './goalCoach/types';

const MISSING_RELATION = new Set(['42P01', 'PGRST205', 'PGRST202', '42883']);

interface PlanRow {
    id: string;
    goal_id: string;
    user_id: string;
    amount: number | string;
    currency_code: string;
    cadence: string;
    first_due_date: string | null;
    checkpoint_amount: number | string | null;
    reason: string | null;
    constraint_note: string | null;
    reminders: string;
    snoozed_until: string | null;
    status?: string;
    revision: number;
    accepted_at: string;
    updated_at: string;
}

const PLAN_COLUMNS = 'id, goal_id, user_id, amount, currency_code, cadence, first_due_date, checkpoint_amount, reason, constraint_note, reminders, snoozed_until, status, revision, accepted_at, updated_at';

export function mapPlanRow(row: PlanRow | null | undefined): GoalPlan | null {
    if (!row || (row.status && row.status !== 'active')) return null;
    const amount = Number(row.amount);
    if (!isPlanCadence(row.cadence) || !Number.isFinite(amount) || amount <= 0) return null;
    return {
        id: row.id,
        goalId: row.goal_id,
        userId: row.user_id,
        amount,
        currency: row.currency_code,
        cadence: row.cadence,
        firstDueDate: row.first_due_date,
        checkpointAmount: row.checkpoint_amount == null ? null : Number(row.checkpoint_amount),
        reason: row.reason,
        constraintNote: row.constraint_note,
        reminders: row.reminders === 'off' ? 'off' : 'in_app',
        snoozedUntil: row.snoozed_until,
        revision: Number(row.revision) || 1,
        acceptedAt: row.accepted_at,
        updatedAt: row.updated_at,
    };
}

export type PlanRead =
    | { status: 'ok'; plan: GoalPlan | null }
    | { status: 'unavailable' }
    | { status: 'error' };

/** The viewer's active plan for one goal. */
export async function fetchGoalPlan(userId: string, goalId: string): Promise<PlanRead> {
    if (!userId || !goalId) return { status: 'ok', plan: null };
    try {
        const { data, error } = await supabase
            .from('goal_plans')
            .select(PLAN_COLUMNS)
            .eq('user_id', userId)
            .eq('goal_id', goalId)
            .eq('status', 'active')
            .maybeSingle();
        if (error) return MISSING_RELATION.has(error.code ?? '') ? { status: 'unavailable' } : { status: 'error' };
        const plan = mapPlanRow(data as PlanRow | null);
        // Belt and braces for account switches: never hand back another user's row.
        return { status: 'ok', plan: plan && plan.userId === userId ? plan : null };
    } catch {
        return { status: 'error' };
    }
}

/** Every active plan of the viewer, keyed by goal id. Null when unreadable. */
export async function fetchGoalPlans(userId: string, goalIds?: string[]): Promise<Map<string, GoalPlan> | null> {
    if (!userId) return new Map();
    try {
        let q = supabase.from('goal_plans').select(PLAN_COLUMNS).eq('user_id', userId).eq('status', 'active');
        if (goalIds) {
            if (goalIds.length === 0) return new Map();
            q = q.in('goal_id', goalIds);
        }
        const { data, error } = await q;
        if (error) return MISSING_RELATION.has(error.code ?? '') ? new Map() : null;
        const out = new Map<string, GoalPlan>();
        for (const row of (data ?? []) as PlanRow[]) {
            const plan = mapPlanRow(row);
            if (plan && plan.userId === userId) out.set(plan.goalId, plan);
        }
        return out;
    } catch {
        return null;
    }
}

export type PlanWrite =
    | { status: 'saved'; plan: GoalPlan; duplicate: boolean }
    | { status: 'conflict'; plan: GoalPlan | null }
    | { status: 'unavailable' }
    | { status: 'error'; code: string };

function rpcResult(data: unknown, error: { code?: string; message?: string } | null): PlanWrite {
    if (error) {
        return MISSING_RELATION.has(error.code ?? '')
            ? { status: 'unavailable' }
            : { status: 'error', code: error.code || 'rpc_failed' };
    }
    const r = (data ?? {}) as { success?: boolean; duplicate?: boolean; error?: string; plan?: PlanRow | null };
    if (r.error === 'revision_conflict') return { status: 'conflict', plan: mapPlanRow(r.plan ?? null) };
    if (!r.success) return { status: 'error', code: r.error || 'rpc_failed' };
    const plan = mapPlanRow(r.plan ?? null);
    return plan ? { status: 'saved', plan, duplicate: !!r.duplicate } : { status: 'error', code: 'bad_response' };
}

/**
 * Save ("Use this plan") or revise a plan. `requestId` must be minted ONCE per
 * review and reused for retries of that same tap. `expectedRevision` is the
 * revision the user reviewed, or null when there was no plan.
 */
export async function saveGoalPlan(input: {
    goalId: string;
    draft: GoalPlanDraft;
    expectedRevision: number | null;
    requestId: string;
    assumptions?: Record<string, unknown>;
}): Promise<PlanWrite> {
    try {
        const { data, error } = await supabase.rpc('save_goal_plan', {
            p_goal_id: input.goalId,
            p_amount: input.draft.amount,
            p_cadence: input.draft.cadence,
            p_first_due_date: input.draft.cadence === 'when_paid' ? null : input.draft.firstDueDate,
            p_checkpoint_amount: input.draft.checkpointAmount,
            p_reason: input.draft.reason,
            p_constraint_note: input.draft.constraintNote,
            p_reminders: input.draft.reminders,
            p_expected_revision: input.expectedRevision,
            p_request_id: input.requestId,
            p_assumptions: input.assumptions ?? {},
        });
        return rpcResult(data, error);
    } catch {
        return { status: 'error', code: 'network' };
    }
}

/** Hide the due prompt until `untilKey` (null = show again). Never moves money. */
export async function snoozeGoalPlan(goalId: string, untilKey: string | null): Promise<PlanWrite> {
    try {
        const { data, error } = await supabase.rpc('set_goal_plan_snooze', { p_goal_id: goalId, p_until: untilKey });
        return rpcResult(data, error);
    } catch {
        return { status: 'error', code: 'network' };
    }
}

export async function clearGoalPlan(goalId: string, expectedRevision: number): Promise<{ ok: boolean; conflict?: boolean }> {
    try {
        const { data, error } = await supabase.rpc('clear_goal_plan', { p_goal_id: goalId, p_expected_revision: expectedRevision });
        if (error) return { ok: false };
        const r = (data ?? {}) as { success?: boolean; error?: string };
        return { ok: !!r.success, conflict: r.error === 'revision_conflict' };
    } catch {
        return { ok: false };
    }
}

/** A fresh request id (same generator as lib/txnIdempotency). */
export function newRequestId(): string {
    return uuidv4();
}
