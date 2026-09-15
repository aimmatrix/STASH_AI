import { withDeadline } from './withDeadline';
import { supabase } from './supabase';
import { parseShoppingPlan, type ShoppingList, type ShoppingPlan } from './shoppingLists';

function decode(row: Record<string, any>): ShoppingList {
    const plan = parseShoppingPlan(row.plan);
    if (!plan) throw new Error('This shopping list could not be read.');
    return { ...plan, id: row.id, revision: row.revision, archived: row.archived, updated_at: row.updated_at };
}
export async function fetchShoppingLists(userId: string): Promise<ShoppingList[]> {
    const { data, error } = await withDeadline(supabase.from('shopping_lists').select('*').eq('user_id', userId).order('updated_at', { ascending: false }));
    if (error) throw new Error('Shopping lists could not load. Check your connection and try again.');
    // One row this client can't read (a newer plan shape, a hand-edited row)
    // must not take every other list down with it.
    const lists: ShoppingList[] = [];
    for (const row of data ?? []) {
        try { lists.push(decode(row)); } catch { console.warn('[shopping] skipped unreadable list', row?.id); }
    }
    return lists;
}
/** Dashboard widget: a count is all it shows, so a count is all it fetches. */
export async function fetchActiveShoppingListCount(userId: string): Promise<number> {
    const { count, error } = await withDeadline(supabase.from('shopping_lists').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('archived', false));
    if (error) throw new Error('Shopping lists could not load. Check your connection and try again.');
    return count ?? 0;
}
export async function deleteShoppingList(userId: string, id: string): Promise<void> {
    const { error } = await withDeadline(supabase.from('shopping_lists').delete().eq('user_id', userId).eq('id', id));
    if (error) throw new Error('This list was not deleted. Check your connection and try again.');
}
export async function fetchShoppingList(userId: string, id: string): Promise<ShoppingList | null> {
    const { data, error } = await withDeadline(supabase.from('shopping_lists').select('*').eq('user_id', userId).eq('id', id).maybeSingle());
    if (error) throw new Error('Shopping list could not load. Check your connection and try again.');
    return data ? decode(data) : null;
}
export async function saveShoppingList(userId: string, id: string, plan: ShoppingPlan, revision?: number, archived = false): Promise<ShoppingList> {
    const valid = parseShoppingPlan(plan);
    if (!valid) throw new Error('Check the list name, budget, quantities and prices.');
    const response = revision == null
        ? await withDeadline(supabase.from('shopping_lists').insert({ id, user_id: userId, plan: valid, archived }).select('*').single())
        : await withDeadline(supabase.from('shopping_lists').update({ plan: valid, archived, revision: revision + 1, updated_at: new Date().toISOString() })
            .eq('user_id', userId).eq('id', id).eq('revision', revision).select('*').maybeSingle());
    // Lost responses are safe to retry. The same id and exact content resolve
    // to the prior successful save; different content is always a conflict.
    if ((revision == null && response.error?.code === '23505') || (!response.error && !response.data)) {
        const existing = await fetchShoppingList(userId, id);
        if (existing && existing.archived === archived && (revision == null || existing.revision === revision + 1) &&
            JSON.stringify(parseShoppingPlan(existing)) === JSON.stringify(valid)) return existing;
        // A create whose response was lost, then edited: the row is the user's
        // own, seconds old, so the create simply becomes its first update.
        // Without this every retry re-takes the insert path and dead-ends.
        if (revision == null && existing) return saveShoppingList(userId, id, plan, existing.revision, archived);
    }
    if (response.error) throw new Error('Your list was not saved. Check your connection and try again.');
    if (!response.data) throw new Error('This list changed on another screen or device. Reload before saving.');
    return decode(response.data);
}
