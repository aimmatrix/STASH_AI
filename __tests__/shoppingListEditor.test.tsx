// The header's DeleteButton (components/ui/ActionButtons) pulls in native clipboard and haptics.
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(() => Promise.resolve()), notificationAsync: jest.fn(() => Promise.resolve()), selectionAsync: jest.fn(() => Promise.resolve()), ImpactFeedbackStyle: {}, NotificationFeedbackType: {} }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
import React from 'react';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import ShoppingListEditor from '../app/shopping-lists/[id]';
import { ShoppingCompletionModal } from '../components/shopping/ShoppingCompletionModal';
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockDismissTo = jest.fn();
const mockSave = jest.fn();
const mockComplete = jest.fn();
const mockFetch = jest.fn();
const mockAuth: { user: { id: string } | null } = { user: { id: 'user-1' } };
let mockParams: { id: string; proposal?: string } = { id: 'new' };
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, router: { push: (...args: any[]) => mockPush(...args), back: jest.fn(), replace: (...args: any[]) => mockReplace(...args), dismissTo: (...args: any[]) => mockDismissTo(...args) }, useLocalSearchParams: () => mockParams }));
jest.mock('expo-crypto', () => { let id = 0; return { randomUUID: jest.fn(() => `new-uuid-${++id}`) }; });
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencyCode: 'GBP' }) }));
jest.mock('../lib/shoppingListStore', () => ({ fetchShoppingList: (...args: any[]) => mockFetch(...args), saveShoppingList: (...args: any[]) => mockSave(...args), completeShoppingList: (...args: any[]) => mockComplete(...args) }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s, fillTokens: (tpl: string, vars: Record<string, string>) => Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), tpl), getActiveTranslationLanguage: () => 'en', subscribeActiveLanguage: () => () => {} }));
jest.mock('react-native-safe-area-context', () => {
    const { View } = require('react-native'); return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
const plan = { name: 'School', store: 'Tesco', currency_code: 'GBP', budget: 200, buffer_percent: 10,
    items: [{ id: 'books', name: 'Books', category: 'School', quantity: 2, estimated_unit_price: 10, priority: 'essential', purchased: false, actual_total: null }] };
const row = { ...plan, id: 'list-1', revision: 1, archived: false, updated_at: '' };
beforeEach(() => { jest.clearAllMocks(); mockAuth.user = { id: 'user-1' }; mockParams = { id: 'new' }; mockFetch.mockResolvedValue(row); mockSave.mockImplementation(async (_user, id, data) => ({ ...data, id, revision: 1, archived: false, updated_at: '' }));
    mockComplete.mockImplementation(async (_user, list, data, loyaltyUsed, loyaltyProgram, sharePrices) => ({ ...data, id: list.id, revision: list.revision + 1, archived: false, updated_at: '', completed_at: '2026-09-15T12:00:00Z', loyalty_used: loyaltyUsed, loyalty_program: loyaltyProgram, shared_prices: sharePrices })); });
it('creates a budgeted list with unknown prices, saves it, then offers Atlas for the missing prices', async () => {
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('List name')).toBeTruthy());
    fireEvent.changeText(ui.getByLabelText('List name'), 'Tesco groceries');
    fireEvent.changeText(ui.getByLabelText('Budget (GBP)'), '200');
    fireEvent.changeText(ui.getByLabelText('Add an item'), '2 milk');
    fireEvent.press(ui.getByLabelText('Add to list'));
    expect(ui.getByText(/1 item still needs an estimate/)).toBeTruthy();
    expect(ui.getByText('2 · no price yet')).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(ui.getByLabelText('Estimate prices with Atlas')).toBeTruthy());
    expect(mockSave.mock.calls[0][2]).toMatchObject({ name: 'Tesco groceries', budget: 200, buffer_percent: 0, items: [expect.objectContaining({ name: 'milk', quantity: 2, estimated_unit_price: null })] });
    fireEvent.press(ui.getByLabelText('Estimate prices with Atlas'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(mockSave).toHaveBeenCalledTimes(1);   // a clean list is not saved twice
    expect(mockReplace.mock.calls[0][0].params.shoppingList).toBe(mockSave.mock.calls[0][1]);
});
it('adds several items at once from commas and lines, each with its own quantity', async () => {
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Add an item')).toBeTruthy());
    fireEvent.changeText(ui.getByLabelText('Add an item'), 'Eggs x12, 6 pack of coke\nBread');
    fireEvent(ui.getByLabelText('Add an item'), 'submitEditing');
    expect(ui.getByText('Eggs')).toBeTruthy();
    expect(ui.getByText('12 · no price yet')).toBeTruthy();
    expect(ui.getByText('6 pack of coke')).toBeTruthy();
    expect(ui.getByText('Bread')).toBeTruthy();
    expect(ui.getByLabelText('Add an item').props.value).toBe('');
});
it('records what was paid for a bought item without creating a transaction', async () => {
    mockParams = { id: 'list-1' };
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Mark Books bought')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Mark Books bought'));
    expect(ui.getByLabelText('Mark Books to buy')).toBeTruthy();   // one tap, no modal
    fireEvent.press(ui.getByLabelText('Edit Books'));
    fireEvent.changeText(ui.getByLabelText('Paid in total (GBP)'), '25');
    fireEvent.press(ui.getByLabelText('Save item'));
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(mockSave).toHaveBeenCalled());
    expect(mockSave.mock.calls[0][2].items[0]).toMatchObject({ quantity: 2, purchased: true, actual_total: 25 });
});
it('names the one thing wrong in the item sheet instead of a checklist', async () => {
    mockParams = { id: 'list-1' };
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Edit Books')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Edit Books'));
    fireEvent.changeText(ui.getByLabelText('Estimated price each (GBP)'), 'ten');
    fireEvent.press(ui.getByLabelText('Save item'));
    expect(ui.getByText('Enter the price as a number, like 2.50, or leave it blank.')).toBeTruthy();
    fireEvent.changeText(ui.getByLabelText('Estimated price each (GBP)'), '');
    fireEvent.press(ui.getByLabelText('One more'));
    expect(ui.getByLabelText('Quantity').props.value).toBe('3');
    fireEvent.press(ui.getByLabelText('Save item'));
    expect(ui.queryByText(/Enter the price/)).toBeNull();
    expect(ui.getByText('3 · no price yet')).toBeTruthy();
});
it('keeps edits visible and does not open Atlas on a failed save', async () => {
    mockSave.mockRejectedValue(new Error('Your list was not saved.'));
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('List name')).toBeTruthy());
    fireEvent.changeText(ui.getByLabelText('List name'), 'Groceries');
    fireEvent.changeText(ui.getByLabelText('Budget (GBP)'), '50');
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(ui.getByText('Your list was not saved.')).toBeTruthy());
    expect(ui.getByLabelText('List name').props.value).toBe('Groceries');
    expect(mockPush).not.toHaveBeenCalled();
});
it('opens the latest saved list when an Atlas proposal is stale and can request a fresh plan', async () => {
    mockParams = { id: 'list-1', proposal: JSON.stringify({ kind: 'shopping_list', list_id: 'list-1', revision: 1, plan: { ...plan, name: 'Old suggestion', budget: 5 } }) };
    mockFetch.mockResolvedValue({ ...row, revision: 2 });
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByText(/Your latest saved list is shown below/)).toBeTruthy());
    expect(ui.getByLabelText('List name').props.value).toBe('School');
    expect(ui.getByLabelText('Budget (GBP)').props.value).toBe('200');
    expect(ui.queryByLabelText('Try again')).toBeNull();
    expect(ui.queryByLabelText('Save list')).toBeNull();
    expect(ui.queryByText('ATLAS MADE THIS LIST')).toBeNull();
    expect(ui.queryByText(/Atlas also changed the plan itself/)).toBeNull();
    fireEvent.press(ui.getByLabelText('Get a fresh plan from Atlas'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith({ pathname: '/assistant/atlas', params: { ask: expect.any(String), shoppingList: 'list-1' } }));
    expect(mockSave).not.toHaveBeenCalled();
});

