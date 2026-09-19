import { parseShoppingProposalForContext, resolveShoppingContext, type ShoppingPlan } from '../supabase/functions/_shared/shoppingPlan';
import { mergeShoppingProposal, type ShoppingList } from '../lib/shoppingLists';

const plan: ShoppingPlan = { name: 'Weekly shop', store: 'Tesco', currency_code: 'GBP', budget: 30, buffer_percent: 0,
    items: [{ id: 'milk', name: 'Milk', category: 'Food', quantity: 2, estimated_unit_price: null, priority: 'essential', purchased: false, actual_total: null }] };
const current: ShoppingList = { ...plan, id: 'list-1', revision: 4, archived: false, updated_at: '' };
const context = resolveShoppingContext({ requestedId: current.id, serverRow: { ...current, plan }, serverError: null, localSnapshot: null })!;
const suggestion = { kind: 'shopping_list', list_id: current.id, revision: 1, plan: { ...plan, items: [{ ...plan.items[0], estimated_unit_price: 1.65 }] } };

it.each([1, 5, null, undefined, '4'])('uses the snapshot version instead of model-supplied revision %p', revision => {
    const proposal = parseShoppingProposalForContext({ ...suggestion, revision }, context)!;
    expect(proposal).toMatchObject({ list_id: current.id, revision: 4 });
    expect(mergeShoppingProposal(proposal, current).items[0].estimated_unit_price).toBe(1.65);
});

it('still rejects edits made after the server read its snapshot', () => {
    const proposal = parseShoppingProposalForContext(suggestion, context)!;
    expect(() => mergeShoppingProposal(proposal, { ...current, revision: 5 })).toThrow('changed');
});

it('turns invented or historical list targets into new drafts when no saved context exists', () => {
    expect(parseShoppingProposalForContext(suggestion, null)).toMatchObject({ list_id: null, revision: null, plan: suggestion.plan });
});

it('does not allow model output to revise a different list from the supplied context', () => {
    expect(parseShoppingProposalForContext({ ...suggestion, list_id: 'another-list' }, context)).toBeNull();
});

it('keeps intentional new lists independent of a saved-list context', () => {
    for (const snapshot of [null, context]) {
        expect(parseShoppingProposalForContext({ ...suggestion, list_id: null }, snapshot)).toMatchObject({ list_id: null, revision: null });
    }
});

it('does not weaken currency, money or quantity validation', () => {
    expect(parseShoppingProposalForContext({ ...suggestion, plan: { ...plan, currency_code: 'USD' } }, context)).toBeNull();
    expect(parseShoppingProposalForContext({ ...suggestion, plan: { ...plan, budget: -1 } }, context)).toBeNull();
    expect(parseShoppingProposalForContext({ ...suggestion, plan: { ...plan, items: [{ ...plan.items[0], quantity: 0.5 }] } }, context)).toBeNull();
});

it('binds local development suggestions to the explicit missing-schema snapshot', () => {
    const local = resolveShoppingContext({ requestedId: current.id, serverRow: null, serverError: { code: '42P01' },
        localSnapshot: { ...plan, list_id: current.id, revision: 7 } });
    expect(parseShoppingProposalForContext(suggestion, local)).toMatchObject({ revision: 7 });
});
