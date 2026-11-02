/**
 * __tests__/authContextTokenRefresh.test.tsx
 *
 * Regression coverage for the onboarding status in context/AuthContext.tsx.
 *
 * applySession runs for EVERY onAuthStateChange event. It used to reset
 * hasCompletedOnboarding to null and re-read the profile each time, so the
 * hourly TOKEN_REFRESHED — and the refresh that fires when the app returns
 * from an hour or more in the background — blanked the flag for up to
 * PROFILE_STATUS_TIMEOUT_MS. Every gate on `=== true` read that as "not
 * ready": app/voice-expense.tsx cancelled a live recording (2026-09-22) and
 * the username gate (LaunchTakeovers, components/UsernameGateHost.tsx) dropped
 * its form mid-typing.
 *
 * These tests pin:
 *   - a token refresh for the same user keeps a known status, with no
 *     re-read, and still adopts the refreshed session
 *   - a user switch resets the status and re-reads it for the new user
 *   - switching away and back does not reuse the first user's status
 *   - signing out and back in as the same user re-reads the status
 *   - an unknown status (read failed, nothing cached) is still re-read
 *   - a status answered from the cache (slow or offline launch) is re-read
 *     on the next event, which fills in the profile fields it left empty
 *   - the password-recovery guard still ignores recovery sessions
 *   - an anonymous session is never identified and never owns a push token,
 *     and signing out of one keeps the analytics id (no posthog.reset)
 *   - a website money check waiting in memory for Money Scan is dropped when
 *     the signed-in account changes or signs out, never on a token refresh
 *     (lib/webAudit.resetWebAuditSessionState)
 *   - analytics identity (final_design.md §D.1): exactly one reset per person
 *     boundary (sign-out, or an account switch with no sign-out), none for a
 *     transient null session or an anonymous -> real upgrade; before-reset
 *     hooks, then identity_reset{cause}, then reset(); no identify when PostHog
 *     already holds that user; a SIGNED_OUT with nobody identified still resets
 *     but sends no identity_reset (it is not a forced sign-out)
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { recordActiveDay } from '../lib/firstDaysGate';
import { syncNotificationStateToProfile } from '../lib/notificationPermission';
import { registerPushToken } from '../lib/notificationService';
import { touchLastActive } from '../lib/lastActive';
import { initRevenueCat } from '../lib/subscription';
import { claimDraft } from '../lib/onboardingDraft';
import { resetCoachIntensityStore } from '../hooks/useCoachIntensity';
import { resetSolonCharacterStore } from '../hooks/useSolonCharacter';
import { resetWebAuditSessionState } from '../lib/webAudit';
import { clearUnseenReferralGrant } from '../lib/referral';
import { posthog } from '../lib/posthog';
import { Analytics } from '../lib/analytics';
import { registerBeforeResetHook } from '../lib/analyticsBus';
import { noteIdentityResetCause, takeIdentityResetCause } from '../lib/analyticsContext';
import { isPasswordRecoveryInProgress } from '../lib/recoveryFlow';
import { cancelAllPendingReviewAsks } from '../lib/reviewMoments';
import { clearPlanChangedMarkers } from '../lib/planChangedMarker';
import { clearDashboardCache } from '../lib/dashboardCache';

type TestSession = {
    access_token: string;
    user: { id: string; is_anonymous: boolean; created_at: string };
};
type AuthHandler = (event: string, session: TestSession | null) => void;
type ProfileReply = {
    data: { has_completed_onboarding: boolean; username: string } | null;
    error: { message: string } | null;
};

const mockAuthHandlers: AuthHandler[] = [];
/** The session supabase.auth.getSession() restores on mount. */
const mockBoot: { session: TestSession | null } = { session: null };
/** User id of every profiles read, in order. */
const mockProfileReads: string[] = [];
/** has_completed_onboarding per user. A user missing here gets a read error. */
const mockOnboarded: Record<string, boolean> = {};
/** While `on`, profile reads stay pending until the test answers them. */
const mockHold: { on: boolean; waiting: (() => void)[] } = { on: false, waiting: [] };
const mockRouter = { replace: jest.fn() };
/** What supabase.auth.signUp answers. */
const mockSignUp: { reply: { data: { user: { identities?: unknown[] } | null }; error: { message: string } | null } } = {
    reply: { data: { user: { identities: [{}] } }, error: null },
};

function mockReadProfile(userId: string): Promise<ProfileReply> {
    mockProfileReads.push(userId);
    const reply = (): ProfileReply =>
        userId in mockOnboarded
            ? { data: { has_completed_onboarding: mockOnboarded[userId], username: `${userId}-name` }, error: null }
            : { data: null, error: { message: 'network down' } };
    if (!mockHold.on) return Promise.resolve(reply());
    return new Promise((resolve) => {
        mockHold.waiting.push(() => resolve(reply()));
    });
}

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: {
            getSession: jest.fn(async () => ({ data: { session: mockBoot.session } })),
            onAuthStateChange: jest.fn((handler: AuthHandler) => {
                mockAuthHandlers.push(handler);
                return { data: { subscription: { unsubscribe: jest.fn() } } };
            }),
            signOut: jest.fn(async () => ({ error: null })),
            signUp: jest.fn(async () => mockSignUp.reply),
        },
        from: jest.fn(() => {
            let userId = '';
            const builder = {
                select: () => builder,
                eq: (_column: string, value: string) => {
                    userId = value;
                    return builder;
                },
                single: () => mockReadProfile(userId),
            };
            return builder;
        }),
    },
}));

