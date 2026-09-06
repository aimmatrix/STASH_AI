import React from 'react';
import { StatementAccountPicker } from '../components/StatementAccountPicker';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { MAIN_ACCOUNT_ID } from '../lib/statementAccountSelection';

const mockSaveName = jest.fn();
const mockInsert = jest.fn();
const mockRpc = jest.fn();
const mockSingle = jest.fn();
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
jest.mock('../lib/walletName', () => ({
    ...jest.requireActual('../lib/walletName'),
    useWalletDisplayName: () => null,
    saveWalletName: (...args: unknown[]) => mockSaveName(...args),
}));
jest.mock('../lib/supabase', () => ({ supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: () => ({ insert: (...args: unknown[]) => {
        mockInsert(...args);
        return { select: () => ({ single: mockSingle }) };
    } }),
} }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('expo-haptics', () => ({ notificationAsync: () => Promise.resolve(), NotificationFeedbackType: { Success: 'success' } }));


function setup() {
    const onSelect = jest.fn();
    const onAccountCreated = jest.fn();
    const screen = render(<StatementAccountPicker
        accounts={[{ id: MAIN_ACCOUNT_ID, account_name: 'Wallet', account_type: 'TRANSACTION' }]}
        selectedAccountId={null} onSelect={onSelect} onAccountCreated={onAccountCreated}
        userId="user-1" defaultCurrency="GBP"
    />);
    return { screen, onSelect, onAccountCreated };
}

beforeEach(() => {
    jest.clearAllMocks();
    mockSaveName.mockResolvedValue({ name: 'Monzo', savedToProfile: true });
    mockRpc.mockResolvedValue({ data: 'connection-1', error: null });
    mockSingle.mockResolvedValue({ data: { id: 'bank-2' }, error: null });
});

it('selects the existing main account without creating a bank record', () => {
    const { screen, onSelect } = setup();
    fireEvent.press(screen.getByLabelText('Pick an account for this statement'));
    fireEvent.press(screen.getByLabelText('Pick Wallet · main account'));
    expect(onSelect).toHaveBeenCalledWith(MAIN_ACCOUNT_ID);
    expect(mockInsert).not.toHaveBeenCalled();
});

it('naming the bank reuses the main account, without a second balance', async () => {
    const { screen, onSelect, onAccountCreated } = setup();
    fireEvent.press(screen.getByText('Name your main account'));
    fireEvent.press(screen.getByLabelText('Monzo'));
    fireEvent.press(screen.getByLabelText('Save account name'));
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith(MAIN_ACCOUNT_ID));
    expect(mockSaveName).toHaveBeenCalledWith('user-1', 'Monzo');
    expect(mockInsert).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
    expect(onAccountCreated).not.toHaveBeenCalled();
});

it('only creates a separate balance after Add another account is chosen', async () => {
    const { screen, onAccountCreated } = setup();
    fireEvent.press(screen.getByLabelText('Pick an account for this statement'));
    fireEvent.press(screen.getByLabelText('Add another account'));
    fireEvent.changeText(screen.getByLabelText('Account name'), 'Joint');
    fireEvent.changeText(screen.getByLabelText('Institution name'), 'Monzo');
    fireEvent.changeText(screen.getByLabelText('Starting balance'), '125.50');
    fireEvent.press(screen.getByLabelText('Save new account'));
    await waitFor(() => expect(onAccountCreated).toHaveBeenCalledWith('bank-2'));
    expect(mockInsert).toHaveBeenCalledWith(expect.objectContaining({ account_name: 'Monzo · Joint', balance_minor: 12550 }));
    expect(mockSaveName).not.toHaveBeenCalled();
});
