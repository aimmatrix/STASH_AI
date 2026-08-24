/**
 * lib/categorySpendingHistory.ts
 *
 * PURE builder — no IO, no React, no Date.now side effects beyond the `now`
 * argument. Aggregates the user's REAL spend by category over a trailing
 * N-calendar-month window so Atlas/Solon can answer multi-month questions
 * ("analyse my food spending over the last 3 months", "where am I
 * overspending", "what's the trend", "give me concrete cuts") with actual
 * numbers instead of refusing with "I only have this month's data".
 *
 * Source rows come straight from `transactions` (amount, category,
 * created_at). Only COUNTABLE spend is included — negative amounts that
 * aren't internal pot/goal transfers or manual 'Adjustment' rows — via the
 * shared `isCountableSpend` filter, the SAME one the dashboard, safe-to-spend,
 * and the statement PDF use. That keeps these totals reconciled with the rest
 * of the app instead of inventing a parallel definition of "spend".
 *
 * Added 2026-06-23 to fix the Aggregation-to-Action insight seeds that ask
 * Atlas to analyse multiple months (Feature F follow-up).
 */

import { isCountableSpend } from './transactionFilters';
import { roundMoney } from '../constants/Currencies';

export interface CategorySpendRow {
    /** Canonical category name (falls back to 'Other' when unset). */
    category: string;
    /** Total spend in this category across the whole window (major units). */
    total: number;
    /**
     * Average monthly spend across the window = category total ÷ the number of
     * calendar months in the window (`months`, e.g. 3) — NOT ÷ the months that
     * happened to have data. This is a PERIOD average ("you averaged £X/mo on
     * Food over the last 3 months"), not a guaranteed recurring bill: a single
     * lumpy outlay is smoothed across the window, and the per-month `by_month`
     * breakdown is what reveals whether spend is recurring or a one-off.
     * Dividing by the fixed window (not months_covered) keeps a brand-new
     * user's single partial month from being surfaced as a full run-rate.
     */
    monthly_average: number;
    /** Share of the window's overall spend, 0–100 (rounded integer). */
    share_pct: number;
}

export interface MonthlySpendBucket {
    /** 'YYYY-MM' sort key. */
    month: string;
    /** Human label, e.g. 'June 2026'. */
    label: string;
    /** Total spend in this calendar month (major units). */
    total: number;
    /** Top categories for the month → amount (major units). Capped for size. */
    by_category: Record<string, number>;
}

export interface CategorySpendingHistory {
    /** Requested window length in calendar months (e.g. 3). */
    months: number;
    /** Distinct calendar months in the window that actually had spend. */
    months_covered: number;
    /** ISO date of the first day of the window (local). */
    window_start: string;
    /** True when the most recent month in the window is still in progress. */
    latest_month_partial: boolean;
    /** Overall countable spend across the window (major units). */
    total: number;
    /** Per-category rollup, descending by total. */
    by_category: CategorySpendRow[];
    /** Per-month rollup, chronological (oldest → newest). */
    by_month: MonthlySpendBucket[];
}

interface TxRow {
    amount: number | string | null | undefined;
    category?: string | null;
    created_at: string;
    exclude_from_budget?: boolean | null;
}

/** How many top categories to keep inside each month bucket (payload guard). */
const TOP_CATEGORIES_PER_MONTH = 6;

// Defaults to GBP's 2dp — byte-identical to the old hardcoded round2 for every
// 2dp currency; only OMR (3dp / baisa) rounds differently. See roundMoney doc
// in constants/Currencies.ts (same rationale as lib/tax/regions/engine.ts).
const round2 = (n: number, currency: string = 'GBP'): number => roundMoney(n, currency);

/**
 * First day (local time) of the calendar month `months - 1` before `now`.
 * For months=3 in June this returns 1 April → a 3-calendar-month window
 * (April, May, June-so-far).
 */
export function categoryWindowStart(now: Date, months: number): Date {
    const span = Math.max(1, Math.floor(months));
    return new Date(now.getFullYear(), now.getMonth() - (span - 1), 1);
}

/**
 * Build the trailing multi-month per-category spend history.
 *
 * @param transactions raw `transactions` rows (amount/category/created_at).
 * @param now anchor date (defaults to new Date()).
 * @param months window length in calendar months (default 3).
 */
export function buildCategorySpendingHistory(
    transactions: TxRow[],
    now: Date = new Date(),
    months = 3,
    currency: string = 'GBP',
): CategorySpendingHistory {
    const span = Math.max(1, Math.floor(months));
    const start = categoryWindowStart(now, span);
    const startMs = start.getTime();
    const nowMs = now.getTime();

    const catTotals = new Map<string, number>();
    const monthMap = new Map<string, { total: number; cats: Map<string, number> }>();
    let total = 0;

    for (const t of transactions ?? []) {
        // Pass the exclude flag through — a narrowed literal that drops it
        // silently re-counts user-excluded rows (lib/transactionFilters).
        if (!isCountableSpend({ amount: t.amount, category: t.category, exclude_from_budget: t.exclude_from_budget })) continue;
        const when = new Date(t.created_at);
        const ts = when.getTime();
        if (!Number.isFinite(ts) || ts < startMs || ts > nowMs) continue;

        const amt = Math.abs(Number(t.amount));
        if (!Number.isFinite(amt) || amt === 0) continue;

        const cat = (t.category && t.category.trim()) || 'Other';
        catTotals.set(cat, (catTotals.get(cat) ?? 0) + amt);
        total += amt;

        const key = `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, '0')}`;
        let bucket = monthMap.get(key);
        if (!bucket) {
            bucket = { total: 0, cats: new Map() };
            monthMap.set(key, bucket);
        }
        bucket.total += amt;
        bucket.cats.set(cat, (bucket.cats.get(cat) ?? 0) + amt);
    }

    const monthsCovered = monthMap.size || 1;

    const by_category: CategorySpendRow[] = [...catTotals.entries()]
        .map(([category, t]) => ({
            category,
            total: round2(t, currency),
            // Divide by the FIXED window length (span), not monthsCovered, so the
            // figure is a stable "average over the last N months" and a sparse /
            // partial-month user isn't handed an inflated run-rate. See doc above.
            monthly_average: round2(t / span, currency),
            share_pct: total > 0 ? Math.round((t / total) * 100) : 0,
        }))
        .sort((a, b) => b.total - a.total);

    const by_month: MonthlySpendBucket[] = [...monthMap.entries()]
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([month, b]) => {
            const year = Number(month.slice(0, 4));
            const monthIdx = Number(month.slice(5, 7)) - 1;
            const label = new Date(year, monthIdx, 1).toLocaleString('en-GB', {
                month: 'long',
                year: 'numeric',
            });
            const topCats = [...b.cats.entries()]
                .sort(([, x], [, y]) => y - x)
                .slice(0, TOP_CATEGORIES_PER_MONTH);
            const byCat: Record<string, number> = {};
            for (const [c, v] of topCats) byCat[c] = round2(v, currency);
            return { month, label, total: round2(b.total, currency), by_category: byCat };
        });

    const currentKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    return {
        months: span,
        months_covered: monthsCovered,
        window_start: start.toISOString(),
        latest_month_partial: monthMap.has(currentKey),
        total: round2(total, currency),
        by_category,
        by_month,
    };
}
