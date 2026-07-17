// components/RetentionPicker.tsx
//
// Subtle "auto-archive when complete" retention picker rendered inline on the
// goal detail screen. The picker itself is a centred modal with 5 options that
// mirror the values accepted by the `set_goal_retention` RPC.
//
// Valid values:
//   7   → "1 week"
//   30  → "30 days" (default)
//   90  → "90 days"
//   365 → "1 year"
//   null → "Forever"
//
// The server-side daily pg_cron sweep (`sweep_completed_goals`, 03:15 UTC)
// hard-deletes top-level goals that finished more than `retention_after_completion_days`
// ago. The chat journal cascades with the goal — that is expected.

import React from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { Check, ChevronRight } from 'lucide-react-native';
import {
    formatRetentionLabel,
    RETENTION_OPTIONS,
    type RetentionDays,
} from '../lib/goals';

interface InlineRowProps {
    currentValue: RetentionDays;
    onPress: () => void;
    /** When false the row renders nothing. Non-owners of shared goals never see it. */
    ownerOnly: boolean;
}

/**
 * Subtle inline row that displays the current retention value and opens the
 * picker on tap. Designed to sit beneath the progress card.
 */
export function RetentionInlineRow({ currentValue, onPress, ownerOnly }: InlineRowProps) {
    if (!ownerOnly) return null;

    return (
        <Pressable
            onPress={onPress}
            style={({ pressed }) => [styles.inlineRow, pressed && styles.inlineRowPressed]}
            accessibilityRole="button"
            accessibilityLabel="Change auto-archive setting"
            accessibilityHint="Opens a picker to choose when this goal is auto-archived after completion"
            hitSlop={6}
        >
            <Text style={styles.inlineLabel}>Auto-archive when complete</Text>
            <View style={styles.inlineValueRow}>
                <Text style={styles.inlineValue}>{formatRetentionLabel(currentValue)}</Text>
                <ChevronRight color="#6B7280" size={14} />
            </View>
        </Pressable>
    );
}

interface PickerProps {
    visible: boolean;
    currentValue: RetentionDays;
    onSelect: (value: RetentionDays) => void;
    onClose: () => void;
}

/**
 * Modal picker presenting the 5 retention options. The selected value is
 * marked with a check. Tapping outside or pressing back closes without change.
 */
export function RetentionPickerModal({ visible, currentValue, onSelect, onClose }: PickerProps) {
    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={onClose}
        >
            <Pressable style={() => styles.backdrop} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={onClose}>
                {/* Inner pressable swallows taps so the sheet itself doesn't dismiss. */}
                <Pressable style={styles.sheet} onPress={() => {}}>
                    <Text style={styles.sheetTitle}>Auto-archive when complete</Text>
                    <Text style={styles.sheetSubtitle}>
                        Completed goals are removed automatically after this period.
                        Choose &quot;Forever&quot; to keep it indefinitely.
                    </Text>

                    <View style={styles.optionsList}>
                        {RETENTION_OPTIONS.map((opt) => {
                            const selected = opt.value === currentValue;
                            return (
                                <Pressable
                                    key={String(opt.value ?? 'forever')}
                                    onPress={() => onSelect(opt.value)}
                                    style={({ pressed }) => [
                                        styles.optionRow,
                                        selected && styles.optionRowSelected,
                                        pressed && styles.optionRowPressed,
                                    ]}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected }}
                                    accessibilityLabel={opt.label}
                                >
                                    <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>
                                        {opt.label}
                                    </Text>
                                    {selected && <Check color="#10B981" size={18} />}
                                </Pressable>
                            );
                        })}
                    </View>

                    <Pressable
                        onPress={onClose}
                        style={({ pressed }) => [styles.cancelBtn, pressed && styles.cancelBtnPressed]}
                        accessibilityRole="button"
                        accessibilityLabel="Cancel"
                    >
                        <Text style={styles.cancelText}>Cancel</Text>
                    </Pressable>
                </Pressable>
            </Pressable>
        </Modal>
    );
}

const styles = StyleSheet.create({
    // Inline row beneath the progress card
    inlineRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 4,
        paddingVertical: 6,
    },
    inlineRowPressed: {
        opacity: 0.7,
    },
    inlineLabel: {
        fontSize: 12,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
    },
    inlineValueRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
    },
    inlineValue: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
    // Modal picker
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    sheet: {
        width: '100%',
        maxWidth: 360,
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 20,
        gap: 14,
        borderWidth: 1,
        borderColor: '#374151',
    },
    sheetTitle: {
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    sheetSubtitle: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 18,
    },
    optionsList: {
        gap: 2,
    },
    optionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: 10,
        backgroundColor: '#111827',
    },
    optionRowSelected: {
        backgroundColor: '#10B98120',
        borderWidth: 1,
        borderColor: '#10B98140',
    },
    optionRowPressed: {
        opacity: 0.75,
    },
    optionLabel: {
        fontSize: 14,
        color: '#E5E7EB',
        fontFamily: 'Inter_500Medium',
    },
    optionLabelSelected: {
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    cancelBtn: {
        alignItems: 'center',
        paddingVertical: 10,
        marginTop: 4,
    },
    cancelBtnPressed: {
        opacity: 0.7,
    },
    cancelText: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
});
