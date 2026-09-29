// lib/goalReserve.ts
//
// Priority-weighted TARGET RESERVATION — the rule that finally gives
// `goals.priority` teeth over the daily number.
//
// Before this, priority was routing-only (lib/goalPriority.ts): it decided which
// goal spare money was offered to, how the list sorted, and how often a goal
// could nudge. It had ZERO effect on safe-to-spend — a goal only reduced
// spendable money PASSIVELY, after the user physically moved cash into it. So a
// HIGH-priority target due in 60 days changed nothing about today, and the app
// happily told you to spend money the deadline needed.
//
// Now: every active, DATED, underfunded target computes the daily contribution
// it needs to land on time, that figure is weighted by priority, and the total
// is reserved off the top of the daily allowance inside deriveSafeToSpend.
//
// ── Why these weights ────────────────────────────────────────────────────────
// HIGH = 1.00. The user explicitly marked this the thing that matters. We hold
//   back everything the deadline mathematically needs; anything less means the
//   headline is knowingly offering money the target requires.
// MEDIUM = 0.50. Half pace. The default band (DEFAULT_GOAL_PRIORITY is medium),
//   so it must be the *safe* band: a target the user never thought about should
//   move the daily number noticeably but must never dominate it. At 0.5 a
//   medium target can, at most, halve its own required pace — it lands late
//   rather than starving today.
// LOW = 0.20. A token fifth. Low targets are aspirational by the user's own
//   labelling ("never prompt me about this" — goalNudgeIntervalDays returns
//   null for low), so they get visible-but-negligible drag on today.
//
// The ratios matter more than the absolutes: 1 : 0.5 : 0.2 means one HIGH
// target outranks two MEDIUM ones and five LOW ones, which is exactly the
// ordering pickSpareMoneyGoal already applies to spare money. Priority means
// the same thing everywhere.
//
// ── Hard guardrails (money math — see __tests__/goalReserve.test.ts) ─────────
//  1. NO DOUBLE-COUNTING. The reservation is computed on `remaining`
//     (target_amount − current_amount) ONLY. Money already transferred into a
//     goal has already left the spendable wallet (transfer_to_pot / the goal
//     contribution flow write it out at transfer time, and cashflow-summary
//     treats the wallet as NET of pot/goal money). Reserving against the FULL
//     target would charge the user a second time for cash they already moved.
//     A fully funded target reserves nothing.
//  2. NEVER NEGATIVE. The applied reservation is clamped to [0, allowance], so
//     the daily allowance floors at 0 rather than rendering a negative headline.
//  3. CAPPED, AND THE CAP IS SURFACED. Reservations can never take more than
//     GOAL_RESERVE_MAX_FRACTION of the allowance. When the cap binds, the
//     result says so (`capped`, plus requested-vs-applied) so the UI can tell
//     the user their targets don't fit instead of silently clamping.
//  4. UNDATED TARGETS RESERVE NOTHING. With no deadline there is no required
//     daily pace to derive; an undated goal keeps the old passive behaviour.
//  5. OVERDUE TARGETS RESERVE NOTHING. A date in the past would collapse
//     daysLeft to 1 and try to reserve the entire remaining balance in a single
//     day. The deadline row already says "Overdue"; the daily number stays sane.
//
// Pure — no React, no supabase, no react-native — so every rule above is
// unit-testable, and the same functions can power the dashboard math, the
// create-target notification, and the unreachable-target flag.
//
// MIRRORED SERVER-SIDE in supabase/functions/cashflow-summary/index.ts
// (deriveGoalReservePerDayMinor). Both sides are a known drift hazard; the
// constants below are asserted identical by __tests__/goalReserve.test.ts.

import { resolveGoalPriority, type GoalPriority, type PriorityGoalInput } from './goalPriority';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * How much of a target's REQUIRED daily contribution each priority band
 * reserves off the daily safe-to-spend. See the rationale block above — these
 * are the only weights in the system; never inline a magic multiplier.
 */
export const PRIORITY_RESERVE_WEIGHTS: Readonly<Record<GoalPriority, number>> = {
    high: 1,
    medium: 0.5,
    low: 0.2,
};

