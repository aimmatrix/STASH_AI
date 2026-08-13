// components/ChangeEmailSheet.tsx
//
// Half-sheet for changing the signed-in user's sign-in email from the Personal
// details screen. Modeled directly on ChangePasswordSheet (dark bg, emerald
// accents, pageSheet presentation, KeyboardAvoidingView wrapper) so the two
// security rows in that card feel like one thing.
//
// Security shape: the user must type their CURRENT password first — we verify
// it via signInWithPassword before calling auth.updateUser({ email }). Supabase
// would accept updateUser with just a live session, but an unlocked phone must
// not be enough to move the account to an attacker's inbox.
//
// signInWithPassword RETHROWS anything that isn't an AuthError (network,
// storage), so the whole flow lives in try/finally — without it a throw would
// leave `submitting` true and permanently wedge the button.
//
// Supabase's secure email change sends a confirmation link to BOTH addresses;
// nothing changes until both are confirmed, which is what the success state
// explains.

import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { Analytics } from '../lib/analytics';
import { supabase } from '../lib/supabase';

interface Props {
    visible: boolean;
    onClose: () => void;
    currentEmail: string | null;
    /** False for OAuth-only accounts (Google/Apple) — they have no password to
     *  re-verify and their sign-in email is managed by the provider, so the
     *  sheet explains that instead of asking for a password they never set. */
    hasPasswordIdentity: boolean;
}

// Deliberately loose — the real check is the confirmation email landing. This
// only catches obvious typos before we spend a round-trip on them.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** True when the error is Supabase telling us the address is already taken. */
function isEmailTaken(code: string, msg: string): boolean {
    return code === 'email_exists' || /already been registered|already registered|already in use/i.test(msg);
}

/** True for the auth rate limiter (per-hour email sends, repeated sign-ins). */
function isRateLimited(code: string, msg: string, status?: number): boolean {
    return status === 429
        || code === 'over_email_send_rate_limit'
        || code === 'over_request_rate_limit'
        || /rate limit|too many requests/i.test(msg);
}

