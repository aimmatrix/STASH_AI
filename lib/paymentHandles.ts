// lib/paymentHandles.ts
// Client CRUD for the caller's saved payment_handles + the debtor-side reveal of
// a creditor's methods. Bank details are encrypted server-side; the owner list
// never returns ciphertext (re-enter on edit). Reveal returns decrypted methods.
import { supabase } from './supabase';
import { invoke } from './splitBill';
import { railDisplayName, type SettleRail, type BankFieldKey } from './settleRails';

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

/**
 * Marks `id` as the caller's preferred payment method: clears `is_default` on
 * whichever of their rows currently carries it, then sets it on `id`. Two
 * client updates under owner RLS (`payment_handles_owner_update`) rather than
 * one RPC. Gets the user id the same way listPaymentHandles does.
 */
export async function setPreferredPaymentHandle(id: string): Promise<void> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not signed in');
    // Set the target FIRST and require it to match a row — a bad or just-deleted
    // id must not silently clear the previous default and leave nothing
    // preferred. Only then demote the others.
    const { data: setRows, error: setError } = await supabase
        .from('payment_handles')
        .update({ is_default: true })
        .eq('id', id)
        .eq('user_id', user.id)
        .select('id');
    if (setError) throw setError;
    if (!setRows || setRows.length === 0) throw new Error('Payment method not found');
    const { error: clearError } = await supabase
        .from('payment_handles')
        .update({ is_default: false })
        .eq('user_id', user.id)
        .eq('is_default', true)
        .neq('id', id);
    if (clearError) throw clearError;
}

/**
 * Rail label for the "Monzo.me"/"PayPal.Me" style used across settle-up UI —
 * bespoke overrides where the generic railDisplayName (lib/settleRails) reads
 * too plain; everything else falls back to that export.
 */
const RAIL_LABELS: Partial<Record<Exclude<SettleRail, 'bank'>, string>> = {
    paypal: 'PayPal.Me',
    monzo: 'Monzo.me',
};
const HANDLE_PREFIX: Partial<Record<Exclude<SettleRail, 'bank'>, string>> = {
    monzo: '@',
    cashapp: '$',
};

/**
 * One-line "how friends pay you" description — e.g. "Monzo.me · @ammad",
 * "PayPal.Me · ammad", "Bank transfer · GB". Pure, no IO.
 */
export function describePaymentHandle(
    h: Pick<PaymentHandle, 'kind' | 'label' | 'handle' | 'bank_country'>,
): string {
    if (h.kind === 'bank') {
        const title = h.label?.trim() || 'Bank transfer';
        return h.bank_country ? `${title} · ${h.bank_country}` : title;
    }
    const railLabel = RAIL_LABELS[h.kind] ?? railDisplayName(h.kind);
    if (!h.handle) return railLabel;
    const prefix = HANDLE_PREFIX[h.kind] ?? '';
    return `${railLabel} · ${prefix}${h.handle}`;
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
