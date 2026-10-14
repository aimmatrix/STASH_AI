import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import ShoppingListsScreen from '../app/shopping-lists/index';
import { ShoppingListsUnavailableError } from '../lib/shoppingListStore';

const mockFetch = jest.fn();
jest.mock('@react-navigation/native', () => ({ useFocusEffect: (callback: () => void) => require('react').useEffect(callback, [callback]) }));
const mockDismissTo = jest.fn();
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, router: { push: jest.fn(), back: jest.fn(), dismissTo: (...args: unknown[]) => mockDismissTo(...args) } }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
jest.mock('../lib/shoppingListStore', () => ({
    ...jest.requireActual('../lib/shoppingListStore'),
    fetchShoppingLists: (...args: unknown[]) => mockFetch(...args),
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    fillTokens: (tpl: string, vars: Record<string, string>) => Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), tpl),
    getActiveTranslationLanguage: () => 'en', subscribeActiveLanguage: () => () => {},
}));

beforeEach(() => { mockFetch.mockReset(); mockDismissTo.mockReset(); });

it('shows the normal empty state with an enabled New list action', async () => {
    mockFetch.mockResolvedValue([]);
    const ui = render(<ShoppingListsScreen />);
    await waitFor(() => expect(ui.getByText('No lists yet. Tap New list to start one.')).toBeTruthy());
    expect(ui.queryByText('Try again')).toBeNull();
    expect(ui.getByLabelText('New list')).toBeEnabled();
});

it('shows a quiet unavailable state without pretending the account is empty or the connection failed', async () => {
    mockFetch.mockRejectedValue(new ShoppingListsUnavailableError());
    const ui = render(<ShoppingListsScreen />);
    await waitFor(() => expect(ui.getByText('Shopping lists are not available yet.')).toBeTruthy());
    expect(ui.queryByText(/Check your connection/)).toBeNull();
    expect(ui.queryByText('Try again')).toBeNull();
    expect(ui.queryByText(/No lists yet/)).toBeNull();
    expect(ui.getByLabelText('New list')).toBeDisabled();
    // Atlas can't build a list the app can't save, so its link is not offered.
    expect(ui.queryByLabelText('Build one with Atlas')).toBeNull();
});

it('returns from the list hub to the dashboard in one back press', async () => {
    mockFetch.mockResolvedValue([]);
    const ui = render(<ShoppingListsScreen />);
    await waitFor(() => expect(ui.getByText('Shopping lists')).toBeTruthy());
    fireEvent.press(ui.getByLabelText('Back'));
    expect(mockDismissTo).toHaveBeenCalledWith('/(tabs)');
});

it('keeps genuine read failures retryable and recovers to the empty state', async () => {
    mockFetch.mockRejectedValueOnce(new Error('Shopping lists could not load. Check your connection and try again.')).mockResolvedValue([]);
    const ui = render(<ShoppingListsScreen />);
    await waitFor(() => expect(ui.getByText(/Check your connection/)).toBeTruthy());
    expect(ui.queryByText(/No lists yet/)).toBeNull();
    fireEvent.press(ui.getByLabelText('Try again'));
    await waitFor(() => expect(ui.getByText('No lists yet. Tap New list to start one.')).toBeTruthy());
    expect(ui.queryByText(/Check your connection/)).toBeNull();
});

it('keeps completed lists out of Active and makes them reusable from Finished', async () => {
    mockFetch.mockResolvedValue([{ id: 'done-1', revision: 2, archived: false, updated_at: '', completed_at: '2026-09-15T12:00:00Z',
        loyalty_used: false, loyalty_program: null, shared_prices: false, name: 'Weekly shop', store: '', currency_code: 'GBP', budget: 30, buffer_percent: 0,
        items: [{ id: 'milk', name: 'Milk', category: 'Other', quantity: 1, estimated_unit_price: 2, priority: 'important', purchased: true, actual_total: 2 }] }]);
    const ui = render(<ShoppingListsScreen />);
    await waitFor(() => expect(ui.getByText('No lists yet. Tap New list to start one.')).toBeTruthy());
    expect(ui.queryByLabelText('Open Weekly shop')).toBeNull();
    fireEvent.press(ui.getByText('Finished'));
    expect(ui.getByLabelText('Open Weekly shop')).toBeTruthy();
    expect(ui.getByText('£28.00 under budget')).toBeTruthy();
});
