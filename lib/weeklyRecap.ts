// lib/weeklyRecap.ts
//
// Shared, pure aggregation logic for the weekly-recap modal and the weekly
// summary push notification. Single source of truth — both surfaces import
// from here so the push body and the modal always show the same numbers.

import { CurrencyCode } from '../constants/Currencies';
import { canonicalizeBudgetCategory } from './budgetCategories';
import { getWeekWindow, weeklyFromMonthly } from './budgetPeriod';
import { fillTokens } from './i18n/translationStore';
import { supabase } from './supabase';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface WeeklyRecapData {
    spent: number;
    income: number;
    net: number;
    /** Top 3 spend categories. Kept for the push body, which only has room for 3. */
    topCategories: { category: string; amount: number }[];
    /** Every spend category, largest first — the recap sheet's "+N more" list. */
    allCategories: { category: string; amount: number }[];
    /**
     * Spend per day of the week window, Monday-first (7 entries, always).
     * Only genuine spend counts: goal contributions and pot stashes are the
     * user moving their own money, not spending it.
     */
    dailySpend: number[];
    goalContributions: { name: string; amount: number }[];
    stashedInPots: number;
    windfall: number;
}

export type WeeklyPushSummary = {
    spent: number;
    stashed: number;
    budgetLimit: number;
    budgetedSpent: number;
    currencyCode: CurrencyCode;
    hasActivity: boolean;
};

// Transaction row shape as the modal / push fetch it
export type WeeklyTxRow = {
    amount: number | string;
    category: string | null;
    merchant: string | null;
    is_one_off: boolean | null;
    created_at: string;
};

// ─── startOfWeek ─────────────────────────────────────────────────────────────

/**
 * Return the start of the current calendar week (Monday midnight, local
 * time) — delegates to lib/budgetPeriod.getWeekWindow so the recap modal and
 * the weekly push always describe the same Monday-Sunday window the Weekly
 * Budgets card uses. (Previously Sunday-based: the modal and push agreed
 * with each other but not with the budget card, so tapping the push and
 * opening the budget card showed different numbers for "this week".)
 */
export function startOfWeek(d: Date = new Date()): Date {
    return getWeekWindow(d, 1).start;
}

/** Local midnight for a date — the anchor day bucketing counts from. */
function startOfLocalDay(d: Date): Date {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * Which day of the week window a timestamp falls in, 0 = Monday … 6 = Sunday,
 * or null when it sits outside the window.
 *
 * Both ends are collapsed to local midnight before the subtraction, then the
 * quotient is *rounded* rather than floored: across a DST boundary two adjacent
 * midnights are 23 or 25 hours apart, and flooring 23/24 would fold two days
 * into one bucket.
 */
function dayIndexInWeek(iso: string, weekStartDay: number): number | null {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return null;
    const idx = Math.round((startOfLocalDay(new Date(ms)).getTime() - weekStartDay) / 86_400_000);
    return idx >= 0 && idx <= 6 ? idx : null;
}

// ─── aggregateWeeklyRecap ─────────────────────────────────────────────────────

/**
 * Pure aggregation over a set of transaction rows for the current week.
 * Preserves every filtering rule from the original WeeklyRecapModal:
 *  - 'Manual Stash' rows → stashedInPots (excluded from spent)
 *  - 'Goal' rows       → goalContributions (excluded from spent)
 *  - negative amount   → spent + byCategory
 *  - positive amount   → income; if is_one_off → windfall too
 */
export function aggregateWeeklyRecap(
    txs: WeeklyTxRow[],
    weekStart: Date = startOfWeek(),
): WeeklyRecapData {
    let spent = 0;
    let income = 0;
    let windfall = 0;
    let stashedInPots = 0;
    const byCategory: Record<string, number> = {};
    const goalContribTotals: Record<string, number> = {};
    const dailySpend = [0, 0, 0, 0, 0, 0, 0];
    const weekStartDay = startOfLocalDay(weekStart).getTime();

    (txs || []).forEach((t) => {
        const amt = Number(t.amount);
        const cat = t.category || 'Other';

        if (cat === 'Manual Stash') {
            stashedInPots += Math.abs(amt);
            return;
        }

        if (cat === 'Goal') {
            const name = (t.merchant || '').replace(/^Saved to\s*/i, '').trim() || 'Goal';
            goalContribTotals[name] = (goalContribTotals[name] || 0) + Math.abs(amt);
            return;
        }

        if (amt < 0) {
            spent += Math.abs(amt);
            byCategory[cat] = (byCategory[cat] || 0) + Math.abs(amt);
            const day = dayIndexInWeek(t.created_at, weekStartDay);
            if (day !== null) dailySpend[day] += Math.abs(amt);
        } else {
            income += amt;
            if (t.is_one_off) windfall += amt;
        }
    });

    const allCategories = Object.entries(byCategory)
        .sort(([, a], [, b]) => b - a)
        .map(([category, amount]) => ({ category, amount }));

    const goalContributions = Object.entries(goalContribTotals)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 3)
        .map(([name, amount]) => ({ name, amount }));

    return {
        spent,
        income,
        net: income - spent,
        topCategories: allCategories.slice(0, 3),
        allCategories,
        dailySpend,
        goalContributions,
        stashedInPots,
        windfall,
    };
}

