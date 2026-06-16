// lib/recoveryFlow.ts
//
// Tracks whether an in-app PASSWORD-RECOVERY flow is currently active.
//
// Why this exists: both reset screens verify the user via a short-lived Supabase
// RECOVERY session — forgot-password.tsx calls verifyOtp({ type:'recovery' }) and
// reset-password.tsx calls setSession()/exchangeCodeForSession() from the email
// link. Either way a REAL, persisted session lands on the Supabase client and
// fires onAuthStateChange. If AuthContext adopts that session as the app-wide
// `user`, two things break:
//
//   1. RootLayoutNav swaps its tree from `<>{stack}</>` to
//      `<BiometricVault>{stack}</BiometricVault>` the moment `user` becomes
//      truthy. Changing that wrapper element type REMOUNTS the whole navigator,
//      which wipes the reset wizard's local step state back to the email step —
//      the user types the code and gets bounced to "enter your email" again.
//
//   2. The recovery session is a full session, so navigating off the reset
//      screen (e.g. tapping "Sign In") trips useProtectedRoute's
//      `user && inAuthGroup -> /(tabs)` redirect and drops the user into the app
//      WITHOUT entering a password — an auth-bypass.
//
// The recovery session must live ONLY on the Supabase client (so updateUser can
// set the new password) and must NOT be promoted to an app login. While the
// in-memory flag is set, AuthContext skips adopting the session; the reset
// screens drive their own step state and sign the session out when the flow ends
// or is abandoned. The in-memory flag is intentionally framework-free so
// AuthContext can read it SYNCHRONOUSLY inside the onAuthStateChange handler —
// before React state has a chance to update.
//
// DURABLE MARKER: the in-memory flag cannot survive a process kill, but the
// recovery session is persisted to SecureStore (persistSession:true). If the
// user verifies the code and then force-quits before setting a new password, the
// next cold start would otherwise restore that recovery session and adopt it as
// a login (the bypass, deferred to relaunch). So begin/end also write/clear a
// durable AsyncStorage marker, and AuthContext's bootstrap consumes it: a
// restored session + a live marker == a reset that was killed mid-way, so the
// dangling session is signed out instead of adopted.

import AsyncStorage from '@react-native-async-storage/async-storage';

const RECOVERY_PENDING_KEY = '@stashai:recovery_pending';

let recoveryInProgress = false;

/** Mark the start of a password-recovery flow. Call BEFORE establishing the
 *  recovery session (verifyOtp / setSession), so the auth event it fires is
 *  already guarded. Idempotent. */
export function beginPasswordRecovery(): void {
    recoveryInProgress = true;
    // Durable marker so a process kill mid-flow is detectable on next launch.
    AsyncStorage.setItem(RECOVERY_PENDING_KEY, '1').catch(() => {});
}

/** Mark the end of a password-recovery flow (success, expiry, or abandonment).
 *  After this, a real session WILL be adopted as an app login again. Idempotent. */
export function endPasswordRecovery(): void {
    recoveryInProgress = false;
    AsyncStorage.removeItem(RECOVERY_PENDING_KEY).catch(() => {});
}

/** True while a password-recovery flow is active and any recovery session must
 *  NOT be adopted as an app-wide login. Read synchronously by AuthContext. */
export function isPasswordRecoveryInProgress(): boolean {
    return recoveryInProgress;
}

/** Read AND clear the durable "recovery pending" marker. Called once at app
 *  bootstrap: a `true` result means a reset flow was interrupted (likely a
 *  force-quit) — if a session was also restored, it is a dangling RECOVERY
 *  session that must be signed out rather than adopted as a login. Always clears
 *  the marker so a stale one can never poison a later normal login. */
export async function consumeRecoveryPendingMarker(): Promise<boolean> {
    try {
        const value = await AsyncStorage.getItem(RECOVERY_PENDING_KEY);
        if (value) {
            await AsyncStorage.removeItem(RECOVERY_PENDING_KEY).catch(() => {});
            return true;
        }
        return false;
    } catch {
        return false;
    }
}
