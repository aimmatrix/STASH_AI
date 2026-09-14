import * as AppleAuthentication from 'expo-apple-authentication';
import * as AuthSession from 'expo-auth-session';
import * as Notifications from 'expo-notifications';
import * as WebBrowser from 'expo-web-browser';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { Session, User } from '@supabase/supabase-js';
import { useRootNavigationState, useRouter, useSegments } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { isPasswordRecoveryInProgress, consumeRecoveryPendingMarker } from '../lib/recoveryFlow';
import { initRevenueCat, logOutRevenueCat, resetProSyncState } from '../lib/subscription';
import { refreshPushTokenIfGranted, registerPushToken } from '../lib/notificationService';
import { touchLastActive } from '../lib/lastActive';
import { posthog } from '../lib/posthog';
import { Analytics, trackSignUpIfNew } from '../lib/analytics';
import { resetSolonCharacterStore } from '../hooks/useSolonCharacter';
import { invalidate as invalidateSWRCache } from '../lib/cache/persistentCache';
import { clearWidgetSnapshot } from '../lib/widgetSnapshot';
import { hasSignedInBefore, markSignedIn } from '../lib/deviceHistory';
import { clearDraft, claimDraft } from '../lib/onboardingDraft';
import { clearPlanDraft } from '../lib/plan/planDraft';
import { clearPlanHome } from '../lib/plan/planHome';

const LAST_KNOWN_ONBOARDING_KEY = (userId: string) => `@stashai:last_known_onboarding:${userId}`;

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
    signInWithGoogle: () => Promise<{ error: Error | null }>;
    signInWithApple: () => Promise<{ error: Error | null }>;
    signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const AUTH_BOOTSTRAP_TIMEOUT = Symbol('AUTH_BOOTSTRAP_TIMEOUT');
const INITIAL_SESSION_TIMEOUT_MS = 8000;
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