// ─── Recap presentation ───────────────────────────────────────────────────────
//
// The sheet says one sentence about the week and then offers either wins or a
// single nudge. Both are pure functions of the aggregate so the wording is
// testable and can't drift from the numbers above it.
//
// Every caller passes its own `money` formatter (currency lives in the profile)
// and its own `t` translator (the sheet's <Text> can only auto-translate whole
// static strings, so interpolated copy is translated as a template here and
// filled afterwards).

export interface RecapCopyFormatters {
    money: (n: number) => string;
    /**
     * Money with no minor units, for round targets the app proposes ("a £390
     * cap"). Falls back to `money` when the caller has no whole-unit formatter.
     */
    moneyWhole?: (n: number) => string;
    /** Translate an English UI string. Identity by default. */
    t?: (s: string) => string;
}

export type RecapTone = 'positive' | 'negative';

export interface RecapChips {
    /** Section eyebrow above the chips. */
    label: string;
    chips: { key: string; label: string }[];
    /** `good` = emerald wins, `nudge` = a single amber suggestion. */
    tone: 'good' | 'nudge';
}

/** True when nothing at all happened — no spend, no income, no saving. */
export function isQuietWeek(d: WeeklyRecapData): boolean {
    return (
        d.spent === 0 &&
        d.income === 0 &&
        d.stashedInPots === 0 &&
        d.goalContributions.length === 0
    );
}

/** Positive weeks get the emerald header; a net loss gets the muted-red one. */
export function recapTone(d: WeeklyRecapData): RecapTone {
    return d.net >= 0 ? 'positive' : 'negative';
}

/**
 * Longest run of consecutive zero-spend days inside the part of the week that
 * has actually happened. Days still in the future are not a "no-spend" day —
 * counting them would congratulate the user on Monday for a clean Saturday.
 */
export function longestNoSpendStreak(dailySpend: number[], elapsedDays: number): number {
    const upTo = Math.max(0, Math.min(elapsedDays, dailySpend.length));
    let best = 0;
    let run = 0;
    for (let i = 0; i < upTo; i++) {
        run = dailySpend[i] === 0 ? run + 1 : 0;
        if (run > best) best = run;
    }
    return best;
}

/** Share of total spend taken by the largest category, 0–1. */
function dominantShare(d: WeeklyRecapData): number {
    if (d.spent <= 0 || d.allCategories.length === 0) return 0;
    return d.allCategories[0].amount / d.spent;
}

/**
 * The one-line headline under the week label. Never scolds: a bad week is
 * described ("a spendy week"), not judged.
 */
