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
import { dayKeyFromNumber, localDayNumber } from '../utils/calendarDays';
import { errorCode, isUuid, logDelayBucket, safeEmit, type LogDelay } from './analyticsPolicy';
import { emitDashboardInvalidate } from './offlineEvents';
import { supabase } from './supabase';

// ─── Analytics: expense_record_changed (schema 2) ───────────────────────────
//
// One event per edit/delete call, just before it returns, computed from the row
// the call already read: which fields changed, how the amount moved (a band,
// never the amount) and how old the row is (a log_delay bucket, never the date).

/** Where an edit or delete was asked for; `journeyId` = the journey an Undo reverses. */
export interface RecordChangeAnalytics {
    surface: 'activity_sheet' | 'toast_undo' | 'voice_undo' | 'atlas_card';
    journeyId?: string;
}

type AmountChange = 'same' | 'down_small' | 'down_large' | 'up_small' | 'up_large' | 'decimal_slip';
type ReadRow = { amount?: unknown; type?: unknown; source?: unknown; created_at?: unknown } | null;
type TrackFn = (event: string, properties?: Record<string, unknown>) => void;

function recordSource(source: unknown): 'manual' | 'statement_scan' | 'statement_import' | 'other' | 'unknown' {
    if (source === 'manual' || source === 'statement_scan' || source === 'statement_import') return source;
    return source === null || source === undefined ? 'unknown' : 'other';
}

function recordDirection(type: unknown): 'expense' | 'income' | 'transfer' | 'unknown' {
    return type === 'expense' || type === 'income' || type === 'transfer' ? type : 'unknown';
}

/** The row's direction: its `type` when read (an edit), else its stored sign (a delete: expenses are negative). */
function directionOf(row: ReadRow): 'expense' | 'income' | 'transfer' | 'unknown' {
    if (!row) return 'unknown';
    if (row.type !== undefined) return recordDirection(row.type);
    const signed = Number(row.amount);
    return signed < 0 ? 'expense' : signed > 0 ? 'income' : 'unknown';
}

/** How the size moved: |new| ÷ |old|, with a ×10/×100/÷10/÷100 typo (±5%) called out. */
function amountChange(oldSigned: unknown, newSigned: unknown): AmountChange | undefined {
    const before = Math.abs(Number(oldSigned));
    const after = Math.abs(Number(newSigned));
    if (!Number.isFinite(before) || !Number.isFinite(after)) return undefined;
    if (after === before) return 'same';
    if (before === 0) return 'up_large';
    const ratio = after / before;
    if ([10, 100, 0.1, 0.01].some((slip) => Math.abs(ratio - slip) <= slip * 0.05)) return 'decimal_slip';
    if (ratio < 0.5) return 'down_large';
    if (ratio < 1) return 'down_small';
    if (ratio <= 2) return 'up_small';
    return 'up_large';
}

/** The row's local day against today, as a bucket. */
function recordAge(createdAt: unknown): LogDelay {
    if (typeof createdAt !== 'string') return 'unknown';
    const day = localDayNumber(new Date(createdAt));
    if (!Number.isFinite(day)) return 'unknown';
    return logDelayBucket(dayKeyFromNumber(day));
}

function noteRecordChanged(
    action: 'edit' | 'delete',
    analytics: RecordChangeAnalytics | undefined,
    row: ReadRow,
    result: { error?: unknown },
    edit?: { fields: string[]; amountChange?: AmountChange },
): void {
    safeEmit(() => {
        const failed = result.error !== undefined && result.error !== null;
        const props: Record<string, unknown> = {
            action,
            surface: analytics?.surface ?? 'unknown',
            outcome: failed ? 'failed' : 'saved',
            record_source: recordSource(row?.source),
            direction: directionOf(row),
            ...(edit && edit.fields.length > 0 ? { fields: edit.fields } : {}),
            ...(edit?.amountChange ? { amount_change: edit.amountChange } : {}),
            // Only when the call read the row's date (an edit; a delete does not).
            ...(row && row.created_at !== undefined ? { record_age: recordAge(row.created_at) } : {}),
            ...(isUuid(analytics?.journeyId) ? { journey_id: analytics.journeyId } : {}),
            ...(failed ? { error_code: errorCode(result.error).error_code } : {}),
        };
        // lib/analytics is required, not imported: it loads posthog-react-native
        // (a native module) at module load, which this module's suites run without.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        safeEmit(() => (require('./analytics') as { track: TrackFn }).track('expense_record_changed', props));
    });
}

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

