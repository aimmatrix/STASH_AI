// lib/recoverySessionError.ts
//
// Classifies a supabase.auth.updateUser() error during the password-reset flow
// as "the recovery session is gone" (expired / signed out / missing JWT) versus
// an ordinary validation error (e.g. weak password).
//
// Why it matters: both reset screens establish a short-lived RECOVERY session
// (verifyOtp / deep-link token) and then call updateUser({ password }). If the
// user lingers and that session lapses, updateUser fails with a session/JWT
// error. We want to route them to "request a new code/link" rather than show a
// dead-end raw error — but we must NOT do that for a weak-password rejection,
// which should keep them on the password step. This split lets each screen do
// the right thing.

type MaybeAuthError = { message?: string | null; status?: number; code?: string | null } | null | undefined;

// GoTrue surfaces a lapsed recovery session as one of these. Validation errors
// (weak password, "Password should be at least…") never match these patterns.
const SESSION_GONE_PATTERN = /session (missing|expired|not found)|auth session|missing.*jwt|jwt expired|invalid (jwt|claim|refresh token)|refresh token|not authenticated|user not found|user from sub/i;

/**
 * True when an updateUser error indicates the recovery session is no longer
 * valid (so the user must restart the reset), false for validation errors or
 * when there's no error at all.
 */
export function isRecoverySessionGone(error: MaybeAuthError): boolean {
    if (!error) return false;
    if (error.status === 401 || error.status === 403) return true;
    const haystack = `${error.code ?? ''} ${error.message ?? ''}`.trim();
    if (!haystack) return false;
    return SESSION_GONE_PATTERN.test(haystack);
}
