// lib/haptics.ts
//
// The three haptics the onboarding and Stash Pro access journey is allowed.
// Haptics are tied to outcomes, never to ordinary taps, so there are exactly
// three and the whole journey uses them from fewer than ten call sites:
//
//  · hapticSuccess   a thing completed: free Pro started, plan saved, a positive
//                    plan revealed, the first expense saved.
//  · hapticSelection a value was chosen: a calendar day, a currency.
//  · hapticWarning   a refused tap on an "off" primary (once per screen visit)
//                    or the lock sheet opening.
//
// Nothing for buttons, links, disclosures, banners or reminders. Reduce Motion
// does not switch haptics off (it is about movement, not touch).
//
// Every call is fire-and-forget and can never throw: haptics are optional, the
// engine can be missing (simulator, Android without a vibrator, a test that
// mocks expo-haptics with only some members), and a failed tick must never
// break the screen that asked for it.

import * as Haptics from 'expo-haptics';

function fire(run: () => Promise<void> | void): void {
    try {
        const pending = run();
        if (pending && typeof pending.catch === 'function') pending.catch(() => {});
    } catch {
        // Optional feedback; a mocked or missing module is not an error.
    }
}

/** Notification "success": something the person set out to do is done. */
export function hapticSuccess(): void {
    fire(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
}

/** Selection tick: a value was picked from a set. */
export function hapticSelection(): void {
    fire(() => Haptics.selectionAsync());
}

/** Notification "warning": a tap was refused, or a gate just closed. */
export function hapticWarning(): void {
    fire(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
}
