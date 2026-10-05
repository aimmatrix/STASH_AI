// lib/statementResponse.ts
//
// What happens to an `analyze-bank-statement` response once there is one, as a
// PURE function: the bills, the Recent Activity offer, the grounded budget, the
// score and the evidence behind it, insights, warnings, reconciliation and
// coverage.
//
// It exists so that a fresh upload, a website money check and a result restored
// from the device (lib/statementScanStore.ts) can never read differently: the
// same payload + the same profile snapshot give the same budget and the same
// score, because they go through this one function. components/BankImportScreen
// only turns the returned view into state.

import { roundMoney } from '../constants/Currencies';
import type { StashBudgetResponse } from './aiService';
import { resolveBillingSchedule } from './importBillingSchedule';
import { auditFromCategoryAverages, buildBudgetFromAudit } from './spendingAudit';
import {
    statementScoreFromAnalysis,
    subscriptionsMonthlyTotal,
    type StatementAnalysisLike,
    type StatementReconciliation,
} from './statementAnalysis';
import type { StatementScore } from './statementScore';

export interface SubscriptionMatch {
    name: string;
    amount: number;
    frequency: string;
    /** YYYY-MM-DD of the most recent observed statement entry. */
    last_transaction_date?: string | null;
    /** YYYY-MM-DD of the projected next charge (rolled forward by one cycle). */
    next_due_date?: string | null;
    /** Day-of-month the server says the merchant charges on, when known. */
    billing_day?: number | null;
    /** Server-detected count of same-merchant charges merged into this row. */
    duplicate_count?: number | null;
    /** Server could not confirm recurrence (short window) — defaults to keep:false. */
    provisional?: boolean;
    // ── Resolved at analysis time so the review sheet can show the real date ──
    /** Real charge day-of-month (1-31). */
    billingDay?: number;
    /** YYYY-MM-DD of the next billing date relative to today. */
    nextBillingDate?: string;
    /** True when this period's charge already went out (rolled to next period). */
    alreadyPassedThisPeriod?: boolean;
    /** YYYY-MM-DD of the already-passed charge, if any. */
    lastOccurrenceDate?: string | null;
    /** User opted to also log the already-passed charge into their history. */
    includePassedCharge?: boolean;
    keep: boolean;
    /** bank_accounts.id this subscription should be charged from. */
    sourceAccountId?: string | null;
}

/**
 * One statement line returned by analyze-bank-statement's additive
 * `itemized_transactions` field. Used ONLY for the balance-neutral Recent
 * Activity backfill — these rows are written with source='statement_import',
 * which the DB balance and points triggers skip.
 */
export interface ItemizedLine {
    /** YYYY-MM-DD, read off the statement row. */
    date: string;
    merchant: string;
    /** Positive magnitude; direction is in `type`. */
    amount: number;
    type: 'expense' | 'income';
    category: string;
}

/** Below this many readable lines we say so honestly instead of offering. */
export const BACKFILL_MIN_LINES = 5;

/**
 * Sanity ceiling on a single backfilled line, in MAJOR currency units. Mirrors
 * ITEMIZED_MAX_AMOUNT in supabase/functions/analyze-bank-statement/index.ts.
 * These rows land in `transactions`, which budgets, runway and insights all sum
 * UNFILTERED — one hallucinated magnitude (or "1,234.56" misread as 123456)
 * would distort every one of those numbers. Dropping it is the cheap failure.
 */
const BACKFILL_MAX_AMOUNT = 50_000;

/**
 * The app's category vocabulary, mirrored from ITEMIZED_CATEGORIES in
 * supabase/functions/analyze-bank-statement/index.ts (the server is the source
 * of truth — keep the two lists in step). An unrecognised category renders with
 * no icon or colour and breaks category grouping, so anything off this list is
 * folded to Other (or Income for credits) rather than trusted through.
 */
const BACKFILL_CATEGORIES = new Set([
    'Food', 'Transport', 'Housing', 'Bills', 'Shopping',
    'Entertainment', 'Health', 'Subscriptions', 'Savings', 'Income', 'Other',
]);

export type BackfillStatus = 'none' | 'offer' | 'saving' | 'done' | 'dismissed' | 'thin';

/**
 * Defensive client-side normalisation of the server's itemized rows. The server
 * already sanitises, but an older/failed-over response can still carry junk and
 * these become real history rows — so anything without a usable date, merchant
 * and non-zero amount is dropped rather than guessed at.
 */
