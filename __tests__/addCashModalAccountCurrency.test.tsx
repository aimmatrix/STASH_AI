/**
 * Adding money to a bank account credits its balance_minor through
 * add_income_to_account, in the ACCOUNT's minor units. The amount was a
 * hardcoded x100, so 12.5 into an OMR account credited 1250 baisa (1.25
 * rial) instead of 12500.
 */
import React from 'react';
import { TextInput as RNTextInput } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AddCashModal } from '../components/AddCashModal';

const mockRpc = jest.fn();
const mockInsert = jest.fn();
const mockFetchAccounts = jest.fn();

jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
    notificationAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));
jest.mock('../components/animations/AddCashReveal', () => ({ AddCashReveal: () => null }));
jest.mock('../components/animations/PotLockedReveal', () => ({ PotLockedReveal: () => null }));
jest.mock('../components/ConfettiOverlay', () => ({ ConfettiOverlay: () => null }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../lib/accountOptions', () => ({
    fetchBankAccountOptions: (...a: unknown[]) => mockFetchAccounts(...a),
    accountDisplayLabel: (a: { name: string }) => a.name,
}));
jest.mock('../lib/walletCurrency', () => ({
    currencyCodeField: () => ({}),
    resolveWalletCurrency: async () => 'GBP',
}));
jest.mock('../lib/wallet', () => ({ getManualWalletBalance: jest.fn(async () => 100) }));
jest.mock('../lib/walletName', () => ({ getWalletDisplayName: () => 'Wallet', useWalletDisplayName: () => null }));
jest.mock('../lib/singleFlight', () => ({ useSingleFlight: () => (fn: () => unknown) => fn() }));
jest.mock('../lib/txnIdempotency', () => ({
    isDuplicateTxnInsertError: () => false,
    mintTxnExternalId: () => 'local:op-1',
}));

jest.mock('../lib/supabase', () => {
    const query = (result: unknown) => {
        const c: any = {};
        for (const m of ['select', 'eq', 'gt', 'order', 'limit', 'single', 'delete', 'update']) c[m] = () => c;
        c.then = (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(result).then(res, rej);
        return c;
    };
    return {
        supabase: {
            from: () => ({
                select: () => query({ data: [], error: null }),
                insert: (...a: unknown[]) => { mockInsert(...a); return query({ data: { id: 'tx-1' }, error: null }); },
            }),
            rpc: (...a: unknown[]) => mockRpc(...a),
        },
    };
});

const account = (currency?: string) => ({
    id: 'acct-1', name: 'Bank Muscat', account_type: 'TRANSACTION', card_name: null, ...(currency ? { currency } : {}),
});

async function addTo(options: unknown[]) {
    mockFetchAccounts.mockResolvedValue(options);
    render(<AddCashModal visible onClose={jest.fn()} currencySymbol="£" onSuccess={jest.fn()} />);
    await act(async () => {});
    const amountInput = screen.UNSAFE_getAllByType(RNTextInput).find((i) => i.props.keyboardType === 'decimal-pad')!;
    fireEvent.changeText(amountInput, '12.5');
    fireEvent.press(screen.getByText('Bank Muscat'));
    await act(async () => { fireEvent.press(screen.getByText(/^Add £12/)); });
    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    return mockRpc.mock.calls;
}

beforeEach(() => {
    jest.clearAllMocks();
    mockRpc.mockResolvedValue({ error: null });
});

describe('AddCashModal crediting a bank account', () => {
    it('sends baisa for an OMR account: 12.5 rial is 12500, not 1250', async () => {
        expect(await addTo([account('OMR')])).toEqual([
            ['add_income_to_account', { p_account_id: 'acct-1', p_amount_minor: 12500 }],
        ]);
        expect(mockInsert).toHaveBeenCalledWith(expect.objectContaining({ amount: 12.5, bank_account_id: 'acct-1' }));
    });

    it('keeps pence for a 2-decimal account', async () => {
        expect(await addTo([account('GBP')])).toEqual([
            ['add_income_to_account', { p_account_id: 'acct-1', p_amount_minor: 1250 }],
        ]);
    });

    it('falls back to x100 when the account has no currency', async () => {
        expect(await addTo([account()])).toEqual([
            ['add_income_to_account', { p_account_id: 'acct-1', p_amount_minor: 1250 }],
        ]);
    });
});
