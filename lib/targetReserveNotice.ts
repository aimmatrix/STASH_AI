// lib/targetReserveNotice.ts
//
// What to TELL the user the moment they create a dated target.
//
// Creating a target now silently changes the biggest number on their dashboard
// (lib/goalReserve.ts reserves a priority-weighted slice of every day for it).
// Changing someone's daily spending figure without saying so is the kind of
// thing that reads as a bug, so every create with a date produces one of two
// messages:
//
//   'accepted'    — "we're holding back £X/day for this, here's why, here's
//                    your new daily number."
//   'unreachable' — the target needs more per day than the user can spare.
//                   We do NOT quietly clamp and move on: we say the real
//                   numbers ("you'd need £X/day, you have £Y/day spare"), keep
//                   the target, and offer to work it out with Atlas.
//
// Pure — the decision, the numbers and the i18n keys are all derived here, so
// the modal is a dumb renderer and the whole thing is unit-testable. The Atlas
// seed is built here too, for the same reason the reservation is: the sentence
// Atlas receives must carry the SAME numbers the user just read.

import {
    assessGoalReachability,
    cycleHoldForGoal,
    reserveLineForGoal,
    type GoalReachability,
    type GoalReserveLine,
    type ReservableGoal,
} from './goalReserve';
import type { GoalPriority } from './goalPriority';
import type { StringKey } from '../constants/i18n';

export type TargetReserveOutcome = 'accepted' | 'unreachable';

export interface TargetReserveNotice {
    outcome: TargetReserveOutcome;
    /** The reservation line for this target — the numbers every string below
     *  interpolates. */
    line: GoalReserveLine;
    reachability: GoalReachability;
    /** What we can actually hold back today: the ask, or the spare capacity
     *  when the ask doesn't fit. This is the honest number. */
    appliedPerDay: number;
    /** The daily safe-to-spend the user is left with once this target's
     *  reservation comes off. Never negative. */
    newDailyAllowance: number;
    /** Localisation keys the modal renders. Values are interpolated with
     *  `vars` via fillTemplate. */
    titleKey: StringKey;
    bodyKey: StringKey;
    /** Priority explanation — only present for an accepted target (an
     *  unreachable one has a bigger problem than which band it is in). */
    whyKey: StringKey | null;
    footnoteKey: StringKey | null;
    acceptKey: StringKey;
    atlasKey: StringKey;
    /** Interpolation values, already formatted as money/date strings. */
    vars: Record<string, string>;
    /** Pre-seeded Atlas question, carrying the same numbers the user just saw. */
    atlasSeedKey: StringKey;
}

const WHY_KEY_BY_PRIORITY: Record<GoalPriority, StringKey> = {
    high: 'target_reserve_why_high',
    medium: 'target_reserve_why_medium',
    low: 'target_reserve_why_low',
};

export interface TargetReserveNoticeInputs {
    /** The target that was just created. */
    goal: ReservableGoal;
    priority: GoalPriority;
    /**
     * The daily allowance BEFORE this target's reservation — i.e. what the
     * dashboard was offering a moment ago. null/undefined when there's no
     * budget or income to judge against, which downgrades the flag path to
     * "we can't tell" rather than a false accusation.
     */
    allowancePerDay: number | null | undefined;
    /** What the user's OTHER targets already take off today's figure per day, so
     *  the second ambitious target is judged against what's left. In budget mode
     *  that is their whole-cycle hold ÷ days REMAINING (what the ring actually
     *  deducts), not the stable hold ÷ cycle days. */
    existingReservePerDay?: number;
    /**
     * The pay cycle, in BUDGET mode. When given, the target is quoted the way the
     * dashboard now holds it (audit A2, 2026-09-29): a whole-cycle hold taken out
     * of the pool, so what it takes off TODAY's figure is holdTotal ÷ days
     * remaining — not the legacy remaining ÷ days-to-deadline. Omit in stretch
     * mode (no cycle), which keeps the per-day haircut.
     */
    cycle?: { cycleStart: Date; nextPayday: Date; daysRemaining: number } | null;
    /**
     * What the REAL engine (lib/safeToSpend.ts) shows before and after this target
     * exists — both the headline dailyAllowance, the second with the prospective
     * goal added to the same inputs (moneyFormPulseLoader.previewDailyAllowanceWithGoal).
     * When given, the notice promises THESE numbers: "your new daily" is the
     * post-creation headline and "we're holding back X" is what the target really
     * takes off it. The closed form below cannot see the pool cap (a big target
     * asks for far more than the pool can hold) or the cash limit, and quoted a
     * figure the ring then contradicted (audit 2026-09-29). Omit for the
     * closed-form estimate (no engine figures to hand, e.g. a Runway user or a
     * failed pulse read). For an 'unreachable' outcome the spare/shortfall the
     * modal quotes are re-based on this same gap so they agree with "holding back".
     */
    engine?: { dailyAllowanceBefore: number; dailyAllowanceAfter: number } | null;
    now?: Date;
    homeCurrency?: string | null;
    /**
     * profiles.sts_reserve_basis. Only an explicit `false` counts as opted out.
     * An opted-out user has nothing held back, so the honest notice is no notice:
     * any "£X/day held back, £Y/day left" line, or an Atlas seed that claims a
     * reservation, would be false.
     */
    reserveForTargets?: boolean;
    /** Formats a number as money in the user's currency (e.g. "£12.34"). */
    formatMoney: (amount: number) => string;
    /** Formats the target date for display (e.g. "28 Aug"). */
    formatDate: (iso: string) => string;
}