export function buildWeekVerdict(d: WeeklyRecapData, fmt: RecapCopyFormatters): string {
    const t = fmt.t ?? ((s: string) => s);

    if (isQuietWeek(d)) return t('A quiet week — nothing moved yet');

    if (d.net > 0) {
        return fillTokens(t('You kept {amount} more than you spent'), {
            '{amount}': fmt.money(d.net),
        });
    }

    if (d.net === 0) return t('You broke even this week');

    // Net loss. Name the culprit when one category clearly dominates —
    // "mostly eating out" is more useful than a number the user just read.
    if (dominantShare(d) >= 0.35) {
        return fillTokens(t('A spendy week — mostly {category}'), {
            '{category}': d.allCategories[0].category.toLowerCase(),
        });
    }

    return fillTokens(t('You spent {amount} more than came in'), {
        '{amount}': fmt.money(Math.abs(d.net)),
    });
}

/**
 * Wins (positive week) or a single suggestion (negative week).
 *
 * A losing week gets exactly one chip on purpose: a list of things you did
 * wrong is a telling-off, and the sheet is meant to be re-openable.
 */
export function buildWeekChips(
    d: WeeklyRecapData,
    fmt: RecapCopyFormatters,
    elapsedDays: number,
): RecapChips {
    const t = fmt.t ?? ((s: string) => s);

    if (isQuietWeek(d)) {
        return {
            label: t('Nothing to show yet'),
            tone: 'nudge',
            chips: [{ key: 'empty', label: t('Add a few transactions and this fills up 💡') }],
        };
    }

    if (d.net < 0) {
        const top = d.allCategories[0];
        if (top && dominantShare(d) >= 0.3) {
            // Suggest a cap ~20% under what they actually spent, rounded to a
            // number a human would pick.
            const cap = Math.max(10, Math.round((top.amount * 0.8) / 10) * 10);
            return {
                label: t('One thing to try'),
                tone: 'nudge',
                chips: [
                    {
                        key: 'cap',
                        label: fillTokens(t('{category} was {percent}% — try a {cap} cap 💡'), {
                            '{category}': top.category,
                            '{percent}': String(Math.round(dominantShare(d) * 100)),
                            '{cap}': (fmt.moneyWhole ?? fmt.money)(cap),
                        }),
                    },
                ],
            };
        }
        return {
            label: t('One thing to try'),
            tone: 'nudge',
            chips: [
                {
                    key: 'outpaced',
                    label: fillTokens(t('Spending outpaced income by {amount} 💡'), {
                        '{amount}': fmt.money(Math.abs(d.net)),
                    }),
                },
            ],
        };
    }

    const chips: { key: string; label: string }[] = [];

    d.goalContributions.forEach((g) => {
        chips.push({
            key: `goal:${g.name}`,
            label: fillTokens(t('{amount} to {goal} 🎯'), {
                '{amount}': fmt.money(g.amount),
                '{goal}': g.name,
            }),
        });
    });

    if (d.stashedInPots > 0) {
        chips.push({
            key: 'pots',
            label: fillTokens(t('{amount} locked in pots 🔒'), {
                '{amount}': fmt.money(d.stashedInPots),
            }),
        });
    }

    const streak = longestNoSpendStreak(d.dailySpend, elapsedDays);
    if (streak >= 2) {
        chips.push({
            key: 'streak',
            label: fillTokens(t('{days}-day no-spend streak'), { '{days}': String(streak) }),
        });
    }

    if (d.windfall > 0) {
        chips.push({
            key: 'windfall',
            label: fillTokens(t('{amount} windfall landed ✨'), {
                '{amount}': fmt.money(d.windfall),
            }),
        });
    }

    if (chips.length === 0) {
        chips.push({ key: 'black', label: t('You stayed in the black ✅') });
    }

    return { label: t('Wins this week'), tone: 'good', chips: chips.slice(0, 4) };
}

/**
 * "4 – 10 August" within one month, "28 Jul – 3 Aug" across two.
 *
 * Formatted in the device locale rather than a hand-built English string: a
 * date range never matches a translation key, so Intl is the only thing that
 * localises it.
 */
