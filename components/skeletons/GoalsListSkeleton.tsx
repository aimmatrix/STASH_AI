/**
 * GoalsListSkeleton — placeholder for `app/(tabs)/goals/index.tsx`.
 * Three goal cards with progress bar placeholders.
 */
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Skeleton, SkeletonCircle } from '../Skeleton';

const BG = '#111827';
const SURFACE = '#1F2937';

export default function GoalsListSkeleton() {
    return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            <Skeleton width={120} height={22} style={{ marginBottom: 6 }} />
            <Skeleton width={200} height={14} dim style={{ marginBottom: 20 }} />

            {Array.from({ length: 3 }).map((_, i) => (
                <View key={i} style={styles.card}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                        <SkeletonCircle size={40} />
                        <View style={{ marginLeft: 12, flex: 1 }}>
                            <Skeleton width="60%" height={16} />
                            <Skeleton width="40%" height={12} dim style={{ marginTop: 6 }} />
                        </View>
                    </View>
                    <Skeleton width="100%" height={10} radius={5} dim />
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
                        <Skeleton width={80} height={12} dim />
                        <Skeleton width={60} height={12} dim />
                    </View>
                </View>
            ))}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    scroll: { flex: 1, backgroundColor: BG },
    content: { padding: 16, paddingBottom: 64 },
    card: {
        backgroundColor: SURFACE,
        borderRadius: 20,
        padding: 16,
        marginBottom: 12,
        borderColor: '#222',
        borderWidth: 1,
    },
});
