// lib/catchUpPilotFlag.ts
//
// A thin, lazy re-export of `isCatchUpPilotEnabled()` (lib/featureFlags.ts, the
// ONE flag) for the reminder modules that many suites and screens import:
// lib/loggingReminder, lib/notificationService, the reminder screen and sheet. A static import of
// lib/featureFlags pulls expo-constants (and expo-modules-core) in at import time,
// which breaks every existing suite that loads those modules without the native
// module (loggingReminder, onboardingReminderStep, dailyCheckInReminderCheckIn,
// notificationQuietAmounts). A flag that cannot be read means OFF: today's
// reminders, untouched. app/_layout.tsx (already native-bound) imports featureFlags directly.

export function catchUpPilotOn(): boolean {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return (require('./featureFlags') as typeof import('./featureFlags')).isCatchUpPilotEnabled() === true;
    } catch {
        return false;
    }
}
