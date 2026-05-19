/**
 * CashflowSkeleton — placeholder for the Cashflow Hub (`app/cashflow.tsx`)
 * during true cold-load. Mirrors header amount, bar-chart area, category list.
 */
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Skeleton, SkeletonCard } from '../Skeleton';

const BG = '#111827';
const SURFACE = '#1F2937';

export default function CashflowSkeleton() {
    return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            {/* Header amount */}
            <Skeleton width={120} height={14} dim style={{ marginBottom: 8 }} />
            <Skeleton width={220} height={36} style={{ marginBottom: 4 }} />
            <Skeleton width={160} height={14} dim style={{ marginBottom: 20 }} />

            {/* Chart placeholder */}
            <View style={styles.chartCard}>
                <Skeleton width="60%" height={16} dim />
                <Skeleton width="100%" height={180} radius={12} style={{ marginTop: 16 }} />
            </View>

            {/* Categories */}
            <Skeleton width={140} height={18} style={{ marginBottom: 12 }} />
            {Array.from({ length: 6 }).map((_, i) => (
                <SkeletonCard key={i} style={{ marginBottom: 10 }} />
            ))}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    scroll: { flex: 1, backgroundColor: BG },
    content: { padding: 16, paddingBottom: 64 },
    chartCard: {
        backgroundColor: SURFACE,
        borderRadius: 20,
        padding: 16,
        marginBottom: 24,
        borderColor: '#222',
        borderWidth: 1,
    },
});
