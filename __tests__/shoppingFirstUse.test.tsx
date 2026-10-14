// The redesigned first-use journey (2026-10-14): create "Weekly shop" for £30,
// add "2 milk" and bread without a tutorial, change the milk and the budget,
// reopen it, then tick it bought and record what was paid.
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(() => Promise.resolve()), notificationAsync: jest.fn(() => Promise.resolve()), selectionAsync: jest.fn(() => Promise.resolve()), ImpactFeedbackStyle: {}, NotificationFeedbackType: {} }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import ShoppingListEditor from '../app/shopping-lists/[id]';
const mockSave = jest.fn();
const mockFetch = jest.fn();
let mockParams: { id: string } = { id: 'new' };
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() }, useLocalSearchParams: () => mockParams }));
jest.mock('expo-crypto', () => { let id = 0; return { randomUUID: jest.fn(() => `uuid-${++id}`) }; });
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencyCode: 'GBP' }) }));
jest.mock('../lib/shoppingListStore', () => ({ fetchShoppingList: (...args: any[]) => mockFetch(...args), saveShoppingList: (...args: any[]) => mockSave(...args), completeShoppingList: jest.fn() }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s, fillTokens: (tpl: string, vars: Record<string, string>) => Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), tpl), getActiveTranslationLanguage: () => 'en', subscribeActiveLanguage: () => () => {} }));
jest.mock('react-native-safe-area-context', () => {
    const { View } = require('react-native'); return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});

let revision = 0;
beforeEach(() => {
    jest.clearAllMocks(); mockParams = { id: 'new' }; revision = 0;
    mockSave.mockImplementation(async (_user, id, data) => ({ ...data, id, revision: ++revision, archived: false, updated_at: '' }));
});

it('creates a list, edits an item and the budget, and keeps them after reopening', async () => {
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('List name')).toBeTruthy());
    expect(ui.getByText('What you plan to spend. It doesn’t move any money.')).toBeTruthy();
    fireEvent.changeText(ui.getByLabelText('List name'), 'Weekly shop');
    fireEvent.changeText(ui.getByLabelText('Budget (GBP)'), '30');
    fireEvent.changeText(ui.getByLabelText('Add an item'), '2 milk, bread');
    // The box says how it read the text before anything is committed.
    expect(ui.getByText('Adds: 2 × milk, bread')).toBeTruthy();
    // Saving takes what is still typed in the add box; no need to tap Add first.
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockSave.mock.calls[0][2]).toMatchObject({ name: 'Weekly shop', budget: 30, items: [
        expect.objectContaining({ name: 'milk', quantity: 2, estimated_unit_price: null }),
        expect.objectContaining({ name: 'bread', quantity: 1, estimated_unit_price: null }),
    ] });
    await waitFor(() => expect(ui.getByLabelText('Estimate prices with Atlas')).toBeTruthy());
    // Finishing without Atlas is a quiet link, not a second filled button.
    expect(ui.getByText('Finished shopping? Mark list as done')).toBeTruthy();
    expect(ui.getByText('Up to £30.00 left')).toBeTruthy();
    expect(ui.getAllByText('No price')).toHaveLength(2);

    fireEvent.press(ui.getByLabelText('Edit milk'));
    expect(ui.getByText('No price yet, so it won’t count in the total.')).toBeTruthy();
    fireEvent.changeText(ui.getByLabelText('Quantity'), '3');
    fireEvent.changeText(ui.getByLabelText('Price each (GBP)'), '1.20');
    expect(ui.getByText('3 × £1.20 = £3.60')).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Save item'));
    expect(ui.getByText('3 × £1.20 each')).toBeTruthy();
    expect(ui.getByText('£3.60')).toBeTruthy();
    expect(ui.getAllByText('No price')).toHaveLength(1);   // bread is still visibly incomplete

    // A saved number is replaced by typing, not deleted digit by digit.
    expect(ui.getByLabelText('Budget (GBP)').props.selectTextOnFocus).toBe(true);
    fireEvent.changeText(ui.getByLabelText('Budget (GBP)'), '35');
    fireEvent.press(ui.getByLabelText('Save list'));
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(2));
    const [, savedId, savedPlan, expectedRevision] = mockSave.mock.calls[1];
    expect(expectedRevision).toBe(1);   // the revision check still guards the update
    expect(savedPlan).toMatchObject({ budget: 35, items: [expect.objectContaining({ name: 'milk', quantity: 3, estimated_unit_price: 1.2 }), expect.objectContaining({ name: 'bread' })] });

    ui.unmount();
    mockParams = { id: savedId };
    mockFetch.mockResolvedValue(await mockSave.mock.results[1].value);
    const reopened = render(<ShoppingListEditor />);
    await waitFor(() => expect(reopened.getByLabelText('Budget (GBP)').props.value).toBe('35'));
    fireEvent.press(reopened.getByLabelText('Edit milk'));
    expect(reopened.getByLabelText('Quantity').props.value).toBe('3');
    expect(reopened.getByLabelText('Price each (GBP)').props.value).toBe('1.2');
});

