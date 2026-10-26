/**
 * __tests__/userFacingError.test.ts
 *
 * Coverage for lib/userFacingError — proxy error/reason parsing, sentinel
 * mapping, and context-aware UI normalization. Tests exercise real exported
 * pure helpers (not source-string mirrors).
 */

import {
    USER_FACING_MESSAGES,
    isInfrastructureFailure,
    normalizeUserFacingError,
    parseProxyErrorFields,
    resolveProxyErrorSentinel,
    resolveVoiceUiError,
} from '../lib/userFacingError';

describe('parseProxyErrorFields', () => {
    it('reads error and optional reason', () => {
        expect(
            parseProxyErrorFields({
                error: 'quota_check_unavailable',
                reason: 'Unable to verify Atlas message quota',
            }),
        ).toEqual({
            error: 'quota_check_unavailable',
            reason: 'Unable to verify Atlas message quota',
        });
    });

    it('defaults missing fields to empty strings', () => {
        expect(parseProxyErrorFields({ error: 'RATE_LIMIT' })).toEqual({
            error: 'RATE_LIMIT',
            reason: '',
        });
        expect(parseProxyErrorFields(null)).toEqual({ error: '', reason: '' });
        expect(parseProxyErrorFields('boom')).toEqual({ error: '', reason: '' });
    });

    it('stringifies non-string error/reason values', () => {
        expect(parseProxyErrorFields({ error: 503, reason: true })).toEqual({
            error: '503',
            reason: 'true',
        });
    });
});

describe('resolveProxyErrorSentinel', () => {
    it('preserves AUTH_ERROR / PRO_REQUIRED / RATE_LIMIT / ATLAS_QUOTA contracts', () => {
        expect(resolveProxyErrorSentinel(401, 'unauthorized')).toBe('AUTH_ERROR');
        expect(resolveProxyErrorSentinel(402, 'Pro subscription required')).toBe('PRO_REQUIRED');
        expect(resolveProxyErrorSentinel(429, 'too many')).toBe('RATE_LIMIT');
        expect(resolveProxyErrorSentinel(429, 'atlas_quota_exceeded')).toBe('ATLAS_QUOTA');
        expect(resolveProxyErrorSentinel(500, 'something 429 elsewhere')).toBe('RATE_LIMIT');
    });

    it('maps HTTP 503 to SERVICE_UNAVAILABLE', () => {
        expect(resolveProxyErrorSentinel(503, 'Service Unavailable')).toBe('SERVICE_UNAVAILABLE');
        expect(resolveProxyErrorSentinel(503, '')).toBe('SERVICE_UNAVAILABLE');
    });

    it('maps quota_check_unavailable + reason to SERVICE_UNAVAILABLE', () => {
        expect(
            resolveProxyErrorSentinel(
                503,
                'quota_check_unavailable',
                'Unable to verify free call eligibility',
            ),
        ).toBe('SERVICE_UNAVAILABLE');
        expect(
            resolveProxyErrorSentinel(
                0,
                'quota_check_unavailable',
                'Unable to verify Atlas message quota',
            ),
        ).toBe('SERVICE_UNAVAILABLE');
    });

    it('maps rate_limit_unavailable to SERVICE_UNAVAILABLE', () => {
        expect(resolveProxyErrorSentinel(503, 'rate_limit_unavailable')).toBe(
            'SERVICE_UNAVAILABLE',
        );
        expect(resolveProxyErrorSentinel(0, 'rate_limit_unavailable')).toBe('SERVICE_UNAVAILABLE');
    });

    it('maps Unable to verify subscription / free call eligibility phrases', () => {
        expect(resolveProxyErrorSentinel(503, 'Unable to verify subscription')).toBe(
            'SERVICE_UNAVAILABLE',
        );
        expect(resolveProxyErrorSentinel(0, '', 'Unable to verify free call eligibility')).toBe(
            'SERVICE_UNAVAILABLE',
        );
    });

    it('maps Voice usage check unavailable', () => {
        expect(resolveProxyErrorSentinel(503, 'Voice usage check unavailable')).toBe(
            'SERVICE_UNAVAILABLE',
        );
    });

    it('maps SERVER_CONFIG for not-configured 500s', () => {
        expect(resolveProxyErrorSentinel(500, 'Gemini API key not configured')).toBe(
            'SERVER_CONFIG',
        );
    });

    it('returns null for unknown failures', () => {
        expect(resolveProxyErrorSentinel(500, 'unexpected boom')).toBeNull();
        expect(resolveProxyErrorSentinel(404, 'missing')).toBeNull();
    });
});

describe('isInfrastructureFailure', () => {
    it('is true for 503 and known infra slugs/phrases', () => {
        expect(isInfrastructureFailure(503, '')).toBe(true);
        expect(isInfrastructureFailure(undefined, 'quota_check_unavailable')).toBe(true);
        expect(isInfrastructureFailure(undefined, 'SERVICE_UNAVAILABLE')).toBe(true);
        expect(isInfrastructureFailure(undefined, 'Voice usage check unavailable')).toBe(true);
        expect(
            isInfrastructureFailure(undefined, '', 'Unable to verify free action quota'),
        ).toBe(true);
    });

    it('is false for ordinary errors', () => {
        expect(isInfrastructureFailure(500, 'unexpected')).toBe(false);
        expect(isInfrastructureFailure(429, 'Daily voice STT limit reached')).toBe(false);
    });
});

