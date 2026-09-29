// lib/goalPriority.ts
//
// Goal priority — High / Medium / Low — and everything it is allowed to change.
//
// Priority is deliberately NOT a cosmetic label. It decides:
//   1. which goal spare money is offered to first  (pickSpareMoneyGoal)
//   2. what order goals render in                   (compareGoalsForDisplay)
//   3. how often a goal may nudge the user          (goalNudgeIntervalDays)
//   4. whether a slipping deadline is worth a card  (assessGoalPace)
//
// Pure — no React, no react-native, no supabase — so every rule above is
// unit-testable on its own (see __tests__/goalPriority.test.ts). Storage lives
// in two places (goals.priority for owned goals, goal_member_prefs for shared
// ones); `resolveGoalPriority` is the single reader so no caller branches.

export type GoalPriority = 'high' | 'medium' | 'low';

export const DEFAULT_GOAL_PRIORITY: GoalPriority = 'medium';

/** Display order, highest first. Drives the segmented control and sorting. */
export const GOAL_PRIORITIES: GoalPriority[] = ['high', 'medium', 'low'];

/** Lower rank sorts first. */
const PRIORITY_RANK: Record<GoalPriority, number> = { high: 0, medium: 1, low: 2 };

export const GOAL_PRIORITY_EMOJI: Record<GoalPriority, string> = {
    high: '🔥',
    medium: '⚖️',
    low: '🌱',
};

export function isGoalPriority(value: unknown): value is GoalPriority {
    return value === 'high' || value === 'medium' || value === 'low';
}

/** Anything unrecognised (null, legacy row, bad cast) degrades to medium. */
export function coerceGoalPriority(value: unknown): GoalPriority {
    return isGoalPriority(value) ? value : DEFAULT_GOAL_PRIORITY;
}

/**
 * The fields this module needs from a goal. Structural rather than the full
 * `Goal` from useGoals so callers that select a handful of columns (AI context,
 * dashboard tiles) don't have to fabricate the rest.
 */
export interface PriorityGoalInput {
    id: string;
    priority?: string | null;
    is_shared?: boolean | null;
    target_amount?: number | null;
    current_amount?: number | null;
    target_date?: string | null;
}

/**
 * What a READ of priority needs. `id` is only used to look up a shared goal's
 * viewer pref, so context payloads that have already resolved the priority (and
 * dropped the id) can still be ordered.
 */
export type PriorityReadInput = Omit<PriorityGoalInput, 'id'> & { id?: string };

/**
 * The one true read of a goal's priority for the current viewer.
 *
 * Shared goals answer from the viewer's `goal_member_prefs` row — importance is
 * personal, and non-owners cannot write the shared row anyway. Owned, non-shared
 * goals answer from `goals.priority`. Missing either way → medium.
 *
 * `viewerPrefs` maps goal_id → priority; pass an empty map when prefs haven't
 * been loaded (the goal simply reads as medium rather than throwing).
 */
export function resolveGoalPriority(
    goal: PriorityReadInput,
    viewerPrefs?: Map<string, GoalPriority> | Record<string, GoalPriority>,
): GoalPriority {
    if (goal.is_shared) {
        const pref = goal.id === undefined
            ? undefined
            : viewerPrefs instanceof Map
                ? viewerPrefs.get(goal.id)
                : viewerPrefs?.[goal.id];
        if (isGoalPriority(pref)) return pref;
        // A shared goal with no pref row falls back to the row's own value so a
        // goal the viewer created (then shared) keeps the priority they picked.
        return coerceGoalPriority(goal.priority);
    }
    return coerceGoalPriority(goal.priority);
}

/** Where a shared goal's priority is written: prefs table vs the goal row. */
export function priorityStorageFor(goal: PriorityGoalInput): 'member_prefs' | 'goal_row' {
    return goal.is_shared ? 'member_prefs' : 'goal_row';
}

// ── Ordering ─────────────────────────────────────────────────────────────────

/**
 * High → Medium → Low. Returns 0 within a band so `Array#sort` (stable in every
 * engine we ship on) preserves the caller's existing order inside each band —
 * the goals list keeps its recency ordering, it just gets grouped.
 */
