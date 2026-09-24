import { mergeShoppingProposal, parseQuickAdd, parseQuickAddLine, parseShoppingPlan, parseShoppingProposal, reusableShoppingPlan, shoppingAtlasPrompt, shoppingAtlasRefreshPrompt, shoppingSummary, type ShoppingItem, type ShoppingList, type ShoppingPlan } from '../lib/shoppingLists';
import { parseActionProposal, safeParseGeminiResponse, chatHistoryContentFor } from '../lib/api/geminiWrapper';
const item = (id: string, price: number | null, patch: Partial<ShoppingItem> = {}): ShoppingItem => ({ id, name: id, category: 'School', quantity: 1, estimated_unit_price: price, priority: 'important', purchased: false, actual_total: null, ...patch });
const plan = (items: ShoppingItem[], patch: Partial<ShoppingPlan> = {}): ShoppingPlan => ({ name: 'Back to school', store: '', currency_code: 'GBP', budget: 200, buffer_percent: 10, items, ...patch });

describe('shopping budget planning', () => {
    it('uses quantities, category splits and buffer, then ranks essentials first', () => {
        const result = shoppingSummary(plan([item('headphones', 60, { priority: 'optional' }), item('notebooks', 5, { quantity: 4 }), item('uniform', 100, { priority: 'essential', category: 'Clothes' })]));
        expect(result).toMatchObject({ projected: 180, buffer: 20, headroom: 0, fits: ['uniform', 'notebooks', 'headphones'], wait: [] });
        expect(result.categories).toEqual([{ name: 'School', total: 80, unknown: 0 }, { name: 'Clothes', total: 100, unknown: 0 }]);
    });
    it('keeps bought actual totals in the budget and does not multiply them by quantity', () => {
        const result = shoppingSummary(plan([item('uniform', 40, { quantity: 2, purchased: true, actual_total: 110 }), item('books', 90, { priority: 'essential' }), item('pens', 4)]));
        expect(result).toMatchObject({ spent: 110, remainingEstimate: 94, projected: 204, headroom: -24, wait: ['books'], fits: ['pens'] });
    });
    it('never treats unknown prices as free or recommends optional items ahead of unpriced essentials', () => {
        const result = shoppingSummary(plan([item('lunch', null, { priority: 'essential' }), item('game', 20, { priority: 'optional' })]));
        expect(result).toMatchObject({ unknown: 1, needsPrice: ['lunch'], fits: [], wait: ['game'] });
    });
    it('marks bought items without actual totals as unconfirmed, using their estimate provisionally', () => {
        expect(shoppingSummary(plan([item('milk', 2, { purchased: true, quantity: 2 })]))).toMatchObject({ spent: 4, unconfirmedPurchases: 1, unknown: 0 });
        expect(shoppingSummary(plan([item('milk', null, { purchased: true })]))).toMatchObject({ unknown: 0, unconfirmedPurchases: 1 });
    });
    it('distinguishes zero from unknown and handles a zero budget', () => {
        expect(shoppingSummary(plan([item('free', 0)], { budget: 0 }))).toMatchObject({ headroom: 0, unknown: 0, fits: ['free'] });
    });
    it('does not drift on decimal arithmetic, including three-decimal OMR', () => {
        expect(shoppingSummary(plan([item('pencil', 0.1, { quantity: 3 })], { budget: 0.3, buffer_percent: 0 })).headroom).toBe(0);
        expect(shoppingSummary(plan([item('pencil', 0.125, { quantity: 3 })], { currency_code: 'OMR', budget: 1, buffer_percent: 0 })).headroom).toBe(0.625);
    });
});

describe('shopping proposals and persisted payloads', () => {
    const raw = { kind: 'shopping_list', list_id: null, revision: null, plan: plan([item('books', 25)]) };
    it('uses the same validation for chat responses and saved payloads', () => {
        expect(parseActionProposal(raw)).toEqual(parseShoppingProposal(raw));
        expect(parseShoppingPlan(raw.plan)?.items).toHaveLength(1);
        const envelope = safeParseGeminiResponse(JSON.stringify({ type: 'chat', text_reply: 'Review this plan.', action_proposal: raw }));
        expect(safeParseGeminiResponse(chatHistoryContentFor(envelope)).action_proposal).toEqual(raw);
    });
    it.each([NaN, Infinity, -1, 1000001, '12', null])('rejects invalid budget %p', budget => {
        expect(parseShoppingProposal({ ...raw, plan: { ...raw.plan, budget } })).toBeNull();
    });
    it('rejects duplicate ids, invalid currencies and oversized lists', () => {
        expect(parseShoppingPlan(plan([item('same', 1), item('same', 2)]))).toBeNull();
        expect(parseShoppingPlan(plan([], { currency_code: 'ZZZ' }))).toBeNull();
        expect(parseShoppingPlan(plan(Array.from({ length: 101 }, (_, i) => item(String(i), 1))))).toBeNull();
        expect(parseShoppingPlan(plan([item('book', 1, { quantity: 0.5 })]))).toBeNull();
    });
    it('does not allow Atlas to mark purchases or manufacture actual costs', () => {
        expect(parseShoppingProposal({ ...raw, plan: plan([item('book', null, { purchased: true, actual_total: 90 })]) })?.plan.items[0]).toMatchObject({ purchased: false, actual_total: null, estimated_unit_price: null });
    });
    it('retains bought items on revision and rejects stale, archived and different-currency plans', () => {
        const current: ShoppingList = { ...plan([item('bought', 10, { purchased: true, actual_total: 12 }), item('books', 25)]), id: 'list-1', revision: 2, archived: false, updated_at: '' };
        const proposal = parseShoppingProposal({ ...raw, list_id: current.id, revision: 2 })!;
        expect(mergeShoppingProposal(proposal, current).items).toEqual([item('books', 25), current.items[0]]);
        expect(() => mergeShoppingProposal(proposal, { ...current, revision: 3 })).toThrow('changed');
        expect(() => mergeShoppingProposal(proposal, { ...current, archived: true })).toThrow('changed');
        expect(() => mergeShoppingProposal({ ...proposal, plan: { ...proposal.plan, currency_code: 'USD' } }, current)).toThrow('currency');
        expect(() => mergeShoppingProposal(proposal, null)).toThrow('changed');
        // The editor names these reasons, so they must stay typed, not just worded.
        expect(() => mergeShoppingProposal({ ...proposal, plan: { ...proposal.plan, currency_code: 'USD' } }, current)).toThrow(expect.objectContaining({ reason: 'currency' }));
        const crowded = parseShoppingProposal({ ...raw, list_id: current.id, revision: 2, plan: { ...raw.plan, items: Array.from({ length: 100 }, (_, n) => item(`p${n}`, 1)) } })!;
        expect(() => mergeShoppingProposal(crowded, current)).toThrow(expect.objectContaining({ reason: 'full', boughtCount: 1 }));
    });
});

