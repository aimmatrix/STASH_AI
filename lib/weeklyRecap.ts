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

// ─── Which week the report is about ──────────────────────────────────────────

/**
 * The week the recap reports on.
 *
 * The sheet auto-opens on Sunday or Monday. On Sunday the current Monday-Sunday
 * window is the week that is ending, so that is the week to report. On Monday
 * the current window is a few hours old — reporting it showed every user an
 * empty report with nothing to act on, so Monday looks back at the week that
 * just finished. Any other day the user opened the sheet deliberately and wants
 * the week in progress.
 */
export function recapWeekStart(now: Date = new Date()): Date {
    const current = startOfWeek(now);
    if (now.getDay() !== 1) return current;
    return new Date(current.getFullYear(), current.getMonth(), current.getDate() - 7);
}

/** Rows whose timestamp falls in [from, to) — the split between two weeks. */
export function rowsInWindow(txs: WeeklyTxRow[], from: Date, to: Date): WeeklyTxRow[] {
    const start = from.getTime();
    const end = to.getTime();
    return (txs || []).filter((t) => {
        const ms = Date.parse(t.created_at);
        return Number.isFinite(ms) && ms >= start && ms < end;
    });
}

/** The Monday after `weekStart` — the exclusive end of that week's window. */
export function weekEnd(weekStart: Date): Date {
    return new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 7);
}

/** True when the reported week is the one still running. */
export function isWeekInProgress(weekStart: Date, now: Date = new Date()): boolean {
    return weekStart.getTime() === startOfWeek(now).getTime();
}

/**
 * How much of the reported week has happened: all seven days for a week that
 * has finished, today's position for the week in progress. "Three no-spend
 * days" must not count days that have not arrived yet.
 */
export function elapsedDaysFor(weekStart: Date, now: Date = new Date()): number {
    if (!isWeekInProgress(weekStart, now)) return 7;
    return getWeekWindow(now, 1).daysElapsed;
}

// ─── The plan the week is measured against ───────────────────────────────────

/** A weekly spend ceiling and the spend measured against it. */
export interface WeeklyPlan {
    /** Sum of the weekly equivalents of every category budget, excluding Savings. */
    limit: number;
    /** Spend inside budgeted categories only — the figure `limit` caps. */
    spent: number;
}

export type CategoryBudgetRow = {
    category_name: string;
    monthly_limit: number | string | null;
};

/**
 * Fold category budget rows onto canonical categories and measure the week's
 * spend against them.
 *
 * Savings is excluded: it is a target to reach, not a ceiling to stay under.
 * Only spend in categories that HAVE a budget counts, so an unbudgeted category
 * can never push a user "over plan" against a ceiling that never covered it.
 * Shared by the recap sheet and the weekly push so the two never disagree.
 */
export function weeklyPlanFromRows(txs: WeeklyTxRow[], budgetRows: CategoryBudgetRow[]): WeeklyPlan {
    const categoryLimits: Record<string, number> = {};
    (budgetRows || []).forEach((row) => {
        const canon = canonicalizeBudgetCategory(row.category_name);
        if (canon === 'Savings') return;
        const monthly = Number(row.monthly_limit) || 0;
        if (monthly > 0) categoryLimits[canon] = (categoryLimits[canon] || 0) + monthly;
    });

    const limit = Object.values(categoryLimits).reduce((sum, m) => sum + weeklyFromMonthly(m), 0);

    const spent = (txs || []).reduce((sum, t) => {
        const amt = Number(t.amount);
        if (!(amt < 0)) return sum;
        const cat = t.category || 'Other';
        if (cat === 'Manual Stash' || cat === 'Goal') return sum;
        if (categoryLimits[canonicalizeBudgetCategory(cat)] == null) return sum;
        return sum + Math.abs(amt);
    }, 0);

    return { limit, spent };
}

// ─── Recap presentation ───────────────────────────────────────────────────────
//
// The sheet answers one question: I spent this much — was that alright, and
// what do I do about it? So there is one benchmark line, one sentence, and one
// button, all derived from the same comparison. Every piece is a pure function
// of the aggregate so the wording can't drift from the numbers above it.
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

/**
 * What this week's spend is measured against.
 *
 * `plan` whenever the user has set any category budget — their own target beats
 * any comparison we invent. Otherwise last week, which needs no setup and is
 * still an answer to "was that alright?". `none` on a first week with neither.
 *
 * `delta` is positive when the user spent MORE than the benchmark.
 */
