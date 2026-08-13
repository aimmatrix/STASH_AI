// app/(auth)/reset-password.tsx
//
// Password-recovery destination for the `stashai://reset-password` deep link
// sent by supabase.auth.resetPasswordForEmail (forgot-password.tsx). The email
// link lands here with the recovery session token in the URL (implicit flow:
// `#access_token=…&refresh_token=…&type=recovery`; PKCE: `?code=…`). We
// establish that session, let the user set a new password via
// supabase.auth.updateUser, then sign out and send them back to login.
//
// The root deep-link handler (app/_layout.tsx) stashes the full URL in
// AsyncStorage under PENDING_RECOVERY_KEY so this screen can read the token even
// on a warm start (where the `url` event fires before this screen mounts).
// useProtectedRoute (AuthContext) is told NOT to auto-redirect this route so the
// recovery session doesn't bounce the user to the dashboard mid-flow.

import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Keyboard, KeyboardAvoidingView, Linking, Platform, StyleSheet, TouchableWithoutFeedback, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text } from '../../components/Text';
import { supabase } from '../../lib/supabase';
import { notifyPasswordChanged } from '../../lib/accountEmails';
import { isRecoverySessionGone } from '../../lib/recoverySessionError';
import { beginPasswordRecovery, endPasswordRecovery, isPasswordRecoveryInProgress } from '../../lib/recoveryFlow';
import { PENDING_RECOVERY_KEY } from '../_layout';

const MIN_PASSWORD_LENGTH = 6;

type Phase = 'verifying' | 'ready' | 'invalid' | 'done';

/** Pull auth params from either the URL hash (implicit flow) or query (PKCE). */
function extractAuthParams(url: string): Record<string, string> {
    const out: Record<string, string> = {};
    const hashIndex = url.indexOf('#');
    const queryIndex = url.indexOf('?');
    const segments: string[] = [];
    if (queryIndex >= 0) {
        segments.push(url.slice(queryIndex + 1, hashIndex >= 0 ? hashIndex : undefined));
    }
    if (hashIndex >= 0) {
        segments.push(url.slice(hashIndex + 1));
    }
    for (const segment of segments) {
        for (const pair of segment.split('&')) {
            if (!pair) continue;
            const eq = pair.indexOf('=');
            const key = eq >= 0 ? pair.slice(0, eq) : pair;
            const value = eq >= 0 ? pair.slice(eq + 1) : '';
            try {
                out[decodeURIComponent(key)] = decodeURIComponent(value);
            } catch {
                out[key] = value;
            }
        }
    }
    return out;
}

