import { DeviceEventEmitter } from 'react-native';
import { supabase } from './supabase';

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
}
