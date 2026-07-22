// app/(auth)/forgot-password.tsx
//
// Password reset via a 6-digit email CODE (not a tappable deep link). The old
// flow relied on supabase.auth.resetPasswordForEmail's magic link opening
// `stashai://reset-password` — which silently dies whenever the redirect URL
// isn't allow-listed, the email client pre-fetches (and consumes) the one-time
// token, or universal-link routing is flaky. Typing a code sidesteps that whole
// class of failure.
//
// Steps:
//   1. 'email'    — user enters their email; we send the recovery code.
//   2. 'code'     — user types the 6-digit code; verifyOtp({type:'recovery'})
//                   establishes a short-lived recovery session.
//   3. 'password' — user sets a new password (updateUser); we sign out so they
//                   log in fresh.
//   4. 'done'     — success; back to login.
//
// IMPORTANT: the recovery email TEMPLATE must surface the code. Supabase's
// default recovery template only renders the magic link ({{ .ConfirmationURL }}).
// Add `{{ .Token }}` to the "Reset Password" template (Dashboard → Auth → Email
// Templates) or no code is shown. The link path still works as a fallback via
// (auth)/reset-password.
//
// verifyOtp logs the user in with a recovery session, which would normally trip
// useProtectedRoute's "user in (auth) group → /(tabs)" redirect. AuthContext
// exempts this route (alongside reset-password) so the wizard isn't bounced.

import { Link } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Keyboard, KeyboardAvoidingView, Platform, StyleSheet, TouchableWithoutFeedback, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { supabase } from '../../lib/supabase';
import { suggestEmailCorrection } from '../../lib/emailSuggestion';
import { isRecoverySessionGone } from '../../lib/recoverySessionError';
import { beginPasswordRecovery, endPasswordRecovery, isPasswordRecoveryInProgress } from '../../lib/recoveryFlow';

const MIN_PASSWORD_LENGTH = 6;
// Supabase Auth issues email OTPs of configurable length within a 6–10 digit
// range (GoTrue clamps anything outside that). We accept the whole range so the
// code field works regardless of the project's "Email OTP Length" setting —
// e.g. a project set to 8 emails an 8-digit code, and this still fits it.
const CODE_MIN_LENGTH = 6;
const CODE_MAX_LENGTH = 10;
const RESEND_COOLDOWN_SECONDS = 60;

