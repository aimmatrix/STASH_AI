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