describe('normalizeUserFacingError', () => {
    const infraInputs = [
        'quota_check_unavailable',
        'rate_limit_unavailable',
        'Voice usage check unavailable',
        'Unable to verify subscription',
        'Unable to verify free call eligibility',
        'SERVICE_UNAVAILABLE',
        new Error('SERVICE_UNAVAILABLE'),
        { status: 503, message: 'Service Unavailable' },
        { code: 'quota_check_unavailable', message: 'Unable to verify Atlas message quota' },
    ];

    it.each(infraInputs)('never surfaces raw infra string for %p (voice)', (input) => {
        const n = normalizeUserFacingError(input, 'voice');
        expect(n.kind).toBe('service_unavailable');
        expect(n.message).toBe(USER_FACING_MESSAGES.voiceServiceUnavailable);
        expect(n.message).not.toMatch(
            /quota_check_unavailable|rate_limit_unavailable|Voice usage|Unable to verify|SERVICE_UNAVAILABLE|503/i,
        );
    });

    it('uses general outage copy outside voice context', () => {
        const n = normalizeUserFacingError('quota_check_unavailable', 'general');
        expect(n.message).toBe(USER_FACING_MESSAGES.serviceUnavailable);
    });

    it('maps AUTH_ERROR to sign-in-again copy', () => {
        const n = normalizeUserFacingError(new Error('AUTH_ERROR'), 'voice');
        expect(n.kind).toBe('auth');
        expect(n.message).toBe(USER_FACING_MESSAGES.auth);
        expect(n.message.toLowerCase()).toMatch(/sign in/);
    });

    it('maps PRO_REQUIRED without exposing sentinel', () => {
        const n = normalizeUserFacingError('PRO_REQUIRED', 'voice');
        expect(n.kind).toBe('pro_required');
        expect(n.message).toBe(USER_FACING_MESSAGES.proRequired);
        expect(n.message).not.toContain('PRO_REQUIRED');
    });

    it('maps RATE_LIMIT with voice-aware copy', () => {
        expect(normalizeUserFacingError('RATE_LIMIT', 'voice').message).toBe(
            USER_FACING_MESSAGES.voiceRateLimit,
        );
        expect(normalizeUserFacingError('RATE_LIMIT', 'edge').message).toBe(
            USER_FACING_MESSAGES.rateLimit,
        );
    });

    it('keeps actionable daily budget messages', () => {
        const reason =
            'Daily voice transcription limit reached (45 min). About 0.0 min left today — try again tomorrow or keep messages shorter.';
        const n = normalizeUserFacingError(reason, 'voice');
        expect(n.kind).toBe('budget');
        expect(n.message).toContain('Daily voice transcription limit');
    });

    it('preserves short human local messages', () => {
        expect(normalizeUserFacingError('No audio captured. Try again.', 'voice').message).toBe(
            'No audio captured. Try again.',
        );
        expect(
            normalizeUserFacingError('Microphone permission is required to record voice.', 'voice')
                .message,
        ).toMatch(/Microphone permission/);
    });

    it('does not pass through ALL_CAPS machine tokens as UI text', () => {
        const n = normalizeUserFacingError('WEIRD_INTERNAL_TOKEN', 'voice');
        expect(n.message).toBe(USER_FACING_MESSAGES.generic);
        expect(n.message).not.toBe('WEIRD_INTERNAL_TOKEN');
    });
});

describe('resolveVoiceUiError', () => {
    it('routes Pro to paywall action', () => {
        const r = resolveVoiceUiError(new Error('PRO_REQUIRED'));
        expect(r.action).toBe('pro_required');
        expect(r.kind).toBe('pro_required');
    });

    it('routes Pro subscription required string to paywall action', () => {
        expect(resolveVoiceUiError('Pro subscription required').action).toBe('pro_required');
    });

    it('routes temporary voice outage to safe show_message', () => {
        const r = resolveVoiceUiError('Voice usage check unavailable');
        expect(r.action).toBe('show_message');
        expect(r.message).toBe(USER_FACING_MESSAGES.voiceServiceUnavailable);
    });

    it('routes auth to show_message asking to sign in again', () => {
        const r = resolveVoiceUiError(new Error('AUTH_ERROR'));
        expect(r.action).toBe('show_message');
        expect(r.kind).toBe('auth');
        expect(r.message).toBe(USER_FACING_MESSAGES.auth);
    });
});

describe('P8 the free-Pro pilot refusing new work (PostgREST PT402 / access_required)', () => {
    it('reads the PostgREST error as access_required, never a generic failure', () => {
        // PostgREST reports the trigger's sqlstate as `code` and sets no http status.
        const n = normalizeUserFacingError({ code: 'PT402', message: 'access_required', details: null, hint: 'Subscribe to Stash Pro to add new records.' });
        expect(n.kind).toBe('access_required');
        expect(n.code).toBe('access_required');
        expect(n.message).toBe(USER_FACING_MESSAGES.accessRequired);
        expect(n.message).not.toBe(USER_FACING_MESSAGES.generic);
    });

    it('reads it from a thrown Error, the bare slug, and an edge 402 carrying the slug', () => {
        expect(normalizeUserFacingError(new Error('access_required')).kind).toBe('access_required');
        expect(normalizeUserFacingError('access_required').kind).toBe('access_required');
        expect(normalizeUserFacingError({ message: 'access_required', status: 402 }).kind).toBe('access_required');
    });

    it('a plain 402 stays pro_required (the legacy paywall path), and a lookalike code is not a refusal', () => {
        expect(normalizeUserFacingError({ status: 402, message: 'Pro subscription required' }).kind).toBe('pro_required');
        expect(normalizeUserFacingError({ code: 'P0001', message: 'pro_required' }).kind).not.toBe('access_required');
    });

    it('the message says nothing was changed', () => {
        expect(USER_FACING_MESSAGES.accessRequired).toBe('Adding this needs Stash Pro. Nothing was changed.');
    });
});