it('keeps ticking an item and editing it apart, and never multiplies what was paid', async () => {
    mockParams = { id: 'list-1' };
    mockFetch.mockResolvedValue({ id: 'list-1', revision: 3, archived: false, updated_at: '', name: 'Weekly shop', store: '', currency_code: 'GBP', budget: 35, buffer_percent: 0,
        items: [{ id: 'milk', name: 'milk', category: 'Other', quantity: 3, estimated_unit_price: 1.2, priority: 'important', purchased: false, actual_total: null }] });
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Mark list as done')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Mark milk bought'));
    // Ticking does not open the item sheet.
    expect(ui.queryByLabelText('Save item')).toBeNull();
    fireEvent.press(ui.getByLabelText('Edit milk'));
    fireEvent.changeText(ui.getByLabelText('Paid in total (GBP)'), '2.50');
    fireEvent.press(ui.getByLabelText('Save item'));
    expect(ui.getByText('Paid for all 3')).toBeTruthy();
    expect(ui.getByText('£2.50')).toBeTruthy();
    expect(ui.getByText('Bought £2.50 · still to buy £0.00')).toBeTruthy();
    expect(ui.getByText('£32.50 left')).toBeTruthy();
});

it('offers estimating missing prices as a quiet link while a new list is unsaved', async () => {
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Add an item')).toBeTruthy());
    fireEvent.changeText(ui.getByLabelText('Add an item'), 'bread');
    fireEvent.press(ui.getByLabelText('Add to list'));
    expect(ui.getByLabelText('Save list')).toBeTruthy();
    expect(ui.getByText('Estimate missing prices with Atlas')).toBeTruthy();
    expect(ui.queryByLabelText('Mark list as done')).toBeNull();
});

it('does not flag an item left unbought on a finished list as missing a price', async () => {
    mockParams = { id: 'done-1' };
    mockFetch.mockResolvedValue({ id: 'done-1', revision: 4, archived: false, updated_at: '', completed_at: '2026-10-14T12:00:00Z', name: 'Weekly shop', store: '', currency_code: 'GBP', budget: 35, buffer_percent: 0,
        items: [
            { id: 'milk', name: 'milk', category: 'Other', quantity: 3, estimated_unit_price: 1.2, priority: 'important', purchased: true, actual_total: 2.5 },
            { id: 'bread', name: 'bread', category: 'Other', quantity: 1, estimated_unit_price: null, priority: 'important', purchased: false, actual_total: null },
        ] });
    const ui = render(<ShoppingListEditor />);
    await waitFor(() => expect(ui.getByLabelText('Use this list again')).toBeTruthy());
    expect(ui.getByText('£32.50 under budget')).toBeTruthy();
    expect(ui.getByText('Not bought')).toBeTruthy();
    expect(ui.queryByText('No price')).toBeNull();
});
