/**
 * Pure, jest-testable mirrors of server-side auth / voice-usage gate contracts
 * documented in supabase/functions/_shared/auth.ts and voiceUsage.ts.
 *
 * Edge functions import Deno-only modules, so client tests lock behavior here
 * and must stay in sync when server gate semantics change.
 */

/** HTTP statuses thrown by _shared/auth.ts and _shared/voiceUsage.ts AuthError gates. */
export const AUTH_HTTP_STATUS = {
    UNAUTHORIZED: 401,
    PRO_REQUIRED: 402,
    RATE_LIMITED: 429,
    SERVICE_UNAVAILABLE: 503,
} as const;

/**
 * Documented auth-gate behavior for Pro-gated edge functions.
 *
 * requireProUser — hard Pro check; 402 when reconcileProEntitlement is false.
 * requireSolonVoiceAccess — Pro OR one free Solon call (voice_call:true only);
 *   consume_solon_call infra errors fail-closed with 503.
 * requireProOrActiveSolonCall — legacy stopgap (no longer used by whisper-stt /
 *   tts-stream); kept in auth.ts for reference. Grant-check infra errors fail-closed.
 */
export const AUTH_GATE_PATTERNS = {
    requireProUser: {
        statusOnDeny: AUTH_HTTP_STATUS.PRO_REQUIRED,
        message: 'Pro subscription required',
    },
    requireSolonVoiceAccess: {
        statusOnDeny: AUTH_HTTP_STATUS.PRO_REQUIRED,
        message: 'Pro subscription required',
        statusOnInfraError: AUTH_HTTP_STATUS.SERVICE_UNAVAILABLE,
        infraErrorMessage: 'Unable to verify free call eligibility',
    },
    requireProOrActiveSolonCall: {
        statusOnDeny: AUTH_HTTP_STATUS.PRO_REQUIRED,
        message: 'Pro subscription required',
        statusOnInfraError: AUTH_HTTP_STATUS.SERVICE_UNAVAILABLE,
        infraErrorMessage: 'Unable to verify subscription',
    },
} as const;

/** Mirrors whisper-stt / tts-stream auth routing on body.voice_call. */
export function selectVoiceEndpointAuthGate(
    voiceCall?: boolean,
): 'requireSolonVoiceAccess' | 'requireProUser' {
    return voiceCall === true ? 'requireSolonVoiceAccess' : 'requireProUser';
}

/** Minimal AuthError shape for pure tests (matches _shared/auth.ts). */
export class SecurityAuthError extends Error {
    constructor(
        public status: number,
        message: string,
    ) {
        super(message);
        this.name = 'AuthError';
    }
}

/**
 * Mirrors fetchTodayUsage fail-closed branch in _shared/voiceUsage.ts:
 * a DB read error must throw 503, not bypass daily caps.
 */
export function assertVoiceUsageFetchOk(error: { message: string } | null | undefined): void {
    if (error) {
        throw new SecurityAuthError(
            AUTH_HTTP_STATUS.SERVICE_UNAVAILABLE,
            'Voice usage check unavailable',
        );
    }
}
