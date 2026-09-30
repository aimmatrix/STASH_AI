/** Regressions from the 2026-09-15 shopping-list stress test. Each block names the finding it pins. */
import { amountText, mergeShoppingProposal, parseAmountText, parseShoppingProposal, proposalPlanChanges, reusableShoppingPlan, shoppingSummary, type ShoppingItem, type ShoppingList } from '../lib/shoppingLists';
import { resolveShoppingContext, shoppingSchemaUnavailable } from '../supabase/functions/_shared/shoppingPlan';

const item = (o: Partial<ShoppingItem> & { id: string }): ShoppingItem => ({
    name: o.id, category: 'Food', quantity: 1, estimated_unit_price: null, priority: 'important', purchased: false, actual_total: null, ...o });
const plan = (items: ShoppingItem[], extra: Record<string, unknown> = {}) => ({ name: 'L', store: '', currency_code: 'GBP', budget: 100, buffer_percent: 10, items, ...extra });
const list = (p: ReturnType<typeof plan>, revision = 1): ShoppingList => ({ ...p, id: 'l1', revision, archived: false, updated_at: '' });

describe('reused paid prices', () => {
    it.each([[3, 10], [999, 1], [2, 0.05]])('retains the paid total for %i units costing %f', (quantity, paid) => {
        const reused = reusableShoppingPlan(plan([item({ id: 'bought', quantity, purchased: true, actual_total: paid })]));
        expect(shoppingSummary(reused).projected).toBe(paid);
    });
});

describe('04 typed money', () => {
    it('reads thousands groups as groups, not as a fraction — 1,234 OMR is 1234', () => {
        expect(parseAmountText('1,234', 'OMR')).toBe(1234);
        expect(parseAmountText('12,345.60', 'GBP')).toBe(12345.6);
    });
    it('still reads a lone comma as a decimal mark', () => {
        expect(parseAmountText('1,50', 'GBP')).toBe(1.5);
        expect(parseAmountText('1,5', 'OMR')).toBe(1.5);
    });
    it('rejects mid-entry and over-precise text', () => {
        expect(parseAmountText('200.', 'GBP')).toBeNull();
        expect(parseAmountText('1.005', 'GBP')).toBeNull();
    });
});

describe('05 editor round trip', () => {
    it('never loads more decimals into a field than the currency can save', () => {
        expect(amountText(0.333, 'GBP')).toBe('0.33');
        expect(amountText(1.2345, 'OMR')).toBe('1.235');
        expect(amountText(null, 'GBP')).toBe('');
        expect(parseAmountText(amountText(0.333, 'GBP'), 'GBP')).toBe(0.33);
    });
});

describe('06 revision capacity', () => {
    const bought = (n: number) => Array.from({ length: n }, (_, i) => item({ id: `b${i}`, purchased: true, actual_total: 1 }));
    const pending = (n: number) => Array.from({ length: n }, (_, i) => item({ id: `p${i}`, estimated_unit_price: 1 }));
    it('explains that bought items take up slots instead of blaming prices', () => {
        const proposal = parseShoppingProposal({ kind: 'shopping_list', list_id: 'l1', revision: 1, plan: plan(pending(100)) })!;
        expect(() => mergeShoppingProposal(proposal, list(plan([...bought(5), ...pending(1)])))).toThrow(/5 bought items already count/);
    });
    it('accepts a proposal that fits alongside the bought items', () => {
        const proposal = parseShoppingProposal({ kind: 'shopping_list', list_id: 'l1', revision: 1, plan: plan(pending(95)) })!;
        expect(mergeShoppingProposal(proposal, list(plan(bought(5)))).items).toHaveLength(100);
    });
});

describe('07 plan-level changes in a revision', () => {
    it('names every plan field the proposal changed', () => {
        const current = plan([], { name: 'Careful list', budget: 200 });
        const proposal = parseShoppingProposal({ kind: 'shopping_list', list_id: 'l1', revision: 1, plan: plan([item({ id: 'y', estimated_unit_price: 1 })], { name: 'Renamed', budget: 5 }) })!;
        expect(proposalPlanChanges(proposal, current)).toEqual([
            { field: 'name', from: 'Careful list', to: 'Renamed' }, { field: 'budget', from: 200, to: 5 }]);
    });
});

