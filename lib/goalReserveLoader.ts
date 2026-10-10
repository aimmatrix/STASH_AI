// lib/goalReserveLoader.ts — THE one fetch that feeds the priority-weighted
// target reservation (lib/goalReserve.ts) into deriveSafeToSpend.
//
// Every surface that quotes safe-to-spend — dashboard, Atlas (text + voice),
// Solon's pre-check, the Money Profile pulse, exports — must reserve for the
// SAME targets with the SAME priorities, or the create-target flow's promise
// ("we're holding back £3/day for this") becomes a lie the moment the user opens
// Atlas. Rather than let six call sites each write their own goals query, they
// all call this.
//
// Deliberately fails OPEN (empty list = no reservation, i.e. the pre-feature
// figure). A goals fetch that errors must never take the safe-to-spend number
// down with it.

import { supabase } from './supabase';
import { fetchGoalPriorityPrefs } from './goals';
import type { GoalPriority } from './goalPriority';
import type { GoalContribution, ReservableGoal } from './goalReserve';
import { fetchGoalPlans } from './goalPlans';
import { toReservablePlan } from './goalCoach/types';

export interface GoalReserveInputsBundle {
    goals: ReservableGoal[];
    prefs: Map<string, GoalPriority>;
    /**
     * profiles.sts_reserve_basis: false = the user opted out of reserving for
     * targets, so deriveSafeToSpend must not SUBTRACT the reserve. Anything other
     * than an explicit false (missing column, null, fetch failure) means reserve,
     * the same rule supabase/functions/cashflow-summary applies. Pass it straight
     * through as `reserveForTargets`.
     */
    reserveForTargets: boolean;
    /**
     * Signed goal-currency contribution rows (withdrawals negative) over the last
     * CONTRIBUTION_LOOKBACK_DAYS — the engine keeps only those since the pay
     * cycle start. Feeds the budget-mode cycle hold (lib/goalReserve.ts) so
     * paying into a goal is headline-neutral. null/omitted = the read failed or
     * was skipped → the engine falls back to current remaining (documented
     * residual). [] = read fine, nothing contributed.
     */
    contributions?: GoalContribution[] | null;
}

const EMPTY: GoalReserveInputsBundle = { goals: [], prefs: new Map(), reserveForTargets: true, contributions: null };

/** Wider than any pay cycle (monthly ≤ 31 days + slack), so the engine can
 *  filter to its own cycleStart without this loader needing the profile. */
export const CONTRIBUTION_LOOKBACK_DAYS = 45;

// Columns that a client build shipping ahead of its migration may not have yet.
// Requested first, dropped on 42703/PGRST204 — losing the priority column beats
// losing every goal (and therefore every reservation).
const OPTIONAL_COLUMNS = 'priority, archived_at, completed_at';
const BASE_COLUMNS = 'id, name, target_amount, current_amount, target_date, is_shared, currency_code, created_at';
const MISSING_COLUMN_CODES = new Set(['42703', 'PGRST204']);

/**
 * Goals the reservation applies to, plus the viewer's shared-goal priorities.
 *
 * NO `.eq('user_id', ...)` filter: the `goals` SELECT RLS policy already returns
 * owned AND joined-shared rows, and filtering client-side would drop a shared
 * HIGH target the user is actively funding — the exact commitment the feature
 * exists to protect (known repo gotcha: project_goal_queries_shared_membership).
 * Sub-goals are excluded so a sub-goal never reserves alongside its parent.
 */
