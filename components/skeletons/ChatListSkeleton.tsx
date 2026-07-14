/**
 * ChatListSkeleton — placeholder rows for `app/(tabs)/chat.tsx`.
 * Used below the coach/tools header while goals + previews load.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Skeleton, SkeletonCircle } from '../Skeleton';

const BG = '#0B1220';
const AVATAR_SIZE = 52;
const ROW_HORIZONTAL_PADDING = 16;
const AVATAR_GAP = 14;

interface ChatListSkeletonProps {
    rows?: number;
    showSectionLabel?: boolean;
    testID?: string;
}

export function ChatRowSkeleton() {
    return (
        <View style={styles.row}>
            <SkeletonCircle size={AVATAR_SIZE} />
            <View style={styles.rowContent}>
                <Skeleton width="50%" height={16} />
                <Skeleton width="35%" height={12} dim style={{ marginTop: 8 }} />
            </View>
            <Skeleton width={18} height={18} radius={4} dim />
        </View>
    );
}

export default function ChatListSkeleton({
    rows = 2,
    showSectionLabel = true,
    testID,
}: ChatListSkeletonProps) {
    return (
        <View testID={testID} accessibilityRole="progressbar" accessibilityLabel="Loading chats">
            {showSectionLabel ? (
                <Skeleton width={100} height={11} dim style={styles.sectionLabel} />
            ) : null}
            {Array.from({ length: rows }).map((_, i) => (
                <View key={i}>
                    <ChatRowSkeleton />
                    {i < rows - 1 ? <View style={styles.divider} /> : null}
                </View>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    sectionLabel: {
        marginHorizontal: ROW_HORIZONTAL_PADDING,
        marginTop: 22,
        marginBottom: 6,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: ROW_HORIZONTAL_PADDING,
        paddingVertical: 12,
        backgroundColor: BG,
    },
    rowContent: {
        flex: 1,
        marginLeft: AVATAR_GAP,
        minWidth: 0,
    },
    divider: {
        height: StyleSheet.hairlineWidth,
        backgroundColor: '#1F2937',
        marginLeft: ROW_HORIZONTAL_PADDING + AVATAR_SIZE + AVATAR_GAP,
    },
});
