// components/GoalPrioritySelector.tsx
//
// The 🔥 High · ⚖️ Medium · 🌱 Low segmented control. Used on both goal-detail
// variants (the new-goal form sets priority quietly from the date), so the control (and its one-line
// explanation of what priority actually DOES) reads identically everywhere.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useTranslation } from '../context/LanguageContext';
import { GOAL_PRIORITIES, GOAL_PRIORITY_EMOJI, type GoalPriority } from '../lib/goalPriority';

interface Props {
    value: GoalPriority;
    onChange: (priority: GoalPriority) => void;
    /** Set false on the detail screen, where a section header already labels it. */
    showLabel?: boolean;
    showHint?: boolean;
    /** One extra quiet line under the hint (e.g. "Only you see this" on shared goals). */
    note?: string;
    disabled?: boolean;
}

const LABEL_KEY = {
    high: 'goal_priority_high',
    medium: 'goal_priority_medium',
    low: 'goal_priority_low',
} as const;

export function GoalPrioritySelector({
    value,
    onChange,
    showLabel = true,
    showHint = true,
    note,
    disabled = false,
}: Props) {
    const { t } = useTranslation();

    return (
        <View>
            {showLabel && <Text style={styles.label}>{t('goal_priority_label')}</Text>}

            <View style={styles.segments} accessibilityRole="radiogroup">
                {GOAL_PRIORITIES.map((priority) => {
                    const selected = value === priority;
                    return (
                        <Pressable
                            key={priority}
                            style={({ pressed }) => [
                                styles.segment,
                                selected && styles.segmentSelected,
                                pressed && !disabled && styles.segmentPressed,
                                disabled && styles.segmentDisabled,
                            ]}
                            onPress={() => { if (!disabled) onChange(priority); }}
                            disabled={disabled}
                            accessible
                            accessibilityRole="radio"
                            accessibilityState={{ selected, disabled }}
                            accessibilityLabel={t(LABEL_KEY[priority])}
                        >
                            <Text style={styles.segmentEmoji} translate={false}>
                                {GOAL_PRIORITY_EMOJI[priority]}
                            </Text>
                            <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
                                {t(LABEL_KEY[priority])}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>

            {showHint && <Text style={styles.hint}>{t('goal_priority_hint')}</Text>}
            {note ? <Text style={styles.hint}>{note}</Text> : null}
        </View>
    );
}

const styles = StyleSheet.create({
    label: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 8,
    },
    segments: {
        flexDirection: 'row',
        gap: 8,
    },
    segment: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 12,
        paddingHorizontal: 6,
        borderRadius: 12,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
    },
    segmentSelected: {
        backgroundColor: 'rgba(16, 185, 129, 0.14)',
        borderColor: '#10B981',
    },
    segmentPressed: {
        opacity: 0.75,
    },
    segmentDisabled: {
        opacity: 0.5,
    },
    segmentEmoji: {
        fontSize: 14,
    },
    segmentText: {
        color: '#9CA3AF',
        fontSize: 13,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    segmentTextSelected: {
        color: '#FFFFFF',
    },
    hint: {
        color: '#9CA3AF',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        lineHeight: 17,
        marginTop: 8,
    },
});