const LINKED_ACCOUNT_MOVE = 'A bank-synced transaction cannot be moved to another wallet';

/** One signed balance move (major units) on the manual Wallet (accountId null) or a manual card. */
export interface BalanceStep {
    accountId: string | null;
    delta: number;
    currency: string | null;
}

type BalanceSide = { accountId: string | null; isManual: boolean; currency: string | null };

/**
 * The balance moves an edit needs. Same wallet: one step by the delta
 * (new − old). Moved: the old side gets the ORIGINAL amount back and the new
 * side takes the NEW amount — moving a £5 expense from Wallet to a card is
 * Wallet +£5, card −£5. A linked (bank-synced) side never moves: its balance
 * comes from the bank. Zero moves are dropped.
 */
export function balanceStepsForEdit(opts: {
    oldSignedAmount: number;
    newSignedAmount: number;
    oldSide: BalanceSide;
    newSide: BalanceSide;
}): BalanceStep[] {
    const { oldSignedAmount, newSignedAmount, oldSide, newSide } = opts;
    const movesBalance = (side: BalanceSide) => side.accountId === null || side.isManual;
    const steps: BalanceStep[] = [];
    if (oldSide.accountId === newSide.accountId) {
        if (movesBalance(oldSide)) {
            steps.push({ accountId: oldSide.accountId, delta: walletDeltaForAmountEdit(oldSignedAmount, newSignedAmount), currency: oldSide.currency });
        }
    } else {
        if (movesBalance(oldSide)) {
            steps.push({ accountId: oldSide.accountId, delta: walletDeltaForDelete(oldSignedAmount), currency: oldSide.currency });
        }
        if (movesBalance(newSide) && Number.isFinite(newSignedAmount)) {
            steps.push({ accountId: newSide.accountId, delta: newSignedAmount, currency: newSide.currency });
        }
    }
    return steps.filter((step) => Number.isFinite(step.delta) && step.delta !== 0);
}

async function applyBalanceStep(userId: string, step: BalanceStep): Promise<{ error?: unknown }> {
    if (step.delta === 0) return {};
    if (step.accountId === null) {
        const { error } = await supabase.rpc('adjust_wallet_balance', { p_user_id: userId, p_delta: step.delta });
        return { error: error ?? undefined };
    }
    return applyManualAccountDelta(step.accountId, step.delta, step.currency);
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
    /**
     * Move the row to another wallet: null = the manual Wallet, a string = a
     * manual (app-owned) card. Undefined leaves it where it is. The old side
     * gets the original amount back and the new side takes the new amount.
     */
    bankAccountId?: string | null;
    /** Analytics only: where the edit came from (`expense_record_changed`). */
    analytics?: RecordChangeAnalytics;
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
    if (fetchErr || !row) {
        const notRead = { error: fetchErr ?? new Error('Transaction not found') };
        noteRecordChanged('edit', opts.analytics, null, notRead);
        return notRead;
    }

    const patch: Record<string, unknown> = { amount: opts.newSignedAmount };
    if (opts.merchant !== undefined) patch.merchant = opts.merchant;
    if (opts.category !== undefined) patch.category = opts.category;
    if (opts.createdAt !== undefined) patch.created_at = opts.createdAt;
    if (opts.excludeFromBudget !== undefined) patch.exclude_from_budget = opts.excludeFromBudget;

    const oldAccountId = row.bank_account_id ?? null;
    const moving = opts.bankAccountId !== undefined && (opts.bankAccountId ?? null) !== oldAccountId;
    const newAccountId = moving ? (opts.bankAccountId ?? null) : oldAccountId;
    if (moving) patch.bank_account_id = newAccountId;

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

    // Analytics: what this edit changes (names only, never the values).
    const editedFields: string[] = [];
    if (Number(opts.newSignedAmount) !== Number(row.amount)) editedFields.push('amount');
    if (opts.merchant !== undefined && opts.merchant !== row.merchant) editedFields.push('name');
    if (opts.category !== undefined && opts.category !== row.category) editedFields.push('category');
    if (opts.createdAt !== undefined) editedFields.push('date');
    if (opts.excludeFromBudget !== undefined && opts.excludeFromBudget !== (row.exclude_from_budget === true)) {
        editedFields.push('budget_exclusion');
    }
    if (patch.type !== undefined) editedFields.push('direction');
    if (moving) editedFields.push('account');
    const edited = { fields: editedFields, amountChange: amountChange(row.amount, opts.newSignedAmount) };
    const finish = (result: { error?: unknown }): { error?: unknown } => {
        noteRecordChanged('edit', opts.analytics, row, result, edited);
        return result;
    };

    const oldAccount = await readBalanceAccount(oldAccountId);
    const newAccount = moving ? await readBalanceAccount(newAccountId) : oldAccount;
    if (oldAccount === null || newAccount === null) return finish({ error: new Error(ACCOUNT_UNREADABLE) });
    if (moving && ((oldAccountId && !oldAccount.isManual) || (newAccountId && !newAccount.isManual))) {
        return finish({ error: new Error(LINKED_ACCOUNT_MOVE) });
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
    // A refused update changed nothing: it is one statement and no balance step has run, so there is no row to put back.
    // That includes the pilot's PT402 / access_required (DECISIONS D26): while the free Pro has ended, an expense that
    // took a free weekly slot cannot be edited into income, a transfer, an import or a non-negative amount (the `type`
    // realignment above is what a sign flip sends). The error goes back untouched so the edit screen can say why in one
    // plain line (lib/access/accessAllowance allowanceEditRefused) instead of "something went wrong".
    if (updateErr) return finish({ error: updateErr });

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
        if (patch.bank_account_id !== undefined) undo.bank_account_id = oldAccountId;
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
        return finish({});
    }

    const steps = balanceStepsForEdit({
        oldSignedAmount,
        newSignedAmount: opts.newSignedAmount,
        oldSide: { accountId: oldAccountId, ...oldAccount },
        newSide: { accountId: newAccountId, ...newAccount },
    });
    // Apply in order; on a failure undo the steps that landed, then the row,
    // so the row and every balance agree again and a retry starts clean.
    const applied: BalanceStep[] = [];
    for (const step of steps) {
        const { error: stepErr } = await applyBalanceStep(opts.userId, step);
        if (stepErr) {
            for (const done of applied.reverse()) {
                await applyBalanceStep(opts.userId, { ...done, delta: -done.delta });
            }
            await rollbackRow();
            return finish({ error: stepErr });
        }
        applied.push(step);
    }
    emitDashboardInvalidate('transaction-edit');
    return finish({});
}

