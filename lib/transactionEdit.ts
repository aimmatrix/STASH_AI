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

/**
 * Route a signed balance delta (major units) to the right account RPC.
 * BOTH RPCs reject non-positive minors server-side ('Amount must be greater
 * than zero'), so direction is expressed by RPC choice, never by sign:
 *  - positive delta (money back onto the card: expense deleted or reduced,
 *    income increased) → add_income_to_account (credits balance_minor)
 *  - negative delta (further spend: expense increased, income deleted)
 *    → apply_transaction_to_account (debits balance_minor)
 * Returns null for zero/non-finite deltas (nothing to apply).
 */
export function accountDeltaRpcForSignedDelta(signedDeltaMajor: number):
    { rpc: 'add_income_to_account' | 'apply_transaction_to_account'; amountMinor: number } | null {
    if (!Number.isFinite(signedDeltaMajor) || signedDeltaMajor === 0) return null;
    const amountMinor = Math.round(Math.abs(signedDeltaMajor) * 100);
    if (amountMinor === 0) return null;
    return signedDeltaMajor > 0
        ? { rpc: 'add_income_to_account', amountMinor }
        : { rpc: 'apply_transaction_to_account', amountMinor };
}

async function applyManualAccountDelta(accountId: string, signedDeltaMajor: number): Promise<{ error?: unknown }> {
    const route = accountDeltaRpcForSignedDelta(signedDeltaMajor);
    if (!route) return {};

    // A failure leaves the prior balance — and is surfaced to the caller, never
    // swallowed. Silently discarding this RPC error is exactly how the original
    // card-drift bug hid: the row edit reported success while the balance drifted.
    const { error } = await supabase.rpc(route.rpc, {
        p_account_id: accountId,
        p_amount_minor: route.amountMinor,
    });
    if (error && __DEV__) {
        console.warn(`[transactionEdit] ${route.rpc} failed — manual-card balance not adjusted:`, error.message);
    }
    return { error: error ?? undefined };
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
 * No-op when unchanged. Uses the atomic adjust_wallet_balance RPC (single locked
 * UPDATE) rather than a read-then-write, so a concurrent round-up sweep or a
 * second edit can't clobber this delta via a lost update. Best-effort: a failed
 * RPC surfaces its error to the caller but leaves the prior balance intact.
 */
export async function applyWalletAmountEdit(opts: {
    userId: string;
    oldSignedAmount: number;
    newSignedAmount: number;
}): Promise<{ error?: unknown }> {
    const delta = walletDeltaForAmountEdit(opts.oldSignedAmount, opts.newSignedAmount);
    if (delta === 0) return {};
    const { error } = await supabase.rpc('adjust_wallet_balance', {
        p_user_id: opts.userId,
        p_delta: delta,
    });
    return { error: error ?? undefined };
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
        .select('amount, bank_account_id, type')
        .eq('id', opts.id)
        .eq('user_id', opts.userId)
        .single();
    if (fetchErr || !row) return { error: fetchErr ?? new Error('Transaction not found') };

    const patch: Record<string, unknown> = { amount: opts.newSignedAmount };
    if (opts.merchant !== undefined) patch.merchant = opts.merchant;
    if (opts.category !== undefined) patch.category = opts.category;

    // Keep `type` consistent with the amount's sign. Consumers (spend analytics,
    // budgets, safe-to-spend) categorise off `type`, so editing an expense to a
    // positive amount (or vice-versa) while leaving type stale misclassifies the
    // row. Only realign income/expense rows — never touch transfers.
    const existingType = (row as { type?: string | null }).type;
    if ((existingType === 'income' || existingType === 'expense')
        && Number.isFinite(opts.newSignedAmount) && opts.newSignedAmount !== 0) {
        const signedType = opts.newSignedAmount > 0 ? 'income' : 'expense';
        if (signedType !== existingType) patch.type = signedType;
    }

    const { error: updateErr } = await supabase
        .from('transactions')
        .update(patch)
        .eq('id', opts.id)
        .eq('user_id', opts.userId);
    if (updateErr) return { error: updateErr };

    const bankAccountId = (row as { bank_account_id?: string | null }).bank_account_id;
    if (!bankAccountId) {
        const { error: walletErr } = await applyWalletAmountEdit({
            userId: opts.userId,
            oldSignedAmount: Number((row as { amount: number }).amount),
            newSignedAmount: opts.newSignedAmount,
        });
        if (walletErr) return { error: walletErr };
    } else if (await isManualAccount(bankAccountId)) {
        const { error: acctErr } = await applyManualAccountDelta(
            bankAccountId,
            walletDeltaForAmountEdit(Number((row as { amount: number }).amount), opts.newSignedAmount),
        );
        if (acctErr) return { error: acctErr };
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
            // Atomic delta — same race protection as the amount-edit path. Surface
            // the error rather than swallowing it: the row is already deleted, so a
            // silent failure here would leave the wallet permanently drifted.
            const { error: walletErr } = await supabase.rpc('adjust_wallet_balance', {
                p_user_id: opts.userId,
                p_delta: delta,
            });
            if (walletErr) return { error: walletErr };
        }
    } else if (await isManualAccount(bankAccountId)) {
        const { error: acctErr } = await applyManualAccountDelta(
            bankAccountId,
            walletDeltaForDelete(Number((row as { amount: number }).amount)),
        );
        if (acctErr) return { error: acctErr };
    }
    return {};
}
