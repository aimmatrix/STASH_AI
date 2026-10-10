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
//  5. OVERDUE TARGETS. What "overdue" means depends on the path:
//     • PER-DAY path (stretch mode, deriveGoalReserve / reserveLineForGoal): a
//       date in the past would collapse daysLeft to 1 and try to reserve the
//       entire remaining balance in a single day, so an overdue target reserves
//       NOTHING. The deadline row already says "Overdue"; the daily number
//       stays sane.
//     • CYCLE-HOLD path (budget mode, cycleHoldForGoal): a target that falls due
//       MID-cycle keeps holding until payday — no due-date cliff (its hold is X,
//       fixed for the cycle, and it drops out only from the NEXT cycle). A target
//       whose date is BEFORE cycleStart (already overdue when the cycle began),
//       or that leaves no saving day in the window (due on/before holdStart),
//       holds NOTHING. This is deliberate: releasing the hold the morning the
//       goal falls due would jump the headline up mid-cycle.
//
// ── BUDGET MODE = a per-CYCLE HOLD, not a per-day haircut (2026-09-29, A2) ────
// The original design subtracted `appliedPerDay` from each day's allowance. That
// number was never taken out of the cycle POOL, so the money it "held back"
// simply rolled forward into tomorrow's pace: with a £900 / 30-day cycle and a
// £10/day HIGH target the headline drifted £20 → £61 by day 30 while £889 of
// £900 got spent — nothing was ever held. Funding the goal RAISED the headline
// (remaining fell, so the per-day ask fell, pool unchanged) and the reserve
// vanished the day the goal fell due (daysUntilTarget → null), even unfunded.
//
// Budget mode now computes ONE hold per pay cycle, fixed for the whole cycle,
// and subtracts it from the pool (see deriveSafeToSpend):
//
//     X_g = weight_g × R0_g × min(1, O_g / N_g)
//
//   R0_g  remaining AT CYCLE START = (target − current) + net contributions to
//         g since cycleStart (goal_contributions rows, withdrawals negative).
//         Paying into a goal mid-cycle therefore does NOT move X — the transfer
//         is not spend, and the hold it was meant to satisfy is unchanged.
//         Without a contributions input R0 falls back to CURRENT remaining and
//         a mid-cycle contribution lowers X by weight × C × fraction (see the
//         doc on `contributions` in cycleHoldForGoal).
//   N_g   contribution days available: calendar days from holdStart to the
//         target day, holdStart = max(cycleStart, day the goal was created).
//         The due day itself is not a saving day (same as daysUntilTarget: a
//         goal due tomorrow needs all of it today).
//   O_g   of those, the days that fall inside THIS cycle:
//         min(nextPayday, targetDay) − holdStart.
//
// So a goal due far beyond the cycle holds the pro-rata slice O/N of what it
// needs; a goal due inside the cycle holds ALL of R0 (fraction 1). A goal whose
// target day is on/after cycleStart stays in for the WHOLE cycle — no cliff
// on the due date — and drops out only from the next cycle. Target day <=
// holdStart (due on the first day of the window, or created after it was due)
// leaves no saving day, so it reserves nothing (guardrail 5, cycle-hold path).
//
// Cap (guardrail 3) is applied at cycle level: total X ≤
// GOAL_RESERVE_MAX_FRACTION × (cycleBudget − upcoming bills). The per-day
// figures on GoalReserveResult (`appliedPerDay` …) are X ÷ cycleDays — a
// stable "holding back £X/day" number for the UI; the exact cycle totals are on
// `appliedTotal` / `requestedTotal` / `capTotal`.
//
// STRETCH mode (irregular income, rolling horizon) has no cycle to hold from,
// so it keeps the legacy per-day haircut (deriveGoalReserve). KNOWN DECAY:
// there the reserve is a fraction of a rolling allowance and unspent reserve
// rolls forward like it always did — documented, deliberately not changed.
//
// Pure — no React, no supabase, no react-native — so every rule above is
// unit-testable, and the same functions can power the dashboard math, the
// create-target notification, and the unreachable-target flag.
//
// MIRRORED SERVER-SIDE in supabase/functions/cashflow-summary/index.ts
// (deriveGoalReservePerDayMinor). Both sides are a known drift hazard; the
// constants below are asserted identical by __tests__/goalReserve.test.ts.
// NOTE (2026-09-29): the server mirrors ONLY the legacy per-day path
// (deriveGoalReserve). Budget-mode client headlines use the cycle hold, so they
// diverge from cashflow-summary until the server adopts it.
// Cap basis caveat: the cycle cap uses cycleBudget − bills still DUE (today →
// payday), so when a bill posts mid-cycle the cap basis rises by that bill. Only
// a cap-BOUND hold moves (uncapped holds are fixed for the cycle).