export type RecapBenchmark =
    | { kind: 'plan'; delta: number; limit: number }
    | { kind: 'lastWeek'; delta: number; lastWeek: number }
    | { kind: 'none'; delta: 0 };

/** Over the benchmark, under it, or exactly level. */
export type BenchmarkTone = 'over' | 'under' | 'level';

/** True when nothing at all happened — no spend, no income, no saving. */
export function isQuietWeek(d: WeeklyRecapData): boolean {
    return (
        d.spent === 0 &&
        d.income === 0 &&
        d.stashedInPots === 0 &&
        d.goalContributions.length === 0
    );
}

/**
 * Pick the benchmark. A plan with a zero limit is no plan at all, and a zero
 * last week (a new user's first week) is not a comparison worth drawing.
 */
export function buildRecapBenchmark(
    d: WeeklyRecapData,
    plan: WeeklyPlan | null,
    lastWeekSpent: number | null,
): RecapBenchmark {
    if (plan && plan.limit > 0) {
        return { kind: 'plan', delta: round2(plan.spent - plan.limit), limit: plan.limit };
    }
    if (lastWeekSpent != null && lastWeekSpent > 0) {
        return { kind: 'lastWeek', delta: round2(d.spent - lastWeekSpent), lastWeek: lastWeekSpent };
    }
    return { kind: 'none', delta: 0 };
}

/** Float arithmetic on money leaves 0.30000000000000004 behind. */
function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

/** Over / under / level, with a penny of tolerance so rounding can't say "over". */
export function benchmarkTone(b: RecapBenchmark): BenchmarkTone {
    if (b.delta > 0.005) return 'over';
    if (b.delta < -0.005) return 'under';
    return 'level';
}

/**
 * The line directly under the hero figure: "£52 over your plan".
 *
 * Returns null when there is nothing to compare against — an empty line is
 * better than an invented benchmark.
 */
export function benchmarkLabel(b: RecapBenchmark, fmt: RecapCopyFormatters): string | null {
    const t = fmt.t ?? ((s: string) => s);
    const tone = benchmarkTone(b);
    const amount = fmt.money(Math.abs(b.delta));

    if (b.kind === 'plan') {
        if (tone === 'level') return t('Exactly on your plan');
        return fillTokens(
            tone === 'over' ? t('{amount} over your plan') : t('{amount} under your plan'),
            { '{amount}': amount },
        );
    }

    if (b.kind === 'lastWeek') {
        if (tone === 'level') return t('The same as last week');
        return fillTokens(
            tone === 'over' ? t('{amount} more than last week') : t('{amount} less than last week'),
            { '{amount}': amount },
        );
    }

    return null;
}

/** Share of total spend taken by the largest category, 0–1. */
function dominantShare(d: WeeklyRecapData): number {
    if (d.spent <= 0 || d.allCategories.length === 0) return 0;
    return d.allCategories[0].amount / d.spent;
}

/**
 * Days in the elapsed part of the week with no spend at all.
 *
 * Days still in the future are not no-spend days — counting them would
 * congratulate the user on Monday for a clean Saturday.
 */
export function countNoSpendDays(dailySpend: number[], elapsedDays: number): number {
    const upTo = Math.max(0, Math.min(elapsedDays, dailySpend.length));
    let count = 0;
    for (let i = 0; i < upTo; i++) if (dailySpend[i] === 0) count++;
    return count;
}

/**
 * The cap the sheet proposes for a category: about a fifth under what the user
 * actually spent, rounded to a number a human would pick, never below 10.
 */
export function suggestedCap(spentInCategory: number): number {
    return Math.max(10, Math.round((spentInCategory * 0.8) / 10) * 10);
}

/**
 * The one sentence under the benchmark. Says what happened and, on a week that
 * went over, what would fix it. Never scolds: an over-spend is described, not
 * judged, and a good week is not padded with a list of achievements.
 */
