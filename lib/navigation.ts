import { router, type Href } from 'expo-router';

/** Dashboard — matches AuthContext post-login redirect and upgrade/quick-expense flows. */
export const HOME_ROUTE = '/(tabs)' as Href;

/**
 * router.back() silently no-ops on web when the in-app navigation stack is
 * empty (deep link, hard refresh, direct URL). Use this helper to always
 * land somewhere — back if there's history, otherwise the supplied fallback.
 */
export function safeGoBack(fallback: Href = HOME_ROUTE): void {
    if (router.canGoBack()) {
        router.back();
    } else {
        router.replace(fallback);
    }
}
