// lib/wishlistProjection.ts
//
// THE reality check: "you want a £500 watch in 2 months — can you actually get
// there, and if not, what CAN you get?"
//
// This is the module that is allowed to tell the user no. Everything here
// exists to produce ONE honest number — what a target will realistically hold
// on its date — and to never round it up.
//
// ── Why this is separate from lib/goalReserve.ts ─────────────────────────────
//
// goalReserve answers "how much of TODAY does this target claim?" — a per-day
// reservation taken off the daily allowance so the headline stops offering
// money a deadline needs. This module answers the inverse, forward question:
// "given every other thing I am committed to, where does THIS target actually
// land on its date?"
//
// They share one rule and must never disagree about it: priority is a weight,
// and the weights are 1 : 0.5 : 0.2 (see `weights` below). That ratio is passed
// in rather than hard-coded so the two modules can be handed the SAME constant
// once they meet — see the note on DEFAULT_TARGET_PRIORITY_WEIGHT.
//
// ── The model ────────────────────────────────────────────────────────────────
//
// Savings capacity is income minus planned spending: whatever the budget does
// not claim is what can go into targets. That pot is then shared out day by day
// across every target still competing for it, in proportion to priority weight,
// with two corrections that matter:
//
//   * a target never takes more than it still needs (`remaining`), and the
//     surplus is REDISTRIBUTED to the others — so finishing a cheap high-
//     priority target early genuinely accelerates everything behind it, which
//     is what actually happens in a real month;
//   * a target stops competing once its own date has passed, freeing its share.
//
// Simulating day by day rather than closing the form is deliberate: the
// redistribution above changes the split every time a target completes or
// expires, and a closed-form split would quietly assume the mix never changes —
// overstating what the focus target receives, which is the one direction this
// module must never err in.
//
// Pure — no React, no react-native, no supabase — so every rule is unit-testable
// (see __tests__/wishlistProjection.test.ts).

import { coerceGoalPriority, type GoalPriority } from './goalPriority';

/**
 * Priority → share of the daily savings pot.
 *
 * MUST stay numerically identical to the weights in lib/goalReserve.ts: a HIGH
 * target that reserves twice a MEDIUM one's money today cannot be projected to
 * receive some other ratio tomorrow, or the "what you can reach" number and the
 * "what today costs you" number would be telling the user two different stories
 * about the same priority setting.
 *
 * Passed as a parameter (not read directly) so that when goalReserve lands on
 * the same branch the two can be collapsed onto one exported constant without
 * touching this module's logic. See the PR body.
 */
export const DEFAULT_TARGET_PRIORITY_WEIGHT: Readonly<Record<GoalPriority, number>> = {
    high: 1,
    medium: 0.5,
    low: 0.2,
};

/** Mean Gregorian month. Using 30 here would overstate a 2-month projection by
 *  roughly 1.5%, which is exactly the sort of quiet optimism this file exists
 *  to avoid. */
const DAYS_PER_MONTH = 30.436875;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Simulation ceiling. Five years of daily steps is ~1,826 iterations — trivial
 *  to run, and far beyond any horizon a user meaningfully plans a purchase on.
 *  A target dated past this is reported against the ceiling rather than looping
 *  unbounded on a fat-fingered year. */
const MAX_HORIZON_DAYS = 1826;

/** Money is compared at penny scale; anything under this is float noise from the
 *  daily division, not a real shortfall. Without it a target that lands exactly
 *  on its number reports a £0.0000001 gap and renders as "not reachable". */
const EPSILON = 0.005;

export interface ProjectionTarget {
    id: string;
    /** 'high' | 'medium' | 'low'. Anything unrecognised degrades to medium. */
    priority?: string | null;
    targetAmount: number;
    currentAmount: number;
    /** ISO date, or null for an open-ended target. Undated targets still
     *  COMPETE for the pot — they just never stop competing. */
    targetDate?: string | Date | null;
}

