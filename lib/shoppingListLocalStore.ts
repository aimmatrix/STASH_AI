import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseShoppingPlan, type ShoppingList, type ShoppingPlan } from './shoppingLists';

const key = (userId: string) => `@stashai:dev_shopping_lists:${userId}`;

// Each account's collection lives in one storage value. Serialize the complete
// read/check/write operation so simultaneous screens cannot lose sibling lists
// or both pass the same revision check. A failed write must not block the queue.
const mutations = new Map<string, Promise<void>>();
async function mutate<T>(userId: string, operation: () => Promise<T>): Promise<T> {
    const result = (mutations.get(userId) ?? Promise.resolve()).then(operation);
    const settled = result.then(() => {}, () => {});
    mutations.set(userId, settled);
    try {
        return await result;
    } finally {
        if (mutations.get(userId) === settled) mutations.delete(userId);
    }
}

function decode(value: unknown): ShoppingList | null {
    if (!value || typeof value !== 'object') return null;
    const row = value as Partial<ShoppingList>;
    const plan = parseShoppingPlan(row);
    if (!plan || typeof row.id !== 'string' || !Number.isInteger(row.revision) || (row.revision ?? 0) < 1 ||
        typeof row.archived !== 'boolean' || typeof row.updated_at !== 'string') return null;
    return { ...plan, id: row.id, revision: row.revision!, archived: row.archived, updated_at: row.updated_at,
        completed_at: typeof row.completed_at === 'string' ? row.completed_at : null,
        loyalty_used: row.loyalty_used === true, loyalty_program: typeof row.loyalty_program === 'string' ? row.loyalty_program : null,
        shared_prices: row.shared_prices === true };
}

async function read(userId: string): Promise<ShoppingList[]> {
    const raw = await AsyncStorage.getItem(key(userId));
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.map(decode).filter((list): list is ShoppingList => list !== null)
            .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    } catch {
        return [];
    }
}

async function write(userId: string, lists: ShoppingList[]) {
    await AsyncStorage.setItem(key(userId), JSON.stringify(lists));
}

export const fetchLocalShoppingLists = read;
export async function fetchLocalShoppingList(userId: string, id: string) {
    return (await read(userId)).find(list => list.id === id) ?? null;
}
export async function fetchLocalActiveShoppingListCount(userId: string) {
    return (await read(userId)).filter(list => !list.archived && !list.completed_at).length;
}
export async function deleteLocalShoppingList(userId: string, id: string) {
    return mutate(userId, async () => {
        const lists = await read(userId);
        await write(userId, lists.filter(list => list.id !== id));
    });
}
export async function saveLocalShoppingList(userId: string, id: string, plan: ShoppingPlan, revision?: number, archived = false): Promise<ShoppingList> {
    const valid = parseShoppingPlan(plan);
    if (!valid) throw new Error('Check the list name, budget, quantities and prices.');
    return mutate(userId, async () => {
        const lists = await read(userId);
        const index = lists.findIndex(list => list.id === id);
        const current = index >= 0 ? lists[index] : null;
        if (current && current.archived === archived && (revision == null || current.revision === revision + 1) &&
            JSON.stringify(parseShoppingPlan(current)) === JSON.stringify(valid)) return current;
        if (revision != null && (!current || current.revision !== revision)) {
            throw new Error('This list changed on another screen or device. Reload before saving.');
        }
        if (revision == null && current && (current.revision !== 1 || current.archived || current.completed_at)) {
            throw new Error('This list changed on another screen or device. Reload before saving.');
        }
        const next: ShoppingList = { ...valid, id, revision: current ? current.revision + 1 : 1, archived, updated_at: new Date().toISOString(),
            completed_at: current?.completed_at ?? null, loyalty_used: current?.loyalty_used ?? false,
            loyalty_program: current?.loyalty_program ?? null, shared_prices: current?.shared_prices ?? false };
        if (index >= 0) lists[index] = next;
        else lists.push(next);
        await write(userId, lists);
        return next;
    });
}

export async function completeLocalShoppingList(userId: string, id: string, plan: ShoppingPlan, revision: number,
    loyaltyUsed: boolean, loyaltyProgram: string | null, sharePrices: boolean): Promise<ShoppingList> {
    const valid = parseShoppingPlan(plan);
    if (!valid) throw new Error('Check the prices and try again.');
    const bought = valid.items.filter(item => item.purchased);
    if (!bought.length || bought.some(item => item.actual_total === null)) {
        throw new Error('Enter what you paid for every bought item.');
    }
    return mutate(userId, async () => {
        const lists = await read(userId);
        const index = lists.findIndex(list => list.id === id);
        const current = index >= 0 ? lists[index] : null;
        if (!current || current.revision !== revision || current.archived || current.completed_at) {
            throw new Error('This list changed on another screen or device. Reload before finishing.');
        }
        const now = new Date().toISOString();
        const next: ShoppingList = { ...valid, id, revision: revision + 1, archived: false, updated_at: now, completed_at: now,
            loyalty_used: loyaltyUsed, loyalty_program: loyaltyUsed ? loyaltyProgram?.trim().slice(0, 80) || null : null,
            shared_prices: sharePrices };
        lists[index] = next;
        await write(userId, lists);
        return next;
    });
}
