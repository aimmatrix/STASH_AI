/**
 * CalendarSkeleton — placeholder for `app/(tabs)/calendar.tsx`.
 * Mirrors cashflow entry, month grid, legend, and countdown card layout.
 */
import React from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';
import { Skeleton } from '../Skeleton';

const BG = '#111827';
const { width } = Dimensions.get('window');
const GRID_WIDTH = width - 32;

interface CalendarSkeletonProps {
    testID?: string;
}

export default function CalendarSkeleton({ testID }: CalendarSkeletonProps) {
    const cellSize = Math.floor((GRID_WIDTH - 6 * 8) / 7);

    return (
        <View style={styles.content} testID={testID} accessibilityRole="progressbar" accessibilityLabel="Loading calendar">
            <Skeleton width="100%" height={46} radius={14} style={styles.cashflowEntry} />

            <View style={styles.calendarWrapper}>
                <View style={styles.monthHeader}>
                    <Skeleton width={24} height={24} radius={6} dim />
                    <Skeleton width={140} height={18} />
                    <Skeleton width={24} height={24} radius={6} dim />
                </View>
                <View style={styles.weekdayRow}>
                    {Array.from({ length: 7 }).map((_, i) => (
                        <Skeleton key={i} width={cellSize} height={12} dim />
                    ))}
                </View>
                {Array.from({ length: 5 }).map((_, row) => (
                    <View key={row} style={styles.dayRow}>
                        {Array.from({ length: 7 }).map((__, col) => (
                            <Skeleton
                                key={col}
                                width={cellSize}
                                height={cellSize}
                                radius={cellSize / 2}
                                dim={row > 0 || col > 2}
                            />
                        ))}
                    </View>
                ))}
            </View>

            <View style={styles.legendRow}>
                {Array.from({ length: 4 }).map((_, i) => (
                    <View key={i} style={styles.legendItem}>
                        <Skeleton width={12} height={12} radius={6} dim />
                        <Skeleton width={56} height={12} dim />
                    </View>
                ))}
            </View>

            <View style={styles.countdownCard}>
                <View style={styles.countdownHeader}>
                    <Skeleton width={20} height={20} radius={10} dim />
                    <Skeleton width={100} height={13} dim />
                </View>
                <Skeleton width="80%" height={20} style={{ marginBottom: 16 }} />
                <Skeleton width="100%" height={1} dim style={{ marginBottom: 16 }} />
                <Skeleton width="45%" height={15} />
                <Skeleton width="100%" height={4} radius={2} dim style={{ marginTop: 16 }} />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    content: {
        paddingHorizontal: 16,
        paddingBottom: 40,
    },
    cashflowEntry: {
        marginTop: 12,
        marginBottom: 12,
    },
    calendarWrapper: {
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: BG,
        marginBottom: 12,
        paddingVertical: 12,
        paddingHorizontal: 8,
        gap: 10,
    },
    monthHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 8,
    },
    weekdayRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingHorizontal: 4,
    },
    dayRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingHorizontal: 4,
    },
    legendRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 24,
        marginBottom: 16,
    },
    legendItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    countdownCard: {
        backgroundColor: '#0A0A0A',
        borderRadius: 20,
        padding: 24,
        borderWidth: 1,
        borderColor: '#10B98130',
    },
    countdownHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 8,
    },
});
