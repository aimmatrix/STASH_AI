import { fetchLocalShoppingList } from './shoppingListLocalStore';
import { isUsingLocalShoppingLists } from './shoppingListStore';
import { parseShoppingPlan, type ShoppingPlan } from './shoppingLists';

export type ShoppingListSnapshot = ShoppingPlan & { list_id: string; revision: number };

/** Refresh development-only lists on every turn; production lists are read by the server. */
export async function localShoppingAtlasSnapshot(userId: string, listId?: string): Promise<ShoppingListSnapshot | undefined> {
    if (!__DEV__ || !listId || !isUsingLocalShoppingLists(userId)) return undefined;
    const list = await fetchLocalShoppingList(userId, listId);
    if (!list || list.archived || list.completed_at) return undefined;
    const plan = parseShoppingPlan(list);
    return plan ? { ...plan, list_id: list.id, revision: list.revision } : undefined;
}