// Native-backed modules the provider imports; none are under test here.
jest.mock('expo-router', () => ({
    useSegments: () => ['(tabs)'],
    useRouter: () => mockRouter,
    useRootNavigationState: () => ({ key: 'root' }),
}));
jest.mock('expo-web-browser', () => ({
    maybeCompleteAuthSession: jest.fn(),
    openAuthSessionAsync: jest.fn(),
}));
jest.mock('expo-auth-session', () => ({ makeRedirectUri: jest.fn(() => 'stashai://auth-callback') }));
jest.mock('expo-apple-authentication', () => ({
    signInAsync: jest.fn(),
    AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
}));
jest.mock('expo-notifications', () => ({
    cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined),
}));
jest.mock('../lib/referral', () => ({ resetReferralSessionState: jest.fn(), clearUnseenReferralGrant: jest.fn(async () => undefined) }));
jest.mock('../lib/recoveryFlow', () => ({
    isPasswordRecoveryInProgress: jest.fn(() => false),
    consumeRecoveryPendingMarker: jest.fn(async () => false),
}));
jest.mock('../lib/subscription', () => ({
    initRevenueCat: jest.fn(async () => undefined),
    logOutRevenueCat: jest.fn(async () => undefined),
    resetProSyncState: jest.fn(),
}));
jest.mock('../lib/notificationService', () => ({
    registerPushToken: jest.fn(async () => undefined),
    refreshPushTokenIfGranted: jest.fn(async () => undefined),
}));
jest.mock('../lib/lastActive', () => ({ touchLastActive: jest.fn(async () => undefined) }));
/**
 * PostHog's identity, simulated as the SDK does it: identify() moves the
 * current id aside as the anonymous id and makes the user the distinct id;
 * reset() mints a fresh device id that is both (nobody identified).
 */
const mockPostHogState = { distinctId: 'device-0', anonymousId: 'device-0', resets: 0 };
jest.mock('../lib/posthog', () => ({
    posthog: {
        identify: jest.fn((id: string) => {
            if (id === mockPostHogState.distinctId) return;
            mockPostHogState.anonymousId = mockPostHogState.distinctId;
            mockPostHogState.distinctId = id;
        }),
        reset: jest.fn(() => {
            mockPostHogState.distinctId = `device-${++mockPostHogState.resets}`;
            mockPostHogState.anonymousId = mockPostHogState.distinctId;
        }),
        getDistinctId: jest.fn(() => mockPostHogState.distinctId),
        getAnonymousId: jest.fn(() => mockPostHogState.anonymousId),
        register: jest.fn(),
        capture: jest.fn(),
    },
}));
/** One stable mock per builder, so calls (and their order) can be asserted. */
const mockAnalyticsFns: Record<string, jest.Mock> = {};
jest.mock('../lib/analytics', () => ({
    Analytics: new Proxy({}, { get: (_t, key: string) => (mockAnalyticsFns[key] ??= jest.fn()) }),
    trackSignUpIfNew: jest.fn(async () => undefined),
    setPersonProps: jest.fn(),
}));
jest.mock('../hooks/useSolonCharacter', () => ({ resetSolonCharacterStore: jest.fn() }));
jest.mock('../hooks/useCoachIntensity', () => ({ resetCoachIntensityStore: jest.fn() }));
jest.mock('../lib/webAudit', () => ({ resetWebAuditSessionState: jest.fn() }));
jest.mock('../lib/cache/persistentCache', () => ({ invalidate: jest.fn(async () => undefined) }));
jest.mock('../lib/widgetSnapshot', () => ({ clearWidgetSnapshot: jest.fn() }));
jest.mock('../lib/deviceHistory', () => ({
    hasSignedInBefore: jest.fn(async () => true),
    markSignedIn: jest.fn(async () => undefined),
}));
jest.mock('../lib/onboardingDraft', () => ({
    clearDraft: jest.fn(async () => undefined),
    claimDraft: jest.fn(async () => undefined),
}));
jest.mock('../lib/plan/planDraft', () => ({ clearPlanDraft: jest.fn(async () => undefined), readPlanDraft: jest.fn(async () => null) }));
jest.mock('../lib/plan/planHome', () => ({ clearPlanHome: jest.fn(async () => undefined) }));
jest.mock('../lib/firstDaysGate', () => ({ recordActiveDay: jest.fn(async () => undefined) }));
jest.mock('../lib/reviewMoments', () => ({ cancelAllPendingReviewAsks: jest.fn() }));
jest.mock('../lib/planChangedMarker', () => ({ clearPlanChangedMarkers: jest.fn(async () => undefined) }));
jest.mock('../lib/dashboardCache', () => ({ clearDashboardCache: jest.fn(async () => undefined) }));
jest.mock('../lib/notificationPermission', () => ({
    syncNotificationStateToProfile: jest.fn(async () => undefined),
}));

