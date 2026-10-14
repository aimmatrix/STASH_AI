import { DeviceEventEmitter } from 'react-native';
import { supabase } from './supabase';
import { emitDashboardInvalidate } from './offlineEvents';
import {
    priorityStorageFor,
    type GoalPriority,
    type PriorityGoalInput,
} from './goalPriority';

// Priority lives in lib/goalPriority.ts (pure — no react-native, so the rules
// are unit-testable on their own). Re-exported here because goal code reaches
// for lib/goals first.
export {
    coerceGoalPriority,
    compareGoalsByPriority,
    DEFAULT_GOAL_PRIORITY,
    GOAL_PRIORITIES,
    GOAL_PRIORITY_EMOJI,
    goalNudgeIntervalDays,
    isGoalPriority,
    pickSpareMoneyGoal,
    resolveGoalPriority,
    shouldNudgeGoal,
    sortGoalsByPriority,
} from './goalPriority';
export type { GoalPriority } from './goalPriority';

export const GOALS_CHANGED_EVENT = 'goals:changed';
const INVITE_CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export type GoalsChangedReason =
    | 'created'
    | 'joined'
    | 'updated'
    | 'deleted'
    | 'contribution_changed'
    | 'membership_changed'
    | 'sub_goal_changed';

interface GoalsChangedPayload {
    goalId?: string;
    reason: GoalsChangedReason;
}

export function emitGoalsChanged(payload: GoalsChangedPayload) {
    DeviceEventEmitter.emit(GOALS_CHANGED_EVENT, payload);
}

export function generateInviteCodeFallback(length = 6) {
    let code = '';

    for (let i = 0; i < length; i += 1) {
        code += INVITE_CODE_CHARS[Math.floor(Math.random() * INVITE_CODE_CHARS.length)];
    }

    return code;
}

// ── Retention (auto-archive after completion) ─────────────────────────────────
//
// `goals.retention_after_completion_days` is a nullable INT. NULL means
// "keep forever". The daily pg_cron `sweep_completed_goals` job hard-deletes
// top-level goals whose `completed_at` is older than that many days. The
// `set_goal_retention(goal_id, days_or_null)` RPC is owner-only and validates
// the value against this allowlist server-side.

/** Days allowed by the `set_goal_retention` RPC (null = keep forever). */
export type RetentionDays = 7 | 30 | 90 | 365 | null;

export const RETENTION_OPTIONS: { value: RetentionDays; label: string }[] = [
    { value: 7, label: '1 week' },
    { value: 30, label: '30 days' },
    { value: 90, label: '90 days' },
    { value: 365, label: '1 year' },
    { value: null, label: 'Forever' },
];

/** Human label for a retention value. Defaults to "30 days" if value is undefined. */
export function formatRetentionLabel(value: RetentionDays | undefined): string {
    if (value === null) return 'Forever';
    const days = value ?? 30;
    const match = RETENTION_OPTIONS.find((o) => o.value === days);
    return match?.label ?? `${days} days`;
}

/**
 * Days remaining until the sweep deletes this goal. Returns null if the goal
 * has no completed_at or retention is set to forever (null).
 */
export function daysUntilArchive(
    completedAt: string | null | undefined,
    retentionDays: RetentionDays | undefined,
): number | null {
    if (!completedAt || retentionDays === null || retentionDays === undefined) {
        return null;
    }
    const elapsedMs = Date.now() - new Date(completedAt).getTime();
    const elapsedDays = Math.floor(elapsedMs / 86400000);
    return Math.max(0, retentionDays - elapsedDays);
}

/**
 * Owner-only RPC wrapper. Returns true on success; logs + returns false on
 * failure. Callers are responsible for refetching goal state.
 */
export async function setGoalRetention(
    goalId: string,
    days: RetentionDays,
): Promise<boolean> {
    const { error } = await supabase.rpc('set_goal_retention', {
        p_goal_id: goalId,
        p_days: days,
    });
    if (error) {
        console.error('[set_goal_retention] RPC failed', error);
        return false;
    }
    return true;
}

