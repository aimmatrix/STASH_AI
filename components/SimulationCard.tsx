import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
// Shared dark-surface palette — see the note in PotBottomSheet.
import { C } from './chat/chatTokens';

// These props match the JSON structure Atlas will return
interface SimulationProps {
    is_affordable: boolean;
    impact_summary: string;
    suggested_action: string;
    onActionPress: () => void;
}

export const SimulationCard = ({ is_affordable, impact_summary, suggested_action, onActionPress }: SimulationProps) => {
    // Emerald Green for "Yes", Crimson Red for "No/Warning"
    const statusColor = is_affordable ? '#10B981' : '#EF4444';

    return (
        <View style={[styles.cardContainer, { borderColor: statusColor }]}>
            <View style={styles.header}>
                <Text style={[styles.statusTitle, { color: statusColor }]}>
                    {is_affordable ? '✅ Forecast: Cleared' : '⚠️ Hypothetical shortfall'}
                </Text>
            </View>

            <Text style={styles.impactText}>{impact_summary}</Text>

            {/* The actionable button right inside the chat */}
            <Pressable
                style={styles.actionButton}
                onPress={onActionPress}
                accessibilityRole="button"
                accessibilityLabel={suggested_action}
            >
                <Text style={styles.actionText}>{suggested_action}</Text>
            </Pressable>
        </View>
    );
};

const styles = StyleSheet.create({
    cardContainer: {
        backgroundColor: C.aiBubble,
        borderRadius: 12,
        borderWidth: 1,
        padding: 16,
        marginVertical: 8,
        width: '85%', // Keeps it looking like a chat bubble
        alignSelf: 'flex-start',
    },
    header: {
        borderBottomWidth: 1,
        borderBottomColor: '#333',
        paddingBottom: 8,
        marginBottom: 12,
    },
    statusTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        letterSpacing: 0.5,
    },
    impactText: {
        color: C.onOther,
        fontSize: 14,
        lineHeight: 22,
        marginBottom: 16,
    },
    actionButton: {
        backgroundColor: 'rgba(148,163,184,0.08)',
        paddingVertical: 12,
        borderRadius: 8,
        alignItems: 'center',
    },
    actionText: {
        color: C.onSurface,
        fontWeight: '600',
        fontSize: 14,
    },
});