/**
 * Build the create-time notice, or null when there is nothing to say — an
 * undated, already-funded or otherwise non-reserving target changes no numbers,
 * so interrupting the user would be noise.
 */
export function buildTargetReserveNotice(
    inputs: TargetReserveNoticeInputs,
): TargetReserveNotice | null {
    if (inputs.reserveForTargets === false) return null;
    let line = inputs.cycle
        ? cycleHoldForGoal(inputs.goal, {
            priority: inputs.priority,
            cycleStart: inputs.cycle.cycleStart,
            nextPayday: inputs.cycle.nextPayday,
            now: inputs.now,
            homeCurrency: inputs.homeCurrency,
        })
        : reserveLineForGoal(inputs.goal, {
            priority: inputs.priority,
            now: inputs.now,
            homeCurrency: inputs.homeCurrency,
        });
    if (!line || line.reservedPerDay <= 0) return null;
    if (inputs.cycle && line.holdTotal != null) {
        // The quoted per-day figure is what comes off TODAY's allowance: the
        // whole-cycle hold spread over the days that are left (the ring's own
        // deduction), so "£X/day" and "your new daily number" agree with it.
        line = { ...line, reservedPerDay: line.holdTotal / Math.max(1, inputs.cycle.daysRemaining) };
    }

    let reachability = assessGoalReachability({
        line,
        allowancePerDay: inputs.allowancePerDay,
        existingReservePerDay: inputs.existingReservePerDay,
    });

    // "unknown" (no budget/income set) is treated as accepted: we reserve what
    // the target asks and say so. Telling a user with no budget that their
    // target is unreachable would be a guess dressed as a fact.
    const outcome: TargetReserveOutcome = reachability.reachable ? 'accepted' : 'unreachable';

    const eng = inputs.engine;
    const engineKnown = !!eng
        && Number.isFinite(eng.dailyAllowanceBefore)
        && Number.isFinite(eng.dailyAllowanceAfter);

    const appliedPerDay = engineKnown
        // What this target REALLY takes off the day's figure.
        ? Math.max(0, eng!.dailyAllowanceBefore - eng!.dailyAllowanceAfter)
        : outcome === 'accepted'
            ? line.reservedPerDay
            : reachability.sparePerDay;

    // An unreachable notice says BOTH "you can spare {spare} a day" and "we're
    // holding back {amount} a day — everything you can spare". With the engine's
    // own gap as {amount}, {spare} must be that same figure (it was the closed
    // form's cap estimate), or one screen quotes two numbers for one thing.
    if (engineKnown && outcome === 'unreachable') {
        reachability = {
            ...reachability,
            sparePerDay: appliedPerDay,
            shortfallPerDay: Math.max(0, reachability.neededPerDay - appliedPerDay),
        };
    }

    // null/undefined = "no budget or income to judge against". Number(null) is 0,
    // which would read as a known £0 allowance and print a "new daily" of £0.00.
    const allowanceKnown = inputs.allowancePerDay != null && Number.isFinite(Number(inputs.allowancePerDay));
    const allowance = allowanceKnown ? Number(inputs.allowancePerDay) : NaN;
    // The allowance passed in is BEFORE every hold, so other targets' claims
    // come off it too — otherwise the modal promised a figure the ring would not
    // show as soon as a second target existed. With the engine's own figure the
    // promise IS the post-creation headline.
    const newDailyAllowance = engineKnown
        ? Math.max(0, eng!.dailyAllowanceAfter)
        : Number.isFinite(allowance)
            ? Math.max(0, allowance - Math.max(0, Number(inputs.existingReservePerDay) || 0) - appliedPerDay)
            : 0;

    const money = inputs.formatMoney;
    const vars: Record<string, string> = {
        goal: (inputs.goal.name ?? '').trim() || 'this target',
        target: money(Number(inputs.goal.target_amount) || 0),
        remaining: money(line.remaining),
        date: typeof inputs.goal.target_date === 'string' ? inputs.formatDate(inputs.goal.target_date) : '',
        days: String(line.daysLeft),
        // What we hold back per day, and what the deadline truly costs per day.
        // Both are shown for an unreachable target — the gap between them IS
        // the message.
        amount: money(appliedPerDay),
        needed: money(line.requiredPerDay),
        weighted: money(line.reservedPerDay),
        spare: money(reachability.sparePerDay),
        gap: money(reachability.shortfallPerDay),
        daily: money(newDailyAllowance),
    };

    if (outcome === 'unreachable') {
        return {
            outcome,
            line,
            reachability,
            appliedPerDay,
            newDailyAllowance,
            titleKey: 'target_reserve_flag_title',
            bodyKey: 'target_reserve_flag_body',
            whyKey: null,
            footnoteKey: 'target_reserve_flag_note',
            acceptKey: 'target_reserve_flag_accept',
            atlasKey: 'target_reserve_flag_cta',
            atlasSeedKey: 'target_reserve_atlas_seed_flag',
            vars,
        };
    }

    return {
        outcome,
        line,
        reachability,
        appliedPerDay,
        newDailyAllowance,
        titleKey: 'target_reserve_title',
        bodyKey: 'target_reserve_body',
        whyKey: WHY_KEY_BY_PRIORITY[line.priority],
        footnoteKey: Number.isFinite(allowance) || engineKnown ? 'target_reserve_new_daily' : null,
        acceptKey: 'target_reserve_accept',
        atlasKey: 'target_reserve_talk_atlas',
        atlasSeedKey: 'target_reserve_atlas_seed_ok',
        vars,
    };
}
