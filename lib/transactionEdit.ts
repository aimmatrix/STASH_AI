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

import { toAccountMinor } from '../constants/Currencies';
import { emitDashboardInvalidate } from './offlineEvents';
import { supabase } from './supabase';

/**
 * Rows imported from a bank statement are HISTORY, not new money movement: the
 * DB balance/points triggers skip them on insert and no wallet helper ever
 * credited them. So editing or deleting one must not move a balance either —
 * otherwise correcting a merchant name on an imported row silently drifts the
 * wallet by the full amount.
 */
function isStatementImport(source: unknown): boolean {
    return source === 'statement_import';
}

/**
 * Whether the row's account is app-owned (manual), and the account's own
 * currency — the scale its balance_minor is held in (OMR is x1000, not x100).
 * `currency` is null for a wallet row or when the account has none.
 *
 * null when the account couldn't be read. Callers must stop then: treating an
 * unreadable manual card as linked skips a balance step that is owed, and a
 * retry would see a delta of 0 and report success.
 */
async function readBalanceAccount(
    accountId: string | null | undefined,
): Promise<{ isManual: boolean; currency: string | null } | null> {
    if (!accountId) return { isManual: false, currency: null };
    const { data, error } = await supabase
        .from('bank_accounts')
        .select('is_manual, currency')
        .eq('id', accountId)
        .maybeSingle();
    if (error) return null;
    return { isManual: !!data?.is_manual, currency: data?.currency ?? null };
}

const ACCOUNT_UNREADABLE = 'Could not read the account for this transaction';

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
export function accountDeltaRpcForSignedDelta(signedDeltaMajor: number, accountCurrency?: string | null):
    { rpc: 'add_income_to_account' | 'apply_transaction_to_account'; amountMinor: number } | null {
    if (!Number.isFinite(signedDeltaMajor) || signedDeltaMajor === 0) return null;
    const amountMinor = toAccountMinor(Math.abs(signedDeltaMajor), accountCurrency);
    if (amountMinor === 0) return null;
    return signedDeltaMajor > 0
        ? { rpc: 'add_income_to_account', amountMinor }
        : { rpc: 'apply_transaction_to_account', amountMinor };
}

