// lib/catchUpPilotFlag.ts
//
// The catch-up pilot flag, read lazily and failure-safe. lib/featureFlags pulls
// in expo-constants at import time; the reminder modules (lib/loggingReminder and
// everything that imports it) must stay importable where that native module is
// not available, and a flag that cannot be read must mean OFF: today's reminders,
// untouched. Same value as `isCatchUpPilotEnabled()` otherwise.

export function catchUpPilotOn(): boolean {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return (require('./featureFlags') as typeof import('./featureFlags')).isCatchUpPilotEnabled() === true;
    } catch {
        return false;
    }
}
