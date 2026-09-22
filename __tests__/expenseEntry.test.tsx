import React from 'react';
import { TextInput as RNTextInput } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { ExpenseEntry } from '../components/ExpenseEntry';

jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));
jest.mock('../components/animations/ReceiptScanBeam', () => ({ ReceiptScanBeam: () => null }));
jest.mock('../lib/accountOptions', () => ({ accountDisplayLabel: (a: { name: string }) => a.name }));

const base = {
    currencySymbol: '£', amount: '', onAmountChange: jest.fn(), merchant: '', onMerchantChange: jest.fn(),
    category: 'Food', onCategoryChange: jest.fn(), accounts: [], walletLabel: 'Wallet', selectedAccountId: null,
    onAccountChange: jest.fn(), isOnline: true, loading: false, canSave: true, onSave: jest.fn(), onScanBankApp: jest.fn(),
};
const amountInput = () => screen.UNSAFE_queryAllByType(RNTextInput).find((i) => i.props.keyboardType === 'decimal-pad');

describe('ExpenseEntry', () => {
    it('turns Save into an inert tick once saved', () => {
        const { rerender } = render(<ExpenseEntry {...base} />);
        expect(screen.getByRole('button', { name: 'Save expense' }).props.accessibilityState.disabled).toBe(false);
        rerender(<ExpenseEntry {...base} saved />);
        const tick = screen.getByRole('button', { name: 'Saved' });
        expect(tick.props.accessibilityState.disabled).toBe(true);
        expect(screen.queryByLabelText('Save expense')).toBeNull();
    });

    it('shows the receipt card only when a handler exists', () => {
        const { rerender } = render(<ExpenseEntry {...base} />);
        expect(screen.queryByText('Scan receipt')).toBeNull();
        rerender(<ExpenseEntry {...base} onScanReceipt={jest.fn()} />);
        expect(screen.getByRole('button', { name: 'Scan receipt' })).toBeTruthy();
    });

    it('swaps the amount for the beam while reading, then marks the fields as from the receipt', () => {
        const { rerender } = render(<ExpenseEntry {...base} onScanReceipt={jest.fn()} receiptStatus="reading" />);
        expect(amountInput()).toBeUndefined();
        expect(screen.queryByText('Scan receipt')).toBeNull();
        expect(screen.getByLabelText('Reading your receipt')).toBeTruthy();
        rerender(<ExpenseEntry {...base} onScanReceipt={jest.fn()} receiptStatus="done" receiptRunId={1} amount="23.10" merchant="Tesco" />);
        expect(amountInput()!.props.value).toBe('23.10');
        expect(screen.getByText('From your receipt')).toBeTruthy();
    });
});
jest.mock('../modules/expense-dictation', () => ({ ExpenseDictation: null }));
