// A network blip mid-call must never hang the call up as "Session expired".
//
// whisper.ts / tts.ts used to call supabase.auth.getUser() on every turn — a
// network call that resolves user:null on any fetch failure. The null became
// "Sign in required", classifyVoiceError made that FATAL, and the call hung up.
// These tests pin the replacement: identity from the local session, and
// "signed out" only on definitive evidence.

const mockGetSession = jest.fn();
const mockRefreshSession = jest.fn();
jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: {
            getSession: (...a: unknown[]) => mockGetSession(...a),
            refreshSession: (...a: unknown[]) => mockRefreshSession(...a),
            getUser: jest.fn(() => { throw new Error('getUser must not be called by the voice pipeline'); }),
        },
    },
}));

import {
    classifySessionRead,
    classifyVoiceError,
    isDefinitiveAuthError,
    reconcileAuthClassification,
} from '../lib/voiceTurnLogic';
import {
    getVoiceIdentity,
    probeVoiceSession,
    VOICE_SESSION_TRANSIENT_MESSAGE,
} from '../lib/voice/voiceSession';

// Shapes of the supabase-js 2.93 auth errors, duck-typed like the real ones.
const retryable = (status = 0) => Object.assign(new Error('Failed to fetch'), {
    name: 'AuthRetryableFetchError', status, __isAuthError: true,
});
const apiError = (status: number, message = 'Invalid Refresh Token: Refresh Token Not Found') =>
    Object.assign(new Error(message), { name: 'AuthApiError', status, __isAuthError: true });
const sessionMissing = () => Object.assign(new Error('Auth session missing!'), {
    name: 'AuthSessionMissingError', status: 400, __isAuthError: true,
});
const session = { access_token: 'tok-123', user: { id: 'user-1' }, expires_at: 9_999_999_999 };

beforeEach(() => {
    mockGetSession.mockReset();
    mockRefreshSession.mockReset();
});

describe('isDefinitiveAuthError', () => {
    it('network failures are never definitive', () => {
        expect(isDefinitiveAuthError(retryable(0))).toBe(false);
        expect(isDefinitiveAuthError(retryable(503))).toBe(false);
        expect(isDefinitiveAuthError(new Error('Network request failed'))).toBe(false);
        expect(isDefinitiveAuthError(new Error('AUTH_ERROR'))).toBe(false);
        expect(isDefinitiveAuthError(null)).toBe(false);
        expect(isDefinitiveAuthError('offline')).toBe(false);
    });
    it('a refresh token the auth server rejects, or no session at all, is definitive', () => {
        expect(isDefinitiveAuthError(apiError(400))).toBe(true);
        expect(isDefinitiveAuthError(apiError(401))).toBe(true);
        expect(isDefinitiveAuthError(apiError(403))).toBe(true);
        expect(isDefinitiveAuthError(sessionMissing())).toBe(true);
    });
    it('auth-server throttling and timeouts are not proof of sign-out', () => {
        expect(isDefinitiveAuthError(apiError(429, 'too many requests'))).toBe(false);
        expect(isDefinitiveAuthError(apiError(408, 'timeout'))).toBe(false);
        expect(isDefinitiveAuthError(apiError(500, 'boom'))).toBe(false);
    });
});

describe('classifySessionRead', () => {
    it('maps every read outcome', () => {
        expect(classifySessionRead({ hasSession: true })).toBe('signed_in');
        expect(classifySessionRead({ hasSession: false })).toBe('signed_out');
        expect(classifySessionRead({ hasSession: false, error: sessionMissing() })).toBe('signed_out');
        expect(classifySessionRead({ hasSession: false, error: apiError(400) })).toBe('signed_out');
        expect(classifySessionRead({ hasSession: false, error: retryable() })).toBe('unknown');
        expect(classifySessionRead({ hasSession: false, failed: true })).toBe('unknown');
    });
});

