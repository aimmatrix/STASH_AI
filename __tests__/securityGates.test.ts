/**
 * __tests__/securityGates.test.ts
 *
 * Locks documented server-side auth / voice-usage gate contracts from
 * supabase/functions/_shared/auth.ts and voiceUsage.ts. Edge functions are
 * Deno-only, so pure mirrors in lib/securityGates.ts are the jest surface.
 */

import * as fs from 'fs';
import * as path from 'path';
import {
    AUTH_GATE_PATTERNS,
    AUTH_HTTP_STATUS,
    SecurityAuthError,
    assertVoiceUsageFetchOk,
    selectVoiceEndpointAuthGate,
} from '../lib/securityGates';

describe('auth gate routing — whisper-stt / tts-stream', () => {
    it('voice_call:true → requireSolonVoiceAccess (Pro OR free Solon call)', () => {
        expect(selectVoiceEndpointAuthGate(true)).toBe('requireSolonVoiceAccess');
    });

    it('voice_call omitted/false → requireProUser (Atlas dictation / read-aloud)', () => {
        expect(selectVoiceEndpointAuthGate(false)).toBe('requireProUser');
        expect(selectVoiceEndpointAuthGate(undefined)).toBe('requireProUser');
    });
});

describe('documented auth gate HTTP statuses', () => {
    it('requireProUser denies with 402', () => {
        expect(AUTH_GATE_PATTERNS.requireProUser.statusOnDeny).toBe(AUTH_HTTP_STATUS.PRO_REQUIRED);
        expect(AUTH_GATE_PATTERNS.requireProUser.message).toBe('Pro subscription required');
    });

    it('requireSolonVoiceAccess infra errors fail-closed with 503', () => {
        expect(AUTH_GATE_PATTERNS.requireSolonVoiceAccess.statusOnInfraError).toBe(
            AUTH_HTTP_STATUS.SERVICE_UNAVAILABLE,
        );
        expect(AUTH_GATE_PATTERNS.requireSolonVoiceAccess.infraErrorMessage).toBe(
            'Unable to verify free call eligibility',
        );
    });

    it('requireProOrActiveSolonCall grant-check infra errors fail-closed with 503', () => {
        expect(AUTH_GATE_PATTERNS.requireProOrActiveSolonCall.statusOnInfraError).toBe(
            AUTH_HTTP_STATUS.SERVICE_UNAVAILABLE,
        );
        expect(AUTH_GATE_PATTERNS.requireProOrActiveSolonCall.infraErrorMessage).toBe(
            'Unable to verify subscription',
        );
    });
});

describe('voiceUsage fetch fail-closed (503)', () => {
    it('throws AuthError 503 when the voice_usage read fails', () => {
        expect(() => assertVoiceUsageFetchOk({ message: 'connection refused' })).toThrow(
            SecurityAuthError,
        );
        try {
            assertVoiceUsageFetchOk({ message: 'timeout' });
        } catch (e) {
            expect(e).toBeInstanceOf(SecurityAuthError);
            expect((e as SecurityAuthError).status).toBe(503);
            expect((e as SecurityAuthError).message).toBe('Voice usage check unavailable');
        }
    });

    it('passes when there is no fetch error', () => {
        expect(() => assertVoiceUsageFetchOk(null)).not.toThrow();
        expect(() => assertVoiceUsageFetchOk(undefined)).not.toThrow();
    });

    it('server voiceUsage.ts mirrors the same fail-closed message', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '../supabase/functions/_shared/voiceUsage.ts'),
            'utf8',
        );
        expect(src).toContain("throw new AuthError(503, 'Voice usage check unavailable')");
        expect(src).toContain('fail-closed');
    });
});
