// The header's DeleteButton (components/ui/ActionButtons) pulls in native clipboard and haptics.
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(() => Promise.resolve()), notificationAsync: jest.fn(() => Promise.resolve()), selectionAsync: jest.fn(() => Promise.resolve()), ImpactFeedbackStyle: {}, NotificationFeedbackType: {} }));
/** Regressions from the 2026-09-15 shopping-list stress test (editor-level). */
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import ShoppingListEditor from '../app/shopping-lists/[id]';
import { shoppingAtlasPrompt, shoppingAtlasRefreshPrompt, type ShoppingList } from '../lib/shoppingLists';
const mockSave = jest.fn();
const mockFetch = jest.fn();
const mockDelete = jest.fn();
const mockComplete = jest.fn();
const mockReplace = jest.fn();
const mockDismissTo = jest.fn();
const mockAuth: { user: { id: string } | null } = { user: { id: 'user-1' } };
let mockParams: { id: string; proposal?: string } = { id: 'new' };
let mockCurrency = 'GBP';
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, router: { push: jest.fn(), back: jest.fn(), replace: (...a: unknown[]) => mockReplace(...a), dismissTo: (...a: unknown[]) => mockDismissTo(...a) }, useLocalSearchParams: () => mockParams }));
jest.mock('expo-crypto', () => { let id = 0; return { randomUUID: jest.fn(() => `new-uuid-${++id}`) }; });
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockAuth.user }) }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencyCode: mockCurrency }) }));
jest.mock('../lib/shoppingListStore', () => ({ fetchShoppingList: (...a: unknown[]) => mockFetch(...a), saveShoppingList: (...a: unknown[]) => mockSave(...a), deleteShoppingList: (...a: unknown[]) => mockDelete(...a), completeShoppingList: (...a: unknown[]) => mockComplete(...a) }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s, fillTokens: (tpl: string, vars: Record<string, string>) => Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), tpl), getActiveTranslationLanguage: () => 'en', subscribeActiveLanguage: () => () => {} }));
jest.mock('react-native-safe-area-context', () => { const { View } = require('react-native'); return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }; });

const aiPlan = (price: number, currency = 'GBP') => ({ name: 'School', store: '', currency_code: currency, budget: 200, buffer_percent: 10,
    items: [{ id: 'books', name: 'Books', category: 'School', quantity: 3, estimated_unit_price: price, priority: 'essential', purchased: false, actual_total: null }] });
const savedRow = (extra: Record<string, unknown> = {}) => ({ ...aiPlan(2), id: 'list-1', revision: 1, archived: false, updated_at: '', ...extra });
beforeEach(() => { jest.clearAllMocks(); mockAuth.user = { id: 'user-1' }; mockParams = { id: 'new' }; mockCurrency = 'GBP';
    mockFetch.mockResolvedValue(null); mockSave.mockImplementation(async (_u: unknown, id: string, d: Record<string, unknown>) => ({ ...d, id, revision: 1, archived: false, updated_at: '' })); mockDelete.mockResolvedValue(undefined); });

const startDraft = async () => {
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('List name')).toBeTruthy());
    fireEvent.changeText(ui.getByLabelText('List name'), 'Weekly shop');
    fireEvent.changeText(ui.getByLabelText('Add an item'), 'Milk, Rice');
    fireEvent.press(ui.getByLabelText('Add to list'));
    expect(ui.getByText('Milk')).toBeTruthy();
    return ui;
};

