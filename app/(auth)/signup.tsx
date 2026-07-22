import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Image, Keyboard, KeyboardAvoidingView, Linking, Platform, StyleSheet, TouchableWithoutFeedback, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { Check } from 'lucide-react-native';
import { LEGAL_URLS } from '../../constants/Legal';
import { SocialAuthButtons } from '../../components/SocialAuthButtons';
import { useAuth } from '../../context/AuthContext';
import { markSignUpOnce } from '../../lib/analytics';
import { authStyles } from '../../styles/authStyles';
import { translateUiString } from '../../lib/i18n/translationStore';
import { SIGNUP_GATE_PROGRESS_PCT } from '../../lib/onboardingSteps';

export default function SignupScreen() {
    const { from } = useLocalSearchParams<{ from?: string }>();
    const fromOnboarding = from === 'onboarding';
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [hidePassword, setHidePassword] = useState(true);
    const [hideConfirmPassword, setHideConfirmPassword] = useState(true);
    const [agreedToTerms, setAgreedToTerms] = useState(false);
    const { signUp } = useAuth();
    const router = useRouter();
    const passwordRef = useRef<TextInput>(null);
    const confirmPasswordRef = useRef<TextInput>(null);

    const onEmailChange = useCallback((text: string) => setEmail(text), []);
    const onPasswordChange = useCallback((text: string) => setPassword(text), []);
    const onConfirmChange = useCallback((text: string) => setConfirmPassword(text), []);

    const handleSignup = async () => {
        setError(''); // Clear previous errors
        if (!email || !password || !confirmPassword) {
            setError('Please fill in all fields');
            return;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            setError('Please enter a valid email address');
            return;
        }

        if (password.length < 8) {
            setError('Password must be at least 8 characters long.');
            return;
        }

        if (!/[A-Z]/.test(password)) {
            setError('Password must contain at least one uppercase letter.');
            return;
        }

        if (!/[0-9]/.test(password)) {
            setError('Password must contain at least one number.');
            return;
        }

        if (!/[^A-Za-z0-9]/.test(password)) {
            setError('Password must contain at least one special character.');
            return;
        }

        if (password !== confirmPassword) {
            setError('Passwords do not match');
            return;
        }

        if (!agreedToTerms) {
            setError('You must agree to the Terms of Service and Privacy Policy to continue.');
            return;
        }

        setLoading(true);
        const { error: signUpError } = await signUp(email, password);
        setLoading(false);

        if (signUpError) {
            setError(signUpError.message);
        } else {
            // Fire-and-forget; the once-per-install guard dedupes against the
            // central OAuth path. Email tracks here (at submit) because email
            // verification delays the first sign-in past the new-user window.
            void markSignUpOnce('email');
            // Redirect to email verification screen
            router.replace({ pathname: '/(auth)/verify-email', params: { email } });
        }
    };

    return (
        <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={authStyles.container}
        >
            <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
                <View style={authStyles.inner}>
                    {/* U5 — onboarding progress carries over onto signup. Static at
                        the signup_gate step's own percentage (exported from
                        OnboardingFlow so it can never drift from the real step math). */}
                    {fromOnboarding && (
                        <View style={styles.progressStrip}>
                            <View style={styles.progressStripBg}>
                                <View style={[styles.progressStripFill, { width: `${SIGNUP_GATE_PROGRESS_PCT}%` }]} />
                            </View>
                            <Text style={styles.progressStripCaption}>
                                {translateUiString("You're {pct}% of the way there").replace('{pct}', String(SIGNUP_GATE_PROGRESS_PCT))}
                            </Text>
                        </View>
                    )}
                    {/* Logo */}
                    <View style={authStyles.logoContainer}>
                        <Image
                            source={require('../../assets/images/logo-mark.png')}
                            style={authStyles.logo}
                        />
                        <Text style={styles.title}>Create Account</Text>
                        <Text style={authStyles.subtitle}>Join Stash AI today</Text>
                    </View>

                    {/* Social Sign-In */}
                    <SocialAuthButtons onError={setError} />

                    {/* Form */}
                    <View style={authStyles.form}>
                        <TextInput
                            style={authStyles.input}
                            placeholder="Email"
                            placeholderTextColor="#666666"
                            value={email}
                            onChangeText={onEmailChange}
                            autoCapitalize="none"
                            keyboardType="email-address"
                            autoCorrect={false}
                            returnKeyType="next"
                            submitBehavior="submit"
                            onSubmitEditing={() => passwordRef.current?.focus()}
                            accessible={true}
                            accessibilityLabel="Email address"
                        />
                        <View style={authStyles.inputRow}>
                            <TextInput
                                ref={passwordRef}
                                style={authStyles.inputField}
                                placeholder="Password"
                                placeholderTextColor="#666666"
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
                                returnKeyType="next"
                                submitBehavior="submit"
                                onSubmitEditing={() => confirmPasswordRef.current?.focus()}
                                accessible={true}
                                accessibilityLabel="Password"
                            />
                            <Pressable
                                style={authStyles.inputToggle}
                                onPress={() => setHidePassword((prev) => !prev)}
                                accessible={true}
                                accessibilityRole="button"
                                accessibilityLabel={hidePassword ? 'Show password' : 'Hide password'}
                            >
                                <Text style={authStyles.inputToggleText}>
                                    {hidePassword ? 'Show' : 'Hide'}
                                </Text>
                            </Pressable>
                        </View>
                        <View style={authStyles.inputRow}>
                            <TextInput
                                ref={confirmPasswordRef}
                                style={authStyles.inputField}
                                placeholder="Confirm Password"
                                placeholderTextColor="#666666"
                                value={confirmPassword}
                                onChangeText={onConfirmChange}
                                secureTextEntry={hideConfirmPassword}
                                autoCorrect={false}
                                autoCapitalize="none"
                                spellCheck={false}
                                autoComplete="new-password"
                                textContentType="newPassword"
                                keyboardType={hideConfirmPassword ? 'default' : 'visible-password'}
                                returnKeyType="go"
                                onSubmitEditing={handleSignup}
                                accessible={true}
                                accessibilityLabel="Confirm password"
                            />
                            <Pressable
                                style={authStyles.inputToggle}
                                onPress={() => setHideConfirmPassword((prev) => !prev)}
                                accessible={true}
                                accessibilityRole="button"
                                accessibilityLabel={hideConfirmPassword ? 'Show confirm password' : 'Hide confirm password'}
                            >
                                <Text style={authStyles.inputToggleText}>
                                    {hideConfirmPassword ? 'Show' : 'Hide'}
                                </Text>
                            </Pressable>
                        </View>

                        {/* Terms & Privacy Consent */}
                        <Pressable
                            style={styles.consentRow}
                            onPress={() => setAgreedToTerms((v) => !v)}
                            accessible={true}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: agreedToTerms }}
                            accessibilityLabel="Agree to Terms of Service and Privacy Policy"
                        >
                            <View style={[styles.checkbox, agreedToTerms && styles.checkboxChecked]}>
                                {agreedToTerms ? <Check size={14} color="#000" strokeWidth={3} /> : null}
                            </View>
                            <Text style={styles.consentText}>
                                I agree to the{' '}
                                <Text
                                    style={styles.consentLink}
                                    onPress={() => Linking.openURL(LEGAL_URLS.terms)}
                                >
                                    Terms of Service
                                </Text>
                                {' '}and{' '}
                                <Text
                                    style={styles.consentLink}
                                    onPress={() => Linking.openURL(LEGAL_URLS.privacy)}
                                >
                                    Privacy Policy
                                </Text>
                                .
                            </Text>
                        </Pressable>

                        {error ? (
                            <View style={authStyles.errorContainer}>
                                <Text style={authStyles.errorText}>{error}</Text>
                            </View>
                        ) : null}

                        <Pressable
                            style={[authStyles.button, (loading || !agreedToTerms) && authStyles.buttonDisabled]}
                            onPress={handleSignup}
                            disabled={loading || !agreedToTerms}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel="Sign up"
                        >
                            {loading ? (
                                <ActivityIndicator color="#000000" />
                            ) : (
                                <Text style={authStyles.buttonText}>Create Account</Text>
                            )}
                        </Pressable>
                    </View>

                    {/* Footer */}
                    <View style={authStyles.footer}>
                        <Text style={authStyles.footerText}>Already have an account? </Text>
                        <Link href="/(auth)/login" asChild>
                            <Pressable
                                accessible={true}
                                accessibilityRole="link"
                                accessibilityLabel="Sign in to existing account"
                            >
                                <Text style={authStyles.link}>Sign In</Text>
                            </Pressable>
                        </Link>
                    </View>
                </View>
            </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    progressStrip: {
        width: '100%',
        marginBottom: 20,
        gap: 8,
    },
    progressStripBg: {
        height: 6,
        backgroundColor: '#1F2937',
        borderRadius: 3,
        overflow: 'hidden',
        width: '100%',
    },
    progressStripFill: {
        height: '100%',
        backgroundColor: '#10B981',
        borderRadius: 3,
    },
    progressStripCaption: {
        fontSize: 12,
        color: '#9CA3AF',
        textAlign: 'center',
    },
    title: {
        fontSize: 28,
        fontWeight: 'bold',
        color: '#FFFFFF',
    },
    consentRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        marginTop: 4,
        marginBottom: 8,
        paddingHorizontal: 4,
    },
    checkbox: {
        width: 20,
        height: 20,
        borderRadius: 4,
        borderWidth: 1.5,
        borderColor: '#666666',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 2,
    },
    checkboxChecked: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    consentText: {
        flex: 1,
        fontSize: 13,
        color: '#AAAAAA',
        lineHeight: 18,
    },
    consentLink: {
        color: '#10B981',
        textDecorationLine: 'underline',
    },
});