/**
 * Ceiling on the TOTAL target reservation, as a fraction of the daily allowance
 * it is taken from. Targets may never claim more than half of any given day —
 * past that the headline stops being a spending number and becomes a savings
 * instruction, which is how users end up ignoring it entirely.
 *
 * When this binds we do NOT silently clamp: `capped` is returned so the
 * create-target flow can say "your targets want £X/day, we're only holding £Y"
 * and offer to talk it through.
 */
export const GOAL_RESERVE_MAX_FRACTION = 0.5;

/** A goal as the reservation math needs it. Structurally compatible with
 *  `Goal` (lib/goals.ts) and with the AI-context row shape. */
export interface ReservableGoal extends PriorityGoalInput {
    name?: string | null;
    emoji?: string | null;
    /** Set when the target has been hit; a completed target reserves nothing. */
    completed_at?: string | null;
    /** Set when the user archived the target; archived targets reserve nothing. */
    archived_at?: string | null;
    /** The goal's own currency. Excluded when it differs from the viewer's home
     *  currency — a €500 target is not £500 of budget (same FX discipline the
     *  subscription reserve applies in lib/safeToSpend.ts). */
    currency_code?: string | null;
}

export interface GoalReserveLine {
    goalId: string;
    name: string | null;
    priority: GoalPriority;
    /** Whole days from today (inclusive) until the target date. */
    daysLeft: number;
    /** target_amount − current_amount, floored at 0. */
    remaining: number;
    /** remaining ÷ daysLeft — the unweighted pace the deadline demands. */
    requiredPerDay: number;
    /** PRIORITY_RESERVE_WEIGHTS[priority]. */
    weight: number;
    /** requiredPerDay × weight — what this target asks the day to hold back. */
    reservedPerDay: number;
}

export interface GoalReserveResult {
    /** Sum of every line's reservedPerDay, BEFORE the cap. */
    requestedPerDay: number;
    /** What was actually taken off the allowance: min(requested, cap), never
     *  negative, never more than the allowance itself. */
    appliedPerDay: number;
    /** allowance × GOAL_RESERVE_MAX_FRACTION. Infinity when the allowance is
     *  unknown (no cap input) — the caller is asking for the raw ask. */
    capPerDay: number;
    /** True when requestedPerDay exceeded capPerDay — surface it, don't hide it. */
    capped: boolean;
    /** Per-target detail, highest reservation first. Empty when nothing qualifies. */
    lines: GoalReserveLine[];
}

function startOfLocalDay(value: Date): Date {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

/**
 * Parse a target_date to the local calendar day it lands on.
 *
 * `goals.target_date` is a TIMESTAMPTZ, not a date — the picker writes local
 * midnight, which Postgres stores in UTC and PostgREST returns with an offset
 * (a BST user's "30 July" comes back as `2026-07-29T23:00:00+00:00`). Taking
 * the leading 'YYYY-MM-DD' off that string — the rule lib/safeToSpend.ts uses
 * for the genuinely date-only `next_billing_date` column — reads it as the 29th
 * and silently drops the deadline a day. For a target due tomorrow that means
 * daysUntilTarget returns null and the whole reservation quietly evaluates to
 * ZERO (caught in the simulator, 2026-07-29).
 *
 * So: only a bare 'YYYY-MM-DD' is built from parts (no zone information to
 * honour, and Date.parse would read it as UTC midnight and shift it west).
 * Anything carrying a time is a real instant — parse it and take the LOCAL day,
 * which is also the day the goals list and the countdown render.
 */
export function parseTargetDay(value: string | Date | null | undefined): Date | null {
    if (!value) return null;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : startOfLocalDay(value);
    const dateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnly) return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : startOfLocalDay(parsed);
}

/**
 * A calendar day as a days-since-epoch integer, built from its Y/M/D parts.
 *
 * Subtracting two of these gives EXACT whole days. Subtracting two local Date
 * objects does not: a DST transition makes one local day 23 or 25 hours long,
 * so a straight (a − b) / 86400000 lands on 29.96 or 30.04 days and rounding
 * decides the deadline. The reservation divides by this number, so an off-by-one
 * here is a real change to how much money is held back.
 *
 * The server mirror computes the same integer, but resolves Y/M/D in the user's
 * timezone rather than the runtime's (see dayNumberInZone in
 * supabase/functions/cashflow-summary/index.ts) — the edge function runs in UTC.
 */
