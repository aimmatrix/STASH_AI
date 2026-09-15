jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import ShoppingListEditor from '../app/shopping-lists/[id]';
const mockPush = jest.fn();
const mockSave = jest.fn();
const mockComplete = jest.fn();
const mockFetch = jest.fn();
const mockAuth: { user: { id: string } | null } = { user: { id: 'user-1' } };
let mockParams: { id: string; proposal?: string } = { id: 'new' };
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, router: { push: (...args: any[]) => mockPush(...args), back: jest.fn(), replace: jest.fn() }, useLocalSearchParams: () => mockParams }));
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
    expect(ui.getByText(/1 item has no price yet/)).toBeTruthy();
    expect(ui.getByText('2 · no price yet')).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(ui.getByLabelText('Get prices from Atlas')).toBeTruthy());
    expect(mockSave.mock.calls[0][2]).toMatchObject({ name: 'Tesco groceries', budget: 200, buffer_percent: 0, items: [expect.objectContaining({ name: 'milk', quantity: 2, estimated_unit_price: null })] });
    fireEvent.press(ui.getByLabelText('Get prices from Atlas'));
    await waitFor(() => expect(mockPush).toHaveBeenCalled());
    expect(mockSave).toHaveBeenCalledTimes(1);   // a clean list is not saved twice
    expect(mockPush.mock.calls[0][0].params.shoppingList).toBe(mockSave.mock.calls[0][1]);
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
    fireEvent.changeText(ui.getByLabelText('Price each (GBP)'), 'ten');
    fireEvent.press(ui.getByLabelText('Save item'));
    expect(ui.getByText('Enter the price as a number, like 2.50, or leave it blank.')).toBeTruthy();
    fireEvent.changeText(ui.getByLabelText('Price each (GBP)'), '');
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
it('blocks stale Atlas proposals instead of replacing a newer list', async () => {
    mockParams = { id: 'list-1', proposal: JSON.stringify({ kind: 'shopping_list', list_id: 'list-1', revision: 2, plan }) };
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByText(/This list has changed/)).toBeTruthy());
    expect(mockSave).not.toHaveBeenCalled();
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
    await waitFor(() => expect(ui.getByLabelText('Plan with Atlas')).toBeTruthy());
    fireEvent.changeText(ui.getByLabelText('Add an item'), '2 milk, Bread');
    expect(ui.getByLabelText('Save list')).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Back to shopping lists'));
    expect(ui.getByText('Save your changes?')).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Keep editing'));
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(ui.getByLabelText('Get prices from Atlas')).toBeTruthy());
    expect(mockSave.mock.calls[0][2].items).toEqual([
        row.items[0], expect.objectContaining({ name: 'milk', quantity: 2 }), expect.objectContaining({ name: 'Bread', quantity: 1 }),
    ]);
    expect(ui.getByLabelText('Add an item').props.value).toBe('');
});

it('retains pending quick-add text after a failed save and saves it only once on retry', async () => {
    mockParams = { id: 'list-1' };
    mockSave.mockRejectedValueOnce(new Error('Your list was not saved.'));
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Plan with Atlas')).toBeTruthy());
    fireEvent.changeText(ui.getByLabelText('Add an item'), '2 milk');
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(ui.getByText('Your list was not saved.')).toBeTruthy());
    expect(ui.getByLabelText('Add an item').props.value).toBe('2 milk');
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(ui.getByLabelText('Get prices from Atlas')).toBeTruthy());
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
    expect(ui.queryByLabelText('Delete list')).toBeNull();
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
