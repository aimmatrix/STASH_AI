import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { supabase } from '../../lib/supabase';

export default function VerifyEmailScreen() {
    const { email } = useLocalSearchParams<{ email: string }>();
    const router = useRouter();
    const [resending, setResending] = useState(false);
    const [resent, setResent] = useState(false);
    const [checking, setChecking] = useState(false);

    const handleResend = async () => {
        if (!email) return;
        setResending(true);
        await supabase.auth.resend({
            type: 'signup',
            email,
            options: { emailRedirectTo: 'stashai://confirm-email' },
        });
        setResending(false);
        setResent(true);
        setTimeout(() => setResent(false), 5000);
    };

    const handleContinue = async () => {
        // Re-fetch session to check if email is confirmed
        setChecking(true);
        const { data: { session } } = await supabase.auth.getSession();
        setChecking(false);

        if (session?.user?.email_confirmed_at) {
            // Email confirmed — proceed to onboarding
            router.replace('/(auth)/onboarding');
        } else {
            // Still not confirmed — try refreshing
            const { data } = await supabase.auth.refreshSession();
            if (data.session?.user?.email_confirmed_at) {
                router.replace('/(auth)/onboarding');
            } else {
                // If Supabase has email confirmation disabled, the user still has a session
                // In that case, just proceed
                if (session) {
                    router.replace('/(auth)/onboarding');
                }
            }
        }
    };

    return (
        <View style={styles.container}>
            <View style={styles.inner}>
                <View style={styles.logoContainer}>
                    <Image
                        source={require('../../assets/images/logo-mark.png')}
                        style={styles.logo}
                    />
                </View>

                <Text style={styles.emoji}>📧</Text>
                <Text style={styles.title}>Check Your Email</Text>
                <Text style={styles.subtitle}>
                    We've sent a verification link to
                </Text>
                <Text style={styles.emailText}>{email}</Text>
                <Text style={styles.hint}>
                    Tap the link in the email to verify your account, then come back and tap Continue.
                </Text>

                <Pressable
                    style={[styles.button, checking && styles.buttonDisabled]}
                    onPress={handleContinue}
                    disabled={checking}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel="Continue to app"
                >
                    {checking ? (
                        <ActivityIndicator color="#000000" />
                    ) : (
                        <Text style={styles.buttonText}>Continue</Text>
                    )}
                </Pressable>

                <Pressable
                    style={[styles.secondaryButton, resending && styles.buttonDisabled]}
                    onPress={handleResend}
                    disabled={resending}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel="Resend verification email"
                >
                    {resending ? (
                        <ActivityIndicator color="#10B981" />
                    ) : (
                        <Text style={styles.secondaryButtonText}>
                            {resent ? 'Email Resent!' : 'Resend Email'}
                        </Text>
                    )}
                </Pressable>

                <Pressable
                    style={styles.backButton}
                    onPress={() => router.replace('/(auth)/login')}
                    accessible={true}
                    accessibilityRole="link"
                    accessibilityLabel="Back to login"
                >
                    <Text style={styles.backButtonText}>Back to Login</Text>
                </Pressable>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    inner: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 32,
    },
    logoContainer: {
        marginBottom: 24,
    },
    logo: {
        width: 64,
        height: 64,
        borderRadius: 16,
    },
    emoji: {
        fontSize: 56,
        marginBottom: 16,
    },
    title: {
        fontSize: 26,
        fontWeight: '700',
        color: '#FFFFFF',
        textAlign: 'center',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 15,
        color: '#9CA3AF',
        textAlign: 'center',
    },
    emailText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#10B981',
        textAlign: 'center',
        marginTop: 4,
        marginBottom: 16,
    },
    hint: {
        fontSize: 14,
        color: '#666666',
        textAlign: 'center',
        lineHeight: 20,
        marginBottom: 32,
    },
    button: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        paddingHorizontal: 48,
        alignItems: 'center',
        width: '100%',
    },
    buttonDisabled: {
        opacity: 0.7,
    },
    buttonText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '600',
    },
    secondaryButton: {
        borderWidth: 1,
        borderColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        paddingHorizontal: 48,
        alignItems: 'center',
        width: '100%',
        marginTop: 12,
    },
    secondaryButtonText: {
        color: '#10B981',
        fontSize: 15,
        fontWeight: '600',
    },
    backButton: {
        marginTop: 24,
    },
    backButtonText: {
        color: '#666666',
        fontSize: 14,
    },
});