async function applyManualAccountDelta(
    accountId: string,
    signedDeltaMajor: number,
    accountCurrency?: string | null,
): Promise<{ error?: unknown }> {
    const route = accountDeltaRpcForSignedDelta(signedDeltaMajor, accountCurrency);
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
 * Resolve the signed amount for an edit made through a MAGNITUDE-ONLY field.
 * The review queue seeds its amount input from Math.abs(amount), so the UI
 * cannot express direction — it has to come from the row itself: `type` when
 * set, otherwise the sign of the current amount.
 *
 * Getting this wrong is expensive. Forcing the result negative (the old review-
 * queue behaviour) turned a +£2,000 salary into a −£2,000 expense AND moved the
 * wallet by (new − old) = −£4,000.
 *
 * A non-positive or non-finite magnitude returns the current amount unchanged,
 * so a blank or garbage field is a no-op rather than a sign flip.
 */
export function signedAmountForMagnitudeEdit(opts: {
    parsedMagnitude: number;
    currentSignedAmount: number;
    type?: string | null;
}): number {
    const { parsedMagnitude, currentSignedAmount, type } = opts;
    if (!Number.isFinite(parsedMagnitude) || parsedMagnitude <= 0) return currentSignedAmount;
    const isIncome = type === 'income'
        || (type !== 'expense' && currentSignedAmount > 0);
    const magnitude = Math.abs(parsedMagnitude);
    return isIncome ? magnitude : -magnitude;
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
 * Re-date a transaction to a new local day while keeping its original
 * time-of-day, so intra-day feed ordering survives the edit. Card payments
 * often clear a day or two after the tap — the user is correcting the row to
 * the day they actually paid. Falls back to local noon when the original
 * timestamp is unparseable (noon can't shift a day when serialized to UTC).
 */
export function mergeEditedDate(originalIso: string | null | undefined, newLocalDay: Date): string {
    const original = originalIso ? new Date(originalIso) : null;
    if (original && !Number.isNaN(original.getTime())) {
        const merged = new Date(original);
        merged.setFullYear(newLocalDay.getFullYear(), newLocalDay.getMonth(), newLocalDay.getDate());
        return merged.toISOString();
    }
    return new Date(
        newLocalDay.getFullYear(), newLocalDay.getMonth(), newLocalDay.getDate(), 12,
    ).toISOString();
}

/**
 * Edit a transaction's amount (and optionally merchant/category/date) from ANY
 * surface (verified or not). Fetches the row for the authoritative old amount +
 * account, updates it, then adjusts the wallet by the DELTA for wallet rows or
 * the bank-account balance by the same signed delta for manual-card rows.
 *
 * A date edit touches only `created_at` (the financial event date) — never
 * `recorded_at`, which orders the activity feed, and never the balance, which
 * is date-independent.
 */
const MISSING_COLUMN_CODES = new Set(['42703', 'PGRST204']);

/** True when the DB predates the exclude_from_budget migration (20260824210000). */
function isMissingExcludeColumn(error: { code?: string; message?: string } | null | undefined): boolean {
    if (!error) return false;
    return MISSING_COLUMN_CODES.has(error.code ?? '')
        && /exclude_from_budget/i.test(error.message ?? '');
}

export async function editTransactionAmount(opts: {
    userId: string;
    id: string;
    newSignedAmount: number;
    merchant?: string;
    category?: string;
    /** Full ISO timestamp for the corrected event date (see mergeEditedDate). */
    createdAt?: string;
    /** Keep the row visible but out of budgets (lib/transactionFilters). */
    excludeFromBudget?: boolean;
}): Promise<{ error?: unknown }> {
    // Everything the edit can change is read up front so a failed balance step
    // can put ALL of it back (see rollbackRow).
    const baseColumns = 'amount, bank_account_id, type, source, created_at, merchant, category';
    const readRow = (columns: string) => supabase
        .from('transactions')
        .select(columns)
        .eq('id', opts.id)
        .eq('user_id', opts.userId)
        .single();
    let { data: fetched, error: fetchErr } = await readRow(
        opts.excludeFromBudget !== undefined ? `${baseColumns}, exclude_from_budget` : baseColumns,
    );
    // Pre-migration DB: read without the flag; the update below degrades the same way.
    if (fetchErr && opts.excludeFromBudget !== undefined && isMissingExcludeColumn(fetchErr)) {
        ({ data: fetched, error: fetchErr } = await readRow(baseColumns));
    }
    // The column list is built at runtime, so supabase-js can't infer the row.
    const row = fetched as unknown as {
        amount: number;
        bank_account_id?: string | null;
        type?: string | null;
        source?: string | null;
        created_at?: string | null;
        merchant?: string | null;
        category?: string | null;
        exclude_from_budget?: boolean | null;
    } | null;
    if (fetchErr || !row) return { error: fetchErr ?? new Error('Transaction not found') };

    const patch: Record<string, unknown> = { amount: opts.newSignedAmount };
    if (opts.merchant !== undefined) patch.merchant = opts.merchant;
    if (opts.category !== undefined) patch.category = opts.category;
    if (opts.createdAt !== undefined) patch.created_at = opts.createdAt;
    if (opts.excludeFromBudget !== undefined) patch.exclude_from_budget = opts.excludeFromBudget;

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

    let { error: updateErr } = await supabase
        .from('transactions')
        .update(patch)
        .eq('id', opts.id)
        .eq('user_id', opts.userId);
    // Pre-migration DB: retry without the flag so the rest of the edit still
    // lands (same degrade pattern as goals.kind — lib/goalEvents).
    if (updateErr && patch.exclude_from_budget !== undefined && isMissingExcludeColumn(updateErr)) {
        delete patch.exclude_from_budget;
        ({ error: updateErr } = await supabase
            .from('transactions')
            .update(patch)
            .eq('id', opts.id)
            .eq('user_id', opts.userId));
    }
    if (updateErr) return { error: updateErr };

    const bankAccountId = (row as { bank_account_id?: string | null }).bank_account_id;
    const oldSignedAmount = Number((row as { amount: number }).amount);

    // If the balance move fails, restore the row to the original so a retry
    // re-derives the FULL delta. Without this, the row already holds the new
    // amount, so a retry computes walletDelta(new, new) = 0, does no balance op,
    // and falsely reports success while the balance stays drifted. Merchant,
    // category and the budget flag go back too: a new category (a transfer)
    // or the flag would otherwise change counted spend on a failed edit.
    const original = row;
    const rollbackRow = async (): Promise<void> => {
        const undo: Record<string, unknown> = { amount: oldSignedAmount };
        if (patch.type !== undefined) undo.type = existingType;
        if (patch.created_at !== undefined) undo.created_at = original.created_at;
        if (patch.merchant !== undefined) undo.merchant = original.merchant;
        if (patch.category !== undefined) undo.category = original.category;
        if (patch.exclude_from_budget !== undefined && original.exclude_from_budget !== undefined) {
            undo.exclude_from_budget = original.exclude_from_budget;
        }
        const { error: undoErr } = await supabase
            .from('transactions')
            .update(undo)
            .eq('id', opts.id)
            .eq('user_id', opts.userId);
        // The row kept the edit while its balance didn't move. The caller still
        // reports the failure; at least let the dashboard show the row as it is.
        if (undoErr) emitDashboardInvalidate('transaction-edit-rollback-failed');
    };

    // Statement-import rows never moved a balance, so an edit must not either.
    // The row update above still lands — only the balance step is skipped.
    if (isStatementImport((row as { source?: string | null }).source)) {
        // The home ring and balance move from this; realtime alone is not guaranteed.
        emitDashboardInvalidate('transaction-edit');
        return {};
    }

    if (!bankAccountId) {
        const { error: walletErr } = await applyWalletAmountEdit({
            userId: opts.userId,
            oldSignedAmount,
            newSignedAmount: opts.newSignedAmount,
        });
        if (walletErr) {
            await rollbackRow();
            return { error: walletErr };
        }
    } else {
        const account = await readBalanceAccount(bankAccountId);
        if (account === null) {
            await rollbackRow();
            return { error: new Error(ACCOUNT_UNREADABLE) };
        }
        if (account.isManual) {
            const { error: acctErr } = await applyManualAccountDelta(
                bankAccountId,
                walletDeltaForAmountEdit(oldSignedAmount, opts.newSignedAmount),
                account.currency,
            );
            if (acctErr) {
                await rollbackRow();
                return { error: acctErr };
            }
        }
    }
    emitDashboardInvalidate('transaction-edit');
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
        .select('amount, bank_account_id, source')
        .eq('id', opts.id)
        .eq('user_id', opts.userId)
        .single();
    if (fetchErr || !row) return { error: fetchErr ?? new Error('Transaction not found') };

    const bankAccountId = (row as { bank_account_id?: string | null }).bank_account_id;
    const account = await readBalanceAccount(bankAccountId);
    // Before anything moves: an unreadable account would skip an owed reversal.
    if (account === null) return { error: new Error(ACCOUNT_UNREADABLE) };
    const isManual = account.isManual;
    // Nothing to reverse for statement-import history: no balance was applied on
    // insert, so a reversal here would CREATE drift rather than undo it.
    const skipBalance = isStatementImport((row as { source?: string | null }).source);
    const reverseDelta = skipBalance
        ? 0
        : walletDeltaForDelete(Number((row as { amount: number }).amount));

    // Reverse the balance BEFORE deleting the row. If the reversal fails the row
    // is left intact, so a retry is idempotent (re-fetches the same row and
    // re-attempts the same reversal). The old order deleted first, then stranded
    // the balance and dead-ended every retry with "Transaction not found".
    if (!bankAccountId) {
        if (reverseDelta !== 0) {
            const { error: walletErr } = await supabase.rpc('adjust_wallet_balance', {
                p_user_id: opts.userId,
                p_delta: reverseDelta,
            });
            if (walletErr) return { error: walletErr };
        }
    } else if (isManual) {
        // Same zero-guard as the wallet path above: a statement-import row has
        // reverseDelta 0, and there is no balance op to make for it.
        if (reverseDelta !== 0) {
            const { error: acctErr } = await applyManualAccountDelta(bankAccountId, reverseDelta, account.currency);
            if (acctErr) return { error: acctErr };
        }
    }

    // Now delete the row. If the delete fails, COMPENSATE by re-applying the
    // balance we just reversed — otherwise the row would survive with an already-
    // reversed balance and a retry would reverse it a second time (double credit).
    const { error: deleteErr } = await supabase
        .from('transactions')
        .delete()
        .eq('id', opts.id)
        .eq('user_id', opts.userId);
    if (deleteErr) {
        if (!bankAccountId) {
            if (reverseDelta !== 0) {
                await supabase.rpc('adjust_wallet_balance', {
                    p_user_id: opts.userId,
                    p_delta: -reverseDelta,
                });
            }
        } else if (isManual) {
            if (reverseDelta !== 0) {
                await applyManualAccountDelta(bankAccountId, -reverseDelta, account.currency);
            }
        }
        return { error: deleteErr };
    }
    emitDashboardInvalidate('transaction-delete');
    return {};
}
