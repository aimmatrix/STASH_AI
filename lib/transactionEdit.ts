// lib/transactionEdit.ts
//
// Keeps the wallet balance correct when a transaction's AMOUNT is edited.
//
// The DB has only an AFTER INSERT trigger on `transactions` (it deducts the
// amount once, on creation) — there is NO AFTER UPDATE trigger. So editing an
// amount would otherwise leave the wallet balance reflecting the ORIGINAL
// amount. We fix that by adjusting the wallet by the DELTA (new − old), never
// the full new amount: editing a £5 expense to £15 takes a FURTHER £10, because
// the original £5 was already deducted on insert. (Safe-to-Spend self-corrects
// separately — it re-sums the transactions on each dashboard refresh.)
//
// Wallet rows update the manual wallet. Manual-card rows update their app-owned
// bank account balance via the same row-locked account RPC used on insert.

import { supabase } from './supabase';
import { getManualWalletBalance } from './wallet';

async function isManualAccount(accountId: string | null | undefined): Promise<boolean> {
    if (!accountId) return false;
    const { data, error } = await supabase
        .from('bank_accounts')
        .select('is_manual')
        .eq('id', accountId)
        .maybeSingle();
    if (error || !data) return false;
    return !!data.is_manual;
}

export function accountAdjustmentMinorForSignedDelta(signedDeltaMajor: number): number {
    if (!Number.isFinite(signedDeltaMajor) || signedDeltaMajor === 0) return 0;
    // apply_transaction_to_account subtracts the supplied minor-unit amount.
    // A positive signed delta is therefore sent as a negative minor amount to
    // reverse prior card spend.
    return Math.round(-signedDeltaMajor * 100);
}

async function applyManualAccountDelta(accountId: string, signedDeltaMajor: number): Promise<void> {
    const amountMinor = accountAdjustmentMinorForSignedDelta(signedDeltaMajor);
    if (amountMinor === 0) return;

    await supabase.rpc('apply_transaction_to_account', {
        p_account_id: accountId,
        p_amount_minor: amountMinor,
    });
}

/**
 * Signed wallet delta for an amount edit. Amounts are signed the same way as the
 * `transactions.amount` column (expense negative, income positive). A positive
 * result raises the wallet (smaller expense / refund); negative lowers it
 * (bigger expense). Returns 0 for unchanged or non-finite inputs.
 */
export function walletDeltaForAmountEdit(oldSignedAmount: number, newSignedAmount: number): number {
    if (!Number.isFinite(oldSignedAmount) || !Number.isFinite(newSignedAmount)) return 0;
    return newSignedAmount - oldSignedAmount;
}

/**
 * Apply an amount edit to the manual wallet balance by the delta (new − old).
 * No-op when unchanged. Best-effort: a failed write just leaves the prior
 * balance, which the dashboard's periodic wallet re-sync can reconcile.
 */
export async function applyWalletAmountEdit(opts: {
    userId: string;
    oldSignedAmount: number;
    newSignedAmount: number;
}): Promise<void> {
    const delta = walletDeltaForAmountEdit(opts.oldSignedAmount, opts.newSignedAmount);
    if (delta === 0) return;
    const current = await getManualWalletBalance(opts.userId);
    const next = current + delta;
    await supabase
        .from('profiles')
        .update({ manual_wallet_balance: next, wallet_balance: next })
        .eq('id', opts.userId);
}

/**
 * Signed wallet delta to REVERSE a transaction on delete — the opposite of its
 * effect on insert. An expense (negative amount) was deducted, so deleting it
 * adds the money back (positive delta); deleting income removes it. Returns 0
 * for non-finite input.
 */
export function walletDeltaForDelete(signedAmount: number): number {
    if (!Number.isFinite(signedAmount)) return 0;
    return -signedAmount;
}

/**
 * Edit a transaction's amount (and optionally merchant/category) from ANY
 * surface (verified or not). Fetches the row for the authoritative old amount +
 * account, updates it, then adjusts the wallet by the DELTA for wallet rows or
 * the bank-account balance by the same signed delta for manual-card rows.
 */
export async function editTransactionAmount(opts: {
    userId: string;
    id: string;
    newSignedAmount: number;
    merchant?: string;
    category?: string;
}): Promise<{ error?: unknown }> {
    const { data: row, error: fetchErr } = await supabase
        .from('transactions')
        .select('amount, bank_account_id')
        .eq('id', opts.id)
        .eq('user_id', opts.userId)
        .single();
    if (fetchErr || !row) return { error: fetchErr ?? new Error('Transaction not found') };

    const patch: Record<string, unknown> = { amount: opts.newSignedAmount };
    if (opts.merchant !== undefined) patch.merchant = opts.merchant;
    if (opts.category !== undefined) patch.category = opts.category;

    const { error: updateErr } = await supabase
        .from('transactions')
        .update(patch)
        .eq('id', opts.id)
        .eq('user_id', opts.userId);
    if (updateErr) return { error: updateErr };

    const bankAccountId = (row as { bank_account_id?: string | null }).bank_account_id;
    if (!bankAccountId) {
        await applyWalletAmountEdit({
            userId: opts.userId,
            oldSignedAmount: Number((row as { amount: number }).amount),
            newSignedAmount: opts.newSignedAmount,
        });
    } else if (await isManualAccount(bankAccountId)) {
        await applyManualAccountDelta(
            bankAccountId,
            walletDeltaForAmountEdit(Number((row as { amount: number }).amount), opts.newSignedAmount),
        );
    }
    return {};
}

/**
 * Delete a transaction and REVERSE its balance effect (wallet rows only — the
 * DB has no AFTER DELETE trigger). Account-linked rows keep their balance on the
 * bank account, so only manual-card rows get an app-side reversal.
 */
export async function deleteTransaction(opts: {
    userId: string;
    id: string;
}): Promise<{ error?: unknown }> {
    const { data: row, error: fetchErr } = await supabase
        .from('transactions')
        .select('amount, bank_account_id')
        .eq('id', opts.id)
        .eq('user_id', opts.userId)
        .single();
    if (fetchErr || !row) return { error: fetchErr ?? new Error('Transaction not found') };

    const { error: deleteErr } = await supabase
        .from('transactions')
        .delete()
        .eq('id', opts.id)
        .eq('user_id', opts.userId);
    if (deleteErr) return { error: deleteErr };

    const bankAccountId = (row as { bank_account_id?: string | null }).bank_account_id;
    if (!bankAccountId) {
        const delta = walletDeltaForDelete(Number((row as { amount: number }).amount));
        if (delta !== 0) {
            const current = await getManualWalletBalance(opts.userId);
            const next = current + delta;
            await supabase
                .from('profiles')
                .update({ manual_wallet_balance: next, wallet_balance: next })
                .eq('id', opts.userId);
        }
    } else if (await isManualAccount(bankAccountId)) {
        await applyManualAccountDelta(
            bankAccountId,
            walletDeltaForDelete(Number((row as { amount: number }).amount)),
        );
    }
    return {};
}