/**
 * A NEW session and user object on every call: supabase-js re-issues both on
 * each refresh, and reusing one object would hide reference-keyed bugs.
 */
function sessionFor(userId: string, accessToken: string): TestSession {
    return {
        access_token: accessToken,
        user: { id: userId, is_anonymous: false, created_at: '2026-01-01T00:00:00Z' },
    };
}

/** An anonymous session (onboarding scan, pre-sign-up). */
function anonymousSessionFor(userId: string, accessToken: string): TestSession {
    const session = sessionFor(userId, accessToken);
    return { ...session, user: { ...session.user, is_anonymous: true } };
}

/** Deliver an auth event to the provider's listener, as supabase-js does. */
const emit = (event: string, session: TestSession | null) =>
    act(async () => {
        mockAuthHandlers[mockAuthHandlers.length - 1](event, session);
    });

/** Answer every held profile read. */
const answerHeldReads = () =>
    act(async () => {
        mockHold.on = false;
        for (const answer of mockHold.waiting.splice(0)) answer();
    });

/**
 * Mount the provider with `userId`'s session restored from storage, then wait
 * for the listener to register and the cold-start profile read to settle.
 * `statuses` records hasCompletedOnboarding on every render.
 */
async function renderSignedIn(userId: string, opts: { anonymous?: boolean } = {}) {
    mockBoot.session = opts.anonymous ? anonymousSessionFor(userId, 'token-1') : sessionFor(userId, 'token-1');
    const statuses: (boolean | null)[] = [];
    const { result } = renderHook(
        () => {
            const auth = useAuth();
            statuses.push(auth.hasCompletedOnboarding);
            return auth;
        },
        { wrapper: AuthProvider },
    );
    await waitFor(() => {
        expect(mockAuthHandlers).toHaveLength(1);
        expect(result.current.isLoading).toBe(false);
    });
    return { result, statuses };
}

beforeEach(async () => {
    jest.clearAllMocks();
    mockPostHogState.distinctId = 'device-0';
    mockPostHogState.anonymousId = 'device-0';
    mockPostHogState.resets = 0;
    takeIdentityResetCause(); // no cause note may leak between tests
    jest.mocked(isPasswordRecoveryInProgress).mockReturnValue(false);
    mockAuthHandlers.length = 0;
    mockProfileReads.length = 0;
    for (const id of Object.keys(mockOnboarded)) delete mockOnboarded[id];
    mockHold.on = false;
    mockHold.waiting.length = 0;
    await AsyncStorage.clear();
});

afterEach(async () => {
    // Nothing held may outlive its test (each read carries a 6 s timeout).
    await answerHeldReads();
});

describe('AuthContext refreshProfile', () => {
    it('keeps the onboarding status and profile fields when the re-read fails', async () => {
        mockOnboarded['user-a'] = true;
        const { result, statuses } = await renderSignedIn('user-a');
        expect(result.current.hasCompletedOnboarding).toBe(true);
        expect(result.current.username).toBe('user-a-name');

        // The next profiles read errors (network down).
        delete mockOnboarded['user-a'];
        const rendersBefore = statuses.length;
        await act(async () => { await result.current.refreshProfile(); });

        // A failed read is not "not onboarded": no bounce into onboarding, and
        // the Face ID vault does not start treating the account as new.
        expect(statuses.slice(rendersBefore)).not.toContain(false);
        expect(result.current.hasCompletedOnboarding).toBe(true);
        expect(result.current.username).toBe('user-a-name');
    });

    it('still applies a successful re-read', async () => {
        mockOnboarded['user-a'] = false;
        const { result } = await renderSignedIn('user-a');
        expect(result.current.hasCompletedOnboarding).toBe(false);
        mockOnboarded['user-a'] = true;
        await act(async () => { await result.current.refreshProfile(); });
        expect(result.current.hasCompletedOnboarding).toBe(true);
    });
});

