// lib/accountOptions.ts
//
// Shared "Pay from" account-picker helpers. One source of truth for the
// option shape, display labels, and the bank_accounts fetch used by
// TransactionBottomSheet, QuickExpenseModal, and the screenshot scanner —
// these used to drift apart (Quick Expense had no account picker at all).

import { supabase } from './supabase';

export type BankAccountOption = {
    id: string;
    account_name: string | null;
    account_type: string | null;
    card_name: string | null;
};

export function accountKindLabel(accountType: string | null): string {
    const normalized = (accountType ?? '').toUpperCase();
    if (normalized === 'CREDIT_CARD') return 'credit';
    if (normalized === 'TRANSACTION') return 'debit';
    if (normalized === 'SAVINGS') return 'savings';
    if (normalized === 'LOAN') return 'loan';
    return 'account';
}

export function accountDisplayLabel(account: BankAccountOption): string {
    const name = account.card_name || account.account_name || 'Account';
    return `${name} · ${accountKindLabel(account.account_type)}`;
}

/** Visible accounts for the picker, manual ones last, alphabetical within. */
export async function fetchBankAccountOptions(userId: string): Promise<BankAccountOption[]> {
    const { data, error } = await supabase
        .from('bank_accounts')
        .select('id, account_name, account_type, card_name')
        .eq('user_id', userId)
        .eq('is_hidden', false)
        .order('is_manual', { ascending: true })
        .order('account_name', { ascending: true });
    if (error) {
        console.warn('[accountOptions] bank account fetch failed:', error.message);
        return [];
    }
    return (data ?? []) as BankAccountOption[];
}
