import * as AppleAuthentication from 'expo-apple-authentication';
import * as AuthSession from 'expo-auth-session';
import * as Notifications from 'expo-notifications';
import * as WebBrowser from 'expo-web-browser';
import { Session, User } from '@supabase/supabase-js';
import { useRootNavigationState, useRouter, useSegments } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { initRevenueCat, logOutRevenueCat, resetProSyncState } from '../lib/subscription';
import { registerPushToken } from '../lib/notificationService';
import { posthog } from '../lib/posthog';
import { invalidate as invalidateSWRCache } from '../lib/cache/persistentCache';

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

// Hook to protect routes
function useProtectedRoute(user: User | null, isLoading: boolean, hasCompletedOnboarding: boolean | null) {
    const segments = useSegments();
    const router = useRouter();
    const navigationState = useRootNavigationState();

    useEffect(() => {
        // Wait for the navigation tree to be ready before redirecting
        if (!navigationState?.key) return;
        if (isLoading) return;
        if (user && hasCompletedOnboarding === null) return; // Wait until profile loads to route

        const inAuthGroup = segments[0] === '(auth)';
        const inOnboarding = (segments as string[])[1] === 'onboarding';

        if (!user && !inAuthGroup) {
            // Redirect to login if not authenticated
            router.replace('/(auth)/login');
        } else if (user) {
            if (hasCompletedOnboarding === false) {
                // Not completed, force them to onboarding page
                if (!inAuthGroup || !inOnboarding) {
                    router.replace('/(auth)/onboarding');
                }
            } else if (hasCompletedOnboarding === true) {
                // Completed, push them to dashboard if they are lost in the auth group
                if (inAuthGroup) {
                    router.replace('/(tabs)');
                }
            }
        }
    }, [user, segments, isLoading, hasCompletedOnboarding, navigationState?.key, router]);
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

    const retrySessionCheck = () => {
        setSessionCheckTimedOut(false);
        setIsLoading(true);
        setRetryTick((n) => n + 1);
    };

    const fetchProfileStatus = useCallback(async (userId: string): Promise<boolean> => {
        try {
            const result = await withTimeout(
                supabase.from('profiles').select('has_completed_onboarding, username, username_last_changed_at').eq('id', userId).single(),
                PROFILE_STATUS_TIMEOUT_MS
            );

            if (result === AUTH_BOOTSTRAP_TIMEOUT) {
                console.warn(`[Auth] Profile status check timed out (${PROFILE_STATUS_TIMEOUT_MS} ms). Defaulting to onboarding incomplete.`);
                return false;
            }

            if (result.error) {
                console.warn('[Auth] Profile status check failed:', result.error.message);
                return false;
            }

            setUsername(result.data?.username ?? null);
            setUsernameLastChangedAt(result.data?.username_last_changed_at ?? null);
            return !!result.data?.has_completed_onboarding;
        } catch (err) {
            console.warn('[Auth] Profile status check threw:', err);
            return false;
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
                posthog.identify(authUser.id, {
                    $set: { email: authUser.email ?? '' },
                    $set_once: { first_seen_at: authUser.created_at },
                });
            } catch {
                // Analytics must not block startup.
            }

            initRevenueCat(authUser.id).catch(() => {});
            registerPushToken(authUser.id).catch(() => {});
        };

        const applySession = async (
            nextSession: Session | null,
            options: { timedOut?: boolean; waitForProfile?: boolean } = {}
        ) => {
            const version = ++authApplyVersion;
            if (!active) return;

            const nextUser = nextSession?.user ?? null;
            setSession(nextSession);
            setUser(nextUser);
            setSessionCheckTimedOut(!!options.timedOut);

            if (!nextUser) {
                setHasCompletedOnboarding(null);
                setUsername(null);
                setUsernameLastChangedAt(null);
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

            setHasCompletedOnboarding(completed);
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

        checkSession().catch((err) => {
            if (authEventSeen) return;
            console.warn('[Auth] Session bootstrap failed:', err);
            applySession(null, { timedOut: true }).catch(() => {});
        });

        // Listen for auth changes.
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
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
            }

            applySession(session).catch((err) => {
                console.warn('[Auth] Failed to apply auth state change:', err);
            });
        });

        return () => {
            active = false;
            subscription.unsubscribe();
        };
    }, [fetchProfileStatus, retryTick]);

    useProtectedRoute(user, isLoading, hasCompletedOnboarding);

    const refreshProfile = useCallback(async () => {
        const userId = user?.id;
        if (!userId) return;
        try {
            const { data } = await supabase
                .from('profiles')
                .select('has_completed_onboarding, username, username_last_changed_at')
                .eq('id', userId)
                .single();
            // Bail if sign-out happened while we were waiting for the response.
            if (user?.id !== userId) return;
            setHasCompletedOnboarding(!!data?.has_completed_onboarding);
            setUsername(data?.username ?? null);
            setUsernameLastChangedAt(data?.username_last_changed_at ?? null);
        } catch (e) {
            console.error('[AuthContext] refreshProfile failed:', e);
        }
    }, [user?.id]);

    const signIn = async (email: string, password: string) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        return { error: error as Error | null };
    };

    const signUp = async (email: string, password: string) => {
        if (__DEV__) console.log('Attempting verify signUp for:', email);
        try {
            const { data, error } = await supabase.auth.signUp({ email, password });
            if (error) {
                console.error('SignUp Error:', error);
                console.error('SignUp Error Message:', error.message);
                if ((error as any).cause) console.error('SignUp Error Cause:', (error as any).cause);
            } else {
                if (__DEV__) console.log('SignUp Success:', data);
            }
            return { error: error as Error | null };
        } catch (err) {
            console.error('SignUp Exception:', err);
            return { error: err as Error };
        }
    };

    const signInWithGoogle = async () => {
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
                // Pass the full callback URL — Supabase extracts the code and handles
                // PKCE verification internally. Extracting only ?code= silently breaks
                // when Supabase encodes the token in the hash or adds extra params.
                const { error: sessionError } = await supabase.auth.exchangeCodeForSession(result.url);
                if (sessionError) {
                    console.error('[Auth] Google exchangeCodeForSession failed:', sessionError.message);
                    return { error: sessionError as Error };
                }
            } else if (result.type !== 'cancel' && result.type !== 'dismiss') {
                console.error('[Auth] Google auth session unexpected type:', result.type);
            }
            return { error: null };
        } catch (err) {
            console.error('Google Sign-In Error:', err);
            return { error: err as Error };
        }
    };

    const signInWithApple = async () => {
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
            return { error: error as Error | null };
        } catch (err: any) {
            // User cancelled the sign-in — not a real error
            if (err.code === 'ERR_REQUEST_CANCELED') {
                return { error: null };
            }
            console.error('Apple Sign-In Error:', err);
            return { error: err as Error };
        }
    };

    const signOut = async () => {
        // Cancel all scheduled notifications so old-account reminders don't fire for new users
        await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
        // Wipe SWR caches for this user (both memory and AsyncStorage) so the
        // next login does NOT show the previous user's cashflow / net-worth /
        // card-insights. Sweeps the whole `swr:v1:` namespace to also drop
        // any 'shared' (bankAccountId-keyed) entries.
        invalidateSWRCache('swr:v1:').catch(() => {});
        await logOutRevenueCat();
        await supabase.auth.signOut();
    };

    return (
        <AuthContext.Provider value={{ user, session, isLoading, sessionCheckTimedOut, retrySessionCheck, hasCompletedOnboarding, setHasCompletedOnboarding, username, usernameLastChangedAt, refreshProfile, signIn, signUp, signInWithGoogle, signInWithApple, signOut }}>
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
