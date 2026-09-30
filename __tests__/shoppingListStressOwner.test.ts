import AsyncStorage from '@react-native-async-storage/async-storage';
import { completeShoppingList, deleteShoppingList, fetchActiveShoppingListCount, fetchShoppingList, fetchShoppingLists, isUsingLocalShoppingLists, saveShoppingList } from '../lib/shoppingListStore';

const mockFrom = jest.fn();
const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { from: (...args: unknown[]) => mockFrom(...args), rpc: (...args: unknown[]) => mockRpc(...args) } }));
const owner = 'dev:shopping-stress';
const plan = { name: 'Dummy shop', store: '', currency_code: 'GBP', budget: 30, buffer_percent: 0,
    items: [{ id: 'milk', name: 'Milk', category: 'Food', quantity: 2, estimated_unit_price: 2, priority: 'important' as const, purchased: false, actual_total: null }] };

beforeEach(async () => { jest.clearAllMocks(); await AsyncStorage.clear(); });

it('routes the entire dummy owner lifecycle locally without a network write or read', async () => {
    expect(isUsingLocalShoppingLists(owner)).toBe(true);
    expect(await fetchShoppingLists(owner)).toEqual([]);
    expect(await fetchActiveShoppingListCount(owner)).toBe(0);
    const created = await saveShoppingList(owner, 'dummy-list', plan);
    expect(await fetchShoppingList(owner, 'dummy-list')).toEqual(created);
    expect(await fetchActiveShoppingListCount(owner)).toBe(1);
    const completed = await completeShoppingList(owner, created, {
        ...plan, items: [{ ...plan.items[0], purchased: true, actual_total: 4 }],
    }, false, null, false);
    expect(completed.completed_at).toEqual(expect.any(String));
    expect(await fetchActiveShoppingListCount(owner)).toBe(0);
    await deleteShoppingList(owner, 'dummy-list');
    expect(await fetchShoppingLists(owner)).toEqual([]);
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
});

it('does not opt any other account into the dummy owner route', async () => {
    mockFrom.mockImplementation(() => { throw new Error('Remote route reached'); });
    await expect(fetchShoppingLists(`${owner}-other`)).rejects.toThrow('Remote route reached');
    expect(isUsingLocalShoppingLists(`${owner}-other`)).toBe(false);
});

it('disables the dummy owner route in a release build', async () => {
    const previous = __DEV__;
    (global as typeof globalThis & { __DEV__: boolean }).__DEV__ = false;
    mockFrom.mockImplementation(() => { throw new Error('Remote route reached'); });
    try {
        expect(isUsingLocalShoppingLists(owner)).toBe(false);
        await expect(fetchShoppingLists(owner)).rejects.toThrow('Remote route reached');
        await expect(saveShoppingList(owner, 'dummy-list', plan)).rejects.toThrow('Remote route reached');
    } finally {
        (global as typeof globalThis & { __DEV__: boolean }).__DEV__ = previous;
    }
});