function dayNumberFromLocal(d: Date): number {
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / MS_PER_DAY);
}

/** Whole days from today until `target_date`, or null when the target has no
 *  usable future date (undated, unparseable, today, or already past). */
export function daysUntilTarget(
    targetDate: string | Date | null | undefined,
    now: Date = new Date(),
): number | null {
    const due = parseTargetDay(targetDate);
    if (!due) return null;
    const days = dayNumberFromLocal(due) - dayNumberFromLocal(now);
    return days >= 1 ? days : null;
}

/** target_amount − current_amount, floored at 0. Guardrail 1 lives here: the
 *  reservation is only ever about money the user has NOT yet moved. */
export function remainingForGoal(goal: ReservableGoal): number {
    const target = Number(goal.target_amount);
    const current = Number(goal.current_amount);
    if (!Number.isFinite(target) || target <= 0) return 0;
    return Math.max(0, target - (Number.isFinite(current) ? current : 0));
}

/**
 * Is this goal in a different currency from the viewer's home currency?
 * A goal with no currency_code counts as home, and so does an unknown home
 * currency — the same rule the reserve has always used. A €500 target is not
 * £500 of budget, so callers drop foreign goals rather than convert them.
 */
export function isForeignGoalCurrency(
    goalCurrency: string | null | undefined,
    homeCurrency: string | null | undefined,
): boolean {
    return !!homeCurrency && !!goalCurrency
        && goalCurrency.toUpperCase() !== homeCurrency.toUpperCase();
}

/**
 * The one line of math the whole feature rests on: what a single target asks
 * the day to hold back. Returns null when the target doesn't qualify (undated,
 * overdue, completed, fully funded, foreign currency).
 *
 * Exported because the create-target notification (B) and the unreachable flag
 * (C) must quote EXACTLY the number the dashboard will reserve — computing it
 * twice with two formulas is how the "£3/day" in the modal ends up different
 * from the £4/day the headline actually loses.
 */
export function reserveLineForGoal(
    goal: ReservableGoal,
    opts: {
        priority: GoalPriority;
        now?: Date;
        homeCurrency?: string | null;
    },
): GoalReserveLine | null {
    if (goal.completed_at || goal.archived_at) return null;

    const { homeCurrency } = opts;
    if (isForeignGoalCurrency(goal.currency_code, homeCurrency)) return null;

    const remaining = remainingForGoal(goal);
    if (remaining <= 0) return null;

    const daysLeft = daysUntilTarget(goal.target_date, opts.now ?? new Date());
    if (daysLeft == null) return null;

    const weight = PRIORITY_RESERVE_WEIGHTS[opts.priority];
    const requiredPerDay = remaining / daysLeft;

    return {
        goalId: goal.id,
        name: goal.name ?? null,
        priority: opts.priority,
        daysLeft,
        remaining,
        requiredPerDay,
        weight,
        reservedPerDay: requiredPerDay * weight,
    };
}

export interface GoalReserveInputs {
    /** Owned + joined-shared goals. Sub-goals should be excluded upstream. */
    goals: ReservableGoal[] | null | undefined;
    /** goal_id → the VIEWER's priority for shared goals. Owned goals read the
     *  row. Always resolved through resolveGoalPriority — a shared goal's
     *  priority is per-viewer and is NOT on the goal row. */
    viewerPrefs?: Map<string, GoalPriority> | Record<string, GoalPriority>;
    now?: Date;
    homeCurrency?: string | null;
    /**
     * The daily allowance the reservation is taken from. Provide it to apply
     * the cap (guardrails 2 + 3). Omit / pass null to get the uncapped ask —
     * used by the create-target flow, which needs the raw requirement to decide
     * whether a target is reachable at all.
     */
    allowancePerDay?: number | null;
}

const EMPTY_RESULT: GoalReserveResult = {
    requestedPerDay: 0,
    appliedPerDay: 0,
    capPerDay: Infinity,
    capped: false,
    lines: [],
};

