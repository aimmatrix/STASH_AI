// Shared by the app and edge function. Flip this once to open Stash Bot to everyone.
export const STASH_BOT_PRO_ONLY = true;

export function canUseStashBot(
    { isPro, proStatusLoading, isDemo = false }: { isPro: boolean; proStatusLoading: boolean; isDemo?: boolean },
    proOnly: boolean = STASH_BOT_PRO_ONLY,
): boolean {
    return isDemo || !proOnly || (!proStatusLoading && isPro);
}
