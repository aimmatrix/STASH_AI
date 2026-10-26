// lib/access/homePromptHolds.ts
//
// Home's "who waits for whom" rules for its two auto-presented prompts, as pure
// functions (F19). Home is too big to mount in a test, so these used to be pinned
// only by regexes over its source; the decisions now live here, are unit-tested as
// truth tables, and Home just calls them (a source check pins that it does).
//
// Both prompts yield to the same two facts:
//  · `firstUseMayShow`  the vNext first-use card is showing or may still show
//    (useFirstUse().eligible !== false). It asks about reminders itself and leads
//    with the scan, so a second ask or a "3 free scans" popup must not slip in
//    over it, including while its eligibility is still 'unknown';
//  · `holdUpsells`      the free-Pro start is pending, armed or about to open
//    (hooks/useHomeAccessArrival holdsUpsells). The start notice asks for
//    notifications itself, and "3 free scans" right after "Every Pro feature is
//    yours" contradicts it.
// Overlay deferral (another sheet is open) is a separate, live check the effects
// make themselves; these functions only answer "is this prompt allowed at all".

export interface HomePromptHolds {
    /** The first-use card is showing, or may still show. */
    firstUseMayShow: boolean;
    /** The free-Pro start is pending, armed or about to open. */
    holdUpsells: boolean;
}

/**
 * May the notification pre-prompt be QUEUED? Decided once per account per mount
 * (the ask is only recorded when answered, so re-running while it is on screen
 * would queue it twice), and never during a new account's quiet first days.
 */
export function notifPrePromptMayQueue(input: HomePromptHolds & {
    /** This account's evaluation already ran in this mount. */
    alreadyQueued: boolean;
    /** A new account is asked for one thing, today's spending: the ask waits for a first log. */
    waitsForFirstLog: boolean;
}): boolean {
    if (input.alreadyQueued) return false;
    if (input.waitsForFirstLog) return false;
    if (input.firstUseMayShow) return false;
    if (input.holdUpsells) return false;
    return true;
}

/** May a QUEUED pre-prompt be shown now? It stays queued (never dropped) while either hold is on. */
export function notifPrePromptMayShow(input: HomePromptHolds & { pending: boolean }): boolean {
    if (!input.pending) return false;
    if (input.firstUseMayShow) return false;
    if (input.holdUpsells) return false;
    return true;
}

/** May the "3 free scans" announcement be evaluated for this visit? */
export function scanGiftMayEvaluate(input: HomePromptHolds & {
    hasUser: boolean;
    /** Home's data has loaded. */
    dataLoaded: boolean;
    focused: boolean;
    /** scanAnnouncementFor(...) found a variant for the live scan access. */
    hasVariant: boolean;
    /** Already shown, or found acknowledged, for this account in this mount. */
    alreadyAttempted: boolean;
}): boolean {
    if (!input.hasUser || !input.dataLoaded || !input.focused || !input.hasVariant) return false;
    if (input.firstUseMayShow) return false;
    if (input.holdUpsells) return false;
    if (input.alreadyAttempted) return false;
    return true;
}

/**
 * Does the free-Pro pilot hold back the card-backed referral invitation? (F8) True while the free Pro
 * is coming or running, so the second offer cannot contradict the first: the first read is running
 * ('loading'), a start is pending or armed, the account is eligible or has not started, or the free
 * Pro is active / ending soon. 'expired' releases it (the free Pro is over; nothing is left to
 * contradict), as does everything outside the pilot.
 */
export function referralHeldForPilot(access: {
    enabled: boolean;
    phase: string;
    startPending?: boolean;
    autoStartArmed?: boolean;
}): boolean {
    if (!access.enabled) return false;
    return access.phase === 'loading'
        || access.startPending === true
        || access.autoStartArmed === true
        || access.phase === 'eligible'
        || access.phase === 'not_started'
        || access.phase === 'active'
        || access.phase === 'ending_soon';
}

/**
 * True while the free-Pro start owns Home: the pilot is on and the account is eligible or a member who has
 * not started. Armed, pending or failed all read the same here; the start banner on Home is the one primary
 * action until the phase turns active, so the vNext first-use card is HELD (not rendered) meanwhile (F1).
 */
export function firstUseHeldForPilot(access: { enabled: boolean; phase: string }): boolean {
    return access.enabled && (access.phase === 'eligible' || access.phase === 'not_started');
}