export function compareGoalsByPriority(a: GoalPriority, b: GoalPriority): number {
    return PRIORITY_RANK[a] - PRIORITY_RANK[b];
}

export function sortGoalsByPriority<T extends PriorityGoalInput>(
    goals: T[],
    viewerPrefs?: Map<string, GoalPriority>,
): T[] {
    return [...goals].sort((a, b) => compareGoalsByPriority(
        resolveGoalPriority(a, viewerPrefs),
        resolveGoalPriority(b, viewerPrefs),
    ));
}

/** Sort key for a goal's date: undated / unparseable goals answer NaN. */
function dueTimeOf(goal: PriorityReadInput): number {
    if (!goal.target_date) return NaN;
    return new Date(goal.target_date).getTime();
}

/**
 * THE display order for goals, on every surface that ranks them (goals list,
 * dashboard top goal, Atlas / whisper context):
 *
 *   priority band (High → Medium → Low)
 *   → nearest target date first (dated before undated)
 *   → the "Top goal" star
 *   → otherwise 0, so a stable sort keeps the caller's incoming order.
 *
 * Why band first: it is the only rule under which "High" is actually visible on
 * a list of dated goals. Date-first would order every dated goal by day and make
 * the High/Medium/Low choice invisible. Nothing is lost for urgent things,
 * because a new goal dated within 8 weeks defaults to High
 * (defaultGoalPriority), so near-dated goals still land on top.
 *
 * The star never jumps a band: priority is the stronger, more recent statement.
 */
export function compareGoalsForDisplay(
    a: PriorityReadInput & { is_top_goal?: boolean | null },
    b: PriorityReadInput & { is_top_goal?: boolean | null },
    viewerPrefs?: Map<string, GoalPriority>,
): number {
    const byBand = compareGoalsByPriority(
        resolveGoalPriority(a, viewerPrefs),
        resolveGoalPriority(b, viewerPrefs),
    );
    if (byBand !== 0) return byBand;

    const aDue = dueTimeOf(a);
    const bDue = dueTimeOf(b);
    const aDated = Number.isFinite(aDue);
    const bDated = Number.isFinite(bDue);
    if (aDated !== bDated) return aDated ? -1 : 1;
    if (aDated && bDated && aDue !== bDue) return aDue - bDue;

    return Number(!!b.is_top_goal) - Number(!!a.is_top_goal);
}

export function sortGoalsForDisplay<T extends PriorityReadInput & { is_top_goal?: boolean | null }>(
    goals: T[],
    viewerPrefs?: Map<string, GoalPriority>,
): T[] {
    return [...goals].sort((a, b) => compareGoalsForDisplay(a, b, viewerPrefs));
}

// ── Spare-money routing ──────────────────────────────────────────────────────

const MS_PER_WEEK = 1000 * 60 * 60 * 24 * 7;

function remainingOf(goal: PriorityGoalInput): number {
    return Math.max(0, (Number(goal.target_amount) || 0) - (Number(goal.current_amount) || 0));
}

function isUnderfunded(goal: PriorityGoalInput): boolean {
    return (Number(goal.target_amount) || 0) > 0 && remainingOf(goal) > 0;
}

/**
 * Which goal should spare money be offered to?
 *
 * Highest priority band that still has an underfunded goal wins outright — a
 * HIGH goal beats a MEDIUM one even if the MEDIUM one is due sooner, which is
 * the whole point of the feature. Ties inside a band go to the nearest deadline
 * (an undated goal is never more urgent than a dated one); if neither has a
 * date, the goal closest to completion wins, so spare money finishes something.
 *
 * Returns null when nothing is underfunded.
 */
export function pickSpareMoneyGoal<T extends PriorityGoalInput>(
    goals: T[],
    viewerPrefs?: Map<string, GoalPriority>,
): T | null {
    const candidates = goals.filter(isUnderfunded);
    if (candidates.length === 0) return null;

    return candidates.reduce((best, goal) => {
        const byBand = compareGoalsByPriority(
            resolveGoalPriority(goal, viewerPrefs),
            resolveGoalPriority(best, viewerPrefs),
        );
        if (byBand !== 0) return byBand < 0 ? goal : best;

        const goalDue = goal.target_date ? new Date(goal.target_date).getTime() : NaN;
        const bestDue = best.target_date ? new Date(best.target_date).getTime() : NaN;
        const goalDated = Number.isFinite(goalDue);
        const bestDated = Number.isFinite(bestDue);

        if (goalDated && bestDated) return goalDue < bestDue ? goal : best;
        if (goalDated !== bestDated) return goalDated ? goal : best;

        return remainingOf(goal) < remainingOf(best) ? goal : best;
    });
}

