/**
 * Pure availability guard shared by UI and AI consumers.
 *
 * Kept outside the React hook module so domain selectors can use it without
 * loading authentication or native Supabase dependencies.
 */
export interface NetWorthAvailabilityLike {
    fx_converted?: boolean;
    coverage?: {
        accountCount: number;
        includedAccountCount: number;
    };
}

export function isNetWorthAvailable(
    data: NetWorthAvailabilityLike | null | undefined,
): boolean {
    if (!data || data.fx_converted === false) return false;
    if (data.coverage) {
        if (data.coverage.accountCount === 0) return false;
        if (data.coverage.includedAccountCount === 0) return false;
    }
    return true;
}
