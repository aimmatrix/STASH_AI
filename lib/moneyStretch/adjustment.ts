// lib/moneyStretch/adjustment.ts
//
// At most ONE concrete, believable way to close a weekly gap, built from the
// person's own last 28 days: "one fewer £14 takeaway a week would cover it".
//
// FLEXIBLE ALLOWLIST (decision): the app has only ten categories (constants/
// Categories), and Food mixes groceries with eating out, so the allowlist is by
// GROUP, not just by category name:
//   eating_out     Food (or Other) rows whose merchant/description reads as a
//                  takeaway, cafe, coffee shop, restaurant, pub or delivery app,
//                  and NOT a supermarket. App category: 'Food'.
//   entertainment  category 'Entertainment'
//   shopping       category 'Shopping'
// Never suggested: bill-like categories (Housing, Bills, Subscriptions), Savings,
// Transport, Health, groceries, and anything uncategorised without an eating-out
// signal. Essentials are not "a leak".
//
// How the saving is sized: typical purchase = MEDIAN of the group's purchase
// amounts over the 28 complete days before today; frequency = purchases / 4 per
// week. Cutting one purchase a week saves `typical` only if they buy at least one
// a week; with perWeek < 1 the realistic weekly saving is typical x perWeek.
// `covers` is 'full' only when that saving reaches the whole gap; otherwise
// 'partial' (and the partial must reach MIN_PARTIAL_SHARE of the gap, or the
// suggestion is dropped as noise). `coveredAmount` never exceeds the gap and is
// rounded DOWN, so the app never claims more than the arithmetic supports. The
// saving is gross: a replacement purchase (a £4 meal instead of a £14 takeaway)
// would reduce it, which the UI should say.
//
// Pure: no I/O.

import { localDayNumber } from '../../utils/calendarDays';
import { canonicalizeTransactionCategory } from '../budgetCategories';
import type { RunwayTxn } from '../runway';
import { isCountableSpend, isForeignLinkedTxn } from '../transactionFilters';
import { AUTO_BILLED_MARKER } from '../unloggedDays';
import { fromMinor, minorFactorFor, toMinor } from './money';

export const ADJUSTMENT_WINDOW_DAYS = 28;
export const MIN_PURCHASES = 3;
export const MIN_PARTIAL_SHARE = 0.25;

export type FlexibleGroup = 'eating_out' | 'entertainment' | 'shopping';
export type FlexibleCategory = 'Food' | 'Entertainment' | 'Shopping';

export interface AdjustmentSuggestion {
    /** The app category the purchases are filed under. */
    category: FlexibleCategory;
    /** Which slice of it, so the UI can say "takeaway" rather than "Food". */
    group: FlexibleGroup;
    /** Median purchase, major units, rounded down to the minor unit. */
    typicalAmount: number;
    /** Purchases per week over the window (count / 4), 2 decimals. */
    perWeek: number;
    covers: 'full' | 'partial';
    /** Weekly amount one fewer purchase a week saves toward the gap, never above the gap. */
    coveredAmount: number;
}

export interface AdjustmentOptions {
    currencyCode?: string | null;
    minorUnitFactor?: number;
    minPartialShare?: number;
}

const EATING_OUT = /take-?away|take-?out|deliveroo|uber\s*eats|just\s*eat|menulog|doordash|grubhub|\bcafe\b|café|coffee|starbucks|costa|pret\b|greggs|nando|mcdonald|burger|kfc|subway|domino|pizza|restaurant|bistro|diner|kebab|chippy|fish\s*&?\s*chips|sushi|noodle|wagamama|pub\b|\bbar\b|bakery|dining/i;
const GROCERY = /tesco|sainsbury|asda|morrisons|aldi|lidl|waitrose|co-?op|ocado|iceland|marks\s*&?\s*spencer|m&s food|supermarket|grocer|spar\b|costco|whole\s*foods|walmart|carrefour/i;

function groupOf(tx: RunwayTxn): FlexibleGroup | null {
    const category = canonicalizeTransactionCategory(tx.category || 'Other');
    if (category === 'Entertainment') return 'entertainment';
    if (category === 'Shopping') return 'shopping';
    if (category === 'Food' || category === 'Other') {
        const text = `${tx.merchant ?? ''} ${tx.description ?? ''}`;
        if (GROCERY.test(text)) return null;
        if (EATING_OUT.test(text)) return 'eating_out';
    }
    return null;
}

const CATEGORY_OF: Record<FlexibleGroup, FlexibleCategory> = {
    eating_out: 'Food',
    entertainment: 'Entertainment',
    shopping: 'Shopping',
};

function median(sorted: number[]): number {
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function suggestAdjustment(
    transactions: readonly RunwayTxn[] | null | undefined,
    gapPerWeek: number,
    today: Date,
    opts: AdjustmentOptions = {},
): AdjustmentSuggestion | null {
    const factor = minorFactorFor(opts.currencyCode, opts.minorUnitFactor);
    const gapMinor = toMinor(gapPerWeek, factor);
    if (!Number.isFinite(gapPerWeek) || gapMinor <= 0) return null;
    const minShare = opts.minPartialShare ?? MIN_PARTIAL_SHARE;

    const todayNum = localDayNumber(today);
    const startNum = todayNum - ADJUSTMENT_WINDOW_DAYS;
    const amounts: Record<FlexibleGroup, number[]> = { eating_out: [], entertainment: [], shopping: [] };

    for (const tx of transactions ?? []) {
        const when = new Date(tx.created_at as string);
        if (Number.isNaN(when.getTime())) continue;
        const dayNum = localDayNumber(when);
        if (dayNum < startNum || dayNum >= todayNum) continue;
        if (!isCountableSpend(tx) || isForeignLinkedTxn(tx, opts.currencyCode)) continue;
        if (AUTO_BILLED_MARKER.test(tx.description ?? '')) continue;
        const group = groupOf(tx);
        if (!group) continue;
        const minor = Math.abs(toMinor(Number(tx.amount), factor));
        if (minor > 0) amounts[group].push(minor);
    }

    const weeks = ADJUSTMENT_WINDOW_DAYS / 7;
    const candidates: (AdjustmentSuggestion & { savingMinor: number })[] = [];
    for (const group of Object.keys(amounts) as FlexibleGroup[]) {
        const list = amounts[group].sort((a, b) => a - b);
        if (list.length < MIN_PURCHASES) continue;
        const typicalMinor = Math.floor(median(list));
        const perWeek = list.length / weeks;
        const savingMinor = Math.floor(typicalMinor * Math.min(1, perWeek));
        if (savingMinor <= 0) continue;
        const full = savingMinor >= gapMinor;
        if (!full && savingMinor < gapMinor * minShare) continue;
        candidates.push({
            category: CATEGORY_OF[group],
            group,
            typicalAmount: fromMinor(typicalMinor, factor),
            perWeek: Math.round(perWeek * 100) / 100,
            covers: full ? 'full' : 'partial',
            coveredAmount: fromMinor(Math.min(gapMinor, savingMinor), factor),
            savingMinor,
        });
    }
    if (candidates.length === 0) return null;

    // A full cover beats a partial one; among full covers the habit they repeat most (then the
    // smaller sacrifice); among partials the one that closes most of the gap.
    candidates.sort((a, b) => {
        if (a.covers !== b.covers) return a.covers === 'full' ? -1 : 1;
        if (a.covers === 'full') return b.perWeek - a.perWeek || a.savingMinor - b.savingMinor;
        return b.savingMinor - a.savingMinor;
    });
    const { savingMinor: _unused, ...best } = candidates[0];
    return best;
}
