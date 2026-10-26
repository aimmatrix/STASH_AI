/**
 * Pure user-facing error normalization for edge/voice/gemini fail-closed paths.
 *
 * Server and machine strings (quota_check_unavailable, Voice usage check
 * unavailable, raw 503 text, etc.) must never reach Alert / onError callbacks.
 * Call sites map thrown values through these helpers before presenting UI.
 */

export type UserFacingErrorKind =
    | 'pro_required'
    // The free-Pro pilot refused new work (PostgREST PT402 / access_required): route it
    // to the access screens, never a generic "couldn't save".
    | 'access_required'
    | 'auth'
    | 'rate_limit'
    | 'service_unavailable'
    | 'budget'
    | 'server_config'
    | 'network'
    | 'generic';

export type UserFacingErrorContext = 'voice' | 'general' | 'edge';

export type ProxyErrorSentinel =
    | 'AUTH_ERROR'
    | 'PRO_REQUIRED'
    | 'ATLAS_QUOTA'
    | 'RATE_LIMIT'
    | 'SERVER_CONFIG'
    | 'SERVICE_UNAVAILABLE';

export interface NormalizedUserFacingError {
    kind: UserFacingErrorKind;
    /** Safe to show in Alert / onError — never a raw server slug. */
    message: string;
    /** Stable internal code when known. */
    code?: ProxyErrorSentinel | string;
}

export const USER_FACING_MESSAGES = {
    voiceServiceUnavailable: 'Voice is temporarily unavailable. Try again in a moment.',
    serviceUnavailable: 'This feature is temporarily unavailable. Try again in a moment.',
    auth: 'Your session has expired. Please sign in again.',
    proRequired: 'This feature requires Stash Pro.',
    accessRequired: 'Adding this needs Stash Pro. Nothing was changed.',
    rateLimit: 'Too many requests — please wait a moment and try again.',
    voiceRateLimit: 'Voice is busy right now. Try again in a moment.',
    serverConfig: 'This service is not configured yet. Please contact support.',
    network: "We couldn't reach Stash AI. Check your internet and try again.",
    generic: 'Something went wrong. Please try again.',
} as const;

/** Machine / infra error tokens that must never be shown raw. */
const INFRA_SLUGS = [
    'quota_check_unavailable',
    'rate_limit_unavailable',
    'service_unavailable',
    'SERVICE_UNAVAILABLE',
] as const;

const INFRA_PHRASE_RE =
    /voice usage check unavailable|unable to verify (?:subscription|free call eligibility|atlas message quota|free action quota)/i;

function extractRaw(err: unknown): { message: string; code?: string; status?: number } {
    if (err == null) return { message: '' };
    if (typeof err === 'string') return { message: err };
    if (err instanceof Error) {
        const anyErr = err as Error & { code?: unknown; status?: unknown };
        return {
            message: err.message ?? '',
            code: typeof anyErr.code === 'string' ? anyErr.code : undefined,
            status: typeof anyErr.status === 'number' ? anyErr.status : undefined,
        };
    }
    if (typeof err === 'object') {
        const o = err as { message?: unknown; code?: unknown; status?: unknown; error?: unknown };
        const message =
            typeof o.message === 'string'
                ? o.message
                : typeof o.error === 'string'
                  ? o.error
                  : '';
        return {
            message,
            code: typeof o.code === 'string' ? o.code : undefined,
            status: typeof o.status === 'number' ? o.status : undefined,
        };
    }
    return { message: String(err) };
}

/**
 * Parse gemini-proxy / edge JSON error bodies that carry `error` plus optional `reason`.
 */
export function parseProxyErrorFields(body: unknown): { error: string; reason: string } {
    if (!body || typeof body !== 'object') return { error: '', reason: '' };
    const o = body as { error?: unknown; reason?: unknown };
    return {
        error: typeof o.error === 'string' ? o.error : o.error != null ? String(o.error) : '',
        reason: typeof o.reason === 'string' ? o.reason : o.reason != null ? String(o.reason) : '',
    };
}

export function isInfrastructureFailure(
    status: number | undefined,
    error: string,
    reason = '',
): boolean {
    if (status === 503) return true;
    const combined = `${error} ${reason}`.trim();
    if (!combined) return false;
    if (INFRA_SLUGS.some((s) => combined.includes(s))) return true;
    if (INFRA_PHRASE_RE.test(combined)) return true;
    return false;
}

/**
 * Map HTTP status + proxy `error`/`reason` to a stable client sentinel.
 * Returns null when the failure is not one of the known contracts (caller
 * should apply its own fallback without leaking infra strings when possible).
 */
export function resolveProxyErrorSentinel(
    status: number,
    error: string,
    reason = '',
): ProxyErrorSentinel | null {
    const serverMsg = error || '';
    const reasonMsg = reason || '';
    const combined = `${serverMsg} ${reasonMsg}`;

    if (status === 401) return 'AUTH_ERROR';
    if (status === 402) return 'PRO_REQUIRED';
    if (status === 429) {
        if (combined.includes('atlas_quota_exceeded')) return 'ATLAS_QUOTA';
        return 'RATE_LIMIT';
    }
    if (combined.includes('429')) return 'RATE_LIMIT';

    if (isInfrastructureFailure(status, serverMsg, reasonMsg)) {
        return 'SERVICE_UNAVAILABLE';
    }

    if (status === 500 && combined.includes('not configured')) return 'SERVER_CONFIG';
    if (serverMsg.includes('not configured') || reasonMsg.includes('not configured')) {
        return 'SERVER_CONFIG';
    }
    if (combined.includes('atlas_quota_exceeded')) return 'ATLAS_QUOTA';

    return null;
}

