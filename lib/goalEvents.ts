// lib/goalEvents.ts
//
// Events — the "goal" half of Gen Z money that is event-shaped: a festival, a
// holiday, a birthday, Christmas, moving into halls. An event IS a goal
// (goals.kind = 'event') with a date in `target_date`, so everything here is
// about framing and creation defaults, not about money mechanics — contribute,
// withdraw, share and priority all run on the existing goal rails untouched.
//
// Pure: no React, no react-native, no supabase, so the template defaults and
// the kind coercion are unit-testable (__tests__/goalEvents.test.ts). The
// per-week pace math lives in lib/goalDeadlines.ts alongside the deadline rows
// it belongs with.

import { formatLocalDate } from './importBillingSchedule';
import { DEFAULT_GOAL_PRIORITY, type GoalPriority } from './goalPriority';

/**
 * Weeks out at/below which a new event defaults to HIGH priority.
 *
 * Lives here rather than in goalDeadlines.ts on purpose: this module is
 * imported by useGoals and therefore by most of the app, and goalDeadlines
 * reaches paydayLogic → expo-calendar. Keeping goalEvents dependency-free keeps
 * that native module out of everything that only needs to know what a kind is.
 */
export const EVENT_HIGH_PRIORITY_WEEKS = 8;

export type GoalKind = 'goal' | 'event';

export const DEFAULT_GOAL_KIND: GoalKind = 'goal';

export function isGoalKind(value: unknown): value is GoalKind {
    return value === 'goal' || value === 'event';
}

/** Anything unrecognised (null, pre-migration row, bad cast) reads as a plain goal. */
export function coerceGoalKind(value: unknown): GoalKind {
    return isGoalKind(value) ? value : DEFAULT_GOAL_KIND;
}

export function isEventGoal(goal: { kind?: string | null } | null | undefined): boolean {
    return coerceGoalKind(goal?.kind) === 'event';
}

/**
 * Does this goal have a day attached?
 *
 * THIS is what the countdown, the per-week figure and the calendar marker key
 * off — not `kind`. Creation is now a single form with a "this has a date"
 * toggle, so a dated goal and an "event" are the same object described two ways.
 * Keying the date UI off `kind` would mean the 22 dated goals that predate the
 * events migration silently miss the countdown their own target_date entitles
 * them to.
 *
 * `kind` is still written (the toggle sets 'event') and still read by the
 * lifecycle surface that genuinely needs user intent rather than a date:
 * EventRecapCard's "the day has gone, wrap it up?" prompt. See the audit table
 * in the PR body.
 */
export function isDatedGoal(
    goal: { target_date?: string | null } | null | undefined,
): boolean {
    return !!goal?.target_date;
}

// ── Templates ─────────────────────────────────────────────────────────────────
//
// A blank form asks a Gen Z user to invent a name, an emoji, an amount and a
// date before anything happens. A template pre-fills the first two and asks
// exactly two questions: roughly what it costs, and when it is. `custom` is the
// escape hatch and is the only one that also asks for a name.

export type EventTemplateId =
    | 'festival'
    | 'holiday'
    | 'birthday'
    | 'christmas'
    | 'uni_move_in'
    | 'custom';

export interface EventTemplate {
    id: EventTemplateId;
    emoji: string;
    /** Pre-filled goal name. Empty for `custom`, which asks the user. */
    defaultName: string;
    /** Chip label on the picker. */
    label: string;
    /** Placeholder for the cost field — a hint at scale, never a default value. */
    costHint: string;
}

export const EVENT_TEMPLATES: EventTemplate[] = [
    { id: 'festival', emoji: '🎪', defaultName: 'Festival', label: 'Festival', costHint: '250' },
    { id: 'holiday', emoji: '✈️', defaultName: 'Holiday', label: 'Holiday', costHint: '600' },
    { id: 'birthday', emoji: '🎂', defaultName: 'Birthday', label: 'Birthday', costHint: '80' },
    { id: 'christmas', emoji: '🎄', defaultName: 'Christmas', label: 'Christmas', costHint: '200' },
    { id: 'uni_move_in', emoji: '🎓', defaultName: 'Uni move-in', label: 'Uni move-in', costHint: '400' },
    { id: 'custom', emoji: '🎉', defaultName: '', label: 'Custom', costHint: '100' },
];

export function getEventTemplate(id: EventTemplateId): EventTemplate {
    return EVENT_TEMPLATES.find((t) => t.id === id) ?? EVENT_TEMPLATES[EVENT_TEMPLATES.length - 1];
}

/**
 * Christmas has exactly one date a year, so the picker can offer it. Returns the
 * next 25 December that hasn't happened yet (today counts as still ahead).
 */
export function nextChristmas(now: Date = new Date()): Date {
    const thisYear = new Date(now.getFullYear(), 11, 25);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return thisYear >= today ? thisYear : new Date(now.getFullYear() + 1, 11, 25);
}

// ── Creation defaults ─────────────────────────────────────────────────────────

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * The `YYYY-MM-DD` to save for a date the user picked: the LOCAL calendar day.
 * `date.toISOString().split('T')[0]` is the UTC day, which is the previous day
 * for anyone east of UTC who picks a time before their offset (a UK user on BST
 * picking 00:30 would save yesterday).
 */