export default function ResetPasswordScreen() {
    const router = useRouter();
    const [phase, setPhase] = useState<Phase>('verifying');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [hidePassword, setHidePassword] = useState(true);
    const [hideConfirm, setHideConfirm] = useState(true);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const confirmRef = useRef<TextInput>(null);

    // Establish the recovery session from the deep-link token.
    useEffect(() => {
        let active = true;

        const establish = async (url: string | null): Promise<boolean> => {
            if (!url) return false;
            const params = extractAuthParams(url);

            // A recovery session only exists when the deep link actually carries a
            // token. Flag the flow right BEFORE exchanging it so AuthContext won't
            // adopt the resulting session as an app login (which would remount this
            // screen and let the session bypass login), and release the flag if the
            // exchange fails (expired / already-consumed link) so we never suppress
            // or sign out an unrelated session. See lib/recoveryFlow.
            if (params.access_token && params.refresh_token) {
                beginPasswordRecovery();
                const { error: sessErr } = await supabase.auth.setSession({
                    access_token: params.access_token,
                    refresh_token: params.refresh_token,
                });
                if (!sessErr) return true;
                endPasswordRecovery();
                if (__DEV__) console.warn('[reset-password] setSession failed:', sessErr.message);
            }

            if (params.code) {
                beginPasswordRecovery();
                const { error: codeErr } = await supabase.auth.exchangeCodeForSession(params.code);
                if (!codeErr) return true;
                endPasswordRecovery();
                if (__DEV__) console.warn('[reset-password] exchangeCodeForSession failed:', codeErr.message);
            }

            if (params.error_description || params.error) {
                if (__DEV__) console.warn('[reset-password] link error:', params.error_description || params.error);
            }
            return false;
        };

        (async () => {
            // 1) The URL the root handler stashed (covers warm + cold start).
            let recovered = false;
            try {
                const pending = await AsyncStorage.getItem(PENDING_RECOVERY_KEY);
                if (pending) {
                    await AsyncStorage.removeItem(PENDING_RECOVERY_KEY).catch(() => {});
                    recovered = await establish(pending);
                }
            } catch {
                // fall through to the live URL
            }

            // 2) Fallback: the cold-start launch URL.
            if (!recovered) {
                const initial = await Linking.getInitialURL().catch(() => null);
                recovered = await establish(initial);
            }

            // NOTE: we deliberately do NOT fall back to "any pre-existing session"
            // (supabase.auth.getSession()) here. With detectSessionInUrl:false the
            // only session that can exist at mount without a link token is a normal
            // login — treating that as a recovery session would let an
            // already-signed-in user who taps a stale link reset their password
            // via an invalid link, and would sign them out on back-out. A recovery
            // session must come from an actual token in the deep link (above).

            if (!active) return;
            // No trailing endPasswordRecovery() here: each establish() already
            // ends the guard on a failed exchange, and the flag is only still set
            // when an exchange SUCCEEDED (recovered === true). Calling end here
            // could otherwise stomp a concurrent warm-start `url`-event establish.
            setPhase(recovered ? 'ready' : 'invalid');
        })();

        // Warm start: a `url` event may arrive after mount.
        const sub = Linking.addEventListener('url', ({ url }) => {
            void establish(url).then((ok) => {
                if (active && ok) setPhase('ready');
            });
        });

        return () => {
            active = false;
            sub.remove();
            // Abandon-safety: drop a dangling recovery session if the user leaves
            // before finishing (a completed/expired flow has already ended it).
            if (isPasswordRecoveryInProgress()) {
                endPasswordRecovery();
                supabase.auth.signOut().catch(() => {});
            }
        };
    }, []);

    const handleSave = async () => {
        setError('');
        if (password.length < MIN_PASSWORD_LENGTH) {
            setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
            return;
        }
        if (password !== confirm) {
            setError('Passwords do not match');
            return;
        }

        // try/finally: a throw (network drop, supabase-js rethrow) previously
        // left `saving` stuck true and the button dead for the rest of the screen.
        setSaving(true);
        try {
            const { data: updated, error: updateErr } = await supabase.auth.updateUser({ password });

            if (updateErr) {
                // If the recovery session lapsed while the user sat on this screen,
                // updateUser fails with a session/JWT error rather than a validation
                // one. Surface the dedicated "expired" state (with a "Request a New
                // Link" CTA) instead of a dead-end raw error. Validation errors
                // (weak password, etc.) keep the user here with the message.
                if (isRecoverySessionGone(updateErr)) {
                    endPasswordRecovery();
                    setPhase('invalid');
                    return;
                }
                setError(updateErr.message);
                return;
            }

            // Password is set. Send the security notice BEFORE signOut, and await it
            // rather than `void`-ing it: invoking an edge function authenticates with
            // the live session's JWT, and the signOut below revokes that session
            // globally. Fire-and-forget here races signOut and the mail is silently
            // dropped. Passing the id updateUser just returned skips a getUser()
            // round trip, and the helper never throws, so this cannot fail the reset.
            await notifyPasswordChanged(updated.user?.id);

            // Drop the recovery session, keeping the guard set
            // across signOut so a concurrent TOKEN_REFRESHED can't be adopted as a
            // login mid-teardown (SIGNED_OUT carries a null user, so it's processed
            // normally regardless of the flag). Then release the guard. The user logs
            // in fresh with the new password instead of landing in the app
            // half-authenticated.
            await supabase.auth.signOut().catch(() => {});
            endPasswordRecovery();
            setPhase('done');
        } finally {
            setSaving(false);
        }
    };

    const renderBody = () => {
        if (phase === 'verifying') {
            return (
                <View style={styles.centerBlock}>
                    <ActivityIndicator color="#10B981" />
                    <Text style={styles.subtitle}>Verifying your reset link…</Text>
                </View>
            );
        }

        if (phase === 'invalid') {
            return (
                <View style={styles.centerBlock}>
                    <Text style={styles.successEmoji}>⏰</Text>
                    <Text style={styles.successText}>
                        This reset link is invalid or has expired.
                    </Text>
                    <Pressable
                        style={styles.button}
                        onPress={() => router.replace('/(auth)/forgot-password')}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Request a new reset link"
                    >
                        <Text style={styles.buttonText}>Request a New Link</Text>
                    </Pressable>
                </View>
            );
        }

        if (phase === 'done') {
            return (
                <View style={styles.centerBlock}>
                    <Text style={styles.successEmoji}>✅</Text>
                    <Text style={styles.successText}>
                        Your password has been updated.{'\n'}You can now sign in with it.
                    </Text>
                    <Pressable
                        style={styles.button}
                        onPress={() => router.replace('/(auth)/login')}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Back to sign in"
                    >
                        <Text style={styles.buttonText}>Sign In</Text>
                    </Pressable>
                </View>
            );
        }

        // phase === 'ready'
        return (
            <View style={styles.form}>
                {/* Show/Hide toggle + 'visible-password' keyboard — same pattern as the
                    signup screen. A bare secureTextEntry + textContentType="newPassword"
                    field gets hijacked by iOS Strong-Password AutoFill, which blocks
                    typing; this gives the user a reliable way to type and see the value. */}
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
                        onSubmitEditing={handleSave}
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
                    style={[styles.button, saving && styles.buttonDisabled]}
                    onPress={handleSave}
                    disabled={saving}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel="Update password"
                >
                    {saving ? (
                        <ActivityIndicator color="#000000" />
                    ) : (
                        <Text style={styles.buttonText}>Update Password</Text>
                    )}
                </Pressable>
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
                    <View style={styles.logoContainer}>
                        <Image
                            source={require('../../assets/images/logo-mark.png')}
                            style={styles.logo}
                        />
                        <Text style={styles.title}>New Password</Text>
                        <Text style={styles.subtitle}>
                            {phase === 'ready' ? 'Choose a new password for your account' : ' '}
                        </Text>
                    </View>

                    {renderBody()}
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
    centerBlock: {
        alignItems: 'center',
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