export function ChangeEmailSheet({ visible, onClose, currentEmail, hasPasswordIdentity }: Props) {
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [newEmail, setNewEmail] = useState('');
    const [submitting, setSubmitting] = useState(false);
    // Synchronous twin of `submitting`: onSubmitEditing and a button tap in the
    // same tick both read the stale state, double-firing the reauth + update
    // (two pairs of confirmation emails). Same pattern as roastPreparingRef.
    const submittingRef = useRef(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [done, setDone] = useState(false);
    // The address we actually asked Supabase for — shown in the success state,
    // independent of whatever is left in the input.
    const [pendingEmail, setPendingEmail] = useState('');

    const resetFields = useCallback(() => {
        setPassword('');
        setShowPassword(false);
        setNewEmail('');
        setErrorMsg(null);
        setDone(false);
        setPendingEmail('');
    }, []);

    // Never leave a typed password sitting in state after the sheet closes.
    const handleClose = useCallback(() => {
        resetFields();
        onClose();
    }, [onClose, resetFields]);

    // Belt and braces: also clear on re-open, in case the sheet was dismissed
    // by a swipe rather than our own buttons.
    React.useEffect(() => {
        if (visible) resetFields();
    }, [visible, resetFields]);

    const handleSave = useCallback(async () => {
        if (submitting || submittingRef.current) return;
        setErrorMsg(null);

        if (!currentEmail) {
            setErrorMsg('You need to be signed in with an email account.');
            return;
        }
        if (!password) {
            setErrorMsg('Enter your current password.');
            return;
        }

        const nextEmail = newEmail.trim().toLowerCase();
        if (!nextEmail) {
            setErrorMsg('Enter your new email address.');
            return;
        }
        if (!EMAIL_RE.test(nextEmail)) {
            setErrorMsg('That doesn\'t look like a valid email address.');
            return;
        }
        if (nextEmail === currentEmail.trim().toLowerCase()) {
            setErrorMsg('That\'s already your sign-in email.');
            return;
        }

        submittingRef.current = true;
        setSubmitting(true);
        try {
            // 1. Prove the user knows the current password. This also refreshes
            //    the session, so updateUser below runs on fresh credentials.
            const { error: reauthError } = await supabase.auth.signInWithPassword({
                email: currentEmail,
                password,
            });
            if (reauthError) {
                // Only claim "wrong password" when that is actually what failed —
                // network/rate-limit/server errors must not send someone off to
                // reset a password that was correct.
                const code = (reauthError as { code?: string }).code ?? '';
                const msg = reauthError.message ?? '';
                if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) {
                    setErrorMsg('That password isn\'t right.');
                } else if (isRateLimited(code, msg, reauthError.status)) {
                    setErrorMsg('Too many attempts — try again in a bit.');
                } else {
                    setErrorMsg('Could not change your email. Please try again.');
                }
                return;
            }

            // 2. Ask Supabase to start the email change. Both addresses get a
            //    confirmation link; the account does not move until both are used.
            const { error: updateError } = await supabase.auth.updateUser({
                email: nextEmail,
            });
            if (updateError) {
                const code = (updateError as { code?: string }).code ?? '';
                const msg = updateError.message ?? '';
                if (isEmailTaken(code, msg)) {
                    setErrorMsg('That email is already registered to another account.');
                } else if (isRateLimited(code, msg, updateError.status)) {
                    setErrorMsg('Too many attempts — try again in a bit.');
                } else {
                    setErrorMsg('Could not change your email. Please try again.');
                }
                return;
            }

            Analytics.emailChangeRequested();
            setPendingEmail(nextEmail);
            setDone(true);
        } catch (e) {
            setErrorMsg(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
        } finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
    }, [currentEmail, newEmail, password, submitting]);

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={handleClose}
        >
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.keyboardAvoider}
            >
                <View style={styles.container}>
                    <View style={styles.headerRow}>
                        <Pressable onPress={handleClose} accessibilityRole="button" accessibilityLabel="Close">
                            <Text style={styles.closeText}>{done ? 'Done' : 'Close'}</Text>
                        </Pressable>
                    </View>

                    {done ? (
                        <View style={styles.formBox}>
                            <Text style={styles.heading}>Check both inboxes</Text>
                            <Text style={styles.subtext}>
                                We&apos;ve sent a confirmation link to your current email and to your new one. The change only takes effect once you open both links.
                            </Text>

                            <View style={styles.emailBox}>
                                <Text style={styles.emailLabel}>New email</Text>
                                <Text style={styles.emailValue} numberOfLines={1} translate={false}>
                                    {pendingEmail}
                                </Text>
                            </View>

                            <Text style={styles.mutedText}>
                                Until then, keep signing in with your current email.
                            </Text>

                            <Pressable
                                onPress={handleClose}
                                style={styles.primaryBtn}
                                accessibilityRole="button"
                                accessibilityLabel="Done"
                            >
                                <Text style={styles.primaryBtnText}>Done</Text>
                            </Pressable>
                        </View>
                    ) : !hasPasswordIdentity ? (
                        <View style={styles.formBox}>
                            <Text style={styles.heading}>Change sign-in email</Text>
                            <Text style={styles.subtext}>
                                You sign in with Google or Apple, so your email is managed by that account and can&apos;t be changed here.
                            </Text>

                            {currentEmail ? (
                                <View style={styles.emailBox}>
                                    <Text style={styles.emailLabel}>Current email</Text>
                                    <Text style={styles.emailValue} numberOfLines={1} translate={false}>
                                        {currentEmail}
                                    </Text>
                                </View>
                            ) : null}

                            <Pressable
                                onPress={handleClose}
                                style={styles.primaryBtn}
                                accessibilityRole="button"
                                accessibilityLabel="Done"
                            >
                                <Text style={styles.primaryBtnText}>Done</Text>
                            </Pressable>
                        </View>
                    ) : (
                        <View style={styles.formBox}>
                            <Text style={styles.heading}>Change sign-in email</Text>
                            <Text style={styles.subtext}>
                                Enter your current password, then the new email you want to sign in with.
                            </Text>

                            {currentEmail ? (
                                <View style={styles.emailBox}>
                                    <Text style={styles.emailLabel}>Current email</Text>
                                    <Text style={styles.emailValue} numberOfLines={1} translate={false}>
                                        {currentEmail}
                                    </Text>
                                </View>
                            ) : null}

                            <View style={styles.inputRow}>
                                <TextInput
                                    value={password}
                                    onChangeText={(t) => {
                                        setPassword(t);
                                        if (errorMsg) setErrorMsg(null);
                                    }}
                                    secureTextEntry={!showPassword}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    spellCheck={false}
                                    textContentType="password"
                                    keyboardType={showPassword ? 'visible-password' : 'default'}
                                    placeholder="Current password"
                                    placeholderTextColor="#6B7280"
                                    style={styles.input}
                                    accessibilityLabel="Current password"
                                    editable={!submitting}
                                />
                                <Pressable
                                    onPress={() => setShowPassword((s) => !s)}
                                    hitSlop={8}
                                    style={styles.eyeBtn}
                                    accessibilityRole="button"
                                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                                >
                                    {showPassword ? (
                                        <EyeOff size={18} color="#9CA3AF" />
                                    ) : (
                                        <Eye size={18} color="#9CA3AF" />
                                    )}
                                </Pressable>
                            </View>

                            <View style={styles.inputRow}>
                                <TextInput
                                    value={newEmail}
                                    onChangeText={(t) => {
                                        setNewEmail(t);
                                        if (errorMsg) setErrorMsg(null);
                                    }}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    keyboardType="email-address"
                                    textContentType="emailAddress"
                                    placeholder="New email"
                                    placeholderTextColor="#6B7280"
                                    style={styles.input}
                                    accessibilityLabel="New email"
                                    editable={!submitting}
                                    returnKeyType="done"
                                    onSubmitEditing={handleSave}
                                />
                            </View>

                            {errorMsg ? (
                                <Text style={styles.errorText}>{errorMsg}</Text>
                            ) : (
                                <Text style={styles.mutedText}>
                                    You&apos;ll need to confirm the change from both inboxes.
                                </Text>
                            )}

                            <Pressable
                                onPress={handleSave}
                                disabled={submitting}
                                style={[styles.primaryBtn, submitting && styles.btnDisabled]}
                                accessibilityRole="button"
                                accessibilityLabel="Update email"
                            >
                                {submitting ? (
                                    <ActivityIndicator color="#000000" />
                                ) : (
                                    <Text style={styles.primaryBtnText}>Update email</Text>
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
