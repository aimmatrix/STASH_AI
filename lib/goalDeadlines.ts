// lib/goalDeadlines.ts
// Ranks dated savings goals by urgency and works out the weekly saving each
// one needs from here. Pure — no React, no react-native — so the per-week
// figure (the number users actually act on) is unit-testable on its own.

import { roundMoney } from '../constants/Currencies';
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

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const MS_PER_WEEK = MS_PER_DAY * 7;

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
    locale = 'en-US',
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
                dateLabel: target.toLocaleDateString(locale, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                }),
            };
        })
        .sort((a, b) => a.weeksLeft - b.weeksLeft);
}

// ── Event pace ────────────────────────────────────────────────────────────────
//
// An event (goals.kind = 'event') is a dated goal, so its deadline row above
// still applies. What the event card actually leads with is one number: what
// this costs per week from *today* to land funded on the day. This section
// computes it — pure, so the figure users act on is unit-tested
// (__tests__/goalEvents.test.ts) rather than trusted to a component.

export interface EventPaceInput {
    target_amount: number;
    current_amount: number;
    /** The event's date. Stored in `goals.target_date` — events have no second date column. */
    target_date?: string | null;
    /** Used to judge "behind pace" against the straight line from creation to the date. */
    created_at?: string | null;
    currency_code?: string | null;
}

export interface EventPace {
    /** Whole days until the event. Negative once it has passed. */
    daysLeft: number;
    /** Whole weeks until the event, floored at 1 while it is still ahead. */
    weeksLeft: number;
    /** Money still to find, in the event's currency. 0 when funded. */
    remaining: number;
    /** `remaining / weeksLeft` — the number the card leads with. 0 when funded or passed. */
    perWeek: number;
    funded: boolean;
    /** True once the event date is in the past (the recap/archive surface takes over). */
    passed: boolean;
    /**
     * True when saving is behind the straight line from creation to the event
     * date — i.e. the per-week figure has gone UP since the event was created.
     * Drives the "£22/week now — or trim the target?" copy. False when there is
     * no `created_at` to compare against (nothing has been observed yet).
     */
    behind: boolean;
    /**
     * False inside the last week, where a per-week figure is misleading (three
     * days out, "£60/week" is really just "£60"). The card shows the flat
     * remaining amount instead.
     */
    showWeekly: boolean;
    /** 0–100, clamped. Mirrors `Goal.percentage` but computed from the same inputs. */
    percentage: number;
}

/**
 * What this event needs per week from today.
 *
 * Recomputed on every render (and therefore after every contribution) rather
 * than stored — a cached per-week figure is a figure that goes stale the moment
 * the user pays in, which is exactly when they look at it.
 *
 * An event with no date or no target returns a zeroed, non-urgent pace rather
 * than null so callers can render a card without branching on undefined.
 */
export function computeEventPace(
    input: EventPaceInput,
    now: Date = new Date(),
): EventPace {
    const currency = input.currency_code || 'GBP';
    const target = Number(input.target_amount) || 0;
    const current = Number(input.current_amount) || 0;
    const remaining = roundMoney(Math.max(0, target - current), currency);
    const funded = target > 0 && current >= target;
    const percentage = target > 0 ? Math.max(0, Math.min(100, (current / target) * 100)) : 0;

    const due = input.target_date ? parseLocalDate(input.target_date) : null;
    if (!due || Number.isNaN(due.getTime())) {
        return {
            daysLeft: 0,
            weeksLeft: 0,
            remaining,
            perWeek: 0,
            funded,
            passed: false,
            behind: false,
            showWeekly: false,
            percentage,
        };
    }

    // Both ends normalised to local midnight so "the event is today" is 0 days
    // whatever time of day the user opens the app.
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const daysLeft = Math.round((due.getTime() - startOfToday) / MS_PER_DAY);
    const passed = daysLeft < 0;

    // Floored at 1: dividing by 0 (or by a fraction) prints a nonsense figure on
    // the very week that matters most.
    const weeksLeft = passed ? 0 : Math.max(1, Math.ceil(daysLeft / 7));
    const perWeek = passed || funded || weeksLeft === 0
        ? 0
        : roundMoney(remaining / weeksLeft, currency);

    return {
        daysLeft,
        weeksLeft,
        remaining,
        perWeek,
        funded,
        passed,
        behind: isBehindEventPace(input, now),
        showWeekly: !passed && !funded && daysLeft >= 7,
        percentage,
    };
}

/**
 * Is this event behind the pace it was created on?
 *
 * Compares what is saved against the straight line from `created_at` to
 * `target_date`. Straight-line rather than "the per-week went up" because there
 * is nothing stored to compare a previous per-week against — and the straight
 * line is the same thing said forwards: if you are below it, the weekly number
 * has necessarily risen since day one.
 *
 * A 2% wobble is not "behind" — the tolerance keeps the warning copy off a card
 * that is essentially on track.
 */
function isBehindEventPace(input: EventPaceInput, now: Date): boolean {
    if (!input.created_at || !input.target_date) return false;

    const target = Number(input.target_amount) || 0;
    const current = Number(input.current_amount) || 0;
    if (target <= 0 || current >= target) return false;

    const start = new Date(input.created_at).getTime();
    const end = parseLocalDate(input.target_date).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return false;

    const elapsed = now.getTime() - start;
    if (elapsed <= 0) return false;

    const expectedFraction = Math.min(1, elapsed / (end - start));
    return current < target * expectedFraction * 0.98;
}

/** A goal that has reached its target. Same rule the goal card's completed variant uses. */
export function isGoalCompleted(goal: { target_amount: number; current_amount: number }): boolean {
    return goal.target_amount > 0 && goal.current_amount >= goal.target_amount;
}

/** Past targets leave active planning, but their money/history remain recoverable. */
export function isGoalPastDue(goal: { target_date?: string | null; target_amount: number; current_amount: number }, now = new Date()): boolean {
    if (!goal.target_date || goal.current_amount >= goal.target_amount) return false;
    const due = parseLocalDate(goal.target_date);
    return Number.isFinite(due.getTime()) && due < new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/**
 * The three tabs of the Goals screen. Every goal sits in exactly one: reached
 * wins over a passed date (a goal funded late is still reached), and anything
 * else is active.
 */
export type GoalListTab = 'active' | 'passed' | 'reached';

export function goalListTab(
    goal: { target_date?: string | null; target_amount: number; current_amount: number },
    now = new Date(),
): GoalListTab {
    if (isGoalCompleted(goal)) return 'reached';
    if (isGoalPastDue(goal, now)) return 'passed';
    return 'active';
}

/**
 * The money saved across reached goals, for the Reached tab's one big number.
 * Null when there is nothing to add up, or when the goals are in different
 * currencies: a total of pounds and euros is not a number anyone can use.
 */
export function reachedGoalsTotal(
    goals: readonly { current_amount: number; currency_code?: string | null }[],
    fallbackCurrency: string,
): { amount: number; currency: string } | null {
    if (goals.length === 0) return null;
    const currencies = new Set(goals.map(g => g.currency_code || fallbackCurrency));
    if (currencies.size !== 1) return null;
    const currency = [...currencies][0];
    const amount = goals.reduce((sum, g) => sum + (Number(g.current_amount) || 0), 0);
    return { amount: roundMoney(amount, currency), currency };
}
