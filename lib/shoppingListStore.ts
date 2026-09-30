import { withDeadline } from './withDeadline';
import { supabase } from './supabase';
import { parseShoppingPlan, type ShoppingList, type ShoppingPlan } from './shoppingLists';
import { completeLocalShoppingList, deleteLocalShoppingList, fetchLocalActiveShoppingListCount, fetchLocalShoppingList, fetchLocalShoppingLists, saveLocalShoppingList } from './shoppingListLocalStore';

/** A missing table/schema-cache entry is a rollout state, not a connection failure. */
export class ShoppingListsUnavailableError extends Error {
    constructor() {
        super('Shopping lists are not available yet.');
        this.name = 'ShoppingListsUnavailableError';
    }
}
const unavailable = (error: { code?: string } | null) => error?.code === '42P01' || error?.code === '42703'
    || error?.code === 'PGRST204' || error?.code === 'PGRST205';
const localFallbackUsers = new Set<string>();
const isStressTestUser = (userId: string) => __DEV__ && userId === 'dev:shopping-stress';
export const isUsingLocalShoppingLists = (userId: string) => isStressTestUser(userId) || localFallbackUsers.has(userId);
const runLocalFallback = <T>(userId: string, operation: () => Promise<T>) => {
    localFallbackUsers.add(userId);
    return operation();
};
const markRemoteAvailable = (userId: string) => { localFallbackUsers.delete(userId); };

function decode(row: Record<string, any>): ShoppingList {
    const plan = parseShoppingPlan(row.plan);
    if (!plan) throw new Error('This shopping list could not be read.');
    return { ...plan, id: row.id, revision: row.revision, archived: row.archived, updated_at: row.updated_at,
        completed_at: typeof row.completed_at === 'string' ? row.completed_at : null,
        loyalty_used: row.loyalty_used === true, loyalty_program: typeof row.loyalty_program === 'string' ? row.loyalty_program : null,
        shared_prices: row.shared_prices === true };
}
export async function fetchShoppingLists(userId: string): Promise<ShoppingList[]> {
    if (isStressTestUser(userId)) return fetchLocalShoppingLists(userId);
    const { data, error } = await withDeadline(supabase.from('shopping_lists')
        .select('id, plan, revision, archived, updated_at, completed_at, loyalty_used, loyalty_program, shared_prices')
        .eq('user_id', userId).order('updated_at', { ascending: false }));
    if (unavailable(error)) return __DEV__ ? runLocalFallback(userId, () => fetchLocalShoppingLists(userId)) : Promise.reject(new ShoppingListsUnavailableError());
    if (error) throw new Error('Shopping lists could not load. Check your connection and try again.');
    markRemoteAvailable(userId);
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
    if (isStressTestUser(userId)) return fetchLocalActiveShoppingListCount(userId);
    const { count, error } = await withDeadline(supabase.from('shopping_lists').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('archived', false).is('completed_at', null));
    if (unavailable(error)) return __DEV__ ? runLocalFallback(userId, () => fetchLocalActiveShoppingListCount(userId)) : Promise.reject(new ShoppingListsUnavailableError());
    if (error) throw new Error('Shopping lists could not load. Check your connection and try again.');
    markRemoteAvailable(userId);
    return count ?? 0;
}

export async function completeShoppingList(userId: string, list: ShoppingList, plan: ShoppingPlan,
    loyaltyUsed: boolean, loyaltyProgram: string | null, sharePrices: boolean): Promise<ShoppingList> {
    const valid = parseShoppingPlan(plan);
    if (!valid) throw new Error('Check the prices and try again.');
    if (__DEV__ && isUsingLocalShoppingLists(userId)) return completeLocalShoppingList(userId, list.id, valid, list.revision,
        loyaltyUsed, loyaltyProgram, sharePrices);
    const { data, error } = await withDeadline(supabase.rpc('complete_shopping_list', {
        p_list_id: list.id, p_expected_revision: list.revision, p_plan: valid,
        p_loyalty_used: loyaltyUsed, p_loyalty_program: loyaltyUsed ? loyaltyProgram : null, p_share_prices: sharePrices,
    }));
    if (unavailable(error) || error?.code === 'PGRST202' || error?.code === '42883') {
        if (__DEV__) return runLocalFallback(userId, () => completeLocalShoppingList(userId, list.id, valid, list.revision,
            loyaltyUsed, loyaltyProgram, sharePrices));
        throw new ShoppingListsUnavailableError();
    }
    if (error) throw new Error(error.message?.includes('shopping_list_stale')
        ? 'This list changed on another screen or device. Reload before finishing.'
        : 'This list could not be finished. Please try again.');
    markRemoteAvailable(userId);
    return decode(data as Record<string, any>);
}
export async function deleteShoppingList(userId: string, id: string): Promise<void> {
    if (__DEV__ && isUsingLocalShoppingLists(userId)) return deleteLocalShoppingList(userId, id);
    const { error } = await withDeadline(supabase.from('shopping_lists').delete().eq('user_id', userId).eq('id', id));
    if (unavailable(error)) {
        if (__DEV__) return runLocalFallback(userId, () => deleteLocalShoppingList(userId, id));
        throw new ShoppingListsUnavailableError();
    }
    if (error) throw new Error('This list was not deleted. Check your connection and try again.');
    markRemoteAvailable(userId);
}
export async function fetchShoppingList(userId: string, id: string): Promise<ShoppingList | null> {
    if (__DEV__ && isUsingLocalShoppingLists(userId)) return fetchLocalShoppingList(userId, id);
    const { data, error } = await withDeadline(supabase.from('shopping_lists')
        .select('id, plan, revision, archived, updated_at, completed_at, loyalty_used, loyalty_program, shared_prices')
        .eq('user_id', userId).eq('id', id).maybeSingle());
    if (unavailable(error)) return __DEV__ ? runLocalFallback(userId, () => fetchLocalShoppingList(userId, id)) : Promise.reject(new ShoppingListsUnavailableError());
    if (error) throw new Error('Shopping list could not load. Check your connection and try again.');
    markRemoteAvailable(userId);
    return data ? decode(data) : null;
}
export async function saveShoppingList(userId: string, id: string, plan: ShoppingPlan, revision?: number, archived = false): Promise<ShoppingList> {
    const valid = parseShoppingPlan(plan);
    if (!valid) throw new Error('Check the list name, budget, quantities and prices.');
    if (__DEV__ && isUsingLocalShoppingLists(userId)) return saveLocalShoppingList(userId, id, valid, revision, archived);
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
        if (revision == null && existing?.revision === 1 && !existing.archived && !existing.completed_at) {
            return saveShoppingList(userId, id, plan, existing.revision, archived);
        }
        if (existing) throw new Error('This list changed on another screen or device. Reload before saving.');
    }
    if (unavailable(response.error)) {
        if (__DEV__) return runLocalFallback(userId, () => saveLocalShoppingList(userId, id, valid, revision, archived));
        throw new ShoppingListsUnavailableError();
    }
    if (response.error) throw new Error('Your list was not saved. Check your connection and try again.');
    if (!response.data) throw new Error('This list changed on another screen or device. Reload before saving.');
    markRemoteAvailable(userId);
    return decode(response.data);
}
