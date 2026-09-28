/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories can't reach the file's imports */
/**
 * A manual current/savings account's balance could not be changed anywhere
 * after it was created (user report 2026-09-28): its screen showed Balance as
 * plain text, and Home's only pencil updates the main account, so the edit
 * landed on the main account. The balance (and name) are now edited on the
 * account's own screen, and only on a manual account: a linked account's
 * balance comes from the bank sync, which would overwrite it.
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { ScrollView } from 'react-native';
import BankAccountDetailScreen from '../app/bank-account/[id]';
import { emitDashboardInvalidate } from '../lib/offlineEvents';

jest.mock('expo-router', () => ({
    useLocalSearchParams: () => ({ id: 'tide' }),
    Stack: { Screen: () => null },
}));
jest.mock('react-native-safe-area-context', () => {
    const { View } = require('react-native');
    return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) };
});
jest.mock('../components/BankCardArt', () => ({ BankCardArt: () => null }));
jest.mock('../components/CardColorPicker', () => ({ CardColorPicker: () => null }));
jest.mock('../lib/navigation', () => ({ safeGoBack: jest.fn() }));
// The real module pulls in expo-linking's native module, which jest can't load.
jest.mock('../lib/banking/trueLayer', () => ({
    formatBalance: (minor: number | null, currency: string) =>
        new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format((minor ?? 0) / 100),
    humanizeAccountType: (type: string | null) => (type === 'TRANSACTION' ? 'Current account' : type ?? ''),
}));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: jest.fn() }));
let mockPending = 0;
jest.mock('../lib/offlineQueue', () => ({
    getPendingCount: jest.fn(async () => mockPending),
    flushQueueSafe: jest.fn(async () => {}),
}));

let mockRow: Record<string, unknown> = {};
let mockUpdateResult: { data: unknown; error: unknown } = { data: [{ id: 'tide' }], error: null };
let mockAwaitedUpdateError: { message: string } | null = null;
const mockUpdates: { table: string; patch: Record<string, unknown>; filters: [string, unknown][] }[] = [];
jest.mock('../lib/supabase', () => {
    const resolved = (value: unknown) => ({ then: (resolve: (r: unknown) => unknown) => Promise.resolve(value).then(resolve) });
    return {
        supabase: {
            from: (table: string) => ({
                select: () => {
                    const query: object = new Proxy({}, {
                        get: (_target, prop) => {
                            if (prop === 'maybeSingle') return () => Promise.resolve({ data: mockRow, error: null });
                            if (prop === 'then') return resolved({ data: [], error: null }).then;
                            return () => query;
                        },
                    });
                    return query;
                },
                update: (patch: Record<string, unknown>) => {
                    const entry = { table, patch, filters: [] as [string, unknown][] };
                    mockUpdates.push(entry);
                    const chain = {
                        eq: (column: string, value: unknown) => { entry.filters.push([column, value]); return chain; },
                        select: () => Promise.resolve(mockUpdateResult),
                        // Awaited without .select() (the hide toggle).
                        then: (resolve: (r: unknown) => unknown) => Promise.resolve({ error: mockAwaitedUpdateError }).then(resolve),
                    };
                    return chain;
                },
            }),
        },
    };
});

const tide = {
    id: 'tide', user_id: 'user-1', account_name: 'Tide · Business account', account_type: 'TRANSACTION',
    currency: 'GBP', balance_minor: 79453, overdraft_minor: null, apr: null, card_color: null, is_manual: true, is_hidden: false,
    bank_connections: { institution_name: 'Tide' },
};

beforeEach(() => {
    mockRow = { ...tide };
    mockUpdateResult = { data: [{ id: 'tide' }], error: null };
    mockUpdates.length = 0;
    mockPending = 0;
    mockAwaitedUpdateError = null;
    jest.mocked(emitDashboardInvalidate).mockClear();
});

async function openBalanceEditor() {
    const ui = render(<BankAccountDetailScreen />);
    await waitFor(() => expect(ui.getByText('£794.53')).toBeTruthy());
    fireEvent.press(ui.getByRole('button', { name: 'Update balance, £794.53' }));
    return ui;
}

it("saves the new balance on this account, and tells Home", async () => {
    const ui = await openBalanceEditor();
    const input = ui.getByLabelText('Your balance');
    expect(input.props.value).toBe('794.53');
    fireEvent.changeText(input, '727.46');
    await act(async () => { fireEvent.press(ui.getByText('Save balance')); });

    expect(mockUpdates).toHaveLength(1);
    expect(mockUpdates[0].table).toBe('bank_accounts');
    expect(mockUpdates[0].patch).toEqual({ balance_minor: 72746, last_balance_at: expect.any(String) });
    expect(mockUpdates[0].filters).toEqual([['id', 'tide'], ['is_manual', true]]);
    expect(emitDashboardInvalidate).toHaveBeenCalledWith('bank-account-balance-updated');
    expect(ui.getByText('£727.46')).toBeTruthy();
    expect(ui.queryByText('Save balance')).toBeNull();
});

// The first tap on Save used to only close the keyboard.
it('lets Save take the tap while the keyboard is up', async () => {
    const ui = await openBalanceEditor();
    const scroll = ui.UNSAFE_getByType(ScrollView);
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
    expect(scroll.findByProps({ accessibilityLabel: 'Your balance' })).toBeTruthy();
});

it('keeps an overdrawn current account negative', async () => {
    const ui = await openBalanceEditor();
    fireEvent.changeText(ui.getByLabelText('Your balance'), '-45.20');
    await act(async () => { fireEvent.press(ui.getByText('Save balance')); });
    expect(mockUpdates[0].patch.balance_minor).toBe(-4520);
});

it('says what to fix and writes nothing for a balance that is not a number', async () => {
    const ui = await openBalanceEditor();
    fireEvent.changeText(ui.getByLabelText('Your balance'), '12abc');
    await act(async () => { fireEvent.press(ui.getByText('Save balance')); });
    expect(ui.getByText('Enter your balance as a number, like 212.40')).toBeTruthy();
    expect(mockUpdates).toHaveLength(0);
});

it('keeps the editor open with the old balance when nothing was saved', async () => {
    // PostgREST answers an update that matched no row with no error.
    mockUpdateResult = { data: [], error: null };
    const ui = await openBalanceEditor();
    fireEvent.changeText(ui.getByLabelText('Your balance'), '700');
    await act(async () => { fireEvent.press(ui.getByText('Save balance')); });
    expect(ui.getByText('Couldn’t save your balance. Check your connection and try again.')).toBeTruthy();
    expect(emitDashboardInvalidate).not.toHaveBeenCalled();
    fireEvent.press(ui.getByText('Cancel'));
    expect(ui.getByText('£794.53')).toBeTruthy();
});

// The typed bank figure already includes spends still waiting to sync, and
// each one debits this account again when it flushes.
it('waits for spends still in the offline queue instead of taking them off twice', async () => {
    mockPending = 1;
    const ui = await openBalanceEditor();
    fireEvent.changeText(ui.getByLabelText('Your balance'), '727.46');
    await act(async () => { fireEvent.press(ui.getByText('Save balance')); });
    expect(ui.getByText('Some spends are still saving. Try again in a moment.')).toBeTruthy();
    expect(mockUpdates).toHaveLength(0);
});

it('saves the balance on screen too, since the screen can be stale', async () => {
    const ui = await openBalanceEditor();
    await act(async () => { fireEvent.press(ui.getByText('Save balance')); });
    expect(mockUpdates[0].patch).toEqual({ balance_minor: 79453, last_balance_at: expect.any(String) });
});

it('renames the account', async () => {
    const ui = render(<BankAccountDetailScreen />);
    await waitFor(() => expect(ui.getByText('Rename')).toBeTruthy());
    fireEvent.press(ui.getByText('Rename'));
    fireEvent.changeText(ui.getByLabelText('Account name'), 'Tide · Business');
    await act(async () => { fireEvent.press(ui.getByText('Save name')); });
    expect(mockUpdates[0].patch).toEqual({ account_name: 'Tide · Business' });
    expect(emitDashboardInvalidate).toHaveBeenCalledWith('bank-account-renamed');
});

// Hidden = left out of Home, the totals and the pickers (like a hidden card).
it('hides the account from the totals and shows it again', async () => {
    const ui = render(<BankAccountDetailScreen />);
    await waitFor(() => expect(ui.getByText('Hide from totals')).toBeTruthy());
    await act(async () => { fireEvent.press(ui.getByText('Hide from totals')); });
    expect(mockUpdates[0]).toMatchObject({ table: 'bank_accounts', patch: { is_hidden: true }, filters: [['id', 'tide']] });
    expect(emitDashboardInvalidate).toHaveBeenCalledWith('bank-account-hidden-toggled');
    await act(async () => { fireEvent.press(ui.getByText('Show in totals')); });
    expect(mockUpdates[1].patch).toEqual({ is_hidden: false });
});

it('puts the account back and says so when hiding fails', async () => {
    mockAwaitedUpdateError = { message: 'network' };
    const alert = jest.spyOn(require('react-native').Alert, 'alert').mockImplementation(() => {});
    const ui = render(<BankAccountDetailScreen />);
    await waitFor(() => expect(ui.getByText('Hide from totals')).toBeTruthy());
    await act(async () => { fireEvent.press(ui.getByText('Hide from totals')); });
    expect(ui.getByText('Hide from totals')).toBeTruthy();
    expect(alert).toHaveBeenCalledWith('Update failed', 'network');
    expect(emitDashboardInvalidate).not.toHaveBeenCalled();
    alert.mockRestore();
});

it("leaves a linked account's balance to the bank sync", async () => {
    mockRow = { ...tide, is_manual: false };
    const ui = render(<BankAccountDetailScreen />);
    await waitFor(() => expect(ui.getByText('£794.53')).toBeTruthy());
    expect(ui.queryByRole('button', { name: /Update balance/ })).toBeNull();
    expect(ui.queryByText('Rename')).toBeNull();
    // A linked account can still be left out of the totals.
    expect(ui.getByText('Hide from totals')).toBeTruthy();
});