type Phase = 'email' | 'code' | 'password' | 'done';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordScreen() {
    const [phase, setPhase] = useState<Phase>('email');
    const [email, setEmail] = useState('');
    const [code, setCode] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [hidePassword, setHidePassword] = useState(true);
    const [hideConfirm, setHideConfirm] = useState(true);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [cooldown, setCooldown] = useState(0);

    const emailRef = useRef<TextInput>(null);
    const codeRef = useRef<TextInput>(null);
    const confirmRef = useRef<TextInput>(null);

    // On-device typo catch for the email field — suggests a correction for a
    // mistyped popular domain (gmial.com → gmail.com) with no server round-trip
    // and no account-existence leak. Advisory only; never blocks sending.
    const emailSuggestion = useMemo(() => suggestEmailCorrection(email), [email]);

    // Tick the resend cooldown down to zero.
    useEffect(() => {
        if (cooldown <= 0) return;
        const id = setInterval(() => {
            setCooldown((c) => (c <= 1 ? 0 : c - 1));
        }, 1000);
        return () => clearInterval(id);
    }, [cooldown]);

    // Abandon-safety: if the user verifies the code (which establishes a recovery
    // session) but leaves before setting a new password, drop the dangling
    // session on unmount so it can't be used to walk into the app. A completed or
    // failed flow has already ended the guard, so this is a no-op in those cases.
    useEffect(() => {
        return () => {
            if (isPasswordRecoveryInProgress()) {
                endPasswordRecovery();
                supabase.auth.signOut().catch(() => {});
            }
        };
    }, []);

    // Step 1 → send the recovery code to the entered email.
    const sendCode = async () => {
        setError('');
        const trimmed = email.trim();
        if (!trimmed) {
            setError('Please enter your email address');
            return;
        }
        if (!EMAIL_REGEX.test(trimmed)) {
            setError('Please enter a valid email address');
            return;
        }

        setLoading(true);
        try {
            // redirectTo keeps the magic-link fallback ((auth)/reset-password) working
            // for any email client that surfaces the link instead of the code.
            const { error: sendErr } = await supabase.auth.resetPasswordForEmail(trimmed, {
                redirectTo: 'stashai://reset-password',
            });
            if (sendErr) {
                setError(sendErr.message);
                return;
            }
            setEmail(trimmed);
            setCode('');
            setCooldown(RESEND_COOLDOWN_SECONDS);
            setPhase('code');
            // Drop the user straight onto the code field so they can type immediately.
            setTimeout(() => codeRef.current?.focus(), 60);
        } catch (err) {
            console.error('[forgot-password] sendCode failed:', err);
            setError('Something went wrong. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    // Back to step 1 to fix a mistyped address. We refocus the email field on the
    // next tick (after it re-mounts) so the user can edit it right away — without
    // this, returning to the email step left the field unfocused and the old
    // address sitting there, which read as "it won't let me change it".
    const goToEmailStep = () => {
        setError('');
        setCode('');
        setPassword('');
        setConfirm('');
        setPhase('email');
        setTimeout(() => emailRef.current?.focus(), 60);
    };

    // Resend a fresh code (invalidates the previous one). Rate-limited locally to
    // match Supabase's per-email email-send window.
    const resendCode = async () => {
        if (cooldown > 0 || loading) return;
        setError('');
        setLoading(true);
        try {
            const { error: sendErr } = await supabase.auth.resetPasswordForEmail(email, {
                redirectTo: 'stashai://reset-password',
            });
            if (sendErr) {
                setError(sendErr.message);
                return;
            }
            setCode('');
            setCooldown(RESEND_COOLDOWN_SECONDS);
        } catch (err) {
            console.error('[forgot-password] resendCode failed:', err);
            setError('Something went wrong. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    // Step 2 → verify the code, establishing a recovery session.
    const verifyCode = async () => {
        setError('');
        const token = code.trim();
        if (token.length < CODE_MIN_LENGTH) {
            setError('Enter the full code from your email');
            return;
        }

        // Flag the recovery flow BEFORE verifyOtp: it establishes a real session
        // that fires AuthContext's onAuthStateChange synchronously. The flag tells
        // AuthContext not to adopt it as an app login (which would remount this
        // wizard back to the email step and let "Sign In" bypass the password).
        beginPasswordRecovery();
        setLoading(true);
        try {
            const { error: verifyErr } = await supabase.auth.verifyOtp({
                email,
                token,
                type: 'recovery',
            });
            if (verifyErr) {
                // No session was established — drop the guard so a later real login
                // isn't suppressed.
                endPasswordRecovery();
                // Supabase returns "Token has expired or is invalid" for both cases.
                setError('That code is invalid or has expired. Request a new one.');
                return;
            }
            setError('');
            setPhase('password');
        } catch (err) {
            // Thrown (non-AuthError) failure — same recovery-guard cleanup as the
            // error branch, or the next real login would be suppressed.
            endPasswordRecovery();
            console.error('[forgot-password] verifyCode failed:', err);
            setError('Something went wrong. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    // Step 3 → set the new password, then sign out so login is fresh.
    const savePassword = async () => {
        setError('');
        if (password.length < MIN_PASSWORD_LENGTH) {
            setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
            return;
        }
        if (password !== confirm) {
            setError('Passwords do not match');
            return;
        }

        setLoading(true);
        try {
            const { error: updateErr } = await supabase.auth.updateUser({ password });
            if (updateErr) {
                // If the recovery session lapsed while the user was choosing a
                // password, updateUser fails with a session/JWT error. Send them
                // back to request a fresh code instead of stranding them with a raw
                // error on a step they can no longer complete. Validation errors
                // (weak password, etc.) keep them here with the message.
                if (isRecoverySessionGone(updateErr)) {
                    // The recovery session is gone — end the guard (nothing to adopt
                    // anyway) and send them back to request a fresh code.
                    endPasswordRecovery();
                    setCode('');
                    setPassword('');
                    setConfirm('');
                    setError('Your reset code expired. Please request a new one.');
                    setPhase('email');
                    setTimeout(() => emailRef.current?.focus(), 60);
                    return;
                }
                setError(updateErr.message);
                return;
            }
            // Password is set. Drop the recovery session FIRST, keeping the guard set
            // across signOut so a concurrent TOKEN_REFRESHED can't be adopted as a
            // login mid-teardown (SIGNED_OUT carries a null user, so it's processed
            // normally regardless of the flag). Then release the guard. The user logs
            // in fresh with the new password instead of landing in the app
            // half-authenticated.
            await supabase.auth.signOut().catch(() => {});
            endPasswordRecovery();
            setPhase('done');
        } catch (err) {
            console.error('[forgot-password] savePassword failed:', err);
            setError('Something went wrong. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const subtitle = (() => {
        switch (phase) {
            case 'email':
                return 'Enter your email and we\'ll send you a reset code';
            case 'code':
                return `Enter the code we sent to ${email}`;
            case 'password':
                return 'Choose a new password for your account';
            case 'done':
                return ' ';
        }
    })();

    const renderBody = () => {
        if (phase === 'email') {
            return (
                <View style={styles.form}>
                    <TextInput
                        ref={emailRef}
                        style={styles.input}
                        placeholder="Email"
                        placeholderTextColor="#666666"
                        value={email}
                        onChangeText={setEmail}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="email-address"
                        textContentType="emailAddress"
                        returnKeyType="go"
                        onSubmitEditing={sendCode}
                        accessible={true}
                        accessibilityLabel="Email address"
                    />

                    {error ? (
                        <View style={styles.errorContainer}>
                            <Text style={styles.errorText}>{error}</Text>
                        </View>
                    ) : null}

                    {emailSuggestion ? (
                        <Pressable
                            onPress={() => { setError(''); setEmail(emailSuggestion); }}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={`Use suggested email ${emailSuggestion}`}
                        >
                            <Text style={styles.suggestionHint}>
                                Did you mean <Text style={styles.suggestionEmail}>{emailSuggestion}</Text>?
                            </Text>
                        </Pressable>
                    ) : null}

                    <Pressable
                        style={[styles.button, loading && styles.buttonDisabled]}
                        onPress={sendCode}
                        disabled={loading}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Send reset code"
                    >
                        {loading ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={styles.buttonText}>Send Reset Code</Text>
                        )}
                    </Pressable>
                </View>
            );
        }

        if (phase === 'code') {
            return (
                <View style={styles.form}>
                    <TextInput
                        ref={codeRef}
                        style={[styles.input, styles.codeInput]}
                        placeholder="Enter code"
                        placeholderTextColor="#444444"
                        value={code}
                        onChangeText={(t) => setCode(t.replace(/[^0-9]/g, '').slice(0, CODE_MAX_LENGTH))}
                        keyboardType="number-pad"
                        textContentType="oneTimeCode"
                        autoComplete="one-time-code"
                        maxLength={CODE_MAX_LENGTH}
                        returnKeyType="go"
                        onSubmitEditing={verifyCode}
                        accessible={true}
                        accessibilityLabel="Reset code"
                    />

                    {error ? (
                        <View style={styles.errorContainer}>
                            <Text style={styles.errorText}>{error}</Text>
                        </View>
                    ) : null}

                    <Pressable
                        style={[styles.button, loading && styles.buttonDisabled]}
                        onPress={verifyCode}
                        disabled={loading}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Verify reset code"
                    >
                        {loading ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={styles.buttonText}>Verify Code</Text>
                        )}
                    </Pressable>

                    <Pressable
                        onPress={resendCode}
                        disabled={cooldown > 0 || loading}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Resend reset code"
                    >
                        <Text style={[styles.inlineLink, (cooldown > 0 || loading) && styles.inlineLinkMuted]}>
                            {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Didn\'t get it? Resend code'}
                        </Text>
                    </Pressable>

                    <Pressable
                        onPress={goToEmailStep}
                        hitSlop={8}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Wrong email? Change it"
                    >
                        <Text style={styles.inlineLink}>Wrong email? Change it</Text>
                    </Pressable>
                </View>
            );
        }

        if (phase === 'password') {
            return (
                <View style={styles.form}>
                    {/* New-password fields mirror the signup screen exactly: a Show/Hide
                        toggle that flips secureTextEntry AND swaps to the
                        'visible-password' keyboard. Without that escape hatch, iOS
                        Strong-Password AutoFill hijacks a bare secureTextEntry +
                        textContentType="newPassword" field and the user can't type
                        into it — which is what was happening here. */}
                    <View style={styles.inputRow}>
                        <TextInput
                            style={styles.inputField}
                            placeholder="New password"
                            placeholderTextColor="#666666"
                            value={password}
                            onChangeText={setPassword}
                            secureTextEntry={hidePassword}
                            autoCapitalize="none"
                            autoCorrect={false}
                            spellCheck={false}
                            autoComplete="new-password"
                            textContentType="newPassword"
                            keyboardType={hidePassword ? 'default' : 'visible-password'}
                            returnKeyType="next"
                            submitBehavior="submit"
                            onSubmitEditing={() => confirmRef.current?.focus()}
                            accessible={true}
                            accessibilityLabel="New password"
                        />
                        <Pressable
                            style={styles.inputToggle}
                            onPress={() => setHidePassword((p) => !p)}
                            hitSlop={8}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={hidePassword ? 'Show password' : 'Hide password'}
                        >
                            <Text style={styles.inputToggleText}>{hidePassword ? 'Show' : 'Hide'}</Text>
                        </Pressable>
                    </View>
                    <View style={styles.inputRow}>
                        <TextInput
                            ref={confirmRef}
                            style={styles.inputField}
                            placeholder="Confirm new password"
                            placeholderTextColor="#666666"
                            value={confirm}
                            onChangeText={setConfirm}
                            secureTextEntry={hideConfirm}
                            autoCapitalize="none"
                            autoCorrect={false}
                            spellCheck={false}
                            autoComplete="new-password"
                            textContentType="newPassword"
                            keyboardType={hideConfirm ? 'default' : 'visible-password'}
                            returnKeyType="go"
                            onSubmitEditing={savePassword}
                            accessible={true}
                            accessibilityLabel="Confirm new password"
                        />
                        <Pressable
                            style={styles.inputToggle}
                            onPress={() => setHideConfirm((p) => !p)}
                            hitSlop={8}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={hideConfirm ? 'Show confirm password' : 'Hide confirm password'}
                        >
                            <Text style={styles.inputToggleText}>{hideConfirm ? 'Show' : 'Hide'}</Text>
                        </Pressable>
                    </View>

                    {error ? (
                        <View style={styles.errorContainer}>
                            <Text style={styles.errorText}>{error}</Text>
                        </View>
                    ) : null}

                    <Pressable
                        style={[styles.button, loading && styles.buttonDisabled]}
                        onPress={savePassword}
                        disabled={loading}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Update password"
                    >
                        {loading ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={styles.buttonText}>Update Password</Text>
                        )}
                    </Pressable>
                </View>
            );
        }

        // phase === 'done'
        return (
            <View style={styles.successContainer}>
                <Text style={styles.successEmoji}>✅</Text>
                <Text style={styles.successText}>
                    Your password has been updated.{'\n'}You can now sign in with it.
                </Text>
                <Link href="/(auth)/login" asChild>
                    <Pressable
                        style={styles.button}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Back to sign in"
                    >
                        <Text style={styles.buttonText}>Sign In</Text>
                    </Pressable>
                </Link>
            </View>
        );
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
                        <Text style={styles.subtitle}>{subtitle}</Text>
                    </View>

                    {renderBody()}

                    {/* Footer */}
                    {phase !== 'done' ? (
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
                    ) : null}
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
    codeInput: {
        textAlign: 'center',
        fontSize: 26,
        letterSpacing: 4,
        fontWeight: '600',
    },
    button: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 8,
        alignSelf: 'stretch',
    },
    buttonDisabled: {
        opacity: 0.7,
    },
    buttonText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '600',
    },
    inlineLink: {
        color: '#10B981',
        fontSize: 14,
        fontWeight: '600',
        textAlign: 'center',
    },
    inlineLinkMuted: {
        color: '#666666',
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1F2937',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
        paddingLeft: 16,
        paddingRight: 10,
    },
    inputField: {
        flex: 1,
        paddingVertical: 16,
        fontSize: 16,
        color: '#FFFFFF',
    },
    inputToggle: {
        minWidth: 48,
        paddingVertical: 8,
        paddingHorizontal: 6,
        alignItems: 'center',
    },
    inputToggleText: {
        color: '#10B981',
        fontSize: 14,
        fontWeight: '600',
    },
    suggestionHint: {
        color: '#9CA3AF',
        fontSize: 14,
        textAlign: 'center',
        marginTop: -4,
    },
    suggestionEmail: {
        color: '#10B981',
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