import { localDayNumber as dayNumberFromLocal, calendarDaysBetween, dayKeyFromNumber } from '../utils/calendarDays';
import { resolveGoalPriority, type GoalPriority, type PriorityGoalInput } from './goalPriority';
import { cadenceDays, contributionDatesInWindow } from './goalCoach/schedule';
import type { ReservablePlan } from './goalCoach/types';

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
    /** When the goal was created (timestamptz). A goal created MID-cycle holds
     *  only from its creation day (cycle hold, budget mode). Absent = treated
     *  as created before the cycle started (holds from cycleStart). */
    created_at?: string | Date | null;
    /**
     * The viewer's ACCEPTED plan for this goal (public.goal_plans), if any.
     * CANONICAL RULE (2026-10-08, goal coach): an accepted plan REPLACES the
     * deadline-derived, priority-weighted reservation for that goal with the
     * plan's own schedule at full weight (the user agreed to it, so it is not
     * discounted by priority). Goals without a plan keep the behaviour above.
     * A 'when_paid' plan has no schedule and reserves nothing. The cap still
     * applies to the total and is surfaced when it binds. Mirrored in
     * supabase/functions/cashflow-summary (deriveGoalReserveMinor).
     */
    plan?: ReservablePlan | null;
}

/**
 * One row of the goal_contributions log (or goal_withdrawals, negated) as the
 * cycle hold needs it. `amount` is in the GOAL's currency (goal_contributions
 * .amount; goal_withdrawals amounts are goal-currency too) and SIGNED:
 * contribution > 0, withdrawal < 0.
 */
export interface GoalContribution {
    goal_id: string;
    amount: number | string | null | undefined;
    created_at: string | Date;
    /** False for another member's contribution to a SHARED goal: it moves the
     *  goal's current_amount (so it counts for R0) but did NOT leave the
     *  viewer's wallet (so it must not offset the viewer's cash hold).
     *  Default true. Set from goal_contributions.contributor_id === viewer. */
    own?: boolean;
}

export interface GoalReserveLine {
    goalId: string;
    name: string | null;
    priority: GoalPriority;
    /** Whole days from today until the target date. Legacy per-day lines: always
     *  >= 1. Cycle lines: may be <= 0 for a goal that fell due mid-cycle (it
     *  stays held until payday). */
    daysLeft: number;
    /** target_amount − current_amount, floored at 0. */
    remaining: number;
    /** The unweighted pace the deadline demands. Legacy: remaining ÷ daysLeft.
     *  Cycle lines: remaining-at-cycle-start ÷ N (saving days from holdStart). */
    requiredPerDay: number;
    /** PRIORITY_RESERVE_WEIGHTS[priority]. */
    weight: number;
    /** requiredPerDay × weight — what this target asks the day to hold back.
     *  Cycle mode: holdTotal ÷ cycleDays (stable per-day figure, BEFORE the cap). */
    reservedPerDay: number;
    // ── Cycle-hold extras (budget mode only; undefined on legacy per-day lines) ──
    /** X_g: this goal's whole-cycle hold, BEFORE the cap. */
    holdTotal?: number;
    /** R0: remaining at cycle start (see header). */
    remainingAtCycleStart?: number;
    /** Net of the VIEWER's own contributions since cycleStart (goal currency);
     *  what the cash side may treat as already-funded. 0 when unknown. */
    contributedThisCycle?: number;
    /** min(1, O/N): the share of the need that falls in this cycle. */
    holdFraction?: number;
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
    // ── Cycle-hold extras (budget mode). The per-day fields above are then
    //    cycle totals ÷ cycleDays. Undefined on the legacy per-day path. ──
    basis?: 'daily' | 'cycle';
    /** Σ X_g before the cap / after the cap (the amount removed from the pool). */
    requestedTotal?: number;
    appliedTotal?: number;
    /** GOAL_RESERVE_MAX_FRACTION × (cycleBudget − bills); Infinity if unknown. */
    capTotal?: number;
    /** Days in the pay cycle (nextPayday − cycleStart, ≥ 1). */
    cycleDays?: number;
    /** appliedTotal ÷ requestedTotal (1 when uncapped): scale for per-goal shares. */
    holdScale?: number;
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

// dayNumberFromLocal (DST-safe day numbers) lives in utils/calendarDays.ts.
// The server mirror resolves Y/M/D in the user's timezone instead of the
// runtime's (see dayNumberInZone in supabase/functions/cashflow-summary/index.ts).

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

