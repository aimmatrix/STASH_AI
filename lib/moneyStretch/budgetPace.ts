// lib/moneyStretch/budgetPace.ts
//
// A quiet "this budget is running ahead" signal for a single category. It is a
// category review, NOT a cash warning: it never says money will run out.
//
// Each category is judged on ONE period. Everyday categories use their WEEKLY
// limit (Monday-based week, lib/budgetPeriod.getWeekWindow, today counts as
// elapsed), exactly as the dashboard's Weekly Budgets card does. A budget that is
// genuinely monthly can say so with `period: 'month'` (calendar month, today
// counts as elapsed). Bill-like categories (lib/billLikeCategories) are the ones
// the dashboard judges against the MONTH for its warnings, but they NEVER produce
// a flag here whatever their period: rent paid on the 1st is not overspending
// pace, scheduled bills are reconciled as bills, not paced. Savings is not a
// spending ceiling, so it is skipped too.
//
// Flags (initial pilot hypotheses, docs/plans/money-stretch-plan-2026-11-05.md section 4):
//   ahead_of_pace  used >= 80% AND used% - elapsed% >= 15 points AND at least
//                  2 whole days left (weekly) / 5 (monthly)
//   over           used >= 100% with at least one day left: a factual line
//
// Pure: no I/O, no React.

import { roundMoney } from '../../constants/Currencies';
import { BILL_LIKE_CATEGORIES } from '../billLikeCategories';
import { canonicalizeBudgetCategory, isSavingsCategory } from '../budgetCategories';
import { getWeekWindow } from '../budgetPeriod';

export const PACE_USED_PCT_MIN = 80;
export const PACE_AHEAD_POINTS_MIN = 15;
export const WEEKLY_DAYS_LEFT_MIN = 2;
export const MONTHLY_DAYS_LEFT_MIN = 5;

export interface CategoryBudgetInput {
    category: string;
    /** The period this category is judged on. Default 'week' (what every everyday category uses). */
    period?: 'week' | 'month';
    /** Weekly limit (monthly limit / WEEKS_PER_MONTH, as the dashboard derives it). */
    weeklyLimit?: number;
    /** Spent so far in the current Monday-based week. */
    weeklySpent?: number;
    /** Saved monthly limit. Only read when period is 'month'. */
    monthlyLimit?: number;
    /** Spent so far this calendar month (the dashboard's `categorySpending`). Only read when period is 'month'. */
    monthlySpent?: number;
}

export type BudgetPaceKind = 'ahead_of_pace' | 'over';

export interface BudgetPaceFlag {
    category: string;
    kind: BudgetPaceKind;
    /** The period the category was judged on. */
    period: 'week' | 'month';
    limit: number;
    spent: number;
    /** limit - spent, floored at 0 ("£10 left for this week"), rounded to the minor unit. */
    left: number;
    /** spent - limit when over, else 0. */
    overBy: number;
    usedPct: number;
    elapsedPct: number;
    /** Whole days remaining after today. */
    daysLeft: number;
}

export interface BudgetPaceAssessment {
    /** Every flagged category, most urgent first. */
    flags: BudgetPaceFlag[];
    /** The single most urgent one, or null. */
    top: BudgetPaceFlag | null;
}

export interface BudgetPaceOptions {
    /** 0=Sun..6=Sat, default 1 (Monday), matching the dashboard. */
    weekStartsOn?: number;
    /** For rounding "left" to the currency's minor unit. */
    currencyCode?: string | null;
}

function daysInMonth(d: Date): number {
    return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

export function assessBudgetPace(
    categoryBudgets: readonly CategoryBudgetInput[] | null | undefined,
    today: Date,
    opts: BudgetPaceOptions = {},
): BudgetPaceAssessment {
    const code = String(opts.currencyCode ?? '').toUpperCase();
    const week = getWeekWindow(today, opts.weekStartsOn ?? 1);
    const monthTotal = daysInMonth(today);
    const monthElapsed = today.getDate();

    const flags: BudgetPaceFlag[] = [];
    for (const budget of categoryBudgets ?? []) {
        if (isSavingsCategory(budget.category)) continue;
        if (BILL_LIKE_CATEGORIES.has(canonicalizeBudgetCategory(budget.category))) continue;

        const period: 'week' | 'month' = budget.period === 'month' ? 'month' : 'week';
        const limit = Number(period === 'month' ? budget.monthlyLimit : budget.weeklyLimit);
        const spent = Number(period === 'month' ? budget.monthlySpent : budget.weeklySpent);
        if (!Number.isFinite(limit) || !Number.isFinite(spent) || limit <= 0 || spent < 0) continue;

        const daysLeft = period === 'month' ? monthTotal - monthElapsed : week.daysLeft;
        const usedPct = (spent / limit) * 100;
        const elapsedPct = period === 'month' ? (monthElapsed / monthTotal) * 100 : week.dayFraction * 100;
        const minDaysLeft = period === 'month' ? MONTHLY_DAYS_LEFT_MIN : WEEKLY_DAYS_LEFT_MIN;
        const base = {
            category: budget.category,
            period,
            limit,
            spent,
            left: roundMoney(Math.max(0, limit - spent), code),
            overBy: roundMoney(Math.max(0, spent - limit), code),
            usedPct,
            elapsedPct,
            daysLeft,
        };
        if (usedPct >= 100 && daysLeft >= 1) {
            flags.push({ ...base, kind: 'over' });
        } else if (
            usedPct >= PACE_USED_PCT_MIN
            && usedPct - elapsedPct >= PACE_AHEAD_POINTS_MIN
            && daysLeft >= minDaysLeft
        ) {
            flags.push({ ...base, kind: 'ahead_of_pace' });
        }
    }
    return rank(flags);
}

function rank(flags: BudgetPaceFlag[]): BudgetPaceAssessment {
    // 'over' outranks 'ahead_of_pace'; within a kind the larger overshoot of the pace line wins.
    const score = (f: BudgetPaceFlag) => (f.kind === 'over' ? 1000 : 0) + (f.usedPct - f.elapsedPct);
    flags.sort((a, b) => score(b) - score(a) || a.category.localeCompare(b.category));
    return { flags, top: flags[0] ?? null };
}
