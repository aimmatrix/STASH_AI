/**
 * components/friends/FriendRow.tsx
 *
 * A single friend in the list: avatar tile, display name with FOUNDER/PRO
 * badges, "@username · N shared goals" subline, and an overflow button that
 * opens the action sheet.
 *
 * Naming rule is inherited from the previous screen deliberately: friend rows
 * lead with resolveDisplayName() and never show full_name, and the top line is
 * suppressed when it would just repeat the @username. Search hits and pending
 * rows use a different rule — see SearchResultRow.
 */

import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { MoreVertical } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { ProBadge } from '../ProBadge';
import { VerifiedBadge } from '../VerifiedBadge';
import { resolveDisplayName } from '../../lib/userDisplay';
import type { FriendRow as FriendRowData } from '../../hooks/useFriends';
import { FriendAvatar } from './FriendAvatar';
import { F, HIT, PRESS_SCALE, RADIUS } from './friendsTokens';

function FriendRowBase({
    row,
    sharedGoals,
    contextLabel,
    onOpenMenu,
    menuAccessibilityLabel,
}: {
    row: FriendRowData;
    /** Shared active goals with this friend. 0 or undefined hides the context. */
    sharedGoals?: number;
    /** Pre-translated "3 shared goals" / "1 shared goal". Omitted when zero. */
    contextLabel?: string | null;
    onOpenMenu: (row: FriendRowData) => void;
    /** Pre-translated, e.g. "More options for ava". */
    menuAccessibilityLabel: string;
}) {
    const topName = resolveDisplayName(row, '').trim();
    const showTop = !!topName && topName.toLowerCase() !== row.username.toLowerCase();
    const showContext = !!contextLabel && (sharedGoals ?? 0) > 0;

    return (
        <View style={styles.row}>
            <FriendAvatar username={row.username} avatarUrl={row.avatar_url} size={46} />

            <View style={styles.body}>
                <View style={styles.nameLine}>
                    {/* User-supplied names must not go through the translation table. */}
                    <Text style={styles.name} numberOfLines={1} translate={false}>
                        {showTop ? topName : `@${row.username}`}
                    </Text>
                    <VerifiedBadge isVerified={row.is_verified} size="sm" style={styles.badge} />
                    <ProBadge isPro={row.is_pro} size="sm" style={styles.badge} />
                </View>

                <View style={styles.metaLine}>
                    {showTop ? (
                        <Text style={styles.meta} numberOfLines={1} translate={false}>
                            {`@${row.username}`}
                        </Text>
                    ) : null}
                    {showTop && showContext ? <Text style={styles.dot}>·</Text> : null}
                    {showContext ? (
                        <Text style={styles.context} numberOfLines={1} translate={false}>
                            {contextLabel}
                        </Text>
                    ) : null}
                </View>
            </View>

            <Pressable
                onPress={() => onOpenMenu(row)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={menuAccessibilityLabel}
                style={({ pressed }) => [
                    styles.menuBtn,
                    pressed && { transform: [{ scale: PRESS_SCALE.iconButton }] },
                ]}
            >
                <MoreVertical size={20} color={F.textTertiary} />
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
        paddingLeft: 13,
        paddingRight: 8,
        paddingVertical: 13,
        borderRadius: RADIUS.row,
        backgroundColor: F.surface,
    },
    body: { flex: 1, minWidth: 0 },
    nameLine: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    name: {
        color: F.textPrimary,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 16,
        flexShrink: 1,
    },
    badge: { flexShrink: 0 },
    metaLine: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        marginTop: 3,
    },
    meta: {
        color: F.textTertiary,
        fontFamily: 'Inter_400Regular',
        fontSize: 13,
        flexShrink: 1,
    },
    dot: {
        color: F.textQuaternary,
        fontSize: 13,
    },
    context: {
        color: F.textSecondary,
        fontFamily: 'Inter_500Medium',
        fontSize: 13,
        flexShrink: 1,
    },
    menuBtn: {
        width: 40,
        height: HIT,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 10,
        flexShrink: 0,
    },
});

export const FriendRow = memo(FriendRowBase);
