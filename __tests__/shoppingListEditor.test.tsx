jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import ShoppingListEditor from '../app/shopping-lists/[id]';
const mockPush = jest.fn();
const mockSave = jest.fn();
const mockFetch = jest.fn();
const mockAuth: { user: { id: string } | null } = { user: { id: 'user-1' } };
let mockParams: { id: string; proposal?: string } = { id: 'new' };
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, router: { push: (...args: any[]) => mockPush(...args), back: jest.fn(), replace: jest.fn() }, useLocalSearchParams: () => mockParams }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn(() => 'new-uuid') }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencyCode: 'GBP' }) }));
jest.mock('../lib/shoppingListStore', () => ({ fetchShoppingList: (...args: any[]) => mockFetch(...args), saveShoppingList: (...args: any[]) => mockSave(...args) }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s, fillTokens: (tpl: string, vars: Record<string, string>) => tpl.replace(/\{(\w+)\}/g, (_: string, k: string) => vars[k] ?? ''), getActiveTranslationLanguage: () => 'en', subscribeActiveLanguage: () => () => {} }));
jest.mock('react-native-safe-area-context', () => {
    const { View } = require('react-native'); return { SafeAreaView: View };
});
const plan = { name: 'School', store: 'Tesco', currency_code: 'GBP', budget: 200, buffer_percent: 10,
    items: [{ id: 'books', name: 'Books', category: 'School', quantity: 2, estimated_unit_price: 10, priority: 'essential', purchased: false, actual_total: null }] };
const row = { ...plan, id: 'list-1', revision: 1, archived: false, updated_at: '' };
beforeEach(() => { jest.clearAllMocks(); mockAuth.user = { id: 'user-1' }; mockParams = { id: 'new' }; mockFetch.mockResolvedValue(row); mockSave.mockImplementation(async (_user, id, data) => ({ ...data, id, revision: 1, archived: false, updated_at: '' })); });
it('creates a budgeted list with unknown prices and saves before asking Atlas', async () => {
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('List name')).toBeTruthy());
    fireEvent.changeText(ui.getByLabelText('List name'), 'Tesco groceries');
    fireEvent.changeText(ui.getByLabelText('Budget (GBP)'), '200');
    fireEvent.changeText(ui.getByLabelText('Quick add'), 'Milk');
    fireEvent.press(ui.getByLabelText('Add to list'));
    expect(ui.getByText(/1 item still needs a price/)).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Save & plan with Atlas'));
    await waitFor(() => expect(mockPush).toHaveBeenCalled());
    expect(mockSave.mock.calls[0][2]).toMatchObject({ name: 'Tesco groceries', budget: 200, items: [expect.objectContaining({ name: 'Milk', estimated_unit_price: null })] });
    expect(mockPush.mock.calls[0][0].params.shoppingList).toBe('new-uuid');
});
it('records actual total for all units without creating a transaction', async () => {
    mockParams = { id: 'list-1' };
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Mark Books bought')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Mark Books bought'));
    expect(ui.getByLabelText('Mark Books to buy')).toBeTruthy();   // one tap, no modal
    fireEvent.press(ui.getByLabelText('Edit Books'));
    fireEvent.changeText(ui.getByLabelText('Actual total for all units (2 · GBP)'), '25');
    fireEvent.press(ui.getByLabelText('Save item changes'));
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(mockSave).toHaveBeenCalled());
    expect(mockSave.mock.calls[0][2].items[0]).toMatchObject({ quantity: 2, purchased: true, actual_total: 25 });
});
it('keeps edits visible and does not open Atlas on a failed save', async () => {
    mockSave.mockRejectedValue(new Error('Your list was not saved.'));
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('List name')).toBeTruthy());
    fireEvent.changeText(ui.getByLabelText('List name'), 'Groceries');
    fireEvent.changeText(ui.getByLabelText('Budget (GBP)'), '50');
    fireEvent.press(ui.getByLabelText('Save & plan with Atlas'));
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