it('preserves bought items and actual totals when reopening an old suggestion', async () => {
    mockParams = { id: 'list-1', proposal: JSON.stringify({ kind: 'shopping_list', list_id: 'list-1', revision: 1, plan }) };
    mockFetch.mockResolvedValue({ ...row, revision: 3, items: [{ ...plan.items[0], purchased: true, actual_total: 25 }] });
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Mark Books to buy')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Edit Books'));
    expect(ui.getByLabelText('Paid in total (GBP)').props.value).toBe('25');
    expect(mockSave).not.toHaveBeenCalled();
});

it.each([
    ['archived', { archived: true }, 'Restore list'],
    ['completed', { completed_at: '2026-09-18T12:00:00Z' }, 'Use this list again'],
])('opens a %s list from a suggestion without offering a revision', async (_status, patch, action) => {
    mockParams = { id: 'list-1', proposal: JSON.stringify({ kind: 'shopping_list', list_id: 'list-1', revision: 1, plan }) };
    mockFetch.mockResolvedValue({ ...row, ...(patch as object) });
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText(action as string)).toBeTruthy());
    expect(ui.queryByLabelText('Get a fresh plan from Atlas')).toBeNull();
    expect(ui.queryByLabelText('Save list')).toBeNull();
    expect(mockSave).not.toHaveBeenCalled();
});

