import { clearAllPendingRedemptions } from '../lib/pendingReferralRedemption';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as AuthSession from 'expo-auth-session';
import * as Notifications from 'expo-notifications';
import * as WebBrowser from 'expo-web-browser';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { Session, User } from '@supabase/supabase-js';
import { useRootNavigationState, useRouter, useSegments } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { readStoredSession, supabase } from '../lib/supabase';
import { clearUnseenReferralGrant, resetReferralSessionState } from '../lib/referral';
import { isPasswordRecoveryInProgress, consumeRecoveryPendingMarker } from '../lib/recoveryFlow';
import { initRevenueCat, logOutRevenueCat, resetProSyncState } from '../lib/subscription';
import { refreshPushTokenIfGranted, registerPushToken } from '../lib/notificationService';
import { touchLastActive } from '../lib/lastActive';
import { recordActiveDay } from '../lib/firstDaysGate';
import { cancelAllPendingReviewAsks } from '../lib/reviewMoments';
import { clearPlanChangedMarkers } from '../lib/planChangedMarker';
import { clearBillsUnresolvedMarkers } from '../lib/billsUnresolvedMarker';
import { clearDashboardCache } from '../lib/dashboardCache';
import { syncNotificationStateToProfile } from '../lib/notificationPermission';
import { posthog } from '../lib/posthog';
import { registerDeviceMarket } from '../lib/analyticsTraits';
import { runBeforeResetHooks } from '../lib/analyticsBus';
import { noteIdentityResetCause, takeIdentityResetCause } from '../lib/analyticsContext';
import { Analytics, trackSignUpIfNew, type SignOutSurface } from '../lib/analytics';
import { signOutWithLocalFallback, type SignOutResult } from '../lib/signOutSession';
import { resetCoachIntensityStore } from '../hooks/useCoachIntensity';
import { resetSolonSwearingStore } from '../hooks/useSolonSwearing';
import { resetSolonCharacterStore } from '../hooks/useSolonCharacter';
import { invalidate as invalidateSWRCache } from '../lib/cache/persistentCache';
import { clearWidgetSnapshot } from '../lib/widgetSnapshot';
import { noteSignedOut } from '../lib/signOutEpoch';
import { clearWidgetBot } from '../lib/widgetBot';
import { clearStrategicAuditStorage } from '../lib/auditStorage';
import { clearAllStatementScanData } from '../lib/statementScanStore';
import { resetWebAuditSessionState } from '../lib/webAudit';
import { hasSignedInBefore, markSignedIn } from '../lib/deviceHistory';
import { decideAuthRoute, isAlreadyAt, isReturningAccount, type AnonLanding } from '../lib/authRoute';
import { clearDraft, claimDraft } from '../lib/onboardingDraft';
import { clearPlanDraft, readPlanDraft } from '../lib/plan/planDraft';
import { flushPendingPreferredName } from '../lib/preferredNameSync';
import { catchUpEnabled, clearCatchUpCheckIns, flushCatchUpCheckIns } from '../lib/catchUp';
import { clearPlanHome } from '../lib/plan/planHome';
import { clearGeminiParseCaches } from '../lib/api/geminiWrapper';
import { clearAtlasDiag } from '../lib/atlasDiag';

const LAST_KNOWN_ONBOARDING_KEY = (userId: string) => `@stashai:last_known_onboarding:${userId}`;

/** PostHog's current distinct id, or null when it cannot be read. Never throws. */
function currentDistinctId(): string | null {
    try {
        const id = typeof posthog.getDistinctId === 'function' ? posthog.getDistinctId() : null;
        return typeof id === 'string' ? id : null;
    } catch {
        return null;
    }
}

/**
 * Whether PostHog holds an identified person right now: identify() moves the
 * device's anonymous id aside and reset() clears the distinct id, so the two
 * differ only while someone is identified. Undecidable (no client, storage not
 * loaded, a test double) counts as identified. Never throws.
 */
function postHogHoldsPerson(): boolean {
    try {
        const distinctId = currentDistinctId();
        const anonymousId = typeof posthog.getAnonymousId === 'function' ? posthog.getAnonymousId() : null;
        if (!distinctId || typeof anonymousId !== 'string' || !anonymousId) return true;
        return distinctId !== anonymousId;
    } catch {
        return true;
    }
}

/**
 * The one analytics identity reset (final_design.md §D.1): open expense
 * journeys end under the identity they started with (before-reset hooks), then
 * `identity_reset{cause}` is sent as the outgoing person, then the reset, then
 * the device's `market_device` super property is put back. Each step on its
 * own: none may block the next or the auth cleanup around it.
 *
 * `identity_reset` is sent only when PostHog held an identified person: a
 * SIGNED_OUT with no one identified (a password-recovery session that was
 * never adopted, a repeated SIGNED_OUT) still resets as before but is not a
 * person leaving, so it must not count as a forced sign-out. The cause note is
 * consumed either way, so it cannot leak into a later reset.
 */