function messageForKind(
    kind: UserFacingErrorKind,
    context: UserFacingErrorContext,
    fallbackRaw?: string,
): string {
    switch (kind) {
        case 'pro_required':
            return USER_FACING_MESSAGES.proRequired;
        case 'access_required':
            return USER_FACING_MESSAGES.accessRequired;
        case 'auth':
            return USER_FACING_MESSAGES.auth;
        case 'rate_limit':
            return context === 'voice'
                ? USER_FACING_MESSAGES.voiceRateLimit
                : USER_FACING_MESSAGES.rateLimit;
        case 'service_unavailable':
            return context === 'voice'
                ? USER_FACING_MESSAGES.voiceServiceUnavailable
                : USER_FACING_MESSAGES.serviceUnavailable;
        case 'server_config':
            return USER_FACING_MESSAGES.serverConfig;
        case 'network':
            return USER_FACING_MESSAGES.network;
        case 'budget':
            // Client budget reasons are already written for humans — keep them.
            return fallbackRaw && fallbackRaw.trim().length > 0
                ? fallbackRaw.trim()
                : 'Daily voice limit reached. Try again tomorrow.';
        case 'generic':
        default:
            return USER_FACING_MESSAGES.generic;
    }
}

/**
 * Context-aware normalizer for voice buttons, edge hooks, and similar UI.
 * Always returns a safe `message` — never passes through infra/machine strings.
 */
export function normalizeUserFacingError(
    err: unknown,
    context: UserFacingErrorContext = 'general',
): NormalizedUserFacingError {
    const { message: raw, code, status } = extractRaw(err);
    const combined = `${code ?? ''} ${raw}`.trim();

    // The pilot's refusal of new work. PostgREST reports it with code PT402 and NO http status,
    // and an edge function may answer 402 with the same slug, so it is read before the generic
    // 402 -> pro_required below (which would send an expired member to the legacy paywall).
    if (code === 'PT402' || code === 'access_required' || /\baccess_required\b/.test(combined)) {
        return {
            kind: 'access_required',
            message: messageForKind('access_required', context),
            code: 'access_required',
        };
    }

    // Known sentinels (exact or embedded)
    if (
        combined === 'PRO_REQUIRED' ||
        /PRO_REQUIRED/.test(combined) ||
        /pro subscription required/i.test(raw) ||
        code === 'pro_required' ||
        status === 402
    ) {
        return {
            kind: 'pro_required',
            message: messageForKind('pro_required', context),
            code: 'PRO_REQUIRED',
        };
    }

    if (
        combined === 'AUTH_ERROR' ||
        combined.includes('AUTH_ERROR') ||
        status === 401 ||
        /sign in required|session expired|unauthor/i.test(raw)
    ) {
        return {
            kind: 'auth',
            message: messageForKind('auth', context),
            code: 'AUTH_ERROR',
        };
    }

    if (
        combined === 'RATE_LIMIT' ||
        combined.includes('RATE_LIMIT') ||
        status === 429 ||
        /\b429\b/.test(raw)
    ) {
        return {
            kind: 'rate_limit',
            message: messageForKind('rate_limit', context),
            code: 'RATE_LIMIT',
        };
    }

    if (combined === 'SERVER_CONFIG' || combined.includes('SERVER_CONFIG')) {
        return {
            kind: 'server_config',
            message: messageForKind('server_config', context),
            code: 'SERVER_CONFIG',
        };
    }

    if (
        combined === 'SERVICE_UNAVAILABLE' ||
        isInfrastructureFailure(status, raw, code ?? '') ||
        isInfrastructureFailure(status, code ?? '', raw)
    ) {
        return {
            kind: 'service_unavailable',
            message: messageForKind('service_unavailable', context),
            code: 'SERVICE_UNAVAILABLE',
        };
    }

    // Daily budget copy from client ledger / server voice caps — keep actionable text.
    if (/daily (voice|read-aloud|transcription|.*limit)/i.test(raw)) {
        return {
            kind: 'budget',
            message: messageForKind('budget', context, raw),
        };
    }

    if (/network|fetch failed|failed to fetch|timeout|reach/i.test(raw)) {
        return {
            kind: 'network',
            message: messageForKind('network', context),
            code: 'NETWORK',
        };
    }

    // Any leftover infra-looking token → safe outage copy (never pass through).
    if (INFRA_SLUGS.some((s) => raw.includes(s)) || INFRA_PHRASE_RE.test(raw)) {
        return {
            kind: 'service_unavailable',
            message: messageForKind('service_unavailable', context),
            code: 'SERVICE_UNAVAILABLE',
        };
    }

    // Preserve short, already-human local messages (mic, empty audio, etc.).
    const trimmed = raw.trim();
    const looksMachine =
        !trimmed ||
        /^[A-Z][A-Z0-9_]{2,}$/.test(trimmed) ||
        /non-2xx/i.test(trimmed) ||
        trimmed.length > 220;

    if (!looksMachine) {
        return { kind: 'generic', message: trimmed };
    }

    return {
        kind: 'generic',
        message: messageForKind('generic', context),
    };
}

/**
 * Voice button helper: Pro → paywall callback; everything else → safe onError text.
 * Returns the action taken so callers can branch if needed.
 */
export function resolveVoiceUiError(err: unknown): {
    action: 'pro_required' | 'show_message';
    message: string;
    kind: UserFacingErrorKind;
} {
    const normalized = normalizeUserFacingError(err, 'voice');
    if (normalized.kind === 'pro_required') {
        return { action: 'pro_required', message: normalized.message, kind: normalized.kind };
    }
    return { action: 'show_message', message: normalized.message, kind: normalized.kind };
}
