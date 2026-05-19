/**
 * GoalDetailSkeleton — placeholder for `app/(tabs)/goals/[id].tsx`.
 * Header + progress ring placeholder + contributors list.
 */
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Skeleton, SkeletonCard, SkeletonCircle } from '../Skeleton';

const BG = '#111827';
const SURFACE = '#1F2937';

export default function GoalDetailSkeleton() {
    return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            {/* Title row */}
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 24 }}>
                <SkeletonCircle size={28} />
                <Skeleton width={160} height={22} style={{ marginLeft: 12 }} />
            </View>

            {/* Big ring placeholder */}
            <View style={styles.ringWrap}>
                <SkeletonCircle size={180} />
                <View style={styles.ringInner}>
                    <Skeleton width={100} height={26} />
                    <Skeleton width={70} height={12} dim style={{ marginTop: 6 }} />
                </View>
            </View>

            {/* Action row */}
            <View style={styles.actions}>
                <Skeleton width="48%" height={48} radius={12} />
                <Skeleton width="48%" height={48} radius={12} />
            </View>

            {/* Contributors */}
            <Skeleton width={140} height={18} style={{ marginBottom: 12 }} />
            {Array.from({ length: 4 }).map((_, i) => (
                <SkeletonCard key={i} style={{ marginBottom: 10 }} />
            ))}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    scroll: { flex: 1, backgroundColor: BG },
    content: { padding: 16, paddingBottom: 64 },
    ringWrap: { alignItems: 'center', justifyContent: 'center', marginBottom: 24, position: 'relative' },
    ringInner: { position: 'absolute', alignItems: 'center' },
    actions: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 24 },
});
