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
// One success per moment: the plan saving and the free Pro starting are two
// outcomes a couple of seconds apart in the same flow, and two buzzes there read
// as a glitch, not a celebration. A success within SUCCESS_QUIET_MS of the
// previous one is dropped (module-level, so it holds across screens).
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

/** A success haptic inside this window of the previous one is ignored. */
export const SUCCESS_QUIET_MS = 5000;

let lastSuccessAt: number | null = null;

/** Tests only: forget the last success, so the next one fires. */
export function resetHapticSuccessGate(): void {
    lastSuccessAt = null;
}

/** Notification "success": something the person set out to do is done. */
export function hapticSuccess(): void {
    const now = Date.now();
    if (lastSuccessAt !== null && now >= lastSuccessAt && now - lastSuccessAt < SUCCESS_QUIET_MS) return;
    lastSuccessAt = now;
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
