/**
 * SpendingSkeleton — placeholder for the Spending tab (`app/(tabs)/spending.tsx`)
 * during true cold-load. Total tile + category rows + transactions list.
 */
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Skeleton, SkeletonCard } from '../Skeleton';

const BG = '#111827';
const SURFACE = '#1F2937';

export default function SpendingSkeleton() {
    return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            {/* Header */}
            <Skeleton width={140} height={22} style={{ marginBottom: 8 }} />
            <Skeleton width={100} height={14} dim style={{ marginBottom: 20 }} />

            {/* Total tile */}
            <View style={styles.totalCard}>
                <Skeleton width={100} height={14} dim />
                <Skeleton width={200} height={32} style={{ marginTop: 10 }} />
                <Skeleton width={160} height={14} dim style={{ marginTop: 8 }} />
            </View>

            {/* Categories */}
            <Skeleton width={120} height={18} style={{ marginBottom: 12 }} />
            {Array.from({ length: 4 }).map((_, i) => (
                <SkeletonCard key={`c${i}`} style={{ marginBottom: 10 }} />
            ))}

            {/* Transactions */}
            <Skeleton width={150} height={18} style={{ marginTop: 16, marginBottom: 12 }} />
            {Array.from({ length: 8 }).map((_, i) => (
                <SkeletonCard key={`t${i}`} style={{ marginBottom: 10 }} />
            ))}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    scroll: { flex: 1, backgroundColor: BG },
    content: { padding: 16, paddingBottom: 64 },
    totalCard: {
        backgroundColor: SURFACE,
        borderRadius: 20,
        padding: 20,
        marginBottom: 24,
        borderColor: '#222',
        borderWidth: 1,
    },
});
