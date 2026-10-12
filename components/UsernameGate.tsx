// components/UsernameGate.tsx
//
// Username form used in two surfaces:
//   - mode='onboarding': mounted full-screen and non-dismissable, in-tree via
//     ScreenOverlay, by components/UsernameGateHost.tsx (app/_layout.tsx
//     renders that at the root).
//   - mode='change':     mounted inside a half-sheet by ChangeUsernameSheet
//     when the user taps Username on the Profile screen.
//
// The component itself has no Modal wrapper — it's just the form. Mounting is
// the caller's responsibility.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import {
    checkUsernameAvailable,
    getCachedAvailability,
    isReservedUsername,
    setUsername as setUsernameRpc,
    suggestUsernames,
    validateUsernameFormat,
    type AvailabilityResult,
    type FormatResult,
} from '../lib/username';

type Status =
    | { kind: 'empty' }
    | { kind: 'invalid'; reason: 'too_short' | 'too_long' | 'bad_chars' }
    | { kind: 'checking' }
    | { kind: 'available' }
    | { kind: 'taken'; suggestions: string[] }
    | { kind: 'reserved' }
    | { kind: 'cooldown'; message: string }
    | { kind: 'network_error' };

const FORMAT_MESSAGES: Record<'too_short' | 'too_long' | 'bad_chars', string> = {
    too_short: 'Too short — needs 3+ characters',
    too_long: 'Too long — keep it under 20',
    bad_chars: 'Only letters, numbers, underscores, and periods',
};

interface Props {
    mode: 'onboarding' | 'change';
    /** Replaces the mode's heading (the share-time prompt says "Pick a username"). */
    title?: string;
    onSuccess?: () => void;
    onCancel?: () => void;
    onSignOut?: () => void;
}

