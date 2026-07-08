// lib/paymentHandles.ts
// Client CRUD for the caller's saved payment_handles + the debtor-side reveal of
// a creditor's methods. Bank details are encrypted server-side; the owner list
// never returns ciphertext (re-enter on edit). Reveal returns decrypted methods.
import { supabase } from './supabase';
import { invoke } from './splitBill';
import type { SettleRail, BankFieldKey } from './settleRails';

export interface PaymentHandle {
    id: string;
    kind: SettleRail;
    label: string | null;
    handle: string | null;
    bank_country: string | null;
    currency_code: string | null;
    is_default: boolean;
    created_at: string;
}

export interface RevealedMethod {
    id: string;
    kind: SettleRail;
    label: string;
    handle: string | null;
    bankCountry: string | null;
    bankFields: Partial<Record<BankFieldKey, string>> | null;
    currencyCode: string | null;
    isDefault: boolean;
}

/** Owner's saved methods (no bank_fields — column REVOKE'd; re-enter on edit). */
export async function listPaymentHandles(): Promise<PaymentHandle[]> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];
    const { data, error } = await supabase
        .from('payment_handles')
        .select('id, kind, label, handle, bank_country, currency_code, is_default, created_at')
        .eq('user_id', user.id)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: true });
    if (error) throw error;
    return (data ?? []) as PaymentHandle[];
}

export async function upsertPaymentHandle(input: {
    id?: string;
    kind: SettleRail;
    label: string | null;
    handle: string | null;
    bankCountry: string | null;
    bankFields: Partial<Record<BankFieldKey, string>> | null;
    currencyCode: string | null;
    isDefault?: boolean;
}): Promise<{ id: string }> {
    return invoke('splitbill-save-handle', input);
}

export async function deletePaymentHandle(id: string): Promise<void> {
    const { error } = await supabase.from('payment_handles').delete().eq('id', id);
    if (error) throw error;
}

/** Debtor-side: reveal the bill creditor's decrypted payable methods. */
export async function fetchCreditorMethods(
    _creditorUserId: string,
    inviteCode: string,
    participantId?: string,
): Promise<RevealedMethod[]> {
    const res = await invoke<{ methods: RevealedMethod[] }>('splitbill-reveal-methods', {
        code: inviteCode, participantId: participantId ?? null,
    });
    return res.methods ?? [];
}
