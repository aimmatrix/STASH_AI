// components/ChangeNicknameSheet.tsx
//
// Half-sheet shown from the Profile screen for editing the user's nickname.
// Mirrors ChangeUsernameSheet visually (dark bg, emerald accents, pageSheet
// presentation) but talks to the `set_nickname` RPC. If the user is still
// inside the 7-day cooldown, renders a read-only summary with the unlock
// date instead of the form.
//
// Server response shape (mirrors set_username):
//   { ok: bool, code?: string, message?: string, retry_after?: ISO }
// Failure codes: 'cooldown' | 'invalid_length' | 'invalid_chars'
//                | 'inappropriate' | 'unauthenticated'

import React, { useCallback, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

interface Props {
    visible: boolean;
    onClose: () => void;
    currentNickname: string | null;
    /** ISO string of when the cooldown ends (null = no cooldown active). */
    cooldownUnlocksAt: string | null;
}

interface SetNicknameResult {
    ok: boolean;
    code?: string;
    message?: string;
    retry_after?: string;
}

const ERROR_MESSAGES: Record<string, string> = {
    cooldown: 'You can change your nickname again in 7 days.',
    invalid_length: 'Nickname must be 2–30 characters.',
    invalid_chars: 'That nickname contains characters that aren\'t allowed.',
    inappropriate: 'Please choose a different nickname.',
    unauthenticated: 'You need to be signed in.',
};

function formatUnlockDate(iso: string): string {
    try {
        const d = new Date(iso);
        return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
        return iso;
    }
}

export function ChangeNicknameSheet({ visible, onClose, currentNickname, cooldownUnlocksAt }: Props) {
    const { refreshProfile } = useAuth();
    const inCooldown = !!cooldownUnlocksAt && new Date(cooldownUnlocksAt).getTime() > Date.now();

    const [value, setValue] = useState<string>(currentNickname ?? '');
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    // Keep input in sync when the sheet re-opens with a fresh value.
    React.useEffect(() => {
        if (visible) {
            setValue(currentNickname ?? '');
            setErrorMsg(null);
        }
    }, [visible, currentNickname]);

    const callSetNickname = useCallback(
        async (payload: string): Promise<SetNicknameResult> => {
            try {
                const { data, error } = await supabase.rpc('set_nickname', { p_nickname: payload });
                if (error) {
                    return { ok: false, code: 'network_error', message: error.message };
                }
                return (data as SetNicknameResult) ?? { ok: false };
            } catch (e) {
                return { ok: false, code: 'network_error', message: e instanceof Error ? e.message : 'Network error' };
            }
        },
        [],
    );

    const handleClear = useCallback(async () => {
        if (submitting) return;
        setSubmitting(true);
        setErrorMsg(null);
        const res = await callSetNickname('');
        setSubmitting(false);
        if (res.ok) {
            await refreshProfile();
            onClose();
            return;
        }
        const msg = (res.code && ERROR_MESSAGES[res.code]) || res.message || 'Could not clear nickname.';
        setErrorMsg(msg);
    }, [submitting, callSetNickname, refreshProfile, onClose]);

    const handleSave = useCallback(async () => {
        if (submitting) return;
        const trimmed = value.trim();
        // Empty submit → treat as "clear" so the helper is forgiving.
        if (!trimmed) {
            await handleClear();
            return;
        }
        setSubmitting(true);
        setErrorMsg(null);
        const res = await callSetNickname(trimmed);
        setSubmitting(false);
        if (res.ok) {
            await refreshProfile();
            onClose();
            return;
        }
        const msg = (res.code && ERROR_MESSAGES[res.code]) || res.message || 'Could not update nickname. Please try again.';
        setErrorMsg(msg);
    }, [value, submitting, callSetNickname, refreshProfile, onClose, handleClear]);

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
                            <Text style={styles.closeText}>Close</Text>
                        </Pressable>
                    </View>

                    {inCooldown ? (
                        <View style={styles.cooldownBox}>
                            <Text style={styles.heading}>Nickname</Text>
                            <Text style={styles.currentNickname}>{currentNickname || '—'}</Text>
                            <Text style={styles.cooldownText}>
                                You can change your nickname again on {formatUnlockDate(cooldownUnlocksAt!)}.
                            </Text>
                        </View>
                    ) : (
                        <View style={styles.formBox}>
                            <Text style={styles.heading}>Change nickname</Text>
                            <Text style={styles.subtext}>
                                Your nickname is how friends will see you in chats and shared goals. You can change it again every 7 days.
                            </Text>

                            <View style={styles.inputRow}>
                                <TextInput
                                    value={value}
                                    onChangeText={(t) => {
                                        setValue(t);
                                        if (errorMsg) setErrorMsg(null);
                                    }}
                                    autoCapitalize="words"
                                    autoCorrect={false}
                                    maxLength={30}
                                    placeholder="Your nickname"
                                    placeholderTextColor="#6B7280"
                                    style={styles.input}
                                    accessibilityLabel="Nickname"
                                    editable={!submitting}
                                    returnKeyType="done"
                                    onSubmitEditing={handleSave}
                                />
                            </View>

                            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : (
                                <Text style={styles.mutedText}>2–30 characters.</Text>
                            )}

                            <Pressable
                                onPress={handleSave}
                                disabled={submitting}
                                style={[styles.primaryBtn, submitting && styles.btnDisabled]}
                                accessibilityRole="button"
                                accessibilityLabel="Save nickname"
                            >
                                {submitting ? (
                                    <ActivityIndicator color="#000000" />
                                ) : (
                                    <Text style={styles.primaryBtnText}>Save</Text>
                                )}
                            </Pressable>

                            {currentNickname ? (
                                <Pressable
                                    onPress={handleClear}
                                    disabled={submitting}
                                    style={[styles.clearBtn, submitting && styles.btnDisabled]}
                                    accessibilityRole="button"
                                    accessibilityLabel="Clear nickname"
                                >
                                    <Text style={styles.clearBtnText}>Clear nickname</Text>
                                </Pressable>
                            ) : null}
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
    cooldownBox: {
        padding: 24,
        gap: 12,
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
    currentNickname: {
        fontSize: 18,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    cooldownText: {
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
    clearBtn: {
        alignItems: 'center',
        paddingVertical: 12,
    },
    clearBtnText: {
        fontSize: 14,
        color: '#EF4444',
        fontFamily: 'Inter_500Medium',
    },
    btnDisabled: {
        opacity: 0.5,
    },
});