export function UsernameForm({ mode, title, onSuccess, onCancel, onSignOut }: Props) {
    const { user, refreshProfile } = useAuth();
    const insets = useSafeAreaInsets();
    const [value, setValue] = useState('');
    const [status, setStatus] = useState<Status>({ kind: 'empty' });
    const [submitting, setSubmitting] = useState(false);
    const [recovering, setRecovering] = useState(false);
    const requestToken = useRef(0);

    // Direct self-heal: skip AuthContext entirely and query the profile row.
    // If the server says we already have a username, dismiss the gate via the
    // standard refreshProfile + onSuccess path. Runs on mount AND on demand
    // from the "I already have a username" button below.
    const attemptRecover = useCallback(async (): Promise<boolean> => {
        if (mode !== 'onboarding' || !user?.id) return false;
        try {
            const { data } = await supabase
                .from('profiles')
                .select('username')
                .eq('id', user.id)
                .maybeSingle();
            if (data?.username) {
                await refreshProfile();
                onSuccess?.();
                return true;
            }
        } catch (err) {
            console.warn('[UsernameGate] recover attempt failed:', err);
        }
        return false;
    }, [mode, user?.id, refreshProfile, onSuccess]);

    useEffect(() => {
        void attemptRecover();
    }, [attemptRecover]);

    const handleManualRecover = useCallback(async () => {
        setRecovering(true);
        const ok = await attemptRecover();
        setRecovering(false);
        if (!ok) {
            // Surface why nothing changed — keeps the user from tapping forever.
            setStatus({ kind: 'cooldown', message: "We couldn't find a username on your account. Pick one above to continue." });
        }
    }, [attemptRecover]);

    // Live validate + debounce-check.
    //
    // Fast paths (zero network, zero spinner):
    //   1. empty / format-invalid — pure local validation
    //   2. reserved name — matches the client-side mirror of username_reserved
    //   3. cache hit — previously-checked input in this session
    // Slow path: debounced RPC at 180ms (down from 400ms — still coalesces a
    // typing burst but feels near-instant on the trailing keystroke).
    useEffect(() => {
        const trimmed = value.trim();
        if (!trimmed) {
            setStatus({ kind: 'empty' });
            return;
        }
        const formatRes: FormatResult = validateUsernameFormat(trimmed);
        if (!formatRes.ok) {
            setStatus({ kind: 'invalid', reason: formatRes.reason });
            return;
        }
        if (isReservedUsername(trimmed)) {
            setStatus({ kind: 'reserved' });
            return;
        }
        const applyResult = (res: AvailabilityResult) => {
            if (res.available) {
                setStatus({ kind: 'available' });
            } else if (res.reason === 'taken') {
                const ideas = suggestUsernames(trimmed, user?.id ?? 'anon');
                setStatus({ kind: 'taken', suggestions: ideas });
            } else if (res.reason === 'reserved') {
                setStatus({ kind: 'reserved' });
            } else if (res.reason === 'invalid') {
                // Server's stricter than client (unlikely but possible). Treat as bad_chars.
                setStatus({ kind: 'invalid', reason: 'bad_chars' });
            } else {
                setStatus({ kind: 'network_error' });
            }
        };
        const cached = getCachedAvailability(trimmed);
        if (cached) {
            applyResult(cached);
            return;
        }
        setStatus({ kind: 'checking' });
        const token = ++requestToken.current;
        const timer = setTimeout(async () => {
            const res: AvailabilityResult = await checkUsernameAvailable(trimmed);
            if (token !== requestToken.current) return; // stale
            applyResult(res);
        }, 180);
        return () => clearTimeout(timer);
    }, [value, user?.id]);

    const canSubmit = (status.kind === 'available' || status.kind === 'network_error') && !submitting;
    // In onboarding mode the Continue button is ALWAYS pressable. An empty
    // input runs the recovery path (finds an existing username on the server
    // and dismisses the gate). A non-empty input must wait for availability
    // confirmation before the RPC fires.
    const continuePressable = mode === 'onboarding'
        ? !submitting && !recovering
        : canSubmit;

    const handleSubmit = useCallback(async () => {
        const trimmed = value.trim();
        if (!trimmed) {
            // Empty input in onboarding → attempt recovery instead of no-op.
            if (mode === 'onboarding') {
                setRecovering(true);
                const ok = await attemptRecover();
                setRecovering(false);
                if (!ok) {
                    setStatus({ kind: 'cooldown', message: 'Type a username (3–20 letters, numbers, underscores, or periods) and tap Continue.' });
                }
            }
            return;
        }
        // Non-empty but not yet validated as available → tell the user.
        if (status.kind !== 'available' && status.kind !== 'network_error') {
            // Wait for the debounced check; if it's idle, give a clear nudge.
            if (status.kind === 'empty' || status.kind === 'checking') return;
            // For taken/reserved/invalid, the StatusRow already tells the user.
            return;
        }
        setSubmitting(true);
        const res = await setUsernameRpc(trimmed);
        setSubmitting(false);
        if (res.ok) {
            await refreshProfile();
            onSuccess?.();
            return;
        }
        if (res.code === 'taken') {
            const ideas = suggestUsernames(trimmed, user?.id ?? 'anon');
            setStatus({ kind: 'taken', suggestions: ideas });
        } else if (res.code === 'reserved') {
            setStatus({ kind: 'reserved' });
        } else if (res.code === 'invalid') {
            setStatus({ kind: 'invalid', reason: 'bad_chars' });
        } else if (res.code === 'cooldown') {
            // A cooldown error PROVES the user has a username on the server.
            // In onboarding mode, this means the gate is mounted by mistake
            // (stale/missing client state). Refresh and dismiss so the user
            // isn't trapped here.
            if (mode === 'onboarding') {
                await refreshProfile();
                onSuccess?.();
                return;
            }
            setStatus({ kind: 'cooldown', message: res.message ?? 'You can change your username again in 7 days.' });
        } else {
            setStatus({ kind: 'network_error' });
        }
    }, [value, refreshProfile, onSuccess, user?.id, mode, status.kind, attemptRecover]);

    const handlePickSuggestion = useCallback((s: string) => setValue(s), []);

    return (
        <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.keyboardAvoider}
        >
            <View style={[styles.container, { paddingTop: insets.top + 24 }]}>
                <Text style={styles.heading}>{title ?? (mode === 'onboarding' ? 'Pick a username' : 'Change username')}</Text>
                <Text style={styles.subtext}>
                    This is how friends will find you on Stash AI. You can change it later, but only once every 7 days.
                </Text>

                <View style={styles.inputRow}>
                    <Text style={styles.prefix}>@</Text>
                    <TextInput
                        value={value}
                        onChangeText={setValue}
                        autoCapitalize="none"
                        autoCorrect={false}
                        maxLength={20}
                        placeholder="yourname"
                        placeholderTextColor="#6B7280"
                        style={styles.input}
                        accessibilityLabel="Username"
                        editable={!submitting}
                    />
                </View>

                <StatusRow status={status} onPickSuggestion={handlePickSuggestion} />

                <Pressable
                    onPress={handleSubmit}
                    disabled={!continuePressable}
                    style={[styles.continueBtn, !continuePressable && styles.continueBtnDisabled]}
                    accessibilityRole="button"
                    accessibilityLabel={mode === 'onboarding' ? 'Continue' : 'Save username'}
                >
                    {submitting || recovering ? <ActivityIndicator color="#000000" /> : (
                        <Text style={styles.continueText}>{mode === 'onboarding' ? 'Continue' : 'Save'}</Text>
                    )}
                </Pressable>

                {mode === 'change' && onCancel ? (
                    <Pressable onPress={onCancel} style={styles.cancelBtn} accessibilityRole="button" accessibilityLabel="Cancel">
                        <Text style={styles.cancelText}>Cancel</Text>
                    </Pressable>
                ) : null}

                {mode === 'onboarding' ? (
                    <Pressable
                        onPress={handleManualRecover}
                        disabled={recovering}
                        style={styles.recoverBtn}
                        accessibilityRole="button"
                        accessibilityLabel="I already have a username — refresh"
                    >
                        {recovering ? (
                            <ActivityIndicator color="#9CA3AF" size="small" />
                        ) : (
                            <Text style={styles.recoverText}>I already have a username — refresh</Text>
                        )}
                    </Pressable>
                ) : null}

                {mode === 'onboarding' && onSignOut ? (
                    <Pressable onPress={() => onSignOut()} style={styles.signOutBtn} accessibilityRole="button" accessibilityLabel="Sign out">
                        <Text style={styles.signOutText}>Sign out</Text>
                    </Pressable>
                ) : null}
            </View>
        </KeyboardAvoidingView>
    );
}