export interface TargetProjection {
    /** Will this target hold its full price on its date? */
    reachable: boolean;
    /** What the target will realistically hold on its date, including whatever
     *  is already in it. THE number the UI must show when reachable is false. */
    projectedAmount: number;
    /** The asking price (target_amount), unchanged. */
    targetAmount: number;
    /** targetAmount − projectedAmount, floored at 0. The gap, never hidden. */
    shortfall: number;
    /** Whole days from today to the target date. 0 when the date is today or
     *  in the past; null when the target has no date. */
    daysUntil: number | null;
    /** What it would take PER DAY, from today, to actually land on the date —
     *  the "per-day cost" shown when the target IS reachable. null when undated. */
    perDayNeeded: number | null;
    /** What priority weighting actually gives this target per day, given
     *  everything else competing. Compare against perDayNeeded to see the gap
     *  as a rate rather than a lump. */
    perDayAllocated: number;
    /** How many days from today until the target would reach its FULL price at
     *  the allocated rate — i.e. when the user could actually have it. null when
     *  it never gets there inside MAX_HORIZON_DAYS (capacity is zero, or the
     *  target is starved by higher-priority competition). */
    daysUntilAffordable: number | null;
    /**
     * Why the projection is what it is — drives the copy, and keeps "we don't
     * know" from being rendered as "you can't".
     *
     *   'ok'              — a real projection was computed.
     *   'unknown_capacity'— income or budget is missing, so savings capacity is
     *                       genuinely unknown. The UI must say so rather than
     *                       show a £0 projection as if it were a verdict.
     *   'no_capacity'     — capacity is known and is zero or negative: the
     *                       budget already claims everything that comes in.
     */
    basis: 'ok' | 'unknown_capacity' | 'no_capacity';
}

export interface CapacityProfile {
    monthly_income?: number | string | null;
    monthly_budget?: number | string | null;
}

/**
 * Money available per month for targets = income − planned spending.
 *
 * Returns null — NOT zero — when either side is unknown. The difference matters
 * more than it looks: a null renders as "set your income and we'll tell you",
 * whereas a zero renders as "you cannot afford this", and asserting the second
 * on the strength of an empty profile field would be the app lying with
 * confidence. Every caller must branch on null before showing a verdict.
 *
 * A negative result (budget exceeds income) clamps to 0: the user is already
 * overcommitted, so the honest projection is "nothing spare", not a negative
 * savings rate that would run the simulation backwards.
 */
export function deriveMonthlySavingsCapacity(
    profile: CapacityProfile | null | undefined,
): number | null {
    if (!profile) return null;

    const income = Number(profile.monthly_income);
    const budget = Number(profile.monthly_budget);

    if (!Number.isFinite(income) || income <= 0) return null;
    // A zero/absent budget is not "spends nothing" — it is "hasn't told us".
    // Treating it as zero would project the user's ENTIRE income into targets.
    if (!Number.isFinite(budget) || budget <= 0) return null;

    return Math.max(0, income - budget);
}

function startOfLocalDay(value: Date): Date {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

/** Parse a target date to a local calendar day. Takes the leading 'YYYY-MM-DD'
 *  of a string (date-only columns AND toISOString()-stored timestamps) and
 *  builds from parts — the same rule lib/safeToSpend.ts applies to billing
 *  dates, so a deadline can never be pushed onto a different calendar day by
 *  the reader's UTC offset. */
function parseTargetDay(value: string | Date | null | undefined): Date | null {
    if (!value) return null;
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? null : startOfLocalDay(value);
    }
    const leading = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (leading) return new Date(Number(leading[1]), Number(leading[2]) - 1, Number(leading[3]));
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : startOfLocalDay(parsed);
}

function remainingOf(t: ProjectionTarget): number {
    const target = Number(t.targetAmount) || 0;
    const current = Number(t.currentAmount) || 0;
    return Math.max(0, target - current);
}

export interface ProjectTargetOptions {
    /** From deriveMonthlySavingsCapacity. null = unknown → basis 'unknown_capacity'. */
    monthlySavingsCapacity: number | null;
    /** EVERY target competing for the pot, including the focus one. */
    targets: ProjectionTarget[];
    /** Which target the answer is about. Must appear in `targets`. */
    focusId: string;
    now?: Date;
    /** Defaults to DEFAULT_TARGET_PRIORITY_WEIGHT. */
    weights?: Readonly<Record<GoalPriority, number>>;
}

