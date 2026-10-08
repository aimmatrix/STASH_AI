// lib/homeNextStep.ts
//
// Home "B · Focused", Layer C: the next-step slot. Home shows AT MOST ONE
// suggestion card, right after the daily tip. Today ten different cards each
// decide for themselves whether to show; in Focused Home they become
// candidates and this pure function picks the single winner.
//
// Spec: docs/design/home-focused-build-spec-2026-10-08.md §1 "Next-step slot".
//
// Rules:
//   - Priority is fixed (NEXT_STEP_PRIORITY). The first ELIGIBLE candidate wins.
//   - Each candidate keeps its own eligibility logic and dismissal storage; the
//     caller passes in only `eligible`.
//   - Quiet days (hooks/useInQuietDays): only the first four are allowed.
//   - Dismissed (X) empties the slot for this mount. The next candidate is NOT
//     promoted until the app is opened again, so the caller passes
//     `dismissed: true` and gets null back.
//   - Nothing eligible gives null (the slot draws nothing and leaves no gap).

/** Every card that can take the slot, in priority order (highest first). */
export const NEXT_STEP_PRIORITY = [
    'income_question',
    'plan_check',
    'runway_setup',
    'friend_request',
    'reminders_off',
    'widget_tip',
    'student_verification',
    'habit_change',
    'budget_rebalance',
    'layout_offer',
] as const;

export type NextStepId = (typeof NEXT_STEP_PRIORITY)[number];

/** How many of the top candidates may show during quiet days (1-4). */
export const QUIET_DAY_CANDIDATE_COUNT = 4;

export interface NextStepCandidate {
    id: NextStepId;
    /** The candidate's own rule says it should show right now. */
    eligible: boolean;
}

export interface PickNextStepOptions {
    /** The account is still in its quiet days: only candidates 1-4 may show. */
    quietDays?: boolean;
    /** The user dismissed the slot's card this visit: nothing else takes its place. */
    dismissed?: boolean;
}

/** 0-based rank of a candidate, or -1 when it is not a known candidate. */
export function nextStepRank(id: string): number {
    return (NEXT_STEP_PRIORITY as readonly string[]).indexOf(id);
}

/** True when the candidate may show during quiet days. */
export function isQuietDayCandidate(id: string): boolean {
    const rank = nextStepRank(id);
    return rank >= 0 && rank < QUIET_DAY_CANDIDATE_COUNT;
}

/**
 * The single candidate that gets the slot, or null for an empty slot.
 * Input order does not matter; priority does. Unknown ids are ignored.
 */
export function pickNextStep(
    candidates: readonly NextStepCandidate[],
    options: PickNextStepOptions = {},
): NextStepId | null {
    if (options.dismissed) return null;
    let best: NextStepId | null = null;
    let bestRank = Number.POSITIVE_INFINITY;
    for (const candidate of candidates) {
        if (!candidate.eligible) continue;
        const rank = nextStepRank(candidate.id);
        if (rank < 0) continue;
        if (options.quietDays && !isQuietDayCandidate(candidate.id)) continue;
        if (rank < bestRank) {
            best = candidate.id;
            bestRank = rank;
        }
    }
    return best;
}