it('01 keeps unsaved edits through a token refresh (new user object, same id)', async () => {
    const ui = await startDraft();
    mockAuth.user = { id: 'user-1' };
    ui.rerender(<ShoppingListEditor />);
    await new Promise(r => setTimeout(r, 0));
    expect(ui.getByLabelText('List name').props.value).toBe('Weekly shop');
    expect(ui.getByText('Milk')).toBeTruthy();
    expect(mockFetch).not.toHaveBeenCalled();
});
it('01 keeps unsaved edits when the app currency resolves after mount', async () => {
    const ui = await startDraft();
    mockCurrency = 'NGN';
    ui.rerender(<ShoppingListEditor />);
    await new Promise(r => setTimeout(r, 0));
    expect(ui.getByLabelText('List name').props.value).toBe('Weekly shop');
    expect(ui.getByText('Milk')).toBeTruthy();
});
it('04 saves an OMR budget typed with a thousands separator as thousands', async () => {
    mockCurrency = 'OMR';
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('List name')).toBeTruthy());
    fireEvent.changeText(ui.getByLabelText('List name'), 'Big shop');
    fireEvent.changeText(ui.getByLabelText('Budget (OMR)'), '1,234');
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(mockSave).toHaveBeenCalled());
    expect(mockSave.mock.calls[0][2].budget).toBe(1234);
});
it('05 lets an item Atlas priced at three decimals be re-saved', async () => {
    mockParams = { id: 'msg-1', proposal: JSON.stringify({ kind: 'shopping_list', list_id: null, revision: null, plan: aiPlan(0.333) }) };
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Edit Books')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Edit Books'));
    expect(ui.getByLabelText('Estimated price each (GBP)').props.value).toBe('0.33');
    fireEvent.press(ui.getByLabelText('Save item'));
    expect(ui.queryByText(/Enter the price/)).toBeNull();
});
it('07 names plan-level changes an Atlas revision makes', async () => {
    mockParams = { id: 'list-1', proposal: JSON.stringify({ kind: 'shopping_list', list_id: 'list-1', revision: 1, plan: { ...aiPlan(2), budget: 180, name: 'School (trimmed)' } }) };
    mockFetch.mockResolvedValue(savedRow());
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByText(/Atlas also changed the plan itself/)).toBeTruthy());
    expect(ui.getByText(/budget: £200\.00 → £180\.00/)).toBeTruthy();
    expect(ui.getByText(/name: “School” → “School \(trimmed\)”/)).toBeTruthy();
});
it('08 keeps the buffer Atlas set even though the editor no longer shows a field for it', async () => {
    mockParams = { id: 'msg-1', proposal: JSON.stringify({ kind: 'shopping_list', list_id: null, revision: null, plan: aiPlan(2) }) };
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByText('£20.00 kept aside for price changes')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(mockSave).toHaveBeenCalled());
    expect(mockSave.mock.calls[0][2].buffer_percent).toBe(10);
});
it('13 marks an item bought in one tap and keeps what was paid optional', async () => {
    mockParams = { id: 'list-1' };
    mockFetch.mockResolvedValue(savedRow());
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Mark Books bought')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Mark Books bought'));
    expect(ui.getByLabelText('Mark Books to buy')).toBeTruthy();
    expect(ui.getByText('Not saved yet')).toBeTruthy();
    expect(ui.getByText(/Add what you paid for 1 bought item/)).toBeTruthy();
});
it.each([
    ['active', {}],
    ['completed', { completed_at: '2026-09-24T12:00:00Z' }],
    ['archived', { archived: true }],
    ['empty', { items: [] }],
])('14 deletes a %s list only after confirmation without archiving first', async (_status, patch) => {
    mockParams = { id: 'list-1' };
    mockFetch.mockResolvedValue(savedRow(patch));
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Delete list')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Delete list'));
    expect(ui.getByText('Delete “School”?')).toBeTruthy();
    expect(ui.getByText('This removes the list for good. Nothing else in the app changes.')).toBeTruthy();
    expect(mockDelete).not.toHaveBeenCalled();
    fireEvent.press(ui.getByLabelText('Delete'));
    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith('user-1', 'list-1'));
    expect(mockDismissTo).toHaveBeenCalledWith('/shopping-lists');
    expect(mockSave).not.toHaveBeenCalled();
});
it('keeps unsaved edits when cancelling deletion and can delete without saving them', async () => {
    mockParams = { id: 'list-1' };
    mockFetch.mockResolvedValue(savedRow());
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Delete list')).toBeTruthy());
    fireEvent.changeText(ui.getByLabelText('List name'), 'Updated school shop');
    fireEvent.changeText(ui.getByLabelText('Add an item'), 'Milk');
    fireEvent.press(ui.getByLabelText('Delete list'));
    fireEvent.press(ui.getByLabelText('Keep it'));
    expect(ui.queryByText('Delete “School”?')).toBeNull();
    expect(ui.getByLabelText('List name').props.value).toBe('Updated school shop');
    expect(ui.getByLabelText('Add an item').props.value).toBe('Milk');
    expect(mockDelete).not.toHaveBeenCalled();
    expect(mockDismissTo).not.toHaveBeenCalled();
    fireEvent.press(ui.getByLabelText('Delete list'));
    fireEvent.press(ui.getByLabelText('Delete'));
    await waitFor(() => expect(mockDismissTo).toHaveBeenCalledWith('/shopping-lists'));
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(mockSave).not.toHaveBeenCalled();
});
it('does not offer deletion until a new draft is saved', async () => {
    const ui = await startDraft();
    expect(ui.queryByLabelText('Delete list')).toBeNull();
    fireEvent.changeText(ui.getByLabelText('Budget (GBP)'), '30');
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(ui.getByLabelText('Delete list')).toBeTruthy());
});
it('disables deletion while pending and keeps the list available after failure for a retry', async () => {
    mockParams = { id: 'list-1' };
    mockFetch.mockResolvedValue(savedRow());
    let rejectDelete!: (error: Error) => void;
    mockDelete.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectDelete = reject; }));
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Delete list')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Delete list'));
    fireEvent.press(ui.getByLabelText('Delete'));
    expect(ui.getByLabelText('Delete list')).toBeDisabled();
    fireEvent.press(ui.getByLabelText('Delete list'));
    expect(ui.queryByText('Delete “School”?')).toBeNull();
    await act(async () => { rejectDelete(new Error('This list was not deleted. Check your connection and try again.')); });
    expect(ui.getByText('This list was not deleted. Check your connection and try again.')).toBeTruthy();
    expect(ui.getByLabelText('List name').props.value).toBe('School');
    expect(mockDismissTo).not.toHaveBeenCalled();
    fireEvent.press(ui.getByLabelText('Delete list'));
    fireEvent.press(ui.getByLabelText('Delete'));
    await waitFor(() => expect(mockDismissTo).toHaveBeenCalledWith('/shopping-lists'));
    expect(mockDelete).toHaveBeenCalledTimes(2);
});
it('15 keeps the last valid budget while a decimal is being typed', async () => {
    const ui = await startDraft();
    fireEvent.changeText(ui.getByLabelText('Budget (GBP)'), '200');
    fireEvent.changeText(ui.getByLabelText('Budget (GBP)'), '200.');
    expect(ui.getByText(/of £200.00/)).toBeTruthy();
    expect(ui.queryByText(/of £0.00/)).toBeNull();
});
it('16 shows one primary action at a time: Save while editing, the next step once saved', async () => {
    mockParams = { id: 'list-1' };
    mockFetch.mockResolvedValue(savedRow());
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Mark list as done')).toBeTruthy());   // getBy: exactly one, no duplicate link
    expect(ui.queryByLabelText('Save list')).toBeNull();
    fireEvent.changeText(ui.getByLabelText('List name'), 'School run');
    expect(ui.getByLabelText('Save list')).toBeTruthy();
    expect(ui.queryByLabelText('Mark list as done')).toBeNull();
    expect(ui.queryByLabelText('Archive list')).toBeNull();   // archiving still requires saved edits
});
it('16 does not offer to plan with Atlas a list Atlas already planned and priced', async () => {
    mockParams = { id: 'msg-1', proposal: JSON.stringify({ kind: 'shopping_list', list_id: null, revision: null, plan: aiPlan(2) }) };
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByText('ATLAS MADE THIS LIST')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(ui.getByLabelText('Mark list as done')).toBeTruthy());
    expect(ui.queryByText(/with Atlas/)).toBeNull();
    fireEvent.press(ui.getByLabelText('Mark list as done'));
    expect(ui.getByText('Finish this shop')).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();   // never sent back to Atlas
});
it('16 offers Atlas only while prices are missing, and nothing at all for an empty list', async () => {
    mockParams = { id: 'list-1' };
    const unpriced = savedRow();
    unpriced.items = [{ ...unpriced.items[0], estimated_unit_price: null as unknown as number }];
    mockFetch.mockResolvedValue(unpriced);
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Estimate prices with Atlas')).toBeTruthy());
    expect(ui.getByText('Finished shopping? Mark list as done')).toBeTruthy();
    ui.unmount();
    mockFetch.mockResolvedValue(savedRow({ items: [] }));
    const empty = render(<ShoppingListEditor />);
    await waitFor(() => expect(empty.getByText('Items')).toBeTruthy());
    expect(empty.queryByText(/with Atlas/)).toBeNull();
    expect(empty.queryByLabelText('Mark list as done')).toBeNull();
});
it('17 returns directly to the canonical list screen from a clean editor', async () => {
    mockParams = { id: 'list-1' };
    mockFetch.mockResolvedValue(savedRow());
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Back to shopping lists')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Back to shopping lists'));
    expect(mockDismissTo).toHaveBeenCalledWith('/shopping-lists');
});
it('18 a stale suggestion asks Atlas for a fresh plan, not for prices the list already has', async () => {
    mockParams = { id: 'list-1', proposal: JSON.stringify({ kind: 'shopping_list', list_id: 'list-1', revision: 1, plan: { ...aiPlan(2), budget: 150 } }) };
    const latestSaved = savedRow({ revision: 2 });
    mockFetch.mockResolvedValue(latestSaved);
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByText(/This Atlas suggestion is out of date/)).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Get a fresh plan from Atlas'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
    const { ask, shoppingList } = mockReplace.mock.calls[0][0].params;
    expect(shoppingList).toBe('list-1');
    expect(ask).toBe(shoppingAtlasRefreshPrompt(latestSaved as unknown as ShoppingList));
    expect(ask).not.toMatch(/missing prices/i);   // every price is already there
    expect(mockSave).not.toHaveBeenCalled();
});
const pendingItem = (id: string) => ({ ...aiPlan(2).items[0], id, name: `Item ${id}` });
it.each([
    ['it was unreadable', '{invalid', savedRow(), 'This Atlas suggestion could not be opened. Your saved list is shown below.'],
    ['it changed the list currency', JSON.stringify({ kind: 'shopping_list', list_id: 'list-1', revision: 1, plan: aiPlan(2, 'USD') }), savedRow(),
        'This Atlas suggestion uses a different currency from your list. Your saved list is shown below.'],
    ['the list has no room left', JSON.stringify({ kind: 'shopping_list', list_id: 'list-1', revision: 1, plan: { ...aiPlan(2), items: Array.from({ length: 100 }, (_, i) => pendingItem(`p${i}`)) } }),
        savedRow({ items: [pendingItem('b1'), pendingItem('b2')].map(i => ({ ...i, purchased: true, actual_total: 5 })) }),
        'This Atlas suggestion has too many items: a list holds up to 100, including the 2 you have already bought. Your saved list is shown below.'],
])('18 says why a suggestion was not used, without offering a fresh Atlas plan, when %s', async (_reason, proposal, current, notice) => {
    mockParams = { id: 'list-1', proposal };
    mockFetch.mockResolvedValue(current);
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByText(notice)).toBeTruthy());
    // Asking again would bring back a plan that fails the same way, and cost a chat.
    expect(ui.queryByLabelText('Get a fresh plan from Atlas')).toBeNull();
    expect(ui.getByLabelText('Mark list as done')).toBeTruthy();
});
it('18 both estimate buttons still ask Atlas for the missing prices', async () => {
    mockParams = { id: 'list-1' };
    const unpriced = savedRow({ items: [{ ...pendingItem('milk'), estimated_unit_price: null }] });
    mockFetch.mockResolvedValue(unpriced);
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Estimate prices with Atlas')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Estimate prices with Atlas'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
    expect(mockReplace.mock.calls[0][0].params.ask).toBe(shoppingAtlasPrompt(unpriced as unknown as ShoppingList));
    ui.unmount();
    const partlyBought = savedRow({ items: [...unpriced.items, { ...pendingItem('bread'), purchased: true, actual_total: 1 }] });
    mockFetch.mockResolvedValue(partlyBought);
    const shop = render(<ShoppingListEditor />);
    await waitFor(() => expect(shop.getByLabelText('Estimate missing prices with Atlas')).toBeTruthy());
    fireEvent.press(shop.getByLabelText('Estimate missing prices with Atlas'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(2));
    expect(mockReplace.mock.calls[1][0].params.ask).toBe(shoppingAtlasPrompt(partlyBought as unknown as ShoppingList));
});

it('keeps all 100 items and the rejected quick-add draft when the list reaches capacity', async () => {
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('List name')).toBeTruthy());
    fireEvent.changeText(ui.getByLabelText('List name'), 'Large shop');
    fireEvent.changeText(ui.getByLabelText('Budget (GBP)'), '300');
    fireEvent.changeText(ui.getByLabelText('Add an item'), Array.from({ length: 100 }, (_, index) => `Item ${index + 1}`).join(', '));
    fireEvent.press(ui.getByLabelText('Add to list'));
    expect(ui.getAllByRole('checkbox')).toHaveLength(100);
    fireEvent.changeText(ui.getByLabelText('Add an item'), 'One too many');
    fireEvent.press(ui.getByLabelText('Add to list'));
    expect(ui.getByText('Each list can hold up to 100 items.')).toBeTruthy();
    expect(ui.getByLabelText('Add an item').props.value).toBe('One too many');
    fireEvent.press(ui.getByLabelText('Save list'));
    expect(mockSave).not.toHaveBeenCalled();
    fireEvent.changeText(ui.getByLabelText('Add an item'), '');
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockSave.mock.calls[0][2].items).toHaveLength(100);
});

