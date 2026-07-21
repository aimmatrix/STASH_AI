// lib/goalDeadlines.ts
// Ranks dated savings goals by urgency and works out the weekly saving each
// one needs from here. Pure — no React, no react-native — so the per-week
// figure (the number users actually act on) is unit-testable on its own.

import { parseLocalDate } from '../utils/paydayLogic';

/**
 * The fields this module needs from a goal.
 *
 * Deliberately structural rather than the full `Goal` from useGoals: the
 * calendar screen selects only the handful of columns it renders, and a
 * narrower input keeps callers from having to fabricate the rest.
 */
export interface DeadlineGoalInput {
    id: string;
    name: string;
    emoji?: string | null;
    percentage: number;
    target_date?: string | null;
    target_amount: number;
    current_amount: number;
    currency_code?: string | null;
}

const MS_PER_WEEK = 1000 * 60 * 60 * 24 * 7;

export interface GoalDeadlineRow {
    id: string;
    name: string;
    emoji: string;
    percentage: number;
    /** Weeks until the target date; <= 0 means overdue. */
    weeksLeft: number;
    /** Amount still to save per week to land on time; 0 when overdue or funded. */
    perWeek: number;
    currency: string;
    dateLabel: string;
}

/**
 * Rank dated, unfinished goals by how soon they're due.
 *
 * Goals without a target date are excluded (there is no deadline to rank), as
 * are goals already at 100% — a funded goal has nothing left to save per week,
 * which is what this list is for. Overdue goals sort first and report a
 * `perWeek` of 0; dividing the shortfall by a negative number of weeks would
 * print a nonsense figure.
 *
 * Every matching goal is returned. The calendar screen scrolls, so there is no
 * reason to truncate the user's own list.
 */
export function buildDeadlineRows(
    goals: DeadlineGoalInput[],
    fallbackCurrency: string,
    now: Date = new Date(),
): GoalDeadlineRow[] {
    return goals
        .filter((g) => !!g.target_date && g.percentage < 100)
        .map((g) => {
            const target = parseLocalDate(g.target_date as string);
            const weeksLeft = Math.ceil((target.getTime() - now.getTime()) / MS_PER_WEEK);
            const remaining = Number(g.target_amount) - Number(g.current_amount);
            return {
                id: g.id,
                name: g.name,
                emoji: g.emoji || '🎯',
                percentage: g.percentage,
                weeksLeft,
                perWeek: weeksLeft > 0 && remaining > 0 ? remaining / weeksLeft : 0,
                currency: g.currency_code || fallbackCurrency,
                dateLabel: target.toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                }),
            };
        })
        .sort((a, b) => a.weeksLeft - b.weeksLeft);
}
