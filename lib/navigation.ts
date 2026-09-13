import { router, type Href } from 'expo-router';

/** Dashboard — matches AuthContext post-login redirect and upgrade/quick-expense flows. */
export const HOME_ROUTE = '/(tabs)' as Href;

/** Parked / dead-letter list — opened from the offline banner and Profile. */
export const NEEDS_ATTENTION_ROUTE = '/profile/needs-attention' as Href;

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

/**
 * Exit a screen declared with `presentation: 'modal'`.
 *
 * A modal nested inside a CHILD stack swallows push/replace issued from inside
 * it: the target screen mounts BEHIND the modal, so the tap reads as a dead
 * button while the work behind it actually happened. Always dismiss explicitly.
 *
 * Pops exactly one screen, so the user returns wherever they opened the modal
 * from. For exits that navigate onward, use leaveModalTo().
 */
export function dismissModal(fallback: Href = HOME_ROUTE): void {
    if (router.canDismiss()) {
        router.dismiss();
    } else {
        router.replace(fallback);
    }
}

/**
 * Dismiss a modal back to `anchor`, then run `go`.
 *
 * For exits that navigate onward — a freshly created record's detail screen, or
 * a ROOT-stack route the modal would otherwise hide. Anchoring rather than
 * popping one screen keeps the onward destination stacked on the hub instead of
 * on whatever the modal happened to be opened from.
 *
 * Nothing to await: expo-router's imperative methods all return void and queue
 * their actions on one routingQueue that flushes in order, so the dismiss
 * dispatched here always precedes whatever `go` queues after it. Source order
 * IS navigator order.
 */
export function leaveModalTo(anchor: Href, go: () => void): void {
    if (router.canDismiss()) {
        router.dismissTo(anchor);
    } else {
        router.replace(anchor);
    }
    go();
}