export function weekRangeLabel(weekStart: Date): string {
    const end = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6);
    const day = (d: Date) => new Intl.DateTimeFormat(undefined, { day: 'numeric' }).format(d);
    const month = (d: Date, style: 'long' | 'short') =>
        new Intl.DateTimeFormat(undefined, { month: style }).format(d);

    if (weekStart.getMonth() === end.getMonth() && weekStart.getFullYear() === end.getFullYear()) {
        return `${day(weekStart)} – ${day(end)} ${month(weekStart, 'long')}`;
    }
    return `${day(weekStart)} ${month(weekStart, 'short')} – ${day(end)} ${month(end, 'short')}`;
}

// ─── computeWeeklyPushSummary ─────────────────────────────────────────────────

/**
 * Fetch this week's data server-side (no React context) and return a
 * WeeklyPushSummary suitable for buildWeeklyPushBody.
 *
 * Never throws — returns null on no user, no data, or any error so the
 * caller can fall back to the generic notification body.
 *
 * Budget logic mirrors useDashboardData.ts ~L630-680:
 *  - budgetLimit = sum of monthly category_budgets limits (excl. Savings),
 *    converted weekly via weeklyFromMonthly (÷4).
 *  - budgetedSpent = this week's spend in categories that have a budget.
 *    Week window: Monday-based (same as startOfWeek / the Weekly Budgets
 *    card), so the numbers shown in the push, the recap modal, and the
 *    budget card all describe the same week.
 */
export async function computeWeeklyPushSummary(): Promise<WeeklyPushSummary | null> {
    try {
        // 1. Resolve user without a network call
        const { data: sessionData } = await supabase.auth.getSession();
        const userId = sessionData?.session?.user?.id;
        if (!userId) return null;

        // 2. Week window — Monday-based (same as the modal AND the Weekly
        // Budgets card). Lower bound only (gte weekStart), exactly as
        // WeeklyRecapModal fetches, so the push and the modal aggregate the
        // identical set of rows.
        const weekStart = startOfWeek(new Date());

        // 3. Fetch this week's transactions
        const { data: txs, error: txError } = await supabase
            .from('transactions')
            .select('amount, category, merchant, is_one_off, created_at')
            .eq('user_id', userId)
            .gte('created_at', weekStart.toISOString());

        if (txError) return null;

        const recap = aggregateWeeklyRecap((txs || []) as WeeklyTxRow[], weekStart);

        // 4. Budget delta
        const { data: budgetRows } = await supabase
            .from('category_budgets')
            .select('category_name, monthly_limit')
            .eq('user_id', userId);

        // Fold onto canonical categories, excluding Savings
        const categoryLimits: Record<string, number> = {};
        (budgetRows || []).forEach((row: { category_name: string; monthly_limit: number | string | null }) => {
            const canon = canonicalizeBudgetCategory(row.category_name);
            if (canon === 'Savings') return; // Savings is a goal, not a spend ceiling
            const monthly = Number(row.monthly_limit) || 0;
            if (monthly > 0) {
                categoryLimits[canon] = (categoryLimits[canon] || 0) + monthly;
            }
        });

        const budgetLimit = Object.values(categoryLimits).reduce(
            (sum, m) => sum + weeklyFromMonthly(m),
            0,
        );

        // Budgeted spend: this week's negative txns in budgeted categories
        // (using the same Monday-based window as the modal / budget card)
        const budgetedSpent = (txs || []).reduce((sum, t: any) => {
            const amt = Number(t.amount);
            if (amt >= 0) return sum;
            const cat = t.category || 'Other';
            if (cat === 'Manual Stash' || cat === 'Goal') return sum;
            const canon = canonicalizeBudgetCategory(cat);
            if (categoryLimits[canon] == null) return sum;
            return sum + Math.abs(amt);
        }, 0);

        // 5. Currency
        const { data: profile } = await supabase
            .from('profiles')
            .select('currency_code')
            .eq('id', userId)
            .single();

        const currencyCode = ((profile?.currency_code as string) || 'GBP') as CurrencyCode;

        // 6. hasActivity
        const hasActivity = recap.spent > 0 || recap.stashedInPots > 0;

        return {
            spent: recap.spent,
            stashed: recap.stashedInPots,
            budgetLimit,
            budgetedSpent,
            currencyCode,
            hasActivity,
        };
    } catch {
        return null;
    }
}
