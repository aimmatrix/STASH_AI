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

import type { GoalPriority } from './goalPriority';

/**
 * Weeks out at/below which a new event defaults to HIGH priority.
 *
 * Lives here rather than in goalDeadlines.ts on purpose: this module is
 * imported by useGoals and therefore by most of the app, and goalDeadlines
 * reaches paydayLogic → expo-calendar. Keeping goalEvents dependency-free keeps
 * that native module out of everything that only needs to know what a kind is.
 */
export const EVENT_HIGH_PRIORITY_WEEKS = 8;

/**
 * 'wishlist' joins the union in 20260729150000_goal_wishlist.sql.
 *
 * It earns a `kind` rather than being "a dated goal" because `kind` is what is
 * left for user INTENT once isDatedGoal() took over the date UI: a wishlist
 * item is money aimed at a THING the user means to buy, and that intent — not
 * the presence of a deadline — is what the reality check, the price-band
 * suggestion and the Atlas handoff all key off. A wishlist item with no date is
 * still a wishlist item.
 */
export type GoalKind = 'goal' | 'event' | 'wishlist';

export const DEFAULT_GOAL_KIND: GoalKind = 'goal';

export function isGoalKind(value: unknown): value is GoalKind {
    return value === 'goal' || value === 'event' || value === 'wishlist';
}

/** Anything unrecognised (null, pre-migration row, bad cast) reads as a plain goal. */
export function coerceGoalKind(value: unknown): GoalKind {
    return isGoalKind(value) ? value : DEFAULT_GOAL_KIND;
}

export function isEventGoal(goal: { kind?: string | null } | null | undefined): boolean {
    return coerceGoalKind(goal?.kind) === 'event';
}

/** A target for a thing the user intends to buy — gets the reality check, the
 *  price-band suggestion and the Atlas handoff. */
export function isWishlistGoal(goal: { kind?: string | null } | null | undefined): boolean {
    return coerceGoalKind(goal?.kind) === 'wishlist';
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
    if (!eventDate) return 'medium';

    const due = typeof eventDate === 'string' ? new Date(`${eventDate}T00:00:00`) : eventDate;
    if (!Number.isFinite(due.getTime())) return 'medium';

    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const daysOut = Math.round((due.getTime() - startOfToday) / MS_PER_DAY);

    // Past-dated events are as urgent as it gets, so they band with the near ones.
    return daysOut <= EVENT_HIGH_PRIORITY_WEEKS * 7 ? 'high' : 'medium';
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
    if (!eventDate) return 'none';
    const due = typeof eventDate === 'string' ? new Date(`${eventDate}T00:00:00`) : eventDate;
    if (!Number.isFinite(due.getTime())) return 'none';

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
    // `item_note` (20260729150000) rides along here rather than getting its own
    // latch: it arrives with the same user-applied-migration risk, and a
    // wishlist insert that names it hits the identical 42703. Losing the note on
    // a pre-migration database is far better than refusing to create the target.
    const missing = MISSING_COLUMN_CODES.has(error.code ?? '')
        && /\b(kind|archived_at|item_note)\b/i.test(error.message ?? '');
    if (missing) eventColumnsUnavailable = true;
    return missing;
}

/** Have we learned this database predates the events migration? */
export function areEventColumnsUnavailable(): boolean {
    return eventColumnsUnavailable;
}

// ── Unsupported kind value ───────────────────────────────────────────────────
//
// A DIFFERENT failure from the one above, and the one that actually bites in
// practice. `kind` arrived in 20260728150000 with CHECK (kind in ('goal',
// 'event')); 'wishlist' is only added to that constraint by
// 20260729150000_goal_wishlist.sql. Between the two — which is the state of the
// live database as this ships — the column EXISTS, so nothing 42703 fires, and
// inserting kind='wishlist' raises 23514 check_violation instead.
//
// Unhandled, that does not degrade the wishlist: it breaks target creation
// outright for anyone who taps "Want something?". Same rule as every other
// pre-migration fallback here — losing the framing beats refusing to create the
// row — so the caller retries with a kind the constraint already accepts.

let wishlistKindUnavailable = false;

/** True when the database's `kind` constraint rejects the value we sent.
 *  Latches, so the retry happens once per process rather than per insert. */
export function isUnsupportedGoalKind(
    error: { code?: string; message?: string } | null | undefined,
): boolean {
    if (!error) return false;
    // Postgres names the constraint, not the column: 'violates check constraint
    // "goals_kind_check"'. `\bkind\b` does NOT match inside that name — an
    // underscore is a word character, so there is no boundary either side — so
    // the constraint name is matched explicitly alongside the bare word.
    const unsupported = error.code === '23514'
        && /goals_kind|\bkind\b/i.test(error.message ?? '');
    if (unsupported) wishlistKindUnavailable = true;
    return unsupported;
}

/** Have we learned this database's `kind` constraint predates 'wishlist'? */
export function isWishlistKindUnavailable(): boolean {
    return wishlistKindUnavailable;
}

/** Test seam — resets the latches between cases. */
export function resetEventColumnAvailability(): void {
    eventColumnsUnavailable = false;
    wishlistKindUnavailable = false;
}
