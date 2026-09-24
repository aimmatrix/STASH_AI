import { completeShoppingList, fetchShoppingLists, saveShoppingList } from '../lib/shoppingListStore';
const mockResponse: { data: any; error: any } = { data: null, error: null };
const mockEq = jest.fn();
const mockInsert = jest.fn();
const mockUpdate = jest.fn();
const mockSingle = jest.fn();
const mockMaybe = jest.fn();
const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { from: () => {
    const chain: any = { select: () => chain, eq: (...args: any[]) => { mockEq(...args); return chain; },
        order: () => Promise.resolve(mockResponse), single: () => mockSingle(), maybeSingle: () => mockMaybe(),
        insert: (...args: any[]) => { mockInsert(...args); return chain; }, update: (...args: any[]) => { mockUpdate(...args); return chain; } };
    return chain;
}, rpc: (...args: any[]) => mockRpc(...args) } }));
const plan = { name: 'School', store: '', currency_code: 'GBP', budget: 200, buffer_percent: 10, items: [] };
const row = { id: 'list-1', plan, revision: 1, archived: false, updated_at: '2026-09-15' };
beforeEach(() => { jest.clearAllMocks(); mockResponse.data = []; mockResponse.error = null; mockSingle.mockResolvedValue({ data: row, error: null }); mockMaybe.mockResolvedValue({ data: row, error: null });
    mockRpc.mockResolvedValue({ data: { ...row, revision: 2, completed_at: '2026-09-15T12:00:00Z', loyalty_used: true, loyalty_program: 'Clubcard', shared_prices: true }, error: null }); });
it('scopes reads and writes to the signed-in owner and uses a revision condition', async () => {
    await fetchShoppingLists('owner-1');
    await saveShoppingList('owner-1', row.id, plan, 1);
    expect(mockEq).toHaveBeenCalledWith('user_id', 'owner-1');
    expect(mockEq).toHaveBeenCalledWith('revision', 1);
    expect(mockUpdate.mock.calls[0][0].revision).toBe(2);
});
it('rejects a concurrent edit without overwriting it', async () => {
    mockMaybe.mockResolvedValueOnce({ data: null, error: null }).mockResolvedValueOnce({ data: { ...row, revision: 3 }, error: null });
    await expect(saveShoppingList('owner-1', row.id, plan, 1)).rejects.toThrow('changed');
    expect(mockUpdate).toHaveBeenCalledTimes(1);
});
it('resolves a retried create after a lost response using the same id', async () => {
    mockSingle.mockResolvedValue({ data: null, error: { code: '23505' } });
    await expect(saveShoppingList('owner-1', row.id, plan)).resolves.toMatchObject({ id: row.id });
    expect(mockInsert).toHaveBeenCalledTimes(1);
});
it('turns a lost create that was then edited into the row’s first update instead of a dead end', async () => {
    mockSingle.mockResolvedValue({ data: null, error: { code: '23505' } });
    const landed = { ...row, plan: { ...plan, budget: 99 } };                       // the insert that lost its response
    mockMaybe.mockResolvedValueOnce({ data: landed, error: null })                    // adopt check
        .mockResolvedValueOnce({ data: { ...row, revision: 2 }, error: null });       // the update that follows
    await expect(saveShoppingList('owner-1', row.id, plan)).resolves.toMatchObject({ id: row.id, revision: 2 });
    expect(mockInsert).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockEq).toHaveBeenCalledWith('revision', 1);
});
it('does not turn a retried create into an overwrite of a later revision', async () => {
    mockSingle.mockResolvedValue({ data: null, error: { code: '23505' } });
    mockMaybe.mockResolvedValue({ data: { ...row, revision: 2, plan: { ...plan, budget: 99 } }, error: null });
    await expect(saveShoppingList('owner-1', row.id, plan)).rejects.toThrow('changed');
    expect(mockUpdate).not.toHaveBeenCalled();
});
it('surfaces load failure and rejects invalid writes before contacting the database', async () => {
    mockResponse.error = { message: 'offline' };
    await expect(fetchShoppingLists('owner-1')).rejects.toThrow('could not load');
    await expect(saveShoppingList('owner-1', row.id, { ...plan, budget: NaN })).rejects.toThrow('Check');
    expect(mockInsert).not.toHaveBeenCalled();
});

it('finishes a list through the atomic completion function with explicit sharing consent', async () => {
    const bought = { ...plan, items: [{ id: 'milk', name: 'Milk', category: 'Other', quantity: 2, estimated_unit_price: 2, priority: 'important' as const, purchased: true, actual_total: 4.5 }] };
    const result = await completeShoppingList('owner-1', {
        ...plan, id: row.id, revision: row.revision, archived: row.archived,
        updated_at: row.updated_at, completed_at: null,
    }, bought, true, 'Clubcard', true);
    expect(mockRpc).toHaveBeenCalledWith('complete_shopping_list', expect.objectContaining({
        p_list_id: 'list-1', p_expected_revision: 1, p_loyalty_used: true, p_loyalty_program: 'Clubcard', p_share_prices: true,
    }));
    expect(result).toMatchObject({ completed_at: '2026-09-15T12:00:00Z', loyalty_used: true, shared_prices: true });
});