function resetAnalyticsIdentity(): void {
    const announce = postHogHoldsPerson();
    try {
        runBeforeResetHooks();
    } catch {
        // A hook failing must not stop the reset.
    }
    try {
        const cause = takeIdentityResetCause();
        if (announce) Analytics.identityReset(cause);
    } catch {
        // Analytics must not block auth state cleanup.
    }
    try {
        posthog.reset();
    } catch {
        // Analytics must not block auth state cleanup.
    }
    try {
        // reset() clears super properties; the device's market stays.
        registerDeviceMarket();
    } catch {
        // Analytics must not block auth state cleanup.
    }
}

WebBrowser.maybeCompleteAuthSession();

type AuthContextType = {
    user: User | null;
    session: Session | null;
    isLoading: boolean;
    /**
     * True if the initial session check hit both bootstrap timeouts before Supabase
     * responded. The app is still usable in its signed-out state, but
     * something about the network/server is off — we surface a banner with
     * a retry so the user can recover without a full app restart.
     */
    sessionCheckTimedOut: boolean;
    retrySessionCheck: () => void;
    hasCompletedOnboarding: boolean | null;
    setHasCompletedOnboarding: (val: boolean) => void;
    username: string | null;
    usernameLastChangedAt: string | null;
    nickname: string | null;
    nicknameLastChangedAt: string | null;
    avatarUrl: string | null;
    /**
     * True for official/verified accounts (founder, Stash team). Drives the
     * VerifiedBadge on the user's own profile. Backed by the SERVER-ONLY
     * profiles.is_verified column (no client GRANT UPDATE — users can't
     * self-verify); we only ever READ it here.
     */
    isVerified: boolean;
    refreshProfile: () => Promise<void>;
    signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
    signUp: (email: string, password: string) => Promise<{ error: Error | null }>;
    /** `cancelled`: the person closed the provider sheet; not an error, but not signed in either. */
    signInWithGoogle: () => Promise<{ error: Error | null; cancelled?: boolean }>;
    signInWithApple: () => Promise<{ error: Error | null; cancelled?: boolean }>;
    /**
     * Ends the session. Defaults describe the username gate; Profile passes its
     * own surface and `clearsLocalData` for the analytics event. `error` is set
     * only when even the offline (local) sign-out failed: nothing was signed out.
     */
    signOut: (opts?: { surface?: SignOutSurface; clearsLocalData?: boolean }) => Promise<SignOutResult>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const AUTH_BOOTSTRAP_TIMEOUT = Symbol('AUTH_BOOTSTRAP_TIMEOUT');
const INITIAL_SESSION_TIMEOUT_MS = 8000;
const REVENUECAT_LOGOUT_WAIT_MS = 4000;
const SESSION_RETRY_TIMEOUT_MS = 6000;
const PROFILE_STATUS_TIMEOUT_MS = 6000;

type TimeoutSentinel = typeof AUTH_BOOTSTRAP_TIMEOUT;

function withTimeout<T>(promise: PromiseLike<T>, timeoutMs: number): Promise<T | TimeoutSentinel> {
    return new Promise<T | TimeoutSentinel>((resolve, reject) => {
        let settled = false;
        const timeoutId = setTimeout(() => {
            if (settled) return;
            settled = true;
            resolve(AUTH_BOOTSTRAP_TIMEOUT);
        }, timeoutMs);

        Promise.resolve(promise).then(
            (value) => {
                if (settled) return;
                settled = true;
                clearTimeout(timeoutId);
                resolve(value);
            },
            (error) => {
                if (settled) return;
                settled = true;
                clearTimeout(timeoutId);
                reject(error);
            }
        );
    });
}

// Hook to protect routes. The decision itself lives in lib/authRoute.ts.
// `anonLanding` (deferred-auth onboarding, 2026-08-26): where a session-less
// launch goes. A device that has NEVER signed in opens into the question flow;
// one that has goes to login — so sign-out and session-restore timeouts never
// dump a real user back into the questionnaire. null = still resolving.
function useProtectedRoute(
    user: User | null,
    isLoading: boolean,
    hasCompletedOnboarding: boolean | null,
    anonLanding: AnonLanding | null,
    returningAccount: boolean | null,
) {
    const segments = useSegments();
    const router = useRouter();
    const navigationState = useRootNavigationState();

    useEffect(() => {
        // Wait for the navigation tree to be ready before redirecting
        if (!navigationState?.key) return;
        if (isLoading) return;

        // Every rule about WHERE someone belongs lives in decideAuthRoute, so
        // the cases are enumerable in a test rather than discovered from a bug
        // report. What stays here is readiness (above) and the navigation call.
        const destination = decideAuthRoute({
            segments: segments as string[],
            user: user ? { isAnonymous: user.is_anonymous === true } : null,
            hasCompletedOnboarding,
            anonLanding,
            returningAccount,
        });

        if (!destination) return;
        // Already there. Replacing a route with itself is how the onboarding
        // trap stayed invisible: the screen "changed" on every tap and looked
        // frozen.
        if (isAlreadyAt(segments as string[], destination)) return;
        router.replace(destination as never);
    }, [user, segments, isLoading, hasCompletedOnboarding, anonLanding, returningAccount, navigationState?.key, router]);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [session, setSession] = useState<Session | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [sessionCheckTimedOut, setSessionCheckTimedOut] = useState(false);
    const [retryTick, setRetryTick] = useState(0);
    const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState<boolean | null>(null);
    const [username, setUsername] = useState<string | null>(null);
    const [usernameLastChangedAt, setUsernameLastChangedAt] = useState<string | null>(null);
    const [nickname, setNickname] = useState<string | null>(null);
    const [nicknameLastChangedAt, setNicknameLastChangedAt] = useState<string | null>(null);
    const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
    const [isVerified, setIsVerified] = useState<boolean>(false);
    // Whether the last session applied was anonymous. SIGNED_OUT arrives with a
    // null session, so this is the only record of what is being signed out.
    const lastSessionAnonymousRef = useRef(false);
    // The id of the account the last applied session belonged to (null = none).
    // Keyed on the id, never the user object: that is re-issued on every token
    // refresh, and only a different account (or signing out) resets anything.
    const lastSessionUserIdRef = useRef<string | null>(null);
    // Analytics only: the user of the immediately preceding applied session, set
    // to null by applySession(null) and by SIGNED_OUT. A different user arriving
    // with no sign-out in between (A -> B) is an analytics account switch.
    const prevSessionUserIdRef = useRef<string | null>(null);

    const retrySessionCheck = useCallback(() => {
        setSessionCheckTimedOut(false);
        setIsLoading(true);
        setRetryTick((n) => n + 1);
    }, []);

    // `completed` is boolean when known, null when unknown (timeout/network error
    // with no cached fallback). The caller MUST NOT flip the state to false on
    // null — otherwise a flaky-network user with completed onboarding gets looped
    // back into the onboarding flow. Successful reads are cached so a future
    // timeout can resolve against the last-known truth instead of defaulting to
    // false; that cached answer comes back with `fromServer: false`, and the
    // profile fields (username, avatar, ...) stay unread.
    const fetchProfileStatus = useCallback(async (userId: string): Promise<{ completed: boolean | null; fromServer: boolean }> => {
        const readCache = async (): Promise<boolean | null> => {
            try {
                const cached = await AsyncStorage.getItem(LAST_KNOWN_ONBOARDING_KEY(userId));
                if (cached === '1') return true;
                if (cached === '0') return false;
                return null;
            } catch {
                return null;
            }
        };

        try {
            const result = await withTimeout(
                supabase.from('profiles').select('has_completed_onboarding, username, username_last_changed_at, nickname, nickname_last_changed_at, avatar_url, is_verified').eq('id', userId).single(),
                PROFILE_STATUS_TIMEOUT_MS
            );

            if (result === AUTH_BOOTSTRAP_TIMEOUT) {
                const cached = await readCache();
                console.warn(`[Auth] Profile status check timed out (${PROFILE_STATUS_TIMEOUT_MS} ms). Cache fallback: ${cached === null ? 'unknown' : cached}.`);
                return { completed: cached, fromServer: false };
            }

            if (result.error) {
                const cached = await readCache();
                console.warn('[Auth] Profile status check failed:', result.error.message, '— cache fallback:', cached === null ? 'unknown' : cached);
                return { completed: cached, fromServer: false };
            }

            setUsername(result.data?.username ?? null);
            setUsernameLastChangedAt(result.data?.username_last_changed_at ?? null);
            setNickname(result.data?.nickname ?? null);
            setNicknameLastChangedAt(result.data?.nickname_last_changed_at ?? null);
            setAvatarUrl(result.data?.avatar_url ?? null);
            setIsVerified(!!result.data?.is_verified);
            const completed = !!result.data?.has_completed_onboarding;
            AsyncStorage.setItem(LAST_KNOWN_ONBOARDING_KEY(userId), completed ? '1' : '0').catch(() => {});
            return { completed, fromServer: true };
        } catch (err) {
            const cached = await readCache();
            console.warn('[Auth] Profile status check threw:', err, '— cache fallback:', cached === null ? 'unknown' : cached);
            return { completed: cached, fromServer: false };
        }
    }, []);

    useEffect(() => {
        let active = true;
        let authApplyVersion = 0;
        let authEventSeen = false;
        // The user id whose onboarding status came from the server and is
        // applied. Supabase re-delivers the same user on every token refresh
        // (hourly, and when the app returns after an hour or more away);
        // resetting the status to null and re-reading it then dropped every
        // `=== true` gate for up to PROFILE_STATUS_TIMEOUT_MS — it cancelled live
        // voice recordings (2026-09-22). Keyed by id: the user OBJECT is new on
        // every refresh.
        let onboardingKnownFor: string | null = null;

        // Check current session — with a timeout guard so the spinner never
        // hangs indefinitely if Supabase is slow to respond. On cold start,
        // SecureStore-backed session restore can take several seconds, so we
        // give it 8 s before declaring a timeout, then retry once with 6 s.
        // If both attempts fail, startup continues in a retryable signed-out
        // state instead of waiting forever for an auth event that may not fire.
        const attemptGetSession = async (timeoutMs: number): Promise<Session | null | TimeoutSentinel> => {
            try {
                const result = await withTimeout(supabase.auth.getSession(), timeoutMs);
                if (result === AUTH_BOOTSTRAP_TIMEOUT) return AUTH_BOOTSTRAP_TIMEOUT;
                return result.data.session ?? null;
            } catch (err) {
                console.warn('[Auth] Initial session check failed:', err);
                return null;
            }
        };

        const warmAuthenticatedServices = (authUser: User) => {
            // An anonymous session (onboarding scan, pre-sign-up) is a throwaway
            // id: identifying it would split the person in PostHog, a push
            // token on it would target an account nobody can sign back into, a
            // RevenueCat customer for it is never used, and "active now" on it
            // would keep an abandoned id looking alive. All of these run once
            // the session becomes a real account.
            if (authUser.is_anonymous === true) return;
            try {
                // Identify by user id only — never send email/PII to PostHog.
                // Once per person: applySession runs on every launch, hourly
                // TOKEN_REFRESHED and USER_UPDATED, and each identify is a $set
                // plus a feature-flag reload.
                if (currentDistinctId() !== authUser.id) {
                    posthog.identify(authUser.id, {
                        $set_once: { first_seen_at: authUser.created_at },
                    });
                }
            } catch {
                // Analytics must not block startup.
            }

            initRevenueCat(authUser.id).catch(() => {});
            registerPushToken(authUser.id).catch(() => {});
            // Record "active now" so the lifecycle win-back cron knows this user
            // isn't dormant. Debounced (6h) + best-effort — see lib/lastActive.
            touchLastActive(authUser.id).catch(() => {});
        };

        const applySession = async (
            nextSession: Session | null,
            options: { timedOut?: boolean; waitForProfile?: boolean } = {}
        ) => {
            const version = ++authApplyVersion;
            if (!active) return;

            const nextUser = nextSession?.user ?? null;

            // PASSWORD-RECOVERY GUARD: verifyOtp({type:'recovery'}) and the
            // deep-link setSession() establish a real session that fires this
            // listener. While an in-app reset is in flight, that session must
            // live ONLY on the Supabase client (so updateUser can set the new
            // password) — adopting it as the app `user` would (1) flip
            // RootLayoutNav's BiometricVault wrapper and remount the navigator,
            // snapping the reset wizard back to its email step, and (2) let the
            // lingering session bypass login straight into /(tabs). The reset
            // screens drive their own UI and sign this session out when the flow
            // ends or is abandoned. See lib/recoveryFlow + (auth)/forgot-password.
            if (nextUser && isPasswordRecoveryInProgress()) {
                return;
            }

            const nextUserId = nextUser?.id ?? null;
            // Account switch with no SIGNED_OUT (A -> B): reset analytics before
            // B is identified, or PostHog would merge A into B. Only when the
            // previous session was a real account that PostHog still holds; an
            // anonymous session upgrading to a real one keeps its device id.
            try {
                const prevUserId = prevSessionUserIdRef.current;
                if (
                    prevUserId != null &&
                    !lastSessionAnonymousRef.current &&
                    nextUserId != null &&
                    nextUserId !== prevUserId &&
                    currentDistinctId() === prevUserId
                ) {
                    noteIdentityResetCause('account_switch');
                    resetAnalyticsIdentity();
                }
            } catch {
                // Analytics must not block auth.
            }
            prevSessionUserIdRef.current = nextUserId;

            // Read by the SIGNED_OUT handler, which runs before this call
            // clears it: it still describes the session being signed out.
            lastSessionAnonymousRef.current = nextUser?.is_anonymous === true;
            if (lastSessionUserIdRef.current !== nextUserId) {
                lastSessionUserIdRef.current = nextUserId;
                try {
                    // A website money check waiting in memory for Money Scan
                    // belongs to the account that claimed it (lib/webAudit): the
                    // next account must never be handed it, nor inherit the
                    // "already handed over" latch. The pending code is untouched.
                    resetWebAuditSessionState();
                    // Reply text memoised for the previous account, and its Atlas diagnostics.
                    clearGeminiParseCaches();
                    clearAtlasDiag();
                } catch {
                    // Non-critical in-memory cleanup.
                }
            }
            setSession(nextSession);
            setUser(nextUser);
            setSessionCheckTimedOut(!!options.timedOut);

            if (!nextUser) {
                onboardingKnownFor = null;
                setHasCompletedOnboarding(null);
                setUsername(null);
                setUsernameLastChangedAt(null);
                setNickname(null);
                setNicknameLastChangedAt(null);
                setAvatarUrl(null);
                setIsVerified(false);
                setIsLoading(false);
                return;
            }

            warmAuthenticatedServices(nextUser);

            // Same user, status already answered by the server: a token
            // refresh, a foreground session recovery, a re-auth in a settings
            // sheet. Onboarding did not change, so keep the status and skip
            // the re-read.
            if (nextUser.id === onboardingKnownFor) {
                setIsLoading(false);
                return;
            }

            onboardingKnownFor = null;
            setHasCompletedOnboarding(null);

            if (!options.waitForProfile) {
                setIsLoading(false);
            }

            const { completed, fromServer } = await fetchProfileStatus(nextUser.id);
            if (!active || version !== authApplyVersion) return;

            // null = unknown (timeout/network error with no cache). Leave the
            // state at null so the protected-route hook waits instead of routing
            // the user back through onboarding on a flaky network.
            if (completed !== null) {
                // Only a server answer settles it. A cached one (slow or
                // offline launch) may be stale and left the profile fields
                // unread, so the next auth event must read again.
                if (fromServer) onboardingKnownFor = nextUser.id;
                setHasCompletedOnboarding(completed);
                // Onboarding draft handoff — the ONLY place that knows
                // (userId, completed) atomically. A returning user's device
                // may hold someone's anonymous pre-signup answers; those must
                // never be flushed onto an existing profile (and set_username
                // has a 7-day cooldown a stray call would burn). completed
                // unknown (timeout) → touch nothing; never destroy data on a
                // flaky network.
                // An anonymous session (statement scan, pre-signup) owns no
                // draft: claiming would attach the answers to a throwaway id,
                // clearing would destroy them.
                if (nextUser.is_anonymous === true) {
                    /* leave the draft exactly where it is */
                } else if (completed === true) {
                    void clearDraft();
                    // A leftover plan draft must never survive into another
                    // account on this device.
                    void clearPlanDraft();
                    // A name typed at onboarding that could not be applied yet
                    // (offline when the plan saved). Keyed by this user's id, so
                    // it can only ever reach the account that typed it.
                    if (fromServer) {
                        const flushFor = nextUser.id;
                        void flushPendingPreferredName(flushFor).then((wrote) => {
                            if (!wrote || !active || version !== authApplyVersion) return;
                            void supabase.from('profiles').select('nickname, nickname_last_changed_at').eq('id', flushFor).maybeSingle()
                                .then(({ data }) => {
                                    if (!data || !active || version !== authApplyVersion) return;
                                    setNickname(data.nickname ?? null);
                                    setNicknameLastChangedAt(data.nickname_last_changed_at ?? null);
                                });
                        });
                    }
                } else {
                    void claimDraft(nextUser.id);
                }
            }
            if (options.waitForProfile) {
                setIsLoading(false);
            }
        };

        const checkSession = async () => {
            // ── First attempt: 8 000 ms ─────────────────────────────────────
            let result = await attemptGetSession(INITIAL_SESSION_TIMEOUT_MS);

            if (result === AUTH_BOOTSTRAP_TIMEOUT) {
                console.warn(`[Auth] Initial session check timed out (${INITIAL_SESSION_TIMEOUT_MS} ms). Retrying with ${SESSION_RETRY_TIMEOUT_MS} ms window...`);
                // ── Retry attempt: 6 000 ms ──────────────────────────────────
                result = await attemptGetSession(SESSION_RETRY_TIMEOUT_MS);
            }

            if (authEventSeen) return;

            if (result === AUTH_BOOTSTRAP_TIMEOUT) {
                console.warn('[Auth] Session restore timed out twice. Continuing startup with retry banner instead of blocking the app.');
                // An expired token that cannot refresh (offline, stalled network)
                // is still this person's session: keep them signed in from what is
                // stored instead of routing them to login. supabase-js finishes the
                // refresh later and its auth event replaces this, or signs out.
                const stored = await readStoredSession();
                if (authEventSeen) return;
                await applySession(stored, { timedOut: true });
                return;
            }

            // Session resolved successfully
            await applySession(result, { waitForProfile: true });
        };

        let subscription: { unsubscribe: () => void } | null = null;

        const boot = async () => {
            // PURGE-BEFORE-WIRE: a password-recovery flow that was force-quit
            // mid-way (after verifyOtp/setSession persisted a RECOVERY session but
            // before the new password was saved) leaves that session in SecureStore.
            // The in-memory guard does not survive a process kill, but the durable
            // marker does. supabase-js's _recoverAndRefresh delivers the restored
            // session to onAuthStateChange BEFORE getSession() resolves, so we MUST
            // purge the dangling recovery session BEFORE registering the listener —
            // otherwise the first INITIAL_SESSION/SIGNED_IN event would adopt it as
            // a login (the auth-bypass) before any post-getSession check could run.
            // consumeRecoveryPendingMarker always clears the marker, so a stale one
            // can never poison a later normal login. See lib/recoveryFlow.
            try {
                const recoveryPending = await consumeRecoveryPendingMarker();
                if (recoveryPending) {
                    console.warn('[Auth] Discarding a recovery session left by an interrupted password reset.');
                    // scope:'local' drops the persisted session WITHOUT a /logout
                    // network round-trip — so this purge can't hang the startup
                    // loader, and (unlike a timed-out global signOut) the local
                    // session is guaranteed removed before the listener registers.
                    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
                }
            } catch {
                // Best effort — never block startup on the marker check.
            }
            if (!active) return;

            checkSession().catch((err) => {
                if (authEventSeen) return;
                console.warn('[Auth] Session bootstrap failed:', err);
                applySession(null, { timedOut: true }).catch(() => {});
            });

            // Listen for auth changes — registered only AFTER the purge above so a
            // dangling recovery session can never be observed/adopted.
            const { data } = supabase.auth.onAuthStateChange((_event, session) => {
                authEventSeen = true;

                if (_event === 'SIGNED_OUT') {
                    // First, before any wipe below: a dashboard pass already reading this
                    // account must not write the widget or the offline cache back after it.
                    noteSignedOut();
                    void clearAllPendingRedemptions();
                    void clearUnseenReferralGrant(); // not account-scoped in storage
                    // Leaving an anonymous session is the hand-off to sign-up,
                    // not a person leaving: keep the device's distinct id so the
                    // pre-sign-up onboarding events merge into the real user on
                    // identify.
                    if (!lastSessionAnonymousRef.current) {
                        resetAnalyticsIdentity();
                    }
                    // Logging habit pilot (flag loggingCatchUp): this account's local check-in facts leave with it.
                    const leavingUserId = prevSessionUserIdRef.current;
                    if (leavingUserId) void clearCatchUpCheckIns(leavingUserId);
                    prevSessionUserIdRef.current = null;
                    try {
                        resetProSyncState();
                        clearGeminiParseCaches();
                        clearAtlasDiag();
                    } catch {
                        // Non-critical local cache cleanup.
                    }
                    try {
                        // Wipe the home/lock-screen widget so the previous
                        // account's money never lingers on a shared device.
                        clearWidgetSnapshot();
                        clearWidgetBot();
                    } catch {
                        // Widgets are a mirror, never a dependency.
                    }
                    try {
                        // A server-side sign-out (revoked or expired session,
                        // signed out on another device) never passes through
                        // signOut() below, so the per-user stores reset here
                        // too: the next account must not inherit this one's
                        // Solon character, style or swearing switch, nor a queued style write.
                        resetSolonCharacterStore();
                        resetCoachIntensityStore();
                        resetSolonSwearingStore();
                    } catch {
                        // Non-critical in-memory cleanup.
                    }
                    // Every sign-out path (profile, delete account, expired
                    // session) lands here: the previous account's Strategic
                    // Audit, its free audit and its last health score must not
                    // outlive it on a shared device.
                    void clearStrategicAuditStorage();
                    // Same for the saved Money Scan (its itemised transactions
                    // and counted-scan ids): never inherited by the next account.
                    void clearAllStatementScanData();
                    // The "this device changed the plans at …" markers are per user and
                    // must not outlive the sign-out (lib/planChangedMarker).
                    void clearPlanChangedMarkers();
                    // Same for "a refresh found bills it could not cover" (lib/billsUnresolvedMarker).
                    void clearBillsUnresolvedMarkers();
                    void clearDashboardCache(); // the offline Home snapshot is the previous account's money
                    try {
                        // A review ask scheduled for the account that just left
                        // (10th expense, split paid back) must not show its sheet
                        // to a signed-out screen or the next account.
                        cancelAllPendingReviewAsks();
                    } catch {
                        // Never block auth cleanup.
                    }
                }

                // New Google/Apple users sign in through the shared OAuth methods,
                // which never fired sign_up (only the email path did) — so ~70% of
                // signups were missing from analytics and the activation funnel.
                // Fire it once here for genuinely new OAuth users; idempotent via
                // the install guard, so it can't double-count the email path.
                if (_event === 'SIGNED_IN' && session?.user && session.user.is_anonymous !== true) {
                    void trackSignUpIfNew(session.user);
                    // Durable device flag: future session-less launches go to
                    // login, not back into the onboarding questionnaire.
                    void markSignedIn();
                }

                applySession(session).catch((err) => {
                    console.warn('[Auth] Failed to apply auth state change:', err);
                });
            });
            subscription = data.subscription;
            // If the effect was torn down during the async purge, unsubscribe now.
            if (!active) subscription.unsubscribe();
        };

        boot();

        return () => {
            active = false;
            if (subscription) subscription.unsubscribe();
        };
    }, [fetchProfileStatus, retryTick]);

    // Logging habit pilot (flag loggingCatchUp): replay this account's queued check-ins (and undos) on
    // sign-in and whenever the app comes back to the foreground. Idempotent server-side; never throws.
    const checkInUserId = user && user.is_anonymous !== true ? user.id : null;
    useEffect(() => {
        if (!checkInUserId || !catchUpEnabled()) return;
        const flush = () => { void flushCatchUpCheckIns(checkInUserId); };
        flush();
        const sub = AppState.addEventListener('change', (status) => { if (status === 'active') flush(); });
        return () => sub.remove();
    }, [checkInUserId]);

    // Where a session-less launch lands — resolved once from durable device
    // history. Unknown devices default to onboarding (the questionnaire is
    // skippable; the login screen is a wall).
    const [anonLanding, setAnonLanding] = useState<'/(auth)/login' | '/(auth)/onboarding' | null>(null);
    useEffect(() => {
        let mounted = true;
        hasSignedInBefore()
            .then((seen) => { if (mounted) setAnonLanding(seen ? '/(auth)/login' : '/(auth)/onboarding'); })
            .catch(() => { if (mounted) setAnonLanding('/(auth)/onboarding'); });
        return () => { mounted = false; };
    }, []);

    // Is an un-onboarded real account someone coming back (lib/authRoute
    // isReturningAccount)? Resolved per account id from its creation date and
    // the plan draft on this device; the guard waits while it is unknown.
    // Keyed on user?.id, never the user object (token refreshes re-issue it).
    const authCreatedAt = user?.created_at ?? null;
    const [returningFor, setReturningFor] = useState<{ userId: string; returning: boolean } | null>(null);
    useEffect(() => {
        const uid = user?.id;
        if (!uid || user?.is_anonymous === true || hasCompletedOnboarding !== false) return;
        let alive = true;
        readPlanDraft()
            .catch(() => null)
            .then((draft) => {
                if (!alive) return;
                setReturningFor({ userId: uid, returning: isReturningAccount({ createdAt: authCreatedAt, now: Date.now(), draftScreen: draft?.screen ?? null }) });
            });
        return () => { alive = false; };
    }, [user?.id, user?.is_anonymous, authCreatedAt, hasCompletedOnboarding]);
    const returningAccount = user?.id && returningFor?.userId === user.id ? returningFor.returning : null;

    useProtectedRoute(user, isLoading, hasCompletedOnboarding, anonLanding, returningAccount);

    // Mark the user "active" on every foreground (debounced in lib/lastActive),
    // so the server win-back ladder re-arms and dormancy is measured from the
    // last real app open — not just the last auth event.
    // A real account also records the local active day (lib/firstDaysGate) and
    // mirrors its notification permission onto the profile: it changes in
    // Settings while the app is away, so every foreground re-checks it (the
    // sync skips unchanged values).
    const userCreatedAt = user?.created_at ?? null;
    useEffect(() => {
        const uid = user?.id;
        // The anonymous scan session records nothing (see warmAuthenticatedServices).
        if (!uid || user?.is_anonymous === true) return;
        const onActive = () => {
            void recordActiveDay({ userId: uid, createdAt: userCreatedAt });
            void syncNotificationStateToProfile(uid);
        };
        touchLastActive(uid).catch(() => {});
        onActive();
        const sub = AppState.addEventListener('change', (next) => {
            if (next !== 'active') return;
            touchLastActive(uid).catch(() => {});
            // Permission may have been granted since launch via a raw OS prompt
            // (reminder editors) — pick the token up now, not at the next cold start.
            refreshPushTokenIfGranted(uid).catch(() => {});
            onActive();
        });
        return () => sub.remove();
    }, [user?.id, user?.is_anonymous, userCreatedAt]);

    const refreshProfile = useCallback(async () => {
        const userId = user?.id;
        if (!userId) return;
        try {
            const { data, error } = await supabase
                .from('profiles')
                .select('has_completed_onboarding, username, username_last_changed_at, nickname, nickname_last_changed_at, avatar_url, is_verified')
                .eq('id', userId)
                .single();
            // Bail if sign-out happened while we were waiting for the response.
            if (user?.id !== userId) return;
            // A failed read (network, timeout) says nothing about the profile:
            // keep what we have. Reading it as "not onboarded" bounced a
            // finished account back into onboarding and made the Face ID
            // vault treat it as a quiet start (no re-lock for the session).
            if (error || !data) {
                if (__DEV__) console.warn('[AuthContext] refreshProfile read failed; keeping the current profile:', error?.message);
                return;
            }
            const completed = !!data.has_completed_onboarding;
            setHasCompletedOnboarding(completed);
            AsyncStorage.setItem(LAST_KNOWN_ONBOARDING_KEY(userId), completed ? '1' : '0').catch(() => {});
            setUsername(data?.username ?? null);
            setUsernameLastChangedAt(data?.username_last_changed_at ?? null);
            setNickname(data?.nickname ?? null);
            setNicknameLastChangedAt(data?.nickname_last_changed_at ?? null);
            setAvatarUrl(data?.avatar_url ?? null);
            setIsVerified(!!data?.is_verified);
        } catch (e) {
            console.error('[AuthContext] refreshProfile failed:', e);
        }
    }, [user?.id]);

    const signIn = useCallback(async (email: string, password: string) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (!error) { try { Analytics.signIn(); } catch {} }
        return { error: error as Error | null };
    }, []);

    const signUp = useCallback(async (email: string, password: string) => {
        if (__DEV__) console.log('Attempting verify signUp for:', email);
        try {
            // emailRedirectTo makes the confirmation link deep-link back into
            // the app ((auth)/confirm-email establishes the session from it) —
            // without it the link falls back to the Site URL and the user has
            // to come back and sign in by hand. Requires stashai://confirm-email
            // in Supabase Auth → Redirect URLs (alongside stashai://reset-password).
            const { data, error } = await supabase.auth.signUp({
                email,
                password,
                options: { emailRedirectTo: 'stashai://confirm-email' },
            });
            if (error) {
                // Expected validation outcomes (weak password, duplicate email)
                // are returned to and rendered by the signup UI — console.error
                // here red-boxes dev builds for a handled case.
                console.warn('[Auth] signUp failed:', error.message);
            } else {
                if (__DEV__) console.log('SignUp Success:', data);
                // An address that already has an account (email, Google or Apple)
                // comes back as a "success" with no identities, and Supabase sends
                // no email, so the person would wait for a code that never comes.
                if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
                    return { error: new Error('User already registered') };
                }
            }
            return { error: error as Error | null };
        } catch (err) {
            console.error('SignUp Exception:', err);
            return { error: err as Error };
        }
    }, []);

    const signInWithGoogle = useCallback(async () => {
        try {
            const redirectUrl = AuthSession.makeRedirectUri({ scheme: 'stashai', path: 'auth-callback' });
            const { data, error } = await supabase.auth.signInWithOAuth({
                provider: 'google',
                options: { redirectTo: redirectUrl, skipBrowserRedirect: true },
            });
            if (error) return { error: error as Error };
            if (!data.url) return { error: new Error('No OAuth URL returned') };

            const result = await WebBrowser.openAuthSessionAsync(data.url, redirectUrl);
            if (result.type === 'success') {
                // With PKCE (lib/supabase.ts flowType:'pkce'), supabase-js's public
                // `exchangeCodeForSession` expects ONLY the auth code — it sends
                // { auth_code, code_verifier } to /token. Passing the full URL
                // makes the server reject with "invalid request: both auth code
                // and code verifier should be non-empty".
                //
                // We extract `?code=` from the query string; if that's empty
                // (some providers stuff params after a hash), fall back to the
                // hash fragment before erroring.
                const callbackUrl = result.url;
                let code: string | null = null;
                try {
                    const parsed = new URL(callbackUrl);
                    code = parsed.searchParams.get('code');
                    if (!code && parsed.hash) {
                        const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));
                        code = hashParams.get('code');
                    }
                } catch (parseErr) {
                    console.error('[Auth] Failed to parse OAuth callback URL:', parseErr);
                }
                if (!code) {
                    console.error('[Auth] No `code` param in OAuth callback URL:', callbackUrl);
                    return { error: new Error('Sign-in failed: no authorization code returned.') };
                }
                const { error: sessionError } = await supabase.auth.exchangeCodeForSession(code);
                if (sessionError) {
                    console.error('[Auth] Google exchangeCodeForSession failed:', sessionError.message);
                    return { error: sessionError as Error };
                }
                try { Analytics.signIn(); } catch {}
            } else if (result.type === 'cancel' || result.type === 'dismiss') {
                return { error: null, cancelled: true };
            } else {
                console.error('[Auth] Google auth session unexpected type:', result.type);
            }
            return { error: null };
        } catch (err) {
            console.error('Google Sign-In Error:', err);
            return { error: err as Error };
        }
    }, []);

    const signInWithApple = useCallback(async () => {
        try {
            const credential = await AppleAuthentication.signInAsync({
                requestedScopes: [
                    AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
                    AppleAuthentication.AppleAuthenticationScope.EMAIL,
                ],
            });
            if (!credential.identityToken) {
                return { error: new Error('No identity token returned from Apple') };
            }
            const { error } = await supabase.auth.signInWithIdToken({
                provider: 'apple',
                token: credential.identityToken,
            });
            if (!error) { try { Analytics.signIn(); } catch {} }
            return { error: error as Error | null };
        } catch (err: any) {
            // User cancelled the sign-in — not a real error
            if (err.code === 'ERR_REQUEST_CANCELED') {
                return { error: null, cancelled: true };
            }
            console.error('Apple Sign-In Error:', err);
            return { error: err as Error };
        }
    }, []);

    const signOut = useCallback(async (opts?: { surface?: SignOutSurface; clearsLocalData?: boolean }): Promise<SignOutResult> => {
        try {
            Analytics.signOut({
                surface: opts?.surface ?? 'username_gate',
                clears_local_data: opts?.clearsLocalData ?? false,
            });
        } catch {}
        // The SIGNED_OUT this causes reads it: identity_reset{cause:'user_sign_out'}.
        noteIdentityResetCause('user_sign_out');
        // The next account must not inherit this one's Solon character or
        // style between sign-in and its own profile load.
        resetSolonCharacterStore();
        resetCoachIntensityStore();
        resetSolonSwearingStore();
        // Cancel all scheduled notifications so old-account reminders don't fire for new users
        await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
        // Wipe SWR caches for this user (both memory and AsyncStorage) so the
        // next login does NOT show the previous user's cashflow / net-worth /
        // card-insights. Sweeps the whole `swr:v1:` namespace to also drop
        // any 'shared' (bankAccountId-keyed) entries.
        invalidateSWRCache('swr:v1:').catch(() => {});
        // Drop any onboarding draft so the next person on this device never
        // inherits this account's half-typed answers.
        clearDraft().catch(() => {});
        clearPlanDraft().catch(() => {});
        clearPlanHome().catch(() => {});
        clearAllStatementScanData().catch(() => {});
        // The next account on this device must get its own referral attempt.
        resetReferralSessionState();
        // RevenueCat can stall offline; the sign-out must not wait on it.
        let rcTimer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([
            logOutRevenueCat().catch(() => {}),
            new Promise<void>((resolve) => { rcTimer = setTimeout(resolve, REVENUECAT_LOGOUT_WAIT_MS); }),
        ]);
        if (rcTimer) clearTimeout(rcTimer);
        return signOutWithLocalFallback();
    }, []);

    // Memoize the context value so an auth-state change (login, hourly token refresh,
    // profile update) only re-renders the ~56 useAuth() consumers when a value they
    // read actually changes — not on every provider render. All methods above are
    // stable (useCallback), so this recomputes only when the listed state changes.
    const value = useMemo(() => ({
        user, session, isLoading, sessionCheckTimedOut, retrySessionCheck, hasCompletedOnboarding,
        setHasCompletedOnboarding, username, usernameLastChangedAt, nickname, nicknameLastChangedAt,
        avatarUrl, isVerified, refreshProfile, signIn, signUp, signInWithGoogle, signInWithApple, signOut,
    }), [
        user, session, isLoading, sessionCheckTimedOut, hasCompletedOnboarding, setHasCompletedOnboarding,
        username, usernameLastChangedAt, nickname, nicknameLastChangedAt, avatarUrl, isVerified, retrySessionCheck,
        refreshProfile, signIn, signUp, signInWithGoogle, signInWithApple, signOut,
    ]);

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