export function goalDayForSave(date: Date | null | undefined): string | null {
    return date && Number.isFinite(date.getTime()) ? formatLocalDate(date) : null;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Local midnight of the calendar day a goal date names, or null if unreadable.
 *
 * Goal dates arrive in two shapes: a date-only `YYYY-MM-DD` (the DATE column)
 * and a full ISO instant (`2026-09-30T23:00:00.000Z` — what the new-goal date
 * picker holds in state, via `Date#toISOString`). Appending `T00:00:00` to the
 * second shape yields an Invalid Date, so parse by shape. An instant is read in
 * the device's timezone, because the picker's value is a local midnight
 * serialised to UTC; the local calendar day is the day the user picked.
 */
export function parseGoalDay(value: string | Date | null | undefined): Date | null {
    if (!value) return null;
    const parsed = value instanceof Date
        ? value
        : DATE_ONLY.test(value.trim())
            ? new Date(`${value.trim()}T00:00:00`)
            : new Date(value);
    if (!Number.isFinite(parsed.getTime())) return null;
    return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

/**
 * Priority an event is created with: HIGH when it is 8 weeks out or less,
 * MEDIUM otherwise.
 *
 * The rule is about *proximity*, not size — a £600 holiday next year is not
 * urgent, a £60 gig on Saturday is. The user can change it straight away on the
 * same form (GoalPrioritySelector), so this is a starting point rather than a
 * verdict; it exists so the common case needs no decision at all.
 *
 * An event with no date is MEDIUM: with nothing to count down to there is no
 * proximity to judge.
 */
export function defaultPriorityForEvent(
    eventDate: string | Date | null | undefined,
    now: Date = new Date(),
): GoalPriority {
    const due = parseGoalDay(eventDate);
    if (!due) return 'medium';

    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const daysOut = Math.round((due.getTime() - startOfToday) / MS_PER_DAY);

    // Past-dated events are as urgent as it gets, so they band with the near ones.
    return daysOut <= EVENT_HIGH_PRIORITY_WEEKS * 7 ? 'high' : 'medium';
}

/**
 * The priority every NEW goal starts with, whichever door it came through (the
 * new-goal form, the quick-add sheet, Atlas): dated goals follow the date
 * (defaultPriorityForEvent), undated ones get the plain default. One helper so
 * the create paths cannot drift apart.
 */
export function defaultGoalPriority(
    targetDate: string | Date | null | undefined,
    now: Date = new Date(),
): GoalPriority {
    return targetDate ? defaultPriorityForEvent(targetDate, now) : DEFAULT_GOAL_PRIORITY;
}

/**
 * Bucketed weeks-out for analytics. Banded rather than exact for the same
 * reason amounts are: it answers "do people plan near or far?" without shipping
 * a fingerprint of the user's calendar.
 */
export function weeksOutBand(
    eventDate: string | Date | null | undefined,
    now: Date = new Date(),
): '0-2' | '3-8' | '9-26' | '27+' | 'none' {
    const due = parseGoalDay(eventDate);
    if (!due) return 'none';

    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const weeks = Math.max(0, Math.ceil((due.getTime() - startOfToday) / MS_PER_DAY / 7));

    if (weeks <= 2) return '0-2';
    if (weeks <= 8) return '3-8';
    if (weeks <= 26) return '9-26';
    return '27+';
}

// ── Countdown copy ────────────────────────────────────────────────────────────

/**
 * "24 days" / "Tomorrow" / "Today" / "2 days ago" — the countdown, everywhere.
 *
 * Shared by the event card's pill and the create screen's live preview so the
 * two can never disagree (and so "1 days" can't come back). Returns plain
 * English keys the caller runs through translateUiString / t(); the numeric
 * part is interpolated by the caller.
 */
export function eventCountdownParts(daysLeft: number): { text: string; count: number | null } {
    if (daysLeft === 0) return { text: 'Today', count: null };
    if (daysLeft === 1) return { text: 'Tomorrow', count: null };
    if (daysLeft === -1) return { text: 'Yesterday', count: null };
    if (daysLeft > 1) return { text: 'days', count: daysLeft };
    return { text: 'days ago', count: Math.abs(daysLeft) };
}

// ── Pre-migration tolerance ───────────────────────────────────────────────────
//
// Same problem `priority` has in lib/goals.ts: `kind` and `archived_at` arrive
// in 20260728150000_goal_events.sql, which the USER applies, so a client build
// can reach a database without them. Naming either column in a filter or an
// INSERT would then hard-fail — and for `kind` that means goal creation breaking
// outright, which is far worse than events being unavailable for one session.
//
// So: try with the column; on 42703 / PGRST204 latch the fact process-wide and
// retry without it. Every goal then reads as kind 'goal' (events sit dormant)
// until the next cold start after the migration lands.

const MISSING_COLUMN_CODES = new Set(['42703', 'PGRST204']);
let eventColumnsUnavailable = false;

/** True when this error means `kind`/`archived_at` aren't there yet. Latches. */
export function isMissingEventColumn(
    error: { code?: string; message?: string } | null | undefined,
): boolean {
    if (!error) return false;
    const missing = MISSING_COLUMN_CODES.has(error.code ?? '')
        && /\b(kind|archived_at)\b/i.test(error.message ?? '');
    if (missing) eventColumnsUnavailable = true;
    return missing;
}

/** Have we learned this database predates the events migration? */
export function areEventColumnsUnavailable(): boolean {
    return eventColumnsUnavailable;
}

/** Test seam — resets the latch between cases. */
export function resetEventColumnAvailability(): void {
    eventColumnsUnavailable = false;
}