/**
 * Total priority-weighted daily reservation across every qualifying target.
 *
 * Applies guardrails 2 and 3 when `allowancePerDay` is provided: the applied
 * figure is clamped into [0, allowance × GOAL_RESERVE_MAX_FRACTION], and
 * `capped` reports whether that clamp bound. A non-finite or non-positive
 * allowance reserves nothing at all — there is no money to hold back, and
 * pretending otherwise is how a headline goes negative.
 */
export function deriveGoalReserve(inputs: GoalReserveInputs): GoalReserveResult {
    const goals = inputs.goals ?? [];
    if (goals.length === 0) return EMPTY_RESULT;

    const now = inputs.now ?? new Date();
    const lines: GoalReserveLine[] = [];

    for (const goal of goals) {
        const line = reserveLineForGoal(goal, {
            priority: resolveGoalPriority(goal, inputs.viewerPrefs),
            now,
            homeCurrency: inputs.homeCurrency,
        });
        if (line) lines.push(line);
    }

    lines.sort((a, b) => b.reservedPerDay - a.reservedPerDay);
    const requestedPerDay = lines.reduce((sum, l) => sum + l.reservedPerDay, 0);

    const allowance = inputs.allowancePerDay;
    if (allowance == null || !Number.isFinite(Number(allowance))) {
        return { requestedPerDay, appliedPerDay: requestedPerDay, capPerDay: Infinity, capped: false, lines };
    }

    const capPerDay = Math.max(0, Number(allowance)) * GOAL_RESERVE_MAX_FRACTION;
    const appliedPerDay = Math.min(requestedPerDay, capPerDay);

    return {
        requestedPerDay,
        appliedPerDay,
        capPerDay,
        // Sub-penny overshoot isn't a real cap — it's float noise. Only call it
        // capped when the user would actually see a different number.
        capped: requestedPerDay - capPerDay > 0.005,
        lines,
    };
}

// ── Reachability (the flag path) ─────────────────────────────────────────────

export interface GoalReachability {
    /** False = this target cannot be funded on time out of what's spare. */
    reachable: boolean;
    /** The weighted daily amount this target needs (what we'd reserve). */
    neededPerDay: number;
    /** The UNWEIGHTED pace the deadline demands — what it truly costs per day. */
    requiredPerDay: number;
    /** What the day can actually spare for targets: allowance × the cap. */
    sparePerDay: number;
    /** neededPerDay − sparePerDay, floored at 0. The number to show the user. */
    shortfallPerDay: number;
    /** True when there's no allowance to judge against (no budget/income set),
     *  so "unreachable" would be a guess rather than a fact. */
    unknown: boolean;
}

/**
 * Can this target actually be funded on time?
 *
 * Deliberately tied to the SAME cap the reservation applies: a target is
 * unreachable exactly when honouring it would breach GOAL_RESERVE_MAX_FRACTION.
 * That keeps the promise consistent — if we tell the user it fits, the
 * dashboard reserves the full amount; if we tell them it doesn't, the number we
 * quote is precisely the amount we could not hold back.
 *
 * `existingReservePerDay` is what other targets already claim, so the second
 * ambitious target is judged against what's left, not against the full day.
 */
export function assessGoalReachability(opts: {
    line: GoalReserveLine;
    allowancePerDay: number | null | undefined;
    existingReservePerDay?: number;
}): GoalReachability {
    const { line } = opts;
    const allowance = Number(opts.allowancePerDay);
    const existing = Math.max(0, Number(opts.existingReservePerDay) || 0);

    if (opts.allowancePerDay == null || !Number.isFinite(allowance) || allowance <= 0) {
        return {
            reachable: true,
            neededPerDay: line.reservedPerDay,
            requiredPerDay: line.requiredPerDay,
            sparePerDay: 0,
            shortfallPerDay: 0,
            unknown: true,
        };
    }

    const sparePerDay = Math.max(0, allowance * GOAL_RESERVE_MAX_FRACTION - existing);
    const shortfallPerDay = Math.max(0, line.reservedPerDay - sparePerDay);

    return {
        reachable: shortfallPerDay <= 0.005,
        neededPerDay: line.reservedPerDay,
        requiredPerDay: line.requiredPerDay,
        sparePerDay,
        shortfallPerDay,
        unknown: false,
    };
}
