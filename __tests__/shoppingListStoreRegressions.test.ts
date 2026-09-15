/** Regressions from the 2026-09-15 shopping-list stress test (store-level). */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchActiveShoppingListCount, fetchShoppingLists, isUsingLocalShoppingLists, ShoppingListsUnavailableError } from '../lib/shoppingListStore';
const mockResponse: { data: unknown; error: unknown; count?: number } = { data: null, error: null };
const mockSelect = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { from: () => {
    const chain: Record<string, unknown> = {};
    Object.assign(chain, { select: (...a: unknown[]) => { mockSelect(...a); return chain; }, eq: () => chain, is: () => chain, order: () => Promise.resolve(mockResponse), then: (r: (v: unknown) => void) => Promise.resolve(mockResponse).then(r) });
    return chain;
} } }));
const plan = { name: 'School', store: '', currency_code: 'GBP', budget: 200, buffer_percent: 10, items: [] };
const row = { id: 'list-1', plan, revision: 1, archived: false, updated_at: '2026-09-15' };
beforeEach(async () => { jest.clearAllMocks(); await AsyncStorage.clear(); mockResponse.data = []; mockResponse.error = null; });

it('09 skips a row this client cannot read instead of failing every list', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockResponse.data = [row, { id: 'bad', plan: { name: 'X' }, revision: 1, archived: false, updated_at: '' }];
    await expect(fetchShoppingLists('owner-1')).resolves.toHaveLength(1);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/unreadable/), 'bad');
    warn.mockRestore();
});
it('17 the dashboard count is a HEAD request, not every plan in full', async () => {
    mockResponse.count = 3;
    await expect(fetchActiveShoppingListCount('owner-1')).resolves.toBe(3);
    expect(mockSelect).toHaveBeenCalledWith('id', { count: 'exact', head: true });
});

it.each(['42P01', 'PGRST205'])('uses local test storage when shopping storage is missing in development (%s)', async code => {
    mockResponse.error = { code, message: 'Missing shopping_lists table' };
    await expect(fetchShoppingLists('owner-1')).resolves.toEqual([]);
    await expect(fetchActiveShoppingListCount('owner-1')).resolves.toBe(0);
    expect(isUsingLocalShoppingLists('owner-1')).toBe(true);
});

it('keeps the quiet unavailable state for release builds with missing storage', async () => {
    const previous = __DEV__;
    (global as typeof globalThis & { __DEV__: boolean }).__DEV__ = false;
    mockResponse.error = { code: 'PGRST205', message: 'Missing shopping_lists table' };
    try {
        await expect(fetchShoppingLists('owner-1')).rejects.toBeInstanceOf(ShoppingListsUnavailableError);
    } finally {
        (global as typeof globalThis & { __DEV__: boolean }).__DEV__ = previous;
    }
});

it('returns an empty collection for a successful read with no lists', async () => {
    mockResponse.count = 0;
    await expect(fetchShoppingLists('owner-1')).resolves.toEqual([]);
    await expect(fetchActiveShoppingListCount('owner-1')).resolves.toBe(0);
});

it.each(['42501', 'PGRST301', ''])('does not disguise permission, authentication or network failures (%s) as unavailable storage', async code => {
    mockResponse.error = { code, message: 'Request failed' };
    await expect(fetchShoppingLists('owner-1')).rejects.toThrow('Check your connection');
    await expect(fetchActiveShoppingListCount('owner-1')).rejects.toThrow('Check your connection');
});