describe('AuthContext onboarding status across auth events', () => {
    it('keeps a known status through a token refresh, without re-reading the profile', async () => {
        mockOnboarded['user-a'] = true;
        const { result, statuses } = await renderSignedIn('user-a');
        expect(result.current.hasCompletedOnboarding).toBe(true);
        expect(mockProfileReads).toEqual(['user-a']);

        // Hold any re-read open, so a reset to null would still show afterwards.
        mockHold.on = true;
        const rendersBefore = statuses.length;
        await emit('TOKEN_REFRESHED', sessionFor('user-a', 'token-2'));

        expect(statuses.slice(rendersBefore)).not.toContain(null);
        expect(result.current.hasCompletedOnboarding).toBe(true);
        expect(mockProfileReads).toEqual(['user-a']);
        // The refreshed session itself is still adopted.
        expect(result.current.session?.access_token).toBe('token-2');
        expect(result.current.isLoading).toBe(false);
    });

    it('resets the status and re-reads it when a different user signs in', async () => {
        mockOnboarded['user-a'] = true;
        mockOnboarded['user-b'] = false;
        const { result } = await renderSignedIn('user-a');

        mockHold.on = true;
        await emit('SIGNED_IN', sessionFor('user-b', 'token-b'));

        // A's answer must never stand in for B's while B's profile loads.
        expect(result.current.user?.id).toBe('user-b');
        expect(result.current.hasCompletedOnboarding).toBeNull();
        expect(mockProfileReads).toEqual(['user-a', 'user-b']);

        await answerHeldReads();
        await waitFor(() => expect(result.current.hasCompletedOnboarding).toBe(false));
        expect(claimDraft).toHaveBeenCalledWith('user-b');
    });

    it('re-reads the first user after switching away and back', async () => {
        mockOnboarded['user-a'] = true;
        mockOnboarded['user-b'] = false;
        const { result } = await renderSignedIn('user-a');

        mockHold.on = true;
        await emit('SIGNED_IN', sessionFor('user-b', 'token-b'));
        await emit('SIGNED_IN', sessionFor('user-a', 'token-a2'));

        // The switch to B reset the flag, so A's earlier answer is gone and
        // must be read again rather than skipped as "already known".
        expect(result.current.hasCompletedOnboarding).toBeNull();
        expect(mockProfileReads).toEqual(['user-a', 'user-b', 'user-a']);

        await answerHeldReads();
        await waitFor(() => expect(result.current.hasCompletedOnboarding).toBe(true));
    });

    it('re-reads the status when the same user signs back in after signing out', async () => {
        mockOnboarded['user-a'] = true;
        const { result } = await renderSignedIn('user-a');

        await emit('SIGNED_OUT', null);
        expect(result.current.user).toBeNull();
        expect(result.current.hasCompletedOnboarding).toBeNull();

        mockHold.on = true;
        await emit('SIGNED_IN', sessionFor('user-a', 'token-a2'));
        expect(result.current.hasCompletedOnboarding).toBeNull();
        expect(mockProfileReads).toEqual(['user-a', 'user-a']);

        await answerHeldReads();
        await waitFor(() => expect(result.current.hasCompletedOnboarding).toBe(true));
    });

    it('still re-reads on a token refresh while the status is unknown', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        // The cold-start read fails and nothing is cached: status unknown.
        const { result } = await renderSignedIn('user-c');
        expect(result.current.hasCompletedOnboarding).toBeNull();

        mockOnboarded['user-c'] = true; // the network is back
        await emit('TOKEN_REFRESHED', sessionFor('user-c', 'token-2'));

        expect(mockProfileReads).toEqual(['user-c', 'user-c']);
        await waitFor(() => expect(result.current.hasCompletedOnboarding).toBe(true));
        warn.mockRestore();
    });

    it('re-reads on the next event when the status only came from the cache', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        // A slow or offline launch: the read fails, so the last-known answer is used.
        await AsyncStorage.setItem('@stashai:last_known_onboarding:user-a', '1');
        const { result } = await renderSignedIn('user-a');
        expect(result.current.hasCompletedOnboarding).toBe(true);
        expect(result.current.username).toBeNull();

        mockOnboarded['user-a'] = true; // the network is back
        await emit('TOKEN_REFRESHED', sessionFor('user-a', 'token-2'));

        // A cached answer never settles the status: the profile is read again,
        // which fills in the fields the failed read left empty.
        expect(mockProfileReads).toEqual(['user-a', 'user-a']);
        await waitFor(() => expect(result.current.username).toBe('user-a-name'));

        // Once the server has answered, the next refresh is skipped.
        await emit('TOKEN_REFRESHED', sessionFor('user-a', 'token-3'));
        expect(mockProfileReads).toEqual(['user-a', 'user-a']);
        warn.mockRestore();
    });

    it('still ignores a password-recovery session, even for the signed-in user', async () => {
        mockOnboarded['user-a'] = true;
        const { result } = await renderSignedIn('user-a');

        jest.mocked(isPasswordRecoveryInProgress).mockReturnValue(true);
        await emit('SIGNED_IN', sessionFor('user-a', 'recovery-token'));

        // The guard runs before the same-user shortcut: a recovery session
        // lives only on the supabase client and is never adopted by the app.
        expect(result.current.session?.access_token).toBe('token-1');
        expect(result.current.hasCompletedOnboarding).toBe(true);
    });
});

