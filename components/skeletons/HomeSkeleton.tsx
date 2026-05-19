/**
 * HomeSkeleton — placeholder for the Home dashboard (`app/(tabs)/index.tsx`)
 * during true cold-load. Mirrors the real layout: greeting, balance card,
 * three stat tiles row, recent-transactions list.
 */
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Skeleton, SkeletonCard, SkeletonCircle } from '../Skeleton';

const BG = '#111827';
const SURFACE = '#1F2937';

export default function HomeSkeleton() {
    return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            {/* Greeting row */}
            <View style={styles.greetingRow}>
                <View style={{ flex: 1 }}>
                    <Skeleton width={180} height={22} />
                    <Skeleton width={120} height={14} dim style={{ marginTop: 8 }} />
                </View>
                <SkeletonCircle size={40} />
            </View>

            {/* Balance card */}
            <View style={styles.balanceCard}>
                <Skeleton width={100} height={12} dim />
                <Skeleton width={180} height={32} style={{ marginTop: 10 }} />
                <Skeleton width={140} height={14} dim style={{ marginTop: 8 }} />
            </View>

            {/* Stat tiles row */}
            <View style={styles.statRow}>
                <View style={styles.statTile}>
                    <Skeleton width={50} height={12} dim />
                    <Skeleton width={70} height={20} style={{ marginTop: 8 }} />
                </View>
                <View style={styles.statTile}>
                    <Skeleton width={50} height={12} dim />
                    <Skeleton width={70} height={20} style={{ marginTop: 8 }} />
                </View>
                <View style={styles.statTile}>
                    <Skeleton width={50} height={12} dim />
                    <Skeleton width={70} height={20} style={{ marginTop: 8 }} />
                </View>
            </View>

            {/* Transactions list */}
            <Skeleton width={140} height={18} style={{ marginTop: 8, marginBottom: 12 }} />
            {Array.from({ length: 5 }).map((_, i) => (
                <SkeletonCard key={i} style={{ marginBottom: 10 }} />
            ))}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    scroll: { flex: 1, backgroundColor: BG },
    content: { padding: 16, paddingBottom: 64 },
    greetingRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
    balanceCard: {
        backgroundColor: SURFACE,
        borderRadius: 20,
        padding: 20,
        marginBottom: 16,
        borderColor: '#222',
        borderWidth: 1,
    },
    statRow: { flexDirection: 'row', gap: 10, marginBottom: 24 },
    statTile: {
        flex: 1,
        backgroundColor: SURFACE,
        borderRadius: 16,
        padding: 14,
        borderColor: '#222',
        borderWidth: 1,
    },
});
