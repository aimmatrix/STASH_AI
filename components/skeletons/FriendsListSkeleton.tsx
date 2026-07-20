/**
 * FriendsListSkeleton — placeholder for `app/(tabs)/friends.tsx` list area.
 * Mirrors friend card rows while the overview fetch resolves.
 *
 * Kept in step with components/friends/FriendRow.tsx: 46px squircle avatar,
 * two text lines, trailing overflow button, on the F.surface row background.
 * A skeleton whose shape doesn't match the real row causes a visible jump when
 * data lands.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Skeleton } from '../Skeleton';
import { F, RADIUS } from '../friends/friendsTokens';

interface FriendsListSkeletonProps {
    rows?: number;
    testID?: string;
    /** Narrower rows + no trailing button, for the search-results area. */
    variant?: 'list' | 'search';
}

export default function FriendsListSkeleton({
    rows = 3,
    testID,
    variant = 'list',
}: FriendsListSkeletonProps) {
    const search = variant === 'search';
    const avatar = search ? 44 : 46;

    return (
        <View
            style={styles.wrap}
            testID={testID}
            accessibilityRole="progressbar"
            accessibilityLabel="Loading friends"
        >
            {Array.from({ length: rows }).map((_, i) => (
                <View key={i} style={styles.row}>
                    <Skeleton
                        width={avatar}
                        height={avatar}
                        radius={search ? RADIUS.avatarSm : RADIUS.avatar}
                    />
                    <View style={styles.body}>
                        {/* Alternate the widths so consecutive rows don't read
                            as a repeating pattern. */}
                        <Skeleton width={i % 2 === 0 ? '55%' : '45%'} height={13} radius={6} />
                        <Skeleton
                            width={i % 2 === 0 ? '35%' : '30%'}
                            height={11}
                            radius={6}
                            dim
                            style={styles.secondLine}
                        />
                    </View>
                    {search ? null : <Skeleton width={20} height={20} radius={6} dim />}
                </View>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { gap: 10 },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
        paddingVertical: 13,
        paddingLeft: 13,
        paddingRight: 14,
        borderRadius: RADIUS.row,
        backgroundColor: F.surface,
    },
    body: { flex: 1 },
    secondLine: { marginTop: 8 },
});
