// components/ChangeNameSheet.tsx
//
// Half-sheet for editing the signed-in user's full name from the Personal
// details screen. Modeled on ChangeNicknameSheet (pageSheet modal, #0A0A0A bg,
// Close top-right, KeyboardAvoidingView wrapper) but writes profiles.full_name
// directly — full_name already carries a column-level UPDATE grant (verified
// live, no migration needed) and has no 7-day cooldown, unlike username and
// nickname.
//
// All copy goes through components/Text + components/TextInput, which
// auto-translate source-English strings (constants/i18n/supplementalStrings).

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
    currentFullName: string | null;
    /** Called with the new value right after a successful save — AuthContext
     *  doesn't carry full_name, so the Personal details screen updates its
     *  own local copy instead of relying on refreshProfile() for this field. */
    onSaved?: (fullName: string) => void;
}

const MIN_LENGTH = 1;
const MAX_LENGTH = 60;

export function ChangeNameSheet({ visible, onClose, currentFullName, onSaved }: Props) {
    const { user, refreshProfile } = useAuth();

    const [value, setValue] = useState<string>(currentFullName ?? '');
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    // Keep input in sync when the sheet re-opens with a fresh value.
    React.useEffect(() => {
        if (visible) {
            setValue(currentFullName ?? '');
            setErrorMsg(null);
        }
    }, [visible, currentFullName]);

    const handleSave = useCallback(async () => {
        if (submitting) return;
        if (!user?.id) {
            setErrorMsg('You need to be signed in.');
            return;
        }
        const trimmed = value.trim();
        if (trimmed.length < MIN_LENGTH || trimmed.length > MAX_LENGTH) {
            setErrorMsg('Name must be 1–60 characters.');
            return;
        }
        setSubmitting(true);
        setErrorMsg(null);
        // try/finally is mandatory: supabase-js can throw (not just return
        // {error}) on transport failures, and a thrown error would otherwise
        // leave `submitting` stuck true and wedge the Save button.
        try {
            const { error } = await supabase
                .from('profiles')
                .update({ full_name: trimmed })
                .eq('id', user.id);
            if (error) {
                setErrorMsg(error.message || 'Could not update name. Please try again.');
                return;
            }
            await refreshProfile();
            onSaved?.(trimmed);
            onClose();
        } catch (e) {
            setErrorMsg(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
        } finally {
            setSubmitting(false);
        }
    }, [value, submitting, user?.id, refreshProfile, onSaved, onClose]);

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

                    <View style={styles.formBox}>
                        <Text style={styles.heading}>Change name</Text>
                        <Text style={styles.subtext}>
                            This is the name shown on your profile and in shared goals.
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
                                maxLength={MAX_LENGTH}
                                placeholder="Your full name"
                                placeholderTextColor="#6B7280"
                                style={styles.input}
                                accessibilityLabel="Full name"
                                editable={!submitting}
                                returnKeyType="done"
                                onSubmitEditing={handleSave}
                            />
                        </View>

                        {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : (
                            <Text style={styles.mutedText}>1–60 characters.</Text>
                        )}

                        <Pressable
                            onPress={handleSave}
                            disabled={submitting}
                            style={[styles.primaryBtn, submitting && styles.btnDisabled]}
                            accessibilityRole="button"
                            accessibilityLabel="Save name"
                        >
                            {submitting ? (
                                <ActivityIndicator color="#000000" />
                            ) : (
                                <Text style={styles.primaryBtnText}>Save</Text>
                            )}
                        </Pressable>
                    </View>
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