// Hook to protect routes.
// `anonLanding` (deferred-auth onboarding, 2026-08-26): where a session-less
// launch goes. A device that has NEVER signed in opens into the question flow;
// one that has goes to login — so sign-out and session-restore timeouts never
// dump a real user back into the questionnaire. null = still resolving.
function useProtectedRoute(
    user: User | null,
    isLoading: boolean,
    hasCompletedOnboarding: boolean | null,
    anonLanding: '/(auth)/login' | '/(auth)/onboarding' | null,
) {
    const segments = useSegments();
    const router = useRouter();
    const navigationState = useRootNavigationState();

    useEffect(() => {
        // Wait for the navigation tree to be ready before redirecting
        if (!navigationState?.key) return;
        if (isLoading) return;

        // Password-recovery screens manage their own session + navigation. Both
        // the deep-link screen (reset-password) and the in-app code wizard
        // (forgot-password's verifyOtp step) establish a real recovery session,
        // which would otherwise trip the "user && inAuthGroup -> /(tabs)"
        // redirect below and bounce the user off the screen before they can set
        // a new password.
        if ((segments as string[])[0] === '(auth)'
            && ((segments as string[])[1] === 'reset-password'
                || (segments as string[])[1] === 'forgot-password')) {
            return;
        }
        // Student money support is reachable from the plan flow's shortfall
        // state before there is an account: it only links out to advice pages,
        // so it needs no session and must not bounce a pre-sign-up student.
        if ((segments as string[])[0] === 'student-support') {
            return;
        }
        // This route answers a pending native Siri request with a sign-in /
        // onboarding message before leaving. It gates every action itself.
        if ((segments as string[])[0] === 'siri-action') return;

        // An anonymous session (created by the plan flow's statement scan) is
        // NOT a logged-in user: it has no profile and must stay on the
        // onboarding screen until a real account is created.
        const isAnonymousUser = user?.is_anonymous === true;

        if (user && !isAnonymousUser && hasCompletedOnboarding === null) return; // Wait until profile loads to route

        const inAuthGroup = segments[0] === '(auth)';
        const inOnboarding = (segments as string[])[1] === 'onboarding';
        const inLogin = (segments as string[])[1] === 'login';

        if (!user && !inAuthGroup) {
            // Not authenticated: fresh devices land on the question flow
            // (signup now sits at the END of onboarding), known devices on
            // login. Wait for the flag rather than guessing.
            if (anonLanding === null) return;
            router.replace(anonLanding);
        } else if (user) {
            if (hasCompletedOnboarding === false || isAnonymousUser) {
                // The statement scanner can leave a temporary anonymous
                // session active. An existing user who explicitly chooses
                // "Log in" must be allowed onto the login screen so that
                // session can be replaced with their real account.
                if (isAnonymousUser && inAuthGroup && inLogin) return;
                // Not completed, force them to onboarding page
                if (!inAuthGroup || !inOnboarding) {
                    router.replace('/(auth)/onboarding');
                }
            } else if (hasCompletedOnboarding === true) {
                // Completed, push them to dashboard if they are lost in the
                // auth group. NEVER while they are standing on the onboarding
                // screen itself: the flow's own handleFinalSave flips the flag
                // with two steps still to run (identity, smart_import), and
                // this redirect used to race the celebration. Exit from
                // onboarding is owned by onComplete.
                if (inAuthGroup && !inOnboarding) {
                    router.replace('/(tabs)');
                }
            }
        }
    }, [user, segments, isLoading, hasCompletedOnboarding, anonLanding, navigationState?.key, router]);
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

    const retrySessionCheck = useCallback(() => {
        setSessionCheckTimedOut(false);
        setIsLoading(true);
        setRetryTick((n) => n + 1);
    }, []);

    // Returns boolean when known, null when unknown (timeout/network error with no
    // cached fallback). The caller MUST NOT flip the state to false on null —
    // otherwise a flaky-network user with completed onboarding gets looped back
    // into the onboarding flow. Successful reads are cached so a future timeout
    // can resolve against the last-known truth instead of defaulting to false.
    const fetchProfileStatus = useCallback(async (userId: string): Promise<boolean | null> => {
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
                return cached;
            }

            if (result.error) {
                const cached = await readCache();
                console.warn('[Auth] Profile status check failed:', result.error.message, '— cache fallback:', cached === null ? 'unknown' : cached);
                return cached;
            }

            setUsername(result.data?.username ?? null);
            setUsernameLastChangedAt(result.data?.username_last_changed_at ?? null);
            setNickname(result.data?.nickname ?? null);
            setNicknameLastChangedAt(result.data?.nickname_last_changed_at ?? null);
            setAvatarUrl(result.data?.avatar_url ?? null);
            setIsVerified(!!result.data?.is_verified);
            const completed = !!result.data?.has_completed_onboarding;
            AsyncStorage.setItem(LAST_KNOWN_ONBOARDING_KEY(userId), completed ? '1' : '0').catch(() => {});
            return completed;
        } catch (err) {
            const cached = await readCache();
            console.warn('[Auth] Profile status check threw:', err, '— cache fallback:', cached === null ? 'unknown' : cached);
            return cached;
        }
    }, []);

    useEffect(() => {
        let active = true;
        let authApplyVersion = 0;
        let authEventSeen = false;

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
            try {
                // Identify by user id only — never send email/PII to PostHog.
                posthog.identify(authUser.id, {
                    $set_once: { first_seen_at: authUser.created_at },
                });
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

            setSession(nextSession);
            setUser(nextUser);
            setSessionCheckTimedOut(!!options.timedOut);

            if (!nextUser) {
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

            setHasCompletedOnboarding(null);
            warmAuthenticatedServices(nextUser);

            if (!options.waitForProfile) {
                setIsLoading(false);
            }

            const completed = await fetchProfileStatus(nextUser.id);
            if (!active || version !== authApplyVersion) return;

            // null = unknown (timeout/network error with no cache). Leave the
            // state at null so the protected-route hook waits instead of routing
            // the user back through onboarding on a flaky network.
            if (completed !== null) {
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
                await applySession(null, { timedOut: true });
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
                    try {
                        posthog.reset();
                    } catch {
                        // Analytics must not block auth state cleanup.
                    }
                    try {
                        resetProSyncState();
                    } catch {
                        // Non-critical local cache cleanup.
                    }
                    try {
                        // Wipe the home/lock-screen widget so the previous
                        // account's money never lingers on a shared device.
                        clearWidgetSnapshot();
                    } catch {
                        // Widgets are a mirror, never a dependency.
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

    useProtectedRoute(user, isLoading, hasCompletedOnboarding, anonLanding);

    // Mark the user "active" on every foreground (debounced in lib/lastActive),
    // so the server win-back ladder re-arms and dormancy is measured from the
    // last real app open — not just the last auth event.
    useEffect(() => {
        const uid = user?.id;
        if (!uid) return;
        touchLastActive(uid).catch(() => {});
        const sub = AppState.addEventListener('change', (next) => {
            if (next !== 'active') return;
            touchLastActive(uid).catch(() => {});
            // Permission may have been granted since launch via a raw OS prompt
            // (reminder editors) — pick the token up now, not at the next cold start.
            refreshPushTokenIfGranted(uid).catch(() => {});
        });
        return () => sub.remove();
    }, [user?.id]);

    const refreshProfile = useCallback(async () => {
        const userId = user?.id;
        if (!userId) return;
        try {
            const { data } = await supabase
                .from('profiles')
                .select('has_completed_onboarding, username, username_last_changed_at, nickname, nickname_last_changed_at, avatar_url, is_verified')
                .eq('id', userId)
                .single();
            // Bail if sign-out happened while we were waiting for the response.
            if (user?.id !== userId) return;
            const completed = !!data?.has_completed_onboarding;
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
            } else if (result.type !== 'cancel' && result.type !== 'dismiss') {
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
                return { error: null };
            }
            console.error('Apple Sign-In Error:', err);
            return { error: err as Error };
        }
    }, []);

    const signOut = useCallback(async () => {
        try { Analytics.signOut(); } catch {}
        // The next account must not inherit this one's Solon character between
        // sign-in and its own profile load.
        resetSolonCharacterStore();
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
        await logOutRevenueCat();
        await supabase.auth.signOut();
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
