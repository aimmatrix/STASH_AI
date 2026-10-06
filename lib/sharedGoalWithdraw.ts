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

/**
 * One member withdrawal on a shared goal, as returned by
 * `get_shared_goal_withdrawals`. `amount` is positive and in the goal's currency.
 */
export interface SharedGoalWithdrawal {
    id: string;
    withdrawer_id: string;
    display_name: string;
    is_creator: boolean;
    amount: number;
    created_at: string;
}

/**
 * Normalises the RPC payload. Anything malformed (null, an error object, a row
 * without an id/time, a zero or non-numeric amount) is dropped rather than shown,
 * so a bad row can never put "withdrew NaN" in front of the group.
 */
export function parseSharedGoalWithdrawals(raw: unknown): SharedGoalWithdrawal[] {
    if (!Array.isArray(raw)) return [];
    const out: SharedGoalWithdrawal[] = [];
    for (const row of raw) {
        if (!row || typeof row !== 'object') continue;
        const r = row as Record<string, unknown>;
        const amount = Math.abs(Number(r.amount));
        if (typeof r.id !== 'string' || typeof r.withdrawer_id !== 'string') continue;
        if (typeof r.created_at !== 'string' || Number.isNaN(Date.parse(r.created_at))) continue;
        if (!Number.isFinite(amount) || amount <= 0) continue;
        out.push({
            id: r.id,
            withdrawer_id: r.withdrawer_id,
            display_name: typeof r.display_name === 'string' ? r.display_name : '',
            is_creator: r.is_creator === true,
            amount,
            created_at: r.created_at,
        });
    }
    return out;
}

/**
 * Interleaves withdrawals into a deposit history, newest first. Withdrawals
 * arrive already shaped like history rows (negative `amount`), so the existing
 * "−£X withdrawn" rendering applies. Ties keep deposits above withdrawals so a
 * same-instant pair never reads as if money left before it arrived.
 */
export function mergeHistoryNewestFirst<T extends { created_at: string }>(
    deposits: T[],
    withdrawalRows: T[],
): T[] {
    const tagged = [
        ...deposits.map((row, i) => ({ row, rank: 0, i })),
        ...withdrawalRows.map((row, i) => ({ row, rank: 1, i })),
    ];
    tagged.sort((a, b) => {
        const dt = Date.parse(b.row.created_at) - Date.parse(a.row.created_at);
        if (dt !== 0) return dt;
        if (a.rank !== b.rank) return a.rank - b.rank;
        return a.i - b.i;
    });
    return tagged.map((t) => t.row);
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
