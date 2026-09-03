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
    /** First-run hero modal (FirstRunTutorial) is on screen. */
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

/**
 * Secondary prompts (feature tour, what's-new, PMF, notification pre-prompt,
 * auto weekly recap, shake promo) should wait until no blocking surface is up
 * AND the essential first-run chain has completed.
 */
export function shouldDeferSecondaryPrompts(state: DashboardModalBlockingState): boolean {
    return hasBlockingDashboardModal(state) || isEssentialFirstRunActive(state);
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
        !shouldDeferSecondaryPrompts(args.modalState),
    );
}
