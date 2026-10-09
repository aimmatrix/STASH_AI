// lib/sharedGoalPlan/client.ts
//
// Reads and writes for shared goal planning (migration
// 20261009233341_shared_goal_commitments.sql). Every write goes through a
// SECURITY DEFINER RPC keyed by a request id minted ONCE per reviewed tap and
// reused for retries, so a lost response, double tap or replay never saves a
// commitment or a contribution twice.
//
// Read results keep "unavailable" (backend not migrated yet), "error" (a
// failed read) and "ok" apart: a failed read must never render as "nobody has
// chosen a contribution yet".

import { supabase } from '../supabase';
import { isPlanCadence, type PlanCadence } from '../goalCoach/schedule';
import type { MemberActivity, RosterEntry, SharedCommitment } from './planning';

const MISSING_RELATION = new Set(['42P01', 'PGRST205', 'PGRST202', '42883']);

export interface SharedPlanActivitySummary {
    windowDays: number;
    added: number;
    contributionsCount: number;
    withdrawn: number;
    withdrawalsCount: number;
    lastContributionAt: string | null;
}

export interface SharedPlanData {
    goal: {
        id: string;
        ownerId: string;
        target_amount: number;
        current_amount: number;
        target_date: string | null;
        currency: string;
        archived: boolean;
    };
    roster: RosterEntry[];
    commitments: SharedCommitment[];
    /**
     * One synthetic row per commitment: the member's NET recorded amount since
     * acceptance, dated at acceptance. That is all the fulfilment rule uses
     * (lib/sharedGoalPlan/planning.ts), and it avoids shipping every other
     * member's individual withdrawal events to the device.
     */
    activity: MemberActivity[];
    summary: SharedPlanActivitySummary | null;
    /** Server time of the read, for "as of" freshness. */
    generatedAt: string | null;
}

export type SharedPlanRead =
    | { status: 'ok'; data: SharedPlanData }
    | { status: 'unavailable' }
    | { status: 'not_a_member' }
    | { status: 'error' };

interface CommitmentRow {
    user_id?: string;
    amount?: number | string;
    currency_code?: string;
    cadence?: string;
    first_due_date?: string | null;
    revision?: number;
    accepted_at?: string;
    updated_at?: string | null;
    recorded_net_since_accept?: number | string | null;
}

export function mapCommitmentRow(row: CommitmentRow | null | undefined): SharedCommitment | null {
    if (!row || !row.user_id || !row.accepted_at) return null;
    const amount = Number(row.amount);
    if (!isPlanCadence(row.cadence) || !Number.isFinite(amount) || amount <= 0) return null;
    return {
        userId: row.user_id,
        amount,
        currency: (row.currency_code ?? '').toUpperCase(),
        cadence: row.cadence as PlanCadence,
        firstDueDate: row.first_due_date ?? null,
        revision: Number(row.revision) || 1,
        acceptedAt: row.accepted_at,
        updatedAt: row.updated_at ?? null,
    };
}

/** Pure: the RPC payload → typed data. Exported for tests. */
export function parseSharedPlanPayload(raw: unknown, viewerId: string): SharedPlanRead {
    const r = (raw ?? {}) as Record<string, any>;
    if (r.error === 'not_a_member' || r.error === 'goal_not_found') return { status: 'not_a_member' };
    if (r.error || !r.goal) return { status: 'error' };
    // Account switch while a read was in flight: never show another user's view.
    if (r.caller_id && r.caller_id !== viewerId) return { status: 'error' };
    const g = r.goal as Record<string, any>;
    const roster: RosterEntry[] = [];
    const seen = new Set<string>();
    for (const m of (Array.isArray(r.members) ? r.members : []) as { user_id?: string; is_owner?: boolean }[]) {
        if (!m?.user_id || seen.has(m.user_id)) continue;
        seen.add(m.user_id);
        roster.push({ userId: m.user_id, isOwner: m.is_owner === true });
    }
    roster.sort((a, b) => Number(b.isOwner) - Number(a.isOwner));
    const commitments: SharedCommitment[] = [];
    const activity: MemberActivity[] = [];
    for (const row of (Array.isArray(r.commitments) ? r.commitments : []) as CommitmentRow[]) {
        const c = mapCommitmentRow(row);
        if (!c) continue;
        commitments.push(c);
        const net = Number(row.recorded_net_since_accept ?? 0);
        if (Number.isFinite(net) && net !== 0) activity.push({ userId: c.userId, amount: net, createdAt: c.acceptedAt });
    }
    const a = r.activity as Record<string, any> | null | undefined;
    return {
        status: 'ok',
        data: {
            goal: {
                id: String(g.id),
                ownerId: String(g.user_id ?? ''),
                target_amount: Number(g.target_amount ?? 0),
                current_amount: Number(g.current_amount ?? 0),
                target_date: g.target_date ?? null,
                currency: String(g.currency_code || 'GBP').toUpperCase(),
                archived: !!g.archived_at,
            },
            roster,
            commitments,
            activity,
            summary: a
                ? {
                    windowDays: Number(a.window_days) || 30,
                    added: Number(a.added) || 0,
                    contributionsCount: Number(a.contributions_count) || 0,
                    withdrawn: Number(a.withdrawn) || 0,
                    withdrawalsCount: Number(a.withdrawals_count) || 0,
                    lastContributionAt: a.last_contribution_at ?? null,
                }
                : null,
            generatedAt: r.generated_at ?? null,
        },
    };
}

