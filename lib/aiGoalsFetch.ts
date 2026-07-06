// Fetch a user's goals for AI context: goals they OWN plus goals they've JOINED
// as a shared contributor (but don't own).
//
// Why this exists: the `goals` SELECT RLS policy already returns owned + shared
// rows, but every AI-context builder was querying `.eq('user_id', userId)`,
// which actively filters the shared rows back out. That left Atlas/Solon blind
// to any goal the user contributes to but didn't create — so their savings
// advice silently omitted real commitments. This mirrors the owned+joined union
// in hooks/useGoals.ts so the AI sees the same goals the Goals tab shows.
//
// `columns` is passed straight to `.select(...)`; callers pick the shape they
// need. Sub-goals (parent_goal_id not null) are excluded so a sub-goal never
// shows up as a sibling of its parent.
import { supabase } from './supabase';

export async function fetchGoalsForAiContext<T = Record<string, unknown>>(
    userId: string,
    columns: string,
): Promise<T[]> {
    const [ownedRes, contributorRes] = await Promise.all([
        supabase
            .from('goals')
            .select(columns)
            .eq('user_id', userId)
            .is('parent_goal_id', null),
        supabase
            .from('goal_contributors')
            .select('goal_id')
            .eq('user_id', userId),
    ]);

    const owned = ((ownedRes.data as T[] | null) ?? []);

    const joinedIds = ((contributorRes.data as { goal_id: string }[] | null) ?? [])
        .map((row) => row.goal_id);

    if (joinedIds.length === 0) {
        return owned;
    }

    const { data: sharedData } = await supabase
        .from('goals')
        .select(columns)
        .in('id', joinedIds)
        .neq('user_id', userId)
        .is('parent_goal_id', null);

    return [...owned, ...(((sharedData as T[] | null)) ?? [])];
}
