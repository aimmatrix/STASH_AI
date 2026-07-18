/**
 * JournalSkeleton — placeholder for `app/goal-journal/[id].tsx`'s initial
 * load. Mirrors GoalDetailSkeleton's visual pattern: a few pulsing
 * placeholder rows shaped like journal blocks instead of a bare spinner.
 */
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Skeleton } from '../Skeleton';

const BG = '#0B0F19';

export default function JournalSkeleton() {
    return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            {/* Text block */}
            <Skeleton width="94%" height={16} style={{ marginBottom: 10 }} />
            <Skeleton width="80%" height={16} style={{ marginBottom: 24 }} />

            {/* Bullet list block */}
            <View style={styles.row}>
                <Skeleton width={6} height={6} radius={3} style={{ marginTop: 8, marginRight: 10 }} />
                <Skeleton width="70%" height={16} />
            </View>
            <View style={styles.row}>
                <Skeleton width={6} height={6} radius={3} style={{ marginTop: 8, marginRight: 10 }} />
                <Skeleton width="60%" height={16} />
            </View>

            {/* File/attachment block */}
            <View style={[styles.row, { marginTop: 24 }]}>
                <Skeleton width={44} height={44} radius={8} style={{ marginRight: 12 }} />
                <Skeleton width="50%" height={16} style={{ marginTop: 14 }} />
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    scroll: { flex: 1, backgroundColor: BG },
    content: { padding: 16, paddingBottom: 64 },
    row: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 14 },
});
