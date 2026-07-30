import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import IncomeSourceChips from './IncomeSourceChips';
import { useTranslation } from '../context/LanguageContext';
import { useIncomeMode, type IncomeModeSurface } from '../hooks/useIncomeMode';
import type { IncomeSource } from '../lib/incomeMode';

const COLORS = {
    surface: '#111827',
    border: 'rgba(16,185,129,0.22)',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
};

interface Props {
    visible: boolean;
    onClose: () => void;
    /** Where this was opened from — becomes the `surface` prop on income_mode_changed. */
    surface: IncomeModeSurface;
    /** Called after a successful save. */
    onSaved?: () => void;
}

/**
 * The "How does money reach you?" sheet. Shared by the profile Income card and the
 * dashboard catch-up card so both edit the same thing through the same UI.
 */
export default function IncomeSourceSheet({ visible, onClose, surface, onSaved }: Props) {
    const { t } = useTranslation();
    const { incomeSources, setIncomeSources } = useIncomeMode();
    const [draft, setDraft] = useState<IncomeSource[]>(incomeSources);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(false);

    // Re-seed the draft from the saved value each time the sheet opens, so a
    // cancelled edit never leaks into the next one.
    useEffect(() => {
        if (visible) {
            setDraft(incomeSources);
            setError(false);
        }
    }, [visible, incomeSources]);

    const handleSave = async () => {
        if (draft.length === 0 || saving) return;
        setSaving(true);
        setError(false);
        try {
            const ok = await setIncomeSources(draft, surface);
            if (!ok) {
                setError(true);
                return;
            }
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
            onSaved?.();
            onClose();
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <Pressable style={styles.overlay} onPress={onClose}>
                {/* Swallow taps inside the sheet so they don't dismiss it. */}
                <Pressable style={styles.sheet} onPress={() => { }}>
                    <Text style={styles.title}>{t('income_mode_question_title')}</Text>
                    <Text style={styles.hint}>{t('income_mode_settings_hint')}</Text>

                    <View style={styles.chips}>
                        <IncomeSourceChips value={draft} onChange={setDraft} />
                    </View>

                    {error && <Text style={styles.error}>{t('income_mode_save_error')}</Text>}

                    <View style={styles.actions}>
                        <Pressable style={styles.cancelBtn} onPress={onClose} disabled={saving}>
                            <Text style={styles.cancelText}>{t('cancel')}</Text>
                        </Pressable>
                        <Pressable
                            style={[styles.saveBtn, (draft.length === 0 || saving) && styles.saveBtnDisabled]}
                            onPress={handleSave}
                            disabled={draft.length === 0 || saving}
                            testID="income-mode-save"
                        >
                            {saving
                                ? <ActivityIndicator color="#000000" />
                                : <Text style={styles.saveText}>{t('save')}</Text>}
                        </Pressable>
                    </View>
                </Pressable>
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
        backgroundColor: COLORS.surface,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 20,
        paddingBottom: 36,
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
    chips: {
        marginTop: 18,
    },
    error: {
        marginTop: 14,
        color: '#F87171',
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
    },
    actions: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 22,
    },
    cancelBtn: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#374151',
    },
    cancelText: {
        color: COLORS.textMuted,
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
    saveBtn: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.emerald,
    },
    saveBtnDisabled: {
        opacity: 0.45,
    },
    saveText: {
        color: '#000000',
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
});
