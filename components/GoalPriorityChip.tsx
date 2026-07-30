// components/GoalPriorityChip.tsx
//
// The at-a-glance priority marker on a goal card.
//
// Deliberately asymmetric: HIGH gets a labelled 🔥 chip, MEDIUM gets a bare dot,
// LOW renders nothing at all. Badging every card would make the signal
// worthless — the list already sorts by priority, so the chip only needs to
// call out the goals that get first claim on the user's money.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { useTranslation } from '../context/LanguageContext';
import type { GoalPriority } from '../lib/goalPriority';

interface Props {
    priority: GoalPriority | undefined;
    /** Hide the "High" word and render just the flame (tight rows). */
    compact?: boolean;
}

export function GoalPriorityChip({ priority, compact = false }: Props) {
    const { t } = useTranslation();

    if (priority === 'high') {
        return (
            <View
                style={styles.chip}
                accessible
                accessibilityRole="text"
                accessibilityLabel={`${t('goal_priority_label')}: ${t('goal_priority_high')}`}
            >
                <Text style={styles.flame} translate={false}>🔥</Text>
                {!compact && <Text style={styles.chipText}>{t('goal_priority_high')}</Text>}
            </View>
        );
    }

    if (priority === 'medium') {
        return (
            <View
                style={styles.dotWrap}
                accessible
                accessibilityRole="text"
                accessibilityLabel={`${t('goal_priority_label')}: ${t('goal_priority_medium')}`}
            >
                <View style={styles.dot} />
            </View>
        );
    }

    // Low (and anything unresolved) shows nothing — see the note above.
    return null;
}

const styles = StyleSheet.create({
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 7,
        paddingVertical: 3,
        borderRadius: 999,
        backgroundColor: 'rgba(249, 115, 22, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(249, 115, 22, 0.32)',
    },
    flame: {
        fontSize: 10,
        lineHeight: 14,
    },
    chipText: {
        color: '#FB923C',
        fontSize: 11,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    dotWrap: {
        paddingHorizontal: 4,
        justifyContent: 'center',
    },
    dot: {
        width: 5,
        height: 5,
        borderRadius: 3,
        backgroundColor: '#6C7E8C',
    },
});