/**
 * Where does the focus target actually land on its date?
 *
 * The whole point of the feature: run every target forward together, in
 * competition, and report the focus target's honest position — never the
 * flattering one it would reach if it were the only thing the user wanted.
 */
export function projectTarget(opts: ProjectTargetOptions): TargetProjection {
    const {
        monthlySavingsCapacity,
        targets,
        focusId,
        now = new Date(),
        weights = DEFAULT_TARGET_PRIORITY_WEIGHT,
    } = opts;

    const focus = targets.find((t) => t.id === focusId);
    const focusTargetAmount = Math.max(0, Number(focus?.targetAmount) || 0);
    const focusCurrent = Math.max(0, Number(focus?.currentAmount) || 0);

    const today = startOfLocalDay(now);
    const focusDue = parseTargetDay(focus?.targetDate);
    const daysUntil = focusDue
        ? Math.max(0, Math.round((focusDue.getTime() - today.getTime()) / MS_PER_DAY))
        : null;

    const focusRemaining = Math.max(0, focusTargetAmount - focusCurrent);
    const perDayNeeded = daysUntil === null
        ? null
        : (daysUntil <= 0 ? focusRemaining : focusRemaining / daysUntil);

    // ── Early exits that must not be dressed up as projections ───────────────

    // Focus target isn't in the list — nothing honest can be said about what it
    // competes against, so report the unknown. Checked FIRST: a missing focus
    // reads as targetAmount 0, which would otherwise satisfy the already-funded
    // exit below and return a confident "reachable" about a target that does
    // not exist.
    if (!focus) {
        return {
            reachable: false,
            projectedAmount: 0,
            targetAmount: 0,
            shortfall: 0,
            daysUntil,
            perDayNeeded,
            perDayAllocated: 0,
            daysUntilAffordable: null,
            basis: 'unknown_capacity',
        };
    }

    // Unknown capacity is NOT a verdict. Report what we know (the price, the
    // date, what it would take per day) and let the UI ask for the missing
    // input rather than inventing a shortfall.
    if (monthlySavingsCapacity == null) {
        return {
            reachable: false,
            projectedAmount: focusCurrent,
            targetAmount: focusTargetAmount,
            shortfall: focusRemaining,
            daysUntil,
            perDayNeeded,
            perDayAllocated: 0,
            daysUntilAffordable: null,
            basis: 'unknown_capacity',
        };
    }

    // Already funded — reachable regardless of capacity, date, or competition.
    // Checked before the capacity floor so a finished target never reads as
    // "no capacity, can't get there" when the user already has the money.
    if (focusRemaining <= EPSILON) {
        return {
            reachable: true,
            projectedAmount: focusCurrent,
            targetAmount: focusTargetAmount,
            shortfall: 0,
            daysUntil,
            perDayNeeded,
            perDayAllocated: 0,
            daysUntilAffordable: 0,
            basis: 'ok',
        };
    }

    if (monthlySavingsCapacity <= 0) {
        return {
            reachable: false,
            projectedAmount: focusCurrent,
            targetAmount: focusTargetAmount,
            shortfall: focusRemaining,
            daysUntil,
            perDayNeeded,
            perDayAllocated: 0,
            daysUntilAffordable: null,
            basis: 'no_capacity',
        };
    }

    // ── The simulation ───────────────────────────────────────────────────────

    const dailyCapacity = monthlySavingsCapacity / DAYS_PER_MONTH;

    // Local mutable ledger. Undated targets carry a null due date and therefore
    // compete forever — correct: an open-ended goal the user is still saving into
    // genuinely does keep taking a share of every month.
    const ledger = targets.map((t) => ({
        id: t.id,
        weight: weights[coerceGoalPriority(t.priority)] ?? weights.medium,
        remaining: remainingOf(t),
        due: parseTargetDay(t.targetDate),
    }));
    // Non-null by construction: `focus` was found in `targets` above, and
    // `ledger` is a 1:1 map of it.
    const focusRow = ledger.find((r) => r.id === focusId)!;

    // Always run to the ceiling, not merely to the focus date. Stopping at the
    // deadline would answer "can you make it?" but not the question the user
    // actually asks next — "then WHEN can I have it?" — because a target that
    // misses its date by a month would simply report null. The loop still exits
    // as soon as nothing is competing, so the ceiling costs nothing in the
    // common case. The at-date figure is a snapshot taken on the way past.
    const horizon = MAX_HORIZON_DAYS;

    let focusAllocated = 0;
    let focusAllocatedAtDate = 0;
    let daysUntilAffordable: number | null = focusRow.remaining <= EPSILON ? 0 : null;

    const cursor = new Date(today);
    for (let day = 1; day <= horizon; day++) {
        cursor.setDate(cursor.getDate() + 1);

        // Who is still competing today? A target drops out when it is funded or
        // when its own day has passed — its share then flows to the rest.
        //
        // The FOCUS target is exempt from expiry: its deadline is the thing
        // being judged, not a rule to enforce, so it must keep accumulating past
        // that date for `daysUntilAffordable` to be able to say "you could have
        // it in November instead". This cannot flatter the at-date figure, which
        // is snapshotted at or before `daysUntil`.
        const active = ledger.filter((r) =>
            r.remaining > EPSILON && (r.id === focusId || !r.due || r.due >= cursor));
        if (active.length === 0) break;

        // Share today's pot by weight, capped at what each still needs, and push
        // the capped-off remainder back to the others. Four passes is ample: each
        // pass retires at least one capped target, and a fifth would be chasing
        // sub-penny residue.
        let pot = dailyCapacity;
        let pool = active;
        for (let pass = 0; pass < 4 && pot > EPSILON && pool.length > 0; pass++) {
            const totalWeight = pool.reduce((sum, r) => sum + r.weight, 0);
            if (totalWeight <= 0) break;

            let consumed = 0;
            const next: typeof pool = [];
            for (const row of pool) {
                const share = pot * (row.weight / totalWeight);
                const take = Math.min(share, row.remaining);
                row.remaining -= take;
                consumed += take;
                if (row.id === focusId) focusAllocated += take;
                // Still hungry → eligible for the redistributed remainder.
                if (row.remaining > EPSILON) next.push(row);
            }

            pot -= consumed;
            // Nothing moved (every row full) — stop rather than spin.
            if (consumed <= EPSILON) break;
            pool = next;
        }

        if (daysUntilAffordable === null && focusRow.remaining <= EPSILON) {
            daysUntilAffordable = day;
        }
        // Snapshot what the focus target holds ON its date. Written on EVERY day
        // up to the deadline rather than only when `day === daysUntil`, because
        // the loop legitimately stops early once nothing is left competing — and
        // an equality check would then never fire, reporting a target that
        // finished ahead of schedule as having received nothing at all.
        if (daysUntil === null || day <= daysUntil) {
            focusAllocatedAtDate = focusAllocated;
        }
    }

    // An undated focus target is judged on the whole horizon; a dated one only
    // on what it had accumulated ON its date. Guard: when daysUntil is 0 (due
    // today) the loop never records a snapshot, and nothing can be added today.
    const allocatedByDate = daysUntil === null
        ? focusAllocated
        : (daysUntil <= 0 ? 0 : focusAllocatedAtDate);

    const projectedAmount = Math.min(focusTargetAmount, focusCurrent + allocatedByDate);
    const shortfall = Math.max(0, focusTargetAmount - projectedAmount);

    return {
        reachable: shortfall <= EPSILON,
        projectedAmount,
        targetAmount: focusTargetAmount,
        shortfall,
        daysUntil,
        perDayNeeded,
        perDayAllocated: daysUntil && daysUntil > 0
            ? allocatedByDate / daysUntil
            : allocatedByDate,
        daysUntilAffordable,
        basis: 'ok',
    };
}
