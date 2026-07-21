// hooks/useSharedGoalCounts.ts
//
// How many goals do I share with each of my friends? `list_friends_overview`
// doesn't return this (the friends RPC never touches goals), but the data is
// readable client-side under existing RLS, so this derives it with two reads.
//
// Why two queries rather than one join: a goal's participants come from two
// places — the owner (`goals.user_id`) and the contributor rows
// (`goal_contributors`). A goal owner does not necessarily have a
// `goal_contributors` row for their own goal, so counting contributors alone
// would miss every goal a friend owns and I merely joined.
//
// RLS does the access control for us:
//   - `goals` returns goals I own plus shared goals I'm a member of.
//   - `goal_contributors` returns rows for goals I own or contribute to.
// So everything read here is already visible to this user; we never see the
// membership of goals we have nothing to do with.

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

/** friend user_id → number of goals shared with the signed-in user. */
export type SharedGoalCounts = Record<string, number>;

const EMPTY: SharedGoalCounts = {};

export function useSharedGoalCounts(enabled = true) {
    const { user } = useAuth();
    const [counts, setCounts] = useState<SharedGoalCounts>(EMPTY);

    const refresh = useCallback(async () => {
        const me = user?.id;
        if (!me || !enabled) {
            setCounts(EMPTY);
            return;
        }

        try {
            const [goalsRes, contribRes] = await Promise.all([
                // Active goals only — a finished goal isn't useful context on a
                // friend row, and counting it would overstate what we share now.
                supabase.from('goals').select('id, user_id').is('completed_at', null),
                supabase.from('goal_contributors').select('goal_id, user_id'),
            ]);

            // A partial failure would silently undercount, which reads as
            // "we share nothing" — worse than showing no context at all. Bail
            // out entirely instead.
            if (goalsRes.error || contribRes.error) {
                setCounts(EMPTY);
                return;
            }

            const goals = (goalsRes.data ?? []) as { id: string; user_id: string }[];
            const contributors = (contribRes.data ?? []) as { goal_id: string; user_id: string }[];

            const activeGoalIds = new Set(goals.map((g) => g.id));

            // goal_id → everyone taking part (owner + contributors).
            const participants = new Map<string, Set<string>>();
            const add = (goalId: string, userId: string) => {
                if (!activeGoalIds.has(goalId)) return;
                let set = participants.get(goalId);
                if (!set) {
                    set = new Set<string>();
                    participants.set(goalId, set);
                }
                set.add(userId);
            };

            for (const g of goals) add(g.id, g.user_id);
            for (const c of contributors) add(c.goal_id, c.user_id);

            // Only goals I'm actually part of count as "shared with me".
            const next: SharedGoalCounts = {};
            for (const [, people] of participants) {
                if (!people.has(me)) continue;
                for (const person of people) {
                    if (person === me) continue;
                    next[person] = (next[person] ?? 0) + 1;
                }
            }

            setCounts(next);
        } catch {
            setCounts(EMPTY);
        }
    }, [user?.id, enabled]);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    return { counts, refresh };
}
