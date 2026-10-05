// lib/statementAnalysis.ts
//
// ONE reading of an `analyze-bank-statement` response, shared by the onboarding
// Spending Score reveal and the in-app Money Scan.
//
// Both screens used to interpret the payload themselves, and both interpreted it
// the same wrong way: they scored `suggested_budget`, which is a recommendation
// the server (previously the model) derives from income — not what the user
// spent. Two consequences, both reported as "the same statement gives me a
// different score":
//
//   · the budget is capped and scaled to income, so the savings pillar was
//     reading back the cap rather than the user's actual surplus;
//   · a category could appear in two buckets (Food as groceries AND dining out),
//     so the wants share — the balance pillar — moved with a labelling choice.
//
// So: score `observed_spending` (real average monthly spend per category), fold
// each category to exactly one row, sort deterministically, and normalise
// subscription costs to true monthly equivalents. Same statement, same numbers,
// same score — on both surfaces.

import { roundMoney } from '../constants/Currencies';
import { canonicalizeTransactionCategory } from './budgetCategories';
import { auditFromCategoryAverages, type SpendingAudit } from './spendingAudit';
import { computeStatementScore, type StatementScore } from './statementScore';

export interface StatementCategoryAverage {
    category: string;
    monthly_average: number;
}

export interface StatementSubscriptionLike {
    name?: string | null;
    /** Cost of ONE charge, in the statement's own cycle. */
    amount?: number | string | null;
    frequency?: string | null;
    /** Monthly equivalent, computed server-side. Absent on older responses. */
    monthly_amount?: number | string | null;
    /** >= 2 when the statement shows the same service charged concurrently. */
    duplicate_count?: number | null;
}

interface BudgetSectionLike {
    total?: number;
    categories?: Record<string, number>;
}

/**
 * Balance reconciliation for a parsed statement — server field, top-level in the
 * analyze-bank-statement response (not inside `analysis`).
 *
 * `ok === null` means the statement carried no usable balance column, or the run
 * was a PDF/screenshot one with no parsed rows: unknown, NOT fine. `ok === false`
 * means the rows we read do not add up to the statement's own balance change, so
 * some are missing or duplicated and the user must see that before importing.
 */
export interface StatementReconciliation {
    ok: boolean | null;
    /** Sum of the parsed row amounts (signed). */
    net: number;
    /** closing - opening, or null when either balance is missing. */
    expectedNet: number | null;
    /** net - expectedNet, or null. */
    delta: number | null;
    /** |delta| as a percentage of |expectedNet|, or null. */
    deltaPct: number | null;
}

export interface StatementAnalysisLike {
    subscriptions?: StatementSubscriptionLike[];
    suggested_budget?: {
        needs?: BudgetSectionLike;
        wants?: BudgetSectionLike;
        savings?: BudgetSectionLike;
    } | null;
    /** Preferred scoring input: what the user actually spent. */
    observed_spending?: StatementCategoryAverage[];
    months_covered?: number;
    monthly_income_estimate?: number;
    /** Evidence behind the score — drives the confidence chip, never the maths. */
    transaction_count?: number;
    account_count?: number;
    /** Present only when a caller nests the top-level response field here. */
    reconciliation?: StatementReconciliation | null;
}

/**
 * Monthly cost of a recurring charge. A £120/yr subscription is £10/mo, and
 * reading it as £120 was enough on its own to swing the subscription-load pillar
 * from full marks to zero.
 */
export function monthlySubscriptionCost(
    amount: number | string | null | undefined,
    frequency: string | null | undefined,
): number {
    const value = Math.abs(Number(amount) || 0);
    if (!(value > 0)) return 0;
    switch (String(frequency ?? 'monthly').toLowerCase()) {
        case 'weekly':
            return value * (52 / 12);
        case 'biweekly':
        case 'fortnightly':
            return value * (26 / 12);
        case 'quarterly':
            return value / 3;
        case 'yearly':
        case 'annual':
        case 'annually':
            return value / 12;
        default:
            return value;
    }
}

/** Total monthly subscription load. Trusts the server's `monthly_amount` when present. */
export function subscriptionsMonthlyTotal(subs: StatementSubscriptionLike[] | undefined): number {
    return (subs ?? []).reduce((sum, sub) => {
        const serverMonthly = Number(sub?.monthly_amount);
        const monthly = Number.isFinite(serverMonthly) && serverMonthly > 0
            ? serverMonthly
            : monthlySubscriptionCost(sub?.amount, sub?.frequency);
        return sum + monthly;
    }, 0);
}

/**
 * Duplicate groups found IN THE STATEMENT.
 *
 * Deliberately not the same count as the duplicate banner, which also compares
 * the import against subscriptions the user already tracks. That comparison
 * depends on app state, so it made the score drop by 12 points a group on a
 * second scan of the same file — the statement hadn't changed, only the
 * database had. The score is a property of the statement; the banner is a
 * property of the account.
 */
