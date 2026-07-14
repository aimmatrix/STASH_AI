/**
 * FriendsListSkeleton — placeholder for `app/(tabs)/friends.tsx` list area.
 * Mirrors friend card rows while the overview fetch resolves.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Skeleton, SkeletonCircle } from '../Skeleton';

const SURFACE = '#1F2937';

interface FriendsListSkeletonProps {
    rows?: number;
    testID?: string;
}

export default function FriendsListSkeleton({ rows = 3, testID }: FriendsListSkeletonProps) {
    return (
        <View style={styles.wrap} testID={testID} accessibilityRole="progressbar" accessibilityLabel="Loading friends">
            {Array.from({ length: rows }).map((_, i) => (
                <View key={i} style={styles.card}>
                    <View style={styles.cardRow}>
                        <SkeletonCircle size={40} />
                        <View style={{ flex: 1 }}>
                            <Skeleton width="55%" height={16} />
                            <Skeleton width="35%" height={12} dim style={{ marginTop: 8 }} />
                        </View>
                        <Skeleton width={32} height={32} radius={16} dim />
                    </View>
                </View>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { gap: 12 },
    card: {
        backgroundColor: SURFACE,
        borderRadius: 16,
        padding: 16,
    },
    cardRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
});
