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
import { Lock } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    AuthButton,
    AuthError,
    AuthField,
    AuthScreen,
    AuthSpacer,
    AuthSubtitle,
    AuthTitle,
} from '../../components/auth/AuthUI';
import { TextInput } from '../../components/TextInput';
import { accent, spacing } from '../../constants/designTokens';
import { supabase } from '../../lib/supabase';
import { notifyPasswordChanged } from '../../lib/accountEmails';
import { isRecoverySessionGone } from '../../lib/recoverySessionError';
import { beginPasswordRecovery, endPasswordRecovery, isPasswordRecoveryInProgress } from '../../lib/recoveryFlow';
import { extractAuthParams } from '../../lib/authLinkParams';
import { PENDING_RECOVERY_KEY } from '../_layout';

// Keep in step with the 'Use at least 6 characters' copy.
const MIN_PASSWORD_LENGTH = 6;

type Phase = 'verifying' | 'ready' | 'invalid' | 'done';

export default function ResetPasswordScreen() {
    const router = useRouter();
    const [phase, setPhase] = useState<Phase>('verifying');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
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
            setError('Use at least 6 characters for your password.');
            return;
        }
        if (password !== confirm) {
            setError('The passwords do not match.');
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
                // one. Surface the dedicated "expired" state (with a "Send a new
                // code" CTA) instead of a dead-end raw error. Validation errors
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

    const subtitle = (() => {
        switch (phase) {
            case 'verifying':
                return 'Checking your reset link…';
            case 'ready':
                return 'Choose a new password for your account.';
            case 'invalid':
                return 'This reset link is invalid or has expired.';
            case 'done':
                return 'Your password has been updated. You can now log in with it.';
        }
    })();

    const action = (() => {
        switch (phase) {
            case 'ready':
                return { title: 'Update password', onPress: handleSave };
            case 'invalid':
                return { title: 'Send a new code', onPress: () => router.replace('/(auth)/forgot-password') };
            case 'done':
                return { title: 'Log in', onPress: () => router.replace('/(auth)/login') };
            default:
                return null;
        }
    })();

    return (
        <AuthScreen>
            <View style={styles.header}>
                <AuthTitle>{phase === 'ready' ? 'New password' : 'Reset password'}</AuthTitle>
                <AuthSubtitle>{subtitle}</AuthSubtitle>
            </View>

            {phase === 'verifying' ? (
                <ActivityIndicator style={styles.spinner} color={accent.light} />
            ) : null}

            {phase === 'ready' ? (
                // AuthField's eye toggle also swaps to the 'visible-password'
                // keyboard, the escape hatch from iOS Strong-Password AutoFill
                // hijacking a bare secure + newPassword field.
                <View style={styles.form}>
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
                        onSubmitEditing={handleSave}
                    />
                </View>
            ) : null}

            {error ? (
                <View style={styles.errorSlot}>
                    <AuthError message={error} />
                </View>
            ) : null}

            {action ? (
                <AuthButton
                    ph-label={`auth.reset-link-${phase}`}
                    title={action.title}
                    onPress={action.onPress}
                    loading={saving}
                    style={error ? styles.actionAfterError : styles.action}
                />
            ) : null}

            <AuthSpacer />
        </AuthScreen>
    );
}

const styles = StyleSheet.create({
    header: {
        marginTop: spacing.markToTitle,
    },
    spinner: {
        marginTop: spacing.subtitleToForm,
    },
    form: {
        marginTop: spacing.subtitleToForm,
        gap: spacing.field,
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
});
