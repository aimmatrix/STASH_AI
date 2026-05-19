/**
 * ProfileSkeleton — placeholder for the Profile tab (`app/(tabs)/profile.tsx`)
 * during true cold-load. Avatar header + meta lines + settings rows.
 */
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Skeleton, SkeletonCircle } from '../Skeleton';

const BG = '#111827';
const SURFACE = '#1F2937';

export default function ProfileSkeleton() {
    return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            {/* Avatar + meta */}
            <View style={styles.header}>
                <SkeletonCircle size={72} />
                <View style={{ flex: 1, marginLeft: 16 }}>
                    <Skeleton width={160} height={20} />
                    <Skeleton width={120} height={14} dim style={{ marginTop: 8 }} />
                    <Skeleton width={80} height={12} dim style={{ marginTop: 6 }} />
                </View>
            </View>

            {/* Settings sections */}
            <View style={styles.section}>
                {Array.from({ length: 6 }).map((_, i) => (
                    <View key={i} style={[styles.row, i < 5 && styles.rowBorder]}>
                        <Skeleton width={140} height={14} />
                        <Skeleton width={60} height={12} dim />
                    </View>
                ))}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    scroll: { flex: 1, backgroundColor: BG },
    content: { padding: 16, paddingBottom: 64 },
    header: { flexDirection: 'row', alignItems: 'center', marginBottom: 24 },
    section: {
        backgroundColor: SURFACE,
        borderRadius: 16,
        paddingHorizontal: 16,
        borderColor: '#222',
        borderWidth: 1,
    },
    row: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 16,
    },
    rowBorder: { borderBottomWidth: 1, borderBottomColor: '#222' },
});
