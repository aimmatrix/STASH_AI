// components/BankNameSheet.tsx
//
// One-time "Name your main account" bottom sheet. The manual balance was
// a hardcoded "Wallet"; this lets the user name the bank it actually tracks
// (quick-pick chips or free text) and the name replaces "Wallet" across the
// UI via lib/walletName.ts + useWalletDisplayName().
//
// Shown once from the dashboard (app/(tabs)/index.tsx) behind the same
// deferSecondaryPrompts() gate as the feature tour — never stacked over
// another overlay. Dismissible: closing without saving keeps the translated
// "Wallet" default forever (the seen-flag is stamped by the caller).
//
// NOTE (nested-modal gotcha): this sheet must never push a route — it only
// saves and closes.

import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { TextInput } from './TextInput';
import { useAuth } from '../context/AuthContext';
import { translateUiString } from '../lib/i18n/translationStore';
import { normalizeWalletName, saveWalletName, useWalletDisplayName, WALLET_NAME_MAX_LENGTH } from '../lib/walletName';

// Quick-pick banks — proper nouns, never translated.
const BANK_OPTIONS = ['Monzo', 'Barclays', 'Revolut', 'Lloyds', 'GTBank', 'Starling'] as const;

const COLORS = {
    panel: '#101b2a',
    border: 'rgba(16,185,129,0.22)',
    chipBg: '#1F2937',
    chipBorder: '#374151',
    chipSelectedBg: 'rgba(16,185,129,0.12)',
    chipSelectedBorder: 'rgba(16,185,129,0.35)',
    chipSelectedText: '#34d399',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10b981',
};

interface BankNameSheetProps {
    visible: boolean;
    /** Dismiss without saving (backdrop tap / "Not now"). */
    onClose: () => void;
    /** Called after a successful save with the saved name. */
    onSaved?: (name: string) => void;
}

export function BankNameSheet({ visible, onClose, onSaved }: BankNameSheetProps) {
    const { user } = useAuth();
    const savedName = useWalletDisplayName(user?.id);
    const [selectedBank, setSelectedBank] = useState<string | null>(null);
    const [customName, setCustomName] = useState('');
    const [saving, setSaving] = useState(false);

    // Re-seed on every open so a dismissed draft never leaks into the next one.
    useEffect(() => {
        if (visible) {
            setSelectedBank(null);
            setCustomName(savedName ?? '');
            setSaving(false);
        }
    // Only seed when opening, so a late name fetch cannot overwrite typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    // Free text wins over a chip; typing clears the chip so the active choice
    // is always the visible one.
    const chosenName = normalizeWalletName(customName) ?? selectedBank;
    const canSave = !saving && !!user?.id && !!chosenName;

    const handlePickBank = (bank: string) => {
        setSelectedBank(bank);
        setCustomName('');
    };

    const handleSave = async () => {
        if (!user?.id || !chosenName || saving) return;
        setSaving(true);
        try {
            // saveWalletName degrades internally (AsyncStorage fallback when the
            // profiles column isn't writable yet) — it never throws for that.
            const { name } = await saveWalletName(user.id, chosenName);
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
            if (name) onSaved?.(name);
            onClose();
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <Pressable style={styles.overlay} onPress={onClose} accessibilityLabel={translateUiString('Close')}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                    {/* Swallow taps inside the sheet so they don't dismiss it. */}
                    <Pressable style={styles.sheet} onPress={() => { }}>
                        <Text style={styles.title}>Name your main account</Text>
                        <Text style={styles.hint}>
                            Choose your bank or enter a name. Your balance and spending stay together in this account.
                        </Text>

                        <View style={styles.chipGrid}>
                            {BANK_OPTIONS.map((bank) => {
                                const selected = selectedBank === bank && !normalizeWalletName(customName);
                                return (
                                    <Pressable
                                        key={bank}
                                        onPress={() => handlePickBank(bank)}
                                        style={[styles.chip, selected && styles.chipSelected]}
                                        accessibilityRole="button"
                                        accessibilityLabel={bank}
                                        accessibilityState={{ selected }}
                                    >
                                        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                                            {bank}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>

                        <TextInput
                            value={customName}
                            onChangeText={setCustomName}
                            placeholder={translateUiString('Somewhere else…')}
                            placeholderTextColor="#666666"
                            style={styles.input}
                            maxLength={WALLET_NAME_MAX_LENGTH}
                            autoCapitalize="words"
                            autoCorrect={false}
                            returnKeyType="done"
                            onSubmitEditing={handleSave}
                        />

                        <Pressable
                            onPress={handleSave}
                            disabled={!canSave}
                            style={[styles.saveBtn, !canSave && styles.saveBtnDisabled]}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Save account name')}
                        >
                            {saving
                                ? <ActivityIndicator color="#000000" />
                                : <Text style={styles.saveText}>Save account name</Text>}
                        </Pressable>

                        <Pressable onPress={onClose} style={styles.dismissBtn} accessibilityRole="button">
                            <Text style={styles.dismissText}>Not now</Text>
                        </Pressable>

                        <Text style={styles.footerNote}>
                            You update this balance yourself. Add another account only when you need one.
                        </Text>
                    </Pressable>
                </KeyboardAvoidingView>
            </Pressable>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'flex-end',
    },
    sheet: {
        backgroundColor: COLORS.panel,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 20,
        paddingBottom: 32,
    },
    title: {
        color: COLORS.text,
        fontSize: 20,
        fontFamily: 'Inter_700Bold',
    },
    hint: {
        color: COLORS.textMuted,
        fontSize: 14,
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
        marginTop: 6,
    },
    chipGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginTop: 18,
    },
    chip: {
        // Two per row: 10px gap between columns inside the 20px-padded sheet.
        width: '48%',
        flexGrow: 1,
        height: 48,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: COLORS.chipBorder,
        backgroundColor: COLORS.chipBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    chipSelected: {
        backgroundColor: COLORS.chipSelectedBg,
        borderColor: COLORS.chipSelectedBorder,
    },
    chipText: {
        color: '#D1D5DB',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    chipTextSelected: {
        color: COLORS.chipSelectedText,
    },
    input: {
        marginTop: 14,
        backgroundColor: COLORS.chipBg,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.chipBorder,
        paddingHorizontal: 14,
        paddingVertical: 14,
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_500Medium',
    },
    saveBtn: {
        marginTop: 18,
        backgroundColor: COLORS.emerald,
        borderRadius: 14,
        paddingVertical: 15,
        alignItems: 'center',
        justifyContent: 'center',
    },
    saveBtnDisabled: {
        opacity: 0.45,
    },
    saveText: {
        color: '#000000',
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
    dismissBtn: {
        marginTop: 10,
        paddingVertical: 10,
        alignItems: 'center',
    },
    dismissText: {
        color: COLORS.textMuted,
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    footerNote: {
        marginTop: 8,
        color: '#6B7280',
        fontSize: 12,
        lineHeight: 17,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },
});
