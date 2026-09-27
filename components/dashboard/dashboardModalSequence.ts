// components/dashboard/dashboardModalSequence.ts
// Pure coordination helpers for dashboard first-run / modal sequencing.
// Keeps blocking rules unit-testable without mounting the tab screen.

export interface DashboardModalBlockingState {
    tourVisible: boolean;
    whatsNewVisible: boolean;
    recapVisible: boolean;
    pmfVisible: boolean;
    paywallVisible: boolean;
    notifPromptVisible: boolean;
    subToastVisible: boolean;
    subModalVisible: boolean;
    billedModalVisible: boolean;
    /** Home's first visit is not stamped yet (there is no welcome screen; the
     *  stamp resolves on the first render with a user). */
    firstRunHeroVisible: boolean;
    /** Coach-mark walkthrough requested or actively running. */
    walkthroughActive: boolean;
    shakePromptVisible: boolean;
    /**
     * One-time "Roast Me" invite (components/RoastMeModal). OPTIONAL so the
     * existing callers/tests that predate it keep compiling and behaving
     * identically — an absent flag reads as "not visible".
     */
    roastPromptVisible?: boolean;
    /**
     * One-time "name your bank" sheet (components/BankNameSheet.tsx). OPTIONAL
     * for the same back-compat reason as roastPromptVisible above.
     */
    bankNamePromptVisible?: boolean;
    /**
     * Back-to-school giveaway entry card (components/giveaway/GiveawayEntryCard,
     * rendered in a ScreenOverlay). OPTIONAL for the same back-compat reason as
     * the two flags above.
     */
    giveawayCardVisible?: boolean;
    /**
     * One-time "Set your accountability" card (components/CoachStylePrompt)
     * for accounts that onboarded before the coaching-style step. OPTIONAL
     * for the same back-compat reason as the flags above.
     */
    coachPromptVisible?: boolean;
    /**
     * The notification pre-prompt has been judged ELIGIBLE (OS status still
     * 'undetermined', snooze elapsed) and is waiting for the first-run chain to
     * finish. While it is pending, every OTHER secondary prompt (roast invite,
     * coach-style card, tours, PMF, auto recap) waits, so the permission ask
     * always wins the race for the first free moment. Ground truth that
     * motivated this (2026-09-12): 1 of 22 active users who signed up after
     * 25 Aug had a push token, because the ask used to be one 2.5s timer
     * racing the roast (1.8s) and coach (2.2s) timers — and 86% of new users
     * never get a second session. OPTIONAL for the same back-compat reason as
     * the flags above.
     */
    notifPromptPending?: boolean;
}

/** True when any blocking overlay can capture focus above the dashboard. */
export function hasBlockingDashboardModal(state: DashboardModalBlockingState): boolean {
    return (
        state.tourVisible ||
        state.whatsNewVisible ||
        state.recapVisible ||
        state.pmfVisible ||
        state.paywallVisible ||
        state.notifPromptVisible ||
        state.subToastVisible ||
        state.subModalVisible ||
        state.billedModalVisible ||
        state.firstRunHeroVisible ||
        state.walkthroughActive ||
        state.shakePromptVisible ||
        state.roastPromptVisible === true ||
        state.bankNamePromptVisible === true ||
        state.giveawayCardVisible === true ||
        state.coachPromptVisible === true
    );
}

/** Hero + coach walkthrough — finish this before tours, PMF, notifications, etc. */
export function isEssentialFirstRunActive(state: DashboardModalBlockingState): boolean {
    return state.firstRunHeroVisible || state.walkthroughActive;
}

/** No overlay up and the hero + walkthrough are done — the dashboard is "free". */
function isDashboardBusy(state: DashboardModalBlockingState): boolean {
    return hasBlockingDashboardModal(state) || isEssentialFirstRunActive(state);
}

/**
 * The notification pre-prompt itself: waits only for a free dashboard. It does
 * NOT wait on its own pending flag (that would deadlock) and it is deliberately
 * ahead of every other secondary prompt — see `notifPromptPending`.
 */
export function shouldDeferNotifPrePrompt(state: DashboardModalBlockingState): boolean {
    return isDashboardBusy(state);
}

/**
 * Secondary prompts (feature tour, what's-new, PMF, roast invite, coach-style
 * card, auto weekly recap, shake promo) should wait until no blocking surface
 * is up, the essential first-run chain has completed, AND a pending
 * notification pre-prompt has had its turn.
 */
export function shouldDeferSecondaryPrompts(state: DashboardModalBlockingState): boolean {
    return isDashboardBusy(state) || state.notifPromptPending === true;
}

/**
 * Returning-user walkthrough gate. `attemptedUserId` stays set after CoachMarks
 * closes, preventing the coordinating effect from immediately re-opening it.
 */
export function shouldStartDashboardWalkthrough(args: {
    userId: string | null | undefined;
    firstRunReady: boolean;
    attemptedUserId: string | null;
    modalState: DashboardModalBlockingState;
}): boolean {
    return Boolean(
        args.userId &&
        args.firstRunReady &&
        args.attemptedUserId !== args.userId &&
        // The walkthrough is part of the essential first-run chain, so a pending
        // notification ask does not hold it back — the ask runs right after it.
        !isDashboardBusy(args.modalState),
    );
}

/**
 * The weekly-plan student's first session shows the week card and the Pro ask
 * (components/plan/PlanHomeSection). The one-time "Set your accountability"
 * card must not land on top of that: the design defers every secondary prompt
 * until the plan surface has been seen at least once.
 *
 * `planHome` is the marker from lib/plan/planHome.readPlanHome() — null for
 * every non-plan account, which is why this returns false for them and leaves
 * the existing prompt behaviour exactly as it was.
 *
 * CALL SITE: app/(tabs)/index.tsx, inside the coach-prompt effect (the
 * `if (deferSecondaryPrompts()) return;` guard, currently line 1604) — the
 * effect must read the marker once and bail while this returns true.
 */
export function shouldDeferCoachPrompt(
    planHome: { savedAt?: string } | null | undefined,
    now: Date = new Date(),
    firstSessionMs: number = 24 * 60 * 60 * 1000,
): boolean {
    if (!planHome) return false;
    // A marker we cannot age must NOT defer forever: an unreadable timestamp
    // would silence the coach prompt for the life of the install. Fall back to
    // "the first session is over" — the prompt is recoverable, a permanent
    // suppression is not.
    if (!planHome.savedAt) return false;
    const saved = Date.parse(planHome.savedAt);
    if (!Number.isFinite(saved)) return false;
    return now.getTime() - saved < firstSessionMs;
}
