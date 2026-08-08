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
// so the reauth above can never succeed for them; the sheet explains that
// instead of asking for a password they never set. We deliberately do NOT
// offer "set a password" here: with no credential to re-verify, it would run
// on the bare session alone, and an unlocked phone would be enough for anyone
// to mint themselves a password they know — exactly the takeover the reauth
// step exists to prevent. A user who truly wants one has the email-verified
// reset flow.

import React, { useCallback, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

interface Props {
    visible: boolean;
    onClose: () => void;
    /** False for OAuth-only accounts (Google/Apple) — they have no password to
     *  re-verify, so the sheet explains that instead of showing a form whose
     *  reauth step can never succeed. */
    hasPasswordIdentity: boolean;
}

// Matches signup (app/(auth)/signup.tsx) — the strictest rule in the app.
const MIN_PASSWORD_LENGTH = 8;

export function ChangePasswordSheet({ visible, onClose, hasPasswordIdentity }: Props) {
    const { user } = useAuth();

    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPasswords, setShowPasswords] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [done, setDone] = useState(false);

    // Reset all transient state whenever the sheet re-opens — never leave a
    // typed password sitting in state after the sheet closes.
    React.useEffect(() => {
        if (visible) {
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            setShowPasswords(false);
            setErrorMsg(null);
            setDone(false);
        }
    }, [visible]);

    const handleSave = useCallback(async () => {
        if (submitting) return;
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

            // 3. A password change should revoke every OTHER device's session —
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
            setSubmitting(false);
        }
    }, [confirmPassword, currentPassword, newPassword, submitting, user?.email]);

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
                            <Text style={styles.heading}>Password updated</Text>
                            <Text style={styles.subtext}>
                                Your password has been changed. Use it the next time you sign in.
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
                        <View style={styles.formBox}>
                            <Text style={styles.heading}>Change password</Text>
                            <Text style={styles.subtext}>
                                You sign in with Google or Apple, so your account doesn&apos;t have a password to change — your sign-in is secured by that account.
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
                                    secureTextEntry={!showPasswords}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    textContentType="password"
                                    placeholder="Current password"
                                    placeholderTextColor="#6B7280"
                                    style={styles.input}
                                    accessibilityLabel="Current password"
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
                                    secureTextEntry={!showPasswords}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    textContentType="newPassword"
                                    placeholder="New password"
                                    placeholderTextColor="#6B7280"
                                    style={styles.input}
                                    accessibilityLabel="New password"
                                    editable={!submitting}
                                />
                            </View>

                            <View style={styles.inputRow}>
                                <TextInput
                                    value={confirmPassword}
                                    onChangeText={(t) => {
                                        setConfirmPassword(t);
                                        if (errorMsg) setErrorMsg(null);
                                    }}
                                    secureTextEntry={!showPasswords}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    textContentType="newPassword"
                                    placeholder="Confirm new password"
                                    placeholderTextColor="#6B7280"
                                    style={styles.input}
                                    accessibilityLabel="Confirm new password"
                                    editable={!submitting}
                                    returnKeyType="done"
                                    onSubmitEditing={handleSave}
                                />
                            </View>

                            <Pressable
                                onPress={() => setShowPasswords((s) => !s)}
                                style={styles.showRow}
                                accessibilityRole="button"
                                accessibilityLabel={showPasswords ? 'Hide passwords' : 'Show passwords'}
                            >
                                {showPasswords ? (
                                    <EyeOff size={16} color="#9CA3AF" />
                                ) : (
                                    <Eye size={16} color="#9CA3AF" />
                                )}
                                <Text style={styles.showText}>
                                    {showPasswords ? 'Hide passwords' : 'Show passwords'}
                                </Text>
                            </Pressable>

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
