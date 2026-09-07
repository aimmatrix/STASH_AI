// app/(auth)/confirm-email.tsx
//
// Destination for the `stashai://confirm-email` signup-confirmation deep link
// (AuthContext.signUp passes it as emailRedirectTo). Before this screen
// existed the confirmation link had NO in-app handler: tapping it relaunched
// the app onto the signup form with the password gone — the "it took me back
// to sign up" bug (2026-08-27).
//
// The link carries a real session token (implicit `#access_token…type=signup`
// or PKCE `?code=`). We establish that session and then get out of the way:
// AuthContext adopts it as a normal login, useProtectedRoute routes an
// unfinished user back into /(auth)/onboarding, and PlanOnboardingFlow's own
// session-landing effect carries them onto the save screen — no password
// re-entry. The root deep-link handler stashes the full URL under
// PENDING_CONFIRM_KEY (app/_layout.tsx) because the `url` event can fire
// before this screen mounts.
//
// NOTE: `stashai://confirm-email` must be in Supabase Auth → Redirect URLs
// (same list that already carries stashai://reset-password). If it isn't,
// Supabase falls back to the Site URL and this screen never opens — the
// persisted awaiting-confirm card in PlanOnboardingFlow's SavePlanScreen
// still catches that.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { extractAuthParams } from '../../lib/authLinkParams';
import { supabase } from '../../lib/supabase';
import { PENDING_CONFIRM_KEY } from '../_layout';

type Phase = 'verifying' | 'invalid';

export default function ConfirmEmailScreen() {
    const router = useRouter();
    const [phase, setPhase] = useState<Phase>('verifying');

    useEffect(() => {
        let active = true;

        const establish = async (url: string | null): Promise<boolean> => {
            if (!url) return false;
            const params = extractAuthParams(url);
            if (params.access_token && params.refresh_token) {
                const { error } = await supabase.auth.setSession({
                    access_token: params.access_token,
                    refresh_token: params.refresh_token,
                });
                if (!error) return true;
                if (__DEV__) console.warn('[confirm-email] setSession failed:', error.message);
            }
            if (params.code) {
                const { error } = await supabase.auth.exchangeCodeForSession(params.code);
                if (!error) return true;
                if (__DEV__) console.warn('[confirm-email] exchangeCodeForSession failed:', error.message);
            }
            if (__DEV__ && (params.error_description || params.error)) {
                console.warn('[confirm-email] link error:', params.error_description || params.error);
            }
            return false;
        };

        void (async () => {
            let ok = false;
            // 1) URL stashed by the root deep-link handler (warm + cold start).
            try {
                const pending = await AsyncStorage.getItem(PENDING_CONFIRM_KEY);
                if (pending) {
                    await AsyncStorage.removeItem(PENDING_CONFIRM_KEY).catch(() => {});
                    ok = await establish(pending);
                }
            } catch { /* fall through */ }
            // 2) Cold-start fallback: the launch URL itself.
            if (!ok) {
                try {
                    ok = await establish(await Linking.getInitialURL());
                } catch { /* fall through */ }
            }
            if (!active) return;
            if (ok) {
                // The session lands via onAuthStateChange; useProtectedRoute
                // owns the redirect (onboarding for unfinished users, tabs for
                // finished ones). Nothing else to do — leaving the spinner up
                // covers the beat until the redirect fires.
                return;
            }
            // No token (link expired / already consumed / opened directly).
            // Email clients and browsers often pre-fetch confirmation URLs,
            // consuming the single-use token before the deep link fires.
            // Poll briefly: the account is usually already confirmed and a
            // session may appear shortly via onAuthStateChange.
            for (let attempt = 0; attempt < 3; attempt++) {
                try {
                    const { data: { session } } = await supabase.auth.getSession();
                    if (session) return;
                } catch { /* fall through */ }
                if (attempt < 2) {
                    await new Promise(resolve => setTimeout(resolve, 750));
                    if (!active) return;
                }
            }
            if (!active) return;
            setPhase('invalid');
        })();

        return () => { active = false; };
    }, []);

    if (phase === 'verifying') {
        return (
            <View style={styles.container}>
                <ActivityIndicator color="#10b981" />
                <Text style={styles.subtitle}>Confirming your email…</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <View style={styles.logoContainer}>
                <Image source={require('../../assets/images/logo-mark.png')} style={styles.logo} />
            </View>
            <Text style={styles.title}>That link has already been used</Text>
            <Text style={styles.subtitle}>
                Your email is likely already confirmed — just sign in to continue.
            </Text>
            <Pressable
                style={styles.button}
                onPress={() => router.replace('/(auth)/login')}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel="Sign in"
            >
                <Text style={styles.buttonText}>Sign in</Text>
            </Pressable>
            <Text style={styles.secondaryHint}>
                If you haven't confirmed yet, your answers are still saved — open the app and resend
                the confirmation email from there.
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0b1220',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        gap: 16,
    },
    logoContainer: { marginBottom: 8 },
    logo: { width: 56, height: 56, borderRadius: 14 },
    title: {
        fontSize: 22,
        fontFamily: 'Inter_700Bold',
        color: '#f2f0ea',
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 14,
        lineHeight: 21,
        fontFamily: 'Inter_400Regular',
        color: '#8493a8',
        textAlign: 'center',
        maxWidth: 300,
    },
    button: {
        marginTop: 8,
        height: 52,
        paddingHorizontal: 28,
        borderRadius: 14,
        backgroundColor: '#10b981',
        alignItems: 'center',
        justifyContent: 'center',
    },
    buttonText: {
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
        color: '#04140e',
    },
    secondaryHint: {
        fontSize: 13,
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
        color: '#8493a8',
        textAlign: 'center',
        maxWidth: 300,
        marginTop: 4,
    },
});