it('keeps the auto-sent Atlas estimate request natural and user-facing', () => {
    const list: ShoppingList = { ...plan([item('books', null)]), id: 'list-1', revision: 2, archived: false, updated_at: '' };
    const prompt = shoppingAtlasPrompt(list);
    expect(prompt).toContain('Estimate the missing prices for my “Back to school” list now.');
    expect(prompt).toContain('show me a complete plan I can review');
    expect(prompt).not.toMatch(/shopping_list|item IDs|fresh .* context|revision/i);
});

it('asks for a fresh plan after a stale suggestion without asking for prices again', () => {
    const list: ShoppingList = { ...plan([item('books', 12)]), id: 'list-1', revision: 2, archived: false, updated_at: '' };
    const prompt = shoppingAtlasRefreshPrompt(list);
    expect(prompt).toContain('Take another look at my “Back to school” list');
    expect(prompt).toContain(`${list.currency_code} ${list.budget} budget`);
    expect(prompt).toContain('Keep anything already bought');
    expect(prompt).not.toMatch(/estimate|missing prices|shopping_list|revision/i);
});

describe('quick add quantities', () => {
    it('reads a quantity written before, after, or in brackets', () => {
        expect(parseQuickAddLine('2 milk')).toEqual({ name: 'milk', quantity: 2 });
        expect(parseQuickAddLine('2x milk')).toEqual({ name: 'milk', quantity: 2 });
        expect(parseQuickAddLine('2 x Milk')).toEqual({ name: 'Milk', quantity: 2 });
        expect(parseQuickAddLine('eggs x12')).toEqual({ name: 'eggs', quantity: 12 });
        expect(parseQuickAddLine('Coke ×6')).toEqual({ name: 'Coke', quantity: 6 });
        expect(parseQuickAddLine('bread (3)')).toEqual({ name: 'bread', quantity: 3 });
        expect(parseQuickAddLine('3eggs')).toEqual({ name: 'eggs', quantity: 3 });
    });
    it('keeps sizes and pack counts in the name', () => {
        expect(parseQuickAddLine('6 pack of coke')).toEqual({ name: '6 pack of coke', quantity: 1 });
        expect(parseQuickAddLine('2kg rice')).toEqual({ name: '2kg rice', quantity: 1 });
        expect(parseQuickAddLine('500ml milk')).toEqual({ name: '500ml milk', quantity: 1 });
        expect(parseQuickAddLine('1 litre milk')).toEqual({ name: '1 litre milk', quantity: 1 });
        expect(parseQuickAddLine('2 x 500g pasta')).toEqual({ name: '500g pasta', quantity: 2 });
        expect(parseQuickAddLine('2x4 timber')).toEqual({ name: '2x4 timber', quantity: 1 });
        expect(parseQuickAddLine('Xbox360')).toEqual({ name: 'Xbox360', quantity: 1 });
    });
    it('never returns an out-of-range quantity or an empty name', () => {
        expect(parseQuickAddLine('0 milk')).toEqual({ name: '0 milk', quantity: 1 });
        expect(parseQuickAddLine('1000 pens')).toEqual({ name: '1000 pens', quantity: 1 });
        expect(parseQuickAddLine('   ')).toBeNull();
        expect(parseQuickAdd('Milk, 2 eggs\n\n3x bread,')).toEqual([{ name: 'Milk', quantity: 1 }, { name: 'eggs', quantity: 2 }, { name: 'bread', quantity: 3 }]);
    });
});

it('reuses a completed list with paid unit prices as estimates and every item reset', () => {
    const reused = reusableShoppingPlan(plan([
        item('milk', 2, { quantity: 2, purchased: true, actual_total: 5 }),
        item('bread', 1.5, { purchased: false }),
    ]));
    expect(reused.items).toEqual([
        item('milk', 2.5, { quantity: 2 }),
        item('bread', 1.5),
    ]);
});
