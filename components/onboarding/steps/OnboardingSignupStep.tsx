// components/onboarding/steps/OnboardingSignupStep.tsx
//
// The wall — moved from the first screen a stranger saw to the last step
// before their answers are saved. Renders IN PLACE inside /(auth)/onboarding:
// pushing a separate signup route would trip useProtectedRoute's redirect,
// remount the flow, and lose in-memory formData. "Log in" is the deliberate
// exception — a real navigation that unmounts the flow, so a returning
// user's anonymous draft is discarded by AuthContext, never flushed onto
// their existing profile.
//
// Age moves here from its own screen: account creation is the first
// processing event, so the legal gate (13+) belongs at the account, and
// nothing is transmitted before this step. Age + terms gate ALL three
// methods, social included.
//
// Keyboard contract (authScreensKeyboard.test.tsx): AuthField never attaches
// an inputAccessoryViewID — reuse it, don't rebuild fields. AuthScreen is
// deliberately NOT used: it brings its own KeyboardAvoidingView + ScrollView
// and OnboardingFlow already provides both (double-KAV bug).

import { useRouter } from 'expo-router';
import { Lock, Mail, ShieldCheck } from 'lucide-react-native';
import React, { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import {
    AuthButton,
    AuthCheckbox,
    AuthDivider,
    AuthError,
    AuthField,
    AuthFieldValid,
    AuthInlineLink,
    AuthSocialButtons,
} from '../../auth/AuthUI';
import { Text } from '../../Text';
import { TextInput } from '../../TextInput';
import { accent, border, moneyFont, surface, text as textToken, radius } from '../../../constants/designTokens';
import { LEGAL_URLS } from '../../../constants/Legal';
import { useAuth } from '../../../context/AuthContext';
import { Analytics, markSignUpOnce } from '../../../lib/analytics';
import { classifyEmailAddress, describePassword, isValidEmail, isValidPassword } from '../../../lib/authValidation';
import { formatIsolatedAmount } from '../../../lib/currencyBidi';
import type { OnboardingPreview } from '../../../lib/onboardingPreview';

interface Props {
    age: string;
    email: string;
    password: string;
    termsAccepted: boolean;
    /** Their number — anchors what signing up preserves. Null when skipped. */
    preview: OnboardingPreview | null;
    currencySymbol: string;
    onChange: (field: string, value: unknown) => void;
    cleanIntegerInput: (text: string, maxLen: number) => string;
}

export function OnboardingSignupStep({
    age,
    email,
    password,
    termsAccepted,
    preview,
    currencySymbol,
    onChange,
    cleanIntegerInput,
}: Props) {
    const router = useRouter();
    const { signUp, signInWithApple, signInWithGoogle } = useAuth();
    const [busy, setBusy] = useState<null | 'email' | 'apple' | 'google'>(null);
    const [error, setError] = useState<string | null>(null);
    const [emailCorrection, setEmailCorrection] = useState<string | null>(null);

    const parsedAge = parseInt(age, 10);
    const ageOk = !isNaN(parsedAge) && parsedAge >= 13 && parsedAge <= 120;
    const gateOk = ageOk && termsAccepted;
    const emailOk = isValidEmail(email);
    const passwordHint = describePassword(password);
    const canSubmitEmail = gateOk && emailOk && isValidPassword(password);

    const handleEmail = async () => {
        if (!canSubmitEmail || busy) return;
        setError(null);
        const classification = classifyEmailAddress(email);
        if (classification.verdict === 'likely_typo' && classification.suggestion && emailCorrection !== email) {
            setEmailCorrection(email);
            setError(`Did you mean ${classification.suggestion}? Tap Create account again to use ${email} as typed.`);
            return;
        }
        setBusy('email');
        try { Analytics.signupMethodSelected({ method: 'email' }); } catch { /* best-effort */ }
        try {
            const { error: signUpError } = await signUp(email.trim(), password);
            if (signUpError) {
                setError(signUpError.message || 'Could not create your account. Please try again.');
                return;
            }
            void markSignUpOnce('email');
            // Autoconfirm is on in production: the session lands via
            // onAuthStateChange and the flow's advance effect moves past the
            // wall. Nothing to navigate here.
        } finally {
            setBusy(null);
        }
    };

    const handleSocial = async (provider: 'apple' | 'google') => {
        if (busy) return;
        if (!gateOk) {
            setError(!ageOk ? 'Enter your age first — you need to be 13 or over.' : 'Please accept the Terms and Privacy Policy first.');
            return;
        }
        setError(null);
        setBusy(provider);
        try { Analytics.signupMethodSelected({ method: provider }); } catch { /* best-effort */ }
        try {
            const { error: socialError } = provider === 'apple' ? await signInWithApple() : await signInWithGoogle();
            if (socialError) {
                setError(socialError.message || 'Sign-in failed. Please try again.');
                return;
            }
            void markSignUpOnce(provider);
        } finally {
            setBusy(null);
        }
    };

    return (
        <View style={{ gap: 16 }}>
            {/* What signing up preserves — loss anchor */}
            {preview ? (
                <View style={styles.keepCard}>
                    <ShieldCheck size={18} color={accent.light} />
                    <View style={{ flex: 1 }}>
                        <Text style={styles.keepTitle}>
                            <Text style={styles.keepAmount}>
                                {formatIsolatedAmount(currencySymbol, Math.round(preview.amount).toLocaleString())}
                            </Text>
                            {preview.unit === 'per_week' ? ' a week' : ' a day'}
                            {preview.targetDate
                                ? ` until ${preview.targetDate.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`
                                : ` for ${preview.days} days`}
                        </Text>
                        <Text style={styles.keepSub}>plus your plan and everything you just told us</Text>
                    </View>
                </View>
            ) : null}

            {/* Age + consent — gate ALL sign-up methods */}
            <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={[styles.ageBox, ageOk && styles.ageBoxOk]}>
                    <TextInput
                        style={styles.ageInput}
                        value={age}
                        onChangeText={(t) => onChange('age', cleanIntegerInput(t, 3))}
                        keyboardType="number-pad"
                        placeholder="Age"
                        placeholderTextColor={textToken.muted}
                        accessibilityLabel="Your age"
                    />
                </View>
                <View style={{ flex: 1, justifyContent: 'center' }}>
                    <Text style={styles.ageHelper}>
                        {ageOk || age === '' ? 'Used to tailor advice to your life stage.' : 'You need to be 13 or over to use Stash.'}
                    </Text>
                </View>
            </View>

            <AuthCheckbox
                checked={termsAccepted}
                onToggle={() => onChange('terms_accepted', !termsAccepted)}
                label="I'm 13 or over and agree to the Terms of Service and Privacy Policy"
            >
                I’m 13 or over and agree to the{' '}
                <AuthInlineLink onPress={() => Linking.openURL(LEGAL_URLS.terms)}>Terms</AuthInlineLink>
                {' '}and{' '}
                <AuthInlineLink onPress={() => Linking.openURL(LEGAL_URLS.privacy)}>Privacy Policy</AuthInlineLink>.
            </AuthCheckbox>

            <AuthSocialButtons
                onApple={() => void handleSocial('apple')}
                onGoogle={() => void handleSocial('google')}
                disabled={busy !== null}
            />

            <AuthDivider />

            <View style={{ gap: 14 }}>
                <AuthField
                    label="Email"
                    icon={Mail}
                    value={email}
                    onChangeText={(t) => { onChange('signup_email', t); setError(null); }}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    placeholder="you@example.com"
                    trailing={emailOk ? <AuthFieldValid /> : undefined}
                />
                <AuthField
                    label="Password"
                    icon={Lock}
                    secure
                    value={password}
                    onChangeText={(t) => { onChange('signup_password', t); setError(null); }}
                    autoCapitalize="none"
                    autoComplete="new-password"
                    placeholder="Create a password"
                    helper={passwordHint.message}
                    helperSatisfied={passwordHint.satisfied}
                    onSubmitEditing={() => void handleEmail()}
                    returnKeyType="go"
                />
            </View>

            {error ? <AuthError message={error} /> : null}

            <AuthButton
                title={busy === 'email' ? 'Creating your account…' : 'Create account'}
                onPress={() => void handleEmail()}
                disabled={!canSubmitEmail}
                loading={busy === 'email'}
            />

            <Text
                style={styles.loginLink}
                onPress={() => {
                    // Real navigation OUT of the flow — deliberately unmounts
                    // it. A returning user's anonymous answers are discarded by
                    // AuthContext (never flushed onto their existing profile).
                    router.push('/(auth)/login');
                }}
                accessibilityRole="link"
            >
                Already have an account? <Text style={styles.loginLinkAccent}>Log in</Text>
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    keepCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 14,
        borderRadius: radius.control,
        backgroundColor: accent.wash,
        borderWidth: 1,
        borderColor: border.accentStrong,
    },
    keepTitle: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: textToken.primary },
    keepAmount: { fontFamily: moneyFont, fontSize: 14, color: textToken.primary },
    keepSub: { fontSize: 12, lineHeight: 17, color: textToken.secondary },
    ageBox: {
        width: 104,
        height: 52,
        paddingHorizontal: 14,
        borderRadius: radius.control,
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
        justifyContent: 'center',
    },
    ageBoxOk: { borderColor: border.accentStrong },
    ageInput: { fontSize: 16, fontWeight: '600', color: textToken.primary, padding: 0 },
    ageHelper: { fontSize: 12, lineHeight: 17, color: textToken.muted },
    loginLink: { textAlign: 'center', fontSize: 13, lineHeight: 18, color: textToken.muted, paddingVertical: 4 },
    loginLinkAccent: { color: accent.light, fontWeight: '600' },
});
