export interface SharedContributionLike {
    amount: number;
    withdrawn_amount?: number | null;
    contributor_id: string;
}

export function sharedWithdrawAvailable(
    rows: SharedContributionLike[],
    contributorId: string,
): number {
    return rows
        .filter(row => row.contributor_id === contributorId)
        .reduce((sum, row) => {
            const amount = Number(row.amount) || 0;
            const withdrawn = Number(row.withdrawn_amount ?? 0) || 0;
            return sum + Math.max(0, amount - withdrawn);
        }, 0);
}

export function contributionAmountLabel(amount: number, formattedAbsAmount: string): string {
    return amount < 0
        ? `−${formattedAbsAmount} withdrawn`
        : `+${formattedAbsAmount} deposited`;
}

/**
 * Computes the wallet credit for a shared-goal withdrawal/undo refund,
 * denominated in the VIEWER'S profile currency.
 *
 * `withdraw_shared_goal_contribution` (see
 * supabase/migrations/20260518000002_shared_goal_withdraw.sql) returns two
 * amounts:
 *  - `withdrawn` — in the GOAL's currency (goals.currency_code).
 *  - `refunded_source_amount` — in the CONTRIBUTION's original source
 *     currency (whatever the contributor typed at deposit time).
 *
 * Neither of those is necessarily the viewer's profile currency, so crediting
 * the wallet with either raw value can credit the wrong magnitude for
 * cross-currency contributions. The correct wallet credit is the
 * goal-currency amount (`withdrawnGoalAmount`) converted goal → profile
 * currency.
 *
 * `convert` is injected so this stays a pure, synchronously-testable helper —
 * callers pass a small closure around lib/exchangeRates.convertAmount (or an
 * already-resolved rate) at the call site.
 */
export function computeSharedRefundCredit(
    withdrawnGoalAmount: number,
    goalCurrency: string,
    profileCurrency: string,
    rateGoalToProfile: number | null,
): number {
    if (!Number.isFinite(withdrawnGoalAmount)) return 0;
    if (goalCurrency === profileCurrency) return withdrawnGoalAmount;
    if (rateGoalToProfile == null || !Number.isFinite(rateGoalToProfile)) {
        // No rate available (offline / lookup failure) — fall back to the
        // unconverted goal-currency amount rather than blocking the credit.
        return withdrawnGoalAmount;
    }
    return withdrawnGoalAmount * rateGoalToProfile;
}
