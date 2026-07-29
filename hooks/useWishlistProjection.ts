// hooks/useWishlistProjection.ts
//
// Feeds lib/wishlistProjection.ts the two things it needs from the database:
// how much the user can save each month, and everything already competing for
// it. Used by BOTH the create screen (where the target does not exist yet) and
// the wishlist item itself — the answer must not change between "before you
// tap Create" and "after", so there is exactly one hook.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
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
            const [profileRes, goalsRes, prefsRes] = await Promise.all([
                supabase
                    .from('profiles')
                    .select('monthly_income, monthly_budget')
                    .eq('id', user.id)
                    .maybeSingle(),
                supabase
                    .from('goals')
                    .select('*')
                    .eq('user_id', user.id),
                supabase
                    .from('goal_member_prefs')
                    .select('goal_id, priority')
                    .eq('user_id', user.id),
            ]);

            if (cancelled) return;

            setCapacity(deriveMonthlySavingsCapacity(profileRes.data));

            // Shared goals store the VIEWER's priority off-row; without this the
            // goal would compete at its owner's setting instead of the reader's.
            const prefs = new Map<string, GoalPriority>();
            for (const row of (prefsRes.data ?? []) as { goal_id: string; priority: string }[]) {
                prefs.set(row.goal_id, resolveGoalPriority({ id: row.goal_id, priority: row.priority }));
            }

            const rows = (goalsRes.data ?? []) as Record<string, any>[];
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

    const projection = useMemo(() => {
        if (!focus) return null;
        if (!(Number(focus.targetAmount) > 0)) return null;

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
    }, [focus, competing, capacity]);

    return { projection, capacity, loading, refresh };
}
