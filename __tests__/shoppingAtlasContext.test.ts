import { localShoppingAtlasSnapshot } from '../lib/shoppingAtlasContext';
import { fetchLocalShoppingList } from '../lib/shoppingListLocalStore';
import { isUsingLocalShoppingLists } from '../lib/shoppingListStore';

jest.mock('../lib/shoppingListLocalStore', () => ({ fetchLocalShoppingList: jest.fn() }));
jest.mock('../lib/shoppingListStore', () => ({ isUsingLocalShoppingLists: jest.fn() }));
const local = jest.mocked(isUsingLocalShoppingLists);
const fetchList = jest.mocked(fetchLocalShoppingList);
const list = { id: 'list-1', revision: 2, archived: false, updated_at: '', name: 'Groceries', store: '',
    currency_code: 'GBP', budget: 30, buffer_percent: 0, items: [] };
beforeEach(() => { jest.clearAllMocks(); local.mockReturnValue(true); fetchList.mockResolvedValue(list); });

it('refreshes the account-scoped local snapshot on each turn', async () => {
    expect(await localShoppingAtlasSnapshot('owner', 'list-1')).toMatchObject({ list_id: 'list-1', revision: 2, budget: 30 });
    fetchList.mockResolvedValue({ ...list, revision: 3, budget: 40 });
    expect(await localShoppingAtlasSnapshot('owner', 'list-1')).toMatchObject({ revision: 3, budget: 40 });
    expect(fetchList).toHaveBeenLastCalledWith('owner', 'list-1');
});

it('leaves server-backed lists to the owner-scoped server lookup', async () => {
    local.mockReturnValue(false);
    expect(await localShoppingAtlasSnapshot('owner', 'list-1')).toBeUndefined();
    expect(fetchList).not.toHaveBeenCalled();
});

it.each([null, { ...list, archived: true }, { ...list, completed_at: '2026-09-18' }])('does not revive unavailable lists', async value => {
    fetchList.mockResolvedValue(value);
    expect(await localShoppingAtlasSnapshot('owner', 'list-1')).toBeUndefined();
});
