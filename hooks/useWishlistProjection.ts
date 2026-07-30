// hooks/useWishlistProjection.ts
//
// Feeds lib/wishlistProjection.ts the two things it needs from the database:
// how much the user can save each month, and everything already competing for
// it. Used by BOTH the create screen (where the target does not exist yet) and
// the wishlist item itself — the answer must not change between "before you
// tap Create" and "after", so there is exactly one hook.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { GOALS_CHANGED_EVENT } from '../lib/goals';
import {
    deriveMonthlySavingsCapacity,
    projectTarget,
    type ProjectionTarget,
    type TargetProjection,
} from '../lib/wishlistProjection';
import { resolveGoalPriority, type GoalPriority } from '../lib/goalPriority';

/** Stand-in id for a target the user is still typing. Chosen to be impossible
 *  as a uuid so it can never collide with a real row. */
export const PROSPECTIVE_TARGET_ID = '__prospective__';

export interface WishlistFocusInput {
    /** Existing row id, or null while the user is still on the create screen. */
    id?: string | null;
    targetAmount: number;
    currentAmount?: number;
    targetDate?: string | null;
    priority: GoalPriority;
}

export interface WishlistProjectionState {
    projection: TargetProjection | null;
    /** Monthly money not already claimed by the budget. null = unknown. */
    capacity: number | null;
    loading: boolean;
    refresh: () => void;
}

interface CompetingRow {
    id: string;
    priority: GoalPriority;
    targetAmount: number;
    currentAmount: number;
    targetDate: string | null;
}

/**
 * Project a wishlist target against everything else the user is saving for.
 *
 * Pass `focus = null` to skip the work entirely (the create screen does this
 * until an amount has been typed) — the hook then reports loading: false and a
 * null projection rather than fetching.
 */