describe('reconcileAuthClassification', () => {
    const auth = classifyVoiceError(new Error('AUTH_ERROR'));
    it('an auth error hangs up only when the session is proven gone', () => {
        expect(auth.fatal).toBe(true);
        expect(reconcileAuthClassification(auth, 'signed_out')).toEqual(auth);
    });
    it('otherwise it becomes a bounded transient retry', () => {
        for (const state of ['signed_in', 'unknown'] as const) {
            const r = reconcileAuthClassification(auth, state);
            expect(r.fatal).toBe(false);
            expect(r.kind).toBe('transient');
        }
    });
    it('leaves every non-auth classification alone', () => {
        const pro = classifyVoiceError(new Error('PRO_REQUIRED'));
        const budget = classifyVoiceError(new Error('Daily voice TTS limit reached'));
        expect(reconcileAuthClassification(pro, 'signed_in')).toEqual(pro);
        expect(reconcileAuthClassification(budget, 'unknown')).toEqual(budget);
    });
});

describe('getVoiceIdentity — local session, no network identity call', () => {
    it('returns the user id and bearer from getSession', async () => {
        mockGetSession.mockResolvedValue({ data: { session }, error: null });
        await expect(getVoiceIdentity('Sign in required for voice transcription.')).resolves.toEqual({
            userId: 'user-1',
            headers: { Authorization: 'Bearer tok-123' },
        });
    });

    it('REGRESSION: a network failure during the refresh is a transient retry, not a hang-up', async () => {
        // supabase-js returns { session: null, error: AuthRetryableFetchError }
        // when a near-expiry refresh hits a dead network.
        mockGetSession.mockResolvedValue({ data: { session: null }, error: retryable() });
        const err = await getVoiceIdentity('Sign in required for voice transcription.').catch((e) => e);
        expect(err.message).toBe(VOICE_SESSION_TRANSIENT_MESSAGE);
        const c = classifyVoiceError(err);
        expect(c.fatal).toBe(false);
        expect(c.kind).toBe('transient');
    });

    it('push-to-talk shows the translated network copy for it, never the raw English', () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { resolveVoiceUiError } = require('../lib/userFacingError');
        expect(resolveVoiceUiError(new Error(VOICE_SESSION_TRANSIENT_MESSAGE))).toMatchObject({ kind: 'network' });
    });

    it('a thrown or hung session read is transient too', async () => {
        mockGetSession.mockRejectedValue(new Error('storage exploded'));
        const err = await getVoiceIdentity('Sign in required for read-aloud.').catch((e) => e);
        expect(classifyVoiceError(err).fatal).toBe(false);

        jest.useFakeTimers();
        try {
            mockGetSession.mockReturnValue(new Promise(() => {}));
            const pending = getVoiceIdentity('Sign in required for read-aloud.').catch((e) => e);
            jest.advanceTimersByTime(10_001);
            const hung = await pending;
            expect(hung.message).toBe(VOICE_SESSION_TRANSIENT_MESSAGE);
        } finally {
            jest.useRealTimers();
        }
    });

    it('no stored session, or a rejected refresh token, is a genuine sign-out (fatal)', async () => {
        mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
        const none = await getVoiceIdentity('Sign in required for voice transcription.').catch((e) => e);
        expect(none.message).toBe('Sign in required for voice transcription.');
        expect(classifyVoiceError(none)).toMatchObject({ kind: 'auth', fatal: true });

        mockGetSession.mockResolvedValue({ data: { session: null }, error: apiError(400) });
        const revoked = await getVoiceIdentity('Sign in required for read-aloud.').catch((e) => e);
        expect(classifyVoiceError(revoked)).toMatchObject({ kind: 'auth', fatal: true });
    });
});

describe('probeVoiceSession — the check an auth error must pass before hanging up', () => {
    it('a successful refresh means signed in (the retry uses the fresh token)', async () => {
        mockRefreshSession.mockResolvedValue({ data: { session }, error: null });
        await expect(probeVoiceSession()).resolves.toBe('signed_in');
    });
    it('a network failure means unknown (keep the call)', async () => {
        mockRefreshSession.mockResolvedValue({ data: { session: null }, error: retryable() });
        await expect(probeVoiceSession()).resolves.toBe('unknown');
        mockRefreshSession.mockRejectedValue(new Error('socket hang up'));
        await expect(probeVoiceSession()).resolves.toBe('unknown');
    });
    it('a revoked refresh token or no session means signed out', async () => {
        mockRefreshSession.mockResolvedValue({ data: { session: null }, error: apiError(400) });
        await expect(probeVoiceSession()).resolves.toBe('signed_out');
        mockRefreshSession.mockResolvedValue({ data: { session: null }, error: sessionMissing() });
        await expect(probeVoiceSession()).resolves.toBe('signed_out');
    });
});