// ── Nudge cadence ────────────────────────────────────────────────────────────

/**
 * Minimum days between goal-related PROMPTS ("add to this goal?").
 *
 * LOW returns null — a low-priority goal never prompts. It still *celebrates*
 * (a deposit or a completion is a reaction to something the user did, not an
 * interruption); only the asking is switched off.
 */
export function goalNudgeIntervalDays(priority: GoalPriority): number | null {
    switch (priority) {
        case 'high': return 7;      // weekly
        case 'medium': return 30;   // monthly
        case 'low': return null;    // never prompt
    }
}

export interface NudgeCheck {
    priority: GoalPriority;
    /** ISO timestamp of the last prompt for this goal; null/undefined = never. */
    lastNudgedAt?: string | null;
    now?: Date;
}

/** May this goal prompt the user right now? */
export function shouldNudgeGoal({ priority, lastNudgedAt, now = new Date() }: NudgeCheck): boolean {
    const intervalDays = goalNudgeIntervalDays(priority);
    if (intervalDays === null) return false;
    if (!lastNudgedAt) return true;

    const last = new Date(lastNudgedAt).getTime();
    if (!Number.isFinite(last)) return true; // unparseable stamp → treat as never nudged

    return now.getTime() - last >= intervalDays * 24 * 60 * 60 * 1000;
}

// ── Deadline risk (HIGH goals only) ──────────────────────────────────────────

export interface GoalPaceInput extends PriorityGoalInput {
    /**
     * Weekly saving rate to project from, in the goal's currency. Callers
     * supply it; GoalPaceRiskCard passes the goal's lifetime average (saved so
     * far ÷ weeks since creation), not a recent window.
     */
    recentWeeklyRate: number;
}

export interface GoalPaceRisk {
    /** Weekly amount needed from today to land on time. */
    requiredPerWeek: number;
    /** Weeks remaining until the target date (can be 0). */
    weeksLeft: number;
    /** Whole weeks the goal is projected to land LATE at the current rate. */
    weeksLate: number;
    /** Extra per week needed to close the gap. */
    shortfallPerWeek: number;
}

/**
 * Is a HIGH-priority dated goal going to miss its date at the current rate?
 *
 * Returns null when there is nothing actionable to say: not high priority, no
 * date, already funded, already overdue (the deadline row already says
 * "Overdue" — a "3 weeks late" card on top of it is noise), no observed
 * contribution rate to project from, or the current rate is enough.
 *
 * Only HIGH goals qualify by design: this card interrupts, and interrupting for
 * a goal the user marked low or medium is exactly the nagging priority exists
 * to prevent.
 */
export function assessGoalPace(
    goal: GoalPaceInput,
    viewerPrefs?: Map<string, GoalPriority>,
    now: Date = new Date(),
): GoalPaceRisk | null {
    if (resolveGoalPriority(goal, viewerPrefs) !== 'high') return null;
    if (!goal.target_date) return null;

    const remaining = remainingOf(goal);
    if (remaining <= 0) return null;

    const due = new Date(goal.target_date).getTime();
    if (!Number.isFinite(due)) return null;

    const weeksLeft = Math.ceil((due - now.getTime()) / MS_PER_WEEK);
    if (weeksLeft <= 0) return null;

    const rate = Number(goal.recentWeeklyRate) || 0;
    if (rate <= 0) return null;

    const requiredPerWeek = remaining / weeksLeft;
    if (rate >= requiredPerWeek) return null;

    const weeksNeeded = Math.ceil(remaining / rate);
    const weeksLate = weeksNeeded - weeksLeft;
    if (weeksLate < 1) return null;

    return {
        requiredPerWeek,
        weeksLeft,
        weeksLate,
        shortfallPerWeek: requiredPerWeek - rate,
    };
}
