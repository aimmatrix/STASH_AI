/**
 * lib/netWorthInsights.ts
 *
 * Pure, deterministic insight-candidate selector for the Net Worth hub.
 * Returns typed facts only — no generated prose. UI / i18n layers own copy.
 *
 * Priority (highest first):
 *   1. Data-quality / coverage warnings
 *   2. High card utilization (with pay-down amount to a healthy threshold)
 *   3. Selected-period change attribution
 *   4. Cash concentration
 *
 * Legacy NetWorthResponse payloads without `coverage` / `comparison` remain
 * supported: absent metadata simply skips the insights that depend on it.
 */

import type {
    NetWorthBreakdownDebt,
    NetWorthBreakdownLiquid,
    NetWorthComparison,
    NetWorthCoverage,
    NetWorthResponse,
    NetWorthTopDriver,
} from '../hooks/useNetWorth';
import { isNetWorthAvailable } from './netWorthAvailability';

/** Utilization at or above this is "high" and surfaces an action insight. */
export const HIGH_UTILIZATION_THRESHOLD = 0.7;

/** Target utilization when computing the amount to pay down. */
export const TARGET_UTILIZATION_THRESHOLD = 0.3;

/** Share of liquid held in one account that counts as concentration. */
export const CASH_CONCENTRATION_THRESHOLD = 0.6;

export type NetWorthInsightKind =
    | 'no_linked_accounts'
    | 'no_included_accounts'
    | 'fx_unconverted'
    | 'incomplete_history'
    | 'excluded_accounts'
    | 'high_utilization'
    | 'period_change'
    | 'cash_concentration';

interface InsightBase {
    kind: NetWorthInsightKind;
    /** Lower number = higher priority. Stable across calls for the same payload. */
    priority: number;
}

export interface NoLinkedAccountsInsight extends InsightBase {
    kind: 'no_linked_accounts';
}

export interface NoIncludedAccountsInsight extends InsightBase {
    kind: 'no_included_accounts';
    accountCount: number;
    excludedAccountCount: number;
}

export interface FxUnconvertedInsight extends InsightBase {
    kind: 'fx_unconverted';
}

export interface IncompleteHistoryInsight extends InsightBase {
    kind: 'incomplete_history';
    historyAvailable: boolean;
    historyComplete: boolean | null;
    historyPointCount: number;
}

export interface ExcludedAccountsInsight extends InsightBase {
    kind: 'excluded_accounts';
    excludedAccountCount: number;
    accountCount: number;
    includedAccountCount: number;
}

export interface HighUtilizationInsight extends InsightBase {
    kind: 'high_utilization';
    accountId: string | null;
    accountType: string | null;
    institutionName: string;
    accountName: string;
    balanceMinor: number;
    limitMinor: number;
    utilization: number;
    /** Minor units (native card currency) to pay to reach TARGET_UTILIZATION_THRESHOLD. */
    reduceBelowMinor: number;
    targetUtilization: number;
    currency: string;
}

export interface PeriodChangeInsight extends InsightBase {
    kind: 'period_change';
    days: number;
    fromDate: string;
    toDate: string;
    netWorthDeltaMinor: number;
    liquidDeltaMinor: number;
    debtDeltaMinor: number;
    topDrivers: NetWorthTopDriver[];
    currency: string;
}

export interface CashConcentrationInsight extends InsightBase {
    kind: 'cash_concentration';
    accountId: string | null;
    accountType: string | null;
    institutionName: string;
    accountName: string;
    balanceMinor: number;
    /** Sum of positive liquid balances in this account's native currency only. */
    liquidTotalMinor: number;
    /** 0–1 share of that same-currency liquid total held in this account. */
    share: number;
    currency: string;
}

export type NetWorthInsightCandidate =
    | NoLinkedAccountsInsight
    | NoIncludedAccountsInsight
    | FxUnconvertedInsight
    | IncompleteHistoryInsight
    | ExcludedAccountsInsight
    | HighUtilizationInsight
    | PeriodChangeInsight
    | CashConcentrationInsight;

const PRIORITY = {
    no_linked_accounts: 10,
    no_included_accounts: 20,
    fx_unconverted: 30,
    incomplete_history: 40,
    excluded_accounts: 50,
    high_utilization: 60,
    period_change: 70,
    cash_concentration: 80,
} as const;

/**
 * Minor units to pay so utilization falls to (or just under) `target`.
 * Returns 0 when already at/under target or inputs are invalid.
 */