it.each(['{invalid', JSON.stringify({ kind: 'shopping_list', list_id: 'list-1', revision: 1, plan: { ...plan, currency_code: 'USD' } })])('keeps a saved list accessible when a suggestion is invalid: %s', async proposal => {
    mockParams = { id: 'list-1', proposal };
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByText(/Your saved list is shown below/)).toBeTruthy());
    expect(ui.getByLabelText('Budget (GBP)').props.value).toBe('200');
    expect(mockSave).not.toHaveBeenCalled();
});

it('offers a separate new draft for a missing list without recreating the deleted list', async () => {
    mockParams = { id: 'list-1', proposal: JSON.stringify({ kind: 'shopping_list', list_id: 'list-1', revision: 1, plan }) };
    mockFetch.mockResolvedValue(null);
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByText('This shopping list is no longer available.')).toBeTruthy());
    expect(ui.queryByLabelText('Save list')).toBeNull();
    expect(mockSave).not.toHaveBeenCalled();
    fireEvent.press(ui.getByLabelText('Review as a new list'));
    const destination = mockReplace.mock.calls[0][0];
    expect(destination.params.id).not.toBe('list-1');
    expect(JSON.parse(destination.params.proposal)).toMatchObject({ list_id: null, revision: null, plan });
    mockParams = destination.params;
    ui.rerender(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Save list')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('user-1', destination.params.id, plan, undefined, false));
});

it('keeps read failures retryable and does not mistake a connection failure for a missing list', async () => {
    mockParams = { id: 'list-1', proposal: JSON.stringify({ kind: 'shopping_list', list_id: 'list-1', revision: 1, plan }) };
    mockFetch.mockRejectedValueOnce(new Error('Check your connection.')).mockResolvedValue(row);
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByText('Check your connection.')).toBeTruthy());
    expect(ui.queryByLabelText('Review as a new list')).toBeNull();
    fireEvent.press(ui.getByLabelText('Try again'));
    await waitFor(() => expect(ui.getByLabelText('Save list')).toBeTruthy());
    expect(mockSave).not.toHaveBeenCalled();
});

