// Shared by the app and edge function. Flip this once to open Stash Bot to everyone.
export const STASH_BOT_PRO_ONLY = true;

export function canUseStashBot(
    { isPro, proStatusLoading, isDemo = false }: { isPro: boolean; proStatusLoading: boolean; isDemo?: boolean },
    proOnly: boolean = STASH_BOT_PRO_ONLY,
): boolean {
    return isDemo || !proOnly || (!proStatusLoading && isPro);
}

/**
 * Whether to DRAW a way in to Stash Bot (the dock, Profile). While entitlement is
 * still loading this goes by what this device last knew, so a Pro user's dock
 * doesn't open with four tabs and jump to five. Only ever decides layout: the
 * Stash screen itself still waits for canUseStashBot, and the server still checks.
 */
export function showStashBotEntry(
    { isPro, proStatusLoading, proHint, isDemo = false }: { isPro: boolean; proStatusLoading: boolean; proHint?: boolean | null; isDemo?: boolean },
    proOnly: boolean = STASH_BOT_PRO_ONLY,
): boolean {
    return isDemo || !proOnly || (proStatusLoading ? proHint === true : isPro);
}