/**
 * Delete a transaction and REVERSE its balance effect (wallet rows only — the
 * DB has no AFTER DELETE trigger). Account-linked rows keep their balance on the
 * bank account, so only manual-card rows get an app-side reversal.
 */
export async function deleteTransaction(opts: {
    userId: string;
    id: string;
    /** Analytics only: where the delete came from (`expense_record_changed`). */
    analytics?: RecordChangeAnalytics;
}): Promise<{ error?: unknown }> {
    const { data: row, error: fetchErr } = await supabase
        .from('transactions')
        .select('amount, bank_account_id, source')
        .eq('id', opts.id)
        .eq('user_id', opts.userId)
        .single();
    if (fetchErr || !row) {
        const notRead = { error: fetchErr ?? new Error('Transaction not found') };
        noteRecordChanged('delete', opts.analytics, null, notRead);
        return notRead;
    }
    // Analytics: only the columns the delete reads for itself (direction from
    // the amount's sign, no row age), never an extra column for analytics.
    const finish = (result: { error?: unknown }): { error?: unknown } => {
        noteRecordChanged('delete', opts.analytics, { amount: (row as ReadRow)?.amount, source: (row as ReadRow)?.source }, result);
        return result;
    };

    const bankAccountId = (row as { bank_account_id?: string | null }).bank_account_id;
    const account = await readBalanceAccount(bankAccountId);
    // Before anything moves: an unreadable account would skip an owed reversal.
    if (account === null) return finish({ error: new Error(ACCOUNT_UNREADABLE) });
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
            if (walletErr) return finish({ error: walletErr });
        }
    } else if (isManual) {
        // Same zero-guard as the wallet path above: a statement-import row has
        // reverseDelta 0, and there is no balance op to make for it.
        if (reverseDelta !== 0) {
            const { error: acctErr } = await applyManualAccountDelta(bankAccountId, reverseDelta, account.currency);
            if (acctErr) return finish({ error: acctErr });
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
        return finish({ error: deleteErr });
    }
    emitDashboardInvalidate('transaction-delete');
    // The spend is gone, so the catch-up credit it earned goes with it (the credit's id is the transaction id).
    // Flag off, no such credit, or any failure: nothing to do, and never a failed delete.
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        void (require('./catchUp') as typeof import('./catchUp')).undoExpenseSavedCheckIn(opts.userId, opts.id).catch(() => {});
    } catch {
        // best effort
    }
    return finish({});
}
