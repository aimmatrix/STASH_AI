/**
 * GoalsListSkeleton — placeholder for `app/(tabs)/goals/index.tsx`.
 *
 * Mirrors the simplified GoalProgressCard: emoji tile + name + percentage, an
 * 8px bar, and the amounts row with the `+` button. Keep in step with
 * GoalProgressCard so the swap from skeleton to real card doesn't shift the
 * page.
 */
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Skeleton } from '../Skeleton';
import { Text } from '../Text';
import { GOAL_CARD_TOKENS } from '../GoalProgressCard';

const BG = '#0B1219';

export default function GoalsListSkeleton() {
    return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            <Text style={styles.title}>Your goals</Text>

            {Array.from({ length: 3 }).map((_, i) => (
                <View key={i} style={styles.card}>
                    <View style={styles.identityRow}>
                        <Skeleton width={42} height={42} radius={12} />
                        <View style={styles.identityText}>
                            <Skeleton width="58%" height={14} radius={6} />
                        </View>
                        <Skeleton width={42} height={20} radius={6} />
                    </View>

                    <Skeleton width="100%" height={8} radius={999} style={styles.bar} />

                    <View style={styles.amountsRow}>
                        <Skeleton width={130} height={15} radius={6} />
                        <Skeleton width={44} height={44} radius={12} dim />
                    </View>
                </View>
            ))}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    scroll: { flex: 1, backgroundColor: BG },
    content: { paddingHorizontal: 18, paddingTop: 20, paddingBottom: 64 },
    title: {
        fontSize: 27,
        letterSpacing: -0.4,
        color: '#F3F8FB',
        marginBottom: 20,
        fontFamily: 'Inter_800ExtraBold',
    },
    card: {
        backgroundColor: GOAL_CARD_TOKENS.surface,
        borderRadius: GOAL_CARD_TOKENS.radius,
        padding: GOAL_CARD_TOKENS.padding,
        marginBottom: 14,
        borderColor: GOAL_CARD_TOKENS.border,
        borderWidth: 1,
    },
    identityRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    identityText: { flex: 1 },
    bar: { marginTop: 14, marginBottom: 12 },
    amountsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