function StatusRow({ status, onPickSuggestion }: { status: Status; onPickSuggestion: (s: string) => void }) {
    if (status.kind === 'empty') {
        return <Text style={styles.statusMuted}>Choose something 3–20 chars</Text>;
    }
    if (status.kind === 'invalid') {
        return <Text style={styles.statusError}>{FORMAT_MESSAGES[status.reason]}</Text>;
    }
    if (status.kind === 'checking') {
        return (
            <View style={styles.statusRow}>
                <ActivityIndicator size="small" color="#9CA3AF" />
                <Text style={styles.statusMuted}>Checking…</Text>
            </View>
        );
    }
    if (status.kind === 'available') {
        return <Text style={styles.statusOk}>✓ Available</Text>;
    }
    if (status.kind === 'reserved') {
        return <Text style={styles.statusError}>That name is reserved — pick another</Text>;
    }
    if (status.kind === 'cooldown') {
        return <Text style={styles.statusError}>{status.message}</Text>;
    }
    if (status.kind === 'network_error') {
        return <Text style={styles.statusMuted}>Couldn't check availability — tap the button to try anyway</Text>;
    }
    // taken
    return (
        <View>
            <Text style={styles.statusError}>✗ Already taken</Text>
            <View style={styles.suggestionRow}>
                {status.suggestions.map((s) => (
                    <Pressable
                        key={s}
                        onPress={() => onPickSuggestion(s)}
                        style={styles.suggestionChip}
                        accessibilityRole="button"
                        accessibilityLabel={`Use suggestion ${s}`}
                    >
                        <Text style={styles.suggestionText}>{s}</Text>
                    </Pressable>
                ))}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    keyboardAvoider: {
        flex: 1,
    },
    container: {
        padding: 24,
        gap: 16,
        backgroundColor: '#0A0A0A',
        flex: 1,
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
        gap: 4,
    },
    prefix: {
        fontSize: 16,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
    input: {
        flex: 1,
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter_500Medium',
    },
    statusRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    statusMuted: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    statusOk: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    statusError: {
        fontSize: 13,
        color: '#EF4444',
        fontFamily: 'Inter_500Medium',
    },
    suggestionRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 8,
        flexWrap: 'wrap',
    },
    suggestionChip: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#10B981',
        backgroundColor: 'rgba(16,185,129,0.12)',
    },
    suggestionText: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    continueBtn: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        marginTop: 8,
    },
    continueBtnDisabled: {
        opacity: 0.5,
    },
    continueText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    cancelBtn: {
        alignItems: 'center',
        paddingVertical: 12,
    },
    cancelText: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
    recoverBtn: {
        alignItems: 'center',
        paddingVertical: 12,
        marginTop: 8,
    },
    recoverText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
        textDecorationLine: 'underline',
    },
    signOutBtn: {
        alignItems: 'center',
        paddingVertical: 12,
        marginTop: 'auto',
    },
    signOutText: {
        fontSize: 14,
        color: '#EF4444',
        fontFamily: 'Inter_500Medium',
    },
});
