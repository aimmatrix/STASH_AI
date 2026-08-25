// lib/overdraftCost.ts
//
// What an overdraft actually COSTS per month.
//
// A user sees "-£240" on a current account and reads it as a number. What they
// don't see is that the same -£240 at a typical UK arranged-overdraft rate is
// quietly costing them about £6 a month, every month, until it's cleared. This
// module turns the balance + the advertised rate into that one figure.
//
// ── Why the maths differs from lib/debtProjection.ts ──────────────────────────
// debtProjection.ts models credit cards and loans, which quote APR (a NOMINAL
// annual rate). Its per-period rate is therefore the straight `apr / 12 / 100`.
//
// Overdrafts in the UK are quoted as EAR — Equivalent Annual Rate — which is
// already COMPOUNDED. Dividing an EAR by 12 overstates the monthly cost,
// because it treats a compounded figure as if it were nominal. The correct
// monthly-equivalent of an EAR is the twelfth root:
//
//     monthlyRate = (1 + EAR/100) ^ (1/12) − 1
//
// At 39.9% EAR that is 2.8375%/month, not 3.325%/month — a ~17% overstatement
// if you use the debtProjection formula. The two are deliberately NOT shared.
//
// Everything here is integer minor units in, integer minor units out. No
// floating-point money is ever returned.

/** One `bank_accounts` row, narrowed to only what the cost maths needs. */
export interface OverdraftAccountLike {
    /** Signed balance in minor units. Negative = overdrawn. */
    balance_minor: number;
    /**
     * Agreed overdraft limit, minor units. Carried for shape-compatibility with
     * the `bank_accounts` row and for callers that want it — the cost maths
     * deliberately IGNORES it: interest is charged on what you have actually
     * borrowed, not on the facility you were granted.
     */
    overdraft_minor: number | null;
    /** Overdraft EAR as a percentage, e.g. 39.9. Null when the user hasn't set one. */
    apr: number | null;
    /** ISO 4217 code the balance is denominated in. */
    currency: string;
}

export interface OverdraftCostSummary {
    /** ISO 4217 code every figure below is denominated in. */
    currency: string;
    /** Total overdrawn as a POSITIVE magnitude, minor units. */
    totalOverdrawnMinor: number;
    /** Total monthly interest across accounts with a known rate, minor units. */
    totalMonthlyCostMinor: number;
    /** How many accounts are overdrawn (counted regardless of known rate). */
    overdrawnCount: number;
    /** True when at least one overdrawn account has no usable EAR set. */
    hasUnknownRate: boolean;
    /**
     * True when at least one overdrawn account was left out because it is in a
     * different currency and no conversion was supplied. There is no FX path in
     * the dashboard's synchronous aggregation (see `creditSummary` in
     * useDashboardData, which has the same limitation), so foreign rows are
     * SKIPPED rather than summed at 1:1 — a silently wrong total is worse than
     * an acknowledged partial one.
     */
    skippedForeignCurrency: boolean;
}

/**
 * Monthly-equivalent rate of an EAR, as a fraction (0.028375 = 2.8375%/month).
 *
 * Returns 0 for a non-finite or non-positive EAR so callers can multiply
 * unconditionally without producing NaN money.
 */
export function monthlyEquivalentRate(earPct: number): number {
    if (!Number.isFinite(earPct) || earPct <= 0) return 0;
    return Math.pow(1 + earPct / 100, 1 / 12) - 1;
}

/**
 * What one overdrawn account costs this month, in minor units.
 *
 * Null (not zero) when the figure is not knowable or not applicable:
 *   • the account is in credit (balance >= 0) — nothing is borrowed;
 *   • no EAR is set — we must not guess a rate and present it as fact;
 *   • the EAR is 0 or negative — a genuinely free overdraft costs nothing to
 *     surface, and a "£0.00/mo" row is noise.
 *
 * Null and 0 are meaningfully different downstream: null means "don't show a
 * cost", which is what drives the "rate not set" copy in the debt tile.
 */