export function useWishlistProjection(
    focus: WishlistFocusInput | null,
): WishlistProjectionState {
    const { user } = useAuth();
    const [capacity, setCapacity] = useState<number | null>(null);
    const [competing, setCompeting] = useState<CompetingRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [nonce, setNonce] = useState(0);

    const refresh = useCallback(() => setNonce((n) => n + 1), []);

    useEffect(() => {
        let cancelled = false;
        if (!user?.id) {
            setLoading(false);
            return;
        }

        (async () => {
            setLoading(true);

            // `select('*')` deliberately, matching hooks/useGoals.tsx: naming
            // `priority` / `kind` / `archived_at` explicitly would hard-fail on a
            // database where the user has not yet applied those migrations, and
            // a wishlist that cannot compute is worse than one that reads a
            // couple of extra columns.
            const [profileRes, ownedRes, contributorRes, prefsRes] = await Promise.all([
                supabase
                    .from('profiles')
                    .select('monthly_income, monthly_budget')
                    .eq('id', user.id)
                    .maybeSingle(),
                supabase
                    .from('goals')
                    .select('*')
                    .eq('user_id', user.id),
                // Goals the viewer JOINED but does not own — see below.
                supabase
                    .from('goal_contributors')
                    .select('goal_id')
                    .eq('user_id', user.id),
                supabase
                    .from('goal_member_prefs')
                    .select('goal_id, priority')
                    .eq('user_id', user.id),
            ]);

            if (cancelled) return;

            // SHARED GOALS. `.eq('user_id')` above returns only OWNED rows, so a
            // goal the viewer joined — and is actively saving into — would be
            // invisible to the projection, leaving the pot looking larger than it
            // is and every wishlist answer too optimistic. That is the one
            // direction this feature must never err in.
            //
            // Resolved in two steps rather than by dropping the user_id filter,
            // mirroring hooks/useGoals.tsx exactly: membership lives in
            // `goal_contributors`, and the second read is scoped to those ids.
            const joinedIds = ((contributorRes.data ?? []) as { goal_id: string }[])
                .map((r) => r.goal_id);

            let sharedRows: Record<string, any>[] = [];
            if (joinedIds.length > 0) {
                const { data } = await supabase
                    .from('goals')
                    .select('*')
                    .in('id', joinedIds)
                    .neq('user_id', user.id);
                if (cancelled) return;
                sharedRows = (data ?? []) as Record<string, any>[];
            }

            setCapacity(deriveMonthlySavingsCapacity(profileRes.data));

            // Shared goals store the VIEWER's priority off-row; without this the
            // goal would compete at its owner's setting instead of the reader's.
            const prefs = new Map<string, GoalPriority>();
            for (const row of (prefsRes.data ?? []) as { goal_id: string; priority: string }[]) {
                prefs.set(row.goal_id, resolveGoalPriority({ id: row.goal_id, priority: row.priority }));
            }

            const rows = [
                ...((ownedRes.data ?? []) as Record<string, any>[]),
                ...sharedRows,
            ];
            setCompeting(
                rows
                    // Sub-goals are milestones carved out of a parent's target —
                    // counting both would charge the same money twice.
                    .filter((g) => !g.parent_goal_id)
                    // Archived targets stopped competing when the user shelved
                    // them. Tolerates the column being absent (pre-migration).
                    .filter((g) => !g.archived_at)
                    .map((g) => ({
                        id: String(g.id),
                        priority: resolveGoalPriority(
                            { id: String(g.id), priority: g.priority, is_shared: g.is_shared },
                            prefs,
                        ),
                        targetAmount: Number(g.target_amount) || 0,
                        currentAmount: Number(g.current_amount) || 0,
                        targetDate: g.target_date ?? null,
                    })),
            );
            setLoading(false);
        })().catch(() => {
            // A failed fetch must not wedge the screen in a spinner. Capacity
            // stays null, which renders as "we don't know yet" rather than as a
            // verdict about the user's money.
            if (!cancelled) setLoading(false);
        });

        return () => { cancelled = true; };
    }, [user?.id, nonce]);

    // Re-read when anything about the goal set changes. Without this the
    // projection keeps answering from the snapshot taken on mount: create a
    // rival target, fund one, or change a priority elsewhere in the app and the
    // wishlist would still quote the old number — the one case where being
    // stale means being confidently wrong about money. Same event every other
    // goal surface listens on (hooks/useGoals.tsx, hooks/useSubGoals.ts).
    useEffect(() => {
        const sub = DeviceEventEmitter.addListener(GOALS_CHANGED_EVENT, () => {
            setNonce((n) => n + 1);
        });
        return () => sub.remove();
    }, []);

    const projection = useMemo(() => {
        if (!focus) return null;
        if (!(Number(focus.targetAmount) > 0)) return null;
        // NOTHING until the inputs are actually in. `capacity` is null until the
        // profile read returns, and a null capacity means basis
        // 'unknown_capacity' — so emitting a projection here made the card flash
        // "we need one more thing, add your income and budget" at a user whose
        // income is on file, before correcting itself a beat later. A money
        // answer that is briefly and confidently wrong is worse than one that is
        // briefly absent, and it also let AI Suggest fire against the asking
        // price instead of the realistic figure. The caller renders its spinner
        // while this is null.
        if (loading) return null;

        const focusId = focus.id ?? PROSPECTIVE_TARGET_ID;
        const focusRow: ProjectionTarget = {
            id: focusId,
            priority: focus.priority,
            targetAmount: Number(focus.targetAmount) || 0,
            currentAmount: Number(focus.currentAmount) || 0,
            targetDate: focus.targetDate ?? null,
        };

        // Replace the stored copy of the focus target with the live one: on the
        // detail screen the user may have just changed its priority, and on the
        // create screen it is not in the table at all.
        const targets: ProjectionTarget[] = [
            ...competing.filter((c) => c.id !== focusId),
            focusRow,
        ];

        return projectTarget({
            monthlySavingsCapacity: capacity,
            targets,
            focusId,
        });
    }, [focus, competing, capacity, loading]);

    return { projection, capacity, loading, refresh };
}
