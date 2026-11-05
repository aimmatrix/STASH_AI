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
     * One-time "How should Solon talk to you?" card
     * (components/CoachStylePrompt), asked once of everyone. OPTIONAL for the
     * same back-compat reason as the flags above.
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
    /** The expired weekly plan's end-date sheet. */
    planDateSheetVisible?: boolean;
    /**
     * One-time "3 free scans" announcement (components/ScanGiftPopup).
     * OPTIONAL for the same back-compat reason as the flags above.
     */
    scanGiftVisible?: boolean;
    /**
     * The once-per-release "a new version is ready" prompt
     * (components/SoftUpdatePrompt). OPTIONAL for the same back-compat reason as the
     * flags above. Last in line: it is scheduled only when nothing else is up.
     */
    softUpdateVisible?: boolean;
    /**
     * The one-time "We've updated our Terms" notice (components/TermsUpdatedNotice).
     * OPTIONAL for the same back-compat reason as the flags above.
     */
    termsNoticeVisible?: boolean;
    /**
     * The Money Stretch "Make it last" sheet is open (components/moneyStretch/MakeItLastSheet).
     * OPTIONAL for the same back-compat reason as the flags above. Without it the notification
     * pre-prompt could open on top of the offer (device test, 5 Nov 2026).
     */
    moneyStretchSheetVisible?: boolean;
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
        state.roastPromptVisible === true ||
        state.bankNamePromptVisible === true ||
        state.giveawayCardVisible === true ||
        state.coachPromptVisible === true ||
        state.planDateSheetVisible === true ||
        state.scanGiftVisible === true ||
        state.softUpdateVisible === true ||
        state.termsNoticeVisible === true ||
        state.moneyStretchSheetVisible === true
    );
}

/**
 * The notification pre-prompt itself: waits only for a free dashboard. It does
 * NOT wait on its own pending flag (that would deadlock) and it is deliberately
 * ahead of every other secondary prompt — see `notifPromptPending`.
 */
export function shouldDeferNotifPrePrompt(state: DashboardModalBlockingState): boolean {
    return hasBlockingDashboardModal(state);
}

/**
 * Secondary prompts (feature tour, what's-new, PMF, roast invite, coach-style
 * card, auto weekly recap, shake promo) should wait until no blocking surface
 * is up (the unstamped first visit counts as one) AND a pending notification
 * pre-prompt has had its turn.
 */
export function shouldDeferSecondaryPrompts(state: DashboardModalBlockingState): boolean {
    return hasBlockingDashboardModal(state) || state.notifPromptPending === true;
}

/**
 * The weekly-plan student's first session shows the week card and the Pro ask
 * (components/plan/PlanHomeSection). The one-time "How should Solon talk to
 * you?" card must not land on top of that: the design defers every secondary prompt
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