describe('12 unpriced count', () => {
    it('only counts pending items — bought items without a total are unconfirmed purchases', () => {
        const s = shoppingSummary(plan([item({ id: 'a', purchased: true }), item({ id: 'b' })]));
        expect(s).toMatchObject({ unknown: 1, needsPrice: ['b'], unconfirmedPurchases: 1 });
    });
    it('does not allocate more spending while an already bought item has no known cost', () => {
        const s = shoppingSummary(plan([
            item({ id: 'already-bought', purchased: true }),
            item({ id: 'next-item', estimated_unit_price: 20, priority: 'optional' }),
        ]));
        expect(s).toMatchObject({ fits: [], wait: ['next-item'], unconfirmedPurchases: 1 });
    });
});

describe('18 lenient proposal parsing', () => {
    const base = { kind: 'shopping_list', list_id: null, revision: null };
    it('recovers a long category, a missing id and a duplicate id instead of dropping the card', () => {
        const proposal = parseShoppingProposal({ ...base, plan: plan([
            { ...item({ id: 'ok', estimated_unit_price: 1 }), category: 'A category label that is definitely longer than forty characters' },
            { name: 'No id', category: '', quantity: 1, estimated_unit_price: 1, priority: 'important' },
            { ...item({ id: 'ok', estimated_unit_price: 2 }) },
        ] as unknown as ShoppingItem[]) })!;
        expect(proposal).not.toBeNull();
        expect(proposal.plan.items.map(i => i.id)).toEqual(['ok', 'suggested-1', 'suggested-2']);
        expect(proposal.plan.items[0].category).toHaveLength(40);
        expect(proposal.plan.items[1].category).toBe('Other');
    });
    it('does not collide a generated id with a model-supplied "suggested-1"', () => {
        const proposal = parseShoppingProposal({ ...base, plan: plan([
            item({ id: 'suggested-1', estimated_unit_price: 1 }),
            { name: 'No id', category: 'Food', quantity: 1, estimated_unit_price: 1, priority: 'important' },
        ] as unknown as ShoppingItem[]) })!;
        expect(proposal.plan.items.map(i => i.id)).toEqual(['suggested-1', 'suggested-2']);
    });
    it('still rejects bad money and quantities outright', () => {
        expect(parseShoppingProposal({ ...base, plan: plan([item({ id: 'a', quantity: 1000 })]) })).toBeNull();
        expect(parseShoppingProposal({ ...base, plan: plan([item({ id: 'a', estimated_unit_price: -1 })]) })).toBeNull();
    });
    it('recovers omitted model-only item fields instead of dropping the review card', () => {
        const proposal = parseShoppingProposal({ ...base, plan: plan([
            { id: 'milk', name: 'Milk', category: 'Food' },
        ] as unknown as ShoppingItem[]) })!;
        expect(proposal.plan.items[0]).toMatchObject({
            id: 'milk', quantity: 1, estimated_unit_price: null,
            priority: 'important', purchased: false, actual_total: null,
        });
    });
});

describe('local-only Atlas context fallback', () => {
    const snapshot = { ...plan([item({ id: 'milk' })]), list_id: 'l1', revision: 2 };
    it.each(['42P01', '42703', 'PGRST204', 'pgrst205'])('recognises explicit missing-schema code %s', code => {
        expect(shoppingSchemaUnavailable({ code })).toBe(true);
    });
    it('uses a matching valid snapshot only when the schema is proven unavailable', () => {
        expect(resolveShoppingContext({ requestedId: 'l1', serverRow: null, serverError: { code: '42P01' }, localSnapshot: snapshot }))
            .toMatchObject({ listId: 'l1', revision: 2, localOnly: true });
        expect(resolveShoppingContext({ requestedId: 'l1', serverRow: null, serverError: null, localSnapshot: snapshot })).toBeNull();
        expect(resolveShoppingContext({ requestedId: 'l1', serverRow: null, serverError: { code: 'ECONNRESET' }, localSnapshot: snapshot })).toBeNull();
        expect(resolveShoppingContext({ requestedId: 'other', serverRow: null, serverError: { code: '42P01' }, localSnapshot: snapshot })).toBeNull();
    });
    it('keeps an active server row canonical and rejects archived rows', () => {
        const serverRow = { id: 'l1', plan: plan([item({ id: 'server', estimated_unit_price: 2 })]), revision: 4, archived: false, completed_at: null };
        expect(resolveShoppingContext({ requestedId: 'l1', serverRow, serverError: null, localSnapshot: snapshot }))
            .toMatchObject({ revision: 4, localOnly: false, plan: { items: [{ id: 'server' }] } });
        expect(resolveShoppingContext({ requestedId: 'l1', serverRow: { ...serverRow, archived: true }, serverError: null, localSnapshot: snapshot })).toBeNull();
    });
});
