// Sign-up — the first screen a fresh install sees.
//
// This flow is auth-first: the account exists before the eight-question
// onboarding funnel runs, so the answers have somewhere to be saved and a
// half-finished funnel can be resumed on another device. Email sign-ups go to
// verify-email; Apple/Google land straight in the funnel via the root router.
//
// Design: "Onboarding Batch 1 — Entry & System". All primitives and tokens come
// from components/auth/AuthUI + constants/designTokens.

import { useRouter } from 'expo-router';
import { Lock, Mail } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import {
    AuthBrandMark,
    AuthButton,
    AuthCheckbox,
    AuthDivider,
    AuthError,
    AuthField,
    AuthFieldValid,
    AuthFooter,
    AuthInlineLink,
    AuthScreen,
    AuthSocialButtons,
    AuthSpacer,
    AuthSubtitle,
    AuthTitle,
} from '../../components/auth/AuthUI';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { TextInput } from '../../components/TextInput';
import { LEGAL_URLS } from '../../constants/Legal';
import { spacing } from '../../constants/designTokens';
import { useAuth } from '../../context/AuthContext';
import { classifyEmailAddress, describePassword, friendlySignUpError, isValidEmail, isValidPassword } from '../../lib/authValidation';
import { markSignUpOnce } from '../../lib/analytics';

export default function SignupScreen() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [agreed, setAgreed] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    // Typo correction is offered once. If the user submits the same address
    // again we honour it — a real address that merely resembles a typo must
    // never become unusable.
    const [emailSuggestion, setEmailSuggestion] = useState<string | null>(null);
    const [acceptedEmail, setAcceptedEmail] = useState<string | null>(null);
    const { signUp, signInWithGoogle, signInWithApple } = useAuth();
    const router = useRouter();
    const passwordRef = useRef<TextInput>(null);

    const emailValid = isValidEmail(email);
    const passwordHint = useMemo(() => describePassword(password), [password]);
    const canSubmit = emailValid && isValidPassword(password) && agreed;

    const handleSignup = async () => {
        if (!canSubmit || loading) return;
        setError('');

        const classification = classifyEmailAddress(email);
        if (classification.verdict === 'malformed' || classification.verdict === 'reserved') {
            setError(classification.message);
            return;
        }
        if (classification.verdict === 'likely_typo' && email.trim() !== acceptedEmail) {
            setEmailSuggestion(classification.suggestion);
            setAcceptedEmail(email.trim());
            return;
        }

        setLoading(true);
        try {
            const { error: signUpError } = await signUp(email.trim(), password);
            if (signUpError) {
                setError(friendlySignUpError(signUpError.message));
                return;
            }
            // Fire-and-forget; the once-per-install guard dedupes against the
            // central OAuth path. Email tracks here (at submit) because email
            // verification delays the first sign-in past the new-user window.
            void markSignUpOnce('email');
            router.replace({ pathname: '/(auth)/verify-email', params: { email: email.trim() } });
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
        } finally {
            // signUp can throw rather than return { error }, so loading is reset
            // here or the button stays spinning forever on a thrown failure.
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
            <AuthBrandMark />
            <View style={styles.header}>
                <AuthTitle>A budget that keeps up with you</AuthTitle>
                <AuthSubtitle>
                    Eight questions, about ninety seconds. Stash builds the plan and keeps it
                    current.
                </AuthSubtitle>
            </View>

            <View style={styles.form}>
                <AuthField
                    label="Email"
                    icon={Mail}
                    placeholder="you@email.com"
                    value={email}
                    onChangeText={(next) => {
                        setEmail(next);
                        setEmailSuggestion(null);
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
                <AuthField
                    ref={passwordRef}
                    label="Password"
                    icon={Lock}
                    secure
                    placeholder="At least 8 characters"
                    value={password}
                    onChangeText={setPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    spellCheck={false}
                    autoComplete="new-password"
                    textContentType="newPassword"
                    passwordRules="minlength: 8; required: upper; required: digit; required: special;"
                    returnKeyType="go"
                    onSubmitEditing={handleSignup}
                    helper={passwordHint.message}
                    helperSatisfied={passwordHint.satisfied}
                />
                <AuthCheckbox
                    checked={agreed}
                    onToggle={() => setAgreed((v) => !v)}
                    label="I agree to the Terms and Privacy Policy"
                >
                    I agree to the{' '}
                    <AuthInlineLink onPress={() => Linking.openURL(LEGAL_URLS.terms).catch(() => {})}>
                        Terms
                    </AuthInlineLink>{' '}
                    and{' '}
                    <AuthInlineLink onPress={() => Linking.openURL(LEGAL_URLS.privacy).catch(() => {})}>
                        Privacy Policy
                    </AuthInlineLink>
                    .
                </AuthCheckbox>
            </View>

            {emailSuggestion ? (
                <Pressable
                    onPress={() => {
                        setEmail(emailSuggestion);
                        setEmailSuggestion(null);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Use the suggested address ${emailSuggestion}`}
                    style={styles.emailSuggestion}
                >
                    <Text style={styles.emailSuggestionText}>
                        Did you mean <Text style={styles.emailSuggestionStrong}>{emailSuggestion}</Text>? Tap to use it.
                    </Text>
                </Pressable>
            ) : null}

            {error ? (
                <View style={styles.errorSlot}>
                    <AuthError message={error} />
                </View>
            ) : null}

            <AuthButton
                ph-label="auth.signup-submit"
                title="Create account"
                onPress={handleSignup}
                loading={loading}
                disabled={!canSubmit}
                style={error ? styles.actionAfterError : styles.action}
            />

            <AuthDivider />

            <AuthSocialButtons
                ph-label="auth.signup-social"
                onApple={() => handleSocial('apple')}
                onGoogle={() => handleSocial('google')}
            />

            <AuthSpacer />

            <AuthFooter
                prompt="Already have an account?"
                action="Log in"
                onPress={() => router.replace('/(auth)/login')}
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
    emailSuggestion: {
        paddingHorizontal: spacing.field,
        paddingTop: spacing.titleToSubtitle,
    },
    emailSuggestionText: { fontSize: 13, color: '#6B7280' },
    emailSuggestionStrong: { color: '#10B981', fontWeight: '700' },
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
