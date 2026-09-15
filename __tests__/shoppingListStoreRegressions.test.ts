/** Regressions from the 2026-09-15 shopping-list stress test (store-level). */
import { fetchActiveShoppingListCount, fetchShoppingLists } from '../lib/shoppingListStore';
const mockResponse: { data: unknown; error: unknown; count?: number } = { data: null, error: null };
const mockSelect = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { from: () => {
    const chain: Record<string, unknown> = {};
    Object.assign(chain, { select: (...a: unknown[]) => { mockSelect(...a); return chain; }, eq: () => chain, order: () => Promise.resolve(mockResponse), then: (r: (v: unknown) => void) => Promise.resolve(mockResponse).then(r) });
    return chain;
} } }));
const plan = { name: 'School', store: '', currency_code: 'GBP', budget: 200, buffer_percent: 10, items: [] };
const row = { id: 'list-1', plan, revision: 1, archived: false, updated_at: '2026-09-15' };
beforeEach(() => { jest.clearAllMocks(); mockResponse.data = []; mockResponse.error = null; });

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
