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
// Wallet only: account-linked transactions (bank_account_id set) keep their
// balance on the bank account, which is authoritative from the bank — they are
// intentionally NOT adjusted here.

import { supabase } from './supabase';
import { getManualWalletBalance } from './wallet';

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