    if (goal.plan) return planReserveLine(goal, goal.plan, remaining, opts.priority, opts.now ?? new Date());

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
 * The same engine result with the goal reserve reported as EMPTY. For a user who
 * opted out of reserving (profiles.sts_reserve_basis = false) deriveSafeToSpend
 * still computes and returns `goalReserve` (what the targets would ask) but
 * subtracts none of it, so anything that PRINTS the hold (the "why this number"
 * rows, the hero footnote) must read this instead — a printed deduction that was
 * never taken off would stop the rows summing to the figure.
 */
export function withoutGoalReserve<T extends { goalReserve: GoalReserveResult }>(result: T): T {
    return { ...result, goalReserve: EMPTY_RESULT };
}

// ── Cycle hold (budget mode) ─────────────────────────────────────────────────

function netContributionsSince(
    goalId: string,
    contributions: GoalContribution[],
    since: Date,
): { net: number; own: number } {
    let net = 0;
    let own = 0;
    for (const c of contributions) {
        if (c.goal_id !== goalId) continue;
        const amt = Number(c.amount);
        if (!Number.isFinite(amt)) continue;
        const at = c.created_at instanceof Date ? c.created_at : new Date(c.created_at);
        if (Number.isNaN(at.getTime()) || at < since) continue;
        net += amt;
        if (c.own !== false) own += amt;
    }
    return { net, own };
}

/**
 * One target's whole-cycle hold X_g (see the header). Null when the target
 * doesn't qualify: archived, foreign currency, undated, target day before
 * cycleStart, no saving day left (target day <= holdStart), or nothing
 * remaining at cycle start.
 *
 * `contributions` — signed goal-currency rows since AT LEAST cycleStart (extra
 * older rows are ignored). DATA SOURCE: goal_contributions (goal_id, amount,
 * created_at, contributor_id — written by add_personal_goal_savings and
 * add_shared_goal_contribution; withdrawals live in goal_withdrawals and should
 * be passed negated). When omitted, R0 = CURRENT remaining: a mid-cycle
 * contribution C then lowers X by weight × C × fraction (smaller than the old
 * per-day bug, but the headline still creeps UP when funding). With it, X is
 * invariant under funding.
 *
 * A goal completed mid-cycle by funding keeps its hold for the rest of the
 * cycle (the money was moved to it, which is exactly what X pays for); a goal
 * completed before cycleStart, or marked complete without being funded, holds
 * nothing.
 */
export function cycleHoldForGoal(
    goal: ReservableGoal,
    opts: {
        priority: GoalPriority;
        cycleStart: Date;
        nextPayday: Date;
        now?: Date;
        homeCurrency?: string | null;
        contributions?: GoalContribution[] | null;
    },
): GoalReserveLine | null {
    if (goal.archived_at) return null;

    const { homeCurrency } = opts;
    if (homeCurrency && goal.currency_code
        && goal.currency_code.toUpperCase() !== homeCurrency.toUpperCase()) return null;

    const target = Number(goal.target_amount);
    if (!Number.isFinite(target) || target <= 0) return null;
    const current = Number(goal.current_amount);
    const currentSafe = Number.isFinite(current) ? current : 0;

    const now = opts.now ?? new Date();
    const cycleStartDay = startOfLocalDay(opts.cycleStart);
    const cs = dayNumberFromLocal(cycleStartDay);
    const np = dayNumberFromLocal(opts.nextPayday);
    const today = dayNumberFromLocal(now);
    const cycleDays = Math.max(1, np - cs);

    const known = opts.contributions != null;
    const { net, own } = known
        ? netContributionsSince(goal.id, opts.contributions as GoalContribution[], cycleStartDay)
        : { net: 0, own: 0 };

    const remainingNow = Math.max(0, target - currentSafe);
    const remainingAtStart = Math.min(target, Math.max(0, target - currentSafe + net));

    if (goal.completed_at) {
        // Only a goal FUNDED to completion this cycle keeps its hold.
        const doneDay = parseTargetDay(goal.completed_at);
        if (!known || !doneDay || dayNumberFromLocal(doneDay) < cs || remainingNow > 0) return null;
    }
    if (remainingAtStart <= 0) return null;

    if (goal.plan) {
        // A plan accepted (or re-saved) mid-cycle holds only from that day, so
        // only contributions from that day on count against its hold; earlier
        // ones in the cycle paid for dates the new hold no longer covers.
        const ownFrom = (dayNum: number): number => {
            if (!known) return 0;
            const [y, m, d] = dayKeyFromNumber(dayNum).split('-').map(Number);
            return netContributionsSince(goal.id, opts.contributions as GoalContribution[], new Date(y, m - 1, d)).own;
        };
        return cyclePlanHold(goal, goal.plan, {
            priority: opts.priority, cs, np, today, cycleDays, remainingNow, remainingAtStart, own, ownFrom,
        });
    }

    const due = parseTargetDay(goal.target_date);
    if (!due) return null;
    const dueDay = dayNumberFromLocal(due);
    if (dueDay < cs) return null;

    const created = parseTargetDay(goal.created_at ?? null);
    const holdStart = Math.max(cs, created ? Math.min(dayNumberFromLocal(created), today) : cs);

    const windowDays = dueDay - holdStart;              // N: saving days available
    if (windowDays < 1) return null;
    const overlapDays = Math.min(np, dueDay) - holdStart; // O: of those, inside this cycle
    if (overlapDays < 1) return null;

    const fraction = Math.min(1, overlapDays / windowDays);
    const weight = PRIORITY_RESERVE_WEIGHTS[opts.priority];
    const holdTotal = weight * remainingAtStart * fraction;

    return {
        goalId: goal.id,
        name: goal.name ?? null,
        priority: opts.priority,
        // Days from today to the target day. May be <= 0 for a goal that fell
        // due mid-cycle (it stays held until the cycle ends).
        daysLeft: dueDay - today,
        remaining: remainingNow,
        requiredPerDay: remainingAtStart / windowDays,
        weight,
        reservedPerDay: holdTotal / cycleDays,
        holdTotal,
        remainingAtCycleStart: remainingAtStart,
        contributedThisCycle: own,
        holdFraction: fraction,
    };
}

// ── Accepted plans (see ReservableGoal.plan) ────────────────────────────────

/** Per-day path: the plan's amount spread over its cadence, never more than remaining. */
function planReserveLine(
    goal: ReservableGoal,
    plan: ReservablePlan,
    remaining: number,
    priority: GoalPriority,
    now: Date,
): GoalReserveLine | null {
    const days = cadenceDays(plan.cadence);
    const amount = Number(plan.amount);
    if (days == null || !Number.isFinite(amount) || amount <= 0) return null;
    const perDay = Math.min(amount, remaining) / days;
    return {
        goalId: goal.id,
        name: goal.name ?? null,
        priority,
        daysLeft: daysUntilTarget(goal.target_date, now) ?? 0,
        remaining,
        requiredPerDay: perDay,
        weight: 1,
        reservedPerDay: perDay,
    };
}

/**
 * Cycle path: hold the plan's contributions that fall due in this cycle,
 * counted from the later of cycle start and the plan's acceptance day, up to
 * (not including) payday — capped at what was still needed at cycle start.
 * Contributions made mid-cycle do not move the hold (same as R0 above); the
 * cash side releases the funded part.
 */
function cyclePlanHold(
    goal: ReservableGoal,
    plan: ReservablePlan,
    c: {
        priority: GoalPriority;
        cs: number; np: number; today: number; cycleDays: number;
        remainingNow: number; remainingAtStart: number; own: number;
        ownFrom: (dayNum: number) => number;
    },
): GoalReserveLine | null {
    const amount = Number(plan.amount);
    if (!plan.firstDueDate || !Number.isFinite(amount) || amount <= 0) return null;
    const acceptedNum = parseTargetDay(plan.acceptedDay);
    const holdStart = Math.max(c.cs, acceptedNum ? Math.min(dayNumberFromLocal(acceptedNum), c.today) : c.cs);
    const dates = contributionDatesInWindow(
        plan.firstDueDate, plan.cadence, dayKeyFromNumber(holdStart), dayKeyFromNumber(c.np),
    );
    if (dates.length === 0) return null;
    const holdTotal = Math.min(c.remainingAtStart, amount * dates.length);
    if (holdTotal <= 0) return null;
    return {
        goalId: goal.id,
        name: goal.name ?? null,
        priority: c.priority,
        daysLeft: (() => {
            const due = parseTargetDay(goal.target_date);
            return due ? dayNumberFromLocal(due) - c.today : 0;
        })(),
        remaining: c.remainingNow,
        requiredPerDay: holdTotal / c.cycleDays,
        weight: 1,
        reservedPerDay: holdTotal / c.cycleDays,
        holdTotal,
        remainingAtCycleStart: c.remainingAtStart,
        contributedThisCycle: holdStart > c.cs ? c.ownFrom(holdStart) : c.own,
        holdFraction: 1,
    };
}

export interface CycleGoalHoldInputs {
    goals: ReservableGoal[] | null | undefined;
    viewerPrefs?: Map<string, GoalPriority> | Record<string, GoalPriority>;
    contributions?: GoalContribution[] | null;
    cycleStart: Date;
    /** Exclusive end of the cycle (the payday). */
    nextPayday: Date;
    now?: Date;
    homeCurrency?: string | null;
    /**
     * The whole-cycle money the hold is capped against, i.e. cycleBudget −
     * upcoming bills (or, for a no-budget cash user, start-of-day cash − bills).
     * Total hold ≤ GOAL_RESERVE_MAX_FRACTION × this. null/undefined = uncapped.
     */
    capBasis?: number | null;
}

/**
 * The whole-cycle hold across every qualifying target, capped at
 * GOAL_RESERVE_MAX_FRACTION of `capBasis`. Per-day fields on the result are
 * totals ÷ cycleDays.
 */
export function deriveCycleGoalHold(inputs: CycleGoalHoldInputs): GoalReserveResult {
    const cycleDays = Math.max(1,
        calendarDaysBetween(startOfLocalDay(inputs.cycleStart), startOfLocalDay(inputs.nextPayday)));
    const empty: GoalReserveResult = {
        requestedPerDay: 0, appliedPerDay: 0, capPerDay: Infinity, capped: false, lines: [],
        basis: 'cycle', requestedTotal: 0, appliedTotal: 0, capTotal: Infinity, cycleDays, holdScale: 1,
    };
    const goals = inputs.goals ?? [];
    if (goals.length === 0) return empty;

    const now = inputs.now ?? new Date();
    const lines: GoalReserveLine[] = [];
    for (const goal of goals) {
        const line = cycleHoldForGoal(goal, {
            priority: resolveGoalPriority(goal, inputs.viewerPrefs),
            cycleStart: inputs.cycleStart,
            nextPayday: inputs.nextPayday,
            now,
            homeCurrency: inputs.homeCurrency,
            contributions: inputs.contributions,
        });
        if (line) lines.push(line);
    }
    if (lines.length === 0) return empty;

    lines.sort((a, b) => (b.holdTotal ?? 0) - (a.holdTotal ?? 0));
    const requestedTotal = lines.reduce((sum, l) => sum + (l.holdTotal ?? 0), 0);

    const basis = inputs.capBasis;
    const capTotal = basis == null || !Number.isFinite(Number(basis))
        ? Infinity
        : Math.max(0, Number(basis)) * GOAL_RESERVE_MAX_FRACTION;
    const appliedTotal = Math.min(requestedTotal, capTotal);

    return {
        requestedPerDay: requestedTotal / cycleDays,
        appliedPerDay: appliedTotal / cycleDays,
        capPerDay: capTotal / cycleDays,
        // Sub-penny overshoot is float noise, not a binding cap.
        capped: requestedTotal - capTotal > 0.005,
        lines,
        basis: 'cycle',
        requestedTotal,
        appliedTotal,
        capTotal,
        cycleDays,
        holdScale: requestedTotal > 0 ? appliedTotal / requestedTotal : 1,
    };
}

/**
 * Total priority-weighted daily reservation across every qualifying target.
 * LEGACY per-day model — still used by stretch mode and by the create-target
 * flow's reachability maths; budget mode uses deriveCycleGoalHold.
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

// ── Per-goal HELD pace (what the engine actually holds, after the cap) ────────

/**
 * Each goal's per-day hold AFTER the cap, keyed by goal id, for anything that
 * QUOTES a goal's pace to the user or the model (Atlas / Solon "days to goal").
 *
 * `lines[i].reservedPerDay` (and, in cycle mode, `holdTotal`) is what the goal
 * ASKS for, BEFORE the cap. The engine takes off only `appliedTotal` /
 * `appliedPerDay`, so quoting the raw line overstates the hold whenever the cap
 * binds (a £3,000 target against a small cap basis reads as £100/day held while
 * the headline loses £10/day). This applies the engine's own scale:
 *
 *   cycle:  holdTotal × holdScale ÷ max(1, cycleDays)   (holdScale = applied ÷ requested)
 *   daily:  reservedPerDay × (appliedPerDay ÷ requestedPerDay)   (1 when nothing requested)
 *
 * The values therefore sum to the engine's applied per-day hold (up to float
 * rounding). It ignores the opt-out (profiles.sts_reserve_basis = false): the
 * engine still reports the targets' ask then, but holds none of it, and the
 * cash-side limit budget mode adds on top of the cap; callers go through
 * goalHoldPerDayForAtlas, which applies both.
 */
export function heldPerDayByGoal(reserve: GoalReserveResult): Record<string, number> {
    const held: Record<string, number> = {};
    if (reserve.basis === 'cycle') {
        const cycleDays = Math.max(1, reserve.cycleDays ?? 1);
        const scale = reserve.holdScale ?? 1;
        for (const line of reserve.lines) {
            const total = line.holdTotal ?? line.reservedPerDay * cycleDays;
            held[line.goalId] = (total * scale) / cycleDays;
        }
        return held;
    }
    const scale = reserve.requestedPerDay > 0 ? reserve.appliedPerDay / reserve.requestedPerDay : 1;
    for (const line of reserve.lines) held[line.goalId] = line.reservedPerDay * scale;
    return held;
}

/**
 * The slice of a safe-to-spend result the Atlas helper reads: the goal reserve
 * (for the per-goal split) and `goalHoldToday` (what the allowance REALLY loses).
 * Structural, so lib/goalReserve.ts does not import the engine that imports it.
 */
export interface AtlasGoalHoldSource {
    goalReserve: GoalReserveResult;
    /** The engine's `goalHoldToday`: allowanceBeforeGoalHold - dailyAllowance,
     *  floored at 0 (budget AND stretch mode; see lib/safeToSpend.ts). */
    goalHoldToday?: number | null;
}

/** Below this a difference is float noise, not a real hold (pounds per day). */
const HELD_PER_DAY_EPSILON = 1e-9;

/**
 * The `goal_hold_per_day` map for an Atlas / Solon model context, or undefined
 * when there is no held pace to quote: no engine result (runway user, or the
 * safe-to-spend inputs never loaded), or the user opted out of reserving
 * (`reserveForTargets === false`: the engine reports the ask but holds none of
 * it). Both context builders (lib/atlasContext.ts for voice, the text chat in
 * app/assistant/[id].tsx) call this so they can never gate it differently.
 *
 * The per-goal split is `heldPerDayByGoal` (the cap-scaled hold), then limited to
 * what the engine really takes off the headline. Budget mode also limits the
 * hold on the CASH side (only the unfunded part, never more than half the stable
 * cash basis) and floors the allowance at 0, so the reduction the user sees
 * (`goalHoldToday`) can be smaller than the cap-scaled hold: £60 of cash and a
 * £600 cycle hold take £1/day off, not £20. When the map sums to more than
 * `goalHoldToday` every goal is scaled down together so it sums to exactly that;
 * it is never scaled UP (mid-cycle `goalHoldToday` is ordinarily larger than the
 * stable pace, and the pace is what a goal is funded at). A `goalHoldToday` of 0
 * with goals gives 0 for each, which gemini_v2 reads as "no pace" (null days).
 * Stretch mode's `goalHoldToday` is the applied per-day haircut itself, so the
 * map passes through unchanged there. A result with no usable `goalHoldToday`
 * keeps the cap-scaled map.
 */
export function goalHoldPerDayForAtlas(
    result: AtlasGoalHoldSource | null | undefined,
    reserveForTargets: boolean,
): Record<string, number> | undefined {
    if (!result || !result.goalReserve || !reserveForTargets) return undefined;
    const held = heldPerDayByGoal(result.goalReserve);

    const today = result.goalHoldToday;
    if (typeof today !== 'number' || !Number.isFinite(today)) return held;
    const actual = today < HELD_PER_DAY_EPSILON ? 0 : today;

    const total = Object.values(held).reduce((sum, v) => sum + v, 0);
    if (!(total > actual + HELD_PER_DAY_EPSILON)) return held;

    const scale = actual / total;
    for (const id of Object.keys(held)) held[id] = held[id] * scale;
    return held;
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
