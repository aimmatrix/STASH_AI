import AsyncStorage from '@react-native-async-storage/async-storage';
import { completeLocalShoppingList, deleteLocalShoppingList, fetchLocalActiveShoppingListCount, fetchLocalShoppingList, fetchLocalShoppingLists, saveLocalShoppingList } from '../lib/shoppingListLocalStore';

const plan = { name: 'Test shop', store: '', currency_code: 'GBP', budget: 30, buffer_percent: 0,
    items: [{ id: 'milk', name: 'Milk', category: 'Other', quantity: 2, estimated_unit_price: null, priority: 'important' as const, purchased: false, actual_total: null }] };

beforeEach(async () => { await AsyncStorage.clear(); });

it('supports the complete create, edit, archive, restore and delete test flow', async () => {
    const created = await saveLocalShoppingList('owner-1', 'list-1', plan);
    expect(created).toMatchObject({ id: 'list-1', revision: 1, archived: false });
    expect(await fetchLocalActiveShoppingListCount('owner-1')).toBe(1);
    expect(await fetchLocalShoppingList('owner-1', 'list-1')).toEqual(created);

    const edited = await saveLocalShoppingList('owner-1', 'list-1', { ...plan, budget: 40 }, 1);
    expect(edited).toMatchObject({ budget: 40, revision: 2 });
    const archived = await saveLocalShoppingList('owner-1', 'list-1', edited, 2, true);
    expect(archived).toMatchObject({ revision: 3, archived: true });
    expect(await fetchLocalActiveShoppingListCount('owner-1')).toBe(0);
    const restored = await saveLocalShoppingList('owner-1', 'list-1', archived, 3, false);
    expect(restored).toMatchObject({ revision: 4, archived: false });

    await deleteLocalShoppingList('owner-1', 'list-1');
    expect(await fetchLocalShoppingLists('owner-1')).toEqual([]);
});

it('keeps test lists isolated per signed-in account', async () => {
    await saveLocalShoppingList('owner-1', 'list-1', plan);
    expect(await fetchLocalShoppingLists('owner-1')).toHaveLength(1);
    expect(await fetchLocalShoppingLists('owner-2')).toEqual([]);
});

it('rejects stale edits and ignores corrupt local data', async () => {
    await saveLocalShoppingList('owner-1', 'list-1', plan);
    await expect(saveLocalShoppingList('owner-1', 'list-1', plan, 2)).rejects.toThrow('changed');
    await AsyncStorage.setItem('@stashai:dev_shopping_lists:owner-2', '{bad json');
    await expect(fetchLocalShoppingLists('owner-2')).resolves.toEqual([]);
});

it('finishes a local list with its loyalty and sharing choices', async () => {
    const created = await saveLocalShoppingList('owner-1', 'list-1', plan);
    const completedPlan = { ...plan, items: [{ ...plan.items[0], purchased: true, actual_total: 4.5 }] };
    const completed = await completeLocalShoppingList('owner-1', 'list-1', completedPlan, created.revision, true, 'Clubcard', true);
    expect(completed).toMatchObject({ completed_at: expect.any(String), loyalty_used: true, loyalty_program: 'Clubcard', shared_prices: true, revision: 2 });
    expect(await fetchLocalActiveShoppingListCount('owner-1')).toBe(0);
});

it('will not finish a list until every bought item has a paid total', async () => {
    const created = await saveLocalShoppingList('owner-1', 'list-1', plan);
    await expect(completeLocalShoppingList('owner-1', 'list-1', plan, created.revision, false, null, false))
        .rejects.toThrow('every bought item');
    await expect(completeLocalShoppingList('owner-1', 'list-1', {
        ...plan, items: [{ ...plan.items[0], purchased: true }],
    }, created.revision, false, null, false)).rejects.toThrow('every bought item');
});

describe('concurrent shopping mutations', () => {
    it('retains all lists when many creates overlap', async () => {
        await Promise.all(Array.from({ length: 25 }, (_, i) => saveLocalShoppingList('owner-1', `list-${i}`, plan)));
        expect(await fetchLocalShoppingLists('owner-1')).toHaveLength(25);
    });

    it('allows only one of two different edits based on the same revision', async () => {
        await saveLocalShoppingList('owner-1', 'list-1', plan);
        const results = await Promise.allSettled([
            saveLocalShoppingList('owner-1', 'list-1', { ...plan, budget: 40 }, 1),
            saveLocalShoppingList('owner-1', 'list-1', { ...plan, budget: 50 }, 1),
        ]);
        expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
        expect(results.filter(result => result.status === 'rejected')).toHaveLength(1);
        expect(await fetchLocalShoppingList('owner-1', 'list-1')).toMatchObject({ budget: 40, revision: 2 });
    });

    it('does not resurrect a deleted list when another list saves at the same time', async () => {
        await saveLocalShoppingList('owner-1', 'list-1', plan);
        await saveLocalShoppingList('owner-1', 'list-2', plan);
        await Promise.all([
            deleteLocalShoppingList('owner-1', 'list-1'),
            saveLocalShoppingList('owner-1', 'list-2', { ...plan, budget: 50 }, 1),
        ]);
        expect(await fetchLocalShoppingLists('owner-1')).toEqual([expect.objectContaining({ id: 'list-2', budget: 50 })]);
    });

    it('resolves an exact retry without incrementing the revision again', async () => {
        await saveLocalShoppingList('owner-1', 'list-1', plan);
        const changed = { ...plan, budget: 40 };
        const saved = await saveLocalShoppingList('owner-1', 'list-1', changed, 1);
        await expect(saveLocalShoppingList('owner-1', 'list-1', changed, 1)).resolves.toEqual(saved);
    });

    it('does not let a retried create overwrite later edits', async () => {
        await saveLocalShoppingList('owner-1', 'list-1', plan);
        await saveLocalShoppingList('owner-1', 'list-1', { ...plan, budget: 40 }, 1);
        await expect(saveLocalShoppingList('owner-1', 'list-1', plan)).rejects.toThrow('changed');
        expect(await fetchLocalShoppingList('owner-1', 'list-1')).toMatchObject({ budget: 40, revision: 2 });
    });

    it('rejects a stale edit racing with completion and retains the paid total', async () => {
        await saveLocalShoppingList('owner-1', 'list-1', plan);
        const completedPlan = { ...plan, items: [{ ...plan.items[0], purchased: true, actual_total: 4.5 }] };
        const results = await Promise.allSettled([
            completeLocalShoppingList('owner-1', 'list-1', completedPlan, 1, false, null, false),
            saveLocalShoppingList('owner-1', 'list-1', { ...plan, budget: 50 }, 1),
        ]);
        expect(results.map(result => result.status)).toEqual(['fulfilled', 'rejected']);
        expect(await fetchLocalShoppingList('owner-1', 'list-1')).toMatchObject({ completed_at: expect.any(String), items: [{ actual_total: 4.5 }] });
    });

    it('keeps queued writes usable after a storage failure', async () => {
        jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('Disk full'));
        const results = await Promise.allSettled([
            saveLocalShoppingList('owner-1', 'failed-list', plan),
            saveLocalShoppingList('owner-1', 'saved-list', plan),
        ]);
        expect(results.map(result => result.status)).toEqual(['rejected', 'fulfilled']);
        expect(await fetchLocalShoppingLists('owner-1')).toEqual([expect.objectContaining({ id: 'saved-list' })]);
    });
});