it('disables item mutations for accessibility while saving a list', async () => {
    mockParams = { id: 'list-1' };
    mockFetch.mockResolvedValue(savedRow());
    mockSave.mockReturnValue(new Promise(() => {}));
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Edit Books')).toBeTruthy());
    fireEvent.changeText(ui.getByLabelText('List name'), 'School run');
    fireEvent.press(ui.getByLabelText('Save list'));
    expect(ui.getByLabelText('Edit Books')).toBeDisabled();
    expect(ui.getByLabelText('Mark Books bought')).toBeDisabled();
    fireEvent.press(ui.getByLabelText('Mark Books bought'));
    expect(ui.getByLabelText('Mark Books bought').props.accessibilityState.checked).toBe(false);
});

it('preserves the precise estimated unit price when editing only an item name', async () => {
    mockParams = { id: 'list-1' };
    mockFetch.mockResolvedValue(savedRow({ items: [{ ...aiPlan(10 / 3).items[0] }] }));
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Edit Books')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Edit Books'));
    expect(ui.getByLabelText('Estimated price each (GBP)').props.value).toBe('3.33');
    fireEvent.changeText(ui.getByLabelText('Name'), 'School books');
    fireEvent.press(ui.getByLabelText('Save item'));
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockSave.mock.calls[0][2].items[0].estimated_unit_price).toBe(10 / 3);
});
