import { Link } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TouchableWithoutFeedback, View } from 'react-native';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { supabase } from '../../lib/supabase';

export default function ForgotPasswordScreen() {
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [sent, setSent] = useState(false);

    const handleReset = async () => {
        setError('');
        if (!email) {
            setError('Please enter your email address');
            return;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            setError('Please enter a valid email address');
            return;
        }

        setLoading(true);
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: 'stashai://reset-password',
        });
        setLoading(false);

        if (resetError) {
            setError(resetError.message);
        } else {
            setSent(true);
        }
    };

    return (
        <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.container}
        >
            <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
                <View style={styles.inner}>
                    {/* Logo */}
                    <View style={styles.logoContainer}>
                        <Image
                            source={require('../../assets/images/logo-mark.png')}
                            style={styles.logo}
                        />
                        <Text style={styles.title}>Reset Password</Text>
                        <Text style={styles.subtitle}>
                            {sent
                                ? 'Check your email for a reset link'
                                : 'Enter your email and we\'ll send you a reset link'}
                        </Text>
                    </View>

                    {sent ? (
                        <View style={styles.successContainer}>
                            <Text style={styles.successEmoji}>📧</Text>
                            <Text style={styles.successText}>
                                We've sent a password reset link to{'\n'}
                                <Text style={styles.successEmail}>{email}</Text>
                            </Text>
                            <Text style={styles.successHint}>
                                Didn't receive it? Check your spam folder or try again.
                            </Text>
                            <Pressable
                                style={styles.secondaryButton}
                                onPress={() => setSent(false)}
                                accessible={true}
                                accessibilityRole="button"
                                accessibilityLabel="Send reset link again"
                            >
                                <Text style={styles.secondaryButtonText}>Try Again</Text>
                            </Pressable>
                        </View>
                    ) : (
                        <View style={styles.form}>
                            <TextInput
                                style={styles.input}
                                placeholder="Email"
                                placeholderTextColor="#666666"
                                value={email}
                                onChangeText={setEmail}
                                autoCapitalize="none"
                                keyboardType="email-address"
                                returnKeyType="go"
                                onSubmitEditing={handleReset}
                                accessible={true}
                                accessibilityLabel="Email address"
                            />

                            {error ? (
                                <View style={styles.errorContainer}>
                                    <Text style={styles.errorText}>{error}</Text>
                                </View>
                            ) : null}

                            <Pressable
                                style={[styles.button, loading && styles.buttonDisabled]}
                                onPress={handleReset}
                                disabled={loading}
                                accessible={true}
                                accessibilityRole="button"
                                accessibilityLabel="Send password reset link"
                            >
                                {loading ? (
                                    <ActivityIndicator color="#000000" />
                                ) : (
                                    <Text style={styles.buttonText}>Send Reset Link</Text>
                                )}
                            </Pressable>
                        </View>
                    )}

                    {/* Footer */}
                    <View style={styles.footer}>
                        <Text style={styles.footerText}>Remember your password? </Text>
                        <Link href="/(auth)/login" asChild>
                            <Pressable
                                accessible={true}
                                accessibilityRole="link"
                                accessibilityLabel="Back to login"
                            >
                                <Text style={styles.link}>Sign In</Text>
                            </Pressable>
                        </Link>
                    </View>
                </View>
            </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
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
        paddingHorizontal: 24,
    },
    logoContainer: {
        alignItems: 'center',
        marginBottom: 48,
    },
    logo: {
        width: 80,
        height: 80,
        borderRadius: 20,
        marginBottom: 16,
    },
    title: {
        fontSize: 28,
        fontWeight: 'bold',
        color: '#FFFFFF',
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 15,
        color: '#666666',
        marginTop: 8,
        textAlign: 'center',
        lineHeight: 22,
    },
    form: {
        gap: 16,
    },
    input: {
        backgroundColor: '#1F2937',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 16,
        fontSize: 16,
        color: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#222222',
    },
    button: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 8,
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
        alignItems: 'center',
        marginTop: 16,
    },
    secondaryButtonText: {
        color: '#10B981',
        fontSize: 15,
        fontWeight: '600',
    },
    successContainer: {
        alignItems: 'center',
        gap: 12,
    },
    successEmoji: {
        fontSize: 48,
        marginBottom: 8,
    },
    successText: {
        fontSize: 15,
        color: '#FFFFFF',
        textAlign: 'center',
        lineHeight: 22,
    },
    successEmail: {
        color: '#10B981',
        fontWeight: '600',
    },
    successHint: {
        fontSize: 13,
        color: '#666666',
        textAlign: 'center',
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'center',
        marginTop: 32,
    },
    footerText: {
        color: '#666666',
        fontSize: 14,
    },
    link: {
        color: '#10B981',
        fontSize: 14,
        fontWeight: '600',
    },
    errorContainer: {
        backgroundColor: 'rgba(239, 68, 68, 0.2)',
        borderWidth: 1,
        borderColor: '#EF4444',
        borderRadius: 8,
        padding: 12,
    },
    errorText: {
        color: '#EF4444',
        textAlign: 'center',
        fontSize: 14,
    },
});
