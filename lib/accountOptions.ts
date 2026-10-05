// lib/accountOptions.ts
//
// Shared "Pay from" account-picker helpers. One source of truth for the
// option shape, display labels, and the bank_accounts fetch used by
// QuickExpenseModal and the screenshot scanner —
// these used to drift apart (Quick Expense had no account picker at all).

import { supabase } from './supabase';

export type BankAccountOption = {
    id: string;
    account_name: string | null;
    account_type: string | null;
    card_name: string | null;
    /**
     * The account's own currency (bank_accounts.currency). Its balance_minor is
     * in this currency's minor units, so any balance RPC amount must be scaled
     * with it (toAccountMinor), not with the user's display currency.
     */
    currency?: string | null;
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
    // Same precedence as shortAccountName: for linked cards account_name is the
    // bank/product name while card_name is the embossed cardholder name — the
    // picker and every "from X" surface must agree on one name per account.
    const name = shortAccountName(account) || 'Account';
    return `${name} · ${accountKindLabel(account.account_type)}`;
}

/** Short bank/card name for list rows and notifications — "Monzo", not "Monzo · debit". */
export function shortAccountName(
    account?: { account_name?: string | null; card_name?: string | null } | null,
): string | null {
    const name = account?.account_name?.trim() || account?.card_name?.trim();
    return name || null;
}

/** PostgREST may return an embedded FK as an object or a one-item array. */
export function unwrapEmbeddedAccount(raw: unknown): { account_name?: string | null; card_name?: string | null } | null {
    if (!raw || typeof raw !== 'object') return null;
    if (Array.isArray(raw)) {
        const first = raw[0];
        return first && typeof first === 'object' ? first as { account_name?: string | null; card_name?: string | null } : null;
    }
    return raw as { account_name?: string | null; card_name?: string | null };
}

/**
 * Visible accounts for the picker, manual ones last, alphabetical within.
 *
 * `manualOnly` is for pickers that MOVE money (logging a spend or income, the
 * scanner): they debit or credit the account's balance, and a linked
 * account's balance and transactions come from the bank sync, so the same
 * payment would be counted twice once the sync brings it in. A subscription's
 * "paid from" is only a label and keeps every account.
 */
export async function fetchBankAccountOptions(
    userId: string,
    { manualOnly = false }: { manualOnly?: boolean } = {},
): Promise<BankAccountOption[]> {
    let query = supabase
        .from('bank_accounts')
        .select('id, account_name, account_type, card_name, currency')
        .eq('user_id', userId)
        .eq('is_hidden', false);
    if (manualOnly) query = query.eq('is_manual', true);
    const { data, error } = await query
        .order('is_manual', { ascending: true })
        .order('account_name', { ascending: true });
    if (error) {
        console.warn('[accountOptions] bank account fetch failed:', error.message);
        return [];
    }
    return (data ?? []) as BankAccountOption[];
}