export function normalizeItemizedLines(raw: unknown): ItemizedLine[] {
    if (!Array.isArray(raw)) return [];
    const lines: ItemizedLine[] = [];
    for (const entry of raw) {
        const row = entry as Record<string, unknown> | null;
        const date = String(row?.date ?? '').trim().slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
        const merchant = String(row?.merchant ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
        if (!merchant) continue;
        const amount = Math.abs(Number(row?.amount) || 0);
        if (!Number.isFinite(amount) || amount <= 0) continue;
        // Ceiling is checked on the RAW magnitude, before rounding: sub-penny
        // precision is a formatting artefact worth rounding away, but an amount
        // over the ceiling is a misread and gets dropped rather than stored.
        if (amount > BACKFILL_MAX_AMOUNT) continue;
        const type = String(row?.type ?? 'expense') === 'income' ? 'income' as const : 'expense' as const;
        const rawCategory = String(row?.category ?? '').trim();
        const category = BACKFILL_CATEGORIES.has(rawCategory)
            ? rawCategory
            : (type === 'income' ? 'Income' : 'Other');
        lines.push({ date, merchant, amount: Math.round(amount * 100) / 100, type, category });
    }
    return lines;
}

export interface BucketBreakdown {
    total: number;
    categories?: Record<string, number>;
}

export interface BudgetLimits {
    needs?: BucketBreakdown;
    wants?: BucketBreakdown;
    savings?: BucketBreakdown;
}

/**
 * Convert a grounded StashBudgetResponse (lib/spendingAudit) into the
 * {total, categories} bucket shape the import preview and persistence use.
 */
export function stashBudgetToBuckets(b: StashBudgetResponse, currencyCode: string): BudgetLimits {
    const section = (s: { amount: number; breakdown: { category: string; amount: number }[] }) => ({
        total: roundMoney(Number(s?.amount) || 0, currencyCode),
        categories: Object.fromEntries(
            (s?.breakdown || [])
                .filter((x) => (Number(x.amount) || 0) > 0)
                .map((x) => [x.category, roundMoney(Number(x.amount) || 0, currencyCode)]),
        ),
    });
    return { needs: section(b.needs), wants: section(b.wants), savings: section(b.savings) };
}

/** The slice of the user's profile the score and the budget are computed against. */
export interface StatementProfile {
    monthly_income?: number | string | null;
    income_sources?: string[] | null;
    living_situation?: string | null;
}

/** `analysis.rows_source`: where the figures came from. 'none' = the AI's estimate. */
export type StatementRowsSource = 'parsed' | 'extracted' | 'none';

/** `analysis.coverage`, normalised. Every field is optional on an older server. */
export interface StatementServerCoverage {
    from: string | null;
    to: string | null;
    days: number | null;
    months: number | null;
    transactionCount: number | null;
}

export interface StatementResultView {
    subs: SubscriptionMatch[];
    itemizedLines: ItemizedLine[];
    backfillStatus: BackfillStatus;
    budget: BudgetLimits | null;
    score: StatementScore | null;
    scoreEvidence: {
        monthsCovered: number | null;
        transactionCount: number | null;
        accountCount: number | null;
    };
    insights: string[];
    warnings: string[];
    monthlyIncomeEstimate: number;
    reconciliation: StatementReconciliation | null;
    /** The legacy `date_range` window (screenshot batches' "Covered" chip). */
    dateRange: { from: string; to: string } | null;
    serverCoverage: StatementServerCoverage | null;
    rowsSource: StatementRowsSource | null;
}

export interface ProcessStatementContext {
    profile: StatementProfile | null;
    currencyCode: string;
    currencySymbol: string;
    /** Only the bills' next-charge dates depend on it; the budget and score do not. */
    now?: Date;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}/;

function isoDayOrNull(value: unknown): string | null {
    return typeof value === 'string' && ISO_DAY.test(value) ? value.slice(0, 10) : null;
}

function finiteOrNull(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}

/** `analysis.coverage`, or null when the server did not send one. */
export function readServerCoverage(raw: unknown): StatementServerCoverage | null {
    if (!raw || typeof raw !== 'object') return null;
    const c = raw as Record<string, unknown>;
    return {
        from: isoDayOrNull(c.from),
        to: isoDayOrNull(c.to),
        days: finiteOrNull(c.days),
        months: finiteOrNull(c.months),
        transactionCount: finiteOrNull(c.transaction_count),
    };
}

export function readRowsSource(raw: unknown): StatementRowsSource | null {
    return raw === 'parsed' || raw === 'extracted' || raw === 'none' ? raw : null;
}

/**
 * Everything the Money Scan shows for one response. Pure: identical `data` +
 * identical `ctx` give a deep-equal view, every time.
 *
 * The score is computed from the payload exactly as the server sent it (before
 * any local reshaping), so identical analysis + identical income → identical
 * score, on every surface. The duplicate penalty comes from the STATEMENT
 * (`duplicate_count`), not from the account's existing subscriptions. Income
 * falls back to undefined rather than 0, so the savings pillar goes dashed
 * instead of scoring against a number we don't have.
 */
export function processStatementResponse(data: any, ctx: ProcessStatementContext): StatementResultView {
    const { profile, currencyCode, currencySymbol } = ctx;
    const now = ctx.now ?? new Date();
    const analysis = data.analysis;
    const rawAnalysis = analysis as StatementAnalysisLike;

    const subs: SubscriptionMatch[] = (analysis.subscriptions || []).map((s: any) => {
        const base = {
            name: s.name,
            amount: Number.isFinite(Number(s.amount)) ? Number(s.amount) : 0,
            frequency: s.frequency,
            last_transaction_date: s.last_transaction_date ?? null,
            next_due_date: s.next_due_date ?? null,
            billing_day: typeof s.billing_day === 'number' ? s.billing_day : null,
            duplicate_count: typeof s.duplicate_count === 'number' ? s.duplicate_count : null,
            // Server says it could NOT confirm recurrence (usually a
            // short window). Additive field — an older function build
            // omits it, which reads as "confirmed" and behaves exactly
            // as before.
            provisional: s.provisional === true,
        };
        // Resolve the real next-billing date up front so the review
        // sheet can show it (and the already-passed prompt) instead of
        // computing it silently at Apply time.
        const schedule = resolveBillingSchedule(base, now);
        return {
            ...base,
            billingDay: schedule.billingDay,
            nextBillingDate: schedule.nextBillingDate,
            alreadyPassedThisPeriod: schedule.alreadyPassedThisPeriod,
            lastOccurrenceDate: schedule.lastOccurrenceDate,
            includePassedCharge: false,
            // An unconfirmed match is opt-IN: we never quietly add a
            // recurring payment we aren't sure recurs.
            keep: !base.provisional,
            // The analysis response has no per-file attribution, so a
            // paying account is only known when every uploaded
            // statement maps to the same one — resolved at apply time.
            sourceAccountId: null,
        };
    }).filter((sub: SubscriptionMatch) => Number.isFinite(sub.amount) && sub.amount > 0);

    // Recent Activity backfill offer. `itemized_transactions` is an additive
    // server field — an older function build simply omits it, which lands here
    // as an empty list (no offer, no error). Below the threshold we say so
    // plainly rather than offering a "history" made of three rows.
    const itemizedLines = normalizeItemizedLines(analysis.itemized_transactions);

    const userMonthlyIncome = Number(profile?.monthly_income) || 0;
    const aiIncomeEstimate = Number(analysis.monthly_income_estimate) || 0;
    // Use the user's set income if available, otherwise use AI estimate
    const effectiveIncome = userMonthlyIncome > 0 ? userMonthlyIncome : aiIncomeEstimate;

    // Ground the server's per-category figures into a budget that actually
    // helps instead of mirroring spend: keep essentials, trim discretionary
    // toward a ~15% savings floor, and fit it to income
    // (lib/spendingAudit.buildBudgetFromAudit). The raw server budget == current
    // spend, which leaves every category at ~100% with no headroom and permanent
    // over-budget warnings. This grounded budget is BOTH previewed and persisted
    // on Apply, so the review sheet and the saved budget always match.
    const rawBudget = analysis.suggested_budget;
    let budget: BudgetLimits | null = rawBudget || null;
    if (rawBudget) {
        const averages = (['needs', 'wants', 'savings'] as const).flatMap((bucket) =>
            Object.entries(rawBudget[bucket]?.categories || {}).map(([category, amount]) => ({
                category,
                monthly_average: roundMoney(Number(amount) || 0, currencyCode),
            })),
        );
        const audit = auditFromCategoryAverages(averages, { income: effectiveIncome });
        // Recurring charges the statement confirmed are a floor, as in Edit
        // Budget: the plan can't be cheaper than bills on their way.
        const confirmedSubsMonthly = subscriptionsMonthlyTotal(subs.filter((s) => !s.provisional));
        budget = stashBudgetToBuckets(
            buildBudgetFromAudit(audit, {
                currencySymbol,
                currencyCode,
                committedMonthly: confirmedSubsMonthly > 0 ? { Subscriptions: confirmedSubsMonthly } : undefined,
            }),
            currencyCode,
        );
    }

    const score = statementScoreFromAnalysis(rawAnalysis, {
        studentContext: profile?.income_sources?.includes('student_loan') || profile?.living_situation === 'Student Housing',
        income: effectiveIncome > 0 ? effectiveIncome : undefined,
        currencySymbol,
        currencyCode,
    });

    // Balance reconciliation — top-level response field, additive. Absent on an
    // older function build, which renders no row.
    const rawReconciliation = (data as { reconciliation?: unknown })?.reconciliation
        ?? (analysis as { reconciliation?: unknown })?.reconciliation;

    // What the batch actually covered. Additive server field — absent on an
    // older build, which simply renders no chip.
    const range = (analysis as any).date_range;

    return {
        subs,
        itemizedLines,
        backfillStatus: itemizedLines.length >= BACKFILL_MIN_LINES ? 'offer' : 'thin',
        budget,
        score,
        scoreEvidence: {
            monthsCovered: Number(rawAnalysis.months_covered) || null,
            transactionCount: Number(rawAnalysis.transaction_count) || null,
            accountCount: Number(rawAnalysis.account_count) || null,
        },
        insights: analysis.insights || [],
        warnings: analysis.warnings || [],
        monthlyIncomeEstimate: effectiveIncome > 0 ? effectiveIncome : aiIncomeEstimate,
        reconciliation: rawReconciliation && typeof rawReconciliation === 'object'
            ? (rawReconciliation as StatementReconciliation)
            : null,
        dateRange: range && typeof range.from === 'string' && typeof range.to === 'string'
            ? { from: range.from, to: range.to }
            : null,
        serverCoverage: readServerCoverage((analysis as any).coverage),
        rowsSource: readRowsSource((analysis as any).rows_source),
    };
}