// ── Pre-migration tolerance ───────────────────────────────────────────────────
//
// `goals.priority` and `goal_member_prefs` arrive in
// 20260728123000_goal_priority.sql, which the USER applies — so a client build
// can reach a database that doesn't have them yet. Without a guard, naming
// `priority` in an explicit select (goal detail, Atlas context) or in the
// new-goal INSERT would hard-fail: the goal detail screen would refuse to load
// and goal creation would break outright.
//
// So: try with the column, and on Postgres 42703 (undefined_column) remember
// that fact process-wide and retry without it. Every read then resolves to
// 'medium' — the feature sits dormant instead of breaking the screen — and the
// flag clears on the next cold start, which is when a freshly-migrated DB is
// picked up.

const UNDEFINED_COLUMN = '42703';
/** PostgREST's own "unknown column/table" codes, which it returns instead of Postgres'. */
const MISSING_COLUMN_CODES = new Set([UNDEFINED_COLUMN, 'PGRST204']);
const MISSING_TABLE_CODES = new Set(['42P01', 'PGRST205']);
let priorityColumnUnavailable = false;

/** Column list with `priority` appended, unless we've learned it doesn't exist. */
export function withPriorityColumn(columns: string): string {
    return priorityColumnUnavailable ? columns : `${columns}, priority`;
}

/**
 * True when this error means the priority column/table isn't there yet. Latches
 * the flag as a side effect so subsequent queries skip the doomed attempt.
 */
export function isMissingPriorityColumn(
    error: { code?: string; message?: string } | null | undefined,
): boolean {
    if (!error) return false;
    const missing = MISSING_COLUMN_CODES.has(error.code ?? '')
        && /priority/i.test(error.message ?? '');
    if (missing) priorityColumnUnavailable = true;
    return missing;
}

/** Test seam — resets the latch between cases. */
export function resetPriorityColumnAvailability(): void {
    priorityColumnUnavailable = false;
}

// ── Priority writes ───────────────────────────────────────────────────────────

/**
 * Persist a goal's priority for the CURRENT viewer.
 *
 * Shared goals write the viewer's own `goal_member_prefs` row (priority is a
 * personal read on a group goal, and non-owners can't UPDATE the shared row
 * anyway). Everything else writes `goals.priority` directly, scoped by
 * `user_id` so the update matches the owner-only RLS policy.
 *
 * Returns true on success; logs and returns false on failure. Callers refetch.
 */
export async function setGoalPriority(
    goal: PriorityGoalInput,
    priority: GoalPriority,
    viewerUserId: string,
): Promise<boolean> {
    if (!goal?.id || !viewerUserId) return false;

    if (priorityStorageFor(goal) === 'member_prefs') {
        const { error } = await supabase
            .from('goal_member_prefs')
            .upsert(
                {
                    goal_id: goal.id,
                    user_id: viewerUserId,
                    priority,
                    updated_at: new Date().toISOString(),
                },
                { onConflict: 'goal_id,user_id' },
            );
        if (error) {
            console.error('[setGoalPriority] pref upsert failed', error);
            return false;
        }
        // Priority weights the goal hold, so it moves today's figure.
        emitDashboardInvalidate('goal-priority');
        return true;
    }

    const { error } = await supabase
        .from('goals')
        .update({ priority })
        .eq('id', goal.id)
        .eq('user_id', viewerUserId);

    if (error) {
        console.error('[setGoalPriority] goal update failed', error);
        return false;
    }
    emitDashboardInvalidate('goal-priority');
    return true;
}

/** Every priority the viewer has set on shared goals, as goal_id → priority. */
export async function fetchGoalPriorityPrefs(
    viewerUserId: string,
): Promise<Map<string, GoalPriority>> {
    const prefs = new Map<string, GoalPriority>();
    if (!viewerUserId) return prefs;

    const { data, error } = await supabase
        .from('goal_member_prefs')
        .select('goal_id, priority')
        .eq('user_id', viewerUserId);

    if (error) {
        // Pre-migration the table simply isn't there. PostgREST answers PGRST205
        // ("could not find the table in the schema cache") rather than Postgres'
        // own 42P01, so both are treated as expected-and-silent — every goal
        // just resolves to 'medium' until the migration is applied.
        if (!MISSING_TABLE_CODES.has(error.code ?? '')) {
            console.error('[fetchGoalPriorityPrefs] failed', error);
        }
        return prefs;
    }

    (data ?? []).forEach((row: { goal_id: string; priority: string }) => {
        prefs.set(row.goal_id, row.priority as GoalPriority);
    });
    return prefs;
}

