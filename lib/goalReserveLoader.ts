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
import type { ReservableGoal } from './goalReserve';

export interface GoalReserveInputsBundle {
    goals: ReservableGoal[];
    prefs: Map<string, GoalPriority>;
}

const EMPTY: GoalReserveInputsBundle = { goals: [], prefs: new Map() };

// Columns that a client build shipping ahead of its migration may not have yet.
// Requested first, dropped on 42703/PGRST204 — losing the priority column beats
// losing every goal (and therefore every reservation).
const OPTIONAL_COLUMNS = 'priority, archived_at, completed_at';
const BASE_COLUMNS = 'id, name, target_amount, current_amount, target_date, is_shared, currency_code';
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

    try {
        const select = (cols: string) => supabase
            .from('goals')
            .select(cols)
            .is('parent_goal_id', null);

        let res = await select(`${BASE_COLUMNS}, ${OPTIONAL_COLUMNS}`);
        if (MISSING_COLUMN_CODES.has(res.error?.code ?? '')) {
            res = await select(BASE_COLUMNS);
        }
        if (res.error || !res.data) return EMPTY;

        const prefs = await fetchGoalPriorityPrefs(viewerUserId);
        return { goals: res.data as unknown as ReservableGoal[], prefs };
    } catch {
        return EMPTY;
    }
}
