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
//   - Quiet days (hooks/useInQuietDays): only the first six are allowed (the
//     vNext first-use task, the scan-first card, then the original four).
//   - Dismissed (X) empties the slot for this mount. The next candidate is NOT
//     promoted until the app is opened again, so the caller passes
//     `dismissed: true` and gets null back.
//   - Nothing eligible gives null (the slot draws nothing and leaves no gap).

/** Every card that can take the slot, in priority order (highest first). */
export const NEXT_STEP_PRIORITY = [
    // The vNext onboarding's first useful action (components/plan/FirstMoneyActionCard):
    // eligible only for a plan that onboarding saved, so every other account is unchanged.
    'first_money_action',
    // An account with no spending yet, that the first-use card no longer reaches (past its week, a second
    // phone, another onboarding): "Scan a bank screenshot" (components/plan/ScanFirstCard, lib/scanFirstHome).
    // New accounts only, so every existing account's slot is unchanged.
    'scan_first',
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

/** How many of the top candidates may show during quiet days (1-6). */
export const QUIET_DAY_CANDIDATE_COUNT = 6;

export interface NextStepCandidate {
    id: NextStepId;
    /** The candidate's own rule says it should show right now. 'unknown' = it has not
     *  reported yet (an async read, a measurement): nothing below it may win meanwhile. */
    eligible: boolean | 'unknown';
}

export interface PickNextStepOptions {
    /** The account is still in its quiet days: only candidates 1-6 may show. */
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
    const ranked = candidates
        .filter((c) => nextStepRank(c.id) >= 0 && !(options.quietDays && !isQuietDayCandidate(c.id)))
        .sort((a, b) => nextStepRank(a.id) - nextStepRank(b.id));
    for (const candidate of ranked) {
        if (candidate.eligible === false) continue;
        // A higher card that has not reported yet holds the slot empty: a lower
        // card must never show, fire "shown", and then be displaced.
        return candidate.eligible === true ? candidate.id : null;
    }
    return null;
}

// ─── Catch-up row (catchUpPilot) ────────────────────────────────────────────────
//
// Home's neutral catch-up row is NOT a slot candidate: it is a quiet navigation row,
// never a second dominant card, so it takes no slot and cannot displace anything. It
// only stands aside for the two cards that own a new account's first useful action.
// The Pro banner, compact shortcuts and the user's layout are untouched. Pure.

/** The slot winners that already ask for the first scan or first money action. */
export const FIRST_USE_OWNED_SLOTS: readonly NextStepId[] = ['first_money_action', 'scan_first'];

export interface CatchUpRowGate {
    /** isCatchUpPilotEnabled(). */
    enabled: boolean;
    focusedHome: boolean;
    editMode: boolean;
    /** The allowance is unavailable: only errors and money risks stay on Home. */
    unavailableOnly: boolean;
    /** The card that won the next-step slot this visit, or null. */
    slotWinner: NextStepId | null;
    /**
     * The first-money-action and scan-first eligibilities. While either is true, or still 'unknown'
     * (an async read), the row waits: it must never appear and then be displaced by them.
     */
    firstUseOwners?: readonly (boolean | 'unknown')[];
}

export interface CatchUpNoticeGate extends CatchUpRowGate {
    /** Home's access arrival holds other messages away (lib/access/homePromptHolds). */
    holdUpsells: boolean;
    /** Another auto-presented prompt owns the screen right now: the reminder choice sheet, or the notification ask. */
    promptOpen: boolean;
}

/**
 * Whether Home may draw the one-time "your reminder now asks about spending" notice. It is a quiet card that must
 * yield: it needs everything the row needs, plus NO winner of the next-step slot at all (not just the first-use ones),
 * no access-arrival hold and no other prompt on screen, so it never stacks on top of another ask. Flag off: never.
 */
export function catchUpNoticeAllowed(gate: CatchUpNoticeGate): boolean {
    return catchUpRowAllowed(gate) && gate.slotWinner === null && !gate.holdUpsells && !gate.promptOpen;
}

/** Whether Home may draw the catch-up row. Off means Home is exactly as it was. */
export function catchUpRowAllowed(gate: CatchUpRowGate): boolean {
    if (!gate.enabled || !gate.focusedHome || gate.editMode || gate.unavailableOnly) return false;
    if (gate.firstUseOwners?.some((eligible) => eligible !== false)) return false;
    return gate.slotWinner === null || !FIRST_USE_OWNED_SLOTS.includes(gate.slotWinner);
}