// ── Goal row type ─────────────────────────────────────────────────────────────
//
// Shape used by `useGoals` and surfaced to the detail screen. New retention
// fields are optional to stay backwards-compatible with callers that haven't
// adopted them yet.

export interface Goal {
    id: string;
    user_id: string;
    name: string;
    emoji: string;
    target_amount: number;
    current_amount: number;
    created_at: string;
    percentage: number;
    is_top_goal: boolean;
    target_date?: string | null;
    is_shared: boolean;
    invite_code: string | null;
    currency_code?: string | null;
    /** Days the goal lingers after `completed_at`. NULL = forever. Default 30. */
    retention_after_completion_days?: RetentionDays;
    /** ISO timestamp the goal was marked complete; null until target is hit. */
    completed_at?: string | null;
    /**
     * Resolved for the CURRENT viewer — the shared-goal pref when one exists,
     * otherwise the row's own column. Always populated by useGoals; never write
     * it directly, go through `setGoalPriority`.
     */
    priority?: GoalPriority;
}

/**
 * Give a goal whose date has passed a new one (the Goals tab's "New date").
 * Only the date changes: the money, priority and history stay as they are.
 * `.select` makes a write that RLS silently skipped (a member of someone
 * else's shared goal) come back as a failure instead of a no-op "success".
 */
export async function rescheduleGoal(goalId: string, dayKey: string): Promise<boolean> {
    const { data, error } = await supabase
        .from('goals')
        .update({ target_date: dayKey })
        .eq('id', goalId)
        .select('id');
    if (error || !data?.length) {
        console.error('[goals] Failed to set a new date:', error ?? 'no row updated');
        return false;
    }
    emitGoalsChanged({ goalId, reason: 'updated' });
    // A dated goal holds money back from today's number, so the dashboard re-reads.
    emitDashboardInvalidate('goal-rescheduled');
    return true;
}

export type UpdateGoalTargetResult =
    | { ok: true; targetAmount: number; currentAmount: number; completedAt: string | null }
    | { ok: false; reason: 'not_allowed' | 'failed' };

/**
 * Change a goal's target (Goal detail › Edit target). ONLY target_amount is
 * written: the saved balance and history never move. The completed_at trigger
 * re-derives "reached" from the new target. Ownership is enforced by the
 * goals_owner_update RLS policy; `.select` turns a write it silently skipped
 * (a member of someone else's shared goal) into 'not_allowed', never a fake
 * success. Callers validate the amount first (lib/goalTarget parseGoalTarget).
 */
export async function updateGoalTarget(goalId: string, targetAmount: number): Promise<UpdateGoalTargetResult> {
    if (!goalId || !(targetAmount > 0)) return { ok: false, reason: 'failed' };
    try {
        const { data, error } = await supabase
            .from('goals')
            .update({ target_amount: targetAmount })
            .eq('id', goalId)
            .select('id, target_amount, current_amount, completed_at');
        if (error) {
            console.error('[goals] Failed to change the target:', error);
            return { ok: false, reason: 'failed' };
        }
        const row = data?.[0] as
            | { target_amount: number | string | null; current_amount: number | string | null; completed_at: string | null }
            | undefined;
        if (!row) return { ok: false, reason: 'not_allowed' };
        emitGoalsChanged({ goalId, reason: 'updated' });
        // The target sets how much a dated goal holds back from today's number.
        emitDashboardInvalidate('goal-target');
        return {
            ok: true,
            targetAmount: Number(row.target_amount) || targetAmount,
            currentAmount: Number(row.current_amount) || 0,
            completedAt: row.completed_at ?? null,
        };
    } catch (error) {
        console.error('[goals] Failed to change the target:', error);
        return { ok: false, reason: 'failed' };
    }
}