export function overdraftMonthlyCostMinor(
    balanceMinor: number,
    earPct: number | null,
): number | null {
    if (!Number.isFinite(balanceMinor) || balanceMinor >= 0) return null;
    if (earPct == null || !Number.isFinite(earPct) || earPct <= 0) return null;
    const rate = monthlyEquivalentRate(earPct);
    if (rate <= 0) return null;
    return Math.round(Math.abs(balanceMinor) * rate);
}

/**
 * Convert a minor-unit amount between currencies. Return null when the rate is
 * unknown — the account is then skipped and `skippedForeignCurrency` is set.
 */
export type MinorConverter = (
    minor: number,
    fromCurrency: string,
    toCurrency: string,
) => number | null;

/**
 * Aggregate every overdrawn account into one summary in `displayCurrency`.
 *
 * Returns null when nothing is overdrawn — the caller then has no row to draw.
 * A summary with `totalMonthlyCostMinor === 0` and `hasUnknownRate === true` is
 * the "overdrawn, but we don't know what it costs you" case — the rate is
 * ABSENT. A 0% EAR is a known rate: it yields cost 0 with hasUnknownRate
 * false, and the tile stays quiet rather than claiming the rate isn't set.
 */
export function summarizeOverdrafts(
    accounts: OverdraftAccountLike[],
    displayCurrency: string,
    convert?: MinorConverter,
): OverdraftCostSummary | null {
    const display = (displayCurrency || 'GBP').toUpperCase();

    let totalOverdrawnMinor = 0;
    let totalMonthlyCostMinor = 0;
    let overdrawnCount = 0;
    let hasUnknownRate = false;
    let skippedForeignCurrency = false;
    let sawOverdrawn = false;

    for (const account of accounts ?? []) {
        const balanceMinor = Number(account?.balance_minor);
        if (!Number.isFinite(balanceMinor) || balanceMinor >= 0) continue;
        sawOverdrawn = true;

        const code = (account.currency || display).toUpperCase();
        const costMinor = overdraftMonthlyCostMinor(balanceMinor, account.apr);

        let overdrawnInDisplay = Math.abs(balanceMinor);
        let costInDisplay = costMinor;

        if (code !== display) {
            // No converter → we cannot honestly place this account on the same
            // scale as the rest, so it contributes to nothing but the flag.
            const converted = convert ? convert(overdrawnInDisplay, code, display) : null;
            if (converted == null || !Number.isFinite(converted)) {
                skippedForeignCurrency = true;
                continue;
            }
            overdrawnInDisplay = Math.round(converted);
            if (costMinor != null) {
                const convertedCost = convert!(costMinor, code, display);
                costInDisplay =
                    convertedCost == null || !Number.isFinite(convertedCost)
                        ? null
                        : Math.round(convertedCost);
            }
        }

        overdrawnCount += 1;
        totalOverdrawnMinor += overdrawnInDisplay;
        // "Unknown rate" means the rate is genuinely ABSENT (apr null/NaN) —
        // a 0% EAR is a KNOWN rate that costs nothing (the common UK student
        // account) and must never render as "rate not set" (review finding).
        const rateIsAbsent = account.apr == null || !Number.isFinite(Number(account.apr));
        if (rateIsAbsent) {
            hasUnknownRate = true;
        } else if (costInDisplay != null) {
            totalMonthlyCostMinor += costInDisplay;
        }
    }

    // Overdrawn only on rows we had to skip: still worth telling the caller
    // nothing is summarisable rather than drawing a "£0 overdrawn" row.
    if (!sawOverdrawn || overdrawnCount === 0) return null;

    return {
        currency: display,
        totalOverdrawnMinor,
        totalMonthlyCostMinor,
        overdrawnCount,
        hasUnknownRate,
        skippedForeignCurrency,
    };
}
