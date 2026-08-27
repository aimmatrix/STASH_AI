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
import { supabase } from '../../../lib/supabase';
import { formatIsolatedAmount } from '../../../lib/currencyBidi';
import type { OnboardingPreview } from '../../../lib/onboardingPreview';

interface Props {
    age: string;
    email: string;
    password: string;
    termsAccepted: boolean;
    /** Restored from the draft: true when a confirmation email is already out.
     *  Keeps the "check your email" card up across an app relaunch (tapping
     *  the mail link often cold-starts the app) instead of dumping the user
     *  back onto the blank signup form. */
    awaitingConfirmInitial: boolean;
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
    awaitingConfirmInitial,
    preview,
    currencySymbol,
    onChange,
    cleanIntegerInput,
}: Props) {
    const router = useRouter();
    const { signUp, signIn, signInWithApple, signInWithGoogle } = useAuth();
    const [busy, setBusy] = useState<null | 'email' | 'apple' | 'google'>(null);
    const [error, setError] = useState<string | null>(null);
    const [emailCorrection, setEmailCorrection] = useState<string | null>(null);
    // Supabase "Confirm email" is ON in production (checked 2026-08-26): an
    // email signUp creates the user but returns NO session until the link in
    // the mail is clicked. The wall only opens on a session, so this state
    // renders the "confirm your email" card. Seeded from the draft
    // (awaitingConfirmInitial) so a relaunch mid-confirmation resumes here;
    // the link itself now deep-links into (auth)/confirm-email and signs the
    // user in directly, so the button below is the fallback path (link tapped
    // on another device, or the redirect not allowlisted yet).
    const [awaitingConfirm, setAwaitingConfirm] = useState(awaitingConfirmInitial);
    const [resent, setResent] = useState(false);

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
            // With autoconfirm the session lands via onAuthStateChange and the
            // flow's advance effect opens the wall. With confirm-email ON there
            // is no session yet — show the confirm card; the draft keeps every
            // answer safe across an app switch to the mail client, and the
            // persisted flag keeps THIS card up if the link relaunches the app.
            setAwaitingConfirm(true);
            onChange('signup_awaiting_confirm', true);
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

    const handleConfirmedLogin = async () => {
        if (busy) return;
        setError(null);
        setBusy('email');
        try {
            const { error: signInError } = await signIn(email.trim(), password);
            if (signInError) {
                const msg = /confirm/i.test(signInError.message || '')
                    ? 'Not confirmed yet — tap the link in the email first, then try again.'
                    : signInError.message || 'Could not sign you in. Please try again.';
                setError(msg);
            }
            // Success: the session lands via onAuthStateChange and the flow's
            // advance effect opens the wall.
        } finally {
            setBusy(null);
        }
    };

    const handleResend = async () => {
        if (busy || resent) return;
        try {
            await supabase.auth.resend({
                type: 'signup',
                email: email.trim(),
                options: { emailRedirectTo: 'stashai://confirm-email' },
            });
            setResent(true);
            setTimeout(() => setResent(false), 8000);
        } catch { /* best-effort */ }
    };

    if (awaitingConfirm) {
        return (
            <View style={{ gap: 16 }}>
                <View style={styles.keepCard}>
                    <ShieldCheck size={18} color={accent.light} />
                    <View style={{ flex: 1 }}>
                        <Text style={styles.keepTitle}>Check your email</Text>
                        <Text style={styles.keepSub}>
                            We sent a confirmation link to {email.trim()}. Tapping it brings you straight
                            back here, signed in — your answers are saved either way.
                        </Text>
                    </View>
                </View>
                {/* Fallback for a link tapped on another device (no deep link
                    reaches this install): re-sign-in with the password. After a
                    relaunch the password never survives (drafts exclude it), so
                    ask for it again inline. */}
                {!password ? (
                    <AuthField
                        label="Password"
                        icon={Lock}
                        secure
                        placeholder="The password you chose"
                        value={password}
                        onChangeText={(v: string) => onChange('signup_password', v)}
                    />
                ) : null}
                {error ? <AuthError message={error} /> : null}
                <AuthButton
                    title={busy === 'email' ? 'Checking…' : 'I’ve confirmed it — continue'}
                    onPress={() => void handleConfirmedLogin()}
                    loading={busy === 'email'}
                />
                <Text
                    style={styles.loginLink}
                    onPress={() => void handleResend()}
                    accessibilityRole="link"
                >
                    {resent ? 'Sent — check your inbox' : 'No email? '}
                    {resent ? '' : <Text style={styles.loginLinkAccent}>Resend it</Text>}
                </Text>
                <Text
                    style={styles.loginLink}
                    onPress={() => {
                        setAwaitingConfirm(false);
                        setError(null);
                        onChange('signup_awaiting_confirm', false);
                    }}
                    accessibilityRole="link"
                >
                    Wrong address? <Text style={styles.loginLinkAccent}>Go back</Text>
                </Text>
            </View>
        );
    }

    return (
        <View style={{ gap: 16 }}>
            {/* What signing up preserves — loss anchor, compressed to one
                centered pill (canvas 2026-08-27): the full card stacked with
                age + terms + three sign-in methods read as overwhelming. */}
            {preview ? (
                <View style={styles.keepPill}>
                    <ShieldCheck size={15} color={accent.light} />
                    <Text style={styles.keepTitle} numberOfLines={1}>
                        <Text style={styles.keepAmount}>
                            {formatIsolatedAmount(currencySymbol, Math.round(preview.amount).toLocaleString())}
                        </Text>
                        {preview.unit === 'per_week' ? ' a week' : ' a day'}
                        {preview.targetDate
                            ? ` until ${preview.targetDate.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`
                            : ` for ${preview.days} days`}
                    </Text>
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
                title={busy === 'email' ? 'Saving your plan…' : 'Save my plan'}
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
    keepPill: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        alignSelf: 'center',
        paddingHorizontal: 16,
        paddingVertical: 9,
        borderRadius: 999,
        backgroundColor: accent.wash,
        borderWidth: 1,
        borderColor: border.accentStrong,
        maxWidth: '100%',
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
