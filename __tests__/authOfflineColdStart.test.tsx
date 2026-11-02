/**
 * An offline cold start with an expired access token: supabase-js's getSession()
 * waits on a refresh that cannot complete, AuthContext gives up after 8 s + 6 s,
 * and used to apply "no session", which routed a signed-in person to login.
 * It now keeps them signed in from the stored session (2 Nov 2026 audit).
 * Mock harness copied from __tests__/authContextTokenRefresh.test.tsx.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AuthProvider, useAuth } from '../context/AuthContext';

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
const mockBoot: { session: TestSession | null; hang?: boolean } = { session: null };
/** What lib/supabase readStoredSession() finds in secure storage. */
const mockStored: { session: TestSession | null } = { session: null };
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
    readStoredSession: jest.fn(async () => mockStored.session),
    supabase: {
        auth: {
            // A stalled refresh: getSession never answers (offline cold start).
            getSession: jest.fn(() => (mockBoot.hang ? new Promise(() => {}) : Promise.resolve({ data: { session: mockBoot.session } }))),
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
jest.mock('../lib/plan/planDraft', () => ({ clearPlanDraft: jest.fn(async () => undefined) }));
jest.mock('../lib/plan/planHome', () => ({ clearPlanHome: jest.fn(async () => undefined) }));
jest.mock('../lib/firstDaysGate', () => ({ recordActiveDay: jest.fn(async () => undefined) }));
jest.mock('../lib/reviewMoments', () => ({ cancelAllPendingReviewAsks: jest.fn() }));
jest.mock('../lib/planChangedMarker', () => ({ clearPlanChangedMarkers: jest.fn(async () => undefined) }));
jest.mock('../lib/dashboardCache', () => ({ clearDashboardCache: jest.fn(async () => undefined) }));
jest.mock('../lib/notificationPermission', () => ({
    syncNotificationStateToProfile: jest.fn(async () => undefined),
}));

const session = (userId: string): TestSession => ({
    access_token: 'expired-token',
    user: { id: userId, is_anonymous: false, created_at: '2026-01-01T00:00:00Z' },
});

beforeEach(async () => {
    jest.clearAllMocks();
    mockAuthHandlers.length = 0;
    mockBoot.session = null;
    mockBoot.hang = true;
    mockStored.session = null;
    for (const k of Object.keys(mockOnboarded)) delete mockOnboarded[k];
    await AsyncStorage.clear();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
});

async function bootThroughTimeouts() {
    jest.useFakeTimers();
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    // The retry window only starts once the first one has expired.
    await waitFor(() => expect(mockAuthHandlers.length).toBeGreaterThan(0));
    await act(async () => { jest.advanceTimersByTime(8000 + 10); });
    await act(async () => { jest.advanceTimersByTime(6000 + 10); });
    return result;
}

describe('offline cold start with an expired session', () => {
    it('stays signed in from the stored session, with the retry banner state set', async () => {
        mockStored.session = session('user-1');
        mockOnboarded['user-1'] = true;
        const result = await bootThroughTimeouts();
        await waitFor(() => expect(result.current.user?.id).toBe('user-1'));
        expect(result.current.sessionCheckTimedOut).toBe(true);
        expect(result.current.isLoading).toBe(false);
    });

    it('is signed out only when nothing is stored', async () => {
        const result = await bootThroughTimeouts();
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.user).toBeNull();
        expect(result.current.sessionCheckTimedOut).toBe(true);
    });

    it('lets a real auth event that arrives first win', async () => {
        mockStored.session = session('user-1');
        jest.useFakeTimers();
        const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
        await waitFor(() => expect(mockAuthHandlers.length).toBeGreaterThan(0));
        await act(async () => { mockAuthHandlers[mockAuthHandlers.length - 1]('SIGNED_OUT', null); });
        await act(async () => { jest.advanceTimersByTime(8000 + 6000 + 50); });
        expect(result.current.user).toBeNull();
    });
});