it('reviews a matching proposal, saves against its version, then reopens the saved result safely', async () => {
    const suggested = { ...plan, budget: 180, items: [{ ...plan.items[0], estimated_unit_price: 8 }] };
    mockParams = { id: 'list-1', proposal: JSON.stringify({ kind: 'shopping_list', list_id: 'list-1', revision: 1, plan: suggested }) };
    mockSave.mockResolvedValue({ ...row, ...suggested, revision: 2 });
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Save list')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(ui.getByText('Saved')).toBeTruthy());
    expect(mockSave).toHaveBeenCalledWith('user-1', 'list-1', suggested, 1, false);
    ui.unmount();
    mockFetch.mockResolvedValue({ ...row, ...suggested, revision: 2 });
    const reopened = render(<ShoppingListEditor />);
    await waitFor(() => expect(reopened.getByLabelText('Budget (GBP)').props.value).toBe('180'));
    expect(reopened.queryByLabelText('Save list')).toBeNull();
    expect(mockSave).toHaveBeenCalledTimes(1);
});

it('reloads only the saved list after discarding a proposal whose save failed', async () => {
    mockParams = { id: 'list-1', proposal: JSON.stringify({ kind: 'shopping_list', list_id: 'list-1', revision: 1, plan: { ...plan, budget: 5 } }) };
    mockSave.mockRejectedValue(new Error('Your list was not saved.'));
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Save list')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(ui.getByLabelText('Reload saved list')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Reload saved list'));
    fireEvent.press(ui.getByLabelText('Discard and reload'));
    await waitFor(() => expect(ui.getByLabelText('Budget (GBP)').props.value).toBe('200'));
    expect(ui.queryByLabelText('Save list')).toBeNull();
    expect(ui.queryByText('ATLAS CHANGED THIS LIST')).toBeNull();
});

it('does not show a previous account’s list when its slow read finishes after switching accounts', async () => {
    mockParams = { id: 'list-1' };
    let resolveFirst!: (data: unknown) => void;
    mockFetch.mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }))
        .mockResolvedValueOnce({ ...row, name: 'Second account list' });
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
    mockAuth.user = { id: 'user-2' };
    ui.rerender(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('List name').props.value).toBe('Second account list'));
    await act(async () => { resolveFirst({ ...row, name: 'Private first account list' }); });
    expect(ui.getByLabelText('List name').props.value).toBe('Second account list');
    expect(ui.queryByText('Private first account list')).toBeNull();
});
it('keeps a saved zero budget as an explicit zero when reopened', async () => {
    mockParams = { id: 'list-1' };
    mockFetch.mockResolvedValue({ ...row, budget: 0 });
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Budget (GBP)').props.value).toBe('0'));
});

it('saves items still in the add box and protects them when navigating back', async () => {
    mockParams = { id: 'list-1' };
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Mark list as done')).toBeTruthy());
    fireEvent.changeText(ui.getByLabelText('Add an item'), '2 milk, Bread');
    expect(ui.getByLabelText('Save list')).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Back to shopping lists'));
    expect(ui.getByText('Save your changes?')).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Keep editing'));
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(ui.getByLabelText('Estimate prices with Atlas')).toBeTruthy());
    expect(mockSave.mock.calls[0][2].items).toEqual([
        row.items[0], expect.objectContaining({ name: 'milk', quantity: 2 }), expect.objectContaining({ name: 'Bread', quantity: 1 }),
    ]);
    expect(ui.getByLabelText('Add an item').props.value).toBe('');
});

it('retains pending quick-add text after a failed save and saves it only once on retry', async () => {
    mockParams = { id: 'list-1' };
    mockSave.mockRejectedValueOnce(new Error('Your list was not saved.'));
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Mark list as done')).toBeTruthy());
    fireEvent.changeText(ui.getByLabelText('Add an item'), '2 milk');
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(ui.getByText('Your list was not saved.')).toBeTruthy());
    expect(ui.getByLabelText('Add an item').props.value).toBe('2 milk');
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(ui.getByLabelText('Estimate prices with Atlas')).toBeTruthy());
    expect(mockSave.mock.calls[1][2].items).toHaveLength(2);
});

