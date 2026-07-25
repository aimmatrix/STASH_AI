import { useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
    Keyboard,
    KeyboardAvoidingView,
    Linking,
    Platform,
    ScrollView,
    StyleSheet,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Eye, EyeOff, Lock, Mail } from 'lucide-react-native';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { AuthButton, AuthDivider, AuthError, AuthField } from '../../components/auth/AuthUI';
import { LEGAL_URLS } from '../../constants/Legal';
import { SocialAuthButtons } from '../../components/SocialAuthButtons';
import { useAuth } from '../../context/AuthContext';
import { markSignUpOnce } from '../../lib/analytics';
import {
    accent, border, radius, space, surface, text, type as typeScale,
} from '../../constants/designTokens';

/**
 * The rules the password has to clear. Kept as data so the helper line under
 * the field can name the first unmet one instead of failing the whole form on
 * submit — the old screen only told you after you pressed the button.
 */
const PASSWORD_RULES: { test: (v: string) => boolean; miss: string }[] = [
    { test: (v) => v.length >= 8, miss: 'At least 8 characters' },
    { test: (v) => /[A-Z]/.test(v), miss: 'Add an uppercase letter' },
    { test: (v) => /[0-9]/.test(v), miss: 'Add a number' },
    { test: (v) => /[^A-Za-z0-9]/.test(v), miss: 'Add a symbol' },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Auth-first onboarding (2026-07-22): this screen is the very first thing a
// fresh install sees — the account is created BEFORE the onboarding funnel.
// Apple/Google sign the user in instantly and useProtectedRoute drops them
// into /(auth)/onboarding; email goes through verify-email first, then lands
// in the same place. Returning users take the footer link to /login.
export default function SignupScreen() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [hidePassword, setHidePassword] = useState(true);
    const [agreedToTerms, setAgreedToTerms] = useState(false);
    const { signUp } = useAuth();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const passwordRef = useRef<TextInput>(null);

    const onEmailChange = useCallback((t: string) => setEmail(t), []);
    const onPasswordChange = useCallback((t: string) => setPassword(t), []);

    const emailValid = EMAIL_RE.test(email);
    const passwordHint = useMemo(() => {
        // Don't echo the placeholder back — state the whole rule up front so the
        // requirements aren't discovered one rejection at a time.
        if (!password) return '8+ characters, with a number and a symbol.';
        const unmet = PASSWORD_RULES.find((r) => !r.test(password));
        return unmet ? unmet.miss : `${password.length} characters — strong enough.`;
    }, [password]);
    const passwordValid = PASSWORD_RULES.every((r) => r.test(password));
    const canSubmit = emailValid && passwordValid && agreedToTerms && !loading;

    const handleSignup = async () => {
        setError('');
        if (!emailValid) {
            setError('Please enter a valid email address');
            return;
        }
        const unmet = PASSWORD_RULES.find((r) => !r.test(password));
        if (unmet) {
            setError(unmet.miss);
            return;
        }
        if (!agreedToTerms) {
            setError('You must agree to the Terms of Service and Privacy Policy to continue.');
            return;
        }

        setLoading(true);
        try {
            const { error: signUpError } = await signUp(email, password);
            if (signUpError) {
                setError(signUpError.message);
                return;
            }
            // Fire-and-forget; the once-per-install guard dedupes against the
            // central OAuth path. Email tracks here (at submit) because email
            // verification delays the first sign-in past the new-user window.
            void markSignUpOnce('email');
            router.replace({ pathname: '/(auth)/verify-email', params: { email } });
        } finally {
            // signUp can reject rather than return {error} — without finally the
            // button stays in its spinner forever.
            setLoading(false);
        }
    };

    return (
        <View style={styles.container}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.flex}
            >
                <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
                    <ScrollView
                        contentContainerStyle={[
                            styles.scroll,
                            { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 },
                        ]}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        {/* Brand mark — three bars on the emerald wash, the same
                            glyph the funnel opens with. */}
                        <View style={styles.mark}>
                            <View style={[styles.markBar, { height: 12, backgroundColor: accent.deep }]} />
                            <View style={[styles.markBar, { height: 18, backgroundColor: accent.base }]} />
                            <View style={[styles.markBar, { height: 24, backgroundColor: accent.light }]} />
                        </View>

                        <Text style={styles.title}>A budget that keeps up with you</Text>
                        <Text style={styles.subtitle}>
                            Eight questions, about ninety seconds. Stash builds the plan and keeps it current.
                        </Text>

                        <View style={styles.form}>
                            <AuthField
                                label="Email"
                                icon={Mail}
                                placeholder="you@email.com"
                                value={email}
                                onChangeText={onEmailChange}
                                autoCapitalize="none"
                                keyboardType="email-address"
                                autoComplete="email"
                                textContentType="emailAddress"
                                autoCorrect={false}
                                returnKeyType="next"
                                submitBehavior="submit"
                                onSubmitEditing={() => passwordRef.current?.focus()}
                                accessibilityLabel="Email address"
                                accessory={
                                    emailValid ? <Check size={16} color={accent.base} strokeWidth={2} /> : null
                                }
                            />
                            <AuthField
                                ref={passwordRef}
                                label="Password"
                                icon={Lock}
                                placeholder="At least 8 characters"
                                value={password}
                                onChangeText={onPasswordChange}
                                secureTextEntry={hidePassword}
                                autoCorrect={false}
                                autoCapitalize="none"
                                spellCheck={false}
                                autoComplete="new-password"
                                textContentType="newPassword"
                                passwordRules="minlength: 8; required: lower; required: upper; required: digit; required: special;"
                                keyboardType={hidePassword ? 'default' : 'visible-password'}
                                returnKeyType="go"
                                onSubmitEditing={handleSignup}
                                accessibilityLabel="Password"
                                helper={passwordHint}
                                accessory={
                                    <Pressable
                                        onPress={() => setHidePassword((p) => !p)}
                                        hitSlop={10}
                                        accessible
                                        accessibilityRole="button"
                                        accessibilityLabel={hidePassword ? 'Show password' : 'Hide password'}
                                    >
                                        {hidePassword
                                            ? <EyeOff size={18} color={text.secondary} strokeWidth={1.5} />
                                            : <Eye size={18} color={text.secondary} strokeWidth={1.5} />}
                                    </Pressable>
                                }
                            />
                        </View>

                        {/* Explicit consent stays a checkbox rather than the
                            passive "by continuing you agree" line — it is the
                            record that the user actually accepted. */}
                        <Pressable
                            style={styles.consentRow}
                            onPress={() => setAgreedToTerms((v) => !v)}
                            accessible
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: agreedToTerms }}
                            accessibilityLabel="Agree to Terms of Service and Privacy Policy"
                        >
                            <View style={[styles.checkbox, agreedToTerms && styles.checkboxChecked]}>
                                {agreedToTerms ? <Check size={13} color={accent.on} strokeWidth={3} /> : null}
                            </View>
                            <Text style={styles.consentText}>
                                I agree to the{' '}
                                <Text style={styles.link} onPress={() => Linking.openURL(LEGAL_URLS.terms)}>
                                    Terms
                                </Text>
                                {' '}and{' '}
                                <Text style={styles.link} onPress={() => Linking.openURL(LEGAL_URLS.privacy)}>
                                    Privacy Policy
                                </Text>
                                .
                            </Text>
                        </Pressable>

                        <AuthError message={error} />

                        <AuthButton
                            label="Create account"
                            onPress={handleSignup}
                            loading={loading}
                            disabled={!canSubmit}
                            accessibilityLabel="Create account"
                            style={styles.submit}
                        />

                        <View style={styles.dividerBlock}>
                            <AuthDivider />
                        </View>

                        <SocialAuthButtons onError={setError} />

                        <View style={styles.flexSpacer} />

                        <View style={styles.footer}>
                            <Text style={styles.footerText}>Already have an account?</Text>
                            <Pressable
                                onPress={() => router.replace('/(auth)/login')}
                                hitSlop={8}
                                accessible
                                accessibilityRole="link"
                                accessibilityLabel="Sign in to existing account"
                            >
                                <Text style={styles.footerLink}>Log in</Text>
                            </Pressable>
                        </View>
                    </ScrollView>
                </TouchableWithoutFeedback>
            </KeyboardAvoidingView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: surface.screen,
    },
    flex: {
        flex: 1,
    },
    scroll: {
        flexGrow: 1,
        paddingHorizontal: space.screenH,
    },
    mark: {
        width: 52,
        height: 52,
        borderRadius: radius.control,
        backgroundColor: accent.washStrong,
        borderWidth: 1,
        borderColor: border.accent,
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'center',
        gap: 4,
        paddingBottom: 16,
    },
    markBar: {
        width: 5,
        borderRadius: 2,
    },
    title: {
        ...typeScale.display,
        color: text.bright,
        marginTop: space.markToTitle,
    },
    subtitle: {
        ...typeScale.body,
        color: text.secondary,
        marginTop: space.titleToSubtitle,
    },
    form: {
        marginTop: space.subtitleToControl,
        gap: space.fieldGap,
    },
    consentRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        marginTop: 18,
    },
    checkbox: {
        width: 20,
        height: 20,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: border.hairline,
        backgroundColor: surface.subtle,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 1,
    },
    checkboxChecked: {
        backgroundColor: accent.base,
        borderColor: accent.base,
    },
    consentText: {
        flex: 1,
        ...typeScale.meta,
        color: text.muted,
    },
    link: {
        color: accent.light,
        fontWeight: '600',
    },
    submit: {
        marginTop: space.controlToPrimary,
    },
    dividerBlock: {
        marginVertical: space.dividerBlock,
    },
    flexSpacer: {
        flex: 1,
        minHeight: 24,
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 6,
        paddingTop: 16,
        paddingBottom: 8,
    },
    footerText: {
        fontSize: 14,
        color: text.secondary,
    },
    footerLink: {
        fontSize: 14,
        fontWeight: '600',
        color: accent.light,
    },
});