export async function fetchSharedGoalPlan(goalId: string, viewerId: string): Promise<SharedPlanRead> {
    if (!goalId || !viewerId) return { status: 'error' };
    try {
        const { data, error } = await supabase.rpc('get_shared_goal_plan', { p_goal_id: goalId });
        if (error) return MISSING_RELATION.has(error.code ?? '') ? { status: 'unavailable' } : { status: 'error' };
        return parseSharedPlanPayload(data, viewerId);
    } catch {
        return { status: 'error' };
    }
}

export type CommitmentWrite =
    | { status: 'saved'; commitment: SharedCommitment; duplicate: boolean }
    | { status: 'conflict'; commitment: SharedCommitment | null; revision: number | null }
    | { status: 'unavailable' }
    | { status: 'error'; code: string };

/**
 * "Share my commitment". Writes the CALLER's own row only (there is no user
 * parameter). `requestId` is minted once per review and reused on retry.
 */
export async function saveSharedCommitment(input: {
    goalId: string;
    amount: number;
    cadence: PlanCadence;
    firstDueDate: string | null;
    expectedRevision: number | null;
    requestId: string;
}): Promise<CommitmentWrite> {
    try {
        const { data, error } = await supabase.rpc('save_shared_goal_commitment', {
            p_goal_id: input.goalId,
            p_amount: input.amount,
            p_cadence: input.cadence,
            p_first_due_date: input.cadence === 'when_paid' ? null : input.firstDueDate,
            p_expected_revision: input.expectedRevision,
            p_request_id: input.requestId,
        });
        if (error) {
            return MISSING_RELATION.has(error.code ?? '')
                ? { status: 'unavailable' }
                : { status: 'error', code: error.code || 'rpc_failed' };
        }
        const r = (data ?? {}) as { success?: boolean; duplicate?: boolean; error?: string; commitment?: CommitmentRow | null; revision?: number | null };
        if (r.error === 'revision_conflict') {
            return { status: 'conflict', commitment: mapCommitmentRow(r.commitment), revision: r.revision ?? null };
        }
        if (!r.success) return { status: 'error', code: r.error || 'rpc_failed' };
        const c = mapCommitmentRow(r.commitment);
        return c ? { status: 'saved', commitment: c, duplicate: !!r.duplicate } : { status: 'error', code: 'bad_response' };
    } catch {
        return { status: 'error', code: 'network' };
    }
}

export type SharedContributionResult =
    | { status: 'recorded'; duplicate: boolean; contributionId: string | null; newTotal: number | null; goalReached: boolean }
    /** Backend not migrated: the caller may use the legacy path. */
    | { status: 'unavailable' }
    /** The server refused it (validation). Nothing was recorded. */
    | { status: 'rejected'; code: string; message: string | null }
    /** No answer: it may or may not have landed. Retry with the SAME request id. */
    | { status: 'uncertain' };

export async function recordSharedContribution(input: {
    goalId: string;
    goalAmount: number;
    sourceAmount: number;
    sourceCurrency: string;
    exchangeRate: number;
    walletAmount: number;
    note: string | null;
    subGoalId: string | null;
    requestId: string;
}): Promise<SharedContributionResult> {
    try {
        const { data, error } = await supabase.rpc('record_shared_goal_contribution', {
            p_goal_id: input.goalId,
            p_goal_amount: input.goalAmount,
            p_source_amount: input.sourceAmount,
            p_source_currency: input.sourceCurrency,
            p_exchange_rate: input.exchangeRate,
            p_wallet_amount: input.walletAmount,
            p_note: input.note,
            p_sub_goal_id: input.subGoalId,
            p_request_id: input.requestId,
        });
        if (error) {
            if (MISSING_RELATION.has(error.code ?? '')) return { status: 'unavailable' };
            // A transport failure has no Postgres code: the outcome is unknown.
            return error.code ? { status: 'rejected', code: error.code, message: null } : { status: 'uncertain' };
        }
        const r = (data ?? {}) as { success?: boolean; duplicate?: boolean; error?: string; message?: string; contribution_id?: string; new_total?: number | string; goal_reached?: boolean };
        if (!r.success) return { status: 'rejected', code: r.error || 'rpc_failed', message: r.message ?? null };
        const total = r.new_total == null ? null : Number(r.new_total);
        return {
            status: 'recorded',
            duplicate: !!r.duplicate,
            contributionId: typeof r.contribution_id === 'string' ? r.contribution_id : null,
            newTotal: Number.isFinite(total as number) ? (total as number) : null,
            goalReached: r.goal_reached === true,
        };
    } catch {
        return { status: 'uncertain' };
    }
}