it('saves archived edits before offering restoration', async () => {
    mockParams = { id: 'list-1' };
    mockFetch.mockResolvedValue({ ...row, archived: true });
    mockSave.mockImplementation(async (_user, id, data, revision, archived) => ({ ...data, id, revision: revision + 1, archived, updated_at: '' }));
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Restore list')).toBeTruthy());
    fireEvent.changeText(ui.getByLabelText('List name'), 'Old school list');
    expect(ui.queryByLabelText('Restore list')).toBeNull();
    expect(ui.getByLabelText('Delete list')).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(ui.getByLabelText('Restore list')).toBeTruthy());
    expect(mockSave.mock.calls[0][4]).toBe(true);
});

it('finishes a saved list by collecting paid prices, loyalty use and anonymous sharing consent', async () => {
    mockParams = { id: 'list-1' };
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Mark Books bought')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Mark Books bought'));
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(ui.getByLabelText('Mark list as done')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Mark list as done'));
    fireEvent.changeText(ui.getByLabelText('Paid for Books (GBP)'), '25');
    fireEvent.press(ui.getByLabelText('Used a loyalty or membership card'));
    fireEvent.changeText(ui.getByLabelText('Card name'), 'Clubcard');
    fireEvent.press(ui.getByLabelText('Share anonymous prices with Atlas'));
    fireEvent.press(ui.getByLabelText('Finish list'));
    await waitFor(() => expect(ui.getByLabelText('Use this list again')).toBeTruthy());
    expect(mockComplete).toHaveBeenCalledWith('user-1', expect.objectContaining({ id: 'list-1' }),
        expect.objectContaining({ items: [expect.objectContaining({ actual_total: 25 })] }), true, 'Clubcard', true);
    expect(ui.getByText('Loyalty card used · Clubcard')).toBeTruthy();
});

it('keeps completion failures in the open review and preserves entered prices for retry', async () => {
    mockParams = { id: 'list-1' };
    mockComplete.mockRejectedValueOnce(new Error('Check your connection and try again.'));
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Mark list as done')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Mark list as done'));
    const review = within(ui.UNSAFE_getByType(ShoppingCompletionModal));
    fireEvent.press(review.getByLabelText('Mark Books bought'));
    fireEvent.changeText(ui.getByLabelText('Paid for Books (GBP)'), '24.50');
    fireEvent.press(ui.getByLabelText('Finish list'));
    await waitFor(() => expect(review.getByText('Check your connection and try again.')).toBeTruthy());
    expect(ui.getByLabelText('Paid for Books (GBP)').props.value).toBe('24.50');
    fireEvent.press(ui.getByLabelText('Finish list'));
    await waitFor(() => expect(ui.getByLabelText('Use this list again')).toBeTruthy());
    expect(mockComplete).toHaveBeenCalledTimes(2);
    expect(mockComplete.mock.calls[1][2].items[0].actual_total).toBe(24.5);
});

it('does not overwrite a new account list when an earlier completion finishes late', async () => {
    mockParams = { id: 'list-1' };
    let resolveCompletion!: (data: unknown) => void;
    mockComplete.mockImplementationOnce(() => new Promise(resolve => { resolveCompletion = resolve; }));
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Mark list as done')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Mark list as done'));
    const review = within(ui.UNSAFE_getByType(ShoppingCompletionModal));
    fireEvent.press(review.getByLabelText('Mark Books bought'));
    fireEvent.changeText(ui.getByLabelText('Paid for Books (GBP)'), '25');
    fireEvent.press(ui.getByLabelText('Finish list'));
    await waitFor(() => expect(mockComplete).toHaveBeenCalledTimes(1));
    mockFetch.mockResolvedValue({ ...row, name: 'Second account list' });
    mockAuth.user = { id: 'user-2' };
    ui.rerender(<ShoppingListEditor />);
    await act(async () => {});
    await act(async () => { resolveCompletion({ ...row, name: 'Private first account list', completed_at: '2026-09-19T12:00:00Z' }); });
    expect(ui.getByLabelText('List name').props.value).toBe('Second account list');
    expect(ui.queryByLabelText('Use this list again')).toBeNull();
});