describe('AuthContext anonymous sessions (UK activation W4)', () => {
    it('a real session is identified, registers a push token, records the active day and syncs notification state', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');

        expect(posthog.identify).toHaveBeenCalledWith('user-a', expect.anything());
        expect(registerPushToken).toHaveBeenCalledWith('user-a');
        expect(initRevenueCat).toHaveBeenCalledWith('user-a');
        expect(touchLastActive).toHaveBeenCalledWith('user-a');
        await waitFor(() => {
            expect(recordActiveDay).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-a' }));
            expect(syncNotificationStateToProfile).toHaveBeenCalledWith('user-a');
        });
    });

    it('an anonymous session is never identified, never owns a push token, and records nothing', async () => {
        mockOnboarded['anon-1'] = false;
        await renderSignedIn('anon-1', { anonymous: true });

        expect(posthog.identify).not.toHaveBeenCalled();
        expect(registerPushToken).not.toHaveBeenCalled();
        expect(recordActiveDay).not.toHaveBeenCalled();
        expect(syncNotificationStateToProfile).not.toHaveBeenCalled();
        // No RevenueCat customer and no "active now" for the throwaway id.
        expect(initRevenueCat).not.toHaveBeenCalled();
        expect(touchLastActive).not.toHaveBeenCalled();
    });

    it('signing out of an anonymous session keeps the analytics id so pre-sign-up events merge', async () => {
        mockOnboarded['anon-1'] = false;
        await renderSignedIn('anon-1', { anonymous: true });

        await emit('SIGNED_OUT', null);
        expect(posthog.reset).not.toHaveBeenCalled();
    });

    it('signing out of a real account still resets analytics', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');

        await emit('SIGNED_OUT', null);
        expect(posthog.reset).toHaveBeenCalledTimes(1);
    });

    it('a server-side sign-out resets the per-user Solon stores (character and style), not only signOut()', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');
        expect(resetSolonCharacterStore).not.toHaveBeenCalled();
        expect(resetCoachIntensityStore).not.toHaveBeenCalled();

        // No signOut() call: the session was revoked / ended on another device.
        await emit('SIGNED_OUT', null);
        expect(resetSolonCharacterStore).toHaveBeenCalledTimes(1);
        expect(resetCoachIntensityStore).toHaveBeenCalledTimes(1);
    });

    it('leaving an anonymous session resets them too, so the new account starts clean', async () => {
        mockOnboarded['anon-1'] = false;
        await renderSignedIn('anon-1', { anonymous: true });

        await emit('SIGNED_OUT', null);
        expect(resetSolonCharacterStore).toHaveBeenCalledTimes(1);
        expect(resetCoachIntensityStore).toHaveBeenCalledTimes(1);
    });

    it('a token refresh or sign-in leaves the stores alone', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');

        await emit('TOKEN_REFRESHED', sessionFor('user-a', 'token-2'));
        expect(resetSolonCharacterStore).not.toHaveBeenCalled();
        expect(resetCoachIntensityStore).not.toHaveBeenCalled();
    });

    it('an anonymous session upgraded to a real account is identified then', async () => {
        mockOnboarded['anon-1'] = false;
        await renderSignedIn('anon-1', { anonymous: true });
        expect(posthog.identify).not.toHaveBeenCalled();

        // Same id, now permanent (sign-up converts the anonymous user).
        await emit('USER_UPDATED', sessionFor('anon-1', 'token-2'));
        expect(posthog.identify).toHaveBeenCalledWith('anon-1', expect.anything());
        expect(registerPushToken).toHaveBeenCalledWith('anon-1');
        await waitFor(() => expect(syncNotificationStateToProfile).toHaveBeenCalledWith('anon-1'));
    });
});

describe('AuthContext and a claimed website money check waiting in memory', () => {
    it('drops it when the account signs out', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');
        jest.mocked(resetWebAuditSessionState).mockClear();

        await emit('SIGNED_OUT', null);
        expect(resetWebAuditSessionState).toHaveBeenCalledTimes(1);
    });

    it('drops it when another account signs in, even with no sign-out in between', async () => {
        mockOnboarded['user-a'] = true;
        mockOnboarded['user-b'] = true;
        await renderSignedIn('user-a');
        jest.mocked(resetWebAuditSessionState).mockClear();

        await emit('SIGNED_IN', sessionFor('user-b', 'token-b'));
        expect(resetWebAuditSessionState).toHaveBeenCalledTimes(1);
        // The same switch is an analytics person boundary: one reset, announced
        // as an account switch BEFORE it, then B is identified on a fresh id.
        expect(posthog.reset).toHaveBeenCalledTimes(1);
        expect(Analytics.identityReset).toHaveBeenCalledTimes(1);
        expect(Analytics.identityReset).toHaveBeenCalledWith('account_switch');
        expect(jest.mocked(Analytics.identityReset).mock.invocationCallOrder[0])
            .toBeLessThan(jest.mocked(posthog.reset).mock.invocationCallOrder[0]);
        expect(posthog.identify).toHaveBeenLastCalledWith('user-b', expect.anything());
        expect(jest.mocked(posthog.reset).mock.invocationCallOrder[0])
            .toBeLessThan(jest.mocked(posthog.identify).mock.invocationCallOrder.at(-1)!);
    });

    it('keeps it through token refreshes and repeat sign-in events for the same account (new user object each time)', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');
        jest.mocked(resetWebAuditSessionState).mockClear();

        await emit('TOKEN_REFRESHED', sessionFor('user-a', 'token-2'));
        await emit('SIGNED_IN', sessionFor('user-a', 'token-3'));
        await emit('USER_UPDATED', sessionFor('user-a', 'token-4'));
        expect(resetWebAuditSessionState).not.toHaveBeenCalled();
    });

    it('does not let a failing reset block the new session', async () => {
        mockOnboarded['user-a'] = true;
        mockOnboarded['user-b'] = true;
        const { result } = await renderSignedIn('user-a');
        jest.mocked(resetWebAuditSessionState).mockImplementationOnce(() => { throw new Error('boom'); });

        await emit('SIGNED_IN', sessionFor('user-b', 'token-b'));
        expect(result.current.user?.id).toBe('user-b');
    });
});