export function statementDuplicateGroupCount(subs: StatementSubscriptionLike[] | undefined): number {
    return (subs ?? []).filter((sub) => Number(sub?.duplicate_count ?? 0) >= 2).length;
}

/**
 * Per-category observed monthly spend, folded to one row per canonical category
 * and sorted by name. Sorting matters: `byCategory` ties are broken by insertion
 * order, which decides which line the breakdown leads with.
 *
 * Falls back to `suggested_budget` for responses from a server that predates
 * `observed_spending` — same folding, so a category split across two buckets
 * still collapses into one row.
 */
export function observedSpendingFromAnalysis(
    analysis: StatementAnalysisLike | null | undefined,
    currencyCode = 'GBP',
): StatementCategoryAverage[] {
    const rows: StatementCategoryAverage[] = [];

    if (Array.isArray(analysis?.observed_spending) && analysis!.observed_spending!.length > 0) {
        rows.push(...analysis!.observed_spending!);
    } else if (analysis?.suggested_budget) {
        for (const bucket of ['needs', 'wants', 'savings'] as const) {
            const categories = analysis.suggested_budget?.[bucket]?.categories ?? {};
            for (const [category, amount] of Object.entries(categories)) {
                rows.push({ category, monthly_average: Number(amount) || 0 });
            }
        }
    }

    const totals = new Map<string, number>();
    for (const row of rows) {
        const category = canonicalizeTransactionCategory(String(row?.category ?? '') || 'Other');
        const amount = Math.abs(Number(row?.monthly_average) || 0);
        if (!(amount > 0)) continue;
        totals.set(category, (totals.get(category) ?? 0) + amount);
    }

    return [...totals.entries()]
        .map(([category, total]) => ({ category, monthly_average: roundMoney(total, currencyCode) }))
        .filter((row) => row.monthly_average > 0)
        .sort((a, b) => a.category.localeCompare(b.category));
}

export interface StatementScoreOptions {
    studentContext?: boolean;
    /** The user's own figure wins; 0/undefined falls back to the statement estimate. */
    income?: number;
    currencySymbol: string;
    currencyCode?: string;
}

/** The income the score is computed against: the user's own figure, else the statement's. */
export function scoringIncomeForAnalysis(
    analysis: StatementAnalysisLike | null | undefined,
    userIncome?: number,
): number {
    const own = Math.max(0, Number(userIncome) || 0);
    if (own > 0) return own;
    return Math.max(0, Number(analysis?.monthly_income_estimate) || 0);
}

/** Months the statement spans: fractional kept, never below 1, 1 when absent or unreadable. */
export function monthsCoveredFromAnalysis(analysis: StatementAnalysisLike | null | undefined): number {
    const months = Number(analysis?.months_covered);
    return Number.isFinite(months) && months > 1 ? months : 1;
}

/** The grounded audit the score, the breakdown and the suggested plan all read from. */
export function auditFromAnalysis(
    analysis: StatementAnalysisLike | null | undefined,
    opts: StatementScoreOptions,
): SpendingAudit {
    const currencyCode = opts.currencyCode ?? 'GBP';
    return auditFromCategoryAverages(observedSpendingFromAnalysis(analysis, currencyCode), {
        income: scoringIncomeForAnalysis(analysis, opts.income),
        // Fractional months are kept: 1.97 is not 2 and 1.4 is not 1. Rounding
        // here moved the "enough history" (>= 3 months) line and any per-month
        // figure derived from it. Floor of 1 only: a window shorter than a month
        // is still read as one month, never as a fraction that inflates a total.
        monthsCovered: monthsCoveredFromAnalysis(analysis),
        currencySymbol: opts.currencySymbol,
    });
}

/**
 * The Spending Score for a statement analysis. Pure arithmetic over the payload:
 * identical analysis + identical income → identical score, on every surface.
 *
 * Returns null when the analysis carries no spending at all — a score computed
 * from nothing is worse than no score.
 */
export function statementScoreFromAnalysis(
    analysis: StatementAnalysisLike | null | undefined,
    opts: StatementScoreOptions,
): StatementScore | null {
    const observed = observedSpendingFromAnalysis(analysis, opts.currencyCode ?? 'GBP');
    if (observed.length === 0) return null;

    const subs = analysis?.subscriptions ?? [];
    const audit = auditFromAnalysis(analysis, opts);
    // No measurable spend AND no income: every pillar would default to 100 and
    // a near-empty statement would score a confident 98. Scoring nothing is
    // worse than no score.
    if (audit.totalMonthlySpend <= 0 && audit.income <= 0) return null;
    return computeStatementScore({
        studentContext: opts.studentContext,
        audit,
        subscriptionsMonthly: subscriptionsMonthlyTotal(subs),
        subscriptionCount: subs.length,
        duplicateGroupCount: statementDuplicateGroupCount(subs),
        currencySymbol: opts.currencySymbol,
    });
}
