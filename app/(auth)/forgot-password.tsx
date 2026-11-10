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

import { useRouter } from 'expo-router';
import { KeyRound, Lock, Mail } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
    AuthButton,
    AuthError,
    AuthField,
    AuthFooter,
    AuthScreen,
    AuthSpacer,
    AuthSubtitle,
    AuthTitle,
} from '../../components/auth/AuthUI';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { TextInput } from '../../components/TextInput';
import { accent, spacing, text as textColor, type as typeScale } from '../../constants/designTokens';
import { friendlySignInError } from '../../lib/authValidation';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { supabase } from '../../lib/supabase';
import { suggestEmailCorrection } from '../../lib/emailSuggestion';
import { isRecoverySessionGone } from '../../lib/recoverySessionError';
import { beginPasswordRecovery, endPasswordRecovery, isPasswordRecoveryInProgress } from '../../lib/recoveryFlow';

// Keep in step with the 'Use at least 6 characters' copy below.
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
    const router = useRouter();
    const [phase, setPhase] = useState<Phase>('email');
    const [email, setEmail] = useState('');
    const [code, setCode] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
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
            setError('Enter your email address.');
            return;
        }
        if (!EMAIL_REGEX.test(trimmed)) {
            setError('Enter a valid email address.');
            return;
        }

        setLoading(true);
        // redirectTo keeps the magic-link fallback ((auth)/reset-password) working
        // for any email client that surfaces the link instead of the code.
        const { error: sendErr } = await supabase.auth.resetPasswordForEmail(trimmed, {
            redirectTo: 'stashai://reset-password',
        });
        setLoading(false);

        if (sendErr) {
            setError(friendlySignInError(sendErr));
            return;
        }
        setEmail(trimmed);
        setCode('');
        setCooldown(RESEND_COOLDOWN_SECONDS);
        setPhase('code');
        // Drop the user straight onto the code field so they can type immediately.
        setTimeout(() => codeRef.current?.focus(), 60);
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
        const { error: sendErr } = await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: 'stashai://reset-password',
        });
        setLoading(false);
        if (sendErr) {
            setError(friendlySignInError(sendErr));
            return;
        }
        setCode('');
        setCooldown(RESEND_COOLDOWN_SECONDS);
    };

    // Step 2 → verify the code, establishing a recovery session.
    const verifyCode = async () => {
        setError('');
        const token = code.trim();
        if (token.length < CODE_MIN_LENGTH) {
            setError('Enter the full code from your email.');
            return;
        }

        // Flag the recovery flow BEFORE verifyOtp: it establishes a real session
        // that fires AuthContext's onAuthStateChange synchronously. The flag tells
        // AuthContext not to adopt it as an app login (which would remount this
        // wizard back to the email step and let "Log in" bypass the password).
        beginPasswordRecovery();
        setLoading(true);
        const { error: verifyErr } = await supabase.auth.verifyOtp({
            email,
            token,
            type: 'recovery',
        });
        setLoading(false);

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
    };

    // Step 3 → set the new password, then sign out so login is fresh.
    const savePassword = async () => {
        setError('');
        if (password.length < MIN_PASSWORD_LENGTH) {
            setError('Use at least 6 characters for your password.');
            return;
        }
        if (password !== confirm) {
            setError('The passwords do not match.');
            return;
        }

        setLoading(true);
        const { error: updateErr } = await supabase.auth.updateUser({ password });
        if (updateErr) {
            setLoading(false);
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
        setLoading(false);
        setPhase('done');
    };

    const subtitle = (() => {
        switch (phase) {
            case 'email':
                return 'Enter your email and we’ll send you a reset code.';
            case 'code':
                // Translate the template, then fill: a filled-in sentence never
                // matches a translation key.
                return fillTokens(translateUiString('Enter the code we sent to {email}'), { '{email}': email });
            case 'password':
                return 'Choose a new password for your account.';
            case 'done':
                return 'Your password has been updated. You can now log in with it.';
        }
    })();

    // Back to the login screen this was opened from (or to login on a cold deep link).
    const backToLogin = () => {
        if (router.canGoBack()) router.back();
        else router.replace('/(auth)/login');
    };

    const renderForm = () => {
        if (phase === 'email') {
            return (
                <>
                    <AuthField
                        ref={emailRef}
                        label="Email"
                        accessibilityLabel="Email address"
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
                        keyboardType="email-address"
                        textContentType="emailAddress"
                        returnKeyType="go"
                        onSubmitEditing={sendCode}
                    />
                    {emailSuggestion ? (
                        <Pressable
                            onPress={() => { setError(''); setEmail(emailSuggestion); }}
                            accessibilityRole="button"
                            accessibilityLabel={`Use suggested email ${emailSuggestion}`}
                        >
                            <Text style={styles.suggestionHint}>
                                Did you mean <Text style={styles.suggestionEmail}>{emailSuggestion}</Text>?
                            </Text>
                        </Pressable>
                    ) : null}
                </>
            );
        }

        if (phase === 'code') {
            return (
                <AuthField
                    ref={codeRef}
                    label="Reset code"
                    icon={KeyRound}
                    placeholder="123456"
                    value={code}
                    onChangeText={(t) => {
                        setCode(t.replace(/[^0-9]/g, '').slice(0, CODE_MAX_LENGTH));
                        setError('');
                    }}
                    keyboardType="number-pad"
                    textContentType="oneTimeCode"
                    autoComplete="one-time-code"
                    maxLength={CODE_MAX_LENGTH}
                    returnKeyType="go"
                    onSubmitEditing={verifyCode}
                    style={styles.codeInput}
                />
            );
        }

        if (phase === 'password') {
            // AuthField's eye toggle also swaps to the 'visible-password' keyboard,
            // the escape hatch from iOS Strong-Password AutoFill hijacking a bare
            // secure + newPassword field.
            return (
                <>
                    <AuthField
                        label="New password"
                        icon={Lock}
                        secure
                        placeholder="At least 6 characters"
                        value={password}
                        onChangeText={(next) => {
                            setPassword(next);
                            setError('');
                        }}
                        autoCapitalize="none"
                        autoCorrect={false}
                        spellCheck={false}
                        autoComplete="new-password"
                        textContentType="newPassword"
                        returnKeyType="next"
                        submitBehavior="submit"
                        onSubmitEditing={() => confirmRef.current?.focus()}
                    />
                    <AuthField
                        ref={confirmRef}
                        label="Confirm new password"
                        icon={Lock}
                        secure
                        placeholder="Type it again"
                        value={confirm}
                        onChangeText={(next) => {
                            setConfirm(next);
                            setError('');
                        }}
                        autoCapitalize="none"
                        autoCorrect={false}
                        spellCheck={false}
                        autoComplete="new-password"
                        textContentType="newPassword"
                        returnKeyType="go"
                        onSubmitEditing={savePassword}
                    />
                </>
            );
        }
        return null;
    };

    // `ready` greys the button (like Log in) until the step's input is complete; a
    // tap still runs the handler, which says what is missing.
    const action = (() => {
        switch (phase) {
            case 'email':
                return { title: 'Send reset code', onPress: sendCode, ready: EMAIL_REGEX.test(email.trim()) };
            case 'code':
                return { title: 'Verify code', onPress: verifyCode, ready: code.trim().length >= CODE_MIN_LENGTH };
            case 'password':
                return { title: 'Update password', onPress: savePassword, ready: password.length > 0 && confirm.length > 0 };
            case 'done':
                return { title: 'Log in', onPress: backToLogin, ready: true };
        }
    })();

    return (
        <AuthScreen>
            <View style={styles.header}>
                <AuthTitle>Reset password</AuthTitle>
                <AuthSubtitle>{subtitle}</AuthSubtitle>
            </View>

            {phase !== 'done' ? <View style={styles.form}>{renderForm()}</View> : null}

            {error ? (
                <View style={styles.errorSlot}>
                    <AuthError message={error} />
                </View>
            ) : null}

            <AuthButton
                ph-label={`auth.reset-${phase}`}
                title={action.title}
                onPress={action.onPress}
                loading={loading}
                muted={!action.ready}
                style={error ? styles.actionAfterError : styles.action}
            />

            {phase === 'code' ? (
                <View style={styles.secondaryLinks}>
                    <Pressable
                        onPress={resendCode}
                        disabled={cooldown > 0 || loading}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel="Resend reset code"
                    >
                        {cooldown > 0 ? (
                            <Text style={[styles.secondaryLink, styles.secondaryLinkMuted]} translate={false}>
                                {fillTokens(translateUiString('Resend code in {seconds}s'), { '{seconds}': String(cooldown) })}
                            </Text>
                        ) : (
                            <Text style={styles.secondaryLink}>Didn’t get it? Resend code</Text>
                        )}
                    </Pressable>
                    <Pressable
                        onPress={goToEmailStep}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel="Wrong email? Change it"
                    >
                        <Text style={styles.secondaryLink}>Wrong email? Change it</Text>
                    </Pressable>
                </View>
            ) : null}

            <AuthSpacer />

            {phase !== 'done' ? (
                <AuthFooter prompt="Remember your password?" action="Log in" onPress={backToLogin} />
            ) : null}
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
    codeInput: {
        fontSize: 20,
        letterSpacing: 4,
        fontWeight: '600',
    },
    suggestionHint: {
        ...typeScale.label,
        color: textColor.secondary,
    },
    suggestionEmail: {
        color: accent.light,
        fontWeight: '600',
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
    secondaryLinks: {
        marginTop: spacing.field,
        gap: 16,
        alignItems: 'center',
    },
    secondaryLink: {
        ...typeScale.label,
        color: accent.light,
        textAlign: 'center',
        paddingVertical: 4,
    },
    secondaryLinkMuted: {
        color: textColor.muted,
    },
});
