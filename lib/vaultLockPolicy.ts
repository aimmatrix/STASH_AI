/**
 * When the Face ID vault (components/BiometricVault.tsx) locks.
 *
 * A new account used to get an "Unlock Stash AI" Face ID prompt and the lock
 * card the moment sign-up landed, in the middle of onboarding: between the
 * Apple/Google sheet and the reminder step's notification ask, and again in
 * front of every reminder tap in the first week. So the DEFAULT lock (never
 * chosen in Profile → Preferences) waits out a quiet start: an account that
 * has not finished onboarding, or is still in its first 72h
 * (lib/firstDaysGate); app/_layout.tsx works that out and passes it to the
 * vault as `quietStart`. An explicit choice in Profile always wins.
 *
 * Unknown onboarding state (null while the profile loads) is NOT a quiet
 * start, so an established account never shows its content before the lock.
 *
 * Pure: no native imports, so it is jest-safe.
 */
import type { BiometricLockSetting } from './biometricPrefs';

/** Whether the Face ID lock applies. `setting` null = the preference is still loading. */
export function vaultLockApplies(setting: BiometricLockSetting | null, quietStart: boolean): boolean {
    if (setting === 'on') return true;
    if (setting === 'off') return false;
    return !quietStart;
}
