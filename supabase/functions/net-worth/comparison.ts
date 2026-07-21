/**
 * Pure comparison / top-driver helpers for the `net-worth` edge function.
 * No Deno globals — safe to import from jest.
 */

export interface DriverAccountSnapshot {
    accountId: string;
    accountType: string;
    institutionName: string;
    accountName: string;
    /** 'liquid' | 'liability' — excluded accounts never appear here. */
    kind: 'liquid' | 'liability';
    /** Balance in total-line currency at the comparison start (owed magnitude for liabilities). */
    fromMinor: number;
    /** Balance in total-line currency at the comparison end. */
    toMinor: number;
}

export interface NetWorthTopDriver {
    accountId: string;
    accountType: string;
    institutionName: string;
    accountName: string;
    /** Raw balance change in total currency (to − from). */
    deltaMinor: number;
    /**
     * Net-worth impact of the balance change:
     *   liquid ↑ → positive; liquid ↓ → negative;
     *   debt ↑ → negative; debt ↓ → positive.
     */
    effectMinor: number;
}

export interface NetWorthComparisonMeta {
    days: number;
    fromDate: string;
    toDate: string;
    netWorthDeltaMinor: number;
    liquidDeltaMinor: number;
    debtDeltaMinor: number;
    topDrivers: NetWorthTopDriver[];
}

const DEFAULT_TOP_DRIVER_LIMIT = 3;

/**
 * Compute a driver's net-worth effect from a raw balance delta.
 * Debt increases worsen net worth (negative effect).
 */
export function effectMinorForDelta(
    kind: 'liquid' | 'liability',
    deltaMinor: number,
): number {
    return kind === 'liability' ? -deltaMinor : deltaMinor;
}

/**
 * Build ranked top drivers from per-account start/end snapshots.
 * Callers must only invoke this when start-of-period coverage is complete.
 */
export function buildTopDrivers(
    accounts: readonly DriverAccountSnapshot[],
    limit: number = DEFAULT_TOP_DRIVER_LIMIT,
): NetWorthTopDriver[] {
    const drivers: NetWorthTopDriver[] = accounts
        .map((a) => {
            const deltaMinor = a.toMinor - a.fromMinor;
            return {
                accountId: a.accountId,
                accountType: a.accountType,
                institutionName: a.institutionName,
                accountName: a.accountName,
                deltaMinor,
                effectMinor: effectMinorForDelta(a.kind, deltaMinor),
            };
        })
        .filter((d) => d.deltaMinor !== 0)
        .sort((a, b) => Math.abs(b.effectMinor) - Math.abs(a.effectMinor));

    return drivers.slice(0, Math.max(0, limit));
}

/**
 * Assemble the optional comparison block for a selected window.
 * Returns null when any included account is missing a start balance
 * (incomplete coverage) — callers must not invent drivers in that case.
 */
export function buildComparisonMeta(input: {
    days: number;
    fromDate: string;
    toDate: string;
    netWorthFromMinor: number;
    netWorthToMinor: number;
    liquidFromMinor: number;
    liquidToMinor: number;
    debtFromMinor: number;
    debtToMinor: number;
    accounts: readonly DriverAccountSnapshot[];
    /** False when any included account lacked a reliable start-of-period balance. */
    startCoverageComplete: boolean;
    topDriverLimit?: number;
}): NetWorthComparisonMeta | null {
    if (!input.startCoverageComplete) return null;

    return {
        days: input.days,
        fromDate: input.fromDate,
        toDate: input.toDate,
        netWorthDeltaMinor: input.netWorthToMinor - input.netWorthFromMinor,
        liquidDeltaMinor: input.liquidToMinor - input.liquidFromMinor,
        debtDeltaMinor: input.debtToMinor - input.debtFromMinor,
        topDrivers: buildTopDrivers(input.accounts, input.topDriverLimit ?? DEFAULT_TOP_DRIVER_LIMIT),
    };
}