describe('AuthContext and an unseen referral invitation in storage', () => {
    it('forgets it when the account signs out (the key is not scoped to an account)', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');
        jest.mocked(clearUnseenReferralGrant).mockClear();

        await emit('SIGNED_OUT', null);
        expect(clearUnseenReferralGrant).toHaveBeenCalledTimes(1);
    });

    it('keeps it through token refreshes and repeat sign-in events for the same account', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');
        jest.mocked(clearUnseenReferralGrant).mockClear();

        await emit('TOKEN_REFRESHED', sessionFor('user-a', 'token-2'));
        await emit('SIGNED_IN', sessionFor('user-a', 'token-3'));
        expect(clearUnseenReferralGrant).not.toHaveBeenCalled();
    });
});

describe('AuthContext and a pending App Store review ask', () => {
    it('cancels every scheduled ask when the account signs out', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');
        jest.mocked(cancelAllPendingReviewAsks).mockClear();

        await emit('SIGNED_OUT', null);
        expect(cancelAllPendingReviewAsks).toHaveBeenCalledTimes(1);
    });

    it('keeps them through token refreshes and repeat sign-in events', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');
        jest.mocked(cancelAllPendingReviewAsks).mockClear();

        await emit('TOKEN_REFRESHED', sessionFor('user-a', 'token-2'));
        await emit('SIGNED_IN', sessionFor('user-a', 'token-3'));
        expect(cancelAllPendingReviewAsks).not.toHaveBeenCalled();
    });

    it('does not let a throwing cancel block the rest of the sign-out', async () => {
        mockOnboarded['user-a'] = true;
        const { result } = await renderSignedIn('user-a');
        jest.mocked(cancelAllPendingReviewAsks).mockImplementationOnce(() => { throw new Error('boom'); });

        await emit('SIGNED_OUT', null);
        await waitFor(() => expect(result.current.user).toBeNull());
    });
});

describe('AuthContext and the "this device changed the plans at …" markers', () => {
    it('clears them when the account signs out (they are per user and must not outlive it)', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');
        jest.mocked(clearPlanChangedMarkers).mockClear();

        await emit('SIGNED_OUT', null);
        expect(clearPlanChangedMarkers).toHaveBeenCalledTimes(1);
    });

    it('keeps them through token refreshes and repeat sign-in events', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');
        jest.mocked(clearPlanChangedMarkers).mockClear();

        await emit('TOKEN_REFRESHED', sessionFor('user-a', 'token-2'));
        await emit('SIGNED_IN', sessionFor('user-a', 'token-3'));
        expect(clearPlanChangedMarkers).not.toHaveBeenCalled();
    });
});

describe('AuthContext and the offline Home snapshot', () => {
    it('clears it when the account signs out (it is the previous account\'s money)', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');
        jest.mocked(clearDashboardCache).mockClear();

        await emit('SIGNED_OUT', null);
        expect(clearDashboardCache).toHaveBeenCalledTimes(1);
    });

    it('keeps it through token refreshes and repeat sign-in events', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');
        jest.mocked(clearDashboardCache).mockClear();

        await emit('TOKEN_REFRESHED', sessionFor('user-a', 'token-2'));
        await emit('SIGNED_IN', sessionFor('user-a', 'token-3'));
        expect(clearDashboardCache).not.toHaveBeenCalled();
    });
});

describe('AuthContext and the saved Money Scan on the device', () => {
    const scanKeys = ['@stashai:last_statement_scan:user-a', '@stashai:statement_scans_counted:user-a'];

    it('wipes every saved scan when the session ends (the SIGNED_OUT event, however it arrived)', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');
        await AsyncStorage.multiSet([...scanKeys.map((k) => [k, '{}'] as [string, string]), ['@stashai:first_statement_score', '61']]);

        await emit('SIGNED_OUT', null);
        await waitFor(async () => {
            expect(await AsyncStorage.getItem(scanKeys[0])).toBeNull();
            expect(await AsyncStorage.getItem(scanKeys[1])).toBeNull();
        });
        // the pre-existing baseline key is out of scope and survives
        expect(await AsyncStorage.getItem('@stashai:first_statement_score')).toBe('61');
    });

    it('keeps the saved scan through token refreshes and repeat sign-in events', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');
        await AsyncStorage.setItem(scanKeys[0], '{}');

        await emit('TOKEN_REFRESHED', sessionFor('user-a', 'token-2'));
        await emit('SIGNED_IN', sessionFor('user-a', 'token-3'));
        expect(await AsyncStorage.getItem(scanKeys[0])).toBe('{}');
    });
});

