/**
 * Edit sheet: move a transaction logged on the wrong wallet.
 *
 * People with a Wallet and a manual card sometimes log on the wrong one and
 * could only fix it by deleting and re-logging. The sheet now shows an Account
 * row (only when there is a choice) and saving sends the new account.
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_t, name) => (name === '__esModule' ? true : () => null) }));
jest.mock('@react-native-community/datetimepicker', () => () => null);
jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn().mockResolvedValue(undefined), NotificationFeedbackType: { Success: 'success' } }));
jest.mock('../components/ui/ActionButtons', () => ({ DeleteButton: () => null }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../lib/walletName', () => ({ getWalletDisplayName: () => 'Wallet', useWalletDisplayName: () => null }));

let mockRowAccount: string | null = null;
let mockOptions: { id: string; account_name: string; account_type: string; card_name: null; currency: string }[] = [];
jest.mock('../lib/supabase', () => {
    const chain: any = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data: { bank_account_id: mockRowAccount }, error: null }) };
    return { supabase: { from: () => chain } };
});
jest.mock('../lib/accountOptions', () => ({
    ...jest.requireActual('../lib/accountOptions'),
    fetchBankAccountOptions: async () => mockOptions,
}));
const mockEdit = jest.fn().mockResolvedValue({});
jest.mock('../lib/transactionEdit', () => ({
    editTransactionAmount: (...args: unknown[]) => mockEdit(...args),
    deleteTransaction: jest.fn(),
    mergeEditedDate: jest.fn(),
}));

import { EditTransactionSheet } from '../components/EditTransactionSheet';

const txn = { id: 't1', amount: -5, description: 'Tesco', category: 'Food', created_at: null };
const CARD = { id: 'card', account_name: 'Monzo', account_type: 'TRANSACTION', card_name: null, currency: 'GBP' };

beforeEach(() => {
    mockEdit.mockClear();
    mockRowAccount = null;
    mockOptions = [CARD];
});

const renderSheet = () => render(<EditTransactionSheet visible transaction={txn} onClose={jest.fn()} onChanged={jest.fn()} />);

it('moves a Wallet expense to a card', async () => {
    const screen = renderSheet();
    fireEvent.press(await screen.findByTestId('edit-txn-account'));
    fireEvent.press(screen.getByTestId('edit-txn-account-card'));
    await act(async () => { fireEvent.press(screen.getByText('Save changes')); });
    expect(mockEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 't1', bankAccountId: 'card' }));
});

it('says what the move will do before Save', async () => {
    const screen = renderSheet();
    expect(await screen.findByText('Paid from')).toBeTruthy();
    expect(screen.queryByTestId('edit-txn-move-line')).toBeNull();
    fireEvent.press(screen.getByTestId('edit-txn-account'));
    fireEvent.press(screen.getByTestId('edit-txn-account-card'));
    expect(screen.getByTestId('edit-txn-move-line').props.children).toBe('£5.00 goes back to Wallet and comes off Monzo.');
    expect(screen.getByText('Debit card')).toBeTruthy();
});

it('names both amounts when the amount changes too', async () => {
    const screen = renderSheet();
    fireEvent.press(await screen.findByTestId('edit-txn-account'));
    fireEvent.press(screen.getByTestId('edit-txn-account-card'));
    fireEvent.changeText(screen.getByLabelText('Transaction amount'), '7');
    expect(screen.getByTestId('edit-txn-move-line').props.children).toBe('£5.00 goes back to Wallet and £7.00 comes off Monzo.');
});

it('labels income as Paid into', async () => {
    const screen = render(<EditTransactionSheet visible transaction={{ ...txn, amount: 100 }} onClose={jest.fn()} onChanged={jest.fn()} />);
    expect(await screen.findByText('Paid into')).toBeTruthy();
});

it('does not send a move when the account is unchanged', async () => {
    mockRowAccount = 'card';
    const screen = renderSheet();
    await screen.findByTestId('edit-txn-account');
    await act(async () => { fireEvent.press(screen.getByText('Save changes')); });
    expect(mockEdit).toHaveBeenCalledWith(expect.objectContaining({ bankAccountId: undefined }));
});

it('hides the Account row when there is no manual card to move to', async () => {
    mockOptions = [];
    const screen = renderSheet();
    await waitFor(() => expect(screen.queryByTestId('edit-txn-account')).toBeNull());
});

it('hides the Account row for a bank-synced transaction', async () => {
    mockRowAccount = 'linked-bank';
    const screen = renderSheet();
    await act(async () => {});
    expect(screen.queryByTestId('edit-txn-account')).toBeNull();
});

it('keeps the Date and Category fields alongside Paid from', async () => {
    const screen = render(<EditTransactionSheet visible transaction={{ ...txn, created_at: '2026-10-19T10:00:00.000Z' }} onClose={jest.fn()} onChanged={jest.fn()} />);
    expect(await screen.findByText('Paid from')).toBeTruthy();
    expect(screen.getByText('Date')).toBeTruthy();
    expect(screen.getByText('Category')).toBeTruthy();
});