export function reduceBelowUtilizationMinor(
    balanceMinor: number,
    limitMinor: number,
    target: number = TARGET_UTILIZATION_THRESHOLD,
): number {
    if (!(limitMinor > 0) || !(balanceMinor > 0)) return 0;
    if (!(target >= 0) || target >= 1) return 0;
    const maxAllowed = Math.floor(limitMinor * target);
    return Math.max(0, balanceMinor - maxAllowed);
}

function pickHighestUtilizationCard(
    debt: readonly NetWorthBreakdownDebt[],
): NetWorthBreakdownDebt | null {
    let best: NetWorthBreakdownDebt | null = null;
    for (const row of debt) {
        if (row.utilization == null || row.limitMinor == null || row.limitMinor <= 0) continue;
        if (row.utilization < HIGH_UTILIZATION_THRESHOLD) continue;
        // Prefer CREDIT_CARD rows when typed; legacy rows without accountType still qualify.
        if (row.accountType && row.accountType !== 'CREDIT_CARD') continue;
        if (!best || (row.utilization > (best.utilization ?? 0))) {
            best = row;
        }
    }
    return best;
}

/**
 * Cash concentration must never mix native currencies — row balances are in
 * each account's own minor units, so GBP+EUR raw sums are non-factual.
 *
 * Algorithm:
 *   1. Group liquid rows by native currency code.
 *   2. Keep only groups with ≥2 accounts that have a positive balance.
 *   3. Within each group, compute top-account share of that currency's total.
 *   4. Among groups that clear CASH_CONCENTRATION_THRESHOLD, pick the
 *      strongest share; ties break by balanceMinor, then accountId, then ccy.
 */
function pickConcentratedCashAccount(
    data: NetWorthResponse,
): CashConcentrationInsight | null {
    const liquidRows = data.breakdown.liquid ?? [];
    if (liquidRows.length < 2) return null;

    const byCurrency = new Map<string, NetWorthBreakdownLiquid[]>();
    for (const row of liquidRows) {
        const code = (row.currency ?? '').trim().toUpperCase();
        if (!code) continue;
        const list = byCurrency.get(code) ?? [];
        list.push(row);
        byCurrency.set(code, list);
    }

    type Candidate = {
        row: NetWorthBreakdownLiquid;
        poolTotal: number;
        share: number;
        currency: string;
    };
    const candidates: Candidate[] = [];

    // Sort currency keys for deterministic iteration order.
    for (const currency of Array.from(byCurrency.keys()).sort()) {
        const group = byCurrency.get(currency) ?? [];
        const positive = group.filter((r) => r.balanceMinor > 0);
        if (positive.length < 2) continue;

        const poolTotal = positive.reduce((sum, r) => sum + r.balanceMinor, 0);
        if (poolTotal <= 0) continue;

        let top = positive[0]!;
        for (const row of positive) {
            if (row.balanceMinor > top.balanceMinor) top = row;
        }
        const share = top.balanceMinor / poolTotal;
        if (share < CASH_CONCENTRATION_THRESHOLD) continue;

        candidates.push({
            row: top,
            poolTotal,
            share: Number(share.toFixed(4)),
            currency,
        });
    }

    if (candidates.length === 0) return null;

    candidates.sort((a, b) => {
        if (b.share !== a.share) return b.share - a.share;
        if (b.row.balanceMinor !== a.row.balanceMinor) {
            return b.row.balanceMinor - a.row.balanceMinor;
        }
        const idA = a.row.accountId ?? '';
        const idB = b.row.accountId ?? '';
        if (idA !== idB) return idA < idB ? -1 : 1;
        return a.currency < b.currency ? -1 : a.currency > b.currency ? 1 : 0;
    });

    const best = candidates[0]!;
    return {
        kind: 'cash_concentration',
        priority: PRIORITY.cash_concentration,
        accountId: best.row.accountId ?? null,
        accountType: best.row.accountType ?? null,
        institutionName: best.row.institutionName,
        accountName: best.row.accountName,
        balanceMinor: best.row.balanceMinor,
        liquidTotalMinor: best.poolTotal,
        share: best.share,
        currency: best.currency,
    };
}

function coverageOf(data: NetWorthResponse): NetWorthCoverage | null {
    return data.coverage ?? null;
}

function comparisonOf(data: NetWorthResponse): NetWorthComparison | null {
    return data.comparison ?? null;
}

/**
 * Select insight candidates from a NetWorthResponse, highest priority first.
 * Deterministic: same payload → same ordered list.
 */