export async function loadGoalReserveInputs(
    viewerUserId: string,
): Promise<GoalReserveInputsBundle> {
    if (!viewerUserId) return EMPTY;

    // The opt-out is read independently of the goals query and carried into EVERY
    // return path below: a goals error or timeout must not turn an opted-out user
    // back into one who "reserves" (their surfaces would claim money is held
    // back). loadReserveBasis never rejects.
    const basisPromise = loadReserveBasis(viewerUserId);

    try {
        const select = (cols: string) => supabase
            .from('goals')
            .select(cols)
            .is('parent_goal_id', null);

        let res = await select(`${BASE_COLUMNS}, ${OPTIONAL_COLUMNS}`);
        if (MISSING_COLUMN_CODES.has(res.error?.code ?? '')) {
            res = await select(BASE_COLUMNS);
        }
        if (res.error || !res.data) {
            return { ...EMPTY, reserveForTargets: await basisPromise };
        }

        const rawGoals = res.data as unknown as ReservableGoal[];
        const [prefs, contributions, reserveForTargets, plans] = await Promise.all([
            fetchGoalPriorityPrefs(viewerUserId),
            loadGoalContributions(viewerUserId, rawGoals.map(g => g.id)),
            basisPromise,
            // The viewer's accepted plans (lib/goalReserve.ts ReservableGoal.plan).
            // Unreadable → null → every goal keeps its deadline-derived hold.
            fetchGoalPlans(viewerUserId, rawGoals.map(g => g.id)),
        ]);
        const goals = plans
            ? rawGoals.map(g => ({ ...g, plan: toReservablePlan(plans.get(g.id)) }))
            : rawGoals;
        return { goals, prefs, contributions, reserveForTargets };
    } catch {
        return { ...EMPTY, reserveForTargets: await basisPromise };
    }
}

/**
 * The viewer's `sts_reserve_basis` opt-out. Tolerates a database (or a row) that
 * doesn't have the column: any error or non-false value reads as "reserve".
 */
async function loadReserveBasis(viewerUserId: string): Promise<boolean> {
    try {
        const { data, error } = await supabase
            .from('profiles')
            .select('sts_reserve_basis')
            .eq('id', viewerUserId)
            .maybeSingle();
        if (error) return true;
        return (data as { sts_reserve_basis?: boolean | null } | null)?.sts_reserve_basis !== false;
    } catch {
        return true;
    }
}

/**
 * goal_contributions (+ the viewer's own goal_withdrawals, negated) for the
 * given goals over the last CONTRIBUTION_LOOKBACK_DAYS. Fails to null — the
 * engine then degrades to current remaining rather than the read taking the
 * safe-to-spend number down. `own` marks the viewer's rows: another member's
 * contribution to a shared goal moves current_amount but did not leave THIS
 * user's wallet. (RLS shows a viewer only their own withdrawals; another
 * member's withdrawal from a shared goal is invisible here — a small residual.)
 */
export async function loadGoalContributions(
    viewerUserId: string,
    goalIds: string[],
    now: Date = new Date(),
): Promise<GoalContribution[] | null> {
    if (!viewerUserId) return null;
    if (goalIds.length === 0) return [];
    try {
        const since = new Date(now.getTime() - CONTRIBUTION_LOOKBACK_DAYS * 24 * 60 * 60 * 1000).toISOString();
        const [contribRes, withdrawRes] = await Promise.all([
            supabase
                .from('goal_contributions')
                .select('goal_id, contributor_id, amount, created_at')
                .in('goal_id', goalIds)
                .gte('created_at', since),
            supabase
                .from('goal_withdrawals')
                .select('goal_id, withdrawer_id, amount, created_at')
                .in('goal_id', goalIds)
                .eq('withdrawer_id', viewerUserId)
                .gte('created_at', since),
        ]);
        if (contribRes.error || !contribRes.data) return null;
        const rows: GoalContribution[] = (contribRes.data as any[]).map(r => ({
            goal_id: r.goal_id,
            amount: r.amount,
            created_at: r.created_at,
            own: r.contributor_id === viewerUserId,
        }));
        // A failed withdrawals read only costs precision (a withdrawal not
        // netted off), so it degrades to "no withdrawals" rather than null.
        if (!withdrawRes.error && Array.isArray(withdrawRes.data)) {
            for (const w of withdrawRes.data as any[]) {
                rows.push({ goal_id: w.goal_id, amount: -Math.abs(Number(w.amount) || 0), created_at: w.created_at, own: true });
            }
        }
        return rows;
    } catch {
        return null;
    }
}