export function buildRecapHeadline(
    d: WeeklyRecapData,
    b: RecapBenchmark,
    fmt: RecapCopyFormatters,
    elapsedDays: number,
): string {
    const t = fmt.t ?? ((s: string) => s);
    const whole = fmt.moneyWhole ?? fmt.money;

    if (isQuietWeek(d)) return t('Nothing recorded yet. Add a spend and this fills in.');

    const top = d.allCategories[0];
    const tone = benchmarkTone(b);

    if (tone === 'over' && top) {
        if (dominantShare(d) >= 0.3) {
            return fillTokens(
                t('{category} was {percent}% of it. A {cap} cap next week keeps you under.'),
                {
                    '{category}': t(top.category),
                    '{percent}': String(Math.round(dominantShare(d) * 100)),
                    '{cap}': whole(suggestedCap(top.amount)),
                },
            );
        }
        return fillTokens(t('No one thing did it — {category} was the biggest at {amount}.'), {
            '{category}': t(top.category),
            '{amount}': fmt.money(top.amount),
        });
    }

    const clear = countNoSpendDays(d.dailySpend, elapsedDays);

    if (tone === 'under') {
        if (clear >= 2) {
            return fillTokens(t('{days} no-spend days, and you came in under. Nothing to fix.'), {
                '{days}': String(clear),
            });
        }
        return t('You came in under. Nothing to fix.');
    }

    // Level with the benchmark, or nothing to measure against yet.
    if (top) {
        return fillTokens(t('{category} took the biggest share, at {amount}.'), {
            '{category}': t(top.category),
            '{amount}': fmt.money(top.amount),
        });
    }
    return t('Money came in and nothing went out.');
}

/**
 * The sheet's single button.
 *
 * It acts on the number above it rather than dismissing the sheet: cap the
 * category that broke the week, bank the money a good week left over, or — on a
 * week with nothing in it — record the first thing. `done` is the last resort,
 * for a week that is exactly level and has nothing to act on.
 */
export type RecapAction =
    | { kind: 'add'; label: string }
    | { kind: 'cap'; label: string; category: string; weeklyCap: number }
    | { kind: 'stash'; label: string; amount: number }
    | { kind: 'done'; label: string };

export function buildRecapAction(
    d: WeeklyRecapData,
    b: RecapBenchmark,
    fmt: RecapCopyFormatters,
): RecapAction {
    const t = fmt.t ?? ((s: string) => s);
    const whole = fmt.moneyWhole ?? fmt.money;

    if (isQuietWeek(d)) return { kind: 'add', label: t('Add a spend') };

    const tone = benchmarkTone(b);
    const top = d.allCategories[0];

    if (tone === 'over' && top) {
        // Budgets are kept per canonical category, so the button names the one
        // the editor will actually open. A transaction category imported as
        // "Eating out" belongs to the Food budget: promising to cap "Eating
        // out" and then opening a Food field is a bait and switch, however
        // small. In practice the two are the same word.
        const target = canonicalizeBudgetCategory(top.category);
        const weeklyCap = suggestedCap(top.amount);
        return {
            kind: 'cap',
            category: target,
            weeklyCap,
            label: fillTokens(t('Cap {category} at {cap} a week'), {
                '{category}': t(target),
                '{cap}': whole(weeklyCap),
            }),
        };
    }

    // Under the benchmark: offer to bank the difference, once it is worth
    // banking. Rounded down, because offering to stash £13.72 invites a typo.
    if (tone === 'under') {
        const spare = Math.floor(Math.abs(b.delta));
        if (spare >= 1) {
            return {
                kind: 'stash',
                amount: spare,
                label: fillTokens(t('Put {amount} in a pot'), { '{amount}': whole(spare) }),
            };
        }
    }

    return { kind: 'done', label: t('Done') };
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
 * Budget logic lives in weeklyPlanFromRows (above), which the recap sheet
 * calls too: sum of monthly category_budgets limits excluding Savings,
 * converted weekly via weeklyFromMonthly, against the week's spend in
 * budgeted categories only. Week window: Monday-based (same as startOfWeek
 * and the Weekly Budgets card), so the push, the recap sheet and the budget
 * card all describe the same week with the same numbers.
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

        // 4. Budget delta — the same fold the recap sheet runs, so the push
        // body and the sheet can never disagree about "over your plan".
        const { data: budgetRows } = await supabase
            .from('category_budgets')
            .select('category_name, monthly_limit')
            .eq('user_id', userId);

        const plan = weeklyPlanFromRows(
            (txs || []) as WeeklyTxRow[],
            (budgetRows || []) as CategoryBudgetRow[],
        );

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
            budgetLimit: plan.limit,
            budgetedSpent: plan.spent,
            currencyCode,
            hasActivity,
        };
    } catch {
        return null;
    }
}
