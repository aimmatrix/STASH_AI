// lib/familyLimits.ts
//
// Pure client helpers for family spending limits — the ceilings a parent sets
// on a monitored member (overall, or per canonical category, weekly or
// monthly). Kept free of RN/Expo imports so it stays jest-testable, in the
// same spirit as lib/budgetPeriod.ts.
//
// The server only ever hands back period TOTALS and a category→sum map (see
// get_family_spending_summary), so "how much of this limit is used" is a
// client-side fold. That fold canonicalizes the raw category keys through
// lib/budgetCategories.ts — the same mapping the rest of the app uses — so a
// limit set on "Food" also counts a transaction filed under "Takeaway".

import { canonicalizeTransactionCategory } from './budgetCategories';
import { supabase } from './supabase';

export type LimitPeriod = 'weekly' | 'monthly';

export interface FamilySpendingLimit {
    id: string;
    linkId: string;
    /** null = an OVERALL ceiling across every category. */
    category: string | null;
    period: LimitPeriod;
    limitAmount: number;
    currencyCode: string;
    createdBy: string;
    createdAt: string;
}

/** snake_case row → camelCase. */
export function mapLimitRow(row: any): FamilySpendingLimit {
    return {
        id: row?.id,
        linkId: row?.link_id,
        category: row?.category ?? null,
        // Unknown/missing period → 'monthly', matching normalizePeriod in
        // supabase/functions/notify-family-limits/index.ts — keep in lockstep,
        // or a junk row is measured over one window here and another there.
        period: (row?.period === 'weekly' ? 'weekly' : 'monthly') as LimitPeriod,
        limitAmount: Number(row?.limit_amount) || 0,
        currencyCode: row?.currency_code ?? '',
        createdBy: row?.created_by,
        createdAt: row?.created_at,
    };
}

// NOTE: there is deliberately no getPeriodWindow here. The SERVER owns period
// windows — get_family_spending_summary returns the week/month sums already
// bucketed, and notify-family-limits computes its own UTC windows — so a
// second, local-time implementation on the client could only ever disagree
// with them.

/**
 * How much of a limit has been used, from the server's raw category sums.
 *
 * Picks the map matching the limit's period, then either totals everything
 * (overall limit) or totals only the entries that canonicalize onto the
 * limit's category.
 */
export function computeLimitSpend(
    limit: Pick<FamilySpendingLimit, 'category' | 'period'>,
    categorySums: { week: Record<string, number>; month: Record<string, number> },
): number {
    const map = (limit.period === 'monthly' ? categorySums?.month : categorySums?.week) ?? {};
    // BOTH sides are canonicalized — same as _shared/familyLimits.ts
    // computeLimitSpend. A limit row stored under a legacy/freeform category
    // would otherwise never match a canonical key, so the bar would read zero
    // while the server's alert sweep counted the spend.
    const target = limit.category != null ? canonicalizeTransactionCategory(limit.category) : null;
    let total = 0;
    for (const [key, value] of Object.entries(map)) {
        const amount = Number(value) || 0;
        if (!amount) continue;
        if (target == null) {
            total += amount;
            continue;
        }
        if (canonicalizeTransactionCategory(key) === target) total += amount;
    }
    return total;
}

/**
 * The ONE limit worth putting on a dashboard card when there is room for a
 * single line. Preference order: an overall weekly cap (the thing a family
 * most likely means by "their budget"), then overall monthly, then the
 * TIGHTEST category weekly, then the tightest category monthly. null when
 * there are no limits at all.
 */
export function pickHeadlineLimit(
    limits: readonly FamilySpendingLimit[],
): FamilySpendingLimit | null {
    if (!limits || limits.length === 0) return null;
    const rank = (l: FamilySpendingLimit): number =>
        l.category == null
            ? (l.period === 'weekly' ? 0 : 1)
            : (l.period === 'weekly' ? 2 : 3);
    return [...limits].sort((a, b) => {
        const byRank = rank(a) - rank(b);
        if (byRank !== 0) return byRank;
        // Same rank → the tightest ceiling is the one that bites first.
        return a.limitAmount - b.limitAmount;
    })[0];
}

export type LimitStatus = 'ok' | 'approaching' | 'over';

/**
 * Traffic light for a limit. A non-positive limit is treated as "no ceiling
 * set" rather than "instantly over", so a bad/zero row never paints the
 * screen red.
 */
export function limitStatus(spent: number, limitAmount: number): LimitStatus {
    if (!Number.isFinite(limitAmount) || limitAmount <= 0) return 'ok';
    const used = (Number(spent) || 0) / limitAmount;
    if (used >= 1) return 'over';
    if (used >= 0.8) return 'approaching';
    return 'ok';
}

/**
 * Limits across the given links. RLS lets BOTH participants read them — the
 * parent to manage, the member to see what has been set on them.
 *
 * THROWS on a query error, same contract as fetchFamilyLinks: `[]` must mean
 * "no limits", never "the fetch failed".
 */
export async function fetchFamilyLimits(linkIds: string[]): Promise<FamilySpendingLimit[]> {
    if (!linkIds || linkIds.length === 0) return [];
    const { data, error } = await supabase
        .from('family_spending_limits')
        .select('*')
        .in('link_id', linkIds)
        .order('created_at', { ascending: true });
    if (error) throw error;
    if (!data) return [];
    return (data as any[]).map(mapLimitRow);
}
