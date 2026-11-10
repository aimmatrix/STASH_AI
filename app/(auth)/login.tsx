// Sign-in — same canvas and primitives as sign-up, minus the brand mark.
//
// Returning users have already seen the mark; what they need here is the two
// fields and a way out if they've forgotten the password. "Forgot password?"
// sits under the password field, right-aligned, because it belongs to that
// field rather than to the form as a whole.

import { useRouter } from 'expo-router';
import { Lock, Mail } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
    AuthButton,
    AuthDivider,
    AuthError,
    AuthField,
    AuthFieldValid,
    AuthFooter,
    AuthScreen,
    AuthSocialButtons,
    AuthSpacer,
    AuthSubtitle,
    AuthTitle,
} from '../../components/auth/AuthUI';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { TextInput } from '../../components/TextInput';
import { accent, spacing, type as typeScale } from '../../constants/designTokens';
import { useAuth } from '../../context/AuthContext';
import { friendlySignInError, isValidEmail } from '../../lib/authValidation';

export default function LoginScreen() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const { signIn, signInWithGoogle, signInWithApple } = useAuth();
    const router = useRouter();
    const passwordRef = useRef<TextInput>(null);

    const emailValid = isValidEmail(email);
    const canSubmit = emailValid && password.length > 0;

    const handleLogin = async () => {
        if (loading) return;
        setError('');
        if (!canSubmit) {
            setError(
                emailValid ? 'Enter your password to continue.' : 'Enter a valid email address.',
            );
            return;
        }
        setLoading(true);
        try {
            const { error: signInError } = await signIn(email.trim(), password);
            if (signInError) setError(friendlySignInError(signInError));
        } catch (e) {
            setError(friendlySignInError(e));
        } finally {
            // signInWithPassword rethrows non-AuthError failures (network, etc.)
            // rather than returning { error }, so this has to be a finally.
            setLoading(false);
        }
    };

    const handleSocial = async (provider: 'apple' | 'google') => {
        setError('');
        try {
            const { error: socialError } =
                provider === 'apple' ? await signInWithApple() : await signInWithGoogle();
            if (socialError) setError(socialError.message);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
        }
    };

    return (
        <AuthScreen>
            <View style={styles.header}>
                <AuthTitle>Welcome back</AuthTitle>
                <AuthSubtitle>Log in and your plan picks up where it left off.</AuthSubtitle>
            </View>

            <View style={styles.form}>
                <AuthField
                    label="Email"
                    icon={Mail}
                    placeholder="you@email.com"
                    value={email}
                    onChangeText={(next) => {
                        setEmail(next);
                        setError('');
                    }}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    textContentType="emailAddress"
                    keyboardType="email-address"
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                    trailing={emailValid ? <AuthFieldValid /> : null}
                />
                <View>
                    <AuthField
                        ref={passwordRef}
                        label="Password"
                        icon={Lock}
                        secure
                        placeholder="Your password"
                        value={password}
                        onChangeText={(next) => {
                            setPassword(next);
                            setError('');
                        }}
                        autoCapitalize="none"
                        autoCorrect={false}
                        spellCheck={false}
                        autoComplete="password"
                        textContentType="password"
                        returnKeyType="go"
                        onSubmitEditing={handleLogin}
                    />
                    <Pressable
                        ph-label="auth.forgot-password"
                        style={styles.forgotRow}
                        hitSlop={8}
                        onPress={() => router.push('/(auth)/forgot-password')}
                        accessibilityRole="link"
                        accessibilityLabel="Forgot password"
                    >
                        <Text style={styles.forgotText}>Forgot password?</Text>
                    </Pressable>
                </View>
            </View>

            {error ? (
                <View style={styles.errorSlot}>
                    <AuthError message={error} />
                </View>
            ) : null}

            <AuthButton
                ph-label="auth.login-submit"
                title="Log in"
                onPress={handleLogin}
                loading={loading}
                // Grey until the form is complete, but still tappable: a tap
                // says what's missing instead of doing nothing.
                muted={!canSubmit}
                style={error ? styles.actionAfterError : styles.action}
            />

            <AuthDivider />

            <AuthSocialButtons
                ph-label="auth.login-social"
                onApple={() => handleSocial('apple')}
                onGoogle={() => handleSocial('google')}
            />

            <AuthSpacer />

            <AuthFooter
                prompt="New to Stash?"
                action="Create an account"
                // v5 deferred-auth: account creation lives at the END of the
                // question flow, so "create an account" starts the questions.
                // The standalone /signup screen stays for deep links only.
                onPress={() => router.replace('/(auth)/onboarding')}
            />
        </AuthScreen>
    );
}

const styles = StyleSheet.create({
    header: {
        marginTop: spacing.markToTitle,
    },
    form: {
        marginTop: spacing.subtitleToForm,
        gap: spacing.field,
    },
    forgotRow: {
        alignSelf: 'flex-end',
        marginTop: 8,
    },
    forgotText: {
        ...typeScale.label,
        color: accent.light,
    },
    errorSlot: {
        marginTop: spacing.formToAction,
    },
    action: {
        marginTop: spacing.formToAction,
    },
    actionAfterError: {
        marginTop: spacing.field,
    },
});
