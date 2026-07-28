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
//
// `optionalColumns` are columns that may not exist on the live DB yet (a client
// build can ship ahead of its migration). They're requested on the first try and
// silently dropped if Postgres reports 42703 — losing one field beats losing the
// user's entire goal list from the AI's context.
import { supabase } from './supabase';

// Postgres' undefined_column, plus PostgREST's own "column not found in schema
// cache" code — a request naming a column the live DB doesn't have yet returns
// one or the other depending on where it's rejected.
const MISSING_COLUMN_CODES = new Set(['42703', 'PGRST204']);

export async function fetchGoalsForAiContext<T = Record<string, unknown>>(
    userId: string,
    columns: string,
    optionalColumns: string[] = [],
): Promise<T[]> {
    const fullColumns = optionalColumns.length > 0
        ? `${columns}, ${optionalColumns.join(', ')}`
        : columns;

    const selectOwned = (cols: string) => supabase
        .from('goals')
        .select(cols)
        .eq('user_id', userId)
        .is('parent_goal_id', null);

    let ownedRes = await selectOwned(fullColumns);
    let effectiveColumns = fullColumns;
    if (MISSING_COLUMN_CODES.has(ownedRes.error?.code ?? '') && optionalColumns.length > 0) {
        effectiveColumns = columns;
        ownedRes = await selectOwned(columns);
    }

    const contributorRes = await supabase
        .from('goal_contributors')
        .select('goal_id')
        .eq('user_id', userId);

    const owned = ((ownedRes.data as T[] | null) ?? []);

    const joinedIds = ((contributorRes.data as { goal_id: string }[] | null) ?? [])
        .map((row) => row.goal_id);

    if (joinedIds.length === 0) {
        return owned;
    }

    const { data: sharedData } = await supabase
        .from('goals')
        .select(effectiveColumns)
        .in('id', joinedIds)
        .neq('user_id', userId)
        .is('parent_goal_id', null);

    return [...owned, ...(((sharedData as T[] | null)) ?? [])];
}