export function selectNetWorthInsights(
    data: NetWorthResponse | null | undefined,
): NetWorthInsightCandidate[] {
    if (!data) return [];

    const insights: NetWorthInsightCandidate[] = [];
    const coverage = coverageOf(data);

    // --- 1. Data-quality / coverage -----------------------------------------
    if (coverage && coverage.accountCount === 0) {
        insights.push({
            kind: 'no_linked_accounts',
            priority: PRIORITY.no_linked_accounts,
        });
        return insights.sort((a, b) => a.priority - b.priority);
    }

    if (coverage && coverage.includedAccountCount === 0) {
        insights.push({
            kind: 'no_included_accounts',
            priority: PRIORITY.no_included_accounts,
            accountCount: coverage.accountCount,
            excludedAccountCount: coverage.excludedAccountCount,
        });
        return insights.sort((a, b) => a.priority - b.priority);
    }

    if (data.fx_converted === false) {
        insights.push({
            kind: 'fx_unconverted',
            priority: PRIORITY.fx_unconverted,
        });
        // Still allow other quality notes, but skip action insights that
        // depend on a meaningful combined total.
        if (coverage && coverage.excludedAccountCount > 0) {
            insights.push({
                kind: 'excluded_accounts',
                priority: PRIORITY.excluded_accounts,
                excludedAccountCount: coverage.excludedAccountCount,
                accountCount: coverage.accountCount,
                includedAccountCount: coverage.includedAccountCount,
            });
        }
        return insights.sort((a, b) => a.priority - b.priority);
    }

    const historyComplete = coverage?.historyComplete ?? null;
    if (
        !data.historyAvailable
        || historyComplete === false
        || (data.history?.length ?? 0) < 2
    ) {
        insights.push({
            kind: 'incomplete_history',
            priority: PRIORITY.incomplete_history,
            historyAvailable: data.historyAvailable,
            historyComplete,
            historyPointCount: data.history?.length ?? 0,
        });
    }

    if (coverage && coverage.excludedAccountCount > 0) {
        insights.push({
            kind: 'excluded_accounts',
            priority: PRIORITY.excluded_accounts,
            excludedAccountCount: coverage.excludedAccountCount,
            accountCount: coverage.accountCount,
            includedAccountCount: coverage.includedAccountCount,
        });
    }

    // --- 2. High utilization ------------------------------------------------
    if (isNetWorthAvailable(data)) {
        const card = pickHighestUtilizationCard(data.breakdown.debt ?? []);
        if (card && card.limitMinor != null && card.utilization != null) {
            insights.push({
                kind: 'high_utilization',
                priority: PRIORITY.high_utilization,
                accountId: card.accountId ?? null,
                accountType: card.accountType ?? null,
                institutionName: card.institutionName,
                accountName: card.accountName,
                balanceMinor: card.balanceMinor,
                limitMinor: card.limitMinor,
                utilization: card.utilization,
                reduceBelowMinor: reduceBelowUtilizationMinor(
                    card.balanceMinor,
                    card.limitMinor,
                    TARGET_UTILIZATION_THRESHOLD,
                ),
                targetUtilization: TARGET_UTILIZATION_THRESHOLD,
                currency: card.currency,
            });
        }
    }

    // --- 3. Selected-period change attribution ------------------------------
    const comparison = comparisonOf(data);
    if (comparison && isNetWorthAvailable(data)) {
        insights.push({
            kind: 'period_change',
            priority: PRIORITY.period_change,
            days: comparison.days,
            fromDate: comparison.fromDate,
            toDate: comparison.toDate,
            netWorthDeltaMinor: comparison.netWorthDeltaMinor,
            liquidDeltaMinor: comparison.liquidDeltaMinor,
            debtDeltaMinor: comparison.debtDeltaMinor,
            topDrivers: comparison.topDrivers ?? [],
            currency: data.currency,
        });
    }

    // --- 4. Cash concentration ----------------------------------------------
    if (isNetWorthAvailable(data)) {
        const concentration = pickConcentratedCashAccount(data);
        if (concentration) insights.push(concentration);
    }

    return insights.sort((a, b) => a.priority - b.priority);
}

/** Convenience: the single highest-priority insight, or null. */
export function selectPrimaryNetWorthInsight(
    data: NetWorthResponse | null | undefined,
): NetWorthInsightCandidate | null {
    return selectNetWorthInsights(data)[0] ?? null;
}
