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
//   - lib/wallet.ts: moveMoneyToPot / withdrawFromPot / returnPotFundsToWallet → 'Manual Stash'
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

/** True when the row represents a real outflow (negative amount, not a transfer). */
export function isCountableSpend(
    tx: { amount: number | string | null | undefined; category?: string | null },
): boolean {
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt >= 0) return false;
    return !isInternalTransfer(tx.category ?? null);
}

/**
 * True when the row represents real income (positive amount that isn't a
 * pot/goal return or a manual wallet adjustment). Symmetric with
 * isCountableSpend so monthly summaries can aggregate cross-account
 * income from `transactions` without double-counting internal moves.
 */
export function isCountableIncome(
    tx: { amount: number | string | null | undefined; category?: string | null },
): boolean {
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt <= 0) return false;
    if (isInternalTransfer(tx.category ?? null)) return false;
    if (tx.category === 'Adjustment') return false;
    return true;
}
