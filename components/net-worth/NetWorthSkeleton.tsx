/**
 * NetWorthSkeleton — placeholder for the Net Worth hub during cold load.
 */
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { colors, maxContentWidth } from '../../constants/designTokens';
import { Skeleton, SkeletonCard } from '../Skeleton';

export default function NetWorthSkeleton() {
    return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            <Skeleton width={140} height={14} dim style={{ marginBottom: 10 }} />
            <Skeleton width={240} height={40} style={{ marginBottom: 8 }} />
            <Skeleton width="90%" height={14} dim style={{ marginBottom: 6 }} />
            <Skeleton width="70%" height={14} dim style={{ marginBottom: 20 }} />

            <View style={styles.rangeRow}>
                <Skeleton width={72} height={36} radius={8} />
                <Skeleton width={72} height={36} radius={8} />
                <Skeleton width={72} height={36} radius={8} />
            </View>

            <Skeleton width={120} height={16} style={{ marginBottom: 12 }} />
            <Skeleton width="100%" height={14} dim style={{ marginBottom: 16 }} />

            <Skeleton width="100%" height={180} radius={12} style={{ marginBottom: 24 }} />

            <SkeletonCard style={{ marginBottom: 16 }} />
            <Skeleton width={100} height={16} style={{ marginBottom: 12 }} />
            {Array.from({ length: 3 }).map((_, i) => (
                <SkeletonCard key={i} style={{ marginBottom: 10 }} />
            ))}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    scroll: { flex: 1, backgroundColor: colors.bg },
    content: {
        paddingHorizontal: 16,
        paddingBottom: 32,
        width: '100%',
        maxWidth: maxContentWidth,
        alignSelf: 'center',
    },
    rangeRow: { flexDirection: 'row', gap: 8, marginBottom: 24 },
});
