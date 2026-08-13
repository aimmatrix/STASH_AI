// components/ChangePasswordSheet.tsx
//
// Half-sheet for changing the signed-in user's password from the Personal
// details screen. Mirrors ChangeNicknameSheet visually (dark bg, emerald
// accents, pageSheet presentation, KeyboardAvoidingView wrapper).
//
// Security shape: the user must type their CURRENT password first — we verify
// it via signInWithPassword before calling auth.updateUser({ password }).
// Supabase would accept updateUser with just a live session, but an unlocked
// phone must not be enough to silently take over the account.
//
// signInWithPassword RETHROWS anything that isn't an AuthError (network,
// storage), so the whole flow lives in try/finally — without it a throw would
// leave `submitting` true and permanently wedge the Update button.
//
// OAuth-only accounts (Google/Apple — most signups) have no password identity,
// so the reauth above can never succeed for them. They instead get a
// "set a password" flow that keeps the same security bar: we email a recovery
// code (resetPasswordForEmail), verify it (verifyOtp type 'recovery'), and only
// then call updateUser({ password }) on the recovery-verified session. A bare
// updateUser would let anyone holding an unlocked phone mint themselves a
// password they know; the emailed code makes inbox access the credential,
// matching the forgot-password flow. verifyOtp is wrapped in begin/end-
// PasswordRecovery so AuthContext does not churn on the recovery session it
// establishes (see lib/recoveryFlow.ts) — unlike the signed-out reset flow we
// do NOT sign out afterwards: it is the same user, already signed in.
//
// Note: GoTrue may or may not add an 'email' identity after the password is
// set. If it does, the next open shows the normal change form; if not, this
// code flow simply doubles as the change-password path — both are correct.

import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { useAuth } from '../context/AuthContext';
import { notifyPasswordChanged } from '../lib/accountEmails';
import { beginPasswordRecovery, endPasswordRecovery } from '../lib/recoveryFlow';
import { supabase } from '../lib/supabase';

interface Props {
    visible: boolean;
    onClose: () => void;
    /** False for OAuth-only accounts (Google/Apple) — they have no password to
     *  re-verify, so the sheet offers the emailed-code "set a password" flow
     *  instead of a form whose reauth step can never succeed. */
    hasPasswordIdentity: boolean;
}

// Matches signup (app/(auth)/signup.tsx) — the strictest rule in the app.
const MIN_PASSWORD_LENGTH = 8;
// Matches (auth)/forgot-password.tsx — same recovery codes.
const CODE_MIN_LENGTH = 6;
const CODE_MAX_LENGTH = 10;
const RESEND_COOLDOWN_SECONDS = 60;

/** True for the auth rate limiter (per-hour email sends, repeated attempts).
 *  Same shape as ChangeEmailSheet. */
function isRateLimited(code: string, msg: string, status?: number): boolean {
    return status === 429
        || code === 'over_email_send_rate_limit'
        || code === 'over_request_rate_limit'
        || /rate limit|too many requests/i.test(msg);
}

function PasswordEye({ revealed, onToggle }: { revealed: boolean; onToggle: () => void }) {
    return (
        <Pressable
            onPress={onToggle}
            hitSlop={8}
            style={styles.eyeBtn}
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Hide password' : 'Show password'}
        >
            {revealed ? (
                <EyeOff size={18} color="#9CA3AF" />
            ) : (
                <Eye size={18} color="#9CA3AF" />
            )}
        </Pressable>
    );
}

