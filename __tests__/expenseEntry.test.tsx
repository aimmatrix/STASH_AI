import React from 'react';
import { TextInput as RNTextInput } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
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

    // 2026-09-23: a free account with its one free scan used types instead;
    // screenshot scanning becomes one quiet Pro link under Save.
    it('locked: hides both scan cards and shows one Pro link under Save that calls onScanBankApp', () => {
        const onScanBankApp = jest.fn();
        render(<ExpenseEntry {...base} scanLocked onScanBankApp={onScanBankApp} onScanReceipt={jest.fn()} />);
        expect(screen.queryByText('Scan bank app')).toBeNull();
        expect(screen.queryByText('Scan receipt')).toBeNull();
        const link = screen.getByRole('button', { name: 'Tired of typing? Screenshot it with Pro' });
        const buttons = screen.getAllByRole('button');
        const saveIndex = buttons.findIndex((b) => b.props.accessibilityLabel === 'Save expense');
        expect(buttons.indexOf(link)).toBe(saveIndex + 1);
        fireEvent.press(link);
        expect(onScanBankApp).toHaveBeenCalledTimes(1);
    });

    it('locked: no "Scanning needs internet." line offline, the link stays', () => {
        render(<ExpenseEntry {...base} scanLocked isOnline={false} />);
        expect(screen.queryByText('Scanning needs internet.')).toBeNull();
        expect(screen.getByRole('button', { name: 'Tired of typing? Screenshot it with Pro' })).toBeTruthy();
    });

    it('locked: the link hides while Save is busy or saved', () => {
        const { rerender } = render(<ExpenseEntry {...base} scanLocked loading />);
        expect(screen.queryByText('Tired of typing? Screenshot it with Pro')).toBeNull();
        rerender(<ExpenseEntry {...base} scanLocked saved />);
        expect(screen.queryByText('Tired of typing? Screenshot it with Pro')).toBeNull();
    });

    it('unlocked: the scan cards stay and there is no Pro link', () => {
        render(<ExpenseEntry {...base} onScanReceipt={jest.fn()} />);
        expect(screen.getByRole('button', { name: 'Scan bank app' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Scan receipt' })).toBeTruthy();
        expect(screen.queryByText('Tired of typing? Screenshot it with Pro')).toBeNull();
    });
});
jest.mock('../modules/expense-dictation', () => ({ ExpenseDictation: null }));
