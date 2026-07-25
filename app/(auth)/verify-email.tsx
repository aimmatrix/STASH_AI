import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Mail } from 'lucide-react-native';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { AuthBackButton, AuthButton, AuthError } from '../../components/auth/AuthUI';
import { supabase } from '../../lib/supabase';
import {
    accent, border, radius, space, surface, text, type as typeScale,
} from '../../constants/designTokens';

/** Seconds before "Resend" becomes tappable again. */
const RESEND_COOLDOWN = 60;

export default function VerifyEmailScreen() {
    const { email } = useLocalSearchParams<{ email: string }>();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const [resending, setResending] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [cooldown, setCooldown] = useState(RESEND_COOLDOWN);
    const checking = useRef(false);

    // Tick the resend cooldown down to zero.
    useEffect(() => {
        if (cooldown <= 0) return;
        const id = setInterval(() => setCooldown((s) => (s > 0 ? s - 1 : 0)), 1000);
        return () => clearInterval(id);
    }, [cooldown]);

    /**
     * The old screen made the user press "Continue" after tapping the link.
     * Instead we re-check the session whenever the app comes back to the
     * foreground — returning from Mail is exactly that event — so verification
     * completes without a second deliberate tap.
     */
    const checkVerified = useCallback(async () => {
        if (checking.current) return;
        checking.current = true;
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (session?.user?.email_confirmed_at) {
                router.replace('/(auth)/onboarding');
                return;
            }
            const { data } = await supabase.auth.refreshSession();
            if (data.session?.user?.email_confirmed_at) {
                router.replace('/(auth)/onboarding');
            } else if (session) {
                // Projects with email confirmation switched off still hand back
                // a session — that user is already through.
                router.replace('/(auth)/onboarding');
            }
        } finally {
            checking.current = false;
        }
    }, [router]);

    useEffect(() => {
        void checkVerified();
        const sub = AppState.addEventListener('change', (state) => {
            if (state === 'active') void checkVerified();
        });
        return () => sub.remove();
    }, [checkVerified]);

    const handleOpenMail = async () => {
        setError('');
        // message: on iOS opens Mail; Android resolves the default mail client.
        const url = Platform.OS === 'ios' ? 'message://' : 'mailto:';
        const supported = await Linking.canOpenURL(url);
        if (supported) {
            await Linking.openURL(url);
        } else {
            setError('No mail app found on this device. Open your inbox in a browser instead.');
        }
    };

    const handleResend = async () => {
        if (!email || cooldown > 0) return;
        setError('');
        setNotice('');
        setResending(true);
        try {
            const { error: resendError } = await supabase.auth.resend({ type: 'signup', email });
            if (resendError) {
                setError(resendError.message);
                return;
            }
            setNotice('Sent again — check your inbox.');
            setCooldown(RESEND_COOLDOWN);
        } finally {
            setResending(false);
        }
    };

    const mmss = `0:${String(cooldown).padStart(2, '0')}`;

    return (
        <View style={styles.container}>
            <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
                <AuthBackButton onPress={() => router.replace('/(auth)/login')} label="Back to login" />
            </View>

            <View style={styles.body}>
                <View style={styles.badge}>
                    <Mail size={32} color={accent.light} strokeWidth={1.5} />
                </View>
                <Text style={styles.title}>Check your email</Text>
                <Text style={styles.subtitle}>
                    We sent a link to <Text style={styles.email} translate={false}>{email}</Text>. Open it on
                    this device to finish setting up.
                </Text>
            </View>

            <View style={[styles.footer, { paddingBottom: insets.bottom + 8 }]}>
                <AuthError message={error} />
                {notice ? <Text style={styles.notice}>{notice}</Text> : null}

                <AuthButton
                    label="Open mail app"
                    onPress={handleOpenMail}
                    accessibilityLabel="Open mail app"
                />

                <View style={styles.secondaryActions}>
                    {cooldown > 0 ? (
                        <Text style={styles.cooldown}>
                            No email yet? Resend in <Text style={styles.mono} translate={false}>{mmss}</Text>
                        </Text>
                    ) : (
                        <Pressable
                            onPress={handleResend}
                            disabled={resending}
                            hitSlop={8}
                            accessible
                            accessibilityRole="button"
                            accessibilityLabel="Resend verification email"
                        >
                            <Text style={styles.textAction}>
                                {resending ? 'Sending…' : 'Resend email'}
                            </Text>
                        </Pressable>
                    )}

                    <Pressable
                        onPress={() => router.replace('/(auth)/signup')}
                        hitSlop={8}
                        accessible
                        accessibilityRole="link"
                        accessibilityLabel="Use a different email"
                    >
                        <Text style={styles.textAction}>Use a different email</Text>
                    </Pressable>
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: surface.screen,
    },
    header: {
        paddingHorizontal: space.screenH,
    },
    body: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 32,
    },
    badge: {
        width: 72,
        height: 72,
        borderRadius: radius.panel,
        backgroundColor: accent.wash,
        borderWidth: 1,
        borderColor: border.accent,
        alignItems: 'center',
        justifyContent: 'center',
    },
    title: {
        ...typeScale.title,
        color: text.bright,
        textAlign: 'center',
        marginTop: space.markToTitle,
    },
    subtitle: {
        ...typeScale.body,
        color: text.secondary,
        textAlign: 'center',
        marginTop: 12,
    },
    email: {
        color: text.primary,
    },
    footer: {
        paddingHorizontal: space.screenH,
        gap: 16,
    },
    notice: {
        ...typeScale.label,
        color: accent.light,
        textAlign: 'center',
    },
    secondaryActions: {
        alignItems: 'center',
        gap: 12,
    },
    cooldown: {
        fontSize: 14,
        color: text.muted,
    },
    mono: {
        fontFamily: 'JetBrainsMono_500Medium',
    },
    textAction: {
        fontSize: 14,
        fontWeight: '500',
        color: text.secondary,
    },
});
