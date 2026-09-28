// lib/transactionFilters.ts
//
// Internal-transfer categories — these `transactions` rows are written for
// audit only when the user moves money to/from a pot or goal. They MUST be
// excluded from "spend" totals (safe-to-spend, cycle spend, monthly spend,
// Solon reactive scans) because the destination (`pots.amount_locked` /
// `goals.current_amount`) is already subtracted from safe-to-spend by every
// dashboard / chat / Atlas / Solon context builder. Counting them as spend
// double-deducts the move, which is what the user calls "money moved twice".
//
// Writers that produce these rows:
//   - lib/wallet.ts: moveMoneyToPot / withdrawFromPot (also used when a pot is deleted) → 'Manual Stash'
//   - hooks/useGoals.ts::addSavings → 'Goal'
//   - hooks/useGoalWithdrawals.ts (all variants) → 'Goal'
//   - app/(tabs)/goals/[id].tsx shared-goal contribution → 'Goal'

export const INTERNAL_TRANSFER_CATEGORIES: ReadonlySet<string> = new Set([
    'Manual Stash',
    'Goal',
]);

export function isInternalTransfer(category: string | null | undefined): boolean {
    if (!category) return false;
    return INTERNAL_TRANSFER_CATEGORIES.has(category);
}

type TransferAwareTransaction = {
    amount: number | string | null | undefined;
    category?: string | null;
    bank_account_id?: string | null;
    merchant?: string | null;
    description?: string | null;
    /**
     * User chose "keep visible, but out of my budgets". Undefined (row fetched
     * without the column, or pre-migration DB) means counted — exactly today's
     * behaviour. Callers that narrow rows into object literals must pass this
     * through or the flag is silently dropped.
     */
    exclude_from_budget?: boolean | null;
};

/**
 * A payment between linked accounts and a credit card settles previously
 * counted card purchases; it is not fresh spending or income.
 */
export function isLinkedCreditCardRepayment(tx: TransferAwareTransaction): boolean {
    if (!tx.bank_account_id) return false;
    const text = `${tx.category ?? ''} ${tx.merchant ?? ''} ${tx.description ?? ''}`;
    return /\bcredit[\s-]*card\s+(payment|repayment)\b|\bcard\s+repayment\b|\bpayment\s+to\s+(my\s+)?credit[\s-]*card\b/i.test(text);
}

/** True when the row represents a real outflow (negative amount, not a transfer).
 *
 * 'Adjustment' rows are manual balance reconciliations (the balance check-in), not
 * real spending — the new wallet balance is already stored on the profile, so
 * the row exists only to explain the shift in history. Counting a downward
 * adjustment as spend inflates cycle/monthly spend and zeroes safe-to-spend.
 * Excluded here to stay symmetric with isCountableIncome, which already skips
 * 'Adjustment'. */
export function isCountableSpend(
    tx: TransferAwareTransaction,
): boolean {
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt >= 0) return false;
    if (tx.exclude_from_budget === true) return false;
    if (tx.category === 'Adjustment') return false;
    return !isInternalTransfer(tx.category ?? null) && !isLinkedCreditCardRepayment(tx);
}

/**
 * True when the row represents real income (positive amount that isn't a
 * pot/goal return or a manual wallet adjustment). Symmetric with
 * isCountableSpend so monthly summaries can aggregate cross-account
 * income from `transactions` without double-counting internal moves.
 */
export function isCountableIncome(
    tx: TransferAwareTransaction,
): boolean {
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt <= 0) return false;
    if (tx.exclude_from_budget === true) return false;
    if (isInternalTransfer(tx.category ?? null)) return false;
    if (isLinkedCreditCardRepayment(tx)) return false;
    if (tx.category === 'Adjustment') return false;
    return true;
}

/**
 * True when a row is a LINKED-account (open-banking) transaction denominated in
 * a currency other than the user's home currency. Such a row cannot be summed
 * into a home-currency total without an FX conversion we don't carry on the row
 * (a €50 charge is NOT £50), so every home-currency spend/income aggregate must
 * exclude it — the account's own screen shows its figure in its own currency.
 *
 * Only bank_account_id rows are ever excluded: manual entries are single-
 * currency by construction and their currency_code column merely inherits a
 * default, so it is not a trustworthy signal. Returns false when homeCurrency is
 * falsy (unknown home currency → exclude nothing; legacy-safe, and keeps the
 * dashboard hero and its spend tiles in agreement with the Atlas/Solon
 * context builders that pass the same raw profile currency).
 */
export function isForeignLinkedTxn(
    tx: { currency_code?: string | null; bank_account_id?: string | null },
    homeCurrency?: string | null,
): boolean {
    if (!homeCurrency) return false;
    if (!tx.bank_account_id) return false;
    if (!tx.currency_code) return false;
    return tx.currency_code.toUpperCase() !== homeCurrency.toUpperCase();
}