describe('AuthContext analytics identity (one reset per person boundary)', () => {
    it('A -> SIGNED_OUT -> B resets exactly once, as server_or_expired when nothing noted a cause', async () => {
        mockOnboarded['user-a'] = true;
        mockOnboarded['user-b'] = true;
        await renderSignedIn('user-a');

        await emit('SIGNED_OUT', null);
        await emit('SIGNED_IN', sessionFor('user-b', 'token-b'));

        expect(posthog.reset).toHaveBeenCalledTimes(1);
        expect(Analytics.identityReset).toHaveBeenCalledTimes(1);
        expect(Analytics.identityReset).toHaveBeenCalledWith('server_or_expired');
        expect(posthog.identify).toHaveBeenLastCalledWith('user-b', expect.anything());
    });

    it('A -> SIGNED_OUT -> anonymous -> B resets exactly once', async () => {
        mockOnboarded['user-a'] = true;
        mockOnboarded['anon-1'] = false;
        mockOnboarded['user-b'] = true;
        await renderSignedIn('user-a');

        await emit('SIGNED_OUT', null);
        await emit('SIGNED_IN', anonymousSessionFor('anon-1', 'token-anon'));
        await emit('SIGNED_IN', sessionFor('user-b', 'token-b'));

        expect(posthog.reset).toHaveBeenCalledTimes(1);
        expect(Analytics.identityReset).toHaveBeenCalledTimes(1);
    });

    it('A -> transient null session -> A does not reset, and does not identify again', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');
        expect(posthog.identify).toHaveBeenCalledTimes(1);

        await emit('INITIAL_SESSION', null);
        await emit('SIGNED_IN', sessionFor('user-a', 'token-a2'));

        expect(posthog.reset).not.toHaveBeenCalled();
        expect(Analytics.identityReset).not.toHaveBeenCalled();
        expect(posthog.identify).toHaveBeenCalledTimes(1);
    });

    it('an anonymous session upgraded in place to a real account does not reset (the device id merges)', async () => {
        mockOnboarded['anon-1'] = false;
        await renderSignedIn('anon-1', { anonymous: true });

        await emit('USER_UPDATED', sessionFor('anon-1', 'token-2'));
        expect(posthog.reset).not.toHaveBeenCalled();
        expect(Analytics.identityReset).not.toHaveBeenCalled();
        expect(posthog.identify).toHaveBeenCalledWith('anon-1', expect.anything());
    });

    it('an anonymous session followed by a different real account does not reset either', async () => {
        mockOnboarded['anon-2'] = false;
        mockOnboarded['user-b'] = true;
        const { result } = await renderSignedIn('anon-2', { anonymous: true });

        await emit('SIGNED_IN', sessionFor('user-b', 'token-b'));
        expect(result.current.user?.id).toBe('user-b');
        expect(posthog.reset).not.toHaveBeenCalled();
        expect(Analytics.identityReset).not.toHaveBeenCalled();
        expect(posthog.identify).toHaveBeenCalledWith('user-b', expect.anything());
    });

    it('does not identify again when PostHog already holds the user (token refresh, repeat sign-in)', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');
        expect(posthog.identify).toHaveBeenCalledTimes(1);
        expect(posthog.identify).toHaveBeenCalledWith('user-a', { $set_once: { first_seen_at: '2026-01-01T00:00:00Z' } });

        await emit('TOKEN_REFRESHED', sessionFor('user-a', 'token-2'));
        await emit('SIGNED_IN', sessionFor('user-a', 'token-3'));
        await emit('USER_UPDATED', sessionFor('user-a', 'token-4'));
        expect(posthog.identify).toHaveBeenCalledTimes(1);
    });

    it('still identifies when the SDK already holds that id but cannot be read', async () => {
        jest.mocked(posthog.getDistinctId).mockImplementation(() => { throw new Error('storage not loaded'); });
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');
        expect(posthog.identify).toHaveBeenCalledWith('user-a', expect.anything());
        jest.mocked(posthog.getDistinctId).mockImplementation(() => mockPostHogState.distinctId);
    });

    it('before-reset hooks run before identity_reset, which runs before reset()', async () => {
        const hook = jest.fn();
        const unregister = registerBeforeResetHook(hook);
        try {
            mockOnboarded['user-a'] = true;
            await renderSignedIn('user-a');
            await emit('SIGNED_OUT', null);

            expect(hook).toHaveBeenCalledTimes(1);
            const hookAt = hook.mock.invocationCallOrder[0];
            const eventAt = jest.mocked(Analytics.identityReset).mock.invocationCallOrder[0];
            const resetAt = jest.mocked(posthog.reset).mock.invocationCallOrder[0];
            expect(hookAt).toBeLessThan(eventAt);
            expect(eventAt).toBeLessThan(resetAt);
            // reset() cleared the super properties: the device market is registered again.
            expect(posthog.register).toHaveBeenCalledWith({ market_device: expect.any(String) });
        } finally {
            unregister();
        }
    });

    it('a failing hook or identity_reset never blocks the reset or the sign-out cleanup', async () => {
        const unregister = registerBeforeResetHook(() => { throw new Error('hook boom'); });
        try {
            mockOnboarded['user-a'] = true;
            const { result } = await renderSignedIn('user-a');
            jest.mocked(Analytics.identityReset).mockImplementationOnce(() => { throw new Error('boom'); });
            await emit('SIGNED_OUT', null);
            expect(posthog.reset).toHaveBeenCalledTimes(1);
            await waitFor(() => expect(result.current.user).toBeNull());
            expect(resetSolonCharacterStore).toHaveBeenCalledTimes(1);
        } finally {
            unregister();
        }
    });

    it('signOut() (the username gate) is sign_out{username_gate} and the reset it causes is user_sign_out', async () => {
        mockOnboarded['user-a'] = true;
        const { result } = await renderSignedIn('user-a');

        await act(async () => { await result.current.signOut(); });
        expect(Analytics.signOut).toHaveBeenCalledWith({ surface: 'username_gate', clears_local_data: false });

        // supabase-js delivers SIGNED_OUT after signOut() resolves.
        await emit('SIGNED_OUT', null);
        expect(Analytics.identityReset).toHaveBeenCalledWith('user_sign_out');
        expect(posthog.reset).toHaveBeenCalledTimes(1);
    });

    it('signing out of an anonymous session sends no identity_reset either', async () => {
        mockOnboarded['anon-1'] = false;
        await renderSignedIn('anon-1', { anonymous: true });
        await emit('SIGNED_OUT', null);
        expect(Analytics.identityReset).not.toHaveBeenCalled();
        expect(posthog.reset).not.toHaveBeenCalled();
    });

    it('a SIGNED_OUT with nobody identified (dropped recovery session, repeat) resets as before but is no identity_reset', async () => {
        mockOnboarded['user-a'] = true;
        await renderSignedIn('user-a');
        await emit('SIGNED_OUT', null);
        expect(posthog.reset).toHaveBeenCalledTimes(1);
        expect(Analytics.identityReset).toHaveBeenCalledTimes(1);

        // Forgot password: the verified code's recovery session is never
        // adopted, and the screen signs it out again (app/(auth)/forgot-password.tsx).
        jest.mocked(isPasswordRecoveryInProgress).mockReturnValue(true);
        await emit('SIGNED_IN', sessionFor('user-a', 'recovery-token'));
        await emit('SIGNED_OUT', null);
        jest.mocked(isPasswordRecoveryInProgress).mockReturnValue(false);
        await emit('SIGNED_OUT', null);

        // PostHog itself still resets exactly as before; only the event is held back.
        expect(posthog.reset).toHaveBeenCalledTimes(3);
        expect(Analytics.identityReset).toHaveBeenCalledTimes(1);
        expect(posthog.register).toHaveBeenLastCalledWith({ market_device: expect.any(String) });
    });

    it('a stale note is consumed by a reset that sends no event, never leaking into a later one', async () => {
        mockOnboarded['user-a'] = true;
        mockOnboarded['user-b'] = true;
        await renderSignedIn('user-a');
        await emit('SIGNED_OUT', null);
        noteIdentityResetCause('account_deleted');
        await emit('SIGNED_OUT', null); // nobody identified: consumes the note silently
        await emit('SIGNED_IN', sessionFor('user-b', 'token-b'));
        await emit('SIGNED_OUT', null);
        expect(jest.mocked(Analytics.identityReset).mock.calls).toEqual([['server_or_expired'], ['server_or_expired']]);
    });

    it('a session that expired before launch still announces the reset when PostHog holds the old person', async () => {
        // A previous run identified user-a; the stored session no longer refreshes.
        mockPostHogState.distinctId = 'user-a';
        mockPostHogState.anonymousId = 'device-0';
        mockBoot.session = null;
        const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
        await waitFor(() => {
            expect(mockAuthHandlers).toHaveLength(1);
            expect(result.current.isLoading).toBe(false);
        });

        await emit('SIGNED_OUT', null);
        expect(Analytics.identityReset).toHaveBeenCalledTimes(1);
        expect(Analytics.identityReset).toHaveBeenCalledWith('server_or_expired');
        expect(posthog.reset).toHaveBeenCalledTimes(1);
    });
});

describe('AuthContext signUp', () => {
    it('reports an address that already has an account, which Supabase answers with no identities and no email', async () => {
        mockSignUp.reply = { data: { user: { identities: [] } }, error: null };
        const { result } = await renderSignedIn('user-a');
        let outcome: { error: Error | null } = { error: null };
        await act(async () => { outcome = await result.current.signUp('taken@example.com', 'Plum-Kettle-82!'); });
        expect(outcome.error?.message).toBe('User already registered');
    });

    it('lets a genuinely new address through to the confirmation email', async () => {
        mockSignUp.reply = { data: { user: { identities: [{ provider: 'email' }] } }, error: null };
        const { result } = await renderSignedIn('user-a');
        let outcome: { error: Error | null } = { error: new Error('unset') };
        await act(async () => { outcome = await result.current.signUp('new@example.com', 'Plum-Kettle-82!'); });
        expect(outcome.error).toBeNull();
    });
});