export function ChangePasswordSheet({ visible, onClose, hasPasswordIdentity }: Props) {
    const { user } = useAuth();

    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showCurrent, setShowCurrent] = useState(false);
    const [showNew, setShowNew] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    // Synchronous twin of `submitting`: onSubmitEditing and a button tap in the
    // same tick both read the stale state, double-firing the whole flow. Same
    // pattern as ChangeEmailSheet.
    const submittingRef = useRef(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [done, setDone] = useState(false);

    // OAuth-only "set a password" flow: explain → emailed code + new password.
    const [oauthPhase, setOauthPhase] = useState<'explain' | 'code'>('explain');
    const [code, setCode] = useState('');
    const [cooldown, setCooldown] = useState(0);

    // Reset all transient state whenever the sheet re-opens — never leave a
    // typed password sitting in state after the sheet closes.
    React.useEffect(() => {
        if (visible) {
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            setShowCurrent(false);
            setShowNew(false);
            setShowConfirm(false);
            setErrorMsg(null);
            setDone(false);
            setOauthPhase('explain');
            setCode('');
            setCooldown(0);
        }
    }, [visible]);

    // Tick the resend cooldown down to zero.
    React.useEffect(() => {
        if (cooldown <= 0) return;
        const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
        return () => clearTimeout(timer);
    }, [cooldown]);

    const handleSave = useCallback(async () => {
        if (submitting || submittingRef.current) return;
        setErrorMsg(null);

        if (!user?.email) {
            setErrorMsg('You need to be signed in with an email account.');
            return;
        }
        if (!currentPassword) {
            setErrorMsg('Enter your current password.');
            return;
        }
        if (newPassword.length < MIN_PASSWORD_LENGTH) {
            setErrorMsg('New password must be at least 8 characters.');
            return;
        }
        if (newPassword !== confirmPassword) {
            setErrorMsg('New passwords don\'t match.');
            return;
        }
        if (newPassword === currentPassword) {
            setErrorMsg('New password must be different from your current one.');
            return;
        }

        submittingRef.current = true;
        setSubmitting(true);
        try {
            // 1. Prove the user knows the current password. This also refreshes
            //    the session, so updateUser below runs on fresh credentials.
            const { error: reauthError } = await supabase.auth.signInWithPassword({
                email: user.email,
                password: currentPassword,
            });
            if (reauthError) {
                // Only claim "wrong password" when that is actually what failed.
                // Network/rate-limit/server errors were being reported as a bad
                // password, sending users to reset a password that was correct.
                const code = (reauthError as { code?: string }).code ?? '';
                const msg = reauthError.message ?? '';
                const badCredentials = code === 'invalid_credentials'
                    || /invalid login credentials/i.test(msg);
                setErrorMsg(badCredentials
                    ? 'Current password is incorrect.'
                    : 'Could not update password. Please try again.');
                return;
            }

            // 2. Set the new password.
            const { error: updateError } = await supabase.auth.updateUser({
                password: newPassword,
            });
            if (updateError) {
                setErrorMsg(updateError.message || 'Could not update password. Please try again.');
                return;
            }

            // 3. Security notice, fire-and-forget so it never delays the success
            //    UI. Safe to leave in flight across the signOut below: scope
            //    'others' leaves THIS session's JWT valid, which is what the
            //    edge-function invoke authenticates with.
            void notifyPasswordChanged();

            // 4. A password change should revoke every OTHER device's session —
            //    the usual reason to change one is that someone else may have it.
            //    Best-effort: the password IS changed by this point, so a failure
            //    here must not be reported as a failed change.
            try {
                await supabase.auth.signOut({ scope: 'others' });
            } catch {
                // ignore — other sessions expire on their own refresh cycle
            }

            setDone(true);
        } catch (e) {
            setErrorMsg(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
        } finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
    }, [confirmPassword, currentPassword, newPassword, submitting, user?.email]);

    // OAuth path, step 1: email a recovery code to the account's address.
    const handleSendCode = useCallback(async () => {
        if (submitting || submittingRef.current || cooldown > 0) return;
        setErrorMsg(null);

        if (!user?.email) {
            setErrorMsg('You need to be signed in with an email account.');
            return;
        }

        submittingRef.current = true;
        setSubmitting(true);
        try {
            // Same call and deep link as (auth)/forgot-password — one email
            // template, one redirect target.
            const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
                redirectTo: 'stashai://reset-password',
            });
            if (error) {
                const errCode = (error as { code?: string }).code ?? '';
                const msg = error.message ?? '';
                setErrorMsg(isRateLimited(errCode, msg, error.status)
                    ? 'Too many attempts — try again in a bit.'
                    : 'Could not send the code. Please try again.');
                return;
            }
            setOauthPhase('code');
            setCooldown(RESEND_COOLDOWN_SECONDS);
        } catch (e) {
            setErrorMsg(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
        } finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
    }, [cooldown, submitting, user?.email]);

    // OAuth path, step 2: verify the code, then set the password on the
    // recovery-verified session. Inbox access is the credential here — never
    // call updateUser on the bare session alone.
    const handleSetPassword = useCallback(async () => {
        if (submitting || submittingRef.current) return;
        setErrorMsg(null);

        if (!user?.email) {
            setErrorMsg('You need to be signed in with an email account.');
            return;
        }
        const token = code.trim();
        if (token.length < CODE_MIN_LENGTH) {
            setErrorMsg('Enter the full code from your email.');
            return;
        }
        if (newPassword.length < MIN_PASSWORD_LENGTH) {
            setErrorMsg('New password must be at least 8 characters.');
            return;
        }
        if (newPassword !== confirmPassword) {
            setErrorMsg('New passwords don\'t match.');
            return;
        }

        submittingRef.current = true;
        setSubmitting(true);
        // Guard BEFORE verifyOtp: it establishes a real (recovery) session that
        // fires AuthContext's onAuthStateChange synchronously. The flag stops
        // AuthContext from re-adopting mid-flow (see lib/recoveryFlow.ts).
        beginPasswordRecovery();
        try {
            const { error: verifyError } = await supabase.auth.verifyOtp({
                email: user.email,
                token,
                type: 'recovery',
            });
            if (verifyError) {
                const errCode = (verifyError as { code?: string }).code ?? '';
                const msg = verifyError.message ?? '';
                setErrorMsg(isRateLimited(errCode, msg, verifyError.status)
                    ? 'Too many attempts — try again in a bit.'
                    : 'That code is invalid or has expired. Request a new one.');
                return;
            }

            const { error: updateError } = await supabase.auth.updateUser({
                password: newPassword,
            });
            if (updateError) {
                // verifyOtp consumed the code, so a retry needs a fresh one —
                // point there rather than surfacing a raw server message.
                setErrorMsg('That code is invalid or has expired. Request a new one.');
                return;
            }

            // Security notice, fire-and-forget. Nothing signs out on this path,
            // so the recovery-verified session is still live for the invoke.
            void notifyPasswordChanged();

            setDone(true);
        } catch (e) {
            setErrorMsg(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
        } finally {
            // Success or failure, the flow is over — release the guard so auth
            // events are adopted normally again. Unlike the signed-out reset
            // flow there is nothing to sign out: the recovery session belongs
            // to the same already-signed-in user.
            endPasswordRecovery();
            submittingRef.current = false;
            setSubmitting(false);
        }
    }, [code, confirmPassword, newPassword, submitting, user?.email]);

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={onClose}
        >
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.keyboardAvoider}
            >
                <View style={styles.container}>
                    <View style={styles.headerRow}>
                        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
                            <Text style={styles.closeText}>{done ? 'Done' : 'Close'}</Text>
                        </Pressable>
                    </View>

                    {done ? (
                        <View style={styles.formBox}>
                            <Text style={styles.heading}>
                                {hasPasswordIdentity ? 'Password updated' : 'Password set'}
                            </Text>
                            <Text style={styles.subtext}>
                                {hasPasswordIdentity
                                    ? 'Your password has been changed. Use it the next time you sign in.'
                                    : 'You can now sign in with your email and password, as well as Google or Apple.'}
                            </Text>
                            <Pressable
                                onPress={onClose}
                                style={styles.primaryBtn}
                                accessibilityRole="button"
                                accessibilityLabel="Done"
                            >
                                <Text style={styles.primaryBtnText}>Done</Text>
                            </Pressable>
                        </View>
                    ) : !hasPasswordIdentity ? (
                        oauthPhase === 'explain' ? (
                            <View style={styles.formBox}>
                                <Text style={styles.heading}>Set a password</Text>
                                <Text style={styles.subtext}>
                                    You sign in with Google or Apple, so there&apos;s no current password to enter. We can email you a code to set one — you&apos;ll then be able to sign in either way.
                                </Text>

                                {user?.email ? (
                                    <View style={styles.emailBox}>
                                        <Text style={styles.emailLabel}>Current email</Text>
                                        <Text style={styles.emailValue} numberOfLines={1} translate={false}>
                                            {user.email}
                                        </Text>
                                    </View>
                                ) : null}

                                {errorMsg ? (
                                    <Text style={styles.errorText}>{errorMsg}</Text>
                                ) : null}

                                <Pressable
                                    onPress={handleSendCode}
                                    disabled={submitting}
                                    style={[styles.primaryBtn, submitting && styles.btnDisabled]}
                                    accessibilityRole="button"
                                    accessibilityLabel="Email me a code"
                                >
                                    {submitting ? (
                                        <ActivityIndicator color="#000000" />
                                    ) : (
                                        <Text style={styles.primaryBtnText}>Email me a code</Text>
                                    )}
                                </Pressable>
                            </View>
                        ) : (
                            <View style={styles.formBox}>
                                <Text style={styles.heading}>Set a password</Text>
                                <Text style={styles.subtext}>
                                    Enter the code we sent to your email, then choose a password of at least 8 characters.
                                </Text>

                                <View style={styles.inputRow}>
                                    <TextInput
                                        value={code}
                                        onChangeText={(t) => {
                                            setCode(t.replace(/[^0-9]/g, '').slice(0, CODE_MAX_LENGTH));
                                            if (errorMsg) setErrorMsg(null);
                                        }}
                                        keyboardType="number-pad"
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                        textContentType="oneTimeCode"
                                        maxLength={CODE_MAX_LENGTH}
                                        placeholder="Code from email"
                                        placeholderTextColor="#6B7280"
                                        style={styles.input}
                                        accessibilityLabel="Code from email"
                                        editable={!submitting}
                                    />
                                </View>

                                <View style={styles.inputRow}>
                                    <TextInput
                                        value={newPassword}
                                        onChangeText={(t) => {
                                            setNewPassword(t);
                                            if (errorMsg) setErrorMsg(null);
                                        }}
                                        secureTextEntry={!showNew}
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                        spellCheck={false}
                                        textContentType="newPassword"
                                        keyboardType={showNew ? 'visible-password' : 'default'}
                                        placeholder="New password"
                                        placeholderTextColor="#6B7280"
                                        style={styles.input}
                                        accessibilityLabel="New password"
                                        editable={!submitting}
                                    />
                                    <PasswordEye revealed={showNew} onToggle={() => setShowNew((s) => !s)} />
                                </View>

                                <View style={styles.inputRow}>
                                    <TextInput
                                        value={confirmPassword}
                                        onChangeText={(t) => {
                                            setConfirmPassword(t);
                                            if (errorMsg) setErrorMsg(null);
                                        }}
                                        secureTextEntry={!showConfirm}
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                        spellCheck={false}
                                        textContentType="newPassword"
                                        keyboardType={showConfirm ? 'visible-password' : 'default'}
                                        placeholder="Confirm new password"
                                        placeholderTextColor="#6B7280"
                                        style={styles.input}
                                        accessibilityLabel="Confirm new password"
                                        editable={!submitting}
                                        returnKeyType="done"
                                        onSubmitEditing={handleSetPassword}
                                    />
                                    <PasswordEye revealed={showConfirm} onToggle={() => setShowConfirm((s) => !s)} />
                                </View>

                                {errorMsg ? (
                                    <Text style={styles.errorText}>{errorMsg}</Text>
                                ) : (
                                    <Text style={styles.mutedText}>At least 8 characters.</Text>
                                )}

                                <Pressable
                                    onPress={handleSetPassword}
                                    disabled={submitting}
                                    style={[styles.primaryBtn, submitting && styles.btnDisabled]}
                                    accessibilityRole="button"
                                    accessibilityLabel="Set password"
                                >
                                    {submitting ? (
                                        <ActivityIndicator color="#000000" />
                                    ) : (
                                        <Text style={styles.primaryBtnText}>Set password</Text>
                                    )}
                                </Pressable>

                                <Pressable
                                    onPress={handleSendCode}
                                    disabled={cooldown > 0 || submitting}
                                    style={styles.showRow}
                                    accessibilityRole="button"
                                    accessibilityLabel="Resend code"
                                >
                                    <Text style={[styles.showText, (cooldown > 0 || submitting) && styles.linkMuted]}>
                                        {'Resend code'}
                                        {cooldown > 0 ? ` (${cooldown}s)` : ''}
                                    </Text>
                                </Pressable>
                            </View>
                        )
                    ) : (
                        <View style={styles.formBox}>
                            <Text style={styles.heading}>Change password</Text>
                            <Text style={styles.subtext}>
                                Enter your current password, then choose a new one of at least 8 characters.
                            </Text>

                            <View style={styles.inputRow}>
                                <TextInput
                                    value={currentPassword}
                                    onChangeText={(t) => {
                                        setCurrentPassword(t);
                                        if (errorMsg) setErrorMsg(null);
                                    }}
                                    secureTextEntry={!showCurrent}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    spellCheck={false}
                                    textContentType="password"
                                    keyboardType={showCurrent ? 'visible-password' : 'default'}
                                    placeholder="Current password"
                                    placeholderTextColor="#6B7280"
                                    style={styles.input}
                                    accessibilityLabel="Current password"
                                    editable={!submitting}
                                />
                                <PasswordEye revealed={showCurrent} onToggle={() => setShowCurrent((s) => !s)} />
                            </View>

                            <View style={styles.inputRow}>
                                <TextInput
                                    value={newPassword}
                                    onChangeText={(t) => {
                                        setNewPassword(t);
                                        if (errorMsg) setErrorMsg(null);
                                    }}
                                    secureTextEntry={!showNew}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    spellCheck={false}
                                    textContentType="newPassword"
                                    keyboardType={showNew ? 'visible-password' : 'default'}
                                    placeholder="New password"
                                    placeholderTextColor="#6B7280"
                                    style={styles.input}
                                    accessibilityLabel="New password"
                                    editable={!submitting}
                                />
                                <PasswordEye revealed={showNew} onToggle={() => setShowNew((s) => !s)} />
                            </View>

                            <View style={styles.inputRow}>
                                <TextInput
                                    value={confirmPassword}
                                    onChangeText={(t) => {
                                        setConfirmPassword(t);
                                        if (errorMsg) setErrorMsg(null);
                                    }}
                                    secureTextEntry={!showConfirm}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    spellCheck={false}
                                    textContentType="newPassword"
                                    keyboardType={showConfirm ? 'visible-password' : 'default'}
                                    placeholder="Confirm new password"
                                    placeholderTextColor="#6B7280"
                                    style={styles.input}
                                    accessibilityLabel="Confirm new password"
                                    editable={!submitting}
                                    returnKeyType="done"
                                    onSubmitEditing={handleSave}
                                />
                                <PasswordEye revealed={showConfirm} onToggle={() => setShowConfirm((s) => !s)} />
                            </View>

                            {errorMsg ? (
                                <Text style={styles.errorText}>{errorMsg}</Text>
                            ) : (
                                <Text style={styles.mutedText}>At least 8 characters.</Text>
                            )}

                            <Pressable
                                onPress={handleSave}
                                disabled={submitting}
                                style={[styles.primaryBtn, submitting && styles.btnDisabled]}
                                accessibilityRole="button"
                                accessibilityLabel="Update password"
                            >
                                {submitting ? (
                                    <ActivityIndicator color="#000000" />
                                ) : (
                                    <Text style={styles.primaryBtnText}>Update password</Text>
                                )}
                            </Pressable>
                        </View>
                    )}
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    keyboardAvoider: {
        flex: 1,
    },
    container: {
        flex: 1,
        backgroundColor: '#0A0A0A',
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        padding: 16,
    },
    closeText: {
        color: '#10B981',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    formBox: {
        padding: 24,
        gap: 16,
    },
    heading: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    subtext: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
    emailBox: {
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#2D3748',
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 2,
    },
    emailLabel: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
    emailValue: {
        fontSize: 15,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1F2937',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#2D3748',
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    input: {
        flex: 1,
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter_500Medium',
    },
    eyeBtn: {
        paddingLeft: 8,
    },
    showRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        alignSelf: 'flex-start',
    },
    showText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
    linkMuted: {
        opacity: 0.5,
    },
    errorText: {
        fontSize: 13,
        color: '#EF4444',
        fontFamily: 'Inter_500Medium',
    },
    mutedText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    primaryBtn: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        marginTop: 8,
    },
    primaryBtnText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    btnDisabled: {
        opacity: 0.5,
    },
});
