import * as AppleAuthentication from 'expo-apple-authentication';
import * as AuthSession from 'expo-auth-session';
import * as Notifications from 'expo-notifications';
import * as WebBrowser from 'expo-web-browser';
import { Session, User } from '@supabase/supabase-js';
import { useRootNavigationState, useRouter, useSegments } from 'expo-router';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { supabase } from '../lib/supabase';
import { initRevenueCat, logOutRevenueCat, resetProSyncState } from '../lib/subscription';
import { registerPushToken } from '../lib/notificationService';
import { posthog } from '../lib/posthog';

WebBrowser.maybeCompleteAuthSession();

type AuthContextType = {
    user: User | null;
    session: Session | null;
    isLoading: boolean;
    /**
     * True if the initial session check hit the 4s timeout before Supabase
     * responded. The app is still usable in its signed-out state, but
     * something about the network/server is off — we surface a banner with
     * a retry so the user can recover without a full app restart.
     */
    sessionCheckTimedOut: boolean;
    retrySessionCheck: () => void;
    hasCompletedOnboarding: boolean | null;
    setHasCompletedOnboarding: (val: boolean) => void;
    signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
    signUp: (email: string, password: string) => Promise<{ error: Error | null }>;
    signInWithGoogle: () => Promise<{ error: Error | null }>;
    signInWithApple: () => Promise<{ error: Error | null }>;
    signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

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
    }, [user, segments, isLoading, hasCompletedOnboarding, navigationState?.key]);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [session, setSession] = useState<Session | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [sessionCheckTimedOut, setSessionCheckTimedOut] = useState(false);
    const [retryTick, setRetryTick] = useState(0);
    const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState<boolean | null>(null);

    const retrySessionCheck = () => {
        setSessionCheckTimedOut(false);
        setIsLoading(true);
        setRetryTick((n) => n + 1);
    };

    const fetchProfileStatus = async (userId: string) => {
        try {
            const { data } = await supabase.from('profiles').select('has_completed_onboarding').eq('id', userId).single();
            setHasCompletedOnboarding(!!data?.has_completed_onboarding);
        } catch (err) {
            setHasCompletedOnboarding(false);
        }
    };

    useEffect(() => {
        // Check current session — with a short timeout guard so the spinner
        // never hangs indefinitely if Supabase is slow to respond. Cold
        // starts on flaky networks were leaving users staring at a spinner
        // for up to 10 seconds; 4 seconds is more than enough for a local
        // session read, and the auth state listener will still update the
        // UI once the network call finally resolves in the background.
        let timedOut = false;
        const checkSession = async () => {
            const timeoutId = setTimeout(() => {
                // Force loading to false so the user sees the app instead of a spinner.
                // Also surface a banner so the user knows auth didn't fully load and
                // can retry rather than being silently stuck in a logged-out state.
                timedOut = true;
                setSessionCheckTimedOut(true);
                setIsLoading(false);
            }, 4000);

            try {
                const { data: { session }, error } = await supabase.auth.getSession();
                if (error) {
                    throw error;
                }
                setSession(session);
                setUser(session?.user ?? null);
                if (session?.user) {
                    await fetchProfileStatus(session.user.id);
                    posthog.identify(session.user.id, {
                        $set: { email: session.user.email ?? '' },
                        $set_once: { first_seen_at: session.user.created_at },
                    });
                    // initRevenueCat is non-critical — let it run without blocking the session check
                    initRevenueCat(session.user.id).catch(() => {});
                    registerPushToken(session.user.id).catch(() => {});
                }
            } catch (error: any) {
                console.error('Auth Session Error:', error);
                // If refresh token is invalid, sign out to clear state
                if (error.message && (error.message.includes('Invalid Refresh Token') || error.message.includes('Refresh Token Not Found'))) {
                    await supabase.auth.signOut();
                    setSession(null);
                    setUser(null);
                    setHasCompletedOnboarding(null);
                    Alert.alert('Session Expired', 'Your session has expired. Please log in again.');
                }
            } finally {
                clearTimeout(timeoutId);
                // If we got here before the timeout fired, clear the banner
                // (the real call resolved — all good).
                if (!timedOut) setSessionCheckTimedOut(false);
                setIsLoading(false);
            }
        };

        checkSession();

        // Listen for auth changes
        const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
            setSession(session);
            setUser(session?.user ?? null);

            if (session?.user) {
                await fetchProfileStatus(session.user.id);
                posthog.identify(session.user.id, {
                    $set: { email: session.user.email ?? '' },
                    $set_once: { first_seen_at: session.user.created_at },
                });
                // Initialise RevenueCat non-blocking — don't delay navigation on slow init
                initRevenueCat(session.user.id).catch(() => {});
                registerPushToken(session.user.id).catch(() => {});
            }

            if (_event === 'SIGNED_OUT') {
                posthog.reset();
                resetProSyncState();
                setSession(null);
                setUser(null);
                setHasCompletedOnboarding(null);
            }
        });

        return () => subscription.unsubscribe();
    }, [retryTick]);

    useProtectedRoute(user, isLoading, hasCompletedOnboarding);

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
                const url = new URL(result.url);
                const code = url.searchParams.get('code');
                if (code) {
                    const { error: sessionError } = await supabase.auth.exchangeCodeForSession(code);
                    if (sessionError) return { error: sessionError as Error };
                }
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
        await logOutRevenueCat();
        await supabase.auth.signOut();
    };

    return (
        <AuthContext.Provider value={{ user, session, isLoading, sessionCheckTimedOut, retrySessionCheck, hasCompletedOnboarding, setHasCompletedOnboarding, signIn, signUp, signInWithGoogle, signInWithApple, signOut }}>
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
