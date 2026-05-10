// lib/splitBill.ts
//
// Client wrapper for the splitbill-* edge functions + TrueLayer PIS payment
// initiation for participants paying via bank.

import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from './supabase';

export type SplitBillStatus = 'open' | 'completed' | 'cancelled';
export type ParticipantStatus = 'pending' | 'accepted' | 'declined' | 'paid';
export type PaymentMethod = 'pis' | 'cash';

export interface SplitBill {
    id: string;
    creator_id: string;
    title: string;
    total_amount: number;
    currency: string;
    status: SplitBillStatus;
    invite_code: string;
    payee_bank_account_id: string | null;
    created_at: string;
    completed_at: string | null;
}

export interface SplitBillParticipant {
    id: string;
    split_bill_id: string;
    user_id: string | null;
    contact_name: string;
    amount_owed: number;
    amount_paid: number;
    status: ParticipantStatus;
    payment_method: PaymentMethod | null;
    payment_reference: string | null;
    paid_at: string | null;
    created_at: string;
}

async function invoke<T>(fn: string, body?: unknown): Promise<T> {
    const { data, error } = await supabase.functions.invoke<T>(fn, { body: body ?? {} });
    if (error) throw new Error(error.message || `${fn} failed`);
    if (!data) throw new Error(`${fn} returned empty body`);
    return data;
}

export async function createSplitBill(input: {
    title: string;
    totalAmount: number;
    currency: string;
    payeeBankAccountId: string | null;
    participants: Array<{ contactName: string; amountOwed: number }>;
}): Promise<{ billId: string; inviteCode: string }> {
    return invoke('splitbill-create', input);
}

export async function respondToSplitBill(input: {
    inviteCode: string;
    response: 'accept' | 'decline';
    participantId?: string;
}): Promise<{ billId: string; participantId: string; status: ParticipantStatus }> {
    return invoke('splitbill-respond', input);
}

export async function markParticipantPaid(input: {
    participantId: string;
    method: PaymentMethod;
    paymentReference?: string;
}): Promise<{ ok: boolean }> {
    return invoke('splitbill-mark-paid', input);
}

/**
 * Initiates a TrueLayer PIS payment for a participant. Opens the bank's
 * authorisation flow in a browser, returns once the user comes back. Polls
 * `truelayer-pis-status` once on return; the truelayer-pis-webhook also
 * advances the participant row asynchronously.
 */
export async function payParticipantViaBank(participantId: string): Promise<{
    paymentId: string;
    state: string;
}> {
    const { paymentId, hppUrl } = await invoke<{ paymentId: string; hppUrl: string }>(
        'truelayer-pis-create',
        { splitBillParticipantId: participantId },
    );

    const returnUrl = Linking.createURL('truelayer-pis-return');
    const result = await WebBrowser.openAuthSessionAsync(hppUrl, returnUrl);

    if (result.type === 'cancel' || result.type === 'dismiss') {
        throw new Error('Payment cancelled');
    }

    // Poll once to reconcile (webhook will also fire server-side)
    const status = await invoke<{ state: string }>('truelayer-pis-status', { paymentId });
    return { paymentId, state: status.state };
}

export function formatSplitAmount(amount: number, currency: string): string {
    return new Intl.NumberFormat('en-GB', {
        style: 'currency', currency: currency || 'GBP',
    }).format(amount);
}
